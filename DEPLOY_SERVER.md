# 服务端部署说明（v4.31.2 · FunctionWeb 单进程单端口）

> 目标：按平台 **FunctionWeb** 规范部署——**1 个 Node.js 20 进程、1 个端口**，同一个进程同时托管 `dist/` 静态页与 `/api/*`（每日榜 / 每日挑战榜 / 班级异步榜 / 课堂 / 教练 / 拍照辅助 / AI 店长 / 日终复盘）。
> 不部署服务端也能玩：`dist/` 直接放静态托管即可，只是没有云端每日榜、课堂统计与模型能力。

## 1. 平台约束与形态

- **单进程单端口**：静态页与 `/api` 同源，前端只请求相对路径 `/api`；不拆网关/鉴权/业务多服务，不假设 80/443，也不监听第二个端口。
- **监听地址**：`run.sh` 显式 `HOST=0.0.0.0`；端口取平台注入的 `PORT`（未注入时默认 `8080`）。
- **无常驻任务**：没有 cron、`setInterval` 业务批处理、常驻 worker 或子进程；所有逻辑由 HTTP 请求触发；不使用 WebSocket 承载不可丢消息。
- **无持久磁盘**：本地 JSON 存储仅当前实例有效，**重新部署即清空**；需要持久化时只走外部 REST KV（见 §5）。
- **无本地模型**：环境没有 Python / GPU；AI 能力只调用外部 HTTPS OpenAI 兼容接口，密钥只在服务端，绝不下发前端或写入构建产物。
- 平台已提供容器运行环境与 HTTPS 入口，无需额外配置进程守护或反向代理。

## 2. 构建与启动（平台步骤）

在源码包根目录执行：

```bash
sh build.sh        # 或 ./build.sh：安装依赖 → 构建前端 → 生成部署包
sh run.sh          # 或 ./run.sh：启动单进程服务
```

- **固定输出目录**：`deploy-node/`（`build.sh` 每次清空重建）。目录内包含：
  - `dist/`：前端静态产物（`index.html`、`assets/`、`icons/`、`art/`、`manifest.webmanifest`、`sw.js`）
  - `server/`：服务端源码（入口 `server/index.js`）
  - `src/`：服务端运行时引用的 13 个前端数据 / 本地规则模块（由 `build-deploy-node.js` 从 `server/` 相对 import 递归收集，并做依赖闭包守卫）
  - `package.json`：精简清单（只有 `start`、`engines.node >= 20`、无 devDependencies，版本跟随根目录）
  - `README.md`、`.env.example`（仅变量名与说明，无真实值）
- **`build.sh` 行为**：不依赖本地 `node_modules`，自行执行 `npm ci --registry=https://registry.npmmirror.com`；只构建到固定输出目录 `deploy-node/`；结尾断言三件产物，缺任一即非零退出：
  1. 入口：`deploy-node/package.json`
  2. 静态 index：`deploy-node/dist/index.html`
  3. 服务端入口：`deploy-node/server/index.js`
- **`run.sh` 行为**：首行 `#!/bin/sh`、UTF-8 无 BOM、LF 换行、可执行；启动前 `mkdir -p` 创建可写数据目录；显式 `HOST=0.0.0.0`；`PORT` 使用平台注入值（默认 `8080`）；最后 `exec node server/index.js`（保证信号传递）。运行时零第三方依赖，不依赖 `node_modules`。
- 本地临时验证也可以直接：

```bash
npm ci && npm run build && npm run build:deploy
sh run.sh
# 或 cd deploy-node && PORT=8080 node server/index.js
```

> **本地预览说明**：`npm run preview` 启动的是 Vite 纯静态预览（默认 `http://127.0.0.1:4173`），只托管 `dist/`、**没有 `/api`**；`/api/health`、`/api/ai/status` 等都会 404，**不能用于 AI 验收**。AI 验收请用 `sh run.sh` / `npm start`（默认 8080）或部署包。

## 3. 环境变量

> 平台**没有站点级持久环境变量**：每次重新部署都必须在运行配置里重新注入全部所需变量，否则会静默退化成「未配置」。
> 密钥只允许出现在部署配置里：不得写入源码、不得写入源码 ZIP、不得写入 README/日志；部署完成后立即删除本地含密钥的临时文件。

