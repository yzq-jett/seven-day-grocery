# 看着坏了，其实能吃 · 七日菜店

把「看着坏了，其实能吃」的食品安全判断做成七天经营决策游戏：你是小区净菜店店主，每天面对到货的生鲜，在利润、健康和街坊信任之间做判断。它属于社会公益取向的科普作品——让玩家在低成本试错里减少误扔、认识不同变质类型、理解退货与浪费背后的代价，并习惯先看可核查依据再下判断。

**当前版本：`v4.12.0`**（2026-12-21，移动端排版专项 · 设备矩阵与安全区；见 [`src/data/changelog.js`](src/data/changelog.js) 与应用内「更新日志」）

> 本作品为科普演示，不构成食品安全、医疗或经营建议；游戏内结论不替代专业机构、监管标准与检测结果。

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

## 玩法三步

1. **看货**：读题面里的外观与已知信息，按需要购买情报——送检、问供货商、翻手册，共 3 条渠道（第 4 条 AI 情报在设置里手动开启，默认关闭）。
2. **选依据 + 做处置**：先从五个判断依据里选一个（气味 / 外观霉斑 / 触感 / 日期 / 切开看），再在五种处置里选一个（直接卖 / 加工出售 / 扔掉 / 退货 / 先放着）。依据与处置分开记分，处置对但依据错会记为「蒙对」。
3. **过夜与结算**：选「先放着」的货会在次日只显示方向（「比昨天更差」或「和昨天一样」）；七天结束按健康、利润、信任结算，并生成日终复盘、结局复盘与社会影响账单。

### 当前真实规模（取自代码与数据）

| 项目 | 数值 |
|---|---|
| 货品 | 59 份，全部有匹配场景 |
| 隐藏真实状态 | 5 档：安全 13 份 · 临界 8 份 · 变质·微生物型 14 份 · 变质·毒素型 19 份 · 致命·无解药 5 份 |
| 情报渠道 | 4 条：送检 / 问供货商 / 翻手册 + AI 情报（第 4 渠道，默认关闭） |
| 处置方式 | 5 种：直接卖 / 加工出售 / 扔掉 / 退货 / 先放着 |
| 天数与每日件数 | 7 天，每日到货 3/3/3/3/3/5/3，共 23 份；第 6 天只来得及处理 3 份，余下 2 份带入第 7 天 |
| 结局 / 成就 / 病害档案 | 13 个结局 · 13 条成就 · 57 种病害档案 |
| 科普来源 | 16 条出处，全部带证据等级 |
| 场景图 | 10 张外置 SVG（单文件版内联） |

## v4.12 能力清单

| 能力 | 有模型 Key（同时配置 `QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY`） | 无 Key / 未配置模型 |
|---|---|---|
| **判断依据五选一与「蒙对」** | 纯本地逻辑，不因 Key 改变：五个中性依据 chips（气味 / 外观霉斑 / 触感 / 日期 / 切开看），未选依据时处置按钮禁用；依据与处置分开记分，处置对依据错标「蒙对」，只影响复盘准确率与文案，不改变数值、事故率、售价、结局与成就 | 同样可用 |
| **社会影响账单** | 纯本地推导，不读 Key、不依赖 KV：日终与结局显示浪费份数（含误扔好货）、退货份数、事故次数、折合重量与碳排估算，附可复制分享文案，并写明换算假设与来源 | 同样可用 |
| **AI 店长** | 首页与对局货品详情提供「AI 店长 / 问店长」；服务端经 `/api/manager` 调用模型，只发送页面可见信息，按「当天 + 局面摘要 + 归一化问题」缓存（配置外部 REST KV 时写入 KV，TTL 24 小时；否则仅进程内存）；超时、失败、越界或会话上限时回退本地规则并提示 | 本地规则与本地检索完整可用，不发起模型请求；界面如实显示「本地模式」 |
| **日终复盘** | 每晚结算页按当日真实日志与流水生成逐项复盘；模型可用时请求 `/api/review`，按当天 + 局面缓存，每天只请求 1 次，可跳过 | 本地规则复盘同样逐项可核对，可跳过；不发起模型请求 |
| **AI 情报（第 4 渠道）** | 默认关闭，菜单 → 设置开启后对本局立即生效；给出的状态区间、风险提示与可信度（高/中/低）由本地概率模拟生成，误判率常量默认 0.2，不改用外部模型；单次费用 = 当日货品均价 × 1，每局上限 2 次；日终复盘揭示当天买了几次、花费与事后对错 | 与有 Key 行为一致：本地模拟，不扣费、不发起请求；关闭时入口隐藏 |
| **每日挑战与班级榜** | 每日挑战按日期确定性出 5 题独立短局，不写正式存档键，成绩存本机 `qcr_challenge_v48`；提交分数、创建 / 加入 6 位班级码、查看班级榜需要服务端并配置外部 REST KV（按日期分键，保留 14 天）；Key 本身不参与榜单功能 | 每日挑战离线也能完整游玩，只是不提交分数；未连接服务端或未配置外部 REST KV 时显示「数据不持久 · 榜单不可用」并禁用创建 / 加入 / 提交，不写假数据 |
| **拍照辅助** | 可上传 JPEG / PNG / WebP（≤4 MB，只在内存处理）；配置视觉模型时经 `/api/vision` 只返回候选货品，必须由用户点选并确认后才生成本地风险点与依据；超时 / 429 / 5xx 分别提示并回退手动选择 | 入口保留，明确显示「未配置视觉模型 · 手动兜底」；手动选货品 + 12 类症状生成风险点与依据，不假装识别成功 |
| **离线可玩与降级** | PWA 可离线打开；`build:single` 产出双击即玩的单文件版；即使配置了 Key，服务端不可达或离线时也自动回退本地检索 / 本地规则 / 手动选择，不显示伪造结果 | 核心玩法、存档、复盘、账单与本地 AI 入口全部可用；没有 `/api` 时榜单与课堂面板如实降级；`npm run preview`（4173）只是 Vite 纯静态预览，没有 `/api`，不能用于 AI 验收 |

