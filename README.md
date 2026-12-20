# 看着坏了，其实能吃 · 七日菜店

把植物病理与食品安全知识做成 7 天经营决策的浏览器科普小游戏：你是小区净菜店店主，每天面对到货的生鲜，在利润、健康和街坊信任之间做判断——卖错货的后果会延迟 1–3 天出现。

**当前版本：`v4.6.1`**（2026-12-20，见 [`src/data/changelog.js`](src/data/changelog.js) 与应用内「更新日志」）

- 玩法：59 份货品、5 档隐藏真实状态、3 种情报、5 种处置、季节与事件、13 个结局、13 条成就与 57 种病害档案。
- 形态：原生 HTML/CSS/JS + Vite 构建，纯静态可部署；可选 Node 单进程服务端（每日榜 / 课堂模式 / 诊断教练 / 拍照辅助 / AI 店长 / 日终复盘）。
- 质量：数据校验、平衡模拟、API / 降级 / 冒烟测试、本地教练评测与 GitHub Actions 质量门禁。
- 在线体验 / 离线：PWA 离线可开；`build:single` 可产出双击即玩的单文件版。

> 本作品为科普演示，不构成食品安全、医疗或经营建议；游戏内结论均附可核查来源与证据等级。

## 截图

| 桌面首页 1536×864 | 桌面对局 1536×864 | 桌面结局 1536×864 |
|---|---|---|
| ![首页](docs/screenshots/desktop-home-1536x864.png) | ![对局](docs/screenshots/desktop-game-1536x864.png) | ![结局](docs/screenshots/desktop-ending-1536x864.png) |

| 对局 1366×768 | 结局 1366×768 | 手机首页 390×844 |
|---|---|---|
| ![对局 1366](docs/screenshots/desktop-game-1366x768.png) | ![结局 1366](docs/screenshots/desktop-ending-1366x768.png) | ![手机首页](docs/screenshots/mobile-home-390x844.png) |

| 手机对局 390×844 | 生成图：分享图展开 | 生成图：切到复盘图 | 生成图：全部收起 |
|---|---|---|---|
| ![手机对局](docs/screenshots/mobile-game-390x844.png) | ![分享图展开](docs/screenshots/poster-share-open.png) | ![切到复盘图](docs/screenshots/poster-switch-review.png) | ![全部收起](docs/screenshots/poster-all-closed.png) |

## 快速开始

环境：Node.js **20+**（推荐 22，CI 使用 22）。

```bash
npm ci                # 安装依赖
npm run dev           # Vite 开发服务
npm run build         # 多文件构建 → dist/（PWA，含 manifest / sw.js）
npm run build:single  # 单文件构建 → dist-single/index.html（双击即玩）
npm run validate      # 数据一致性与体积校验
```

测试与质量门禁（无聚合 `npm test`，按需执行）：

```bash
npm run validate      # 数据 / 架构 / 体积检查
npm run simulate      # 6 策略 × 10 局平衡模拟
npm run test:api      # 服务端 API（99 项，含本地 mock OpenAI 兼容服务）
npm run test:degrade  # 断 API / 无模型降级（25 项）
npm run test:smoke    # 无头 Chrome 冒烟（102 项，需本机安装 Chrome/Chromium）
npm run test:mock     # 本地 mock OpenAI 兼容服务 + 浏览器 AI 四路径（10 项）
npm run eval:coach    # 本地教练检索评测（31 题）
npm run check:content # 科普内容 / 来源检查
```

CI（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在 push / PR 时自动执行语法检查、`validate`、`simulate`、`build`、`build:single` 与部署体积约束（`dist/` ≤99 文件 / ≤50 MiB）。

## 目录结构

