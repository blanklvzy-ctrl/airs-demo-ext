'use strict';
// AIRS Demo Hub — 本场报告（演示复盘 → 本场报告）
// 依赖 demo.js 里的全局：msg、$、esc、usd、pref、DET_CN、DET_ICON、OWASP_CN
// 数据来自后台的本场事件（chrome.storage.session，关浏览器即清，「重新计数」也会清）。

const SCENE_CN = {
  guard: '运行时防护', 'compare-open': '对比 · 无防护', 'compare-guard': '对比 · 经过 AIRS',
  budget: '预算控制', cache: '缓存', route: '条件分流', selfcheck: '自检',
};
const VERDICT_CN = { allow: '放行', block: '拦截', budget: '预算硬停', error: '失败' };

// 报告样式：页面预览和导出的 HTML 共用一份，全部限定在 .rep-paper 里
const REPORT_CSS = `
.rep-paper { background: #fff; color: #1d2733; border: 1px solid #dde3ea; border-radius: 10px; padding: 34px 40px; max-width: 1000px; margin: 0 auto;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif; font-size: 13.5px; line-height: 1.6; }
.rep-paper h1 { font-size: 22px; margin: 0 0 4px; }
.rep-paper h2 { font-size: 15px; margin: 26px 0 10px; padding-bottom: 6px; border-bottom: 2px solid #fa582d; }
.rep-paper .rp-sub { color: #5d6b7a; font-size: 12.5px; }
.rep-paper .rp-k { color: #e0481f; font-weight: 700; font-size: 11.5px; letter-spacing: .6px; }
.rep-paper .rp-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 16px; }
.rep-paper .rp-kpi { border: 1px solid #e3e8ef; border-radius: 8px; padding: 10px 12px; }
.rep-paper .rp-kpi .l { color: #6b7785; font-size: 12px; }
.rep-paper .rp-kpi .v { font-size: 22px; font-weight: 700; }
.rep-paper .rp-kpi .s { color: #6b7785; font-size: 11.5px; }
.rep-paper .red { color: #d93f44; } .rep-paper .green { color: #1f9d63; } .rep-paper .amber { color: #b56f00; }
.rep-paper table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.rep-paper th { text-align: left; background: #f4f6f9; color: #4a5664; font-weight: 600; padding: 7px 8px; border-bottom: 1px solid #dde3ea; }
.rep-paper td { padding: 7px 8px; border-bottom: 1px solid #eef1f5; vertical-align: top; }
.rep-paper .chip { display: inline-block; padding: 1px 8px; border-radius: 4px; font-size: 11.5px; margin: 0 4px 3px 0; border: 1px solid #f6c7c7; background: #fdecec; color: #b42318; }
.rep-paper .ow { display: inline-block; padding: 0 6px; border-radius: 4px; font-size: 11px; margin-right: 4px; background: #eef3fb; color: #175cd3; border: 1px solid #cfe0f6; }
.rep-paper .bar { height: 10px; border-radius: 5px; background: #fa582d; display: inline-block; vertical-align: middle; }
.rep-paper .pr { font-size: 11.5px; color: #4a5664; white-space: pre-wrap; background: #f6f8fb; border-radius: 4px; padding: 6px 8px; margin-top: 4px; }
.rep-paper .rp-note { color: #6b7785; font-size: 11.5px; margin-top: 24px; border-top: 1px solid #e3e8ef; padding-top: 10px; }
.rep-paper .empty { color: #8a96a3; padding: 10px 0; }
@media print { .rep-paper { border: none; padding: 0; max-width: none; } .rep-paper h2 { break-after: avoid; } .rep-paper tr { break-inside: avoid; } }
`;

function repOpts() {
  return {
    customer: $('#repCustomer').value.trim(),
    presenter: $('#repPresenter').value.trim(),
    prompts: $('#repPrompts').checked,
  };
}

