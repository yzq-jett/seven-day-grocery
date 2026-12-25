# 七日菜店 v4.31.3 · FunctionWeb 部署包（Node）

单进程、单端口：同一个 Node.js 20 进程既托管前端 `dist/`，也提供 `/api/*`（每日榜、每日挑战榜、班级异步榜、课堂模式、诊断教练、拍照辅助、AI 店长、日终复盘）。
零第三方运行时依赖，只用 Node 内置模块，**Node 20 及以上**可直接运行；静态页与 `/api` 同源，不假设 80/443，不拆多服务。

## 目录

```
deploy-node/
├─ package.json        精简清单：只有 start，engines >= 20，无 devDependencies，版本跟随根目录
├─ dist/               前端构建产物（index.html / assets / icons / art / manifest.webmanifest / sw.js）
├─ server/             服务端源码（入口 server/index.js）
├─ src/                服务端运行时引用到的 13 个前端数据与本地规则模块（构建时按依赖递归收集，见下「为什么有 src/」）
├─ README.md           本文件（由主仓库 tools/deploy-node-README.md 同步）
└─ .env.example        环境变量示例（只含变量名与说明，无真实值；源码 ZIP 不包含 .env*）
```

**为什么有 `src/`**：`server/ai-prompts.js` 为了复用同一份货品数据、来源、本地检索与店长本地先拒答，直接 / 间接 import 了
`src/data/items.js|items.json|sources.js|endings.js|copy.js` 与 `src/game/knowledge.js|coach.js|rules.js|state.js|manager.js|photo.js|review.js|v410.js`（共 13 个）。清单由 `tools/build-deploy-node.js` 从 `server/` 的相对 import 递归收集，并校验依赖闭包，不再手写固定列表。
这些文件是服务端运行时所必需，必须和 `server/` 一起部署；其余 `src/`（界面、样式、构建配置）不需要。

## 平台构建与启动

在源码包根目录执行：

```bash
sh build.sh     # 构建到固定输出目录 deploy-node/，结尾断言入口 / 静态 index / 服务端入口
sh run.sh       # 启动单进程单端口服务
```

- `build.sh` 自行执行 `npm ci --registry=https://registry.npmmirror.com`，不依赖本地 `node_modules`；只构建到固定输出目录 `deploy-node/`；产物缺失即非零退出。
- `run.sh` 首行 `#!/bin/sh`、UTF-8 无 BOM、LF、可执行；启动前 `mkdir -p` 创建可写数据目录；显式 `HOST=0.0.0.0`；`PORT` 使用平台注入值（默认 `8080`）；最后 `exec node server/index.js`。
- 也可以直接在本目录启动（运行时零第三方依赖，无需 `npm install`）：

```bash
PORT=8080 node server/index.js
# 或 npm start
```

- 默认端口 `8080`，默认监听 `0.0.0.0`；启动日志示例：`[qcr] 0.0.0.0:8080 · dist=.../deploy-node/dist · store=file（非持久，重新部署即清空）`
- **不要用 4173 预览验收 AI**：`npm run preview` 是 Vite 纯静态预览（默认 4173），只有 `dist/`、没有 `/api`，`/api/health` 与 `/api/ai/status` 都会 404，不能用于 AI 验收。

### 验证

```bash
curl -i http://127.0.0.1:8080/                     # 200 text/html
curl -i http://127.0.0.1:8080/manifest.webmanifest # 200 application/manifest+json
curl -i http://127.0.0.1:8080/sw.js                # 200 text/javascript
curl -s  http://127.0.0.1:8080/api/health          # {"ok":true,"version":"v4.31.3","storage":"file","persistent":false,"aiCache":"memory","aiCachePersistent":false,...}
curl -s  http://127.0.0.1:8080/api/ai/status       # 无 Key 时 mode:"local", chat/vision/manager/review 均为 false
curl -s  http://127.0.0.1:8080/api/nope            # 404 JSON {"ok":false,"error":"not_found",...}
```