### 3.1 端口、Host 与存储（变量名以 `server/index.js` / `server/store.js` 实际读取为准）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `8080` | 监听端口；平台注入时以平台为准（`run.sh` 读取 `PORT`） |
| `HOST` | `0.0.0.0` | 监听地址；`run.sh` 显式设为 `0.0.0.0` |
| `QCR_DIST` | `./dist` | 静态文件目录（相对启动时 cwd） |
| `QCR_DATA_DIR` | `./data` | 本地 JSON 存档目录；**无持久磁盘，重新部署即清空** |
| `QCR_DATA_FILE` | `$QCR_DATA_DIR/store.json` | 直接指定存档文件（优先于目录） |
| `QCR_STORE` | 空 | 设为 `memory` 强制内存存储（重启即清空） |
| `QCR_KV_REST_URL` | 空 | 外部 REST KV 地址（Upstash / Vercel KV 兼容协议）；配置后改用外部 KV |
| `QCR_KV_REST_TOKEN` | 空 | 外部 REST KV 令牌 |
| `QCR_KV_KEY` | `qcr:v43:data` | 外部 KV 中的键名 |
| `QCR_TRUST_PROXY` | 空 | 设为 `1` 时用 `X-Forwarded-For` 首项做限流 IP；平台入口后建议开启 |

补充：`server/store.js` 还接受 `QCR_KV_URL`（`QCR_KV_REST_URL` 为空时）与 `QCR_KV_TOKEN`（`QCR_KV_REST_TOKEN` 为空时）作为别名；建议统一只用 `QCR_KV_REST_URL` / `QCR_KV_REST_TOKEN`。

### 3.2 AI 可选（`server/ai.js` 实际读取）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `QCR_AI_BASE_URL` | 空 | OpenAI 兼容接口根地址，如 `https://api.openai.com/v1` |
| `QCR_AI_API_KEY` | 空 | 模型密钥；只在服务端使用，绝不返回前端或写入日志 |
| `QCR_AI_MODEL` | `gpt-4o-mini` | 教练 / 店长 / 复盘使用的对话模型名 |
| `QCR_AI_VISION_MODEL` | 同 `QCR_AI_MODEL` | 拍照辅助使用的视觉模型名 |
| `QCR_AI_VISION` | 空（开启） | 设为精确的 `0` 可单独关闭视觉识别 |
| `QCR_AI_TIMEOUT_MS` | `20000` | 单次模型请求超时（毫秒，代码取 `max(3000, 值)`） |
| `QCR_AI_SESSION_LIMIT` | `40` | v4.9 本次会话实际发起模型请求的次数上限（失败请求也计入，缓存命中不计入）；超过返回 `429 session_limit` 并回退本地 |

- **启用条件**：`QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY` **同时存在**才启用 AI；只配一个或都不配时自动进入**本地模式**（`/api/ai/status` 返回 `mode:"local"`，`chat/vision/manager/review` 均为 `false`），界面明确显示「接口已接好，当前未配置模型」，不会假装调用模型。
- 代码里另有 `OPENAI_BASE_URL` / `OPENAI_API_KEY` 兼容别名（`QCR_AI_*` 为空时读取）；建议只用 `QCR_AI_*`。
- 前端只通过 `/api/ai/status` 感知布尔值与模型名，响应中永远不包含密钥、token 或 secret 字段。
- 本地调试可复制 `.env.example` 为 `.env` 填写；**不要提交 `.env`，部署完成后删除本地含密钥文件**；平台部署时改为在部署运行配置中注入。

## 4. 健康检查与接口

```bash
# 本机 / 容器内
curl -sS "http://127.0.0.1:${PORT:-8080}/api/health"
curl -sS "http://127.0.0.1:${PORT:-8080}/api/ai/status"

# 平台分配域名（HTTPS 由平台提供）
curl -sS "https://<your-domain>/api/health"
```

- `GET /api/health` 返回 `{ ok, version, storage, persistent, aiCache, aiCachePersistent, dateKey, seed, time }`：
  - `version` **只从 `package.json` 读取**（单一来源，当前为 `v4.31.2`），代码里不再写第二份版本号。
  - `storage` 为 `file` / `kv` / `memory`；`persistent` 仅外部 REST KV 为 `true`；本地 JSON 与内存均为 `false`。`aiCache` 为 `kv` / `memory`，`aiCachePersistent` 表示 AI 缓存是否写入外部 KV（v4.8）。