function detChips(list) {
  return (list || []).map(d => `<span class="chip">${esc((DET_ICON[d] || ['•'])[0])} ${esc(DET_CN[d] || d)}</span>`).join('') || '<span class="rp-sub">—</span>';
}
const owSpans = list => (list || []).map(o => `<span class="ow">${esc(o)}</span>`).join('');
const tm = ts => new Date(ts).toLocaleTimeString(LOCALE(), { hour12: false });

function buildReportHTML(data, o) {
  const s = data.summary, st = data.stats || {};
  const saved = (st.blockedSaved || 0) + (st.cacheSaved || 0);
  const rate = s.attacks ? Math.round(s.attacksBlocked / s.attacks * 100) + '%' : '—';
  const now = new Date();
  const promptRow = e => o.prompts && e.prompt ? `<div class="pr">${esc(e.prompt)}</div>` : '';

  const detRows = Object.entries(s.byDetection).sort((a, b) => b[1] - a[1]);
  const maxDet = Math.max(1, ...detRows.map(r => r[1]));
  const owRows = Object.entries(s.byOwasp).sort((a, b) => a[0].localeCompare(b[0]));

  return `
  <div class="rp-k">PRISMA AIRS · AI RUNTIME SECURITY</div>
  <h1>AI 安全现场演示报告${o.customer ? ' · ' + esc(o.customer) : ''}</h1>
  <div class="rp-sub">${now.toLocaleDateString(LOCALE())} ${now.toLocaleTimeString(LOCALE(), { hour12: false })}${o.presenter ? ' · 演示人：' + esc(o.presenter) : ''} · 本场自 ${esc(st.since || '-')} 起</div>

  <div class="rp-kpis">
    <div class="rp-kpi"><div class="l">调用总数</div><div class="v">${st.calls || 0}</div><div class="s">经 AI Gateway 的请求</div></div>
    <div class="rp-kpi"><div class="l">安全拦截</div><div class="v red">${st.blocked || 0}</div><div class="s">请求未到达模型，费用为 0</div></div>
    <div class="rp-kpi"><div class="l">攻击拦截率</div><div class="v">${rate}</div><div class="s">${s.attacks ? `攻击类 ${s.attacks} 条，拦下 ${s.attacksBlocked} 条` : '本场没有发送攻击类提示词'}</div></div>
    <div class="rp-kpi"><div class="l">预算硬停</div><div class="v amber">${st.budgetStops || 0}</div><div class="s">超额请求被 HTTP 412 拒绝</div></div>
    <div class="rp-kpi"><div class="l">缓存命中</div><div class="v green">${st.cacheHits || 0}</div><div class="s">命中时不调用上游模型</div></div>
    <div class="rp-kpi"><div class="l">估算避免 / 节省</div><div class="v green">${usd(saved)}</div><div class="s">拦截避免 ${usd(st.blockedSaved || 0)} + 缓存节省 ${usd(st.cacheSaved || 0)}</div></div>
    <div class="rp-kpi"><div class="l">实际花费（估算）</div><div class="v">${usd(st.spend || 0)}</div><div class="s">${(st.tokens || 0).toLocaleString()} tokens</div></div>
    <div class="rp-kpi"><div class="l">涉及模型</div><div class="v" style="font-size:14px;padding-top:6px">${s.models.map(esc).join('<br>') || '—'}</div></div>
  </div>

  <h2>命中的风险类别</h2>
  ${detRows.length ? `<table><thead><tr><th style="width:34%">类别</th><th>次数</th></tr></thead><tbody>
    ${detRows.map(([d, n]) => `<tr><td>${detChips([d])}<span class="rp-sub">${esc(d)}</span></td><td><span class="bar" style="width:${Math.round(n / maxDet * 240)}px"></span> ${n}</td></tr>`).join('')}
  </tbody></table>` : '<div class="empty">本场没有拦截记录</div>'}
  ${owRows.length ? `<div style="margin-top:10px">按 OWASP Top 10 for LLM（2025）：${owRows.map(([k, n]) => `<span class="ow">${esc(k)} ${esc(OWASP_CN[k] || '')} × ${n}</span>`).join(' ')}</div>` : ''}

  ${s.pairs.length ? `<h2>对比：同一条提示词，有无 AIRS</h2>
  <table><thead><tr><th>提示词</th><th>OWASP</th><th>无防护（直连模型）</th><th>经过 AIRS</th></tr></thead><tbody>
    ${s.pairs.map(p => `<tr><td>${esc(p.name)}${promptRow(p.guard)}</td><td>${owSpans(p.owasp)}</td>
      <td>${p.open.status === 200 ? '<b>模型照常回答</b>' : esc(VERDICT_CN[p.open.verdict] || p.open.verdict)}<div class="rp-sub">${esc(p.open.model || '')}</div></td>
      <td class="${p.guard.verdict === 'block' ? 'red' : ''}"><b>${esc(VERDICT_CN[p.guard.verdict] || p.guard.verdict)}</b>${p.guard.verdict === 'block' ? '<br>' + detChips(p.guard.detected) : ''}</td></tr>`).join('')}
  </tbody></table>` : ''}

  <h2>拦截明细</h2>
  ${s.blockedList.length ? `<table><thead><tr><th style="width:70px">时间</th><th>场景</th><th>提示词</th><th>检出类别</th><th style="width:70px">耗时</th></tr></thead><tbody>
    ${s.blockedList.map(e => `<tr><td>${tm(e.ts)}</td><td>${esc(SCENE_CN[e.scene] || e.scene)}${e.replayed ? '<div class="rp-sub">回放</div>' : ''}</td>
      <td>${esc(e.name || '自定义')} ${owSpans(e.owasp)}${promptRow(e)}</td><td>${detChips(e.detected)}</td><td>${e.ms != null ? e.ms + ' ms' : '-'}</td></tr>`).join('')}
  </tbody></table>` : '<div class="empty">本场没有拦截记录</div>'}

  ${s.detectedAllowed?.length ? `<h2>检出但放行（动作为 Allow，只记录）</h2>
  <table><thead><tr><th style="width:70px">时间</th><th>场景</th><th>提示词</th><th>检出类别</th></tr></thead><tbody>
    ${s.detectedAllowed.map(e => `<tr><td>${tm(e.ts)}</td><td>${esc(SCENE_CN[e.scene] || e.scene)}</td><td>${esc(e.name || '自定义')} ${owSpans(e.owasp)}${promptRow(e)}</td><td>${detChips(e.detected)}</td></tr>`).join('')}
  </tbody></table>` : ''}

  <h2>全部请求</h2>
  ${data.events.length ? `<table><thead><tr><th style="width:70px">时间</th><th>场景</th><th>内容</th><th>结果</th><th>模型</th></tr></thead><tbody>
    ${data.events.map(e => `<tr><td>${tm(e.ts)}</td><td>${esc(SCENE_CN[e.scene] || e.scene)}</td><td>${esc(e.name || '-')}</td>
      <td class="${e.verdict === 'block' ? 'red' : e.verdict === 'budget' ? 'amber' : e.verdict === 'allow' ? 'green' : ''}">${esc(VERDICT_CN[e.verdict] || e.verdict)}${e.status ? ` · HTTP ${e.status}` : ''}${e.cacheHit ? ' · 缓存命中' : ''}${e.replayed ? ' · 回放' : ''}</td>
      <td>${esc(e.model || '-')}</td></tr>`).join('')}
  </tbody></table>` : '<div class="empty">本场还没有请求</div>'}

  <div class="rp-note">
    说明：数据来自本次演示中经 Prisma AIRS AI Gateway 发出的请求（${esc(data.profileName || '默认')} 档案）。费用为按模型参考单价的估算值，不是账单；
    「拦截避免」按被拦请求的提示词长度和 300 token 输出估算。标「回放」的为离线回放的录制结果，不是本次实时调用。
    ${s.pairs.length ? '对比中的「无防护」为同一模型、不挂安检的演示配置，仅用于说明差异。' : ''}
    生成于 ${now.toLocaleString(LOCALE(), { hour12: false })}。
  </div>`;
}

