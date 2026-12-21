# 七日菜店 · 接口文档（v4.12.1）

> 基地址：与静态站点同源（默认 `/api`）。
> 内容类型：请求与响应均为 `application/json;charset=utf-8`。
> 没有账号体系：学生只提供昵称，教师只保留创建班级时返回的密钥。
> 本文件只描述当前实现，不承诺兼容未来版本。

## 通用

- 请求体上限 **16 KB**，超过返回 `413 body_too_large`。
- 失败响应统一为 `{ ok:false, error:"<code>", message:"<人话>" }`。
- 限流按 IP 固定窗口计数（单进程内存），触发时返回 `429 rate_limited` 并带 `Retry-After`。
- 静态部署没有 `/api` 时，前端把 `health` 判为离线，显示「本期榜单仅本机」。

| 错误码 | HTTP | 含义 |
|---|---|---|
| `bad_json` | 400 | 请求体不是合法 JSON |
| `body_invalid` | 400 | 请求体不是对象 |
| `body_too_large` | 413 | 超过 16 KB（视觉接口约 5.6 MB） |
| `date_invalid` / `date_not_today` | 400 | 日期格式不对 / 不是今天 |
| `seed_invalid` / `seed_mismatch` | 400 | 缺少种子 / 种子与日期对不上 |
| `nickname_invalid` | 400 | 昵称不在 1–16 字，或含 `< > &` |
| `total_invalid` / `correct_invalid` | 400 | 判断总数或判对数越界 |
| `grade_invalid` | 400 | 评级不在白名单 |
| `wrong_invalid` / `wrong_range` | 400 | 错判分布格式错 / 数量越界 |
| `stuck_invalid` | 400 | 卡点超过 8 条或名称超长 |
| `class_invalid` / `class_name_invalid` | 400 | 班级码 / 班级名不合法 |
| `class_not_found` | 404 | 班级不存在或已删除 |
| `class_closed` | 409 | 班级已结束 |
| `teacher_key_invalid` | 401 | 教师密钥不对 |
| `rate_limited` | 429 | 请求太频繁 |
| `session_limit` | 429 | 本次会话 AI 调用达到上限（默认 40 次），已回退本地 |
| `storage_unavailable` | 503 | 未配置外部 REST KV，挑战榜 / 班级榜不可用 |
| `ai_not_configured` | 503 | 服务端没配大模型（前端回退本地） |
| `ai_failed` | 502 | 模型调用失败，或返回了越界内容被拦截 |
| `ai_rate_limited` | 429 | 上游模型服务返回 429，已回退本地 |
| `review_invalid` | 400 | 复盘请求缺少当日数据 |
| `vision_not_configured` | 503 | 服务端没配视觉模型（前端切手动） |
| `vision_failed` | 502 | 视觉调用失败 |
| `vision_timeout` | 504 | 视觉模型请求超时（前端回退手动） |
| `vision_rate_limited` | 429 | 上游视觉模型返回 429（前端回退手动） |
| `image_invalid` / `image_too_large` | 400 / 413 | 图片格式不对 / 超过 4 MB |
| `question_invalid` | 400 | 问题为空或超过 200 字 |
| `not_found` / `method_not_allowed` | 404 / 405 | 路径或方法不支持 |

---

## GET /api/health

返回服务与存储状态，前端用它决定是否显示云端榜单。

```json
{
  "ok": true,
  "version": "v4.12.1",
  "storage": "file",
  "persistent": false,
  "aiCache": "memory",
  "aiCachePersistent": false,
  "dateKey": "2026-12-21",
  "seed": 3603247202,
  "time": "2026-12-21T15:00:00.000Z"
}
```

`storage` 为 `file` / `kv` / `memory`；只有外部 REST KV 配置时 `persistent` 才为 `true`，本地 `file`（重新部署即清空）与 `memory` 均为 `false`。`aiCache` 为 `kv` / `memory`，`aiCachePersistent` 表示 AI 缓存是否写入外部 KV（v4.8 起）。`version` 只从 `package.json` 读取（单一来源）。

---

## GET /api/daily?date=YYYY-MM-DD&nickname=昵称

榜单前 20 与「我的名次」。`date` 省略时取今天；`nickname` 可省略。

