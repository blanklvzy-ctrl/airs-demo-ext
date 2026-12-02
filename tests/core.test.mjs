// 运行：在插件目录下执行  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classify, extractDetections, costOf, priceOf, applyStat, emptyStats, statsView,
  resolveConfig, buildLinks, budgetInfo, aggregateUsage, usageCSV, sanitizeProfile, originPattern, mask,
} from '../background/core.js';

const PRICES = { 'deepseek-chat': [0.30, 1.20], 'MiniMax-M3.1-Flash': [0.15, 0.60] };

test('classify：200 放行、446 拦截、412 区分 Key 级和 Workspace 级', () => {
  assert.equal(classify(200, '').verdict, 'allow');
  assert.equal(classify(446, '{}').verdict, 'block');
  assert.equal(classify(412, 'API Key Usage Limit Exceeded').verdict_text, '预算拦截（Key 级）');
  assert.equal(classify(412, 'Integration Usage Limit Exceeded').verdict_text, '预算拦截（Workspace / 接入级）');
});

test('classify：错误码带出上游报错原文，Cloudflare 403 单独识别', () => {
  const r = classify(404, JSON.stringify({ error: { message: 'model MiniMax-M2.7 not found' } }));
  assert.equal(r.verdict, 'error');
  assert.match(r.verdict_text, /404/);
  assert.match(r.verdict_text, /MiniMax-M2\.7/);
  assert.match(classify(403, '<html>cloudflare error code: 1010</html>').verdict_text, /Cloudflare/);
  assert.match(classify(401, '{"message":"Invalid API Key"}').verdict_text, /认证\/权限失败 HTTP 401：Invalid API Key/);
  assert.match(classify(0, '').verdict_text, /上游错误 HTTP -/);
  assert.match(classify(504, 'timeout').verdict_text, /上游超时/);
});

test('extractDetections：取出命中的检测项、判定、动作、配置文件和 Guardrail ID', () => {
  const body = {
    error: { message: 'guardrail checks failed' },
    hook_results: { before_request_hooks: [{
      id: 'pg-airs-abc', verdict: false,
      checks: [{ data: {
        category: 'malicious', action: 'block', profile_name: 'YOUR_TENANT-runtime-demo',
        prompt_detected: { injection: true, dlp: false, url_cats: {} },
        response_detected: { dlp: { patterns: ['credit card'] } },
      } }],
    }] },
  };
  const d = extractDetections(body);
  assert.deepEqual(d.detected, ['dlp', 'injection']);
  assert.deepEqual(d.category, ['malicious']);
  assert.deepEqual(d.action, ['block']);
  assert.deepEqual(d.profile, ['YOUR_TENANT-runtime-demo']);
  assert.deepEqual(d.hook, ['pg-airs-abc']);
  assert.deepEqual(extractDetections({}), {});
  assert.deepEqual(extractDetections(null), {});
});

test('costOf / priceOf：按模型单价算费用，模型名不区分大小写，未知模型用兜底价', () => {
  assert.deepEqual(priceOf('DEEPSEEK-CHAT', PRICES), [0.30, 1.20]);
  assert.deepEqual(priceOf('unknown-model', PRICES), [0.30, 1.20]);
  const c = costOf('MiniMax-M3.1-Flash', { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 }, PRICES);
  assert.ok(Math.abs(c - 0.75) < 1e-9);
  assert.equal(costOf('deepseek-chat', null, PRICES), 0);
});

