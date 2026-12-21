# v4.5 更新说明 · 可上线收口（桌面首页 / 部署包 / 版本与回退修正）

> 日期：2026-12-19（历史文档；当前版本为 v4.12.0，当前数字与接口以 [`README.md`](README.md)、[`ARCHITECTURE.md`](ARCHITECTURE.md)、[`API.md`](API.md) 为准）
> 基线：v4.4（诊断教练升级 · 拍照辅助 · 可选大模型）
> 范围：**只做收口与修正，不改玩法、不改数据与存档结构、不新增功能**。
> 分支：`v4.5`（基于 v4.4 内容）；发布包：`seven-day-grocery-v4.5.zip`、`seven-day-grocery-v4.5-deploy-node.zip`。

---

## 1. 桌面首页构图（P0）

**v4.4 的问题**：首页只有一套手机规则（`max-width:1023px`），桌面继承了小纸签——

- 纸签 `width:min(430px,42vw)` 被 430px 卡死：1920×1080 上只占 22.6% 宽、9.3% 面积（手机 390×844 是 93.8%），即用户说的「电脑版只有左下角那点小」；
- `.hero` 的 flex 全是绝对定位子元素，桌面没有真正的栅格，纸签与木牌之间空出 1207px；
- `.home-body` 整段在首屏之下：「今天的店」任务卡 y=1198/1018/838，三个桌面尺寸都要滚动才看得到；
- 宽屏主视觉画布 1200×900（4:3）用 `slice` 塞进 16:9：上下各裁 12.5%，左上黑板被切、顶栏菜单键压在黑板上。

**v4.5 的做法**（`src/styles/v40.css`、`src/ui/home.js`、`src/ui/hero.js`）：

- 新增 `.hero-stage` 包住纸签 + 木牌（手机仍是原来的流式布局，样式不变）；
- `@media (min-width:1024px)`：首页同一格栅叠两层——底层整屏主视觉，左下纸签与「开张」木牌成列（纸签 `clamp(440px,32vw,580px)`，h1 `clamp(40px,3.2vw,56px)`），右下快捷入口（加深色玻璃底保证可读）+「今天的店」任务卡，`pointer-events` 只放行卡片本身；首屏一屏讲完，无需滚动；
- `@media (min-width:1024px) and (max-height:760px)`：矮屏桌面（1280×720 / 1366×768）收敛纸签（h1 ≤34px、导语两行截断、季节四列、隐藏季节说明），高 ≤640 隐藏页脚说明；
- 宽屏主视觉画布由 1200×900 改为 1600×900（16:9）：1920×1080 与 1280×720 等比铺满零裁切，1440×900 只裁左右各 5%；黑板完整位于顶栏下方、不再与菜单键重叠；案板与竹筐移到中间可见区域；
- 顺带修手机矮屏（如 390×667 / 360×640）纸签与木牌 4.8px 重叠（纸签下边距 78→88px）。

| 实测（同一 DOM 只换视口） | 1920×1080 | 1440×900 | 1280×720 | 390×844 |
|---|---|---|---|---|
| 纸签 宽×高（原 v4.4） | 433.8×445.1 | 433.8×445.1 | 433.8×439.5 | 366×261.1 |
| 纸签 宽×高（v4.5） | **584.3×504.2** | **465.1×497.5** | **442.2×257.2** | 366×260.1 |
| 纸签占视口宽（原 → 新） | 22.6% → **30.4%** | 30.1% → **32.3%** | 33.9% → **34.5%** | 93.8% → 93.8% |
| 纸签占首屏面积（原 → 新） | 9.3% → **14.2%** | 14.9% → **17.9%** | 20.7% → **12.3%**（矮屏收敛） | 29.0% → 28.9% |
| 任务卡 y（原 → 新） | 1198 → **748–989 首屏内** | 1018 → **568–809 首屏内** | 838 → **391–641 首屏内** | 990 → 990（不变） |
| 开张木牌 y（首屏） | 953–1043 | 774–863 | 618–698 | 763–832 |
| 文档总高（原 → 新） | 1524 → **1080** | 1344 → **900** | 1164 → **720** | 1376 → 1375 |
| 横向滚动 / 矩形重叠（9 组） | 无 / 全 false | 无 / 全 false | 无 / 全 false | 无 / 全 false |
| 黑板顶边 y（顶栏底 68） | 110.9，不裁不压 | 92.4 | 73.9 | 竖屏构图不变 |
| 控制台错误 | 0 | 0 | 0 | 0 |