`/api/health` 返回当前存储形态：`storage` 为 `file` / `kv` / `memory`；**只有外部 REST KV 配置时 `persistent` 才为 `true`**，本地 JSON 与内存均为 `false`（重新部署即清空）。`aiCache` 为 `kv` / `memory`，`aiCachePersistent` 表示 AI 缓存是否写入外部 KV（v4.8）。
`version` 只从本目录 `package.json` 的版本号读取（单一来源，当前 `v4.31.3`），另带 `dateKey`、`seed`（与前端每日一局复算一致）。
非 `/api` 路径回落到 `dist/index.html`；`/api` 未知路径返回 JSON 404，不会返回 HTML。

## 环境变量

> 平台**没有站点级持久环境变量**：每次重新部署都要在运行配置里重新注入全部所需变量；密钥只放部署配置，不写入源码、ZIP、README 或日志；部署完成后删除本地含密钥的临时文件。

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `8080` | 监听端口（平台注入时以平台为准） |
| `HOST` | `0.0.0.0` | 监听地址（`run.sh` 显式设置 `0.0.0.0`） |
| `QCR_DIST` | `./dist` | 静态文件目录（相对启动时 cwd） |
| `QCR_DATA_DIR` | `./data` | 本地 JSON 存档目录；**无持久磁盘，重新部署即清空** |
| `QCR_DATA_FILE` | `$QCR_DATA_DIR/store.json` | 直接指定存档文件（优先于目录） |
| `QCR_STORE` | 空 | 设为 `memory` 强制内存存储（重启即清空） |
| `QCR_KV_REST_URL` | 空 | 外部 REST KV 地址（Upstash / Vercel KV 兼容协议）；配置后持久化 |
| `QCR_KV_REST_TOKEN` | 空 | 外部 REST KV 令牌 |
| `QCR_KV_KEY` | `qcr:v43:data` | 外部 KV 里的键名 |
| `QCR_TRUST_PROXY` | 空 | 设为 `1` 时用 `X-Forwarded-For` 首项做限流 IP |
| `QCR_AI_BASE_URL` | 空 | 可选：OpenAI 兼容接口地址（如 `https://api.openai.com/v1`） |
| `QCR_AI_API_KEY` | 空 | 可选：模型密钥，只在服务端使用，不返回前端、不写日志 |
| `QCR_AI_MODEL` | `gpt-4o-mini` | 可选：教练 / 店长 / 复盘模型名 |
| `QCR_AI_VISION_MODEL` | 同 `QCR_AI_MODEL` | 可选：视觉模型名 |
| `QCR_AI_VISION` | 空 | 设为 `0` 单独关闭视觉识别 |
| `QCR_AI_TIMEOUT_MS` | `20000` | 模型请求超时（毫秒，代码取 `max(3000, 值)`） |
| `QCR_AI_SESSION_LIMIT` | `40` | v4.9 本次会话实际发起模型请求的次数上限（失败请求也计入，缓存命中不计入）；超过返回 `429 session_limit` 并回退本地 |

补充：`server/store.js` 还接受 `QCR_KV_URL` / `QCR_KV_TOKEN` 作为别名；`server/ai.js` 接受 `OPENAI_BASE_URL` / `OPENAI_API_KEY` 作为别名；建议统一只用 `QCR_*`。

**AI 启用条件**：`QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY` **同时存在**才启用；只配一个或都不配时走本地模式：
教练只用本地检索，拍照辅助手动选择，AI 店长与日终复盘保持本地规则；界面明确显示「接口已接好，当前未配置模型」，不会假装调用模型。
`/api/ai/status` 返回 `mode:"local"` 且 `chat:false`、`vision:false`、`manager:false`、`review:false`，响应中永远不含密钥。

## 数据与持久化