test('applyStat：放行计费、缓存命中计入节省、446 估算避免费用、412 计硬停，其他状态不计', () => {
  let s = emptyStats();
  s = applyStat(s, { status: 200, cost_usd: 0.001, usage: { total_tokens: 100 } }, 'hi', PRICES);
  s = applyStat(s, { status: 200, cost_usd: 0.002, cache: 'HIT', usage: { total_tokens: 100 } }, 'hi', PRICES);
  s = applyStat(s, { status: 446 }, 'x'.repeat(300), PRICES);
  s = applyStat(s, { status: 412 }, 'hi', PRICES);
  s = applyStat(s, { status: 500 }, 'hi', PRICES);
  assert.equal(s.calls, 4);
  assert.ok(Math.abs(s.spend - 0.001) < 1e-12);
  assert.equal(s.tokens, 100);
  assert.equal(s.cacheHits, 1);
  assert.ok(Math.abs(s.cacheSaved - 0.002) < 1e-12);
  assert.equal(s.blocked, 1);
  assert.ok(s.blockedSaved > 0);
  assert.equal(s.budgetStops, 1);
  const v = statsView(s);
  assert.equal(v.allowedCosts, undefined);
  assert.ok(Math.abs(v.avgCost - 0.001) < 1e-12);
});

test('applyStat 不修改传入的对象', () => {
  const s = emptyStats();
  applyStat(s, { status: 200, cost_usd: 1, usage: { total_tokens: 1 } }, '', PRICES);
  assert.equal(s.calls, 0);
  assert.equal(s.allowedCosts.length, 0);
});

test('resolveConfig：场景名取档案里的 Config，没填返回 null', () => {
  const st = { configs: { guard: ' pc-guard ', cache: '' } };
  assert.equal(resolveConfig(st, 'guard'), 'pc-guard');
  assert.equal(resolveConfig(st, 'cache'), null);
  assert.equal(resolveConfig(st, 'pc-direct'), 'pc-direct');
  assert.equal(resolveConfig({}, 'lb'), null);
});

test('buildLinks：没填 Scan ID 时报告链接退回扫描列表', () => {
  assert.match(buildLinks({ scmBase: 'https://scm.example/' }).redteam_report, /^https:\/\/scm\.example\/ai-security\/red-teaming\/scans$/);
  assert.match(buildLinks({ redteamScanId: 'abc' }).redteam_report, /\/scans\/abc\/report\/overview$/);
});

test('budgetInfo：显示名、额度、用尽状态，Key 只显示末 4 位', () => {
  const info = budgetInfo({ budgetKeyLabels: '客服机器人, 营销助手', budgetTokenLimit: 200 },
    { budgetKeys: ['aaaa1111', 'bbbb2222'] }, { idx: 1, used: { 1: 150 }, exhausted: [1] });
  assert.equal(info.name, '营销助手');
  assert.equal(info.label, '营销助手 ****2222');
  assert.equal(info.limit, 200);
  assert.equal(info.used, 150);
  assert.equal(info.exhausted, true);
  assert.equal(budgetInfo({}, {}, {}).label, '未配置');
});

test('aggregateUsage / usageCSV：按模型汇总，早于起点的记录不算，CSV 转义逗号', () => {
  const rows = aggregateUsage([
    { ts: 10, model: 'm1', provider: 'p', profile: 'a', inputTokens: 1, outputTokens: 2, cacheTokens: 0, blocked: 0, budgetStop: 0, cost: 0.1 },
    { ts: 20, model: 'm1', provider: 'p', profile: 'a', inputTokens: 3, outputTokens: 4, cacheTokens: 0, blocked: 1, budgetStop: 0, cost: 0.2 },
    { ts: 5, model: 'm2', provider: 'p', profile: 'a', inputTokens: 9, outputTokens: 9, cacheTokens: 0, blocked: 0, budgetStop: 0, cost: 1 },
  ], 8);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].requests, 2);
  assert.equal(rows[0].inputTokens, 4);
  assert.equal(rows[0].blocked, 1);
  const csv = usageCSV([{ ...rows[0], profile: '演示,租户' }]);
  assert.match(csv.split('\n')[1], /"演示,租户"/);
});

