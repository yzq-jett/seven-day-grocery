# 服务端部署说明（v4.3）

> 目标：一个 Node 20 进程、一个端口，同时托管 `dist/` 静态文件与 `/api`。
> 不部署服务端也能玩：`dist/` 直接放静态托管即可，只是没有云端每日榜与课堂统计。

## 1. 最短路径

```bash
npm ci
npm run build
npm start            # 默认 http://127.0.0.1:8080
```

`npm start` 等价于 `node server/index.js`。启动日志会打印实际目录、存储类型以及是否为持久存储。

## 2. 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `8080` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `QCR_DIST` | `./dist` | 静态文件目录 |
| `QCR_DATA_DIR` | `./data` | JSON 存档目录，需可写 |
| `QCR_DATA_FILE` | `$QCR_DATA_DIR/store.json` | 直接指定存档文件 |
| `QCR_STORE` | 空 | 设为 `memory` 强制内存存储（重启清空） |
| `QCR_KV_REST_URL` | 空 | Upstash / Vercel KV 等 REST 型 KV 地址 |
| `QCR_KV_REST_TOKEN` | 空 | KV 令牌 |
| `QCR_KV_KEY` | `qcr:v43:data` | KV 中的键名 |
| `QCR_TRUST_PROXY` | 空 | 设为 `1` 时用 `X-Forwarded-For` 首项做限流 |
| `QCR_AI_BASE_URL` | 空 | OpenAI 兼容接口地址（如 `https://api.openai.com/v1`）；与 key 同时存在才启用 |
| `QCR_AI_API_KEY` | 空 | 模型密钥；只在服务端使用，绝不返回前端 |
| `QCR_AI_MODEL` | `gpt-4o-mini` | 教练用的模型名 |
| `QCR_AI_VISION_MODEL` | 同 `QCR_AI_MODEL` | 拍照辅助用的视觉模型名 |
| `QCR_AI_VISION` | 空 | 设为 `0` 可单独关闭视觉识别 |
| `QCR_AI_TIMEOUT_MS` | `20000` | 模型请求超时 |

所有密钥只从环境变量读取；仓库里没有任何令牌，`.env` 也不要提交。平台提供的环境变量面板即可。
本地配置可复制根目录 `.env.example` 为 `.env`（只含变量名与一句说明，无真实值），填好后用 `node --env-file=.env server/index.js` 启动，或直接 `export` 对应变量后 `npm start`。`.env` 已在 `.gitignore` 中忽略。

## 3. 一键部署插件 / FunctionWeb 约束

- 只暴露一个 HTTP 端口，静态与 API 同源，不需要额外网关或第二个服务。
- 运行时依赖为零（Node 内置模块）；构建期依赖只在 `npm ci` 用一次。
- 启动命令：`npm start`；健康检查：`GET /api/health`（返回 200 即就绪）。
- 若平台的函数入口要求导出一个 handler，可直接复用 `server/app.js`：

```js
import http from "node:http";
import { createApp } from "./server/app.js";
import { createStore } from "./server/store.js";

const store = await createStore(process.env);
export default createApp({ distDir: process.env.QCR_DIST || "dist", store });
```

（`createApp` 返回标准 `(req, res)` 处理函数，可直接交给 `http.createServer`。）

## 4. 持久化

### JSON 文件（默认）

- 单进程内读改写串行；写入走「临时文件 → fsync → rename」，读者不会看到半份文件。
- **必须把数据目录挂到持久卷**（如 `/data`），并设 `QCR_DATA_DIR=/data`；否则容器重启即清空，界面会显示「本期榜单仅本机」。
- 备份：直接复制 `store.json`。恢复：停进程 → 覆盖 → 启动。
- 长驻平台建议限制单实例；多实例请改用 KV。

### KV（Upstash / Vercel KV）

```bash
QCR_KV_REST_URL=https://xxx.upstash.io \
QCR_KV_REST_TOKEN=**** \
npm start
```

- 整份数据存在一个键里，靠单进程串行写保证一致性；多实例并发写会互相覆盖，需要换成带事务的 Redis 方案。
- 接口不可达时服务仍能启动，但读写会失败并返回 500；建议给 KV 配监控。

### 内存

`QCR_STORE=memory` 或数据目录不可写时使用；`/api/health` 返回 `persistent:false`，前端明确标注「本期榜单仅本机」，不会假装有云端。

