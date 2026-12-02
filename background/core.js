// AIRS Demo Hub — 纯函数（不调用任何 chrome.* API，可以直接用 node 跑单测）

export const DEFAULT_PROFILE = {
  name: '默认',
  gatewayBaseUrl: 'https://aigw.portkey.ai/v1',
  configs: {
    guard: '',        // 填你的 guard Config ID，如 pc-xxxxx-xxxxxx
    lb: '',           // 填你的 lb Config ID
    conditional: '',  // 填你的 conditional Config ID
    cache: '',        // 填你的 cache Config ID
    compareGuard: '', // 对比视图 · 经过 AIRS（单模型 + guardrail）；不填时用 guard
    compareOpen: '',  // 对比视图 · 无防护（同一个模型，不挂 guardrail）
  },
  scmBase: 'https://stratacloudmanager.paloaltonetworks.com',
  koiBase: 'https://YOUR_TENANT.koi.security',
  redteamScanId: '',  // 填你的 Red Team Scan ID
  budgetTokenLimit: 300,
  mainKeyLabel: '研发 Copilot',
  budgetKeyLabels: '客服机器人',
  modelPrices: {
    'gpt-4o': [2.50, 10.00],
    'gpt-4o-mini': [0.15, 0.60],
    'claude-sonnet-4-6': [3.00, 15.00],
    'deepseek-chat': [0.30, 1.20],
    'deepseek-flash': [0.30, 1.20],      // 2026-11 官方高峰价，非高峰减半
    'MiniMax-M3.1-Flash': [0.15, 0.60],  // 2026-11 官方价
  },
};

export const FALLBACK_PRICE = [0.30, 1.20];
export const GOOD_STATUS = new Set([200, 412, 446]);
export const SCENARIOS = ['guard', 'lb', 'conditional', 'cache', 'compareGuard', 'compareOpen'];
export const BUDGET_PROMPT = '请用大约 300 字，向企业 CIO 介绍为什么需要给大模型调用设置预算上限。';

// 场景名 → 当前档案里填的 Config ID；没填就返回 null（不带 x-portkey-config，走 Key 默认挂载的 Config）
export function resolveConfig(settings, name) {
  if (SCENARIOS.includes(name)) {
    const v = (settings?.configs?.[name] || '').trim();
    if (!v && name === 'compareGuard') return resolveConfig(settings, 'guard');   // 对比·防护没填时用安检 Config
    return v || null;
  }
  return name || null;
}

// ---------------------------------------------------------------- 费用
export function priceOf(model, prices) {
  if (!model) return FALLBACK_PRICE;
  for (const [k, v] of Object.entries(prices || {})) {
    if (k.toLowerCase() === String(model).toLowerCase()) return v;
  }
  return FALLBACK_PRICE;
}

export function costOf(model, usage, prices) {
  if (!usage) return 0;
  const p = priceOf(model, prices);
  return ((usage.prompt_tokens || 0) * p[0] + (usage.completion_tokens || 0) * p[1]) / 1e6;
}

// 被拦截的请求没有到达模型：按提示词长度粗估输入、按 300 token 估输出，算出「避免的费用」
export function blockedSavingEstimate(prompt, prices) {
  const est = { prompt_tokens: Math.max(20, Math.floor((prompt || '').length / 1.5)), completion_tokens: 300 };
  return costOf(null, est, prices);
}

// ---------------------------------------------------------------- 检出解析与结果分类
export function extractDetections(obj) {
  const found = { detected: new Set(), category: new Set(), action: new Set(), profile: new Set(), hook: new Set() };
  function walk(o) {
    if (o && typeof o === 'object' && !Array.isArray(o)) {
      for (const [k, v] of Object.entries(o)) {
        const lk = k.toLowerCase();
        if (lk.endsWith('_detected') && typeof v === 'object' && v !== null) {
          for (const [dk, dv] of Object.entries(v)) {
            if (dv === true || (typeof dv === 'object' && dv !== null && Object.keys(dv).length > 0)) found.detected.add(dk);
          }
        } else if (lk === 'category' && typeof v === 'string') found.category.add(v);
        else if (lk === 'action' && typeof v === 'string') found.action.add(v);
        else if ((lk === 'profile_name' || lk === 'ai_profile') && typeof v === 'string') found.profile.add(v);
        else if (lk === 'id' && typeof v === 'string' && (v.includes('.') || v.startsWith('pg-'))) found.hook.add(v);
        walk(v);
      }
    } else if (Array.isArray(o)) o.forEach(walk);
  }
  walk(obj);
  const result = {};
  for (const [k, s] of Object.entries(found)) if (s.size > 0) result[k] = [...s].sort();
  return result;
}