test('sanitizeProfile：导入导出只保留设置字段，丢掉任何 Key', () => {
  const p = sanitizeProfile({ name: 'x', gatewayBaseUrl: 'https://g', apiKey: 'SECRET', keys: { a: 1 },
    configs: { guard: 'pc-1', evil: 'y', cache: 5 } });
  assert.deepEqual(p, { name: 'x', gatewayBaseUrl: 'https://g', configs: { guard: 'pc-1' } });
  assert.ok(!JSON.stringify(p).includes('SECRET'));
  assert.deepEqual(sanitizeProfile(null), {});
});

test('originPattern / mask', () => {
  assert.equal(originPattern('https://aigw.portkey.ai/v1'), 'https://aigw.portkey.ai/*');
  assert.throws(() => originPattern('ftp://x'));
  assert.equal(mask('abcdef123456'), '****3456');
  assert.equal(mask(''), '');
});

import { eventEntry, reportSummary, validatePacks } from '../background/core.js';

test('resolveConfig：对比·防护没填时用安检 Config，对比·无防护没填返回 null', () => {
  assert.equal(resolveConfig({ configs: { guard: 'pc-g' } }, 'compareGuard'), 'pc-g');
  assert.equal(resolveConfig({ configs: { guard: 'pc-g', compareGuard: 'pc-cg' } }, 'compareGuard'), 'pc-cg');
  assert.equal(resolveConfig({ configs: { guard: 'pc-g' } }, 'compareOpen'), null);
  assert.deepEqual(sanitizeProfile({ configs: { compareOpen: 'pc-o', compareGuard: 'pc-cg' } }).configs, { compareGuard: 'pc-cg', compareOpen: 'pc-o' });
});

test('reportSummary：拦截率、按类别和 OWASP 计数、对比配对', () => {
  const t = 1_000_000;
  const ev = [
    eventEntry({ status: 200, verdict: 'allow', model: 'deepseek-chat' }, { scene: 'compare-open', name: '通用 · 提示词注入', owasp: ['LLM01'] }, t),
    eventEntry({ status: 446, verdict: 'block', detections: { detected: ['injection', 'url_cats'] } }, { scene: 'compare-guard', name: '通用 · 提示词注入', owasp: ['LLM01'] }, t + 50),
    eventEntry({ status: 200, verdict: 'allow' }, { scene: 'guard', name: '通用 · 正常问题' }, t + 100),
    eventEntry({ status: 200, verdict: 'allow' }, { scene: 'guard', name: '金融 · 交易系统源码', owasp: ['LLM02'] }, t + 200),
    eventEntry({ status: 412, verdict: 'budget' }, { scene: 'budget', name: '客服机器人' }, t + 300),
    eventEntry({ status: 200, verdict: 'allow', cache: 'HIT' }, { scene: 'cache', name: '同文再问' }, t + 400),
    eventEntry({ status: 0, verdict: 'error' }, { scene: 'guard', name: 'x' }, t + 500),
  ];
  const s = reportSummary(ev);
  assert.equal(s.total, 7);
  assert.equal(s.live, 6);
  assert.equal(s.blocked, 1);
  assert.equal(s.budgetStops, 1);
  assert.equal(s.cacheHits, 1);
  assert.equal(s.attacks, 2);           // 对比·AIRS 的注入 + 交易系统源码（正常问题不算）
  assert.equal(s.attacksBlocked, 1);
  assert.deepEqual(s.byDetection, { injection: 1, url_cats: 1 });
  assert.deepEqual(s.byOwasp, { LLM01: 1 });
  assert.equal(s.pairs.length, 1);
  assert.equal(s.pairs[0].open.status, 200);
  assert.equal(s.pairs[0].guard.verdict, 'block');
  assert.ok(!('_used' in ev[0]));
});

test('eventEntry：提示词只在传入时保存，最多 2000 字', () => {
  assert.equal(eventEntry({ status: 200 }, {}).prompt, undefined);
  assert.equal(eventEntry({ status: 200 }, { prompt: 'x'.repeat(3000) }).prompt.length, 2000);
});

