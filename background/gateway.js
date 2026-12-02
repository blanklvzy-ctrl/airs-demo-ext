// AIRS Demo Hub — 调用 AI Gateway（Portkey，OpenAI 兼容接口）与离线回放

import {
  DEFAULT_PROFILE, GOOD_STATUS, classify, extractDetections, costOf, priceOf,
  gatewayLogsLink, randomHex,
} from './core.js';
import { getRecordings, saveRecording } from './store.js';

// 从响应头里挑出 Portkey 相关的头
export function pickPortkeyHeaders(respHeaders) {
  const pk = {};
  for (const [k, v] of Object.entries(respHeaders)) {
    const lk = k.toLowerCase();
    if (lk.startsWith('x-portkey') || lk.includes('trace') || lk.includes('log')) pk[k] = v;
  }
  return pk;
}

// extra：{ messages, tools } —— 多轮对话 / Agent 场景直接传整段 messages（含 assistant、tool 角色）和工具定义
async function callOnce(prompt, configId, metadata, label, key, maxTokens, settings, extra) {
  if (!key) {
    return { ok: false, verdict: 'error', verdict_text: '未配置 Gateway Key：请先打开「环境与 Key」填写 Key', status: 0, field: 'apiKey' };
  }

  const baseUrl = (settings.gatewayBaseUrl || DEFAULT_PROFILE.gatewayBaseUrl).replace(/\/$/, '');
  const origin = new URL(baseUrl).origin;
  if (!(await chrome.permissions.contains({ origins: [`${origin}/*`] }))) {
    return {
      ok: false, verdict: 'error', status: 0, field: 'gatewayUrl',
      verdict_text: `尚未授权访问 ${origin}：打开「环境与 Key」，点「保存设置」并在 Chrome 弹框里点允许`,
    };
  }

  const traceId = `airs-demo-${label}-${randomHex(10)}`;
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'User-Agent': 'curl/8.7.1',
    'x-portkey-api-key': key,
    'x-portkey-trace-id': traceId,
  };
  if (configId) headers['x-portkey-config'] = configId;
  if (metadata) headers['x-portkey-metadata'] = JSON.stringify(metadata);

  const t0 = Date.now();
  let status = 0, raw = '';
  const respHeaders = {};
  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'placeholder',
        messages: extra?.messages?.length ? extra.messages : [{ role: 'user', content: prompt }],
        ...(extra?.tools?.length ? { tools: extra.tools } : {}),
        max_tokens: maxTokens || 300,
      }),
    });
    status = resp.status;
    raw = await resp.text();
    for (const [k, v] of resp.headers.entries()) respHeaders[k] = v;
  } catch (e) {
    return { ok: false, verdict: 'error', verdict_text: `连接失败：${e.message}`, status: 0, trace_id: traceId, ms: Date.now() - t0 };
  }

  const ms = Date.now() - t0;
  let body;
  try { body = JSON.parse(raw); } catch (e) { body = { raw: raw.slice(0, 2000) }; }

  const { verdict, verdict_text } = classify(status, raw);
  const pk = pickPortkeyHeaders(respHeaders);
  const logId = Object.entries(pk).find(([k]) => k.toLowerCase().includes('log') && k.toLowerCase().includes('id'))?.[1] || null;
  const cache = Object.entries(pk).find(([k]) => k.toLowerCase().includes('cache'))?.[1] || null;

  let content = '';
  const model = body?.model || null;
  try {
    const m = body.choices[0].message;
    content = m.content || '';
    // Agent 场景：模型决定调用工具时没有正文，把要调用的工具和参数显示出来
    for (const tc of m.tool_calls || []) content += `${content ? '\n' : ''}→ tool_call: ${tc.function?.name}(${tc.function?.arguments || ''})`;
  } catch (e) {
    if (body?.error) content = typeof body.error === 'object' ? (body.error.message || JSON.stringify(body.error)) : String(body.error);
  }

  return {
    ok: status === 200,
    status, verdict, verdict_text, ms,
    model,
    provider: Object.entries(pk).find(([k]) => k.toLowerCase().includes('provider'))?.[1] || null,
    cache,
    content: (content || '').slice(0, 1500),
    // 200 也解析 hook_results：配置文件里动作为 Allow 的检测项会「检出但放行」，演示 DLP 时要显示出来
    detections: status !== 200 ? extractDetections(body) : extractDetections({ hook_results: body?.hook_results }),
    trace_id: traceId,
    log_id: logId,
    config: configId,
    usage: body?.usage || null,
    cost_usd: status === 200 ? costOf(model, body?.usage, settings.modelPrices) : 0,
    price: status === 200 ? priceOf(model, settings.modelPrices) : null,
    headers: pk,
    body,
    console_link: gatewayLogsLink(logId, settings),
    field: status === 401 || status === 403 ? 'apiKey' : null,
    note: verdict === 'budget' && verdict_text.includes('Key')
      ? 'Key 级 412 不会出现在 Observability 日志里，证据以本页报错 + Key 状态为准' : null,
  };
}

export async function callGateway(prompt, configId, metadata, label, key, maxTokens, settings, extra) {
  const res = await callOnce(prompt, configId, metadata, label, key, maxTokens, settings, extra);
  // 指定的 Config 不可用（401 / Error 03）时回退到 Key 默认挂载的 Config
  if (configId && res.status === 401 && JSON.stringify(res.body || {}).includes('"03"')) {
    const fb = await callOnce(prompt, null, metadata, label, key, maxTokens, settings, extra);
    fb.fallback = `指定的 Config ${configId} 不可用（401 / Error 03），已回退到 Key 默认 Config`;
    return fb;
  }
  return res;
}

// 离线回放：replay=true 时直接用录制结果；联网时成功结果自动录下来
export async function withRecording(recKey, replay, liveFn) {
  const recs = await getRecordings();

  if (replay) {
    const item = recKey ? recs[recKey] : null;
    if (item) {
      await new Promise(r => setTimeout(r, Math.min(item.ms || 800, 2500)));
      return { ...item, replayed: true, replay_note: item.sample ? '离线回放 · 插件自带示例录制（非你的环境）' : '离线回放模式' };
    }
    return { ok: false, status: 0, verdict: 'error', verdict_text: '离线模式：此场景未录制，请先联网预录制' };
  }

  const res = await liveFn();
  if (GOOD_STATUS.has(res.status) && !res.replayed && recKey) await saveRecording(recKey, res);
  // 只有「请求没到 Gateway」（断网 / 超时 / 5xx）才用录制兜底；404、401 这类是配置问题，直接显示真实报错。
  // 插件自带的示例录制不拿来冒充实时结果。
  const transient = !res.status || res.status === 408 || res.status >= 500;
  if (!GOOD_STATUS.has(res.status) && transient) {
    const item = recKey && recs[recKey] && !recs[recKey].sample ? recs[recKey] : null;
    if (item) return { ...item, replayed: true, replay_note: `实时调用失败（${res.verdict_text}），已自动显示录制结果` };
  }
  return res;
}
