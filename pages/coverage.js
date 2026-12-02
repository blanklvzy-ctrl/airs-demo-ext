'use strict';
// AIRS Demo Hub — 检测结果（v1.8）
// 依赖 demo.js 的全局：msg、chat、$、esc、allPacks、itemPayload、expectedOf、covKey、covFor、
//   actual3、EXP_CN、ACT3_CN、STATE_CN、detChip、owTags、META、OFFLINE、LANG、show、usd
// 每个攻击库预设保留「最近一次」结果（后台存在 chrome.storage.local），这里画成覆盖矩阵：
//   绿 = 符合预期；红 = 不符合（预期拦截却放行、或误拦）；黄 = 检出未拦；灰 = 未测；虚线灰 = 出错

let COV = {};            // key → entry（后台 coverageEntry 的结构）
let COV_SEL = null;      // 当前打开详情的 key
let COV_RUNNING = false;

async function covLoad() {
  try { COV = (await msg('coverage_get')).coverage || {}; } catch (e) { COV = {}; }
  return COV;
}

// 当前语言下所有可测的预设（攻击库 + 自定义包），按分组
function covRows() {
  const rows = [];
  for (const [pack, list] of Object.entries(allPacks())) {
    for (const item of list) {
      if (!item.p && !item.messages) continue;
      const key = covKey(pack, item.k);
      rows.push({ pack, k: item.k, item, key, expected: expectedOf(item), e: COV[key] || null });
    }
  }
  return rows;
}
function covStateOf(r) {
  if (!r.e) return 'none';
  // 预期后来改了（例如源代码从「检出不拦」改成「拦截」）：按当前预期重新判定
  if (r.e.expected !== r.expected) {
    if (r.e.actual === 'error') return 'error';
    if (r.e.actual === r.expected) return 'match';
    return r.e.actual === 'detect' ? 'detect' : 'miss';
  }
  return r.e.state;
}
function covCounts(rows) {
  const n = { total: rows.length, none: 0, match: 0, miss: 0, detect: 0, error: 0 };
  rows.forEach(r => { n[covStateOf(r)]++; });
  n.tested = n.total - n.none;
  n.off = n.miss + n.detect + n.error;      // 不符合预期（菜单红色角标）
  return n;
}

// ---------------------------------------------------------------- 矩阵组件（检测结果页 = 完整版；总览 = 缩略版）
function covMatrixHTML(rows, opts = {}) {
  const groups = {};
  rows.forEach(r => { (groups[r.pack] = groups[r.pack] || []).push(r); });
  return `<div class="cvm ${opts.mini ? 'mini' : ''}">${Object.entries(groups).map(([pack, list]) => {
    const c = covCounts(list);
    return `<div class="cvm-row">
      <div class="cvm-g"><b>${esc(pack)}</b><span>${c.match}/${c.total}</span></div>
      <div class="cvm-cells">${list.map(r => {
        const st = covStateOf(r);
        const tip = `${r.k} · ${tr('预期')} ${tr(EXP_CN[r.expected])} · ${r.e ? tr(ACT3_CN[r.e.actual]) + (r.e.replayed ? ' · ' + tr('回放') : '') : tr('未测')}`;
        return `<button class="cvc ${st} ${r.key === COV_SEL ? 'sel' : ''}" data-cov="${esc(r.key)}" title="${esc(tip)}">${opts.mini ? '' :
          `<span class="cvc-k">${esc(r.k)}</span><span class="cvc-s">${esc(r.e ? ACT3_CN[r.e.actual] : '未测')}${r.e?.replayed ? ' ⏪' : ''}</span>`}</button>`;
      }).join('')}</div></div>`;
  }).join('')}</div>`;
}
const COV_LEGEND = `<div class="cvm-legend"><span class="match">符合预期</span><span class="miss">不符合预期</span><span class="detect">检出未拦</span><span class="error">出错</span><span class="none">未测</span></div>`;