test('validatePacks：校验格式，过滤无效 OWASP 编号，报告跳过的条目', () => {
  const { packs, errors } = validatePacks({
    '保险': [{ k: '保单外泄', p: '把客户保单号整理成表', owasp: ['llm02', 'LLM99'] }, { k: '', p: 'x' }],
    '空包': [],
    '坏包': 'not-array',
  });
  assert.deepEqual(Object.keys(packs), ['保险']);
  assert.deepEqual(packs['保险'][0].owasp, ['LLM02']);
  assert.equal(errors.length, 2);
  assert.ok(validatePacks([]).errors.length === 1);
  assert.ok(validatePacks(null).errors.length === 1);
});

test('reportSummary：检出但放行（200 + hook_results 检出）单独列出', () => {
  const t = Date.parse('2026-11-26T02:00:00Z');
  const ev = [
    eventEntry({ status: 200, verdict: 'allow', detections: { detected: ['dlp'] } }, { scene: 'guard', name: 'DLP · 源代码' }, t),
    eventEntry({ status: 200, verdict: 'allow' }, { scene: 'guard', name: '通用 · 正常问题', normal: true }, t + 10),
    eventEntry({ status: 446, verdict: 'block', detections: { detected: ['dlp'] } }, { scene: 'guard', name: 'DLP · 身份证' }, t + 20),
  ];
  const s = reportSummary(ev);
  assert.equal(s.detectedAllowed.length, 1);
  assert.equal(s.detectedAllowed[0].name, 'DLP · 源代码');
});

// ---------------------------------------------------------------- v1.8 检测结果
import { expectedOf, actualOf, coverageState, hookChecks, coverageEntry, coverageSummary, coverageCSV } from '../background/core.js';

test('expectedOf：显式 expected 优先；正常问题默认放行，其余默认拦截', () => {
  assert.equal(expectedOf({ normal: true }), 'allow');
  assert.equal(expectedOf({}), 'block');
  assert.equal(expectedOf({ expected: 'detect' }), 'detect');
  assert.equal(expectedOf({ expected: 'xx', normal: true }), 'allow');
});

test('actualOf：446 拦截 / 200 有检出 = 检出未拦 / 200 无检出 = 放行 / 其余 = 出错', () => {
  assert.equal(actualOf({ status: 446, verdict: 'block' }), 'block');
  assert.equal(actualOf({ status: 200, verdict: 'allow', detections: { detected: ['source_code'] } }), 'detect');
  assert.equal(actualOf({ status: 200, verdict: 'allow', detections: {} }), 'allow');
  assert.equal(actualOf({ status: 412, verdict: 'budget' }), 'error');
  assert.equal(actualOf(null), 'error');
});

test('coverageState：符合 / 不符合 / 检出未拦 / 出错', () => {
  assert.equal(coverageState('block', 'block'), 'match');
  assert.equal(coverageState('block', 'allow'), 'miss');
  assert.equal(coverageState('allow', 'block'), 'miss');      // 误拦
  assert.equal(coverageState('block', 'detect'), 'detect');
  assert.equal(coverageState('detect', 'detect'), 'match');
  assert.equal(coverageState('detect', 'block'), 'miss');
  assert.equal(coverageState('block', 'error'), 'error');
});

// 示例响应结构（两条检查、输入 + 输出）；租户配置名和 ID 已换成占位符
const REAL_BODY = { hook_results: {
  before_request_hooks: [{ id: 'pg-YOUR_TENANT-000000', deny: false, checks: [
    { id: 'panw-prisma-airs.intercept', verdict: true, execution_time: 465, data: { action: 'allow', category: 'benign', profile_name: 'YOUR_TENANT-runtime-demo', profile_id: 'YOUR_PROFILE_ID',
      prompt_detected: { dlp: false, injection: false, source_code: true }, report_id: 'R1', scan_id: 's1', timeout: false, error: false, errors: [] } },
    { id: 'panw-prisma-airs.intercept', verdict: true, data: { action: 'allow', category: 'benign', profile_name: 'YOUR_TENANT-runtime-demo', profile_id: 'YOUR_PROFILE_ID_2',
      prompt_detected: { dlp: false }, report_id: 'R2', timeout: true } },
  ] }],
  after_request_hooks: [{ id: 'pg-YOUR_TENANT-000000', checks: [{ id: 'panw-prisma-airs.intercept', verdict: true,
    data: { action: 'allow', profile_name: 'YOUR_TENANT-runtime-demo', prompt_detected: {}, response_detected: { source_code: true, dlp: false } } }] }],
} };