- **本地 JSON 仅当前实例有效，重新部署即清空**：默认 `./data/store.json`（可用 `QCR_DATA_DIR` / `QCR_DATA_FILE` 改位置），写入走临时文件 + fsync + rename；`/api/health` 返回 `persistent:false`，界面显示「本期榜单仅本机」，不声称已持久化。
- **持久化只走外部 REST KV**：配置 `QCR_KV_REST_URL` + `QCR_KV_REST_TOKEN`（兼容 Upstash Redis REST / Vercel KV 协议）后 `storage:"kv", persistent:true`；Supabase / Neon 需提供兼容 REST 端点或另行适配专用协议。每日榜与课堂模式整份数据存在一个键（`QCR_KV_KEY`），单进程串行写；v4.8 的每日挑战榜、班级异步榜与 AI 缓存使用独立多键（`qcr:v48:challenge:{日期}`、`qcr:v48:class:{班级码}`、`qcr:v48:class:{班级码}:score:{日期}`、`qcr:v48:aicache:*`），榜单 / 班级键保留 14 天，缓存键 24 小时；未配置 KV 时挑战榜 / 班级榜返回 `503 storage_unavailable`，AI 缓存退回进程内存。多实例并发写会互相覆盖。
- **备份与回滚**：外部 KV 可在控制台导出键 `QCR_KV_KEY` 与 `qcr:v48:*` 前缀键（或调用兼容 REST 的 `GET {url}/get/{key}`）备份；回滚时换回上一版部署包、重新注入全部环境变量并重启，验证 `/api/health` 的 `version`；本地 JSON 不跨部署保留，不作为备份对象。v4.7–v4.12 未改正式存档键 `qcr_save_v3`，回滚无数据迁移。
- 存档只含昵称、成绩与班级码，不含 IP、真实姓名与联系方式。`data/` 已在主仓库 `.gitignore` 里，不要提交。

## 日志

- 只向 stdout / stderr 打印启动信息与一行错误原因（如 `[qcr] AI 诊断失败，回退本地： AI 接口返回 401`），不记录请求体、问题正文、图片、Authorization 或 Key；平台日志面板直接查看，本地运行时输出在终端。
- 常见提示：`store=file（非持久，重新部署即清空）`、`[qcr] 数据目录不可写，退回内存存储（重启即清空）`。

## 纯静态部署会退化什么

只托管 `dist/`（Netlify / Pages / 对象存储）时游戏仍可完整游玩：每日一局按日期种子本地生成，每日挑战可离线完成 5 题短局（不提交分数），存档在 `localStorage`。
退化项：每日榜显示「未连接服务端 · 本期榜单仅本机」且不出现提交按钮；每日挑战榜与班级异步榜显示「数据不持久 · 榜单不可用」并禁用提交；课堂模式不可用；诊断教练只用本地检索；
拍照辅助只用手动选择；AI 店长与复盘保持本地规则。纯静态与 4173 预览都没有 `/api`，不能用于 AI 验收。

## 与主仓库同步

本目录是主仓库的发布副本（FunctionWeb 固定输出目录），由脚本生成，不要手改生成物：

```bash
# 在主仓库根目录执行（或直接 sh build.sh）
npm run build            # 先产出 dist/
npm run check:deploy-deps # 只校验 server → src 运行时依赖闭包并列出模块
npm run build:deploy     # 生成 deploy-node/：dist、server、src 运行时 13 模块、精简 package.json、README、.env.example
npm run check:deploy     # 只校验不改文件；与主仓库不一致时退出码 1
```

- `README.md` 来自主仓库 `tools/deploy-node-README.md`，由 `build:deploy` 覆盖同步；请改模板，不要直接改 `deploy-node/README.md`。
- 脚本不会动运行时产生的 `data/` 与 `node_modules/`；发布时把 `deploy-node/` 打成 tar.gz/zip 即可（源码 ZIP 不包含 `node_modules/`、`.env*`、密钥、截图与历史压缩包）。
