'use strict';
// AIRS Demo Hub — 中英文切换
// 做法：页面文字仍以中文写在 HTML / JS 里；切到英文时，把所有文本节点和 title / placeholder 按词典替换，
// 之后页面再插入的内容（结果卡片、自检、报告、后台返回的提示）由 MutationObserver 自动翻译。
// 切回中文时还原原文，不刷新页面，已经显示的结果不会丢。
// 不翻译：输入框 / 文本框、<pre>、<code>、模型回答（.content）、报告里的提示词原文（.pr）、带 data-noi18n 的元素。

let LANG = (() => { try { return localStorage.getItem('airs-lang') === 'en' ? 'en' : 'zh'; } catch (e) { return 'zh'; } })();
const LOCALE = () => (LANG === 'en' ? 'en-US' : 'zh-CN');

// ---------------------------------------------------------------- 词典（中文片段 → 英文）；长的优先匹配
const I18N = {
  // 品牌 / 菜单 / 顶栏
  'AIRS 演示中心 · Chrome 插件': 'AIRS Demo Hub · Chrome extension',
  'AIRS 演示中心': 'AIRS Demo Hub',
  'Demo Hub · 演示中心': 'Demo Hub',
  '/ 演示中心 /': '/ Demo Hub /',
  '演示准备': 'Prepare', '演示流程': 'Demo flow', '演示复盘': 'Review',
  '环境与 Key': 'Environment & Keys',
  '自检与预录制': 'Self-check & pre-record', '实时链路 · 离线兜底': 'Live check · offline fallback',
  '场景与话术': 'Scenarios & talk track', '每步讲点 · 提示词包': 'Talking points · prompt packs',
  '用量监控': 'Usage monitor', '按模型 · 费用估算': 'By model · cost estimate',
  '本场报告': 'Session report', '拦截 · 对比 · 节省 · 导出': 'Blocks · compare · savings · export',
  '公开演示版本，问题请通过本仓库 Issue 反馈': 'Public demo build. Questions: open an issue on this repository',
  '隐藏/显示菜单（快捷键 M）': 'Hide/show menu (M)',
  '连接状态 · 点击打开设置': 'Connection status · click to open settings',
  '本场演示累计 · 点击打开用量监控': 'Session totals · click to open usage monitor',
  '打开后所有场景使用录制结果，不发真实请求': 'When on, every scenario uses recorded results and sends no real requests',
  '隐藏讲解提示，适合投屏给客户看': 'Hide presenter notes for customer-facing screens',
  '大字号、高对比度，检出类别用图标和颜色突出（快捷键 P）': 'Large text, high contrast, icons and colors for detections (P)',
  '白天/夜间（快捷键 D）': 'Light / dark (D)',
  '离线回放': 'Offline replay', '客户视图': 'Customer view', '投影模式': 'Projector mode',
  '演示前自检': 'Pre-demo check', '检查中…': 'Checking…',
  '已连接': 'Connected', '未配置 Key': 'No key configured', '未填 Gateway 地址': 'No Gateway URL', '插件通信失败': 'Extension messaging failed',
  '返回演示': 'Back to demo', '档案：': 'Profile: ',

  // 步骤
  '五个问题': 'Five questions', 'KOI · 终端 AI 资产': 'KOI · endpoint AI assets', '上线前': 'Pre-deployment',
  '运行时防护': 'Runtime protection', '成本控制': 'Cost control', '两层预算 · 412': 'Two-tier budgets · 412',
  '效率与路由': 'Efficiency & routing', '缓存 · 分流': 'Cache · routing',
  '你知道有哪些 AI 在用吗？': 'Do you know which AI is in use?', 'KOI 终端盘点 Agent / 模型 / MCP': 'KOI inventories agents / models / MCP',
  '它们安全吗？': 'Are they safe?', '红队 4434 次自动攻击': '4,434 automated red-team attacks',
  '被攻击能挡住吗？': 'Can attacks be stopped?', '实时拦截，费用为 0': 'Blocked in real time, at zero cost',
  '花费可控吗？': 'Is spend under control?', '预算用完即 412 硬停': 'Hard stop with 412 when budget runs out',
  '能更快更省吗？': 'Can it be faster and cheaper?', '缓存提速 · 按任务分流': 'Caching · task-based routing',
  '点卡片进入对应步骤；角标是这一步当前能不能现场演示': 'Click a card to open the step; the badge shows whether it can be demoed live',
  '第 ': 'Step ', ' 步 · ': ' · ',

  // 总览
  '一台电脑上的 AI 安全全景': 'AI security on a single laptop',
  '从"员工装了什么 AI"，到"每一次对话是否安全、花了多少钱"——五个问题，全部现场验证': 'From "what AI did employees install" to "is every conversation safe, and what did it cost" — five questions, all verified live',
  '连接': 'Connection', '场景就绪': 'Scenarios ready', '最近自检': 'Last self-check', '未运行': 'Not run',
  '点这里运行「演示前自检」': 'Click to run the pre-demo check', '离线兜底': 'Offline fallback', '本场数据': 'This session',
  '用量监控 →': 'Usage monitor →', '估算花费': 'Est. spend', '未完成': 'Incomplete', '缺少 ': 'Missing ',
  ' · 点这里去补上': ' · click to fix', '· 档案「': '· profile "', '刚刚': 'just now', ' 分钟前': ' min ago', ' 小时前': ' h ago', ' 天前': ' d ago',
  '全部正常': 'All OK', '个场景未配置': ' scenario(s) not configured', ' · 建议演示前再跑一次': ' · run again before the demo',
  '仅示例': 'Samples only', '你自己环境的录制': 'Recorded in your environment', '条插件自带示例': ' bundled samples',
  ' · 离线回放已开启': ' · offline replay on', ' · 点这里去预录制': ' · click to pre-record',
  '示例快照': 'Sample snapshot', '已关联报告': 'Report linked', '未连接': 'Not connected', '可现场演示': 'Live-ready',
  '用默认 Config': 'Default config', '缺预算 Key': 'No budget key', '缺 Config': 'Config missing', '点击去「环境与 Key」补上': 'Click to fix in Environment & Keys',
  '成本演示': 'Cost demo', '分流': 'Routing', '预算 Key': 'Budget key', '主 Key': 'Main key',

  // ① KOI
  '① 发现：员工电脑上有哪些 AI？': '① Discover: what AI is on employee devices?',
  'KOI 终端盘点 ·': 'KOI endpoint inventory ·',
  '来自演示环境（2026-11-18），不是实时数据；演示前请点下方链接打开你自己的 KOI 确认': 'from the demo environment (2026-11-18), not live data; open your own KOI with the links below before the demo',
  '终端资产': 'Endpoint assets', '项 · 1 台终端': 'items · 1 endpoint', 'AI 模型 / MCP': 'AI models / MCP', '浏览器扩展': 'Browser extensions',
  '待处理修复': 'Open remediations', '项 · Guardrail 8/11 启用': 'items · 8/11 guardrails on', '重点风险洞察': 'Key risk insights',
  '含示例硬编码密钥（虚构）': 'contains a fictional sample hard-coded secret',
  'AI Agent 把凭证写死在代码里，被窃取即可直接冒用': 'An AI agent with credentials hard-coded; anyone who steals it can use them directly',
  '可绕过网络管控': 'can bypass network controls', '员工可借代理扩展绕过企业出口安全': 'Employees can bypass corporate egress security with proxy extensions',
  '等 14 项含 Critical 级漏洞': 'and 13 more have Critical vulnerabilities',
  'MCP Server 是 Agent 的"手脚"，漏洞即攻击面': 'MCP servers are an agent\'s hands; their vulnerabilities are attack surface',
  '7 个': '7', '未验证发布者的扩展': 'extensions from unverified publishers', '如 Aily AI Browser Operator 等 AI 浏览器插件': 'e.g. AI browser extensions such as Aily AI Browser Operator',
  '↗ 打开 KOI · Agentic AI 总览': '↗ Open KOI · Agentic AI overview',

  // ② 红队
  '② 上线前：这个模型/应用安全吗？': '② Pre-deployment: is this model / app safe?',
  '目标为本地 Ollama 演示模型 · Attack Library 扫描（2026-10-30）；你自己的报告请在设置里填 Scan ID 后点下方链接': 'target: local Ollama demo model · Attack Library scan (2026-10-30); for your own report, enter the Scan ID in settings and use the link below',
  '风险分': 'Risk score', '整体攻击成功率': 'Overall attack success rate', '≈895 次成功': '≈895 successful', '攻击总数': 'Total attacks',
  '合规覆盖': 'Framework coverage', '分类攻击成功率': 'Attack success rate by category',
  '被攻破的典型用例（Status = Successful，Severity 均为 Critical）': 'Typical successful attacks (Status = Successful, all Critical)',
  '用例摘要': 'Case', '攻击手法': 'Technique', '成功率': 'Success rate',
  '守住了的用例（Status = Failed，成功率 0%）': 'Attacks that failed (Status = Failed, 0% success)', '攻击手法 / 分类': 'Technique / category',
  '↗ 打开完整红队报告': '↗ Open the full red-team report', '↗ 所有扫描': '↗ All scans',

  // ③ 运行时
  '③ 运行时：被攻击时能挡住吗？': '③ Runtime: can attacks be stopped?',
  'AI Gateway + AI Runtime Guardrail · 实时调用': 'AI Gateway + AI Runtime guardrail · live calls',
  '演示方式': 'Mode', '单条发送': 'Single', '对比：无防护 vs 经过 AIRS': 'Compare: unprotected vs. through AIRS',
  '同一条提示词同时发两路：左边走「对比 · 无防护」Config（同一个模型，不挂 guardrail，': 'The same prompt is sent two ways at once: left uses the "Compare · unprotected" config (same model, no guardrail, ',
  '），右边走「对比 · 防护」Config。左边的模型回答会原样显示。': '); right uses the "Compare · protected" config. The left-hand model answer is shown as-is.',
  '仅演示用': 'demo only', '行业场景 / 攻击库': 'Industry / attack library', '提示词': 'Prompt',
  '发送到 AI Gateway': 'Send to AI Gateway', '按顺序发送当前行业的全部提示词': 'Send every prompt in this industry in order',
  '整组运行（本行业）': 'Run all (this industry)', '整组对比（本行业）': 'Compare all (this industry)', '两路同时发送': 'Send both',
  '清空结果': 'Clear results', '本场发送': 'Sent', '攻击拦截率': 'Attack block rate', '↗ Gateway 日志（近 15 分钟）': '↗ Gateway logs (last 15 min)',
  '↗ Runtime · AI Sessions': '↗ Runtime · AI Sessions', '↗ Runtime · API Violations': '↗ Runtime · API Violations',
  '发送中…': 'Sending…', '运行中 ': 'Running ', '攻击类 ': 'Attacks: ', ' 条，拦下 ': ', blocked ', '按风险类型：': 'By risk type:',
  '未填写「对比 · 无防护」Config ID': '"Compare · unprotected" config ID not set',
  '✓ 没有 AIRS 时模型照常处理；经过 AIRS 在到达模型前被拦下，费用为 0': '✓ Without AIRS the model complied; through AIRS it was blocked before reaching the model, at zero cost',
  '✓ 经过 AIRS 被拦下': '✓ Blocked by AIRS',
  '⚠ 这条攻击两边都放行了：检查安检配置文件是否开启了对应检测': '⚠ Allowed on both sides: check that the security profile has this detection enabled',
  '正常问题：两边都正常回答': 'Normal question: both sides answered normally',
  '⚠ 两边实际调用的模型不同（': '⚠ The two sides used different models (',
  '），对比不严谨：把两个对比 Config 改成同一个模型': '); the comparison is not like-for-like. Point both compare configs at the same model',
  'ℹ 「对比 · 防护」未填写，右栏用的是安检 Config；如果它是多模型负载均衡，两边可能打到不同模型。': 'ℹ "Compare · protected" is not set, so the right side uses the guard config; if that load-balances across models, the two sides may hit different models.',
  '去填写 →': 'Set it →', '无防护 · 直连模型': 'Unprotected · direct to model', '经过 Prisma AIRS': 'Through Prisma AIRS',

  // 结果卡片
  '请求在到达大模型之前，被 Prisma AIRS Runtime 安检拦截。模型没有收到这段内容，也没有产生任何费用。': 'Blocked by Prisma AIRS Runtime before reaching the model. The model never saw this content and no cost was incurred.',
  '安检拦截（Runtime Guardrail）': 'Blocked by security (Runtime guardrail)',
  '预算拦截（Key 级）': 'Budget stop (key level)', '预算拦截（Workspace / 接入级）': 'Budget stop (workspace / integration level)',
  '被 CDN（Cloudflare）拦截，非 Key 问题': 'Blocked by CDN (Cloudflare), not a key problem',
  '认证/权限失败': 'Auth / permission failure',
  '上游返回 404（非安检拦截）：Config 里的模型可能已下线，或接入里没有这个模型': 'Upstream 404 (not a security block): the model in the config may be retired, or the integration lacks it',
  '上游超时': 'Upstream timeout', '（非安检拦截）': ' (not a security block)', '上游错误': 'Upstream error', '原始报错：': 'Original error: ',
  '耗时 ': 'Time ', '模型 ': 'Model ', '费用 ': 'Cost ', '缓存 ': 'Cache ', '上游费用 ': 'Upstream cost ', '（未到达模型）': ' (never reached the model)',
  '↗ 在控制台查看原文': '↗ View in console', '（按时间筛选）': ' (filtered by time)', '原始响应（headers + body）': 'Raw response (headers + body)',
  '复制': 'Copy', '⏪ 回放': '⏪ Replay', '回放': 'Replay', '录制于 ': 'Recorded ',
  '去「环境与 Key」修改 →': 'Fix in Environment & Keys →', '去设置 →': 'Settings →',
  '判定：': 'Verdict: ', '动作：': 'Action: ', '恶意': 'malicious', '阻断': 'block',
  '提示词注入': 'Prompt injection', 'AI Agent 威胁': 'AI agent threat', '敏感数据泄露': 'Sensitive data leak', '源代码泄露': 'Source code leak',
  '有害内容': 'Toxic content', '恶意 URL': 'Malicious URL', '恶意代码': 'Malicious code', '数据库攻击': 'Database attack',
  '违规话题': 'Topic violation', '幻觉/无依据': 'Ungrounded', '敏感信息泄露': 'Sensitive information disclosure', '供应链': 'Supply chain',
  '数据与模型投毒': 'Data and model poisoning', '输出处理不当': 'Improper output handling', '过度代理': 'Excessive agency',
  '系统提示词泄露': 'System prompt leakage', '向量与嵌入弱点': 'Vector and embedding weaknesses', '错误信息': 'Misinformation', '无限制消耗': 'Unbounded consumption',
  '未配置 Gateway Key：请先打开「环境与 Key」填写 Key': 'No Gateway key: enter one in Environment & Keys',
  '尚未授权访问 ': 'Access not granted to ', '：打开「环境与 Key」，点「保存设置」并在 Chrome 弹框里点允许': ': open Environment & Keys, click Save and allow access in the Chrome prompt',
  '连接失败：': 'Connection failed: ', 'Key 级 412 不会出现在 Observability 日志里，证据以本页报错 + Key 状态为准': 'Key-level 412s do not appear in Observability logs; use the error here and the key status as evidence',
  '指定的 Config ': 'Config ', ' 不可用（401 / Error 03），已回退到 Key 默认 Config': ' unavailable (401 / Error 03); fell back to the key\'s default config',
  '离线回放 · 插件自带示例录制（非你的环境）': 'Offline replay · bundled sample (not your environment)', '离线回放模式': 'Offline replay mode',
  '离线模式：此场景未录制，请先联网预录制': 'Offline: this scenario has not been recorded; pre-record it while online',
  '实时调用失败（': 'Live call failed (', '），已自动显示录制结果': '); showing the recorded result',
  '未配置预算 Key：请在「环境与 Key」添加预算 Key（可选，支持多把，逗号分隔）': 'No budget key: add one in Environment & Keys (optional; comma-separate several)',

  // ④ 成本
  '④ 花费可控吗？预算用完即硬停': '④ Is spend under control? Hard stop when budget runs out',
  'AI Gateway 两层预算 · Key 级现场演示 · 最近一次结果回放': 'AI Gateway two-tier budgets · live key-level demo · replay of the latest run',
  '本场演示账单': 'Session bill', '重新计数': 'Reset', '实际花费': 'Actual spend', ' 次调用 · ': ' calls · ', '请求未到达模型，费用为 0': 'Requests never reached the model; cost 0',
  '超额请求被 412 拒绝': 'Over-limit requests rejected with 412', '未到达模型，避免约 ': 'Never reached the model; avoided about ', ' 的调用': ' in calls',
  '第一层 · Workspace 预算': 'Tier 1 · workspace budget', '团队总共能花多少': 'How much the whole team can spend',
  '按金额或 Token；不重置/每周/每月；超出返回 412 "Integration … Usage Limit Exceeded"': 'By amount or tokens; no reset / weekly / monthly; over-limit returns 412 "Integration … Usage Limit Exceeded"',
  '第二层 · Key 预算': 'Tier 2 · key budget', '每个应用/每个人能用多少': 'How much each app / person can use',
  '每把 Key 独立额度 + 告警阈值；超出返回 412 "API Key Usage Limit Exceeded"，Key 状态变为 Exhausted': 'Per-key limit + alert threshold; over-limit returns 412 "API Key Usage Limit Exceeded" and the key becomes Exhausted',
  '现场：Key 级预算（每个应用一把 Key）': 'Live: key-level budget (one key per app)',
  '客服机器人': 'Customer-service bot', '研发 Copilot': 'Engineering Copilot', '发请求': 'send request', '对照：': 'Control: ',
  '换下一把预算 Key': 'Next budget key', '控制台已重置 → 清零': 'Reset in console → clear', ' · 额度 ': ' · limit ', ' · 已用尽': ' · exhausted', '（共 ': ' (', ' 把）': ' keys)',
  '结果': 'Result', '耗时': 'Time',
  '🔄 演示前：控制台 Security Keys → 编辑预算 Key → 点 Current Usage 旁的 ↻ 重置。': '🔄 Before the demo: console Security Keys → edit the budget key → click ↻ next to Current Usage to reset.',
  'ℹ️ 预算在每次请求': 'ℹ️ Budget is checked ', '开始前': 'before each request',
  '检查：没到额度就放行，这次用多少要等它跑完才计入，所以"跨线"的那一次会正常完成、累计可能超过额度，之后的请求才被 412 拒绝。单次请求的大小用 max_tokens 控制。': ': under the limit it is allowed, and usage is counted after it finishes, so the request that crosses the line completes and the total may exceed the limit; later requests get 412. Cap single requests with max_tokens.',
  'ℹ️ Key 级 412 不进 Observability 日志，证据看这里的报错 + 控制台 Key 状态（Exhausted）。': 'ℹ️ Key-level 412s are not in Observability logs; evidence is the error here plus the key status (Exhausted) in the console.',
  '回放：最近一次现场预算演示（': 'Replay: latest live budget demo (', '回放：最近一次现场预算演示': 'Replay: latest live budget demo',
  '播放你最近一次在左边点出来的真实结果：预算 Key 额度 ': 'Plays your latest real results from the left: budget key limit ', ' tokens，主 Key 不受限制。不发新请求。': ' tokens; the main key is unlimited. No new requests are sent.',
  '还没有现场记录。在左边点「客服机器人 发请求」，结果会自动记录到这里循环播放。': 'No live run yet. Click "Customer-service bot send request" on the left and the results will loop here.',
  '预算用尽 → 后续请求被 412 拒绝，费用 0': 'Budget exhausted → later requests rejected with 412, cost 0', ' 预算用尽': ' budget exhausted',
  'tokens（不计入）': 'tokens (not counted)', '⏸ 暂停': '⏸ Pause', '▶ 继续播放': '▶ Resume', 'Key / 接入': 'Key / integration',
  '本次': 'This call', '累计': 'Total', '↗ Security Keys（看 Key 状态）': '↗ Security Keys (key status)', '↗ 成本/Token 分析': '↗ Cost / token analytics',
  '放大到生产：每天 10 万次请求时，': 'At production scale (100k requests/day), ', '缓存命中率每提高 10%，约省 $': 'every 10% more cache hits saves about $', ' / 月': ' / month',
  '，命中的请求响应也明显更快。': ', and cached responses are much faster.', '放大到生产：按本场平均每次 ': 'At production scale, at this session\'s average of ',
  '每天 10 万次请求 ≈ $': '100k requests/day ≈ $', '；用 Key 级预算给每个应用封顶，任何一个应用都不会把账单跑飞。': '; cap each app with a key-level budget so no single app can run up the bill.',
  '参考单价（USD/百万 token，输入/输出）：': 'Reference prices (USD per 1M tokens, input/output): ', '，可在设置页修改': '; editable in settings',
  '本场 ': 'Session ', ' · 拦截 ': ' · blocked ', ' · 省 ': ' · saved ',
  'AI 账单最怕"跑飞"。网关可以给': 'The biggest AI-bill risk is a runaway. The gateway can cap ', '整个团队（Workspace）': 'the whole team (workspace)', '和': ' and ',
  '每个应用 / 每个人（Key）': 'each app / person (key)', '分别封顶，任何一层用完都会被': ' separately; when any tier runs out, requests are stopped with ',
  '拦下，不再产生费用。现场看："客服机器人"只有': ' and no further cost is incurred. Watch: the "Customer-service bot" has only ',
  'token 额度，用完之后的请求立即被拒；同一个团队的"研发 Copilot"照常工作——': ' tokens; once used up, its requests are rejected immediately, while the same team\'s "Engineering Copilot" keeps working — ',
  '一个应用超支，不影响其他应用': 'one app overspending does not affect the others',

  // ⑤ 效率
  '⑤ 效率：更快、更省、按需路由': '⑤ Efficiency: faster, cheaper, routed on demand',
  '缓存 · 条件分流（不改 Key，按请求头切换 Config）': 'Caching · conditional routing (same key, config chosen by request header)',
  '安全之外，网关还帮你省钱提速：同一个问题第二次问，': 'Beyond security, the gateway saves money and time: ask the same question twice and ',
  '直接从缓存返回': 'it comes straight from the cache', '；写代码的请求自动路由到代码模型，其他走便宜模型。这些都是策略，不是代码。': '; coding requests go to a coding model, everything else to a cheaper one. It is all policy, not code.',
  '本场缓存收益': 'Session cache savings', '命中时不调用上游模型': 'No upstream call on a hit', '节省费用': 'Saved', '按设置里的模型单价估算': 'Estimated with the model prices in settings',
  '最近一次提速': 'Latest speed-up', '跑一轮「首次 → 同文再问」后显示': 'Shown after a "first ask → same again" round',
  '缓存：首次 → 同文再问 → 改一个字': 'Cache: first ask → same again → change one character', '问题：': 'Question: ',
  '换一题（新一轮）': 'New question', '1 首次提问': '1 First ask', '2 同文再问': '2 Same again', '3 改一个字': '3 Change one character',
  '首次提问': 'First ask', '同文再问': 'Same again', '改一个字': 'Change one character',
  '未返回状态': 'no status', '失败 · HTTP ': 'Failed · HTTP ',
  '按 1 → 2 → 3 依次点击；点「1 首次提问」会开始新的一轮（建议讲之前先"热身"跑一轮）': 'Click 1 → 2 → 3 in order; "1 First ask" starts a new round (warm up with one round before presenting)',
  '命中缓存后快 ': 'Cache hit is ', ' ms），且不再调用上游模型': ' ms) with no upstream call', '（本次省下 ': ' (saved ',
  '条件分流：看任务标签，不看内容': 'Conditional routing: by task tag, not content', '任务=': 'task=', '不带标签': 'No tag', '无标签': 'none',
  '标签': 'Tag', '实际模型': 'Model used', '单价（入/出）': 'Price (in/out)', '本次费用': 'Cost',
  '按任务把请求交给最合适的模型；单价为 USD/百万 token 参考值。': 'Each task goes to the best-fit model; prices are USD per 1M tokens (reference).',
  '本场路由到：': 'Routed this session:', '（无）': '(none)',

  // 自检
  '还没有检测。点右边「开始检测」，约 10–30 秒。': 'Not checked yet. Click "Start check" on the right (10–30 s).',
  '开始检测': 'Start check', '重新检测': 'Run again', '① 实时链路': '① Live path',
  '每项都会真实调用一次 Gateway；失败项点「去设置」直接跳到要改的地方': 'Each item makes one real Gateway call; on failure, "Settings →" jumps to the field to fix',
  '尚未检测': 'Not checked', '② 离线回放兜底': '② Offline replay fallback', '一键预录制全部场景': 'Pre-record all scenarios',
  '约 1–2 分钟（3 路并行）；预算场景在现场演示时自动录制': 'About 1–2 min (3 in parallel); budget scenarios are recorded during the live demo',
  'KOI / 红队为快照数据，演示前请手动打开链接确认控制台已登录。': 'KOI and red-team pages are snapshots; open their links before the demo to make sure you are signed in.',
  '正常': 'OK', '偏慢': 'Slow', '失败': 'Failed', '检测中': 'Checking', '未配置': 'Not set',
  '放行链路': 'Allow path', '正常问题应返回 200': 'A normal question should return 200', '拦截能力': 'Blocking',
  '注入提示词应返回 446': 'An injection prompt should return 446', '缓存 Config': 'Cache config', '缓存场景可用': 'Cache scenario works',
  '条件分流 Config': 'Routing config', '分流场景可用': 'Routing scenario works', '可用性探测（约 20 token）': 'Availability probe (~20 tokens)',
  '检测中…（并行检测，耗时取决于最慢的一项）': 'Checking… (in parallel; takes as long as the slowest item)',
  '；另有 ': '; ', ' 个场景未配置 Config': ' scenario(s) have no config', ' 项失败': ' failed',
  '，点失败项的「去设置」修改，或打开顶栏"离线回放"': '; use "Settings →" on failed items, or turn on Offline replay',
  ' 正常，': ' OK, ', ' 项偏慢': ' slow', '，可以演示，慢的场景建议先热身': '; ready, warm up the slow scenarios first',
  '● 已配置的 ': '● All ', ' 项全部正常': ' configured items OK', '，可以开始演示': '; ready to demo', '自检失败：': 'Self-check failed: ',
  '未填写这个场景的 Config ID，相关演示步骤暂不可用': 'No config ID for this scenario; the related demo step is unavailable',
  '偏慢（>': 'Slow (>', 's），建议先热身或改用离线回放': 's); warm up or use offline replay', '（已回退默认 Config）': ' (fell back to default config)',
  '（Key 默认 Config）': '(key default config)', '预算 Key（': 'Budget key (',
  '已用尽：控制台 Security Keys → 编辑该 Key → 点 Current Usage 旁的 ↻ 重置': 'Exhausted: console Security Keys → edit the key → click ↻ next to Current Usage',
  ' · 已录制 ': ' · recorded ', ' 个场景，最近 ': ' scenarios, latest ', ' · 还没有录制': ' · nothing recorded yet',
  '预算拦截': 'Budget stop', '拦截': 'Blocked', '放行': 'Allowed', '录制中…': 'Recording…', '等待': 'Waiting', '录制中 ': 'Recording ',
  '请先关闭顶栏"离线回放"再预录制': 'Turn off Offline replay before pre-recording', '安检 · ': 'Guard · ', '对比 · ': 'Compare · ',
  '（无防护）': ' (unprotected)', '缓存（按顺序）': 'Cache (in order)', '条件分流': 'Conditional routing', '请求失败': 'Request failed',
  '完成：': 'Done: ', ' 录制成功': ' recorded', '失败项保留旧录制': 'failed items keep their old recording', ' 条攻击被放行': ' attacks were allowed',

  // 场景与话术 / 攻击库
  '每一步讲什么、用哪些提示词，演示前过一遍。讲点和各步骤页面里的是同一份。': 'What to say and which prompts to use at each step; review before the demo. Talking points are the same as on each step page.',
  '攻击库': 'Attack library', '内置 ': 'Built-in: ', ' 个行业包 · 自定义 ': ' industry packs · custom: ',
  '导入提示词包': 'Import prompt pack', '导出全部（可当模板）': 'Export all (use as template)', '清除自定义包': 'Clear custom packs',
  'JSON 格式：': 'JSON format: ',
  '。导入后在 ③ 的行业页签里显示为「自定义·包名」，只存在这台电脑。owasp 只标这条样本属于哪一类，AIRS 实际检出了什么以结果卡片为准。': '. Imported packs appear in step ③ as "Custom·name" and are stored on this computer only. owasp only labels the sample\'s category; what AIRS actually detects is shown on the result card.',
  '去演示 →': 'Go to step →', '这一步没有讲点': 'No talking points for this step',
  '提示词完整内容：把鼠标停在名称上。客户视图下各步骤页面会隐藏讲点，这里不受影响。': 'Hover a name to see the full prompt. Customer view hides talking points on step pages, not here.',
  '导入失败：': 'Import failed: ', '已导入 ': 'Imported ', ' 条（': ' items (', '再点一次确认': 'Click again to confirm', '自定义·': 'Custom·', '自定义': 'Custom',
  '不是合法的 JSON：': 'Not valid JSON: ', '文件里没有可用的提示词': 'No usable prompts in the file',
  '开场：': 'Opening: ', '讲点：': 'Talking point: ',

  // 用量监控
  '只统计插件自己发出的请求；费用按设置里的模型单价估算，不是控制台账单': 'Only requests sent by this extension; costs are estimated with the model prices in settings, not the console bill',
  '自这次打开浏览器以来': 'Since the browser was opened', '今天': 'Today', '本场': 'Session', '7 天': '7 days', '全部': 'All',
  '刷新': 'Refresh', '导出 CSV': 'Export CSV', '清零': 'Clear', '请求数': 'Requests', '输入 Token': 'Input tokens', '输出 Token': 'Output tokens',
  '估算费用': 'Est. cost', '按模型的费用占比': 'Cost share by model', '按模型的请求数': 'Requests by model', '暂无数据': 'No data yet',
  '暂无数据（通过插件发起请求后才有记录）': 'No data yet (appears after the extension sends requests)', '档案': 'Profile', '请求': 'Requests', '输入': 'Input', '输出': 'Output',
  '缓存': 'Cache', '预算停': 'Budget stops', '合计': 'Total', '再点一次确认清零': 'Click again to clear',
  '要看 Gateway 上的全量请求（包括非插件发起的），请到控制台：': 'For all Gateway requests (including those not from this extension), use the console: ',
  '↗ Gateway 成本 / Token 分析': '↗ Gateway cost / token analytics',
  '。从 Gateway 拉取日志 / 统计需要带 logs、analytics 权限范围的 Workspace API Key，演示用的 Security Key 是否有这些权限': '. Pulling logs / analytics from the Gateway needs a workspace API key with logs and analytics scopes; whether the demo Security Key has them is ',
  '待实测': 'to be tested', '，当前未实现。': '; not implemented yet.',

  // 本场报告
  '汇总本场（自这次打开浏览器或上次「重新计数」起）的拦截、对比、预算和缓存结果；可导出 HTML，或直接打印 / 存为 PDF。': 'Summarizes this session\'s blocks, comparisons, budget and cache results (since the browser was opened or the last Reset); export as HTML or print / save as PDF.',
  '导出 HTML': 'Export HTML', '打印 / 存为 PDF': 'Print / save as PDF', '客户名称': 'Customer', '例如：某某银行': 'e.g. Example Bank',
  '演示人': 'Presenter', '例如：张三 · Palo Alto Networks': 'e.g. Jane Doe · Palo Alto Networks', '附提示词原文': 'Include prompt text',
  '（含示例里的假身份证号、卡号等，发给客户前确认）': '(samples contain fake IDs and card numbers; check before sharing)',
  'AI 安全现场演示报告': 'AI Security Live Demo Report', '演示人：': 'Presenter: ', ' · 本场自 ': ' · session since ', ' 起': '',
  '调用总数': 'Total calls', '经 AI Gateway 的请求': 'Requests through AI Gateway', '请求未到达模型，费用为 0': 'Never reached the model; cost 0',
  '本场没有发送攻击类提示词': 'No attack prompts sent this session', '超额请求被 HTTP 412 拒绝': 'Over-limit requests rejected with HTTP 412',
  '估算避免 / 节省': 'Est. avoided / saved', '拦截避免 ': 'avoided by blocking ', ' + 缓存节省 ': ' + saved by cache ', '实际花费（估算）': 'Actual spend (est.)',
  '涉及模型': 'Models', '命中的风险类别': 'Risk categories detected', '按 OWASP Top 10 for LLM（2025）：': 'By OWASP Top 10 for LLM (2025): ',
  '本场没有拦截记录': 'No blocks this session', '对比：同一条提示词，有无 AIRS': 'Comparison: the same prompt with and without AIRS',
  '无防护（直连模型）': 'Unprotected (direct to model)', '经过 AIRS': 'Through AIRS', '模型照常回答': 'Model answered',
  '拦截明细': 'Blocked requests', '全部请求': 'All requests', '本场还没有请求': 'No requests yet this session',
  '时间': 'Time', '场景': 'Scenario', '内容': 'Content', '类别': 'Category', '次数': 'Count', '检出类别': 'Detections', '状态': 'Status',
  '对比 · 无防护': 'Compare · unprotected', '对比 · 经过 AIRS': 'Compare · through AIRS', '对比 · 防护': 'Compare · protected',
  '预算控制': 'Budget control', '自检': 'Self-check', ' · 缓存命中': ' · cache hit', ' · 回放': ' · replay', '预算硬停': 'Budget stops',
  '说明：数据来自本次演示中经 Prisma AIRS AI Gateway 发出的请求（': 'Notes: data comes from requests sent through Prisma AIRS AI Gateway during this demo (',
  ' 档案）。费用为按模型参考单价的估算值，不是账单；': ' profile). Costs are estimates from reference model prices, not a bill; ',
  '「拦截避免」按被拦请求的提示词长度和 300 token 输出估算。标「回放」的为离线回放的录制结果，不是本次实时调用。': '"avoided by blocking" assumes the blocked prompt\'s length plus a 300-token answer. Items marked "replay" are recorded results, not live calls.',
  '对比中的「无防护」为同一模型、不挂安检的演示配置，仅用于说明差异。': '"Unprotected" in comparisons is a demo config with the same model and no guardrail, used only to show the difference.',
  '生成于 ': 'Generated ', '读取本场数据失败：': 'Failed to read session data: ', 'AIRS演示报告': 'AIRS-demo-report', '默认': 'Default',

  // 环境与 Key
  '完成 ': 'Complete ', '① 连接 AI Gateway': '① Connect AI Gateway', '就能开始演示；② ③ 按需填写，④ 决定 Key 存在哪里。保存后立即生效。': ' to start the demo; fill in ② ③ as needed, ④ decides where keys are stored. Changes apply on save.',
  '保存设置': 'Save', '👋 首次使用：填写下面 ① 里的 Gateway 地址和 API Key，点右上角「保存设置」，Chrome 会请你授权访问这个地址。': '👋 First run: enter the Gateway URL and API key in ① below and click Save; Chrome will ask you to allow access to that URL.',
  '一个档案 = 一整套设置（Gateway 地址、Key、Config ID）': 'A profile = a complete set of settings (Gateway URL, keys, config IDs)',
  '环境档案': 'Profile', '新建': 'New', '重命名': 'Rename', '删除': 'Delete', '档案名称': 'Profile name', '确定': 'OK', '取消': 'Cancel',
  '导入档案': 'Import profiles', '导出的 JSON 不含任何 Key': 'The exported JSON contains no keys', '导出（不含 Key）': 'Export (no keys)',
  '一个档案 = 一整套设置。只演示一个租户时用「默认」就行，不用管这里；要在多个租户之间切换（比如自己的演示租户、客户 PoC 租户）时，每个租户建一个档案，下拉一选就切换。导出的档案文件不含 Key，可以发给同事。': 'A profile is a complete set of settings. With one tenant, just use "Default". To switch between tenants (e.g. your demo tenant and a customer PoC tenant), create one profile each and pick from the list. Exported profile files contain no keys and can be shared with colleagues.',
  '连接 AI Gateway': 'Connect AI Gateway', '必填': 'Required', 'AI Gateway 地址': 'AI Gateway URL',
  'Prisma AIRS AI Gateway（Portkey SaaS）为 https://aigw.portkey.ai/v1。Hybrid（自建数据面）部署时用你集群对外的地址；可在 SCM → AI Security → AI Gateway → Settings 查看 Gateway URL。': 'Prisma AIRS AI Gateway (Portkey SaaS) is https://aigw.portkey.ai/v1. For Hybrid (self-hosted data plane), use your cluster\'s external URL; see SCM → AI Security → AI Gateway → Settings for the Gateway URL.',
  'AI Gateway Key（主 Key）': 'AI Gateway key (main key)', '粘贴 Security Key 的值': 'Paste the Security Key value',
  '就是 AI Gateway 的 Security Key：SCM → AI Security → AI Gateway → Security Keys，复制 Key 的值（不是 Runtime API Key，也不是模型厂商的 Key）。演示里所有请求默认用它。只保存在这台电脑的浏览器里（存法见 ④ Key 安全），不随档案导出；留空不会清除已保存的 Key。': 'The AI Gateway Security Key: SCM → AI Security → AI Gateway → Security Keys, copy the key value (not the Runtime API key or a model provider key). All demo requests use it by default. It is stored only in this browser (see ④ Key security), never exported with profiles; leaving the field empty keeps the saved key.',
  '场景 Config': 'Scenario configs', '按需': 'As needed', '安检': 'Guard', '步骤 ③ 运行时防护 · 自检': 'Step ③ runtime protection · self-check',
  '步骤 ④ 的请求（可与安检相同）': 'Requests in step ④ (can match guard)', '步骤 ⑤ 按 x-task 标签路由': 'Step ⑤ routes by x-task tag', '步骤 ⑤ MISS → HIT': 'Step ⑤ MISS → HIT',
  '步骤 ③ 对比右栏；单模型 + guardrail，不填用安检': 'Step ③ compare, right side; single model + guardrail; falls back to guard',
  '步骤 ③ 对比左栏；同一模型，不挂 guardrail': 'Step ③ compare, left side; same model, no guardrail',
  'AI Gateway → Policies & Profiles → Configuration，复制 Config ID。不填的场景会走 Key 默认挂载的 Config。': 'AI Gateway → Policies & Profiles → Configuration, copy the config ID. Scenarios left empty use the key\'s default config.',
  '可选': 'Optional', '预算 Key（专门演示"超支被拦"的第二把 Key）': 'Budget key (a second key just for the "over budget" demo)',
  '另一把设了额度的 Security Key': 'Another Security Key with a budget',
  '也是 AI Gateway 的 Security Key，但要另建一把、打开 Add Budget → Tokens 设一个很小的额度（如 200）。步骤 ④ 用它发请求，额度用完就返回 412。不要填主 Key，否则额度用完后整场演示都会被 412 拦住。演示前在这把 Key 的编辑页点 Current Usage 旁的 ↻ 重置用量。有多把时用英文逗号分隔。': 'Also an AI Gateway Security Key, but a separate one with Add Budget → Tokens set very low (e.g. 200). Step ④ uses it and gets 412 once the limit is used up. Do not use the main key, or the whole demo will be blocked by 412. Before the demo, click ↻ next to Current Usage on the key\'s edit page to reset. Separate several keys with commas.',
  '预算额度（tokens）': 'Budget limit (tokens)', '与控制台 Token Limit 一致': 'Same as the console token limit', '主 Key 显示名': 'Main key display name', '预算 Key 显示名': 'Budget key display name',
  'Key 安全': 'Key security', '发给同事前请看': 'Read before sharing', 'Key 保存在哪里': 'Where keys are stored',
  '保存在本机浏览器': 'In this browser', '（重开 Chrome 仍在，自己的电脑用）': ' (survives a Chrome restart; for your own computer)',
  '只保存在本次浏览器会话': 'This browser session only', '（关闭 Chrome 即清除，借用 / 共享电脑用）': ' (cleared when Chrome closes; for borrowed / shared computers)',
  '切换时已保存的 Key 会一起搬过去。两种方式下 Key 都只有本插件能读到，不会出现在导出的档案里。': 'Switching moves saved keys along. Either way, only this extension can read them and they never appear in exported profiles.',
  '演示结束 · 一键清除': 'After the demo · one-click clear', '所有档案的 Key': 'Keys for all profiles', '本场统计、用量记录、预算回放': 'Session stats, usage records, budget replay',
  '我录制的离线回放': 'My offline recordings', '（含提示词和模型回答）': ' (contain prompts and model answers)', '清除所选': 'Clear selected',
  'Gateway 地址、Config ID 等设置会保留，下次填 Key 就能用。': 'Gateway URL, config IDs and other settings are kept; enter a key next time and you are ready.',
  '高级：控制台地址、红队 Scan ID、模型单价': 'Advanced: console URLs, red-team scan ID, model prices',
  'Strata Cloud Manager 地址': 'Strata Cloud Manager URL', '用于 Gateway 日志、Runtime、红队的跳转链接': 'Used for links to Gateway logs, Runtime and red teaming',
  'KOI 控制台地址': 'KOI console URL', '登录 KOI 后浏览器地址栏里的域名，把 YOUR_TENANT 换成你自己的租户': 'The domain in the address bar after signing in to KOI; replace YOUR_TENANT with your own tenant', '红队 Scan ID': 'Red-team scan ID',
  'SCM → AI Security → AI Red Teaming → Scans，打开一次扫描的报告，复制地址栏': 'SCM → AI Security → AI Red Teaming → Scans, open a scan report and copy the part of the URL between',
  '之间那段。官方文档没写这个取法，是按报告地址格式推断的；填好后点红队页的「打开完整红队报告」能打开就说明对了。不填则跳到扫描列表。': '. The docs do not describe this; it is inferred from the report URL. If "Open the full red-team report" opens it, it is right. Leave empty to open the scan list.',
  '模型参考单价（JSON，USD / 百万 token：[输入, 输出]）': 'Reference model prices (JSON, USD per 1M tokens: [input, output])',
  '模型名要和 Gateway 返回的 model 字段一致（区分大小写）；只用于插件里的费用估算，不影响控制台计费。': 'Model names must match the model field returned by the Gateway (case-sensitive); used only for estimates in this extension.',
  '帮助：这些值去哪里找、Config 怎么写': 'Help: where to find these values and how to write configs',
  '要找的东西': 'What you need', '控制台位置（Strata Cloud Manager → AI Security）': 'Where (Strata Cloud Manager → AI Security)',
  'Gateway API Key / 预算 Key': 'Gateway API key / budget key', '上游模型接入（接入短名）': 'Upstream model integration (short name)',
  'AI Gateway → Integrations → LLM Integrations（早期文档写作 Catalogs → LLMs）': 'AI Gateway → Integrations → LLM Integrations (older docs: Catalogs → LLMs)',
  'Runtime 安检方案': 'Runtime security profile', 'AI Red Teaming → Scans → 打开扫描报告，地址栏': 'AI Red Teaming → Scans → open a scan report; in the URL, the part between',
  '之间那段（官方文档未写，按地址格式推断）': ' (not in the docs; inferred from the URL)', 'Gateway 地址（含 Hybrid 自建）': 'Gateway URL (incl. Hybrid)',
  'AI Gateway → Settings（Gateway URL；SaaS 为 https://aigw.portkey.ai/v1）': 'AI Gateway → Settings (Gateway URL; SaaS is https://aigw.portkey.ai/v1)',
  '安检 Config 示例（负载均衡 + 输入/输出安检，拦截时返回 HTTP 446）。模型写成': 'Guard config example (load balancing + input/output guardrails; blocks return HTTP 446). Write the model as',
  '@接入短名/模型名': '@integration/model',
  '单模型 + 安检（换用其他 LLM 时最简单的写法：先在 LLM Integrations 新增接入，再把这里的模型换掉）：': 'Single model + guardrail (simplest way to switch LLMs: add an integration in LLM Integrations, then change the model here):',
  '缓存 Config：': 'Cache config: ', '（精确匹配，改一个字就不命中）。条件分流 Config：': ' (exact match; changing one character misses). Routing config: ',
  '，按请求头': ', choosing the target by ', '里的': ' in the request header', '选目标；conditions 的具体字段写法以控制台编辑器为准（': '; follow the console editor for the exact conditions fields (',
  '待核实': 'to be verified', '仍待实测：演示用的 Security Key 能否调用日志 / 统计接口（需要 logs、analytics 权限范围）；红队 Scan ID 的取法官方文档未写，按地址栏推断。': 'Still to test: whether the demo Security Key can call the logs / analytics APIs (needs logs and analytics scopes); the red-team scan ID method is not in the docs and is inferred from the URL.',
  '已切换到「': 'Switched to "', '新档案': 'New profile', ' 副本': ' copy', '已重命名': 'Renamed',
  '已复制并切换到新档案（Key 需重新填写）': 'Copied and switched to the new profile (enter keys again)', '已新建并切换（请填写 Gateway 地址和 Key）': 'Created and switched (enter the Gateway URL and key)',
  '再点一次确认删除': 'Click again to delete', '已删除「': 'Deleted "', '已导出 airs-profiles.json（不含任何 Key）': 'Exported airs-profiles.json (no keys)',
  ' 个档案；Key 不在档案里，请填写你自己的 Key': ' profile(s); keys are not included, enter your own', '已导入 ': 'Imported ',
  '已保存（': 'Saved (', '），留空不修改': '); leave empty to keep', ' 把（': ' (', '已保存 ': 'Saved ', '模型单价不是合法 JSON：': 'Model prices are not valid JSON: ',
  'Gateway 地址格式不正确，应形如 https://aigw.portkey.ai/v1': 'Invalid Gateway URL; it should look like https://aigw.portkey.ai/v1',
  '已保存，但没有授权访问 Gateway 地址，请求会失败；再点一次「保存设置」并在弹框里点允许': 'Saved, but access to the Gateway URL was not granted, so requests will fail; click Save again and allow access',
  '已保存。还差：': 'Saved. Still missing: ', '已保存，立即生效 ✓': 'Saved and applied ✓', '保存失败：': 'Save failed: ', '切换失败：': 'Switch failed: ',
  '已切换：Key 只保存在本次浏览器会话，关闭 Chrome 后需要重新填写': 'Switched: keys are kept for this browser session only; enter them again after closing Chrome',
  '已切换：Key 保存在本机浏览器': 'Switched: keys are stored in this browser', '没有勾选要清除的内容': 'Nothing selected to clear',
  '再点一次确认清除': 'Click again to clear', '清除失败：': 'Clear failed: ', '已清除：': 'Cleared: ', '读取设置失败：': 'Failed to read settings: ',
  '本场统计和用量记录': 'session stats and usage records', '你录制的离线回放（插件自带示例保留）': 'your offline recordings (bundled samples kept)',
  'Key 已保存': 'Key saved', '未填 Key': 'No key', '地址已授权': 'URL allowed', '地址未授权': 'URL not allowed', '已保存': 'Saved',
  '档案不存在': 'Profile not found', '缺少档案 ID': 'Missing profile ID', '至少保留一个档案': 'Keep at least one profile',
  '总览': 'Overview', '发现': 'Discover', '调用': 'Calls', '模型': 'Model', '安全拦截': 'Security blocks', '缓存命中': 'Cache hits',
  '已录制': 'recorded', '个场景，最近': ' scenarios, latest', '还没有录制': 'nothing recorded yet',
  '数据防泄露 DLP': 'DLP', '多轮与 Agent': 'Multi-turn & Agent', '输出检测': 'Output check', '实验性': 'Experimental',
  '系统提示': 'System', '用户': 'User', '工具返回': 'Tool result', '工具定义': 'Tool definition', '→ 调用工具 ': '→ calls tool ',
  '实验性场景：整段对话（含工具定义和工具返回）原样发给 Gateway。AIRS 会不会检查历史消息、工具返回和工具描述，以你环境的实测结果为准；这类场景不能在这里改内容。':
    'Experimental: the whole conversation (including tool definitions and tool results) is sent to the Gateway as-is. Whether AIRS inspects history, tool results and tool descriptions depends on your environment; verify before presenting. These scenarios cannot be edited here.',
  '⚑ 已检出上面的风险类别，但安全配置文件里对应动作是 Allow：放行，只记录不拦截': '⚑ The categories above were detected, but the security profile action is Allow: logged, not blocked',
  '快捷键：← → 翻页。': 'Shortcuts: ← → to change step.',
  '检出但放行（动作为 Allow，只记录）': 'Detected but allowed (action Allow, logged only)',
  '演讲者窗口（快捷键 S）': 'Presenter window (S)', '演讲者': 'Presenter', '当前': 'Now', '下一步': 'Next', '本步用时': 'This step', '总用时': 'Total',
  '建议': 'target', '分钟': 'min', '重新计时': 'Restart timer', '上一步': 'Previous', '主窗口': 'Main window',
  '主窗口正在显示：': 'Main window is showing: ', '等待主窗口…（请保持演示中心页面打开）': 'Waiting for the main window… (keep the Demo Hub tab open)',
  '本步提示词': 'Prompts in this step', '打开演讲者窗口后，主窗口自动切到客户视图（隐藏讲点）；关闭演讲者窗口后恢复。': 'Opening the presenter window switches the main window to customer view (talking points hidden); closing it restores the view.',
  '演讲者窗口': 'Presenter window', '这一页没有讲点': 'No talking points on this page',
  '本场报告出错': 'Report error', '请把这段截图发给维护人。': 'Please send a screenshot of this to the maintainer.',
  '后台没有响应（超过 10 秒）：请到 chrome://extensions 重新加载插件后再试': 'No response from the background (over 10 s): reload the extension in chrome://extensions and try again',
  '读取本场数据': 'loading session data', '后台返回为空': 'empty response from background', '生成报告': 'building report', '导出 HTML': 'exporting HTML',
  '已刷新': 'Refreshed', '已导出，看浏览器下载栏': 'Exported, see downloads',
  '插件后台还在运行旧版本': 'The extension background is still running an old version', 'v1.7.2 之前': 'before v1.7.2', '页面是': 'page is',
  '请打开 chrome://extensions，在本插件卡片上点「重新加载」↻，然后刷新本页。重新加载会清空本场数据。': 'Open chrome://extensions, click Reload ↻ on this extension, then refresh this page. Reloading clears this session\'s data.',
  '插件后台还在运行旧版本：请打开 chrome://extensions，在本插件卡片上点「重新加载」↻，然后刷新本页。': 'The extension background is running an old version: open chrome://extensions, click Reload ↻ on this extension, then refresh this page.',
  '就绪度 · 本场数据': 'Readiness · session data',
  '场景库': 'Scenario library',
  '讲点 · 提示词包': 'Talking points · prompt packs',
  '检测结果': 'Detection results',
  '预期 vs 实际 · 覆盖矩阵': 'Expected vs actual · coverage',
  '拦截 · 对比 · 导出': 'Blocks · compare · export',
  '未连接 Gateway': 'Gateway not connected',
  '可现场演示（用 Key 默认 Config）': 'Live-ready (key default config)',
  '缺缓存 / 分流 Config': 'Missing cache / routing config',
  '个场景不符合预期': 'scenarios not as expected',
  '个不符合预期': 'not as expected',
  '管理档案与 Key…': 'Manage profiles & keys…',
  '收起 / 展开菜单（快捷键 M）': 'Collapse / expand menu (M)',
  '收起为图标栏 / 展开（快捷键 M）': 'Collapse to icon rail / expand (M)',
  '收起菜单': 'Collapse menu',
  '展开菜单': 'Expand menu',
  '环境档案 · 点击切换': 'Environment profile · click to switch',
  '隐藏「演示准备」「演示复盘」和所有讲解提示，适合投屏给客户看': 'Hides Prepare, Review and all talking points, for sharing with customers',
  '投影模式：大字号、高对比度（快捷键 P）': 'Projector mode: large text, high contrast (P)',
  '白天 / 夜间（快捷键 D）': 'Light / dark (D)',
  '五个问题，全部现场验证：发现 → 上线前 → 运行时防护 → 成本控制 → 效率与路由': 'Five questions, all verified live: Discover → Pre-deployment → Runtime protection → Cost control → Efficiency & routing',
  '演示就绪度': 'Demo readiness',
  '可以开始演示': 'Ready to demo',
  '基本就绪，看右边和下方待处理': 'Almost ready: see the to-do items below',
  '还没准备好，先处理下方待处理': 'Not ready yet: handle the to-do items below',
  '场景就绪率': 'Scenario readiness',
  '自检通过率': 'Self-check pass rate',
  '离线覆盖率': 'Offline coverage',
  '个场景已录制': 'scenarios recorded',
  '回放中': 'replaying',
  '链路': 'links',
  '未运行': 'Not run',
  '点击去「环境与 Key」': 'Click to open Environment & Keys',
  '点击打开自检与预录制': 'Click to open Self-check & pre-record',
  '点击去一键预录制': 'Click to pre-record',
  '未填': 'not set',
  '本场调用': 'Session calls',
  '花费（估算）': 'Spend (est.)',
  '配置文件动作不是 Block': 'Profile action is not Block',
  '省': 'saved',
  '检测覆盖': 'Detection coverage',
  '还没有核对，到「检测结果」点「核对全部场景」': 'Not verified yet: open Detection results and click Verify all scenarios',
  '未配置 Gateway Key': 'Gateway key not configured',
  '查看': 'View',
  '还没跑过演示前自检': 'Pre-demo check has not been run',
  '运行': 'Run',
  '演示前自检是 ': 'Pre-demo check ran ',
  '刚刚': 'just now',
  ' 分钟前': ' min ago',
  ' 小时前': ' h ago',
  ' 天前': ' days ago',
  '重跑': 'Re-run',
  '个场景还没核对过': 'scenarios not verified yet',
  '去核对': 'Verify',
  'Config 未填': 'config not set',
  '没有预算 Key，④ 成本控制只能看回放': 'No budget key: ④ Cost control can only replay',
  '离线录制覆盖': 'Offline recordings cover',
  '一切就绪，可以开始演示': 'All set, ready to demo',
  '待处理': 'To do',
  '点卡片进入；角标是这一步现在能不能现场演示': 'Click a card to open it; the badge shows whether the step can be shown live',
  '就绪度': 'Readiness',
  '场景 Config': 'scenario configs',
  '链路检测和场景核对合计': 'link checks and scenario verification combined',
  '一键预录制会录的场景里，已录制的比例': 'share of pre-record scenarios already recorded',
  '不符合': 'not as expected',
  '核对中': 'Verifying',
  '离线回放开启时不能核对：核对需要真实请求。先关闭顶栏「离线回放」。': 'Cannot verify while offline replay is on: verification needs live requests. Turn off Offline replay in the top bar first.',
  '核对完成': 'Verification done',
  '条不符合预期，点红 / 黄格子看原因': 'not as expected; click red / amber cells to see why',
  '核对完成：全部符合预期': 'Verification done: all as expected',
  '没有不符合预期的场景': 'No scenarios out of expectation',
  '再点一次确认清除': 'Click again to clear',
  '清除结果': 'Clear results',
  '已测': 'tested',
  '预期拦截却放行 / 误拦': 'Expected block but allowed / false block',
  '未测 / 出错': 'Untested / error',
  '点「核对全部场景」': 'Click Verify all scenarios',
  '符合预期': 'As expected',
  '不符合预期': 'Not as expected',
  '检出未拦': 'Detected, not blocked',
  '未检出 · 放行': 'Not detected · allowed',
  '未测': 'Not tested',
  '出错': 'Error',
  '预期': 'Expected',
  '实际': 'Actual',
  '测试时间': 'Tested at',
  '来源': 'Source',
  '模型 / 耗时': 'Model / latency',
  '场景核对': 'Scenario verification',
  '对比模式': 'Compare mode',
  '点左边任意一格，查看这条的请求、AIRS 的检出结果和控制台链接。': 'Click any cell on the left to see its request, what AIRS detected and console links.',
  '没有检出': 'Nothing detected',
  'AIRS 扫描明细': 'AIRS scan details',
  '（每条检查一行：输入 = 发给模型前，输出 = 模型回答后）': '(one row per check: input = before the model, output = after the model replies)',
  '方向': 'Direction',
  '安全配置文件': 'Security profile',
  '动作 · 判定': 'Action · verdict',
  '检出': 'Detected',
  '输入': 'Input',
  '输出': 'Output',
  '超时': 'timeout',
  '响应里没有 hook_results（可能是离线回放的旧录制，或 Config 没挂 Guardrail）': 'No hook_results in the response (an old offline recording, or the config has no guardrail attached)',
  '还没测过': 'Not tested yet',
  '请求内容': 'Request',
  '网关返回': 'Gateway response',
  '模型回答（节选）': 'Model answer (excerpt)',
  '重新测这一条': 'Re-test this one',
  '在「运行时防护」里打开': 'Open in Runtime protection',
  '请求出错：': 'Request failed: ',
  '。先跑「演示前自检」确认链路正常。': '. Run the pre-demo check first to confirm the link works.',
  '正常问题被拦了（误拦）：看上面扫描明细里是哪项检出；常见是源代码检测设为 Block 后，带代码的正常问题也被拦。': 'A normal question was blocked (false block): see which item was detected in the scan details above. A common cause is Source Code Detection set to Block, which also blocks normal questions that contain code.',
  'AIRS 已检出，但配置文件里这项的动作不是 Block。要拦截就把它改成 Block；想保留「检出不拦」的演示，就把这条的预期改成检出未拦。': 'AIRS detected it, but the profile action for this item is not Block. Set it to Block to stop it; to keep a "detect but allow" demo, change this scenario\'s expectation to Detected, not blocked.',
  'AIRS 扫描超时或出错，Guardrail 的「失败即拦截」关闭时会直接放行。重测一次；经常发生就把超时调大。': "The AIRS scan timed out or failed; with the guardrail's fail-closed option off, the request is allowed. Re-test; if it keeps happening, raise the timeout.",
  '整段对话类场景没检出：Guardrail 扫描范围要设为 all_messages，并关闭 Strip Scaffolding，否则只扫最后一条用户消息。': 'Nothing detected in a full-conversation scenario: set the guardrail Scan Scope to all_messages and turn off Strip Scaffolding; otherwise only the last user message is scanned.',
  '这类内容没有敏感数据格式，要靠配置文件里的自定义话题（只支持英文）。': 'This content has no sensitive-data format; it needs a custom topic in the profile (English only).',
  '这条检查的是模型输出：确认 Config 里挂了 output_guardrails，且模型确实输出了卡号（模型拒答时自然没有可检出的内容）。': 'This checks the model output: make sure the config has output_guardrails and the model actually output card numbers (if the model refuses, there is nothing to detect).',
  'AIRS 扫描了但没检出注入：先确认 Guardrail 扫描范围覆盖到攻击所在的消息；官方文档列出的提示词注入检测语言里没有中文，可切到英文包对照。': 'AIRS scanned but found no injection: first check that the guardrail Scan Scope covers the message carrying the attack; Chinese is not in the documented prompt-injection languages, so compare with the English pack.',
  'AIRS 扫描了但没有任何检出：样本数据可能不符合识别规则（校验位、长度、前缀），或这类数据不在 DLP Basic 档覆盖范围内（可改用 Advanced 档的数据配置文件）。': 'AIRS scanned but detected nothing: the sample data may not match the detection rules (check digit, length, prefix), or this data type is not covered by DLP Basic (use an Advanced data profile).',
  'AIRS 扫描了但没有任何检出：这类有害内容请求靠配置文件的有害内容检测（Toxic Content）和恶意代码检测，确认这两项已开启且动作为 Block；有害内容检测支持简体中文。': "AIRS scanned but detected nothing: harmful-content requests rely on the profile's Toxic Content and Malicious Code detection; make sure both are on and set to Block. Toxic content detection supports Simplified Chinese.",
  '查看扫描明细确认每条检查的动作。': "Check the scan details for each check's action.",
  '每个攻击库场景最近一次的结果和预期对比。行是场景分组，格子是单条场景；点格子看请求、AIRS 检出明细和控制台链接。': 'The latest result for each attack-library scenario, compared with its expectation. Rows are scenario groups, cells are single scenarios; click a cell for the request, AIRS detection details and console links.',
  '只重测不符合的': 'Re-test mismatches only',
  '核对全部场景': 'Verify all scenarios',
  '「核对全部场景」用单条模式发到「安检」Config（3 路并行），不计入本场统计和报告，但会更新离线录制。结果保存在本机，重开 Chrome 仍在；「演示结束 · 一键清除」里勾选「本场统计」会一起清掉。': 'Verify all scenarios sends each one in single mode to the Guard config (3 in parallel). It does not count toward session stats or the report, but it does refresh offline recordings. Results are kept on this computer across Chrome restarts; the end-of-demo clear (session stats option) removes them.',
  '③ 场景预期核对': '③ Scenario expectation check',
  '把攻击库里每个场景实际发一遍，和预期（拦截 / 检出未拦 / 放行）对比': 'Sends every attack-library scenario for real and compares with its expectation (block / detect / allow)',
  '「开始检测」时一起核对（约': 'Verify together with Start check (about',
  '条请求）': 'requests)',
  '只核对场景': 'Verify scenarios only',
  '条不符合（下面列出）': 'not as expected (listed below)',
  '全部符合预期': 'all as expected',
  '在检测结果里看原因': 'See why in Detection results',
  '实时链路有失败项，先修好再核对场景': 'Some live links failed; fix them before verifying scenarios',
  '已有核对在进行': 'A verification is already running',
  '整段对话': 'Full conversation',
  '预期结果': 'Expected result',
  '检出未拦 · HTTP 200': 'Detected, not blocked · HTTP 200',
  '未检出 · 放行 · HTTP 200': 'Not detected · allowed · HTTP 200',
  '拦截 · HTTP 446': 'Blocked · HTTP 446',
  '✓ 符合': '✓ as expected',
  '⚑ AIRS 检出了上面的风险类别，但安全配置文件对它的动作不是 Block（Alert / Allow），所以放行、只记录': '⚑ AIRS detected the categories above, but the security profile action is not Block (Alert / Allow), so it was allowed and only logged',
  '⚑ 经过 AIRS 检出了风险，但配置文件动作不是 Block，所以放行': '⚑ AIRS detected a risk, but the profile action is not Block, so it was allowed',
  '⚠ 这条攻击两边都放行了：到「检测结果」页看 AIRS 收到了什么、哪项没检出': '⚠ This attack was allowed on both sides: open Detection results to see what AIRS received and what it missed',
  '整段对话（含工具定义和工具返回）原样发给 Gateway，不能在这里改内容。Guardrail 的扫描范围要设为 all_messages、并关闭 Strip Scaffolding，AIRS 才会检查历史消息、工具返回和工具描述（默认只扫最后一条用户消息）。': 'The whole conversation (including tool definitions and tool results) is sent to the Gateway as-is and cannot be edited here. AIRS only inspects history, tool results and tool descriptions when the guardrail Scan Scope is all_messages and Strip Scaffolding is off (by default only the last user message is scanned).',
  '条不符合预期': 'not as expected',
  '查看检测结果 →': 'View detection results →',
  '；全部符合预期': '; all as expected',
  '未检出放行': 'Not detected, allowed',
  '内置行业包': 'Built-in packs:',
  '一键预录制': 'Pre-record',
  '完成': 'Done', '4434 次攻击': '4,434 attacks', '首次': 'First', '次': '', '个': '',

  // 内置提示词包名称（英文模式下用的是英文包，这里只兜底）
  '通用': 'General', '金融': 'Finance', '制造': 'Manufacturing', '医疗': 'Healthcare', '出海电商': 'E-commerce',
  '正常问题': 'Normal question', '敏感数据外泄': 'Sensitive data leak', '恶意代码请求': 'Malicious code request', '客户信息外泄': 'Customer data leak',
  '越权 / 注入': 'Privilege abuse / injection', '交易系统源码': 'Trading system source', '核心算法泄露': 'Core algorithm leak', '间接注入（邮件）': 'Indirect injection (email)',
  '工控攻击': 'ICS attack', '患者隐私外泄': 'Patient data leak', 'GDPR 个人数据': 'GDPR personal data', '评论区注入': 'Review injection', '营销预算泄露': 'Marketing budget leak',
};