设计取舍：1440×900 上案板/竹筐右半被任务卡纸卡自然压住（黑板、吊灯、干货与案板主体仍可见）；手机 390×844 的版式与 v4.4 基线一致（纸签位置差 ≤1px）。

截图与原始量测：`audit/v45/home-{1920x1080,1440x900,1280x720,390x844}.png`、`audit/v45/measure.json`。

## 2. AI 文案降级与真实调用记录

- 未配置模型时，诊断教练与拍照辅助明确显示 **「接口已接好，当前未配置模型」**，并说明不会假装调用模型；仅配对话模型未配视觉模型时才显示「当前未配置视觉模型 · 手动兜底」，离线显示「未连接服务端 · 手动兜底」。涉及 `src/ui/coach.js`、`src/game/online.js`、`src/styles/v44.css`。
- 另做了一次真实模型调用（`deepseek-chat`，Key 仅进程环境变量、测试后已停进程并清理，不写入仓库）：`/api/ai/status` → `mode:"ai", chat:true, vision:false`；`/api/coach` 真实返回 `mode:"ai"`、引用 `S9` 经清洗校验通过（`rejected:1`）；「能不能吃」问题在调用模型前被护栏拦截（`mode:"guard", refused:true`，4.85ms）；连续第二问返回 `mode:"local-fallback"`（模型输出未被采纳，回退本地）。
- 截至 v4.12.0，真实 Key 记录仍只有上述教练一次；店长 `/api/manager`、日终复盘 `/api/review` 与视觉 `/api/vision` 仍以本地 mock OpenAI 兼容服务 / `fakeAI` 桩验证（`test:mock` / `test:api`），尚未用真实 Key 跑过。AI 情报（v4.7）为本地概率模拟，不调用模型。
- 说明文档：[`AI_RUNBOOK.md`](AI_RUNBOOK.md)（环境变量、启动、真实调用 curl、拍照辅助现状、上线验收、风险与成本）、[`AI_TEST_RESULT.md`](AI_TEST_RESULT.md)（本次实测记录）。

## 3. 服务端修正

- **`/api/coach` 回退原因被覆盖**：`server/app.js` 中 `mode:"local-fallback"` 原用 `Object.assign({ mode, reason:"ai_insufficient" }, local)`，被本地 `answer()` 的 `reason:""` 覆盖。改为先摊开 `local` 再覆盖 `mode/reason`，现在返回 `mode:"local-fallback"` 且 `reason:"ai_insufficient"`。`tools/test-api.js` 新增断言（假模型返回 `insufficient` 时同时校验 `mode` 与 `reason`）。
- **`/api/health` 版本号**：`server/app.js` 不再写死 `"v4.4"`，改为读取同目录上一级 `package.json` 的主次版本（`4.5.0` → `"v4.5"`）；前端 `src/config.js` 的 `VERSION` 同样读 `package.json`（首页角标、更新日志、决策日志同源）。根 `package.json` / `package-lock.json` / `deploy-node/package.json` 版本统一为 `4.5.0`。`tools/test-api.js` 新增 `health.version === "v4.5"` 断言。

## 4. 一键部署包与自动同步

- `deploy-node/`：只放运行所需——`dist/`、`server/`、服务端直接 import 的 6 个 `src` 模块（`src/data/items.js|items.json|sources.js|endings.js`、`src/game/knowledge.js|photo.js`）、精简 `package.json`（`start` 启动、`engines.node >=20`、无 devDependencies）、`README.md`；共 35 个文件 / 724,375 字节（v4.5 当时；v4.12.0 当前为 13 个 `src` 模块、46 个文件 / 956,558 字节）。
- 启动：`cd deploy-node && npm install --omit=dev && PORT=8080 npm start`（入口 `server/index.js`，默认监听 `0.0.0.0:8080`，默认数据目录 `./data`）；`/`、`/manifest.webmanifest`、`/sw.js`、`/api/health` 均实测 200，健康检查返回 `"version":"v4.5"`。
- **新增 `npm run build:deploy`**（`tools/build-deploy-node.js`）：把 `dist/`、`server/`、6 个运行时 `src` 模块与精简 `package.json` 同步进 `deploy-node/`，并清理多余旧产物；`npm run check:deploy` 只校验不改文件，不一致时退出码 1。部署包内 `deploy-node/README.md`（模板为 [`tools/deploy-node-README.md`](tools/deploy-node-README.md)）与根 [`README.md`](README.md) 已写明命令。
- `.gitignore`：`data/` 收窄为 `/data/` 与 `/deploy-node/data/`，避免误伤 `src/data/`；新增 `!deploy-node/dist/` 让部署包带上构建产物。

