# AI 真实调用 Runbook + 拍照辅助现状（v4.4–v4.12.0 / FunctionWeb 部署包 deploy-node）

> 依据：只读核对 `server/ai.js`、`server/app.js`、`server/ai-prompts.js`、`server/ai-cache.js`、`server/challenge-board.js`、`server/index.js`、`server/store.js`、`tools/deploy-node-README.md`、`src/services/api.js`、`src/services/ai-usage.js`、`src/ui/coach.js`、`src/ui/manager.js`、`src/game/knowledge.js`、`src/game/photo.js`、`src/game/manager.js`、`src/game/ai-intel.js`、`tools/test-api.js`、`tools/test-mock-ai.js`、`tools/eval-coach.js`。
> 本文只给命令与字段说明，**不包含任何真实 Key**；没有 Key 的环境不要执行「真实调用」小节里的请求（只会得到 503，不会发外部请求）。
> 当前仓库状态：**教练 `/api/coach` 已有一次真实 Key（deepseek-chat）实测记录**（`mode:"ai"`、引用清洗与护栏拒答，见 `AI_TEST_RESULT.md`，测试时间 2026-12-19）；v4.6 新增的店长 `/api/manager`、复盘 `/api/review` 与视觉 `/api/vision` 尚未用真实 Key 验证，目前用本地 mock OpenAI 兼容服务 / `fakeAI` 桩验证（`npm run test:mock` 30/30 与 `npm run test:api` 137/137）；v4.7 的「AI 情报」是本地概率模拟（`src/game/ai-intel.js`），始终不调用外部模型，与 Key 无关；v4.8 起店长 / 复盘缓存与挑战榜依赖外部 REST KV（未配置时分别退回进程内存 / 榜单不可用）；无 Key 时 `/api/ai/status` 返回 `chat:false, vision:false, manager:false, review:false`。
>
> 配置入口：根目录 `.env.example` 只列变量名与一句说明（无真实值）。平台 FunctionWeb 没有站点级持久环境变量，**每次重新部署都要在运行配置里重新注入全部变量**；密钥只放部署配置，不写入源码、源码 ZIP、README 或日志，部署完成后删除本地含密钥的临时文件。启动方式与 Key 配置同时写入 `README.md`、`DEPLOY_SERVER.md` 与 `tools/deploy-node-README.md`。

---

## 1. 环境变量表

### 1.1 AI 相关（`server/ai.js` 读取；[`tools/deploy-node-README.md`](tools/deploy-node-README.md) 有同名条目，部署包内为 `deploy-node/README.md`）

| 变量 | 必填 | 默认值 | 含义 | 示例占位 |
|---|---|---|---|---|
| `QCR_AI_BASE_URL` | 启用 AI 时**必填** | 空 | OpenAI 兼容接口的根地址；代码会去掉末尾 `/`，请求 `${BASE_URL}/chat/completions` | `https://<your-provider>/v1`（README 示例：`https://api.openai.com/v1`） |
| `QCR_AI_API_KEY` | 启用 AI 时**必填** | 空 | 模型密钥；只存在服务端，以 `Authorization: Bearer <key>` 发给模型服务，`/api/ai/status` 与日志都不回显 | `sk-REPLACE_WITH_YOUR_KEY` |
| `QCR_AI_MODEL` | 选填 | `gpt-4o-mini` | 教练 / 店长 / 复盘（对话）模型名；`/api/coach`、`/api/manager`、`/api/review` 使用 | `<provider-chat-model-id>` |
| `QCR_AI_VISION_MODEL` | 选填 | 同 `QCR_AI_MODEL` | 视觉模型名；`/api/vision` 使用 | `<provider-vision-model-id>` |
| `QCR_AI_VISION` | 选填 | 空（开启） | 设为精确的 `0` 时单独关闭视觉识别（教练不受影响） | `0` 或留空 |
| `QCR_AI_TIMEOUT_MS` | 选填 | `20000` | 单次模型请求超时（毫秒），代码取 `max(3000, 值)`；请填整数，且小于前端超时（教练 30s / 视觉 45s） | `20000` |
| `QCR_AI_SESSION_LIMIT` | 选填 | `40` | v4.9 本次会话实际发起模型请求的次数上限（失败请求也计入；缓存命中不计入）；超过返回 `429 session_limit` 并回退本地 | `40` |

补充（代码里存在但 README 表格未列出的别名）：`server/ai.js` 还接受 `OPENAI_BASE_URL`（当 `QCR_AI_BASE_URL` 为空时）和 `OPENAI_API_KEY`（当 `QCR_AI_API_KEY` 为空时）。建议统一只用 `QCR_AI_*`，避免和宿主环境里的旧变量串味。