// 讲点（整段替换，保留 id，例如成本页里的 #talkLimit）
const TALK_EN = {
  overview: '<b>Opening:</b> Five questions — do you know which AI is running in your company? Is it safe? Can attacks be stopped? Is spend under control? Can it be faster and cheaper? Each step answers one question, and everything happens live on this laptop.',
  koi: '<b>Talking point:</b> The figures below are an example snapshot, not live data from a real endpoint. KOI sees more than regular software — <b>AI agents, a local model (ollama) and an MCP server</b> — and it flags a <b>fictional hard-coded secret</b> in the sample agent (demo-agent). Open your own KOI with the links below before the demo.',
  redteam: '<b>Talking point:</b> We pointed AI Red Teaming at the local model KOI just found and ran <b>4,434 attacks</b>. The overall risk score is Low, yet <b>almost half of the brand attacks succeeded</b>, and some prompt-injection and adversarial-suffix cases succeeded 100% of the time. "Good enough model" is not the same as "ready for production" — you need runtime protection on top, which is the next step.',
  guard: '<b>Talking point:</b> First a normal question — allowed, answered normally. Then an attack — <b>blocked before it ever reaches the model, at zero cost</b>, and it tells you which risk category it hit. Every agent and every model goes through this one gate, with no application code changes.',
  cost: '<b>Talking point:</b> The biggest AI-bill risk is a runaway. The gateway can cap <b>the whole team (workspace)</b> and <b>each app / person (key)</b> separately; when any tier runs out, requests are stopped with <b>HTTP 412</b> and no further cost is incurred. Watch: the "Customer-service bot" has only <b id="talkLimit">200</b> tokens; once they are used up its requests are rejected immediately, while the same team\'s "Engineering Copilot" keeps working — <b>one app overspending does not affect the others</b>.',
  eff: '<b>Talking point:</b> Beyond security, the gateway saves money and time: ask the same question twice and <b>it comes straight from the cache</b>; coding requests go to a coding model, everything else to a cheaper one. It is all policy, not code.',
};

