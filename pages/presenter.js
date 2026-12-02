'use strict';
// 演讲者窗口：和演示中心主窗口通过 BroadcastChannel('airs-presenter') 同步
// 主窗口 → 这里：{ type:'state', id, steps, talk, next, prompts, lang }
// 这里 → 主窗口：{ type:'hello' } / { type:'go', id } / { type:'nav', dir } / { type:'bye' }

const $ = s => document.querySelector(s);
const bc = new BroadcastChannel('airs-presenter');

// 每步建议时长（分钟），合计约 15 分钟
const TARGET = { overview: 1, koi: 2, redteam: 2, guard: 4, cost: 3, eff: 3 };
let STATE = null;
let startAt = null;            // 总计时起点：第一次收到演示步骤时开始
let stepId = null, stepAt = null;
const spent = {};              // 每步累计用时（毫秒）

const fmt = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const totalTarget = () => Object.values(TARGET).reduce((a, b) => a + b, 0);

function enterStep(id) {
  const now = Date.now();
  if (stepId && stepAt) spent[stepId] = (spent[stepId] || 0) + (now - stepAt);
  stepId = id; stepAt = now;
  if (!startAt && TARGET[id] !== undefined) startAt = now;
}

function render() {
  if (!STATE) return;
  const st = STATE;
  $('#pTitle').textContent = st.title || st.id;
  $('#pTalk').innerHTML = st.talk || `<span class="muted">${tr('这一页没有讲点')}</span>`;
  $('#pNext').innerHTML = st.next ? `<b>${st.next.t}</b>${st.next.q ? ' — ' + st.next.q : ''}` : '-';
  $('#pPromptsBox').style.display = st.prompts?.length ? '' : 'none';
  $('#pPrompts').innerHTML = (st.prompts || []).map(p => `<span>${p}</span>`).join('');
  const idx = st.steps.findIndex(s => s.id === st.id);
  $('#pProg').style.width = idx >= 0 ? `${(idx + 1) / st.steps.length * 100}%` : '0';
  $('#bPrev').disabled = idx <= 0;
  $('#bNext').disabled = idx < 0 || idx >= st.steps.length - 1;
  $('#pSteps').innerHTML = st.steps.map((s, i) => {
    const used = (spent[s.id] || 0) + (s.id === stepId && stepAt ? Date.now() - stepAt : 0);
    const over = TARGET[s.id] && used > TARGET[s.id] * 60000;
    return `<div class="si ${s.id === st.id ? 'on' : ''}" data-id="${s.id}"><span class="n">${i}</span><span>${s.t}</span>
      <span class="d ${over ? 'over' : ''}">${used ? fmt(used) : '-'}</span><span class="d">${TARGET[s.id] ? TARGET[s.id] + ' ' + tr('分钟') : ''}</span></div>`;
  }).join('');
  document.querySelectorAll('.si').forEach(el => el.onclick = () => bc.postMessage({ type: 'go', id: el.dataset.id }));
  tick();
}

function tick() {
  const now = Date.now();
  const stepUsed = (spent[stepId] || 0) + (stepAt ? now - stepAt : 0);
  $('#tStep').textContent = fmt(stepUsed);
  const tgt = TARGET[stepId];
  $('#tStep').classList.toggle('over', Boolean(tgt && stepUsed > tgt * 60000));
  $('#tStepTarget').textContent = tgt ? `${tr('建议')} ${tgt} ${tr('分钟')}` : '';
  const total = startAt ? now - startAt : 0;
  $('#tTotal').textContent = fmt(total);
  $('#tTotal').classList.toggle('over', total > totalTarget() * 60000);
  $('#tTotalTarget').textContent = `${tr('建议')} ${totalTarget()} ${tr('分钟')}`;
}
setInterval(tick, 1000);

bc.onmessage = e => {
  const m = e.data || {};
  if (m.type !== 'state') return;
  if (m.lang && m.lang !== LANG) setLang(m.lang);
  if (!STATE || STATE.id !== m.id) enterStep(m.id);
  STATE = m;
  render();
};

$('#bPrev').onclick = () => bc.postMessage({ type: 'nav', dir: -1 });
$('#bNext').onclick = () => bc.postMessage({ type: 'nav', dir: 1 });
$('#bReset').onclick = () => { startAt = null; for (const k in spent) delete spent[k]; stepAt = Date.now(); if (TARGET[stepId] !== undefined) startAt = stepAt; render(); };
$('#bLang').onclick = () => { setLang(LANG === 'en' ? 'zh' : 'en'); bc.postMessage({ type: 'lang', lang: LANG }); };
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); bc.postMessage({ type: 'nav', dir: 1 }); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); bc.postMessage({ type: 'nav', dir: -1 }); }
});
const bye = () => bc.postMessage({ type: 'bye' });
window.addEventListener('beforeunload', bye);
window.addEventListener('pagehide', bye);
setInterval(() => bc.postMessage({ type: 'ping' }), 2000);   // 心跳：窗口被强制关掉时主窗口也能发现

// 主题跟随主窗口
try { if (localStorage.getItem('airs-theme') === 'dark') document.body.classList.add('dark'); } catch (e) {}
try { new BroadcastChannel('airs-theme').onmessage = e => document.body.classList.toggle('dark', e.data === 'dark'); } catch (e) {}
function onLangChange() {
  $('#bLang').textContent = LANG === 'en' ? '中文' : 'EN';
  document.title = LANG === 'en' ? 'Presenter · AIRS Demo Hub' : '演讲者 · AIRS 演示中心';
  render();
}
bc.postMessage({ type: 'hello' });
