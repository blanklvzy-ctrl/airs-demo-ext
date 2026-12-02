'use strict';
// AIRS Demo Hub — 总览仪表盘（v1.8）
// 依赖 demo.js / shell.js / coverage.js 的全局：msg、$、esc、usd、show、goSetting、META、OFFLINE、
//   allPacks、ICON、covRows、covCounts、covMatrixHTML、COV_LEGEND、covLoad
// 第一行：演示就绪度表盘 + 4 个环；第二行：6 张指标卡；第三行：检测覆盖缩略矩阵；第四行：待处理 + 演示步骤

// 就绪度权重（写在页面底部）
const READY_W = { conn: 30, cfg: 20, budget: 10, self: 20, offline: 20 };
// 场景就绪率统计的 Config（对比 · 无防护 是对比模式必需的）
const DASH_SCEN = [['guard', '安检', 'cfgGuard'], ['lb', '成本演示', 'cfgLb'], ['conditional', '条件分流', 'cfgConditional'],
  ['cache', '缓存', 'cfgCache'], ['compareOpen', '对比 · 无防护', 'cfgCompareOpen']];

function sbadge(id, text, cls, field) {
  const el = $('#sb-' + id);
  if (!el) return;
  el.textContent = text + (field ? ' →' : '');
  el.className = 'sbadge ' + (cls || '') + (field ? ' go' : '');
  el.title = field ? '点击去「环境与 Key」补上' : '';
  el.onclick = field ? e => { e.stopPropagation(); goSetting(field); } : null;
}