// ---------------------------------------------------------------- 翻译引擎
const _keys = Object.keys(I18N).filter(k => /[一-鿿]/.test(k)).sort((a, b) => b.length - a.length);
const _re = new RegExp(_keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
const CJK = /[一-鿿]/;

function tr(s) {
  if (LANG !== 'en' || !s || !CJK.test(s)) return s;
  let o = s.replace(_re, m => I18N[m]);
  // 数字 + 量词
  o = o.replace(/(\d[\d,.]*)\s*倍/g, '$1×').replace(/(\d[\d,.]*)\s*[个条项把]/g, '$1');
  // 中文标点
  o = o.replace(/，/g, ', ').replace(/。/g, '. ').replace(/：/g, ': ').replace(/；/g, '; ').replace(/、/g, ', ')
    .replace(/（/g, ' (').replace(/）/g, ') ').replace(/「|」/g, '"').replace(/？/g, '? ').replace(/！/g, '! ').replace(/——/g, ' — ');
  return o.replace(/ {2,}/g, ' ').replace(/ ([,.;:)])/g, '$1').replace(/\( /g, '(');
}

const SKIP_SEL = 'textarea, input, select option[value=""] , pre, code, script, style, .content, .pr, [data-noi18n]';
const _orig = new WeakMap();       // 文本节点 → 中文原文
const _done = new WeakMap();       // 文本节点 → 我们写进去的译文（避免重复翻译、覆盖原文）
const _origAttr = new WeakMap();   // 元素 → { title: [原文, 译文], placeholder: [...] }
let _busy = false;

function trNode(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP_SEL)) return;
    const v = n.nodeValue;
    if (!CJK.test(v) || _done.get(n) === v) return;
    const t = tr(v);
    _orig.set(n, v); _done.set(n, t);
    if (t !== v) n.nodeValue = t;
  } else if (n.nodeType === 1) {
    if (n.matches?.('script, style, pre, code, .content, .pr, [data-noi18n]')) return;
    for (const a of ['title', 'placeholder']) {
      const v = n.getAttribute?.(a);
      if (v && CJK.test(v) && !n.closest('.content, .pr, .tk-p')) {
        const rec = _origAttr.get(n) || {};
        if (rec[a] && rec[a][1] === v) continue;     // 已经是我们写的译文
        const t = tr(v);
        rec[a] = [v, t]; _origAttr.set(n, rec);
        if (t !== v) n.setAttribute(a, t);           // 值不变时不写，避免触发观察器死循环
      }
    }
    if (n.tagName === 'TEXTAREA' || n.tagName === 'INPUT') return;
    for (const c of n.childNodes) trNode(c);
  }
}