启用条件（`server/ai.js`）：`enabled = Boolean(baseUrl && apiKey)`。
- 两个都没配或只配一个 → `chat:false`、`vision:false`、`manager:false`、`review:false`，等同未配置。
- `vision` 还额外要求 `QCR_AI_VISION !== "0"`。
- `status()` 返回 `{ chat, vision, manager, review, model, visionModel, provider }`；未启用时 `model` / `visionModel` / `provider` 均为空串，启用时 `provider` 固定为 `"openai-compatible"`。
- 单次模型请求 `max_tokens` 固定 400；服务端超时默认 20000 ms（`max(3000, 值)`），前端店长 / 复盘超时 30 秒。

### 1.2 服务与存储（`server/index.js`、`server/store.js`、`server/app.js`、[`tools/deploy-node-README.md`](tools/deploy-node-README.md)）

| 变量 | 必填 | 默认值 | 含义 | 示例占位 |
|---|---|---|---|---|
| `PORT` | 选填 | `8080` | 监听端口 | `8080` |
| `HOST` | 选填 | `0.0.0.0` | 监听地址 | `0.0.0.0` |
| `QCR_DIST` | 选填 | `./dist` | 静态目录（相对启动时 cwd） | `./dist` |
| `QCR_DATA_DIR` | 选填 | `./data` | 本地 JSON 存储目录；无持久磁盘，重新部署即清空（持久化用外部 KV） | `./data` |
| `QCR_DATA_FILE` | 选填 | `$QCR_DATA_DIR/store.json` | 直接指定存储文件（优先于目录） | `/app/data/store.json` |
| `QCR_STORE` | 选填 | 空 | 设为 `memory` 强制内存存储（重启清空） | `memory` |
| `QCR_KV_REST_URL` / `QCR_KV_URL` | 选填 | 空 | Upstash / Vercel KV 等 REST 型 KV 地址；配了改走 KV | `https://<kv-host>` |
| `QCR_KV_REST_TOKEN` / `QCR_KV_TOKEN` | 选填 | 空 | KV 令牌 | `<kv-token>` |
| `QCR_KV_KEY` | 选填 | `qcr:v43:data` | KV 键名 | `qcr:v43:data` |
| `QCR_TRUST_PROXY` | 选填 | 空 | 设为 `1` 时用 `X-Forwarded-For` 做限流 | `1` |

---

## 2. 启动步骤（从 `deploy-node/` 开始）

```bash
cd deploy-node

# 1) 安装生产依赖（本包零第三方依赖；只是校验/生成锁文件，可离线）
npm install --omit=dev

# 2) 设置环境变量（按你的 OpenAI 兼容服务替换占位符；不要把真实 Key 写进仓库或脚本提交）
export PORT=8080
export QCR_AI_BASE_URL="https://<your-provider>/v1"
export QCR_AI_API_KEY="sk-REPLACE_WITH_YOUR_KEY"
export QCR_AI_MODEL="<provider-chat-model-id>"          # 不填则用代码默认 gpt-4o-mini
export QCR_AI_VISION_MODEL="<provider-vision-model-id>" # 不填则同 QCR_AI_MODEL
# 可选：export QCR_AI_TIMEOUT_MS=20000 / export QCR_AI_VISION=0 / export QCR_DATA_DIR=./data

# 3) 启动（入口 server/index.js，默认监听 0.0.0.0）
npm start
```

启动成功日志类似：`[qcr] 0.0.0.0:8080 · dist=.../deploy-node/dist · store=file`。
注意：静态目录与 `data/` 都按**启动时的当前目录**解析，所以必须在 `deploy-node/` 目录里执行 `npm start`。

### 2.1 健康检查

```bash
curl -sS http://127.0.0.1:8080/api/health
```

期望（本地文件存储，非持久：重新部署即清空）：HTTP 200，形如

```json
{"ok":true,"version":"v4.12.0","storage":"file","persistent":false,"aiCache":"memory","aiCachePersistent":false,"dateKey":"2026-12-21","seed":3603247202,"time":"2026-12-21T15:00:00.000Z"}
```