- `GET /api/ai/status` 返回 `{ ok, mode, configured, chat, vision, manager, review, model, visionModel, provider, cacheMode, cachePersistent, cacheTtlSeconds, cacheNote, usage, sessionLimit }`；无 Key 时 `mode:"local"` 且四项能力均为 `false`。
- 非 `/api` 路径（前端路由）回落到 `dist/index.html`；未知 `/api` 路径返回 JSON 404 `{ ok:false, error:"not_found", message:"没有这个接口" }`，不会返回 HTML。
- 错误响应统一为 `{ ok:false, error:"<code>", message:"<人话>" }`。

## 5. 存储与持久化

### 本地 JSON（默认，**重新部署即清空**）

- 默认写入 `./data/store.json`（可用 `QCR_DATA_DIR` / `QCR_DATA_FILE` 改位置）；写入走「临时文件 → fsync → rename」。
- FunctionWeb 没有持久磁盘：**重新部署 / 容器重建后本地文件全部丢失**，`/api/health` 返回 `storage:"file", persistent:false`，前端明确显示「本期榜单仅本机」，不声称已持久化。
- 本地 JSON 只适合临时演示或单次实例内使用；不要把榜单、成绩、班级数据只放本地文件当作持久方案。

### 外部 REST KV（唯一持久方案）

```bash
QCR_KV_REST_URL=https://<your-kv-host> \
QCR_KV_REST_TOKEN=<your-kv-token> \
QCR_KV_KEY=qcr:v43:data \
sh run.sh
```

- 当前实现兼容 **Upstash Redis REST / Vercel KV** 的命令式 REST 协议（`GET {url}/get/{key}` 与 `POST {url}` `["SET", key, value]`）；Supabase / Neon 需要提供兼容的 REST 端点或另行适配其专有协议（代码未内置专有 SDK）。
- 配置后 `/api/health` 返回 `storage:"kv", persistent:true`。每日榜与课堂模式的整份数据存在 `QCR_KV_KEY`（默认 `qcr:v43:data`）一个键里；v4.8 的每日挑战榜、班级榜与 AI 缓存使用独立多键（`qcr:v48:challenge:{日期}`、`qcr:v48:class:{班级码}`、`qcr:v48:class:{班级码}:score:{日期}`、`qcr:v48:aicache:*`），其中榜单 / 班级键带 14 天 TTL，AI 缓存键带 24 小时 TTL。未配置外部 REST KV 时，挑战榜 / 班级榜接口返回 `503 storage_unavailable`，AI 缓存退回进程内存。
- 接口不可达时服务仍能启动，但读写会失败并返回 500；建议给 KV 配监控。多实例并发写会互相覆盖，FunctionWeb 保持单实例即可。

### 内存

`QCR_STORE=memory` 或数据目录不可写时使用；`/api/health` 返回 `storage:"memory", persistent:false`，界面同样标注「本期榜单仅本机」。

### 备份与回滚到上一版包

- **备份（仅外部 KV）**：在 KV 控制台导出键 `QCR_KV_KEY`（默认 `qcr:v43:data`）以及 `qcr:v48:*` 前缀的榜单 / 班级 / AI 缓存键，或用兼容 REST 的 `GET {url}/get/{key}` 保存返回的 JSON 字符串；本地 JSON 数据不保证跨部署保留，不作为备份对象。
- **回滚到上一版包**：保留上一版源码包 / 部署包（如 v4.11.0 的 `deploy-node/` 或源码 ZIP）→ 用上一版内容替换当前部署包 → **重新注入全部环境变量**（平台不会记住上次的变量）→ 重新构建/启动 → 验证 `/api/health` 的 `version` 回到上一版且 `persistent` 与存储配置一致。
- v4.7–v4.12 未改动正式存档键 `qcr_save_v3` 与服务端 `data/store.json` 基本结构，只新增向后兼容字段与本地键（如 `qcr_challenge_v48`、`qcr_ai_intel_on`）；回滚不会引入数据迁移，v4.8 挑战榜 / 班级榜数据在回滚到 v4.7 及更早版本时不会被读取。若使用外部 KV，回滚前后共用同一个键即可继续读取既有每日榜 / 课堂数据。

## 6. 日志位置

- 服务端只向 **stdout / stderr** 打印启动信息与一行错误原因（不打印请求体、问题正文、图片、Authorization 或 Key）；日志由平台日志面板收集，本地运行时直接输出在当前终端。
- 启动日志示例：`[qcr] 0.0.0.0:8080 · dist=/app/deploy-node/dist · store=file（非持久，重新部署即清空）`
- 常见日志行：`[qcr] AI 诊断失败，回退本地： AI 接口返回 401`、`[qcr] 数据目录不可写，退回内存存储（重启即清空）`。