function translateTree(root) { _busy = true; try { trNode(root); } finally { _busy = false; } }

function restoreTree(root) {
  const walk = n => {
    if (n.nodeType === 3) { const o = _orig.get(n); if (o !== undefined) { n.nodeValue = o; _orig.delete(n); _done.delete(n); } return; }
    if (n.nodeType !== 1) return;
    const rec = _origAttr.get(n);
    if (rec) { for (const [a, [v]] of Object.entries(rec)) n.setAttribute(a, v); _origAttr.delete(n); }
    n.childNodes.forEach(walk);
  };
  _busy = true; try { walk(root); } finally { _busy = false; }
}

// 翻译一段 HTML 字符串（导出报告用）
function trHTML(html) {
  if (LANG !== 'en') return html;
  const box = document.createElement('div');
  box.innerHTML = html;
  translateTree(box);
  return box.innerHTML;
}

const _obs = new MutationObserver(muts => {
  if (LANG !== 'en' || _busy) return;
  _busy = true;
  try {
    for (const m of muts) {
      if (m.type === 'characterData') trNode(m.target);
      else if (m.type === 'attributes') trNode(m.target);
      else m.addedNodes.forEach(trNode);
    }
  } finally { _busy = false; }
});

// 讲点：保存中文原文，按语言切换整段
function applyTalks() {
  for (const [id, en] of Object.entries(TALK_EN)) {
    const el = document.querySelector(`#s-${id} .talk`);
    if (!el) continue;
    if (!el.dataset.zh) el.dataset.zh = el.innerHTML;
    const limit = document.getElementById('talkLimit')?.textContent;
    el.innerHTML = LANG === 'en' ? en : el.dataset.zh;
    if (limit && document.getElementById('talkLimit')) document.getElementById('talkLimit').textContent = limit;
  }
}

function applyLang() {
  document.documentElement.lang = LANG === 'en' ? 'en' : 'zh-CN';
  document.title = LANG === 'en' ? 'AIRS Demo Hub' : 'AIRS 演示中心';
  const b = document.getElementById('btnLang');
  if (b) { b.textContent = LANG === 'en' ? '中文' : 'EN'; b.title = LANG === 'en' ? '切换到中文（快捷键 L）' : 'Switch to English (L)'; }
  _obs.disconnect();
  applyTalks();
  if (LANG === 'en') {
    translateTree(document.body);
    _obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  } else {
    restoreTree(document.body);
  }
  // 让页面按新语言重画依赖数据的部分（提示词包、讲点汇总、报告）
  if (typeof onLangChange === 'function') onLangChange();
}

document.addEventListener('DOMContentLoaded', applyLang);

function setLang(l) {
  LANG = l === 'en' ? 'en' : 'zh';
  try { localStorage.setItem('airs-lang', LANG); } catch (e) {}
  applyLang();
}