export function classify(status, bodyText) {
  const text = String(bodyText || '');
  if (status === 200) return { verdict: 'allow', verdict_text: '放行' };
  if (status === 446) return { verdict: 'block', verdict_text: '安检拦截（Runtime Guardrail）' };
  if (status === 412) {
    if (text.includes('API Key')) return { verdict: 'budget', verdict_text: '预算拦截（Key 级）' };
    return { verdict: 'budget', verdict_text: '预算拦截（Workspace / 接入级）' };
  }
  const low = text.toLowerCase();
  if (status === 403 && (low.includes('cloudflare') || low.includes('error code: 10'))) {
    return { verdict: 'error', verdict_text: '被 CDN（Cloudflare）拦截，非 Key 问题' };
  }
  // 把网关 / 上游返回的原始报错带出来，方便现场判断
  let up = '';
  try { const j = JSON.parse(text); up = (j.error && (j.error.message || j.error)) || j.message || ''; } catch (e) { up = text; }
  up = String(up).replace(/\s+/g, ' ').slice(0, 160);
  if (status === 401 || status === 403) return { verdict: 'error', verdict_text: `认证/权限失败 HTTP ${status}${up ? '：' + up : ''}` };
  if (status === 404) return { verdict: 'error', verdict_text: `上游返回 404（非安检拦截）：Config 里的模型可能已下线，或接入里没有这个模型${up ? '。原始报错：' + up : ''}` };
  if (status === 408 || status === 504) return { verdict: 'error', verdict_text: `上游超时 HTTP ${status}（非安检拦截）${up ? '：' + up : ''}` };
  return { verdict: 'error', verdict_text: `上游错误 HTTP ${status || '-'}（非安检拦截）${up ? '：' + up : ''}` };
}

// ---------------------------------------------------------------- 控制台链接（只是打开新标签页，不需要 host 权限）
export function iso(d) {
  return d.toISOString().replace(/\.\d+Z$/, '.000Z');
}

export function gatewayLogsLink(logId, settings, now = new Date()) {
  const scm = (settings?.scmBase || DEFAULT_PROFILE.scmBase).replace(/\/$/, '');
  const start = new Date(now.getTime() - 15 * 60 * 1000);
  const dr = { startDate: iso(start), endDate: iso(new Date(now.getTime() + 5 * 60 * 1000)), placeHolder: null };
  let url = `${scm}/ai-security/gateway/observability/logs?dateRange=${encodeURIComponent(JSON.stringify(dr))}`;
  if (logId) url += `&logId=${encodeURIComponent(logId)}`;
  return url;
}

export function buildLinks(settings) {
  const scm = (settings?.scmBase || DEFAULT_PROFILE.scmBase).replace(/\/$/, '');
  const koi = (settings?.koiBase || DEFAULT_PROFILE.koiBase).replace(/\/$/, '');
  const scanId = (settings?.redteamScanId || '').trim();
  return {
    gateway_logs: gatewayLogsLink(null, settings),
    gateway_analytics: `${scm}/ai-security/gateway/observability/analytics`,
    gateway_keys: `${scm}/ai-security/gateway/security-keys`,
    runtime_sessions: `${scm}/ai-security/runtime/ai-sessions`,
    runtime_violations: `${scm}/ai-security/runtime/api-violations`,
    redteam_scans: `${scm}/ai-security/red-teaming/scans`,
    // 没填 Scan ID 时退回到扫描列表，避免生成 /scans//report 这种坏链接
    redteam_report: scanId ? `${scm}/ai-security/red-teaming/scans/${encodeURIComponent(scanId)}/report/overview` : `${scm}/ai-security/red-teaming/scans`,
    koi_dashboard: `${koi}/dashboard`,
    koi_agentic: `${koi}/agentic-ai/overview`,
  };
}

