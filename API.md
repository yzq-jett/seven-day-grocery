# 七日菜店 · 接口文档（v4.3）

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
| `body_too_large` | 413 | 超过 16 KB |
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
| `ai_not_configured` | 503 | 服务端没配大模型（前端回退本地） |
| `ai_failed` | 502 | 模型调用失败，或返回了绝对结论被拦截 |
| `vision_not_configured` | 503 | 服务端没配视觉模型（前端切手动） |
| `vision_failed` | 502 | 视觉调用失败 |
| `image_invalid` / `image_too_large` | 400 / 413 | 图片格式不对 / 超过 4 MB |
| `question_invalid` | 400 | 问题为空或超过 200 字 |
| `not_found` / `method_not_allowed` | 404 / 405 | 路径或方法不支持 |

---

## GET /api/health

返回服务与存储状态，前端用它决定是否显示云端榜单。

```json
{
  "ok": true,
  "version": "v4.3",
  "storage": "file",
  "persistent": true,
  "dateKey": "2026-12-19",
  "seed": 3619877726,
  "time": "2026-12-18T18:28:08.210Z"
}
```

`storage` 为 `file` / `kv` / `memory`；`memory` 时 `persistent` 为 `false`。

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
  "persistent": true,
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
  "persistent": true
}
```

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
  "persistent": true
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
  "persistent": true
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
  "chat": false,
  "vision": false,
  "model": "",
  "visionModel": "",
  "provider": ""
}
```

配置后示例：`mode:"ai"`、`chat:true`、`model:"gpt-4o-mini"`。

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
  "insufficient": false
}
```

`mode` 取值：

| 值 | 含义 |
|---|---|
| `ai` | 模型回答，引用已清洗 |
| `guard` | 命中本地安全护栏，未调用模型 |
| `local-fallback` | 模型说依据不足或不可用，回退本地答案 |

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
  "note": "识别结果只是候选：需要你确认是哪一件货，才生成风险点。"
}
```

- 不存在的货品名会被丢弃；`reasons` 中出现绝对结论也会被过滤。
- 前端必须由用户选中并确认一件货后，才生成风险点与依据。