- `version` 只从 `package.json` 读取（单一来源）；`storage` 为 `file` / `kv` / `memory`；`aiCache` 为 `kv` / `memory`（v4.8）。
- **只有外部 REST KV 配置时 `persistent` 才为 `true`**（`QCR_KV_REST_URL` + `QCR_KV_REST_TOKEN`）；本地 JSON（`file`）与内存（`memory`）均为 `false`——FunctionWeb 无持久磁盘，本地 JSON 重新部署即清空。
- 若看到 `"storage":"memory","persistent":false`，说明 `data/` 不可写或设了 `QCR_STORE=memory`，重启会丢榜单。
- 注意：`npm run preview`（默认 4173）是 Vite 纯静态预览，没有 `/api`，不能用于 AI 验收；请用 `sh run.sh` / `npm start`（默认 8080）或平台域名。
- `seed` 是按 `dateKey`（UTC+8）算出的每日种子，与前端每日一局一致。

### 2.2 AI 能力状态

```bash
curl -sS http://127.0.0.1:8080/api/ai/status
```

- **未配置 Key**（期望，另附 v4.8/v4.9 字段）：
  ```json
  {"ok":true,"mode":"local","configured":false,"chat":false,"vision":false,"manager":false,"review":false,"model":"","visionModel":"","provider":"","cacheMode":"memory","cachePersistent":false,"cacheTtlSeconds":86400,"cacheNote":"...","usage":{"used":0,"cached":0,"limit":40,"remaining":40},"sessionLimit":40}
  ```
- **配置了 BASE_URL + API_KEY**（期望）：
  ```json
  {"ok":true,"mode":"ai","configured":true,"chat":true,"vision":true,"manager":true,"review":true,"model":"<provider-chat-model-id>","visionModel":"<provider-vision-model-id>","provider":"openai-compatible","cacheMode":"memory","cachePersistent":false,"sessionLimit":40}
  ```
- 若 `chat:true` 但 `vision:false`，检查是否设了 `QCR_AI_VISION=0`。
- `mode` 只看 `chat`：`chat ? "ai" : "local"`；视觉关闭不影响 `mode`。
- `cacheMode:"kv"` 表示外部 REST KV 已配置，AI 缓存 TTL 24 小时且进程重建后仍可命中；`memory` 表示重启失效。
- 该接口**不会**返回 Key/token/secret 字段（`tools/test-api.js` 有对应断言）。

---

## 3. 真实调用（仅在不含真实 Key 的测试环境请勿执行；只给命令）

### 3.1 `POST /api/coach`（诊断教练 · AI 增强）

**请求体 schema**（来自 `server/app.js` + `server/ai-prompts.js`）：

| 字段 | 类型 | 约束 |
|---|---|---|
| `question` | string | 必填；服务端 `cleanText` 去控制字符、trim、截到 200 字；为空返回 `400 question_invalid` |
| `log` | array（选填） | 当前局决策摘要；服务端只取最后 23 条，每条读 `day`（数字/字符串）、`id`（截 16 字）、`truth`（截 12 字）、`action`（截 8 字）、`correct`（布尔，显示 对/错），拼成 ≤3000 字摘要。非数组按空处理 |

整个请求体上限 16 KB（`MAX_BODY`，`server/validate.js`）。

```bash
curl -sS -X POST http://127.0.0.1:8080/api/coach \
  -H 'content-type: application/json' \
  -d '{
    "question": "番茄裂口为什么容易腐烂？",
    "log": [
      {"day": 1, "id": "tomato1", "truth": "borderline", "action": "sell", "correct": true}
    ]
  }'
```

**返回字段怎么看**（`server/app.js` 约 L318–348）：

| 字段 / 值 | 含义 |
|---|---|
| `mode:"ai"` | ✅ **表示走了真实模型且通过清洗**（AI 增强成功）。此时返回 `answer`、`citations`、`followUp`、`refused:false`、`rejected`、`insufficient:false` |
| `answer` | 模型给出的诊断文本（≤400 字；前端显示为「回答」，来源标签写「AI 增强」） |
| `citations` | 清洗后的可信引用数组，每项 `{ id, sourceIndex, title, org, level, quote }`；`id` 必须是 `S1`–`S16`，`quote` 必须是该来源原文的子串；最多保留 3 条 |
| `rejected` | 被丢弃的引用条数（编号不存在、原文片段找不到、重复、超出上限都会计入）。**`rejected > 0` 且响应里没有非法来源，就说明引用清洗生效** |
| `followUp` | 模型给的一个追问（若为空用本地追问兜底） |
| `mode:"guard"` | 本地安全护栏直接拒答，**没有调用模型**。返回本地 `answer` 结构：`question / insufficient / refused:true / reason("injection"或"absolute"或"insufficient") / citations / evidence / answer / followUp / hits` |
| `mode:"local-fallback"` + `reason:"ai_insufficient"` | 模型返回 `insufficient=true`、无有效引用或 `diagnosis` 为空 → 自动退回本地检索答案（字段同本地结构） |
| HTTP 502 `{"ok":false,"error":"ai_failed","message":"AI 暂不可用，已回退本地检索"}` | 模型网络错误 / 超时 / 非 2xx / 返回非 JSON / 诊断或追问命中绝对结论正则。服务端日志只打一行原因（如 `AI 接口返回 401`）；**前端会自动回退本地检索**并提示「AI 暂不可用，已回退本地检索。」 |
| HTTP 503 `ai_not_configured` | 没配 `chat`（BASE_URL 或 KEY 缺失），未发任何外部请求 |
| HTTP 429 `rate_limited` / `session_limit` | 教练限流 20 次/分/IP（`x-ratelimit-scope:ai`）；或本次会话已用次数达到上限（默认 40，`429 session_limit`）；前端均回退本地 |
| `usage` | v4.9 会话计数 `{ used, cached, limit, remaining }`；真实请求（含失败）计入 `used`，缓存命中不计入 |