```json
{
  "ok": true,
  "date": "2026-12-19",
  "top": [
    { "rank": 1, "nickname": "小满", "score": 87, "correct": 20, "total": 23, "grade": "A" }
  ],
  "me": { "rank": 1, "nickname": "小满", "score": 87, "correct": 20, "total": 23, "grade": "A" },
  "total": 4,
  "storage": "file",
  "persistent": false,
  "now": "2026-12-19"
}
```

- `top` 最多 20 条；`me` 在未提交或未传昵称时为 `null`。
- 只公开昵称、分数、判对数与评级，不返回提交时间、班级码或任何设备信息。

---

## POST /api/daily/submit

提交今天的每日一局成绩。

请求：

```json
{
  "dateKey": "2026-12-19",
  "seed": 3619877726,
  "nickname": "小满",
  "correct": 20,
  "total": 23,
  "grade": "A",
  "wrong": { "microbe": 2, "toxin": 1 },
  "stuck": ["隔夜米饭", "泡发木耳"],
  "classCode": "K7MA2Q"
}
```

- `seed` 必须等于服务端按 `dateKey` 复算的种子。
- `score` 由服务端算：`round(correct / total * 100)`，不接受客户端传分数。
- `classCode` 可选；带上后会检查班级存在且未结束，并把班级挂到成绩上。
- 同昵称同日只保留最好一次；不更好时返回 `kept: true`，但仍会补挂班级码。

响应：

```json
{
  "ok": true,
  "best": { "nickname": "小满", "score": 87, "correct": 20, "total": 23, "grade": "A" },
  "kept": false,
  "rank": 1,
  "total": 4,
  "date": "2026-12-19",
  "storage": "file",
  "persistent": false
}
```

---

## v4.8 每日挑战与班级异步榜

以下接口是 v4.8 新增的独立短局面（5 题），**全部要求服务端配置外部 REST KV**；未配置时返回 `503 storage_unavailable`（`数据不持久 · 榜单不可用`），前端禁用创建 / 加入 / 提交。键名分别为 `qcr:v48:challenge:{YYYY-MM-DD}`、`qcr:v48:class:{CODE}`、`qcr:v48:class:{CODE}:score:{YYYY-MM-DD}`，按日期分键保留 14 天。

### GET /api/challenge/board?date=YYYY-MM-DD&nickname=昵称&code=班级码

全服或指定班级的当日挑战榜。`date` 省略取今天，不能是未来日期；`code` 可选。榜单只返回名次、昵称与分数。

```json
{
  "ok": true,
  "date": "2026-12-21",
  "code": null,
  "className": "",
  "expired": false,
  "top": [{ "rank": 1, "nickname": "小满", "score": 100 }],
  "me": null,
  "total": 1,
  "retentionDays": 14,
  "dates": ["2026-12-21", "2026-12-20"],
  "storage": "kv",
  "persistent": true,
  "now": "2026-12-21"
}
```

### POST /api/challenge/submit

提交当日挑战成绩；`dateKey` 必须是今天，`seed` 必须等于 `challengeSeed(dateKey)`，`total` 固定为 5，`correct` 为 0–5，`classCode` 可选（班级需存在且未结束）。同昵称同日只保留更好成绩。

```json
{
  "dateKey": "2026-12-21",
  "seed": 1234567890,
  "nickname": "小满",
  "total": 5,
  "correct": 4,
  "classCode": "K7MA2Q"
}
```

响应：`{ ok, date, nickname, score, classCode, best:{ nickname, score }, kept, rank, total, classRank, retentionDays, ttlSeconds, storage, persistent }`。

### POST /api/challenge/class

创建挑战班级（也接受 `/api/challenge/class/create`）。请求 `{ "name": "高一一班 · 食品科学" }`（≤24 字，可省略）。响应 `201`：`{ ok, code, teacherKey, name, createdAt, joinUrl, retentionDays, storage, persistent }`。

### POST /api/challenge/class/join

请求 `{ "code": "K7MA2Q", "nickname": "小满" }`。响应 `{ ok, code, nickname, members, name, retentionDays, storage, persistent }`。

### GET /api/challenge/class/board?code=K7MA2Q&date=YYYY-MM-DD&nickname=昵称

要求 `code`；返回格式同 `/api/challenge/board`，并带班级名 `className`。

---

## POST /api/class

创建班级。请求可带 `{ "name": "高一一班 · 食品科学" }`（≤24 字，可不填）。