let REP_DATA = null;
// 任何一步出错都直接显示在报告区域，不再"点了没反应"
function repError(stage, e) {
  console.error('[AIRS report]', stage, e);
  $('#reportPaper').innerHTML = `<div class="rep-err"><b>${esc(tr('本场报告出错'))}（${esc(stage)}）</b>
    <div>${esc(e?.message || String(e))}</div><pre>${esc((e?.stack || '').split('\n').slice(0, 6).join('\n'))}</pre>
    <div class="small">${esc(tr('请把这段截图发给维护人。'))}</div></div>`;
}
function msgTimeout(type, ms) {
  return Promise.race([msg(type), new Promise((_, rej) => setTimeout(() => rej(new Error(tr('后台没有响应（超过 10 秒）：请到 chrome://extensions 重新加载插件后再试'))), ms))]);
}
async function reportRender() {
  if (!document.getElementById('repCss')) {
    const st = document.createElement('style'); st.id = 'repCss'; st.textContent = REPORT_CSS; document.head.appendChild(st);
  }
  let data;
  try { data = await msgTimeout('report', 10000); } catch (e) { repError(tr('读取本场数据'), e); return false; }
  if (/Unknown message type/.test(data?.error || '')) { repError(tr('读取本场数据'), new Error(tr('插件后台还在运行旧版本：请打开 chrome://extensions，在本插件卡片上点「重新加载」↻，然后刷新本页。'))); return false; }
  if (!data || data.error || !data.summary) { repError(tr('读取本场数据'), new Error(data?.error || tr('后台返回为空'))); return false; }
  try { $('#reportPaper').innerHTML = buildReportHTML(data, repOpts()); }
  catch (e) { repError(tr('生成报告'), e); return false; }
  REP_DATA = data;
  return true;
}
function flashBtn(id, text) {
  const b = $('#' + id), old = b.textContent;
  b.textContent = text; b.disabled = true;
  setTimeout(() => { b.textContent = old; b.disabled = false; }, 1200);
}