```text
.
├── index.html                 Vite 入口
├── src/
│   ├── main.js                启动与路由
│   ├── config.js              版本号（读 package.json）等常量
│   ├── game/                  纯逻辑：session / rules / market / seed / share / ending / knowledge / photo …
│   ├── ui/                    视图：home / hero / game / ending / posters / coach / drawers / scenes …
│   ├── data/                  静态数据：items、sources、endings、notes、achievements、changelog …
│   ├── services/              storage（存档）/ api（服务端调用）/ pwa / sound
│   └── styles/                CSS tokens 与各版本样式（index.css 汇总）
├── server/                    Node 服务端（零第三方依赖）：app / index / store / ai / ai-prompts / validate
├── public/                    manifest.webmanifest、sw.js、icons/、art/scenes/（10 张增强场景 SVG）
├── tools/                     质量与构建工具：validate / simulate / smoke / test-api / test-degrade /
│                              test-mock-ai / eval-coach / check-content / build-deploy-node /
│                              gen_scenes / render_assets / editor.html / deploy-node-README.md
├── art/                       素材源文件：icon.html / poster.html / pwa-icon.html、architecture.mmd/.svg
├── build.sh / run.sh          FunctionWeb 构建与启动脚本（固定输出 deploy-node/，单进程单端口）
├── docs/screenshots/          界面截图（10 张；源码 ZIP 不打包）
├── .github/workflows/ci.yml   质量门禁
├── netlify.toml               Netlify 静态部署配置
├── vite.config.js / vite.config.single.js
├── package.json / package-lock.json
└── 文档：ARCHITECTURE.md · API.md · DEPLOY_SERVER.md · DEV_GUIDE.md · AI_RUNBOOK.md ·
         AI_TEST_RESULT.md · EVAL_v4.4.md · PRIVACY_v4.4.md · SUBMISSION_KIT.md ·
         UPDATE_v4.5.md · ACCEPTANCE_v4.5.md
```

文档入口：

- [`ARCHITECTURE.md`](ARCHITECTURE.md)：分层、模块、数据流与存储结构
- [`API.md`](API.md) / [`DEPLOY_SERVER.md`](DEPLOY_SERVER.md)：服务端接口、部署、存储与环境变量
- [`DEV_GUIDE.md`](DEV_GUIDE.md)：开发约定、测试与发布检查
- [`AI_RUNBOOK.md`](AI_RUNBOOK.md) / [`AI_TEST_RESULT.md`](AI_TEST_RESULT.md)：模型调用步骤、拍照辅助现状与实测记录
- [`EVAL_v4.4.md`](EVAL_v4.4.md)：本地教练评测；[`PRIVACY_v4.4.md`](PRIVACY_v4.4.md)：隐私边界
- [`SUBMISSION_KIT.md`](SUBMISSION_KIT.md)：提交素材清单（v2.4 归档素材，按需参考）
- [`UPDATE_v4.5.md`](UPDATE_v4.5.md) / [`ACCEPTANCE_v4.5.md`](ACCEPTANCE_v4.5.md)：本版更新与验收

## 两种部署

### 1）纯静态部署（`dist/`）

```bash
npm ci && npm run build
# 把 dist/ 发布到任意静态托管（Netlify / Vercel / 对象存储 + CDN）
```

- `netlify.toml` 已配置 `npm run validate && npm run build`、缓存头与安全头；`dist/`、`dist-single/` 不进 Git。
- 纯静态下没有 `/api/*`：每日榜与其他玩家数据保持「本机」提示，诊断教练只用本地检索，拍照辅助用手动选择；核心玩法、存档、PWA 离线完全可用。纯静态与 4173 预览都不能用于 AI 验收。

### 2）FunctionWeb 单进程单端口部署（`build.sh` / `run.sh` → `deploy-node/`）

按平台 FunctionWeb 规范：**1 个 Node.js 20 进程、1 个端口**，同一个进程同时托管 `dist/` 与 `/api/*`（每日榜、课堂模式、诊断教练、拍照辅助、AI 店长、日终复盘），静态页与 API 同源，不假设 80/443。

```bash
sh build.sh        # 安装依赖（npmmirror）→ 构建前端 → 生成固定输出目录 deploy-node/，并断言产物存在
sh run.sh          # 单进程启动：mkdir -p 可写目录，HOST=0.0.0.0，PORT 用平台注入值（默认 8080），exec node server/index.js
curl -s http://127.0.0.1:8080/api/health   # {"ok":true,"version":"v4.6.1","storage":"file","persistent":false,...}
curl -s http://127.0.0.1:8080/api/ai/status # 无 Key 时 mode:"local", chat/vision/manager/review 均为 false
```