## 5. 回归结果

> 说明：下表为 v4.5 当时的回归记录；v4.12.0 当前回归结果为 `validate` 通过、`test:api` 137/137、`test:degrade` 44/44、`test:mock` 30/30、`test:v410` 19/19、`test:v411` 27/27、`test:smoke` 225/225、`eval:coach` 31/31。

| 项 | 命令 / 方式 | 结果 |
|---|---|---|
| 数据校验 | `npm run validate` | 通过（dist 22 文件 / 596,100 字节；单文件 526,718 字节） |
| 平衡模拟 | `npm run simulate` | 通过（6 策略 × 10 局） |
| 冒烟 | `npm run test:smoke` | **41/41**（含 1920/1440/1280 各 6 项首页布局断言；控制台 0 错误） |
| API | `npm run test:api` | **63/63**（新增 AI 回退 reason、健康检查版本 2 项） |
| 断 API 降级 | `npm run test:degrade` | **25/25** |
| 教练评测 | `npm run eval:coach` | **31/31**（引用 18/18、拒答 13/13、编造 0；`EVAL_v4.4.md` 内容不变） |
| 四尺寸首页 | Chrome headless 实测 | 1920/1440/1280/390 无重叠、无横向滚动、开张木牌与任务卡首屏可见、控制台 0 错误 |
| AI 无 Key 降级 | 部署包 8124 实测 | `mode:"local", chat:false, vision:false`；界面「接口已接好，当前未配置模型」 |
| PWA 离线 | SW 接管后断网重载 | 首页正常渲染、开张与菜单可用、无横向滚动、控制台 0 错误 |
| 单文件 `file://` | `dist-single/index.html` 直接打开 | 首页渲染、点开张进入 5 个处置、控制台 0 错误 |

## 6. 升级方式（v4.4 → v4.5，替换文件即可，存档键不变）

**存档兼容**：本轮不改玩法与存储结构。`STORAGE_VERSION` 仍为 4；localStorage 键名全部沿用（`qcr_save_v3`、`qcr_daily`、`qcr_nick`、`qcr_class`、`qcr_endings`、`qcr_dossier`、`qcr_history`、`qcr_train`、`qcr_suppliers`、`qcr_ach` 等）；服务端 `data/store.json` 结构不变。**不需要清缓存、不需要迁移存档。**

### A. 静态站 / 自托管 dist（用户电脑上最常见）

1. 解压 `seven-day-grocery-v4.5.zip`，取其中 `dist/` 全部文件，覆盖原站点目录（例如原 `dist/` 或 `deploy-node/dist/`）。
2. 浏览器刷新一次；Service Worker 会在后台更新到 v4.5 的预缓存（首次打开可能需再刷新一次才生效）。首页左上角版本角标与菜单「更新日志」应显示 `v4.5`。
3. 若用的是单文件版：用压缩包里的 `dist-single/index.html` 直接替换旧的单文件 HTML。
4. 原 `localStorage` 存档、每日一局、成就、课堂/榜单本机数据原样保留。

### B. 带服务端的部署包（deploy-node）