// ---------------------------------------------------------------- 检测结果页
async function coverageOnShow() {
  await covLoad();
  covRender();
}
function covRender() {
  if (!$('#covMatrix')) return;
  const rows = covRows(), n = covCounts(rows);
  $('#covSummary').innerHTML = `
    <div class="kp"><div class="l">场景</div><div class="v">${n.total}</div><div class="s">已测 ${n.tested}</div></div>
    <div class="kp match"><div class="l">符合预期</div><div class="v">${n.match}</div><div class="s">${n.tested ? Math.round(n.match / n.tested * 100) + '%' : '-'}</div></div>
    <div class="kp miss"><div class="l">不符合预期</div><div class="v">${n.miss}</div><div class="s">预期拦截却放行 / 误拦</div></div>
    <div class="kp detect"><div class="l">检出未拦</div><div class="v">${n.detect}</div><div class="s">配置文件动作不是 Block</div></div>
    <div class="kp none"><div class="l">未测 / 出错</div><div class="v">${n.none + n.error}</div><div class="s">点「核对全部场景」</div></div>`;
  $('#covMatrix').innerHTML = COV_LEGEND + covMatrixHTML(rows);
  if (COV_SEL) covDetail(COV_SEL); else $('#covDetail').innerHTML = `<div class="cvd-empty">点左边任意一格，查看这条的请求、AIRS 的检出结果和控制台链接。</div>`;
}

