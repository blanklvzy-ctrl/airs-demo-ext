'use strict';
// AIRS Demo Hub — 外壳（v1.8）：线性 SVG 图标、分组菜单、图标栏模式、顶栏档案切换
// 在 demo.js 之前加载；点击事件里调用的 show / msg / loadMeta 等是 demo.js 的全局函数，运行时才用到

// ---------------------------------------------------------------- 图标（24×24 线性，stroke = currentColor）
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.6-.6-.6-2.6z"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5.5 3.5-5.5 3.5z"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m17 6 3 3"/><path d="m14.5 8.5 2 2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
  book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20"/><path d="M8 7h8M8 11h6"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M16 15h2"/><path d="M6 6V5a2 2 0 0 1 2-2h9"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  file: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M8.5 13h7M8.5 17h5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  rail: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
  screen: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  logo: '<path d="M12 2.5 3.5 7v10L12 21.5 20.5 17V7z"/><path d="M12 7.5 7.5 10v5L12 17.5l4.5-2.5v-5z"/>',
};
function ICON(name, cls) {
  return `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// ---------------------------------------------------------------- 菜单结构
const NAV = [
  { id: 'overview', t: '总览', s: '就绪度 · 本场数据', icon: 'home' },
  { g: 'prep', t: '演示准备', icon: 'wrench', items: [
    { id: 'settings', t: '环境与 Key', s: 'Gateway · Key · Config', icon: 'key' },
    { id: 'selfcheck', t: '自检与预录制', s: '实时链路 · 离线兜底', icon: 'check' },
    { id: 'talk', t: '场景库', s: '讲点 · 提示词包', icon: 'book' },
  ] },
  { g: 'flow', t: '演示流程', icon: 'play', items: [
    { id: 'koi', n: '①', t: '发现', s: 'KOI · 终端 AI 资产', icon: 'radar' },
    { id: 'redteam', n: '②', t: '上线前', s: 'Red Teaming', icon: 'target' },
    { id: 'guard', n: '③', t: '运行时防护', s: 'Gateway + Runtime', icon: 'shield' },
    { id: 'cost', n: '④', t: '成本控制', s: '两层预算 · 412', icon: 'wallet' },
    { id: 'eff', n: '⑤', t: '效率与路由', s: '缓存 · 分流', icon: 'bolt' },
  ] },
  { g: 'review', t: '演示复盘', icon: 'chart', items: [
    { id: 'coverage', t: '检测结果', s: '预期 vs 实际 · 覆盖矩阵', icon: 'grid' },
    { id: 'monitor', t: '用量监控', s: '按模型 · 费用估算', icon: 'activity' },
    { id: 'report', t: '本场报告', s: '拦截 · 对比 · 导出', icon: 'file' },
  ] },
];
const NAV_GROUP_OF = {};
NAV.forEach(n => (n.items || []).forEach(i => { NAV_GROUP_OF[i.id] = n.g; }));

function navItemHTML(i) {
  return `<a class="nav-item" href="#${i.id}" data-id="${i.id}" title="${i.t}">
    ${ICON(i.icon)}<span class="nt"><b>${i.n ? `<span class="nn">${i.n}</span>` : ''}${i.t}</b><small>${i.s}</small></span>
    <em class="nbadge" id="nb-${i.id}" hidden></em><i class="ndot" id="nd-${i.id}"></i></a>`;
}
function navBuild() {
  const tree = document.getElementById('navTree');
  if (!tree) return;
  tree.innerHTML = NAV.map(n => n.items
    ? `<div class="nav-g" data-g="${n.g}">
        <button class="nav-gh" data-g="${n.g}" title="${n.t}">${ICON(n.icon)}<span>${n.t}</span><em class="nbadge" id="ngb-${n.g}" hidden></em>${ICON('chevron', 'chev')}</button>
        <div class="nav-gi"><div class="nav-fly-t">${n.t}</div>${n.items.map(navItemHTML).join('')}</div>
      </div>`
    : `<div class="nav-g single">${navItemHTML(n)}</div>`).join('');
  navApplyOpen();
}
// 分组展开状态记在本机；当前页所在的组总是展开
function navOpenState() { try { return JSON.parse(localStorage.getItem('airs-nav-open') || '{}'); } catch (e) { return {}; } }
function navApplyOpen(curGroup) {
  const st = navOpenState();
  document.querySelectorAll('.nav-g[data-g]').forEach(el => {
    const g = el.dataset.g;
    el.classList.toggle('open', g === curGroup || st[g] !== false);
  });
}
function navToggleGroup(g) {
  const st = navOpenState();
  const el = document.querySelector(`.nav-g[data-g="${g}"]`);
  const open = !el.classList.contains('open');
  st[g] = open;
  try { localStorage.setItem('airs-nav-open', JSON.stringify(st)); } catch (e) {}
  el.classList.toggle('open', open);
}
function navSetActive(id) {
  document.querySelectorAll('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.id === id));
  document.querySelectorAll('.nav-g[data-g]').forEach(el => el.classList.toggle('has-active', el.dataset.g === NAV_GROUP_OF[id]));
  if (NAV_GROUP_OF[id]) {
    const el = document.querySelector(`.nav-g[data-g="${NAV_GROUP_OF[id]}"]`);
    if (el) el.classList.add('open');
  }
  const g = NAV_GROUP_OF[id] ? NAV.find(n => n.g === NAV_GROUP_OF[id]) : null;
  const cg = document.getElementById('crumbG');
  if (cg) cg.textContent = g ? g.t : 'Prisma AIRS';
}

// 菜单状态圆点：ok 可现场演示 / warn 缺 Config / off 仅离线（快照或离线回放）
function navDot(id, cls, tip) {
  const el = document.getElementById('nd-' + id);
  if (!el) return;
  el.className = 'ndot ' + (cls || '');
  el.title = tip || '';
}
function navBadge(id, n, tip) {
  const el = document.getElementById('nb-' + id);
  if (!el) return;
  el.hidden = !n;
  el.textContent = n > 99 ? '99+' : n || '';
  el.title = tip || '';
}
// 由 demo.js / coverage.js 在数据变化时调用
function navBadges() {
  const m = (typeof META === 'object' && META) || {};
  const cfg = m.configs || {}, live = Boolean(m.key_configured && m.gateway);
  const off = typeof OFFLINE !== 'undefined' && OFFLINE;
  navDot('koi', 'off', '示例快照'); navDot('redteam', 'off', '示例快照');
  if (off) ['guard', 'cost', 'eff'].forEach(id => navDot(id, 'off', '离线回放'));
  else if (!live) ['guard', 'cost', 'eff'].forEach(id => navDot(id, 'warn', '未连接 Gateway'));
  else {
    navDot('guard', 'ok', (cfg.guard || '').trim() ? '可现场演示' : '可现场演示（用 Key 默认 Config）');
    navDot('cost', m.budget?.count ? 'ok' : 'warn', m.budget?.count ? '可现场演示' : '缺预算 Key');
    const effMiss = !(cfg.cache || '').trim() || !(cfg.conditional || '').trim();
    navDot('eff', effMiss ? 'warn' : 'ok', effMiss ? '缺缓存 / 分流 Config' : '可现场演示');
  }
  // 红色角标：不符合预期的场景数（检测结果）
  if (typeof covRows === 'function') {
    const n = covCounts(covRows());
    navBadge('guard', n.off, `${n.off} 个场景不符合预期`);
    navBadge('coverage', n.off, `${n.off} 个场景不符合预期`);
    const gb = document.getElementById('ngb-flow');
    if (gb) { gb.hidden = !n.off; gb.textContent = n.off; }
  }
}

// ---------------------------------------------------------------- 顶栏档案切换
let PROF_LIST = [];
async function profMenuOpen() {
  const box = document.getElementById('profBox');
  if (box.classList.contains('open')) { box.classList.remove('open'); return; }
  try { const r = await msg('list_profiles'); PROF_LIST = r.profiles; PROF_LIST.cur = r.current; } catch (e) { PROF_LIST = []; }
  const m = (typeof META === 'object' && META) || {};
  document.getElementById('profMenu').innerHTML = `
    <div class="pm-h">环境档案</div>
    ${PROF_LIST.map(p => `<button class="pm-i ${p.id === PROF_LIST.cur ? 'cur' : ''}" data-prof="${esc(p.id)}">${ICON('user')}<span>${esc(p.name)}</span>${p.id === PROF_LIST.cur ? '<b>当前</b>' : ''}</button>`).join('')}
    <div class="pm-sep"></div>
    <div class="pm-info"><span class="dot ${m.key_configured ? 'ok' : 'bad'}"></span>${m.key_configured ? '已连接' : '未配置 Key'} · <span class="mono">${esc((m.gateway || '未填 Gateway 地址').replace(/^https?:\/\//, ''))}</span></div>
    <button class="pm-i" data-prof-manage>${ICON('key')}<span>管理档案与 Key…</span></button>`;
  box.classList.add('open');
}
async function profSwitch(id) {
  document.getElementById('profBox').classList.remove('open');
  if (id === PROF_LIST.cur) return;
  await msg('switch_profile', { id });
  await loadMeta();
  if (typeof refreshStats === 'function') refreshStats();
  if (document.querySelector('#s-settings.active') && typeof setLoadProfiles === 'function') setLoadProfiles();
}

document.addEventListener('click', e => {
  const gh = e.target.closest('.nav-gh');
  if (gh) { if (!document.body.classList.contains('rail')) navToggleGroup(gh.dataset.g); return; }
  const it = e.target.closest('.nav-item');
  if (it) { e.preventDefault(); show(it.dataset.id); document.activeElement?.blur?.(); return; }
  if (e.target.closest('#profBtn')) { profMenuOpen(); return; }
  const p = e.target.closest('[data-prof]');
  if (p) { profSwitch(p.dataset.prof); return; }
  if (e.target.closest('[data-prof-manage]')) { document.getElementById('profBox').classList.remove('open'); show('settings'); return; }
  if (!e.target.closest('#profBox')) document.getElementById('profBox')?.classList.remove('open');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.getElementById('profBox')?.classList.remove('open'); });

// 顶栏图标
function shellIcons() {
  document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ICON(el.dataset.ic); });
}
navBuild();
shellIcons();