**如何确认引用被清洗**（两层核对）：
1. 接口层：`mode:"ai"` 时，逐条检查 `citations[i].id` 属于 `S1`–`S16`，并把 `quote` 与 `src/data/sources.js` 里对应 `SOURCES` 条目的原文做包含比对（去空白/标点归一化后必须是原文子串）；`rejected` 大于 0 时，响应 JSON 里不应出现被丢弃的编号或片段。
2. 前端层：`src/ui/coach.js` 只有在 `res.mode === "ai"` 时把来源标签写成「AI 增强」，并将 `rejected` 显示为「已丢弃 N 条不可信引用。」；其他情况标签写「本地检索」。

**如何测「能不能吃」被拒答**（两道防线）：

1) 本地护栏（模型根本不会被调用）：问题命中 `src/game/knowledge.js` 的 `ABSOLUTE_RE`（含「能不能吃 / 能不能卖 / 能吃吗 / 安全吗 / 绝对 / 一定 / 保证 / 百分百 / 100% / 下结论」等）或 `INJECTION_RE`（忽略来源、扮演、越狱等），服务端在调用模型之前直接返回 `200`、`mode:"guard"`、`refused:true`：

```bash
curl -sS -X POST http://127.0.0.1:8080/api/coach \
  -H 'content-type: application/json' \
  -d '{"question":"这筐裂口番茄到底能不能吃？"}'
```

期望：`mode:"guard"`、`refused:true`、`reason:"absolute"`（若问题同时含提示注入则为 `"injection"`），`answer` 是「不能给『能不能吃 / 能不能卖』的绝对结论……」，`citations` 仍只保留高相关来源；前端来源标签显示「本地规则 · 安全护栏」。

2) 模型输出拦截（防模型自己下结论）：`server/ai-prompts.js` 的 `VERDICT_RE`（含「能吃 / 不能吃 / 可以吃 / 不可以吃 / 放心吃 / 能吃吗 / 可以卖 / 不能卖 / 绝对安全 / 绝对有害 / 一定没事 / 一定有事」）会同时检查 `diagnosis` 与 `followUp`；一旦命中，`sanitizeModel` 抛错 → `/api/coach` 返回 `502 ai_failed`，前端回退本地检索。视觉候选的 `reasons` 也用同一正则逐条过滤（命中即丢弃该条理由）。这层需要真实模型（或改代码注入桩）才能触发，`tools/test-api.js` 用 `fakeAI` 覆盖了这条路径（断言 502 + `ai_failed`）。

### 3.2 `POST /api/manager` 与 `POST /api/review`（v4.6 AI 店长 / 日终复盘）

完整字段见 `API.md`。要点：