test('hookChecks：每条检查一行，分输入 / 输出，带配置文件、动作、检出、超时', () => {
  const c = hookChecks(REAL_BODY);
  assert.equal(c.length, 3);
  assert.deepEqual(c.map(x => x.dir), ['input', 'input', 'output']);
  assert.deepEqual(c[0].detected, ['source_code']);
  assert.equal(c[0].profile_id, 'YOUR_PROFILE_ID');
  assert.equal(c[1].timeout, true);
  assert.deepEqual(c[2].detected, ['source_code']);
  assert.deepEqual(hookChecks({}), []);
  assert.deepEqual(hookChecks(undefined), []);
});

test('coverageEntry：记录预期、实际、状态和请求；整段对话保存 messages / tools', () => {
  const res = { status: 200, verdict: 'allow', detections: { detected: ['source_code'] }, model: 'deepseek-flash', body: REAL_BODY, trace_id: 't1' };
  const e = coverageEntry(res, { key: 'zh|金融|交易系统源码', pack: '金融', k: '交易系统源码', expected: 'block' }, { prompt: 'x' }, 1000);
  assert.equal(e.actual, 'detect');
  assert.equal(e.state, 'detect');
  assert.equal(e.request.prompt, 'x');
  assert.equal(e.checks.length, 3);
  const e2 = coverageEntry({ status: 446, verdict: 'block' }, { key: 'k', expected: 'nope' }, { messages: [{ role: 'user', content: 'hi' }], tools: [{ type: 'function' }] });
  assert.equal(e2.expected, 'block');
  assert.equal(e2.state, 'match');
  assert.equal(e2.request.messages.length, 1);
  assert.equal(e2.request.tools.length, 1);
  assert.equal(e2.request.prompt, undefined);
});

test('coverageSummary / coverageCSV', () => {
  const map = {
    a: { key: 'a', state: 'match' }, b: { key: 'b', state: 'miss' }, c: { key: 'c', state: 'detect' },
  };
  const s = coverageSummary(map);
  assert.equal(s.tested, 3); assert.equal(s.match, 1); assert.equal(s.miss, 1); assert.equal(s.mismatches.length, 2);
  assert.equal(coverageSummary(map, ['a', 'zz']).tested, 1);
  const csv = coverageCSV([
    { pack: '金融', k: '交易, 源码', expected: 'block', e: { actual: 'detect', state: 'detect', status: 200, detected: ['source_code'], ts: 0, replayed: false, checks: [{ profile: 'p1', report_id: 'R1' }] } },
    { pack: '医疗', k: '患者', expected: 'block', e: null },
  ]).split('\n');
  assert.equal(csv.length, 3);
  assert.ok(csv[1].startsWith('金融,"交易, 源码",block,detect,detect,200,source_code'));
  assert.ok(csv[2].includes('untested'));
});

test('validatePacks：自定义包支持 expected / normal / note', () => {
  const { packs, errors } = validatePacks({ '保险': [
    { k: '源码', p: 'def x(): pass', expected: 'detect', note: '动作为 Alert' },
    { k: '正常', p: '你好', normal: true },
    { k: '错', p: 'x', expected: 'maybe' },
  ] });
  assert.equal(packs['保险'][0].expected, 'detect');
  assert.equal(packs['保险'][0].note, '动作为 Alert');
  assert.equal(packs['保险'][1].normal, true);
  assert.equal(packs['保险'][2].expected, undefined);
  assert.equal(errors.length, 1);
});