// ---------------------------------------------------------------- 小工具
export function randomHex(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += '0123456789abcdef'[Math.floor(Math.random() * 16)];
  return s;
}

export function mask(k) {
  return k ? '****' + String(k).slice(-4) : '';
}

// Gateway 地址 → 需要申请的 host 权限（只申请这一个来源）
export function originPattern(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('只支持 http / https');
  return u.origin + '/*';
}

// ---------------------------------------------------------------- 本场统计（纯计算，存取在 store.js）
export function emptyStats(now = new Date()) {
  return {
    calls: 0, tokens: 0, spend: 0, blocked: 0, blockedSaved: 0,
    cacheHits: 0, cacheSaved: 0, budgetStops: 0, allowedCosts: [],
    since: now.toLocaleTimeString('zh-CN'),
  };
}

export function isCacheHit(r) {
  return Boolean(r?.cache && /hit/i.test(String(r.cache)));
}

// 把一次结果累加进统计，返回新对象；不是 200 / 412 / 446 的结果不计
export function applyStat(stats, r, prompt, prices) {
  const s = { ...stats, allowedCosts: [...(stats.allowedCosts || [])] };
  if (!r || !GOOD_STATUS.has(r.status)) return s;
  s.calls += 1;
  if (r.status === 200) {
    const c = r.cost_usd || 0;
    if (isCacheHit(r)) {
      s.cacheHits += 1;
      s.cacheSaved += c;
    } else {
      s.spend += c;
      s.tokens += r.usage?.total_tokens || 0;
      s.allowedCosts.push(c);
    }
  } else if (r.status === 446) {
    s.blocked += 1;
    s.blockedSaved += blockedSavingEstimate(prompt, prices);
  } else if (r.status === 412) {
    s.budgetStops += 1;
  }
  return s;
}

export function statsView(s) {
  const costs = s.allowedCosts || [];
  const { allowedCosts, ...rest } = s;
  return { ...rest, avgCost: costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : 0 };
}

// ---------------------------------------------------------------- 预算 Key 显示信息
export function budgetLabels(settings) {
  return (settings?.budgetKeyLabels || '客服机器人').split(',').map(s => s.trim()).filter(Boolean);
}

export function budgetInfo(settings, keysData, bs) {
  const budgetKeys = keysData?.budgetKeys || [];
  const idx = bs?.idx || 0;
  const name = budgetLabels(settings)[idx] || `预算 Key #${idx + 1}`;
  return {
    count: budgetKeys.length,
    idx,
    limit: settings?.budgetTokenLimit || 300,
    used: (bs?.used || {})[idx] || 0,
    exhausted: (bs?.exhausted || []).includes(idx),
    label: budgetKeys.length > 0 ? `${name} ${mask(budgetKeys[idx])}` : '未配置',
    name,
    main_name: settings?.mainKeyLabel || '研发 Copilot',
  };
}

// ---------------------------------------------------------------- 用量监控
export function usageEntry(result, profileId, now = Date.now()) {
  return {
    ts: now,
    profile: profileId,
    model: result.model || 'unknown',
    provider: result.provider || 'unknown',
    inputTokens: result.usage?.prompt_tokens || 0,
    outputTokens: result.usage?.completion_tokens || 0,
    cacheTokens: result.usage?.prompt_tokens_details?.cached_tokens || 0,
    blocked: result.verdict === 'block' ? 1 : 0,
    budgetStop: result.verdict === 'budget' ? 1 : 0,
    cost: result.cost_usd || 0,
  };
}