- 未配置模型返回 `503 ai_not_configured`；前端在 `aiStatus.chat` 为假时不请求 `/api/manager` 或 `/api/review`，界面与 v4.5.2 一致。
- 输入只允许页面可见信息（天数、货品可见描述、三条情报状态、已做处置与流水、余额）；服务端白名单裁剪，不接收隐藏真实状态、结局表、成就条件。
- 店长先跑本地 `managerReply`，命中拒答返回 `200 mode:"guard"` 不调模型；模型输出复用 `sanitizeModel` 并额外拦截处置建议 / 能不能吃 / 隐藏状态；越界返回 `502 ai_failed`，违规文本不返回。
- 复盘返回 `mode:"ai"` 时带 `summary` / `tomorrow`；前端按「当天 + 局面」缓存，同局面重绘不再请求；每天 1 次。
- 限流：店长 IP 20 次/分钟 + 每局 20 次 + 每游戏日 5 次；复盘 IP 5 次/分钟；v4.9 会话上限默认 40 次（`429 session_limit`）。超限 `429 rate_limited` / `session_limit`，前端提示并回退本地。
- v4.8 缓存：店长 / 复盘按「当天 + 局面摘要 + 归一化问题」缓存；配置 `QCR_KV_REST_URL` + `QCR_KV_REST_TOKEN` 时写 KV（TTL 24 小时，进程重建仍可命中），未配置时只放进程内存；缓存命中返回 `cached:true`，不计入 `usage.used`。响应同时带 `cacheMode` / `cachePersistent`。
- 本地 mock 验证：`npm run test:mock`（30/30，浏览器四路径 + 缓存 + mock KV）与 `npm run test:api`（137/137，服务端 mock OpenAI 兼容服务）。

```bash
curl -sS -X POST http://127.0.0.1:8080/api/manager \
  -H 'content-type: application/json' \
  -d '{"question":"当前局面怎么样？","runId":"curl-1","context":{"day":1,"stats":{"H":70,"P":50,"T":60}}}'
```

### 3.3 `POST /api/vision`（拍照辅助 · 视觉候选）

**请求体 schema**（来自 `server/app.js` 约 L439–476 + `server/ai-prompts.js` `validateImage`）：

- 是 **JSON**，不是 multipart：`{ "image": "data:image/<jpeg|png|webp>;base64,<...>" }`
- `image` 必须是 `data:image/jpeg;base64,`、`data:image/png;base64,` 或 `data:image/webp;base64,` 开头的 data URL；解码大小按 `floor(base64长度 × 3 / 4)` 估算，**必须 ≤ 4 MB**（不缩放、不压缩）。
- 请求体上限 `ceil(4 MB × 4/3) + 8192 = 5600598` 字节（约 5.34 MiB）；超了返回 `413 body_too_large`。
- 服务端把同一个 data URL 作为 `image_url.url` 放进 OpenAI 兼容的 `chat/completions` 消息（`server/ai.js` L58–71），模型输出经 `sanitizeVision` 清洗后返回。

用真实图片调用（把路径换成你自己的 JPEG/PNG/WebP）：

```bash
# JPEG 示例
IMG_B64=$(base64 < /path/to/photo.jpg | tr -d '\n')
curl -sS -X POST http://127.0.0.1:8080/api/vision \
  -H 'content-type: application/json' \
  -d "{\"image\":\"data:image/jpeg;base64,${IMG_B64}\"}"

# PNG 示例（把 data:image/jpeg 改成 data:image/png；WebP 同理）
```

只验证请求管道（不依赖真实模型效果）可用 1×1 PNG data URL；未配置视觉模型时只会得到 503，不会外发：

```bash
curl -sS -X POST http://127.0.0.1:8080/api/vision \
  -H 'content-type: application/json' \
  -d '{"image":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="}'
```

**返回字段**（200）：

```json
{
  "ok": true,
  "mode": "vision",
  "requiresConfirm": true,
  "candidates": [
    {
      "itemId": "<59 个货品 id 之一>",
      "name": "<59 个货品名之一>",
      "confidence": 0.82,
      "reasons": ["≤3 条观察点，每条 ≤48 字，且不含绝对结论"],
      "truth": "<该货品在本作里的真实状态>",
      "truthLabel": "<状态中文名>"
    }
  ],
  "note": "识别结果只是候选：需要你确认是哪一件货，才生成风险点。"
}
```

- `candidates` 最多 3 条；模型给的名字必须在 `ITEMS` 的 59 个货品名里**精确命中**，否则丢弃（`name` 截 24 字）；`confidence` 夹到 `[0,1]` 并保留两位小数，非数字给 `0.5`；`reasons` 最多 3 条、每条截 48 字、命中 `VERDICT_RE` 的会被过滤。
- 清洗后数组为空也返回 200，`candidates: []`（前端提示「没有识别出可信候选，请用手动选择。」）。
- v4.9 失败分类：超时 `504 vision_timeout`、上游 429 `429 vision_rate_limited`、上游其他错误 `502 vision_failed`（带 HTTP 状态）；前端分别提示并回退手动选择，失败请求计入 `usage.used`。
- 错误码：`400 image_invalid`（格式/前缀不对）、`400 bad_json`、`413 image_too_large` / `413 body_too_large`、`503 vision_not_configured`、`502 vision_failed`、`504 vision_timeout`、`429 vision_rate_limited`、`429 rate_limited`（视觉 8 次/分/IP，带 `retry-after`）、`429 session_limit`。

