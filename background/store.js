// AIRS Demo Hub — 存储：档案、Key、本场统计、预算状态、录制、用量
// Key 默认存 chrome.storage.local；在设置里切到「只保存在本次会话」后改存 chrome.storage.session（关闭 Chrome 即清除）。

import { DEFAULT_PROFILE, emptyStats, aggregateUsage, usageEntry, GOOD_STATUS, eventEntry } from './core.js';

const local = chrome.storage.local;
const session = chrome.storage.session;

// ---------------------------------------------------------------- 档案
// 读-改-写的存储操作串行执行：3 路并行请求同时写时不会互相覆盖
const _queues = {};
export function serial(name, fn) {
  const run = (_queues[name] || Promise.resolve()).then(fn);
  _queues[name] = run.catch(() => {});
  return run;
}

export async function getProfileStore() {
  const { profiles, currentProfile } = await local.get(['profiles', 'currentProfile']);
  const profs = profiles || { default: { ...DEFAULT_PROFILE } };
  const cur = currentProfile || 'default';
  if (!profs[cur]) profs[cur] = { ...DEFAULT_PROFILE };
  return { profiles: profs, currentProfile: cur };
}

export async function saveProfiles(profiles, currentProfile) {
  await local.set(currentProfile ? { profiles, currentProfile } : { profiles });
}

export async function getCurrent() {
  const { profiles, currentProfile } = await getProfileStore();
  return { settings: profiles[currentProfile], profileId: currentProfile };
}

// ---------------------------------------------------------------- Key（按档案分开存）
export async function getKeyStoreMode() {
  const { keyStore } = await local.get('keyStore');
  return keyStore === 'session' ? 'session' : 'local';
}

function area(mode) { return mode === 'session' ? session : local; }

async function readAllKeys(mode) {
  const { keys } = await area(mode).get('keys');
  return keys || {};
}

export async function getKeys(profileId) {
  const store = await readAllKeys(await getKeyStoreMode());
  const id = profileId || (await getCurrent()).profileId;
  return store[id] || { apiKey: '', budgetKeys: [] };
}

export async function saveKeys(profileId, keysData) {
  const mode = await getKeyStoreMode();
  const store = await readAllKeys(mode);
  store[profileId] = keysData;
  await area(mode).set({ keys: store });
}

export async function deleteKeys(profileId) {
  for (const m of ['local', 'session']) {
    const store = await readAllKeys(m);
    if (store[profileId]) { delete store[profileId]; await area(m).set({ keys: store }); }
  }
}

// 切换存储位置：把已保存的 Key 搬过去，并从原位置删掉
export async function setKeyStoreMode(mode) {
  const to = mode === 'session' ? 'session' : 'local';
  const from = await getKeyStoreMode();
  if (from !== to) {
    const moving = { ...(await readAllKeys(from)), ...(await readAllKeys(to)) };
    await area(to).set({ keys: moving });
    await area(from).remove('keys');
  }
  await local.set({ keyStore: to });
  return to;
}

// ---------------------------------------------------------------- 本场统计（session，关浏览器即清）
export async function getStats() {
  const { stats } = await session.get('stats');
  return stats || emptyStats();
}
export async function saveStats(s) { await session.set({ stats: s }); }

// ---------------------------------------------------------------- 本场事件（session，关浏览器即清；最多 500 条）
let _evQ = Promise.resolve();
export function eventsAdd(res, info) {
  const run = _evQ.then(() => _eventsAdd(res, info));
  _evQ = run.catch(() => {});
  return run;
}
async function _eventsAdd(res, info) {
  const { events } = await session.get('events');
  const list = events || [];
  list.push(eventEntry(res, info));
  if (list.length > 500) list.splice(0, list.length - 500);
  await session.set({ events: list });
}
export async function eventsGet() { return (await session.get('events')).events || []; }
export async function eventsClear() { await session.remove('events'); }