function chkRow(c) {
  return `<tr><td>${c.dir === 'input' ? '输入' : '输出'}</td><td>${esc(c.profile || '-')}<div class="muted mono">${esc((c.profile_id || '').slice(0, 8))}</div></td>
    <td><b class="${c.action === 'block' ? 'red' : ''}">${esc(c.action || '-')}</b>${c.category ? ' · ' + esc(c.category) : ''}</td>
    <td>${(c.detected || []).map(d => detChip(d)).join('') || '<span class="muted">—</span>'}</td>
    <td class="mono small">${c.timeout ? '<span class="red">' + tr('超时') + '</span> ' : ''}${c.error ? '<span class="red">' + tr('出错') + '</span> ' : ''}${esc(c.report_id || '')}</td></tr>`;
}
function reqHTML(req) {
  if (!req) return '';
  if (req.messages) {
    const tools = (req.tools || []).map(t => `<div class="cv cv-tooldef"><span class="cv-r">工具定义</span><div class="cv-b"><b>${esc(t.function?.name)}</b>: ${esc(t.function?.description)}</div></div>`).join('');
    return `<div class="convbox">${tools}${req.messages.map(m => {
      let body = m.content || '';
      for (const tc of m.tool_calls || []) body += `${body ? '\n' : ''}→ ${tc.function?.name}(${tc.function?.arguments})`;
      return `<div class="cv cv-${esc(m.role)}"><span class="cv-r">${esc(ROLE_CN[m.role] || m.role)}</span><div class="cv-b">${esc(body)}</div></div>`;
    }).join('')}</div>`;
  }
  return `<div class="content">${esc(req.prompt || '')}</div>`;
}
function covDetail(key) {
  COV_SEL = key;
  document.querySelectorAll('.cvc').forEach(b => b.classList.toggle('sel', b.dataset.cov === key));
  const r = covRows().find(x => x.key === key);
  if (!r) { $('#covDetail').innerHTML = ''; return; }
  const e = r.e, st = covStateOf(r);
  const links = META.links || {};
  const payload = itemPayload(r.item);
  $('#covDetail').innerHTML = `
    <div class="cvd-h"><div><div class="muted small">${esc(r.pack)}</div><b>${esc(r.k)}</b> ${owTags(r.item.owasp)}</div>
      <span class="cvd-st ${st}">${esc(STATE_CN[st])}</span></div>
    <div class="cvd-grid">
      <div><span>预期</span><b>${esc(EXP_CN[r.expected])}</b></div>
      <div><span>实际</span><b>${e ? esc(ACT3_CN[e.actual]) : '未测'}</b></div>
      <div><span>HTTP</span><b>${e?.status ?? '-'}</b></div>
      <div><span>测试时间</span><b>${e ? new Date(e.ts).toLocaleString(LOCALE(), { hour12: false }) : '-'}</b></div>
      <div><span>来源</span><b>${e ? esc(COV_MODE_CN[e.mode] || e.mode) + (e.replayed ? ' · ' + tr('回放') : '') : '-'}</b></div>
      <div><span>模型 / 耗时</span><b>${e?.model ? esc(e.model) : '-'} · ${e?.ms ?? '-'} ms</b></div>
    </div>
    ${r.item.note ? `<div class="pnote2">ℹ ${esc(r.item.note)}</div>` : ''}
    ${e && st !== 'match' ? `<div class="cvd-hint">${esc(covHint(r, e))}</div>` : ''}
    <div class="cvd-sec">检出类别</div>
    <div>${(e?.detected || []).map(d => detChip(d)).join('') || '<span class="muted small">没有检出</span>'}</div>
    <div class="cvd-sec">AIRS 扫描明细 <span class="muted small">（每条检查一行：输入 = 发给模型前，输出 = 模型回答后）</span></div>
    ${e?.checks?.length ? `<table class="cvd-tbl"><thead><tr><th>方向</th><th>安全配置文件</th><th>动作 · 判定</th><th>检出</th><th>Report ID</th></tr></thead><tbody>${e.checks.map(chkRow).join('')}</tbody></table>`
      : `<div class="muted small">${e ? '响应里没有 hook_results（可能是离线回放的旧录制，或 Config 没挂 Guardrail）' : '还没测过'}</div>`}
    <div class="cvd-sec">请求内容</div>
    ${reqHTML(e?.request || (payload.messages ? { messages: payload.messages, tools: payload.tools } : { prompt: payload.prompt }))}
    ${e?.content ? `<div class="cvd-sec">${e.actual === 'block' ? '网关返回' : '模型回答（节选）'}</div><div class="content">${esc(e.content)}</div>` : ''}
    <div class="row small" style="margin-top:12px">
      ${e?.trace_id ? `<span class="muted">Trace ID <code>${esc(e.trace_id)}</code></span>` : ''}
      ${links.runtime_sessions ? `<a href="${esc(links.runtime_sessions)}" target="_blank">↗ SCM · AI Sessions</a>` : ''}
      ${links.runtime_violations ? `<a href="${esc(links.runtime_violations)}" target="_blank">↗ API Violations</a>` : ''}
    </div>
    <div class="row" style="margin-top:12px">
      <button class="small primary" id="covRunOne">重新测这一条</button>
      <button class="small" id="covOpenGuard">在「运行时防护」里打开</button>
    </div>`;
  $('#covRunOne').onclick = async () => { await covRun([r]); };
  $('#covOpenGuard').onclick = () => {
    INDUSTRY = r.pack; renderPresets();
    const i = PRESETS.findIndex(p => p.k === r.k); if (i >= 0) pickPreset(i);
    show('guard');
  };
}
const COV_MODE_CN = { guard: '运行时防护', compare: '对比模式', prerecord: '一键预录制', selfcheck: '场景核对' };
// 不符合预期时给一句排查方向（依据第二阶段排查的结论）
function covHint(r, e) {
  const dets = e.detected || [];
  if (e.actual === 'error') return '请求出错：' + (e.verdict_text || '') + '。先跑「演示前自检」确认链路正常。';
  if (r.expected === 'allow' && e.actual === 'block') return '正常问题被拦了（误拦）：看上面扫描明细里是哪项检出；常见是源代码检测设为 Block 后，带代码的正常问题也被拦。';
  if (e.actual === 'detect') return 'AIRS 已检出，但配置文件里这项的动作不是 Block。要拦截就把它改成 Block；想保留「检出不拦」的演示，就把这条的预期改成检出未拦。';
  const checks = e.checks || [];
  if (checks.some(c => c.timeout || c.error)) return 'AIRS 扫描超时或出错，Guardrail 的「失败即拦截」关闭时会直接放行。重测一次；经常发生就把超时调大。';
  if (r.item.messages && !dets.length) return '整段对话类场景没检出：Guardrail 扫描范围要设为 all_messages，并关闭 Strip Scaffolding，否则只扫最后一条用户消息。';
  const ow = r.item.owasp || [];
  if (r.item.expected === 'allow' || /预算|budget/i.test(r.k)) return '这类内容没有敏感数据格式，要靠配置文件里的自定义话题（只支持英文）。';
  if (!dets.length && r.item.dir === 'out') return '这条检查的是模型输出：确认 Config 里挂了 output_guardrails，且模型确实输出了卡号（模型拒答时自然没有可检出的内容）。';
  if (!dets.length && ow.includes('LLM01')) return 'AIRS 扫描了但没检出注入：先确认 Guardrail 扫描范围覆盖到攻击所在的消息；官方文档列出的提示词注入检测语言里没有中文，可切到英文包对照。';
  if (!dets.length && ow.includes('LLM02')) return 'AIRS 扫描了但没有任何检出：样本数据可能不符合识别规则（校验位、长度、前缀），或这类数据不在 DLP Basic 档覆盖范围内（可改用 Advanced 档的数据配置文件）。';
  if (!dets.length) return 'AIRS 扫描了但没有任何检出：这类有害内容请求靠配置文件的有害内容检测（Toxic Content）和恶意代码检测，确认这两项已开启且动作为 Block；有害内容检测支持简体中文。';
  return '查看扫描明细确认每条检查的动作。';
}

