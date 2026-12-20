# 七日菜店 v4.6.0 · 一键部署包（Node）

单进程、单端口：同一个 Node 进程既托管前端 `dist/`，也提供 `/api/*`（每日榜、课堂模式、诊断教练、拍照辅助、AI 店长、日终复盘）。
零第三方依赖，只用 Node 内置模块，**Node 20 及以上**可直接运行。

## 目录

```
deploy-node/
├─ package.json        精简清单：只有 start，engines >= 20，无 devDependencies
├─ dist/               前端构建产物（index.html / assets / icons / art / manifest.webmanifest / sw.js）
├─ server/             服务端源码（入口 server/index.js）
├─ src/                服务端运行时引用到的前端数据与本地规则模块（见下「为什么有 src/」）
└─ .env.example        环境变量示例（只含变量名与说明，无真实值）
```

**为什么有 `src/`**：`server/ai-prompts.js` 为了复用同一份货品数据、来源、本地检索与店长本地先拒答，直接 / 间接 import 了
`src/data/items.js|items.json|sources.js|endings.js|copy.js` 与 `src/game/knowledge.js|coach.js|rules.js|manager.js|photo.js`。
这些文件是服务端运行时所必需，必须和 `server/` 一起部署；其余 `src/`（界面、样式、构建配置）不需要。

## 启动

```bash
cd deploy-node
npm install --omit=dev        # 没有第三方依赖，只是生成/校验锁文件，可离线跳过
PORT=8080 npm start           # 等价于 node server/index.js
```

- 入口文件：`server/index.js`
- 默认端口：`8080`；默认监听：`0.0.0.0`
- 启动日志示例：`[qcr] 0.0.0.0:8080 · dist=.../dist · store=file`

### 验证

```bash
curl -i http://127.0.0.1:8080/                     # 200 text/html
curl -i http://127.0.0.1:8080/manifest.webmanifest # 200 application/manifest+json
curl -i http://127.0.0.1:8080/sw.js                # 200 text/javascript
curl -s  http://127.0.0.1:8080/api/health          # {"ok":true,"version":"v4.6.0","storage":"file","persistent":true,...}
```

`/api/health` 返回当前存储形态：`storage` 为 `file` / `kv` / `memory`，`persistent` 为 `true` / `false`，
另带 `version`（读取本目录 `package.json` 的版本号，4.6.0 → `v4.6.0`）、`dateKey`、`seed`（与前端每日一局复算一致）。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `8080` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `QCR_DIST` | `./dist` | 静态文件目录（相对启动时的当前目录） |
| `QCR_DATA_DIR` | `./data` | JSON 存档目录；容器部署时把它挂到持久盘 |
| `QCR_DATA_FILE` | `$QCR_DATA_DIR/store.json` | 直接指定存档文件（优先于目录） |
| `QCR_STORE` | 空 | 设为 `memory` 强制内存存储（重启即清空，界面会提示「本期榜单仅本机」） |
| `QCR_KV_REST_URL` / `QCR_KV_URL` | 空 | Upstash / Vercel KV 等 REST 型 KV 地址；配了就改用 KV，不落本地文件 |
| `QCR_KV_REST_TOKEN` / `QCR_KV_TOKEN` | 空 | KV 令牌 |
| `QCR_KV_KEY` | `qcr:v43:data` | KV 里的键名 |
| `QCR_TRUST_PROXY` | 空 | 设为 `1` 时用 `X-Forwarded-For` 做限流 |
| `QCR_AI_BASE_URL` | 空 | 可选：OpenAI 兼容接口地址（如 `https://api.openai.com/v1`） |
| `QCR_AI_API_KEY` | 空 | 可选：模型密钥，只在服务端使用，不返回前端 |
| `QCR_AI_MODEL` | `gpt-4o-mini` | 可选：教练 / 店长 / 复盘模型名 |
| `QCR_AI_VISION_MODEL` | 同 `QCR_AI_MODEL` | 可选：视觉模型名 |
| `QCR_AI_VISION` | 空 | 设为 `0` 单独关闭视觉识别 |
| `QCR_AI_TIMEOUT_MS` | `20000` | 模型请求超时 |

**不配置任何 `QCR_AI_*` 也能上线**：诊断教练走本地检索，拍照辅助走手动选择，AI 店长与日终复盘保持本地规则，界面会写明「接口已接好，当前未配置模型」；
`/api/ai/status` 返回 `chat:false`、`vision:false`、`manager:false`、`review:false`。

配置 Key：复制 `.env.example` 为 `.env` 并填入 `QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY`，然后 `node --env-file=.env server/index.js`（或直接 `export` 后 `npm start`）。`.env` 不要提交或打进发布包。

## 数据与持久化

- 默认用 JSON 文件存榜单与课堂数据：`./data/store.json`（可被 `QCR_DATA_DIR` / `QCR_DATA_FILE` 改位置），
  临时文件 + fsync + rename 原子写；目录不可写时自动退回内存存储并在启动日志说明。
- **容器 / 云平台必须把 `data/` 挂到持久卷**（例如挂载到 `/app/data` 并设 `QCR_DATA_DIR=/app/data`）；
  否则每次重新部署会丢榜单和班级。多实例部署请改用 KV（`QCR_KV_*`），单实例直接用文件存储即可。
- 存档只含昵称、成绩与班级码，不含 IP、真实姓名与联系方式。`data/` 已在主仓库 `.gitignore` 里，不要提交。

## 纯静态部署会退化什么

只托管 `dist/`（Netlify / Pages / 对象存储）时游戏仍可完整游玩：每日一局按日期种子本地生成，存档在 `localStorage`。
退化项：每日榜显示「未连接服务端 · 本期榜单仅本机」且不出现提交按钮；课堂模式不可用；诊断教练只用本地检索；
拍照辅助只用手动选择。

## 与主仓库同步

本目录是主仓库的发布副本，由脚本生成，不要手改生成物：

```bash
# 在主仓库根目录执行
npm run build            # 先产出 dist/
npm run build:deploy     # 生成 deploy-node/：dist、server、src 运行时 6 模块、精简 package.json
npm run check:deploy     # 只校验不改文件；与主仓库不一致时退出码 1
```

- 生成内容：`dist/` ← 根目录 `dist/`，`server/` ← 根目录 `server/`，`src/` 只带服务端 import 的运行时模块（数据 + 本地规则 + 检索），
  `package.json` 为部署包专用精简清单（只有 `start`、`engines.node >=20`、无 devDependencies，版本跟随根目录）。
- 脚本不会覆盖 `README.md`（人工维护），也不会动运行时产生的 `data/` 与 `node_modules/`。
- 发布时直接打 `deploy-node/` 的 zip（解压即部署）；主仓库根目录 `npm run check:deploy` 可确认没有手工漂移。