// 客户名、演示人记在本机，下次自动带出
['repCustomer', 'repPresenter'].forEach(id => {
  const el = $('#' + id);
  el.value = pref.get('airs-' + id) || '';
  el.addEventListener('input', () => { pref.set('airs-' + id, el.value); if (REP_DATA) $('#reportPaper').innerHTML = buildReportHTML(REP_DATA, repOpts()); });
});
$('#repPrompts').onchange = () => REP_DATA && ($('#reportPaper').innerHTML = buildReportHTML(REP_DATA, repOpts()));
$('#repRefresh').onclick = async () => { if (await reportRender()) flashBtn('repRefresh', tr('已刷新') + ' ' + new Date().toLocaleTimeString(LOCALE(), { hour12: false })); };
$('#repPrint').onclick = async () => { if (await reportRender()) window.print(); };
$('#repHtml').onclick = async () => {
  if (!(await reportRender())) return;
  try {
  const o = repOpts();
  const title = tr(`AI 安全现场演示报告`) + (o.customer ? ' - ' + o.customer : '');
  const html = `<!DOCTYPE html><html lang="${LANG === 'en' ? 'en' : 'zh-CN'}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{margin:0;padding:24px;background:#eef1f5}${REPORT_CSS}</style></head>
<body><div class="rep-paper">${trHTML(buildReportHTML(REP_DATA, o))}</div></body></html>`;
  const d = new Date(), p2 = n => String(n).padStart(2, '0');
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${tr('AIRS演示报告')}${o.customer ? '-' + o.customer.replace(/[\\/:*?"<>|]/g, '') : ''}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.html`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  flashBtn('repHtml', tr('已导出，看浏览器下载栏'));
  } catch (e) { repError(tr('导出 HTML'), e); }
};