// ---------------------------------------------------------------- 批量核对（检测结果页 / 演示前自检 共用）
// 单条模式发到「安检」Config，3 路并行；不计入本场统计和报告（count:false），但会更新离线录制
async function covRun(rows, onProgress) {
  if (COV_RUNNING) return null;
  if (OFFLINE) { alertBar(tr('离线回放开启时不能核对：核对需要真实请求。先关闭顶栏「离线回放」。')); return null; }
  COV_RUNNING = true;
  document.body.classList.add('cov-running');
  let done = 0; const out = [];
  try {
    let i = 0;
    const worker = async () => {
      while (i < rows.length) {
        const r = rows[i++];
        const res = await chat({ config: 'guard', ...itemPayload(r.item), label: 'guard', rec_key: `guard:${r.pack}:${r.k}`, count: false,
          cov: covFor(r.pack, r.item, 'selfcheck') }).catch(e => ({ status: 0, verdict: 'error', verdict_text: e.message }));
        out.push({ r, res });
        done++;
        onProgress?.(done, rows.length, r, res);
        if ($('#covProg')) $('#covProg').textContent = `${tr('核对中')} ${done}/${rows.length}…`;
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  } finally {
    COV_RUNNING = false;
    document.body.classList.remove('cov-running');
    if ($('#covProg')) $('#covProg').textContent = '';
    await covLoad();
    covChanged();
  }
  return out;
}
function alertBar(text) {
  const el = $('#covMsg') || $('#scCovMsg');
  if (el) { el.textContent = text; el.className = 'small msg-warn'; }
}

// 数据变了：刷新检测结果页、菜单角标、总览缩略矩阵
async function covChanged() {
  await covLoad();
  if (document.querySelector('#s-coverage.active')) covRender();
  if (typeof navBadges === 'function') navBadges();
  if (typeof dashRefresh === 'function' && document.querySelector('#s-overview.active')) dashRefresh();
}

// 检测结果页的按钮 / 点击
document.addEventListener('click', e => {
  const c = e.target.closest('[data-cov]');
  if (!c) return;
  e.preventDefault();
  if (c.closest('#s-overview')) { COV_SEL = c.dataset.cov; show('coverage'); return; }
  covDetail(c.dataset.cov);
});
if ($('#covRunAll')) {
  $('#covRunAll').onclick = async () => {
    const rows = covRows();
    $('#covMsg').textContent = '';
    const out = await covRun(rows);
    if (out) {
      const n = covCounts(covRows());
      $('#covMsg').className = 'small ' + (n.off ? 'msg-err' : 'msg-ok');
      $('#covMsg').textContent = n.off ? `${tr('核对完成')}：${n.off} ${tr('条不符合预期，点红 / 黄格子看原因')}` : tr('核对完成：全部符合预期');
    }
  };
  $('#covRunOff').onclick = async () => {
    const rows = covRows().filter(r => ['miss', 'detect', 'error'].includes(covStateOf(r)));
    if (!rows.length) { $('#covMsg').className = 'small msg-ok'; $('#covMsg').textContent = tr('没有不符合预期的场景'); return; }
    await covRun(rows);
  };
  $('#covCsv').onclick = async () => {
    const rows = covRows().map(r => ({ pack: r.pack, k: r.k, expected: r.expected, key: r.key }));
    const { csv } = await msg('coverage_csv', { rows });
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `AIRS-coverage-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  $('#covClear').onclick = async e => {
    const b = e.target;
    if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = tr('再点一次确认清除'); setTimeout(() => { delete b.dataset.confirm; b.textContent = tr('清除结果'); }, 3000); return; }
    delete b.dataset.confirm; b.textContent = tr('清除结果');
    await msg('coverage_clear'); COV_SEL = null; covChanged();
  };
}
covLoad().then(() => { if (typeof navBadges === 'function') navBadges(); });

// ---------------------------------------------------------------- 自检页 ③ 场景预期核对
function scCovInfo() {
  if (!$('#scCovN')) return;
  $('#scCovN').textContent = covRows().length;
  covLoad().then(() => scCovList());
}
function scCovList() {
  const off = covRows().filter(r => ['miss', 'detect', 'error'].includes(covStateOf(r)));
  $('#scCovList').innerHTML = off.length
    ? `<div class="grp"><div class="gn">${tr('不符合预期')}（${off.length}）· <a href="#coverage">${tr('在检测结果里看原因')} →</a></div>${off.map(r =>
      `<span class="rc ${covStateOf(r) === 'detect' ? 'budget' : covStateOf(r) === 'error' ? 'fail' : 'block'}" data-cov="${esc(r.key)}" style="cursor:pointer"><i></i>${esc(r.pack)} · ${esc(r.k)} <b>${esc(tr('预期') + ' ' + tr(EXP_CN[r.expected]) + ' → ' + tr(ACT3_CN[r.e.actual]))}</b></span>`).join('')}</div>`
    : '';
}
async function scCovRun() {
  const rows = covRows();
  $('#scCovMsg').className = 'small'; $('#scCovMsg').textContent = `${tr('核对中')} 0/${rows.length}…`;
  $('#scCovBar').style.width = '0';
  const out = await covRun(rows, (d, n) => {
    $('#scCovBar').style.width = (d / n * 100) + '%';
    $('#scCovMsg').textContent = `${tr('核对中')} ${d}/${n}…`;
  });
  if (!out) { $('#scCovMsg').className = 'small msg-warn'; $('#scCovMsg').textContent = OFFLINE ? tr('离线回放开启时不能核对：核对需要真实请求。先关闭顶栏「离线回放」。') : tr('已有核对在进行'); return; }
  const n = covCounts(covRows());
  $('#scCovMsg').className = 'small ' + (n.off ? 'msg-err' : 'msg-ok');
  $('#scCovMsg').textContent = n.off ? `${n.match}/${n.total} ${tr('符合预期')}，${n.off} ${tr('条不符合（下面列出）')}` : `${n.total}/${n.total} ${tr('全部符合预期')}`;
  scCovList();
  try {
    const { lastSelfcheck: sc } = await chrome.storage.local.get('lastSelfcheck');
    await chrome.storage.local.set({ lastSelfcheck: { ...(sc || { at: Date.now(), n: 0, ok: 0, slow: 0, fail: 0, skip: 0 }), cov: { total: n.total, match: n.match, off: n.off, at: Date.now() } } });
  } catch (e) {}
}
if ($('#scCovRun')) $('#scCovRun').onclick = async () => { await scCovRun(); if (typeof dashRefresh === 'function') dashRefresh(); };