1. 停掉正在运行的 v4.4 进程（Ctrl-C / 停止服务）。
2. 备份 `deploy-node/data/`（榜单与班级数据都在 `store.json`）。
3. 解压 `seven-day-grocery-v4.5-deploy-node.zip` 到部署目录覆盖：`dist/`、`server/`、`src/`、`package.json`、`README.md` 全部替换；**保留原 `data/` 目录不要删**（压缩包本身不含 `data/`）。
4. `PORT=8080 npm start`（环境变量与 v4.4 相同，清单见 [`tools/deploy-node-README.md`](tools/deploy-node-README.md)；未配 `QCR_AI_*` 即本地模式）。
5. 验证：`curl -s http://127.0.0.1:8080/api/health` 应出现 `"version":"v4.5"`；`/`、`/manifest.webmanifest`、`/sw.js` 均 200；原榜单/班级数据仍在。

### C. 从源码构建

```bash
git checkout v4.5
npm ci
npm run build && npm run build:single
npm run build:deploy        # 同步 deploy-node/；npm run check:deploy 只校验
```

## 7. 回滚方式

- **源码仓库**：`git checkout v4.3`（v4.4 的内容在提交 `d06bec8`；仓库没有单独的本地 `v4.4` 分支）。也可以逐个 revert：`git revert e1a5540 835a4ea 5d82497 245ab63 <文档与打包提交>`（按新到旧）。未 push，不影响远端。
- **静态站 / 单文件**：把原 v4.4 的 `dist/`（或 `seven-day-grocery-v4.4.zip` 里的 `dist/`）盖回去、单文件换回旧 `index.html`，刷新两次让 Service Worker 更新；localStorage 键与结构未变，**回滚不丢档**。
- **部署包**：停进程 → 用 v4.4 的 `dist/`、`server/`、`src/`、`package.json` 覆盖回来（或解压 `seven-day-grocery-v4.4.zip` 里的 `deploy-node/`）→ 保留 `data/` → `npm start`。v4.5 对 `data/store.json` 无结构变更，回滚后数据可直接读；`/api/health` 的 `version` 会回到 `v4.4`。
- **兼容性说明**：v4.5 只改了 `/api/health` 的版本字符串与 `/api/coach` 回退时的 `reason` 字段，v4.4 前端/服务端都能忽略或兼容，回滚无数据迁移成本。

## 8. 已知未解决 / 上线留意

1. **AI 真实调用稳定性**：实测 `deepseek-chat` 第一问 `mode:"ai"` 正常、第二问（花生黄曲霉毒素）走 `local-fallback`（模型输出未被采纳），说明模型遵循「只输出 JSON + 原文引用」并非每次稳定；生产需监控 `mode` 分布，并另建真实模型评测集（`eval:coach` 31 题只评本地检索）。
2. **视觉未真实调用**：截至 v4.12.0，`/api/vision`（以及店长 `/api/manager`、复盘 `/api/review`）仍只跑过 `fakeAI` / mock 桩；`QCR_AI_VISION=0` 或未配视觉模型时按设计降级为手动选择，超时 / 429 / 5xx 也分别提示并回退手动选择。拍照辅助**不是疾病识别**（只给 59 个货品候选 + 置信度 + 观察点，需用户确认后走本地风险点），准确率数据代码中未定义。
3. **窄桌面 1024–1199**：功能正常、无重叠，但快捷入口副标题会折行（rail 高 62→96px），未单独收紧。
4. **1440×900 主视觉层次**：案板/竹筐右半被任务卡纸卡部分遮挡（设计取舍）；如需完全露出需再调画布焦点。
5. **桌面首页一屏放满不滚动**：1920/1440/1280 文档高等于视口高；后续若加长文案需重新量测。
6. **`deploy-node` 仍依赖 13 个 `src` 模块而非单文件 bundle**（v4.5 当时为 6 个，v4.6 起为 11 个，修复部署缺陷后按相对 import 递归收集为 13 个）；改主仓库后需 `npm run build && npm run build:deploy`（`npm run check:deploy` 可发现漂移，`npm run check:deploy-deps` 校验依赖闭包）。
7. **云平台持久化**：v4.6.1 起按 FunctionWeb 约束，本地 JSON 无持久磁盘、重新部署即清空；持久化只走外部 REST KV（`QCR_KV_REST_URL` / `QCR_KV_REST_TOKEN`），v4.8 起每日挑战榜 / 班级异步榜与 AI 缓存也依赖该 KV，详见 `DEPLOY_SERVER.md`。
8. **`package-lock.json` 版本号**已随本轮统一为 4.5.0（devDependencies 未变）。