```json
{
  "ok": true,
  "code": "K7MA2Q",
  "teacherKey": "（仅此一次返回，请保存在本机）",
  "name": "高一一班 · 食品科学",
  "createdAt": 1797618296000,
  "joinUrl": "?class=K7MA2Q",
  "storage": "file",
  "persistent": false
}
```

- 班级码 6 位，字母表去掉 `I / O / 0 / 1`。
- 服务端只存教师密钥的 SHA-256；明文只在这次响应里出现。

---

## POST /api/class/join

```json
{ "code": "K7MA2Q", "nickname": "小满" }
```

响应：

```json
{ "ok": true, "code": "K7MA2Q", "nickname": "小满", "members": 3, "name": "高一一班 · 食品科学" }
```

重复加入同一昵称不会重复计数；班级结束后返回 `409 class_closed`。

---

## GET /api/class/stats?code=K7MA2Q

需要请求头 `x-teacher-key: <创建时返回的密钥>`。

```json
{
  "ok": true,
  "code": "K7MA2Q",
  "name": "高一一班 · 食品科学",
  "status": "open",
  "createdAt": 1797618296000,
  "date": "2026-12-19",
  "members": 3,
  "submitted": 3,
  "completion": 1,
  "avgScore": 61,
  "wrongDist": { "microbe": 9, "toxin": 6, "lethal": 0, "borderline": 1, "waste": 3, "other": 0 },
  "stuck": [{ "label": "隔夜米饭", "count": 2 }],
  "missing": [],
  "top": [{ "rank": 1, "nickname": "陈同学", "score": 78, "correct": 18, "total": 23, "grade": "A" }],
  "recent": [],
  "storage": "file",
  "persistent": false
}
```

- 统计优先取今天；今天没有提交时取最近一次有数据的日期，并在 `date` 中返回。
- `completion` 是 0–1 的小数，`avgScore` 为 0–100 或 `null`。

---

## POST /api/class/finish

需要 `x-teacher-key`。请求 `{ "code": "K7MA2Q" }`。

```json
{ "ok": true, "code": "K7MA2Q", "status": "closed", "closedAt": 1797618296000 }
```

结束之后：不接受新成员、不再收带该班级码的成绩；已有数据仍可查看。

---

## DELETE /api/class?code=K7MA2Q

需要 `x-teacher-key`。删除班级、成员以及所有带这个班级码的成绩。

```json
{ "ok": true, "code": "K7MA2Q", "deleted": true }
```

不可恢复；删除后再次访问教师页返回 `404 class_not_found`。

---

## GET /api/ai/status

返回服务端 AI 能力，不返回密钥。前端用它决定显示「本地检索」还是「AI 增强」。

```json
{
  "ok": true,
  "mode": "local",
  "configured": false,
  "chat": false,
  "vision": false,
  "manager": false,
  "review": false,
  "model": "",
  "visionModel": "",
  "provider": "",
  "cacheMode": "memory",
  "cachePersistent": false,
  "cacheTtlSeconds": 86400,
  "cacheNote": "未配置外部 REST KV：AI 缓存只在当前进程内存中，服务重启即失效。",
  "usage": { "used": 0, "cached": 0, "limit": 40, "remaining": 40 },
  "sessionLimit": 40
}
```

配置后示例：`mode:"ai"`、`chat:true`、`manager:true`、`review:true`、`model:"gpt-4o-mini"`、`cacheMode:"kv"`、`cachePersistent:true`。`manager` / `review` 与 `chat` 同源，均为 `baseUrl` 与 `apiKey` 同时存在才为 `true`；不返回任何密钥字段。`usage` / `sessionLimit` 为 v4.9 会话计数（默认 40，可用 `QCR_AI_SESSION_LIMIT` 调整），`cacheMode` 为 v4.8 缓存位置（`kv` / `memory`）。

---

## POST /api/coach

需要服务端配置 `QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY`；未配置返回 `503 ai_not_configured`，前端自动走本地检索。

请求：

```json
{
  "question": "番茄裂口为什么容易腐烂？",
  "log": [{ "day":2, "id":"tomato1", "truth":"borderline", "action":"keep", "correct":false }]
}
```