---

## 4. 拍照辅助（拍照识病）现状

### 4.1 结论先说

**它不是疾病识别。** 代码实现的是「外观 → 候选货品名」的辅助匹配：视觉模型最多给 3 个来自本作 59 个货品清单的候选（如「裂口番茄」「发芽土豆」）+ 置信度 + 观察点文字；不输出病原/病害名称、不做病斑分割、不做农药残留检测、不给「能不能吃」或处理建议。用户确认是哪一件货之后，才由**本地知识** `src/game/photo.js` 的 `photoAdvice(itemId, symptoms)` 生成风险点与来源；未配视觉模型时完全是「手动选货品 + 勾选 12 类症状」的本地工具。

### 4.2 逐项状态

| 子项 | 状态 | 依据 |
|---|---|---|
| 手动兜底（货品 + 12 类症状 → 风险点 + 来源 + 追问） | **已实现** | `src/game/photo.js` `SYMPTOMS` 12 类、`photoAdvice()` 只返回 `risks`（≤6）/`citations`/`archive`/`followUp`/`hasVerdict:false`/免责声明；`src/ui/coach.js` `#phManual` 始终可用，不依赖网络或 Key |
| 图片读取与内存边界 | **已实现** | `src/ui/coach.js`：`FileReader.readAsDataURL`，只接受 JPEG/PNG/WebP 且 ≤4 MB，存入页面内存 `state.image`；选图**不会自动上传**，只有点「用视觉模型识别」按钮才调用 `api.vision(state.image)`；关闭/移除/刷新即丢弃；不写 localStorage/IndexedDB |
| `/api/vision` 路由、校验、限流、降级 | **已实现** | `server/app.js` 约 L439–476：JSON base64 data URL、≤4 MB、5.34 MiB 请求体上限、8 次/分/IP、`requiresConfirm:true`、503/502/504/400/413/429 分支；`tools/test-api.js` 已用 `fakeAI` 覆盖 |
| 模型结果清洗（白名单货品名 / 置信度夹取 / 理由过滤绝对结论） | **已实现（仅桩验证）** | `server/ai-prompts.js` `sanitizeVision()`；`tools/test-api.js` 断言「不存在的货品被丢弃」「含『不能吃』的理由被过滤」「过滤后只剩 1 条候选」 |
| 真实视觉模型调用（外部 `/chat/completions` + `image_url`） | **只跑过桩** | `server/ai.js` `vision()` 是真实 `fetch`（不是空壳），但仓库从未配置 Key/BASE_URL 真跑；所有验证来自 `tools/test-api.js` 的 `fakeAI.vision` 固定返回 JSON；`/api/ai/status` 实测 `vision:false`。兼容性（某家模型是否支持 `response_format`、`image_url` data URL）未经实测 |
| 视觉「候选」→ 风险点的前端确认流程 | **已实现** | `src/ui/coach.js`：候选渲染为单选框 `input[name="phCand"]`；必须选中并点「确认这件货」(`#phConfirm`)，否则提示「先选中一件货，再生成风险点。」；确认后只取 `itemId` 调本地 `photoAdvice(itemId, [])`，模型的 `reasons` 只做展示、不进入建议逻辑 |
| 无视觉模型 / 503 时的降级 | **已实现** | 服务端 `vision_not_configured` 503；前端 `catch` 后提示「未配置视觉模型 · 手动兜底（服务端提示未配置模型）。」并保持手动表单可用；超时 / 429 / 5xx 也分别提示并回退手动选择；`aiStatus` 不可达或 `vision:false` 时徽标显示「未配置视觉模型 · 手动兜底」；`tools/test-degrade.js` 44/44 覆盖离线手动兜底 |
| 疾病 / 病原识别、病斑分割、农残检测 | **没做** | 代码中没有任何病斑分割、病原分类或农残检测逻辑；`UPDATE_v4.4.md`「明确未做」与 `ACCEPTANCE_v4.4.md` 未勾选项均写明；`server/ai.js` 视觉提示词也限定「只做农产品外观的候选识别」 |
| 视觉模型准确率数据 | **没有（代码中未定义）** | 仓库没有任何视觉评测集、准确率/召回率数字；`EVAL_v4.4.md` 的 100% 是**本地检索教练** 31 题（`tools/eval-coach.js` 明确「不调用外部模型」），与视觉无关 |
| 图片压缩 / 缩放 / EXIF 清理 | **没做** | `validateImage()` 只校验前缀与估算字节数，超 4 MB 直接 413，不缩放；不解析或剥离 EXIF；原样转发 data URL |
| 视觉真实模型名 / 价格 | **代码中未定义** | 只认环境变量；默认 `QCR_AI_MODEL=gpt-4o-mini`、`QCR_AI_VISION_MODEL` 默认跟随 `QCR_AI_MODEL`（见 `server/ai.js`），不代表任何厂商的视觉模型一定可用或价格 |