补充：菜单 → 设置 → 「AI 使用情况」显示当前模式、模型名、本次会话已用次数与上限（默认 40）及缓存命中次数；失败请求计入已用次数，缓存命中不计入；不显示费用、接口地址与密钥。

## 快速开始

环境：Node.js **20+**（推荐 22，CI 使用 22）。

```bash
npm ci                # 安装依赖
npm run dev           # Vite 开发服务（默认 5173，仅前端预览，没有 /api）
npm run build         # 多文件构建 → dist/（PWA，含 manifest / sw.js）
npm start             # 单进程托管 dist/ 与 /api（默认 0.0.0.0:8080，需先 build）
npm run build:single  # 单文件构建 → dist-single/index.html（双击即玩）
npm run validate      # 数据、架构与产物约束校验
```

### 部署

- **静态版**：`npm run build` 后把 `dist/` 放到任意静态托管；没有 `/api`，玩法、存档与 PWA 离线照常，榜单 / 课堂 / 模型增强不可用。
- **单进程版**：`sh build.sh` 生成固定目录 `deploy-node/`，`sh run.sh` 单进程单端口启动（静态页与 `/api` 同源）。

```bash
sh build.sh
sh run.sh
curl -sS http://127.0.0.1:8080/api/health
curl -sS http://127.0.0.1:8080/api/ai/status
```

一句话区别：静态版只有前端 `dist/`、所有能力在本机完成；单进程版由同一个 Node 进程同时托管 `dist/` 与 `/api`，在配置外部 REST KV 或模型 Key 后才能启用云端榜单、班级榜与 AI 增强。

服务端环境变量（只列名称，值由部署方提供）：`PORT`、`HOST`、`QCR_DIST`、`QCR_DATA_DIR`、`QCR_DATA_FILE`、`QCR_STORE`、`QCR_KV_REST_URL`、`QCR_KV_REST_TOKEN`、`QCR_KV_KEY`、`QCR_TRUST_PROXY`、`QCR_AI_BASE_URL`、`QCR_AI_API_KEY`、`QCR_AI_MODEL`、`QCR_AI_VISION_MODEL`、`QCR_AI_VISION`、`QCR_AI_TIMEOUT_MS`、`QCR_AI_SESSION_LIMIT`。前端的可选构建变量为 `VITE_API_BASE`。密钥只放部署配置，不写入源码、README 或日志；本地 JSON 无持久磁盘，重新部署即清空，持久化只走外部 REST KV。详见 [`DEPLOY_SERVER.md`](DEPLOY_SERVER.md) 与 [`tools/deploy-node-README.md`](tools/deploy-node-README.md)。

## 测试与质量门禁

无聚合 `npm test`，按需执行。以下为 v4.12.0 实测结果（2026-12-21）：

```bash
npm run validate      # 通过：59 货 · 13 结局 · 13 成就 · 57 档案 · 16 出处 · 7 天 23 判断
npm run check:deploy-deps # 通过：server → src 运行时依赖闭包 13 个模块
npm run check:content # 通过：货品字段 / 场景 / 来源 / 货单引用
npm run simulate      # 通过：9 种策略 × 每策略 400 局（共 3600 局）平衡模拟（固定种子，可 --legacy 对照）
npm run test:api      # 137/137 通过（每日榜 / 课堂 / 挑战榜 / REST KV / AI 裁剪与护栏 / 限流 / 会话计数 / 缓存）
npm run test:degrade  # 44/44 通过（断 API、无 KV、无模型降级与离线游玩）
npm run test:mock     # 30/30 通过（本地 mock OpenAI 兼容服务 + mock KV + 浏览器 AI 路径）
npm run test:v410     # 19/19 通过（退货成本、信誉扣减、过夜方向揭示与文案一致）
npm run test:v411     # 27/27 通过（五选一依据、蒙对判定、影响账单、旧存档兼容）
npm run test:smoke    # 225/225 通过（无头 Chrome，含 360×640 / 390×844 / 412×915 / 768×1024 / 844×390 / 1440×900 / 1536×864 / 1366×768）
npm run eval:coach    # 31/31 通过（引用准确率 18/18、拒答正确率 13/13、编造来源 0）
```