- `question` 1–200 字；`log` 可选，服务端只取最近 23 条生成摘要（≤3000 字）。
- 服务端先做本地检索；命中安全护栏（提示注入 / 要求绝对结论 / 依据不足）时直接返回 `mode:"guard"`，不调用模型。
- 模型输出必须是 JSON：`diagnosis`、`citations[{id,quote}]`、`followUp`、`insufficient`。
- 引用逐条校验：`id` 必须在 S1–S16，`quote` 必须是该来源原文子串；不可信引用丢弃并计入 `rejected`。
- 出现「能吃 / 不能吃 / 绝对安全」等结论时，整段作废并返回 `502 ai_failed`。
- v4.9：实际发起模型请求前检查本次会话上限，超过返回 `429 session_limit`（前端回退本地）；响应带 `usage:{used,cached,limit,remaining}`，失败请求同样计入已用次数。

成功响应：

```json
{
  "ok": true,
  "mode": "ai",
  "answer": "机械伤会增加腐烂风险；裂口处更容易被微生物利用。",
  "citations": [
    { "id":"S9", "sourceIndex":8, "title":"Tomato fact sheet", "quote":"番茄低于 10℃ 易冷害；机械伤会增加腐烂" }
  ],
  "followUp": "你看到的是哪一处裂口？",
  "refused": false,
  "rejected": 0,
  "insufficient": false,
  "usage": { "used": 1, "cached": 0, "limit": 40, "remaining": 39 }
}
```

`mode` 取值：

| 值 | 含义 |
|---|---|
| `ai` | 模型回答，引用已清洗 |
| `guard` | 命中本地安全护栏，未调用模型 |
| `local-fallback` | 模型说依据不足或不可用，回退本地答案 |

---

## POST /api/manager

v4.6 新增：AI 店长问答。需要服务端配置模型；未配置返回 `503 ai_not_configured`（前端保持本地规则，不发模型请求）。

请求：

```json
{
  "question": "当前局面怎么样？",
  "runId": "r1abc",
  "day": 2,
  "context": {
    "day": 2,
    "phase": "day",
    "season": "秋收",
    "mode": "自由营业",
    "stats": { "H": 70, "P": 50, "T": 60 },
    "queue": { "length": 3, "index": 1, "remaining": 2, "carried": 0 },
    "item": { "name": "裂口番茄", "prompt": "番茄裂口处发软", "info": ["裂口边缘发暗"], "intel": ["送检"] },
    "ledger": { "sold": 1, "dumped": 0, "intelSpent": 10 },
    "actions": [{ "day": 2, "name": "裂口番茄", "actionLabel": "卖了", "correct": false, "waste": false, "deltaText": "健康 -8" }]
  }
}
```

- `question` 1–200 字；`context` 只接收页面可见信息。服务端按白名单重建上下文，**忽略**请求中的货品隐藏真实状态（`truth` 等）、结局表、成就条件等字段。
- 服务端先执行本地店长规则（复用 `src/game/manager.js`）：命中处置建议 / 能不能吃 / 提示注入等本地拒答时直接返回 `200 mode:"guard"`，不调用模型。
- 模型请求 `max_tokens:400`，服务端超时默认 20 秒；模型输出复用 `sanitizeModel` 清洗引用，并额外拦截处置建议、能不能吃结论、隐藏状态泄露与编造引用；越界返回 `502 ai_failed`，违规文本不会返回给前端。
- 次数限制：同一 `runId` 每局最多 20 次、每个游戏日最多 5 次；超出返回 `429 rate_limited`（`x-ratelimit-scope: manager_run` / `manager_day`），前端提示并回退本地。
- 按 IP 限流：店长 20 次/分钟（`x-ratelimit-scope: manager`）。
- v4.8 缓存：按「当天 + 局面摘要 + 归一化问题」缓存；配置外部 REST KV 时写入 KV（TTL 24 小时），否则只在进程内存。命中返回 `cached:true`，不重复调用模型，也不增加 `usage.used`（只增加 `usage.cached`）。
- v4.9 会话上限：超过返回 `429 session_limit`。

成功响应（模型模式）：

```json
{
  "ok": true,
  "mode": "ai",
  "answer": "当前第 2 天，页面可见信息已核对。",
  "citations": [],
  "followUp": "还想核对哪一项？",
  "refused": false,
  "rejected": 0,
  "insufficient": false,
  "cached": false,
  "cacheMode": "memory",
  "cachePersistent": false,
  "usage": { "used": 1, "cached": 0, "limit": 40, "remaining": 39 }
}
```