## 7. 不部署 API（纯静态）

```bash
npm ci && npm run build
# 把 dist/ 上传到任意静态托管（Netlify / Vercel / 对象存储 + CDN）
```

- 全部玩法、存档、PWA 离线都照旧。
- 每日榜与课堂模式显示「本期榜单仅本机」；不会发起重试风暴（健康检查失败缓存 30 秒）。
- 想后续接上服务端时，把前端 `VITE_API_BASE` 指到服务地址重新构建即可；默认同源 `/api`。
- 注意：纯静态部署没有 `/api`，不能用于 AI 验收；`npm run preview`（4173）同样只是静态预览，没有 `/api`。

## 8. 可选 AI（v4.4 起，v4.6 扩展店长与日终复盘）

不配置时：教练、拍照辅助、AI 店长与日终复盘完全在浏览器本地完成，静态站点照常可玩。

```bash
# 平台部署：在部署运行配置里注入（每次重新部署都要重新填写）
QCR_AI_BASE_URL=https://api.openai.com/v1
QCR_AI_API_KEY=<在部署配置中填写，不要写入仓库>
QCR_AI_MODEL=gpt-4o-mini
# 可选：QCR_AI_VISION_MODEL=gpt-4o-mini  QCR_AI_VISION=0  QCR_AI_TIMEOUT_MS=20000
sh run.sh
```

- 校验：`curl -sS https://<your-domain>/api/ai/status`，应返回 `chat:true`、`manager:true`、`review:true` 与模型名（不含密钥）；未配置时返回 `mode:"local"` 且全部为 `false`。
- 教练：先本地检索，再把来源片段交给模型；引用必须能在 S1–S16 原文里找到，否则丢弃；出现「能不能吃」类结论整段回退本地。
- 店长 / 复盘（v4.6）：`POST /api/manager` 与 `POST /api/review` 复用同一 OpenAI 兼容接口；单次 `max_tokens` 400，服务端超时默认 20 秒，前端 30 秒。输入只接收页面可见信息（天数、货品可见描述、情报状态（含最多四条，AI 情报仅在已开启并购买后出现）、已做处置与流水、余额），服务端按白名单裁剪，不发送隐藏真实状态、结局表与成就条件。输出命中处置建议、能不能吃结论、隐藏状态泄露或编造引用时回退本地，违规文本不显示。v4.8 起店长 / 复盘按「当天 + 局面 + 归一化问题」缓存（配置 KV 时 TTL 24 小时，否则进程内存）；v4.9 起会话上限默认 40 次真实模型请求（`QCR_AI_SESSION_LIMIT` 可调），失败请求计入、缓存命中不计入。
- 视觉：只返回候选货品，前端要求用户确认后才生成风险点；图片在请求内存中转发，不落盘、不写日志。
- 限流：教练 20 次/分/IP，店长 20 次/分/IP（另每局最多 20 次、每游戏日最多 5 次），复盘 5 次/分/IP（前端每天 1 次并按局面缓存），视觉 8 次/分/IP；问题 ≤200 字，图片 ≤4 MB。
- 费用与合规：模型调用由部署方承担；请使用合规地区的模型服务，并按机构要求告知学生「图片与页面可见局面会发给模型服务商」。
- 关闭某一项：删掉 `QCR_AI_API_KEY` 即全部回退本地（界面与 v4.5.2 一致）；只关视觉可设 `QCR_AI_VISION=0`。

## 9. 隐私边界（部署方需知）

- 服务端只存：昵称、每日榜 / 挑战榜成绩、错判统计、班级码、教师密钥哈希；v4.8 挑战榜与班级榜只存昵称、分数与提交时间，按日期 / 班级分键保留 14 天；AI 缓存键只含规范化问题与上下文摘要，不保存原文日志或密钥（TTL 24 小时）。AI 会话计数只在服务进程内存，不落盘。
- 不存：真实姓名、手机号、学校、设备标识、IP（限流计数只在内存）、图片、问题与回答原文。
- 昵称由学生自填，请在课堂上提醒不要填真实姓名。
- 班级删除会一并删除该班的成员与成绩；学期结束后建议主动删除。
- 本地 JSON 会随重新部署清空；使用外部 KV 时请按机构要求设置数据保留与删除策略。