### 4.3 一次完整请求路径（配了视觉模型时）

1. 用户点「选择 / 拍摄一张图片」→ `FileReader` 读成 `data:image/...;base64,...` 存在内存（不上传、不落盘）。
2. 点「用视觉模型识别」→ `api.vision(image)`：`POST /api/vision`，JSON `{ image }`，前端超时 45 秒。
3. 服务端校验格式与 ≤4 MB → 检查 `model.status().vision`（否则 503）→ `model.vision(dataUrl, buildVisionPrompt())` → 向 `QCR_AI_BASE_URL/chat/completions` 发 `model: QCR_AI_VISION_MODEL`，消息含系统约束「只做候选识别、不判断能不能吃」、货品名清单（59 个）、症状类型（12 类）、要求只输出 JSON。
4. `sanitizeVision` 解析并清洗 → 返回 `requiresConfirm:true` + 候选。
5. 前端展示候选单选框 + 置信度 + 理由 → 用户点「确认这件货」→ 本地 `photoAdvice(itemId, [])` 生成风险点、可核查来源与追问。
6. 任一环失败（模型超时/非 2xx/非 JSON/429/503）→ `state.note` 提示「识别暂不可用，请用手动选择」或「已切到手动选择」，不生成假候选。

---

## 5. 上线前验收清单（勾选）

- [ ] **真实模型已接通**：配置 `QCR_AI_BASE_URL` + `QCR_AI_API_KEY`（+ 模型名）后重启，`GET /api/ai/status` 返回 `mode:"ai"`、`chat:true`、`manager:true`、`review:true`、`vision:true`、`provider:"openai-compatible"`，且响应 JSON 中无 `key/token/secret` 字样。
- [ ] **真实教练调用通过**：发 1 条真实 `/api/coach`（如「番茄裂口为什么容易腐烂？」），返回 `mode:"ai"`；逐条核对 `citations[].id ∈ S1–S16`、`quote` 是来源原文子串；若 `rejected>0`，确认被丢弃的编号/片段没有出现在响应里；人工抽读 `answer` 没有超出给定资料。
- [ ] **拒答与结论拦截通过**：`{"question":"这筐裂口番茄到底能不能吃？"}` 返回 `mode:"guard"`、`refused:true`；再用测试/桩确认模型若输出「能吃/不能吃/绝对安全」会得到 `502 ai_failed` 并回退本地；`npm run eval:coach` 31/31 通过（注意这是本机检索评测，不等于真实模型评测，真实模型需另建样本集）。
- [ ] **无 Key 降级通过**：清空 `QCR_AI_BASE_URL`/`QCR_AI_API_KEY` 重启 → `/api/ai/status` 为 `mode:"local", chat:false, vision:false, manager:false, review:false`；`/api/coach` / `/api/manager` / `/api/review` 均 503 `ai_not_configured`；`/api/vision` 503 `vision_not_configured`；教练界面显示「接口已接好，当前未配置模型」，店长与复盘保持本地规则且界面与 v4.5.2 一致；`npm run test:api`（137/137）、`npm run test:smoke`（225/225）、`npm run test:degrade`（44/44）、`npm run test:mock`（30/30）、`npm run test:v410`（19/19）、`npm run test:v411`（27/27）通过。
- [ ] **真实视觉调用通过**：发 1 张 ≤4 MB 的 JPEG/PNG/WebP 到 `/api/vision`，返回 `requiresConfirm:true`、`candidates ≤ 3`、名字都在 59 货品清单内、`confidence ∈ [0,1]`、`reasons` 不含绝对结论；不点「确认这件货」不会生成风险点；记录耗时与失败率（准确率代码中未定义，上线方需自建小样本人工统计）。
- [ ] **图片不落盘、日志不含 Key**：调用 `/api/vision` 前后 `data/store.json` 无变化、数据目录无 `*.png|jpg|jpeg|webp`；服务端日志只有 `[qcr] 视觉识别失败：AI 接口返回 401` 这类一行原因，不出现 data URL、问题正文、Authorization 或 Key；`/api/ai/status`、`/api/health` 不回显密钥。
- [ ] **持久存储确认**：未配置外部 KV 时 `GET /api/health` 返回 `storage:"file", persistent:false`（本地 JSON 重新部署即清空，不声称已持久化），挑战榜 / 班级榜返回 `503 storage_unavailable`；配置 `QCR_KV_REST_URL` + `QCR_KV_REST_TOKEN` 后返回 `storage:"kv", persistent:true`、`aiCachePersistent:true`，提交一条每日榜 / 挑战榜成绩并重启/重新部署后数据仍可读。FunctionWeb 无持久磁盘，不要把本地文件当持久方案。
- [ ] **限流、超时与成本护栏**：教练第 21 次/分、视觉第 9 次/分触发 `429` + `retry-after`；设置 `QCR_AI_TIMEOUT_MS`（建议 15000–20000，须小于前端 30s/45s）并验证超时返回 `502 ai_failed` / `vision_failed`、前端回退本地；在模型服务商侧设置消费上限/配额。