// ---------------------------------------------------------------- 检测结果（每个预设保留最近一次结果；local，重开 Chrome 仍在）
export async function coverageGet() { return (await local.get('coverage')).coverage || {}; }
// 3 路并行核对时多个请求同时写：串行化，避免读-改-写互相覆盖
let _covQ = Promise.resolve();
export function coveragePut(entry) {
  const run = _covQ.then(() => _coveragePut(entry));
  _covQ = run.catch(() => {});
  return run;
}
async function _coveragePut(entry) {
  const map = await coverageGet();
  map[entry.key] = entry;
  const keys = Object.keys(map);
  if (keys.length > 400) keys.sort((a, b) => map[a].ts - map[b].ts).slice(0, keys.length - 400).forEach(k => delete map[k]);
  await local.set({ coverage: map });
}
export async function coverageClear() { await local.remove('coverage'); }

// ---------------------------------------------------------------- 攻击库：自定义提示词包
export async function getCustomPacks() { return (await local.get('customPacks')).customPacks || {}; }
export async function saveCustomPacks(p) { await local.set({ customPacks: p }); }

// ---------------------------------------------------------------- 预算状态
export async function getBudgetState() {
  const { budgetState } = await local.get('budgetState');
  return budgetState || { idx: 0, used: {}, exhausted: [] };
}
export async function saveBudgetState(bs) { await local.set({ budgetState: bs }); }

// ---------------------------------------------------------------- 录制（插件自带示例 + 自己环境录的）
let bundled = null;
async function getBundledRecordings() {
  if (bundled) return bundled;
  try { bundled = await (await fetch(chrome.runtime.getURL('recordings/recordings.json'))).json(); }
  catch (e) { bundled = {}; }
  return bundled;
}

export async function getRecordings() {
  const { recordings } = await local.get('recordings');
  return { ...(await getBundledRecordings()), ...(recordings || {}) };
}

export function saveRecording(key, item) { return serial('recordings', () => _saveRecording(key, item)); }
async function _saveRecording(key, item) {
  const { recordings } = await local.get('recordings');
  const store = recordings || {};
  store[key] = { ...item, recorded_at: new Date().toLocaleString('zh-CN') };
  await local.set({ recordings: store });
}

// ---------------------------------------------------------------- 用量监控
export function usageAdd(result, profileId) { return serial('usage', () => _usageAdd(result, profileId)); }
async function _usageAdd(result, profileId) {
  if (!result || !GOOD_STATUS.has(result.status)) return;
  const { usageData } = await local.get('usageData');
  const data = usageData || [];
  data.push(usageEntry(result, profileId));
  if (data.length > 10000) data.splice(0, data.length - 10000);
  await local.set({ usageData: data });
}

export async function usageGet(filter) {
  const { usageData } = await local.get('usageData');
  let cutoff = 0;
  if (filter === 'today') { const d = new Date(); d.setHours(0, 0, 0, 0); cutoff = d.getTime(); }
  else if (filter === '7days') cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  else if (filter === 'session') cutoff = (await session.get('sessionStart')).sessionStart || 0;
  return aggregateUsage(usageData || [], filter === 'all' ? 0 : cutoff);
}

export async function usageClear() { await local.set({ usageData: [] }); }

// ---------------------------------------------------------------- 演示结束：一键清除
// 档案（地址、Config ID 这些非敏感设置）保留；其余按选项清除
export async function clearDemoData(opts = {}) {
  const o = { keys: true, stats: true, recordings: true, ...opts };
  const done = [];
  if (o.keys) {
    await local.remove('keys'); await session.remove('keys');
    await local.remove('budgetState');
    done.push('所有档案的 Key');
  }
  if (o.stats) {
    await session.remove(['stats', 'events']);
    await local.remove(['usageData', 'budgetRun', 'lastSelfcheck', 'coverage']);
    await session.set({ sessionStart: Date.now() });
    done.push('本场统计和用量记录');
  }
  if (o.recordings) {
    await local.remove('recordings');
    done.push('你录制的离线回放（插件自带示例保留）');
  }
  return done;
}