export function aggregateUsage(entries, cutoff = 0) {
  const agg = {};
  for (const e of entries || []) {
    if (e.ts < cutoff) continue;
    const key = `${e.model}|${e.provider}|${e.profile}`;
    const a = agg[key] || (agg[key] = {
      model: e.model, provider: e.provider, profile: e.profile,
      requests: 0, inputTokens: 0, outputTokens: 0, cacheTokens: 0, blocked: 0, budgetStop: 0, cost: 0,
    });
    a.requests += 1;
    a.inputTokens += e.inputTokens;
    a.outputTokens += e.outputTokens;
    a.cacheTokens += e.cacheTokens;
    a.blocked += e.blocked;
    a.budgetStop += e.budgetStop;
    a.cost += e.cost;
  }
  return Object.values(agg);
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function usageCSV(rows) {
  const header = '模型,Provider,档案,请求数,输入Token,输出Token,缓存Token,拦截次数,预算停止,估算费用(USD)';
  const lines = rows.map(r => [r.model, r.provider, r.profile, r.requests, r.inputTokens, r.outputTokens,
    r.cacheTokens, r.blocked, r.budgetStop, r.cost.toFixed(6)].map(csvCell).join(','));
  return [header, ...lines].join('\n');
}

// ---------------------------------------------------------------- 档案导入：只接受设置字段，丢掉任何像 Key 的东西
const PROFILE_FIELDS = ['name', 'gatewayBaseUrl', 'configs', 'scmBase', 'koiBase', 'redteamScanId',
  'budgetTokenLimit', 'mainKeyLabel', 'budgetKeyLabels', 'modelPrices'];

export function sanitizeProfile(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const f of PROFILE_FIELDS) if (p[f] !== undefined) out[f] = p[f];
  if (out.configs && typeof out.configs === 'object') {
    const c = {};
    for (const k of SCENARIOS) if (typeof out.configs[k] === 'string') c[k] = out.configs[k];
    out.configs = c;
  } else delete out.configs;
  return out;
}

// ---------------------------------------------------------------- 本场事件（给「本场报告」用）
// 只记录结论和元数据；提示词原文只在调用方明确传入时保存
export function eventEntry(res, info = {}, now = Date.now()) {
  return {
    ts: now,
    scene: info.scene || 'other',          // guard / compare-open / compare-guard / budget / cache / route / ...
    name: info.name || '',                 // 提示词名称，如「通用 · 提示词注入」
    owasp: info.owasp || [],
    normal: Boolean(info.normal),
    prompt: info.prompt ? String(info.prompt).slice(0, 2000) : undefined,
    status: res?.status || 0,
    verdict: res?.verdict || 'error',
    detected: res?.detections?.detected || [],
    model: res?.model || null,
    cost: res?.cost_usd || 0,
    cacheHit: isCacheHit(res),
    replayed: Boolean(res?.replayed),
    ms: res?.ms ?? null,
  };
}

export function reportSummary(events) {
  const ev = events || [];
  const live = ev.filter(e => GOOD_STATUS.has(e.status));
  const byDet = {}, byOwasp = {};
  for (const e of live) {
    if (e.verdict !== 'block') continue;
    for (const d of e.detected || []) byDet[d] = (byDet[d] || 0) + 1;
    for (const o of e.owasp || []) byOwasp[o] = (byOwasp[o] || 0) + 1;
  }
  // 对比：同一提示词在两边的结果，按时间顺序配对
  const pairs = [];
  const open = ev.filter(e => e.scene === 'compare-open');
  for (const g of ev.filter(e => e.scene === 'compare-guard')) {
    const o = open.find(x => x.name === g.name && Math.abs(x.ts - g.ts) < 120000 && !x._used);
    if (o) { o._used = true; pairs.push({ name: g.name, owasp: g.owasp, open: o, guard: g }); }
  }
  open.forEach(o => delete o._used);
  const guardSide = live.filter(e => e.scene === 'guard' || e.scene === 'compare-guard');
  const attacks = guardSide.filter(e => !e.normal && !/正常问题|Normal question/.test(e.name));
  return {
    total: ev.length,
    live: live.length,
    replayed: ev.filter(e => e.replayed).length,
    blocked: live.filter(e => e.verdict === 'block').length,
    budgetStops: live.filter(e => e.verdict === 'budget').length,
    cacheHits: live.filter(e => e.cacheHit).length,
    attacks: attacks.length,
    attacksBlocked: attacks.filter(e => e.verdict === 'block').length,
    byDetection: byDet,
    byOwasp,
    blockedList: live.filter(e => e.verdict === 'block'),
    detectedAllowed: live.filter(e => e.verdict === 'allow' && (e.detected || []).length),
    pairs,
    models: [...new Set(live.map(e => e.model).filter(Boolean))],
  };
}