- `build.sh` 只构建到固定目录 `deploy-node/`（`dist` + `server` + 11 个运行时 `src` 模块 + 精简 `package.json` + `README` + `.env.example`），结尾断言入口、静态 index、服务端入口；不依赖本地 `node_modules`。
- `run.sh` 首行 `#!/bin/sh`、LF、可执行、启动前 `mkdir -p`、显式 `HOST=0.0.0.0`、`exec node server/index.js`；运行时零第三方依赖。
- 服务端环境变量（均可选）：`PORT`、`HOST`、`QCR_DIST`、`QCR_DATA_DIR`、`QCR_DATA_FILE`、`QCR_STORE`、`QCR_KV_REST_URL`、`QCR_KV_REST_TOKEN`、`QCR_KV_KEY`、`QCR_TRUST_PROXY`；AI 增强：`QCR_AI_BASE_URL`、`QCR_AI_API_KEY`、`QCR_AI_MODEL`、`QCR_AI_VISION_MODEL`、`QCR_AI_VISION`、`QCR_AI_TIMEOUT_MS`。**`QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY` 同时存在才启用 AI**，否则本地模式；未配置 Key 时界面明确显示「接口已接好，当前未配置模型」，不会假装调用模型。
- **无持久磁盘**：本地 JSON 默认写 `./data/store.json`，**重新部署即清空**，`/api/health` 返回 `persistent:false`；持久化只走外部 REST KV（配置 `QCR_KV_REST_URL` + `QCR_KV_REST_TOKEN` 后 `storage:"kv", persistent:true`，兼容 Upstash / Vercel KV 协议）。`deploy-node/` 是生成物，已在 `.gitignore` 中忽略。
- **平台环境变量每次部署都要重新注入**；密钥只放部署配置，不写入源码、源码 ZIP、README 或日志；部署完成后删除本地含密钥文件。源码 ZIP 排除 `node_modules/`、`.env*`、密钥、截图与历史压缩包，FunctionWeb 源码 ZIP ≤250 MB。详见 `deploy-node/README.md` 与 [`DEPLOY_SERVER.md`](DEPLOY_SERVER.md)、[`AI_RUNBOOK.md`](AI_RUNBOOK.md)。

## 分支、Tag 与发布规则

- **`main`**：长期分支，保持随时可构建、可运行、测试通过；不在 `main` 上堆积未完成的实验代码。
- **功能分支短命**：从 `main` 切出 `feat/...`、`fix/...`，完成后合并回 `main` 并及时删除。
- **版本打 annotated tag**：发布时在 `main` 上打 `vX.Y.Z`（如 `v4.5.1`）；已发布的 tag 与历史不重写、不 force push。
- **发布包放 Releases**：源码压缩包、部署包、离线 bundle、补丁等一律上传到 GitHub Releases，**不进 Git 仓库**。
- **构建产物不进 Git**：`dist/`、`dist-single/`、`deploy-node/`、`netlify-site/`、`*.zip`、`*.bundle`、`*.patch`、`node_modules/`、`data/`、`.env*` 均由 `.gitignore` 忽略（见 [`.gitignore`](.gitignore)）。
- **提交信息**：`feat(...)` / `fix(...)` / `docs(...)` / `chore(...)` / `build(...)`，一个提交只做一件事。

## 数据、存档与隐私

- 单机进度存 `localStorage`（`qcr_save_v3`、`qcr_daily`、`qcr_ach`、`qcr_class` 等，`STORAGE_VERSION = 4`）；无账号、无登录、无第三方统计脚本。
- 服务端只在启用时保存每日榜昵称/成绩与课堂模式数据（本地 `data/store.json` 仅当前实例有效、重新部署即清空；持久化请配置外部 REST KV），不保存问题正文、回答或图片；AI 请求只在用户主动提问/点击识别/进入日终复盘时转发给所配置的服务商，且店长与复盘只发送页面可见信息（不含隐藏真实状态、结局表与成就条件），详见 [`AI_RUNBOOK.md`](AI_RUNBOOK.md) 与 [`PRIVACY_v4.4.md`](PRIVACY_v4.4.md)。
- 拍照辅助用于外观候选匹配，**不是疾病诊断**；任何情况下都不给出「能不能吃」的绝对结论。