构建产物（v4.12.0 实测）：`dist/` 22 个文件 / 739,243 字节；`dist-single/index.html` 669,442 字节；`deploy-node/` 46 个文件 / 956,558 字节（运行时 `src` 13 个模块由 `server/` 相对 import 递归收集）。

CI（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在 push / PR 时执行模块语法检查、`validate`、`simulate`、`build`、部署体积约束（`dist/` ≤99 文件 / ≤50 MiB）、`build:single` 以及 manifest / Service Worker / 单文件内联检查。

## 目录结构

```text
.
├── index.html                 Vite 入口
├── src/
│   ├── main.js                启动、路由、Service Worker 注册、分享链接入口
│   ├── config.js              版本号（读 package.json）
│   ├── game/                  纯逻辑：session / rules / pricing / market / seed / share / ending /
│   │                          knowledge / photo / review / radar / manager / ai-intel / challenge /
│   │                          impact / v410 / v411 …
│   ├── ui/                    视图：home / hero / game / ending / posters / coach / manager /
│   │                          challenge / classboard / impact / drawers / scenes / ai-usage-ui …
│   ├── data/                  静态数据：items.json、sources、endings、days、notes、achievements、changelog …
│   ├── services/              storage / api / ai-usage / pwa / sound
│   └── styles/                CSS tokens 与各版本样式（index.css 汇总，含 v44–v412）
├── server/                    Node 服务端（零第三方运行时依赖）：index / app / store / validate /
│                              ai / ai-prompts / ai-cache / challenge-board
├── public/                    manifest.webmanifest、sw.js、icons/、art/scenes/（10 张增强场景 SVG）
├── tools/                     质量与构建工具：validate / simulate / check-content / smoke / test-api /
│                              test-degrade / test-mock-ai / test-v410 / test-v411 / eval-coach /
│                              build-deploy-node / gen_scenes / render_assets / editor.html /
│                              deploy-node-README.md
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

## 文档索引

- [`ARCHITECTURE.md`](ARCHITECTURE.md)：分层、模块、数据流、存储与接口总览
- [`API.md`](API.md)：服务端接口清单与请求 / 响应字段
- [`DEPLOY_SERVER.md`](DEPLOY_SERVER.md) / [`tools/deploy-node-README.md`](tools/deploy-node-README.md)：FunctionWeb 单进程部署、存储、环境变量与回滚
- [`DEV_GUIDE.md`](DEV_GUIDE.md)：开发约定、目录、测试与发布检查
- [`AI_RUNBOOK.md`](AI_RUNBOOK.md) / [`AI_TEST_RESULT.md`](AI_TEST_RESULT.md)：模型配置与调用步骤、拍照辅助现状、实测记录
- [`EVAL_v4.4.md`](EVAL_v4.4.md)：本地教练检索评测；[`PRIVACY_v4.4.md`](PRIVACY_v4.4.md)：隐私边界与数据保留
- [`SUBMISSION_KIT.md`](SUBMISSION_KIT.md)：提交素材清单（v2.4 归档素材，按需参考）
- [`UPDATE_v4.5.md`](UPDATE_v4.5.md) / [`ACCEPTANCE_v4.5.md`](ACCEPTANCE_v4.5.md)：v4.5 历史更新与验收记录
- [`src/data/changelog.js`](src/data/changelog.js)：应用内完整版本日志
- [`.env.example`](.env.example)：环境变量名与说明（无真实值）

## 隐私与免责声明

- 单机进度存 `localStorage`（如 `qcr_save_v3`、`qcr_daily`、`qcr_challenge_v48`、`qcr_ach`、`qcr_class`、`qcr_train`、`qcr_ai_intel_on` 等）；无账号、无登录、无第三方统计脚本。
- 服务端只在启用时保存昵称、每日榜 / 挑战榜成绩、班级码与教师密钥哈希，不保存真实姓名、手机号、学校、设备标识或图片；教师密钥服务端只存 SHA-256。未配置外部 REST KV 时本地 JSON 仅当前实例有效、重新部署即清空，界面不声称已持久化。
- 配置模型后，只有用户主动提问、点击视觉识别或进入日终复盘时才把页面可见信息 / 图片转发给所配置的 OpenAI 兼容服务商；服务端按白名单裁剪，不发送隐藏真实状态、结局表与成就条件；图片不落盘、不写日志。模型回答与复盘缓存按接口约定处理（配置 KV 时写 KV，否则仅进程内存）。
- 拍照辅助用于外观候选匹配与风险点提示，**不是疾病诊断**；教练、店长、复盘与故事结论都**不构成食用建议**，也不给出「能不能吃」的绝对结论。详见 [`PRIVACY_v4.4.md`](PRIVACY_v4.4.md) 与 [`AI_RUNBOOK.md`](AI_RUNBOOK.md)。