const pctCol = p => p >= 0.8 ? 'var(--green)' : p >= 0.5 ? 'var(--amber)' : 'var(--red)';
function gaugeSVG(score) {
  // 半圆表盘：0–100
  const r = 78, cx = 100, cy = 92, len = Math.PI * r, p = Math.max(0, Math.min(1, score / 100));
  return `<svg viewBox="0 0 200 110" class="gauge-svg">
    <path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" class="g-track"/>
    ${p > 0 ? `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" class="g-val" style="stroke:${pctCol(p)};stroke-dasharray:${len * p} ${len}"/>` : ''}
    <text x="${cx}" y="${cy - 14}" class="g-num">${Math.round(score)}</text>
    <text x="${cx}" y="${cy + 8}" class="g-lbl">${tr('演示就绪度')}</text></svg>`;
}
function ringHTML(id, p, label, sub, tip) {
  const r = 26, c = 2 * Math.PI * r, v = p == null ? 0 : Math.max(0, Math.min(1, p));
  return `<button class="ring" id="${id}" title="${esc(tip || '')}">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" class="r-track"/>
      ${v > 0 ? `<circle cx="32" cy="32" r="${r}" class="r-val" style="stroke:${pctCol(v)};stroke-dasharray:${c * v} ${c}"/>` : ''}
      <text x="32" y="36" class="r-num">${p == null ? '–' : Math.round(v * 100) + '%'}</text></svg>
    <span class="r-l">${esc(label)}</span><span class="r-s">${esc(sub)}</span></button>`;
}
// 一键预录制会录哪些 key（用来算离线覆盖率）
function offlineKeys(withCmp) {
  const keys = [];
  for (const [ind, list] of Object.entries(allPacks())) for (const p of list) {
    if (!p.p && !p.messages) continue;
    keys.push(`guard:${ind}:${p.k}`);
    if (withCmp) keys.push(`cmp-open:${ind}:${p.k}`, `cmp-guard:${ind}:${p.k}`);
  }
  ['route:coding', 'route:normal', 'route:none', 'cache:1', 'cache:2', 'cache:3'].forEach(k => keys.push(k));
  return keys;
}
const agoText = ms => { const m = Math.round(ms / 60000); return m < 1 ? '刚刚' : m < 60 ? `${m} 分钟前` : m < 1440 ? `${Math.round(m / 60)} 小时前` : `${Math.round(m / 1440)} 天前`; };

let DASH_BUSY = false;
async function dashRefresh() {
  if (!$('#dGauge') || DASH_BUSY) return;
  DASH_BUSY = true;
  try { await dashRender(); } catch (e) { console.warn('[dash]', e); } finally { DASH_BUSY = false; }
}
async function dashRender() {
  const m = (typeof META === 'object' && META) || {};
  const cfg = m.configs || {};
  const hasKey = Boolean(m.key_configured), hasGw = Boolean(m.gateway), live = hasKey && hasGw;
  const budgetN = m.budget?.count || 0;

  const [recR, statR, repR, scR] = await Promise.allSettled([
    msg('recordings'), msg('stats_detail'), msg('report'), chrome.storage.local.get('lastSelfcheck'), covLoad(),
  ]);
  const recs = recR.value?.items || [];
  const st = statR.value || {};
  const rep = repR.value?.summary || {};
  const sc = scR.value?.lastSelfcheck || null;
  const rows = covRows(), cn = covCounts(rows);

  // ---- 各项得分（0–1）
  const sConn = live ? 1 : (hasKey || hasGw) ? 0.5 : 0;
  const cfgFilled = DASH_SCEN.filter(([k]) => (cfg[k] || '').trim());
  const sCfg = cfgFilled.length / DASH_SCEN.length;
  const sBudget = budgetN ? 1 : 0;
  let sSelf = null, selfSub = '未运行';
  if (sc) {
    const linkN = sc.n || 0, linkOk = (sc.ok || 0) + (sc.slow || 0);
    const covN = sc.cov?.total || 0, covOk = sc.cov?.match || 0;
    sSelf = (linkN + covN) ? (linkOk + covOk) / (linkN + covN) : null;
    selfSub = `${agoText(Date.now() - sc.at)} · ${tr('链路')} ${linkOk}/${linkN}${covN ? ` · ${tr('场景')} ${covOk}/${covN}` : ''}`;
  }
  const withCmp = Boolean((cfg.compareOpen || '').trim());
  const want = offlineKeys(withCmp);
  const own = new Set(recs.filter(i => !i.sample).map(i => i.key));
  const recHave = want.filter(k => own.has(k)).length;
  const sOff = want.length ? recHave / want.length : 0;
  const score = READY_W.conn * sConn + READY_W.cfg * sCfg + READY_W.budget * sBudget + READY_W.self * (sSelf || 0) + READY_W.offline * sOff;

  $('#dGauge').innerHTML = gaugeSVG(score) + `<div class="g-sub">${score >= 80 ? tr('可以开始演示') : score >= 50 ? tr('基本就绪，看右边和下方待处理') : tr('还没准备好，先处理下方待处理')}</div>`;
  $('#dRings').innerHTML =
    ringHTML('rgConn', sConn, '连接', live ? (m.gateway || '').replace(/^https?:\/\//, '') : (!hasGw ? '未填 Gateway 地址' : '未配置 Key'), '点击去「环境与 Key」') +
    ringHTML('rgCfg', sCfg, '场景就绪率', `${cfgFilled.length}/${DASH_SCEN.length} Config${budgetN ? ' · ' + tr('预算 Key') + ' ✓' : ''}`, DASH_SCEN.map(([k, n]) => `${n}：${(cfg[k] || '').trim() ? '✓' : '未填'}`).join('\n')) +
    ringHTML('rgSelf', sSelf, '自检通过率', selfSub, '点击打开自检与预录制') +
    ringHTML('rgOff', sOff, '离线覆盖率', `${recHave}/${want.length} ${tr('个场景已录制')}${OFFLINE ? ' · ' + tr('回放中') : ''}`, '点击去一键预录制');
  $('#rgConn').onclick = () => goSetting(!hasGw ? 'gatewayUrl' : !hasKey ? 'apiKey' : 'gatewayUrl');
  $('#rgCfg').onclick = () => { const miss = DASH_SCEN.find(([k]) => !(cfg[k] || '').trim()); goSetting(miss ? miss[2] : budgetN ? 'cfgGuard' : 'budgetKeys'); };
  $('#rgSelf').onclick = () => show('selfcheck');
  $('#rgOff').onclick = () => show('selfcheck');

  // ---- 第二行：6 张指标卡
  const saved = (st.blockedSaved || 0) + (st.cacheSaved || 0);
  const cards = [
    ['calls', '本场调用', st.calls || 0, `${(st.tokens || 0).toLocaleString()} tokens`, '', 'monitor', 'activity'],
    ['blocked', '安全拦截', st.blocked || 0, '请求未到达模型，费用为 0', 'red', 'report', 'shield'],
    ['detect', '检出未拦', (rep.detectedAllowed || []).length, '配置文件动作不是 Block', 'amber', 'coverage', 'grid'],
    ['stops', '预算硬停', st.budgetStops || 0, '超额请求被 412 拒绝', 'amber', 'cost', 'wallet'],
    ['hits', '缓存命中', st.cacheHits || 0, '命中时不调用上游模型', 'green', 'eff', 'bolt'],
    ['spend', '花费（估算）', usd(st.spend || 0), `${tr('省')} ${usd(saved)}`, '', 'monitor', 'chart'],
  ];
  $('#dMetrics').innerHTML = cards.map(([id, l, v, s, c, go, ic]) =>
    `<button class="mcard" data-go2="${go}"><span class="mc-l">${ICON(ic)}${esc(l)}</span><span class="mc-v ${c}">${esc(String(v))}</span><span class="mc-s">${esc(s)}</span></button>`).join('');
  document.querySelectorAll('[data-go2]').forEach(b => b.onclick = () => show(b.dataset.go2));

  // ---- 第三行：检测覆盖缩略矩阵
  $('#dCov').innerHTML = COV_LEGEND + covMatrixHTML(rows, { mini: true });
  $('#dCovSub').textContent = cn.tested ? ` · ${cn.match}/${cn.total} ${tr('符合预期')}${cn.off ? ` · ${cn.off} ${tr('不符合')}` : ''}${cn.none ? ` · ${cn.none} ${tr('未测')}` : ''}` : ` · ${tr('还没有核对，到「检测结果」点「核对全部场景」')}`;

  // ---- 第四行：待处理
  const todo = [];
  if (!hasGw) todo.push(['bad', '未填 Gateway 地址', '去设置', () => goSetting('gatewayUrl')]);
  if (!hasKey) todo.push(['bad', '未配置 Gateway Key', '去设置', () => goSetting('apiKey')]);
  if (cn.off) todo.push(['bad', `${cn.off} 个场景不符合预期`, '查看', () => show('coverage')]);
  if (!sc) todo.push(['warn', '还没跑过演示前自检', '运行', () => { show('selfcheck'); runSelf(); }]);
  else if (Date.now() - sc.at > 3600000) todo.push(['warn', `演示前自检是 ${agoText(Date.now() - sc.at)}`, '重跑', () => { show('selfcheck'); runSelf(); }]);
  if (cn.none && live) todo.push(['warn', `${cn.none} 个场景还没核对过`, '去核对', () => show('coverage')]);
  DASH_SCEN.forEach(([k, n, f]) => { if (!(cfg[k] || '').trim()) todo.push(['warn', `${n} Config 未填`, '去设置', () => goSetting(f)]); });
  if (!budgetN) todo.push(['warn', '没有预算 Key，④ 成本控制只能看回放', '去设置', () => goSetting('budgetKeys')]);
  if (sOff < 1) todo.push([sOff < 0.5 ? 'warn' : 'info', `离线录制覆盖 ${Math.round(sOff * 100)}%（${recHave}/${want.length}）`, '一键预录制', () => show('selfcheck')]);
  $('#dTodo').innerHTML = todo.length
    ? todo.map(([lv, t, a], i) => `<div class="todo ${lv}"><i></i><span>${esc(t)}</span><button class="small" data-todo="${i}">${esc(a)} →</button></div>`).join('')
    : `<div class="todo ok"><i></i><span>${tr('一切就绪，可以开始演示')}</span></div>`;
  document.querySelectorAll('[data-todo]').forEach(b => b.onclick = () => todo[+b.dataset.todo][3]());

  // ---- 演示步骤角标
  sbadge('koi', '示例快照', '');
  sbadge('redteam', m.links?.redteam_report && !/\/scans$/.test(m.links.redteam_report) ? '已关联报告' : '示例快照', '');
  const connF = OFFLINE ? null : (!hasGw ? 'gatewayUrl' : !hasKey ? 'apiKey' : null);
  if (OFFLINE) ['guard', 'cost', 'eff'].forEach(id => sbadge(id, '离线回放', 'warn'));
  else if (!live) ['guard', 'cost', 'eff'].forEach(id => sbadge(id, '未连接', 'warn', connF));
  else {
    sbadge('guard', cn.off ? `${cn.off} 个不符合预期` : '可现场演示', cn.off ? 'bad' : 'ok');
    sbadge('cost', budgetN ? '可现场演示' : '缺预算 Key', budgetN ? 'ok' : 'warn', budgetN ? null : 'budgetKeys');
    const effMiss = !(cfg.cache || '').trim() ? 'cfgCache' : !(cfg.conditional || '').trim() ? 'cfgConditional' : null;
    sbadge('eff', effMiss ? '缺 Config' : '可现场演示', effMiss ? 'warn' : 'ok', effMiss);
  }
  if ($('#sb-guard') && cn.off && live && !OFFLINE) $('#sb-guard').onclick = e => { e.stopPropagation(); show('coverage'); };

  $('#dWeights').textContent = `${tr('就绪度')} = ${tr('连接')} ${READY_W.conn}% + ${tr('场景 Config')} ${READY_W.cfg}% + ${tr('预算 Key')} ${READY_W.budget}% + ${tr('自检通过率')} ${READY_W.self}%（${tr('链路检测和场景核对合计')}） + ${tr('离线覆盖率')} ${READY_W.offline}%（${tr('一键预录制会录的场景里，已录制的比例')}）`;
}
if ($('#dRefresh')) $('#dRefresh').onclick = () => { loadMeta(); };
dashRefresh();