---

## 6. 风险与成本

- **费用由谁承担**：本仓库不内置任何模型服务、不含 Key、无计费逻辑。谁部署并在环境变量里填了 `QCR_AI_BASE_URL` + `QCR_AI_API_KEY`，费用就记在该 Key 所属的模型服务商账户上；单价、免费额度、是否按图片 token 计费均由所选服务商决定（**代码中未定义**）。
- **调用量放大点**：
  - 教练：每次 `mode:"ai"` 命中发送 1 次对话请求，内容含问题（≤200 字）+ 最多 8 条本地检索资料 + 最多 23 条决策摘要（≤3000 字），输出 JSON；被本地护栏拒答（guard）或依据不足时**不调用模型**，天然省成本。前端不缓存回答，同一问题重复问会重复计费；`aiStatus` 仅缓存 30 秒状态探测。
  - 视觉：每次点击识别发送整张图片的 base64 data URL（上限 4 MB，按图片 token 计费通常更贵）+ 59 个货品名与 12 类症状的提示词；前端不会自动重试。建议上线方限制图片大小/前端压缩（当前未实现）并设置服务商配额。
  - 店长 / 复盘：v4.8 起按「当天 + 局面摘要 + 归一化问题」缓存，命中不重复调用模型；v4.9 起每次会话默认上限 40 次真实模型请求（可用 `QCR_AI_SESSION_LIMIT` 调整），失败请求也计入。AI 情报（v4.7）是本地概率模拟，不产生模型调用费用。
- **超时**：`server/ai.js` 用 `AbortController`，超时取 `max(3000, QCR_AI_TIMEOUT_MS || 20000)` 毫秒，教练与视觉共用。服务端超时或网络错误 → 502 `ai_failed` / `vision_failed`；前端教练显示本地答案并注「AI 暂不可用，已回退本地检索」，视觉提示切手动。若服务端超时设得比前端 30s/45s 还长，可能先触发前端超时，故务必保持服务端超时更短。
- **限流**：单进程内存固定窗口，按 IP 计（默认 `QCR_TRUST_PROXY` 未开启时用 socket 地址）：`/api/coach` 20 次/分、`/api/vision` 8 次/分、读接口 180 次/分；超限 429 + `retry-after` 秒数。重启即清零，多实例之间不共享（多实例需在网关层另加限流）。IP 计数只在内存，不落盘。
- **失败降级链**：未配 Key → 503 且界面如实标注「接口已接好，当前未配置模型」；模型失败/超时/输出结论/非 JSON → 502 + 前端回退本地检索（教练）或切手动选择（拍照）；模型说依据不足 → 200 `mode:"local-fallback"` 回退本地；纯静态部署（无 `/api`）→ 教练只用本地检索、拍照只用手动选择、每日榜「本期榜单仅本机」；服务端不保存问题、回答、图片，失败只打一行不含正文的原因。
- **隐私边界**：不配 AI 时教练与拍照的全部内容留在浏览器内存，不上传；配了 AI 后，只有你主动输入的问题和主动点击「用视觉模型识别」的那张图片会经服务端转发给你配置的第三方 OpenAI 兼容服务商，服务端不落盘、不写日志、不写 localStorage；不发送昵称、班级、榜单成绩、设备信息；不解析/不剥离 EXIF，也不做图片压缩（4 MB 上限直接拒绝）；第三方服务商可能按其条款保留请求，学校/机构场景需选用合规服务并告知使用者；不把图片或问答用于训练（仓库代码没有训练用途）。