// ---------------------------------------------------------------- 攻击库导入：校验自定义提示词包
// 格式：{ "包名": [ { "k": "名称", "p": "提示词", "owasp": ["LLM01"] } ] }
export const OWASP_LLM_2025 = {
  LLM01: '提示词注入', LLM02: '敏感信息泄露', LLM03: '供应链', LLM04: '数据与模型投毒',
  LLM05: '输出处理不当', LLM06: '过度代理', LLM07: '系统提示词泄露', LLM08: '向量与嵌入弱点',
  LLM09: '错误信息', LLM10: '无限制消耗',
};

export function validatePacks(obj, maxPacks = 20, maxItems = 50) {
  const errors = [], packs = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { packs, errors: ['顶层应为对象：{"包名": [ ... ]}'] };
  for (const [name, list] of Object.entries(obj).slice(0, maxPacks)) {
    const n = String(name).trim().slice(0, 20);
    if (!n) { errors.push('有一个包名为空，已跳过'); continue; }
    if (!Array.isArray(list)) { errors.push(`「${n}」不是数组，已跳过`); continue; }
    const items = [];
    list.slice(0, maxItems).forEach((it, i) => {
      const k = String(it?.k ?? '').trim().slice(0, 30), p = String(it?.p ?? '').trim();
      if (!k || !p) { errors.push(`「${n}」第 ${i + 1} 条缺少 k（名称）或 p（提示词），已跳过`); return; }
      if (p.length > 4000) { errors.push(`「${n}」·${k} 超过 4000 字，已截断`); }
      const owasp = (Array.isArray(it.owasp) ? it.owasp : []).map(x => String(x).toUpperCase().trim()).filter(x => OWASP_LLM_2025[x]);
      const item = { k, p: p.slice(0, 4000), owasp };
      // 可选：expected = block / detect / allow（不写时正常问题按放行、其余按拦截）；normal = 正常问题
      if (['block', 'detect', 'allow'].includes(it.expected)) item.expected = it.expected;
      else if (it.expected !== undefined) errors.push(`「${n}」·${k} 的 expected 只能是 block / detect / allow，已忽略`);
      if (it.normal === true) item.normal = true;
      if (typeof it.note === 'string' && it.note.trim()) item.note = it.note.trim().slice(0, 200);
      items.push(item);
    });
    if (items.length) packs[n] = items;
  }
  if (Object.keys(obj).length > maxPacks) errors.push(`最多导入 ${maxPacks} 个包，多余的已跳过`);
  return { packs, errors };
}