## 5. 反向代理

- Nginx / Caddy 反代到 `127.0.0.1:8080` 即可，静态与 `/api` 走同一条规则。
- HTTPS 由代理终止；`/api` 不要加长缓存，服务端已经返回 `Cache-Control: no-store`。
- 反代后设 `QCR_TRUST_PROXY=1`，限流才能按真实客户端 IP 分桶。
- 静态缓存：`/assets/*` 一年 immutable，`/icons/*` 与 `/art/*` 七天，`index.html` 与 `sw.js` 不缓存（服务端已设置）。

## 6. 不部署 API（纯静态）

```bash
npm run build
# 把 dist/ 上传到任意静态托管（Netlify / Pages / OSS）
```

- 全部玩法、存档、PWA 离线都照旧。
- 每日榜与课堂模式显示「本期榜单仅本机」；不会发起重试风暴（健康检查失败缓存 30 秒）。
- 想后续接上服务端时，把前端 `VITE_API_BASE` 指到服务地址重新构建即可；默认同源 `/api`。

## 7. 运维

- 健康检查：`curl -s https://your-host/api/health`。
- 查看存储类型：响应里的 `storage` 与 `persistent`。
- 重置榜单：停止进程 → 删除 `store.json`（或删除 KV 键）→ 启动。会连同班级一起清空。
- 只结束某个班：教师页「结束班级」；只删一个班：教师页「删除数据」。
- 日志：只打印启动信息与服务端异常堆栈，不记录昵称、成绩或 IP。

## 8. 可选 AI（v4.4 起，v4.6 扩展店长与日终复盘）

不配置时：教练、拍照辅助、AI 店长与日终复盘完全在浏览器本地完成，静态站点照常可玩。

```bash
cp .env.example .env                  # 只含变量名与说明，不含任何真实值
# 编辑 .env：填入 QCR_AI_BASE_URL 与 QCR_AI_API_KEY（或直接 export 下面变量）
export QCR_AI_BASE_URL="https://api.openai.com/v1"
export QCR_AI_API_KEY="****"          # 只放服务端环境变量，不要提交到仓库
export QCR_AI_MODEL="gpt-4o-mini"
export QCR_AI_VISION_MODEL="gpt-4o-mini"
npm run build
npm start                             # 或 node --env-file=.env server/index.js
```

- 校验：`curl -s https://your-host/api/ai/status`，应返回 `chat:true`、`manager:true`、`review:true` 与模型名（不含密钥）。
- 教练：先本地检索，再把来源片段交给模型；引用必须能在 S1–S16 原文里找到，否则丢弃；出现「能不能吃」类结论整段回退本地。
- 店长 / 复盘（v4.6）：`POST /api/manager` 与 `POST /api/review` 复用同一 OpenAI 兼容接口；单次 `max_tokens` 400，服务端超时默认 20 秒，前端 30 秒。输入只接收页面可见信息（天数、货品可见描述、三条情报状态、已做处置与流水、余额），服务端按白名单裁剪，不发送隐藏真实状态、结局表与成就条件。输出命中处置建议、能不能吃结论、隐藏状态泄露或编造引用时回退本地，违规文本不显示。
- 视觉：只返回候选货品，前端要求用户确认后才生成风险点；图片在请求内存中转发，不落盘、不写日志。
- 限流：教练 20 次/分/IP，店长 20 次/分/IP（另每局最多 20 次、每游戏日最多 5 次），复盘 5 次/分/IP（前端每天 1 次并按局面缓存），视觉 8 次/分/IP；问题 ≤200 字，图片 ≤4 MB。
- 费用与合规：模型调用由部署方承担；请使用合规地区的模型服务，并按机构要求告知学生「图片与页面可见局面会发给模型服务商」。
- 关闭某一项：删掉 `QCR_AI_API_KEY` 即全部回退本地（界面与 v4.5.2 一致）；只关视觉可设 `QCR_AI_VISION=0`。

## 9. 隐私边界（部署方需知）

- 服务端只存：昵称、成绩、错判统计、班级码、教师密钥哈希。
- 不存：真实姓名、手机号、学校、设备标识、IP（限流计数只在内存）。
- 昵称由学生自填，请在课堂上提醒不要填真实姓名。
- 班级删除会一并删除该班的成员与成绩；学期结束后建议主动删除。