`mode` 取值与教练一致：`ai`（模型答案）/ `guard`（本地先拒答，未调模型）/ `local-fallback`（模型依据不足或不可用，回退本地）。

---

## POST /api/review

v4.6 新增：日终复盘。未配置模型返回 `503 ai_not_configured`。

请求：

```json
{
  "runId": "r1abc",
  "day": 2,
  "context": {
    "day": 2,
    "season": "秋收",
    "mode": "自由营业",
    "summary": { "total": 3, "correct": 2, "wrong": 1, "waste": 0 },
    "mistakes": [{ "name": "裂口番茄", "actionLabel": "卖了", "waste": false, "deltaText": "健康 -8" }],
    "actions": [{ "name": "裂口番茄", "actionLabel": "卖了", "waste": false, "deltaText": "健康 -8" }],
    "ledger": { "sold": 2, "dumped": 0, "intelSpent": 10 },
    "ledgerText": "判断关联损失：健康 -8。",
    "stats": { "H": 62, "P": 58, "T": 55 }
  }
}
```

- `context.day` 必须为 1–7，否则 `400 review_invalid`。
- 输入同样按白名单裁剪，不接收隐藏真实状态、结局表、成就条件。
- 模型输出必须为 JSON：`diagnosis`（复盘，≤160 字）、`followUp`（明天注意点）、`citations`（可为空，若引用必须是 S1–S16 原文子串）、`insufficient`；越界（处置建议 / 能不能吃 / 隐藏状态 / 编造引用）返回 `502 ai_failed`。
- 按 IP 限流：复盘 5 次/分钟（`x-ratelimit-scope: review`）。前端每天只请求 1 次并按「当天 + 局面」缓存，同局面重绘不再请求。
- v4.8 服务端缓存：同样按「当天 + 局面」写入 AI 缓存（配置外部 REST KV 时 TTL 24 小时，否则仅进程内存）；命中返回 `cached:true` 且不计入 `usage.used`。v4.9 会话上限超限返回 `429 session_limit`。

成功响应：

```json
{
  "ok": true,
  "mode": "ai",
  "answer": "第 2 天共判断 3 次，对 2 错 1；流水卖出 2 份。",
  "summary": "第 2 天共判断 3 次，对 2 错 1；流水卖出 2 份。",
  "tomorrow": "明天先核对题面信息再决定。",
  "citations": [],
  "rejected": 0,
  "insufficient": false,
  "cached": false,
  "cacheMode": "memory",
  "cachePersistent": false,
  "usage": { "used": 1, "cached": 0, "limit": 40, "remaining": 39 }
}
```

模型依据不足时返回 `200 { ok:true, mode:"local-fallback", reason:"ai_insufficient" }`，前端继续显示本地复盘。

---

## POST /api/vision

需要服务端配置视觉模型（默认与 `QCR_AI_MODEL` 相同，可用 `QCR_AI_VISION_MODEL` 覆盖；`QCR_AI_VISION=0` 可关闭）。

请求：

```json
{ "image": "data:image/jpeg;base64,..." }
```

- 只接受 `data:image/jpeg|png|webp;base64,`；解码后 ≤4 MB；请求体上限约 5.6 MB。
- 图片只在请求内存中处理，不落盘、不写日志、不进数据库。
- 模型只返回候选货品，不返回「能不能吃」的结论。

响应：

```json
{
  "ok": true,
  "mode": "vision",
  "requiresConfirm": true,
  "candidates": [
    { "itemId":"tomato1", "name":"裂口番茄", "confidence":0.84, "reasons":["裂口边缘发暗"], "truth":"borderline", "truthLabel":"临界" }
  ],
  "note": "识别结果只是候选：需要你确认是哪一件货，才生成风险点。",
  "usage": { "used": 1, "cached": 0, "limit": 40, "remaining": 39 }
}
```

- 不存在的货品名会被丢弃；`reasons` 中出现绝对结论也会被过滤。
- 前端必须由用户选中并确认一件货后，才生成风险点与依据。
- v4.9 失败分类：超时返回 `504 vision_timeout`，上游 429 返回 `429 vision_rate_limited`，上游其他错误返回 `502 vision_failed`（带 HTTP 状态）；前端分别提示并统一回退手动选择，失败请求同样计入会话 `usage.used`。会话上限超限返回 `429 session_limit`。