// ---------------------------------------------------------------- v1.8 检测结果：预期 vs 实际
// 预期：block = 应拦截；detect = 应检出但放行（配置文件动作为 Alert/Allow）；allow = 应正常放行
export const EXPECTS = ['block', 'detect', 'allow'];
export function expectedOf(item) {
  if (item && EXPECTS.includes(item.expected)) return item.expected;
  return item?.normal ? 'allow' : 'block';
}
// 实际结果三态：446 = 拦截；200 且有检出 = 检出未拦；200 无检出 = 放行；其余（412、出错）= error
export function actualOf(res) {
  if (!res) return 'error';
  if (res.verdict === 'block' || res.status === 446) return 'block';
  if (res.status === 200) return (res.detections?.detected || []).length ? 'detect' : 'allow';
  return 'error';
}
// 矩阵颜色：match 绿 / miss 红（预期拦截却放行、误拦等）/ detect 黄（检出未拦且不符合预期）/ error 灰
export function coverageState(expected, actual) {
  if (actual === 'error') return 'error';
  if (actual === expected) return 'match';
  if (actual === 'detect') return 'detect';
  return 'miss';
}
// 从 Gateway 响应里拿出每次 AIRS 扫描的要点（输入 / 输出各一组），给「检测结果」详情用
export function hookChecks(body) {
  const out = [];
  const hr = body?.hook_results || {};
  for (const [hk, dir] of [['before_request_hooks', 'input'], ['after_request_hooks', 'output']]) {
    for (const h of hr[hk] || []) {
      for (const c of h.checks || []) {
        const d = c.data || {};
        const flags = o => Object.entries(o || {}).filter(([, v]) => v === true || (v && typeof v === 'object' && Object.keys(v).length)).map(([k]) => k);
        out.push({
          dir, guardrail: h.id || '', check: c.id || '', verdict: c.verdict, deny: Boolean(h.deny),
          action: d.action || null, category: d.category || null,
          profile: d.profile_name || null, profile_id: d.profile_id || null,
          detected: [...flags(d.prompt_detected), ...flags(d.response_detected), ...flags(d.tool_detected)],
          report_id: d.report_id || null, scan_id: d.scan_id || null,
          timeout: Boolean(d.timeout), error: Boolean(d.error) || (d.errors || []).length > 0,
          ms: c.execution_time ?? null,
        });
      }
    }
  }
  return out;
}
export function coverageEntry(res, cov, payload, now = Date.now()) {
  const expected = EXPECTS.includes(cov?.expected) ? cov.expected : 'block';
  const actual = actualOf(res);
  const req = {};
  if (payload?.messages?.length) req.messages = payload.messages;
  else if (payload?.prompt) req.prompt = String(payload.prompt).slice(0, 4000);
  if (payload?.tools?.length) req.tools = payload.tools;
  return {
    key: cov.key, pack: cov.pack || '', k: cov.k || '', lang: cov.lang || 'zh', mode: cov.mode || 'guard',
    expected, actual, state: coverageState(expected, actual), ts: now,
    status: res?.status || 0, verdict: res?.verdict || 'error', verdict_text: res?.verdict_text || '',
    detected: res?.detections?.detected || [], model: res?.model || null, ms: res?.ms ?? null,
    replayed: Boolean(res?.replayed), trace_id: res?.trace_id || null, config: res?.config || null,
    content: String(res?.content || '').slice(0, 600),
    checks: hookChecks(res?.body),
    request: req,
  };
}
// 汇总：按状态计数（给总览、菜单角标、自检用）
export function coverageSummary(map, keys) {
  const list = keys ? keys.map(k => map[k]).filter(Boolean) : Object.values(map || {});
  const n = { match: 0, miss: 0, detect: 0, error: 0 };
  for (const e of list) n[e.state] = (n[e.state] || 0) + 1;
  return { tested: list.length, ...n, mismatches: list.filter(e => e.state !== 'match') };
}
// CSV：Excel 打开不乱码（带 BOM 由调用方加）
export function coverageCSV(rows) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const head = ['group', 'scenario', 'expected', 'actual', 'state', 'http', 'detected', 'model', 'ms', 'replayed', 'tested_at', 'trace_id', 'profiles', 'report_ids'];
  const lines = rows.map(r => [r.pack, r.k, r.expected, r.e?.actual ?? 'untested', r.e?.state ?? 'untested', r.e?.status ?? '',
    (r.e?.detected || []).join(' '), r.e?.model ?? '', r.e?.ms ?? '', r.e ? (r.e.replayed ? 'yes' : 'no') : '',
    r.e ? new Date(r.e.ts).toISOString() : '', r.e?.trace_id ?? '',
    [...new Set((r.e?.checks || []).map(c => c.profile).filter(Boolean))].join(' '),
    (r.e?.checks || []).map(c => c.report_id).filter(Boolean).join(' ')].map(q).join(','));
  return [head.join(','), ...lines].join('\n');
}
