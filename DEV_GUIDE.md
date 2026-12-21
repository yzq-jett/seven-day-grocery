# 《看着坏了，其实能吃》开发指南
> 目标：从单文件 demo 迭代为适配多类大赛、可持续更新的科普模拟游戏
> 适用者：独立开发者（农学研一，懂 vibecoding，无专职工程团队）
> 版本：v4.6.1（2026-12-20，v4.0 画册 / 标本风 + v4.1 八模块 + v4.2 声音 / 分享 / 雷达 / 内容管线 + v4.3 课堂模式与云端每日榜 + v4.4 带来源的教练与拍照辅助 + v4.5 一键部署包与桌面构图 + v4.5.1 一屏布局与结局两栏 + v4.5.2 AI 店长与日终复盘 + v4.6 模型接入 / 护栏 / 限流 + v4.6.1 FunctionWeb 部署与文档技术债清理；v3.0 骨架与玩法数值不变，存档 schema 仍为 v4）

---

## 〇、开发进度（2026-12-20 更新）

### 已完成（v4.6.1 本轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ FunctionWeb 部署 | 单进程单端口（`HOST=0.0.0.0`，静态与 `/api` 同源，不假设 80/443）；新增 `build.sh`（固定输出 `deploy-node/`、结尾断言入口 / 静态 index / 服务端入口、npmmirror 镜像、不依赖本地 `node_modules`）与 `run.sh`（`#!/bin/sh`、LF、可执行、`mkdir -p`、`exec node`） | `sh build.sh` / `sh run.sh` 实测 ✅ |
| ✅ 存储与健康检查 | 本地 JSON 重新部署即清空、`/api/health` 返回 `persistent:false`；持久化只走外部 REST KV（`QCR_KV_REST_URL` / `QCR_KV_REST_TOKEN`，配置后 `kv` + `true`）；`/api/health` 版本只读 `package.json`（单一来源）；非 `/api` 回落 `index.html`，`/api` 404 返回 JSON | `test:api` 99/99 ✅ |
| ✅ 部署文档 | `DEPLOY_SERVER.md` 与部署包 README 改写为平台部署步骤（构建命令、输出目录 `deploy-node/`、`run.sh`、变量每次部署重新注入、密钥只放部署配置、健康检查、stdout 日志、外部 KV 备份与回滚、4173 预览无 `/api` 不能用于 AI 验收） | 文档核对 ✅ |
| ✅ 文档技术债 | README / DEV_GUIDE / AI_RUNBOOK / ARCHITECTURE / API 更新版本号、体积与文件数；AI_RUNBOOK 与 AI_TEST_RESULT.md 实测记录说法统一 | 文档核对 ✅ |
| ✅ 回归 | `validate`、`test:smoke`（102）、`test:degrade`（25）、`test:api`（99）、`test:mock`（10）全部通过 | 全部通过 ✅ |

### 已完成（v4.4 本轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 教练升级 | `knowledge.js` 对 sources / items / dossiers / endings 建索引；回答必须带 S# 与原文；依据不足直接拒答；诊断 + 一个追问 | `eval:coach` 31 题 ✅ |
| ✅ 可选大模型 | `server/ai.js` 读 OpenAI 兼容环境变量；服务端检索 + 引用清洗；绝对结论拦截；无 key 本地模式 | `test:api` 61/61 ✅ |
| ✅ 教练评测 | 31 题覆盖应答 / 无来源 / 边界 / 注入 / 绝对结论；引用 100%、拒答 100%、编造 0 | `EVAL_v4.4.md` ✅ |
| ✅ 拍照辅助 | 图片内存处理；无视觉模型手动兜底；只给风险点与依据；有模型也要用户确认货品 | 离线降级 25/25 + CDP 实测 ✅ |
| ✅ 隐私 | 新增 `PRIVACY_v4.4.md`：本地 / AI 两条路径、保留策略、不收集字段 | 文档核对 ✅ |
| ✅ 回归 | 23 项冒烟、六尺寸、7 天、分享、声音、单文件、API、降级、validate / simulate | 全部通过 ✅ |

### 已完成（v4.3 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 单进程服务 | `server/` 一个 Node 进程、一个端口托管 `dist/` 与 `/api`，零运行时依赖 | `npm start` + 静态 / API 实测 ✅ |
| ✅ 存储适配器 | JSON 文件（临时文件 + fsync + rename 原子写）/ REST KV / 内存；无持久存储如实标注 | `test:api` 重开持久化、内存标记 ✅ |
| ✅ 每日榜 | 日期种子服务端复算、只收今天、同昵称留最好、前 20 + 我的名次、分数上下界 | `test:api` 46/46 ✅ |
| ✅ 课堂模式 | 班级码 + 昵称加入；教师页完成率 / 平均分 / 错判分布 / 常见卡点 / 未提交；结束与删除 | CDP 实测创建→加入→统计→结束 ✅ |
| ✅ 降级 | 没有 /api 时显示「本期榜单仅本机」，提交按钮不出现，游戏照常开张 | `test:degrade` 15/15 ✅ |
| ✅ 回归 | 23 项冒烟、六尺寸、7 天通关、旧档、PWA、单文件、分享、声音、validate / simulate | 全部通过 ✅ |

### 已完成（v4.2 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 声音 | WebAudio 合成环境底噪 / 开箱 / 切菜 / 纸签 / 结算；首次手势后才创建 AudioContext；静音写 localStorage | CDP 实测：手势前 0 上下文、刷新保持静音 ✅ |
| ✅ 分享闭环 | 每日一局链接带日期 + 种子 + 校验码，打开直接进入那一天；改日期 / 改种子被拒绝；分享图右下角本地二维码 | 链接篡改 2 项、7 天内旧链接、二维码解码 ✅ |
| ✅ 能力雷达 | 识别 / 储存 / 来源 / 风险四项，只用决策日志；公式可展开；样本不足显示「样本不足」；结局页 + 周报 | 通关实测 10/10 ✅ |
| ✅ 货品扩容 | 40 → 59 份，新增 19 件季节货与清洗 / 处理类；训练「农残 / 清洗」有真农残题；来源白名单门禁 | check-content ✅ validate ✅ |
| ✅ 给店加点人 | 三位供货商 SVG 头像、口吻台词、熟客便条署名；无照片 | 截图核对 ✅ |
| ✅ 内容管线 | `src/data/items.json` + `tools/check-content.js` 构建门禁 + `tools/editor.html` 本地编辑器 | 构建前自动校验 ✅ |
| ✅ 回归 | 23 项冒烟、六尺寸、7 天通关、旧档 v3→v4、PWA 离线、单文件、图不压字 / 判断路径两个历史 bug | 全部通过 ✅ |

### 已完成（v2.5 本轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 首页信息架构 | 首屏只留选季节与开张；其余入口进左上角汉堡菜单，桌面手机一致 | CDP 五尺寸实测 ✅ |
| ✅ 左侧抽屉 | 规则 / 成就 x/13 / 档案 x/57 / 图鉴 / 日志 / 依据 / 更新日志 / 设置；44px 关闭 | 六个入口逐个实测 ✅ |
| ✅ 手机同屏 | 商品图可折叠、信息紧凑；五个处置固定底部并带安全区，46–51px | 五尺寸 getBoundingClientRect 实测 ✅ |
| ✅ 横屏两栏 | 844×390 左货品右情报，底部五按钮横排；消除纵向滚动 | 实测 scrollHeight=390 ✅ |
| ✅ 桌面保持 | 原双栏与视觉不变，商品图默认展开 | 1440×900 实测 ✅ |
| ✅ 体积 | 样式外置 `ui-v25.css`；index 198,163 字节；单文件 237,545 字节 | validate + build ✅ |
| ✅ 兼容 | 7 天流程、结局、成就、旧存档（删 log）继续营业 | 浏览器实测 ✅ |

### 已完成（v2.4 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 决策日志 | 每局 23 条：货品、情报、选择、真实状态、结果、正确/损失；随存档保存 | 7 天流程实测 ✅ |
| ✅ 日志导出 | JSON + 可读文本；首页 / 顶栏 / 结局三个入口；旧存档自动补空数组 | 浏览器下载实测 ✅ |
| ✅ 结局复盘 | 判错货品、知识点、下次策略；复盘图 1080×1440，可分享/保存 | CDP 实测 ✅ |
| ✅ 单文件版 | `npm run build:single`（vite-plugin-singlefile）→ `dist-single/index.html`（v4.6.1：592,677 字节） | 构建 + file:// 实测 ✅（不支持 PWA/SW） |
| ✅ 体积 | ENDINGS / ACHIEVEMENTS / SPEECH / DEPTH 外置；index 196,638 字节；单文件版 226,354 字节 | validate ✅ |
| ✅ 提交素材 | 4 张截图 + 架构图 SVG/Mermaid + `SUBMISSION_KIT.md` | 人工核对 ✅ |

### 已完成（v2.3 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 移动端适配 | 390×844 / 375×667 / 360×800 / 844×390 实测首页、对局、档案、成就、分享图；无横向滚动 | CDP 实测 ✅ |
| ✅ 触控与抽屉 | 可见按钮/摘要/卡片 ≥44px；所有抽屉加 44×44 关闭按钮、锁背景滚动、Esc 关闭、`overscroll-behavior:contain` | CDP 实测 ✅ |
| ✅ 安全区 | 顶栏/首页/对局/抽屉/覆盖屏加入 `env(safe-area-inset-*)` | 代码检查 ✅ |
| ✅ 证据等级 | `sources.js` 16 条全部加 `level`；面板显示徽章、等级统计与「依据边界」 | validate ✅ 浏览器实测 ✅ |
| ✅ 内容复查 | 5 条「暂无专项来源」再次检索，仍无专项文献；保留保守表述并逐条列出 | 人工核查 ✅ |
| ✅ 熟客 undefined | 队列项没有 `name`，改为 `ITEMS[it.id].name` | 7 天流程实测 ✅ |
| ✅ 体积 | CHANGELOG 外置 `changelog.js`；index.html 197,901 字节；SW 缓存同步 | validate ✅ 离线实测 ✅ |

### 已完成（v2.2 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 成就入口 | 首页新增「成就 x/13 · 查看全部」；修复成就抽屉 DOM 追加顺序导致打不开的 bug | 浏览器实测 ✅ |
| ✅ 成就列表 | 13 条全部展示：已解锁/未解锁、名称、条件提示、进度分数；隐藏成就给模糊提示 | 浏览器实测 ✅ |
| ✅ 档案可读性 | 标题 21px、病原名 14.5px、正文 13px、来源 12px；加深颜色；未送检项 0.78 透明度 | 浏览器实测 ✅ |
| ✅ 体积控制 | SOURCES 外置 `sources.js`；index.html 198,717 → 195,591 字节；SW / validate 已纳入 | validate ✅ 离线实测 ✅ |

### 已完成（v2.1 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 配图映射 | 红心甘蔗改用甘蔗场景；新增甘蔗/红薯/生姜/杏仁/巧克力 5 个专属 SVG，共修复 5 处错配；补齐致命结局 `bad` 标记 | validate ✅ 浏览器实测 ✅ |
| ✅ 清晨 undefined | 延迟事件缺 `hurt` 文案时兜底；旧存档补齐 queue/carried/pending 等字段 | 浏览器实测 ✅ |
| ✅ SW 自动更新 | 缓存名由 index.html 的 ETag/Last-Modified 生成；新版本接管后自动刷新一次；加载时刷新离线副本 | 离线实测 ✅ |
| ✅ 分享图赛季模板 | 春/夏/秋/冬四套角标 + 赛季色内框，仍为 1080×1440 | 实测 ✅ |
| ✅ CI | `.github/workflows/ci.yml`：validate + simulate + manifest/SW 检查（200 KB 自 v2.6 起只提示） | 本地等价命令 ✅ |
| ✅ 验收清单 | `ACCEPTANCE_v2.2.md`，8 大类可勾选 | — |

### 已完成（v2.0 上一轮）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 科普依据核实 | 18 处【待核】全部处理：13 处补标准号/机构/文献，5 处标注「暂无专项权威来源」并改保守表述；新增 16 条出处抽屉 | validate ✅ |
| ✅ 数字对齐 | 40 份货 / 一局 23 次判断 / 13 结局 / 38 档案 / 13 成就；修正首页、README、INTRO、DEV_GUIDE 旧数字 | validate ✅ |
| ✅ PWA | `manifest.webmanifest` + `sw.js` + 192/512/maskable 图标 + Apple Touch Icon；可添加桌面、离线打开 | validate ✅ 本地实测 ✅ |
| ✅ 结局分享图 | Canvas 1080×1440；系统分享（Web Share 文件）+ 保存图片；修复档案版计数 bug | 实测 ✅ |
| ✅ 质量门禁增强 | validate 增加【待核】残留、结局/成就数、PWA 文件、manifest 图标、体积与图片重量提示 | validate ✅ simulate ✅ |

### 已完成（v1.2 基线）
| 模块 | 内容 | 质量门禁 |
|---|---|---|
| ✅ 成就系统 | 13 条成就（行为类 4 / 收集类 4 / 隐藏类 5），localStorage 双键持久化，运行时条件查表 | validate ✅ simulate ✅ |
| ✅ 季节专属事件 | 8 个事件（4 季节 × 2），数据驱动表结构，每天最多 1 个、同一事件一局只触发一次 | 同上 |
| ✅ 熟客系统 | 信任 ≥75 时 30% 概率出现，4 个熟客名字、60% 说真话、线索挂到货品 info 上 | 同上 |
| ✅ 致命档前置伏笔 | 3 个致命货 manual 危险选项加 `⚠ ` 前缀；玩家翻手册见过 → 扔了 → 成就「我见过那个 ⚠」 | 同上 |
| ✅ 供货商信誉系统 | 3 个供货商（老张 8/老王 5/老李 2），每天随机选 1 个，说谎概率 = (10-trust)/20 | 同上 |
| ✅ 动态价格 | 每天价格浮动 0.85~1.15 倍，按钮实时显示，晨间页面有价格提示 | 同上 |
| ✅ 抽检机制 | 信任 < 50 时每天 5% 概率被查；抓到现行直接封店（新结局 inspect_close），没抓到罚款+信任-8 | 同上 |

### 当前基线（v4.6.1）
- **机制总数**：三数值 + 五档风险 + 三种情报 + 五种处置 + 延迟结算 + 季节系数 + 8 个季节事件 + 3 个供货商动态信誉 + 动态价格 + 信任门控抽检 + 熟客系统 + 致命档伏笔
- **结局**：13 个（5 失败 + 8 评级/隐藏，其中 4 个隐藏）
- **成就**：13 条（5 隐藏；行为 4 / 收集 4 / 隐藏 5）
- **货品**：59 份 + 57 种病害档案
- **体积**：`dist/` 22 个文件 / 662,195 字节；单文件 `dist-single/index.html` 592,677 字节；`deploy-node/` 42 个文件 / 851,120 字节
- **服务端与部署**：Node 20+ 单进程单端口，静态与 `/api` 同源；`build.sh` 构建到固定 `deploy-node/`，`run.sh` 启动；本地 JSON 重新部署即清空（`persistent:false`），外部 REST KV 才持久化（`persistent:true`）
- **决策日志**：每局 23 条，随存档保存；支持 JSON / 文本导出；旧存档自动补空数组
- **结局复盘**：判错货 + 知识点 + 下次策略；1080×1440 复盘图可分享/保存
- **科普依据**：16 条，全部带证据等级（国家标准 4 / 机构指南 4 / 机构评估 3 / 同行评议 1 / 地方机构 2 / 科普辟谣 1 / 教材 1），数据在 `sources.js`
- **移动端**：5 个尺寸实测（4 手机 + 桌面）；首页汉堡菜单；对局处置固定底部、≥44px；横屏两栏；抽屉关闭按钮与安全区
- **配图**：59 份货全部有匹配场景（v4.2 新增 12 个场景造型）
- **PWA**：manifest + service worker（缓存名自动更新，缓存 `ui-v25.css`）+ 4 个图标，可离线打开
- **分享图**：1080×1440 + 四季边框模板 + 复盘图
- **单文件版**：`npm run build:single` → `dist-single/index.html`（JS/CSS/场景图全内联），file:// 可开，但不支持 PWA / SW
- **CI**：GitHub Actions 质量门禁
- **工具链**：`tools/` 13 个文件（validate / simulate / check-content / smoke / test-api / test-degrade / test-mock-ai / eval-coach / build-deploy-node / gen_scenes / render_assets / editor.html / deploy-node-README.md）+ 根目录 `build.sh` / `run.sh` + Vite 两套构建配置

### v2.5 改动凭证（2026-12-18）
- 首页：`renderHome()` 改为 topbar（`homeMenuBtn`）+ 标题/数据 + 季节或存档卡 + `startBtn` + 免责声明；移除首屏次要按钮。
- 菜单：新增 `openHomeMenu(picked)` 左侧抽屉与 `openGallery()`；角标用 `achCount()` / `dossierCount()` / `threatTotal()` / `Object.keys(ENDINGS).length`；`allRules()` 对 `S=null` 兜底。
- 对局：`renderGame()` 商品图包进 `details.scene-fold`（桌面 `open`、≤1023px 收起）；五个处置包进 `.act-bar`；`.decide.has-act` 预留底部空间；HUD 按钮包进 `.hud-tools`，手机第二行右对齐，日数收成 `1/7`。
- 样式：v2.5 规则集中在 `ui-v25.css`；`index.html` 以 `<link>` 引用；删除已无引用的 `.howto` / `.howto-fold` / `.home-tools`。
- 构建与缓存：`build_single.js` 内联 `ui-v25.css`；`sw.js` ASSETS 加入 `./ui-v25.css`；`validate.js` 增加 v2.5 节点与外链守卫。
- 体积：index 198,163 字节；单文件 237,545 字节；`ui-v25.css` 8,568 字节。
- 不改：玩法、结局、成就、存档键与字段、PWA 逻辑、视觉体系。

### v2.4 改动凭证（2026-12-17）
- 日志：`newGame` 初始化 `S.log`，`resolve` 末尾 `logDecision()` 记录；`saveHistory` 保存 `log`；`load()` 对旧存档补 `[]`。
- 导出：`logPayload` / `logToText` / `downloadData`；首页 `hmLog`（v2.5 起在左侧菜单）、顶栏 `logHudBtn`、结局 `logEndBtn` 三个入口。
- 复盘：`buildReview` / `reviewHTML` / `makeReviewPoster`；结局页替换原 mistakes 区块，旧存档无 log 时回退到 mistakes。
- 单文件：`tools/build_single.js` 内联 sources/changelog，移除 manifest/图标外链，写入 `meta[name="qcr-single"]` 让 SW 跳过注册。
- 体积：ENDINGS / ACHIEVEMENTS / SPEECH / DEPTH 外置到 `sources.js`；index 196,638 字节；单文件 226,354 字节。
- 不改：PWA 逻辑、核心玩法、数值平衡、视觉风格。

### v2.0 改动凭证（2026-12-16）
- 科普依据：18 处【待核】→ 13 处标准/机构/文献 + 5 处「暂无专项权威来源」；新增 16 条出处抽屉；修正烂生姜、死蟹两处夸大表述。
- 数字对齐：40 份货、23 次判断、13 结局、38 档案、13 成就；同步 README / INTRO / DEV_GUIDE。
- 病害档案：21 → 38；成就「病原图鉴全收录」改为跨局收录 `threatTotal()` 条。
- PWA：manifest / sw.js / 192·512·maskable 图标 / Apple Touch Icon / 首页安装入口。
- 分享图：Canvas 1080×1440 + Web Share / 保存；修复档案版取错键。
- 门禁：validate 增加【待核】残留、结局/成就数量、PWA 资源、manifest 图标、200 KB 体积检查。
- 不改：核心玩法、数值平衡、季节/供货商/抽检；仅修正「病原图鉴全收录」的达成口径（21→38，跨局判定）。

### v2.1 改动凭证（2026-12-16）
- 配图：红心甘蔗 `corn → sugarcane`；黑斑红薯 → `sweetpotato`；烂生姜 → `ginger`；苦杏仁 → `almond`；白霜巧克力 → `chocolate`；新增 5 个场景，移除无引用的旧 `apple3` 场景；致命结局补 `bad:true`。
- undefined：`pend()` 与 `startDay()` 双重兜底；`load()` 补齐旧存档字段。
- SW：ETag/Last-Modified 自动生成缓存名，旧缓存自动清理，新版本自动刷新一次。
- 分享图：新增 `drawSeasonCorner()` 四季角标 + 赛季色内框。
- CI：`.github/workflows/ci.yml`；验收：`ACCEPTANCE_v2.2.md`。
- 不改：核心玩法、数值平衡、结局/成就触发条件。

### v2.3 改动凭证（2026-12-16）
- 移动端：新增末尾媒体查询块（≤1023 / ≤380），44px 触控、安全区、抽屉滚动隔离；所有抽屉由 `syncDrawerClose()` MutationObserver 统一插入关闭按钮。
- 证据等级：`sources.js` 每条加 `level`；`openSources()` 渲染徽章、等级统计与「依据边界」；validate 校验 level 数量与合法值。
- 体积：`CHANGELOG` 外置 `changelog.js`，index.html 195,591 → 197,901 字节（仍 <200 KB）；SW 缓存加 `./changelog.js`。
- undefined：熟客线索 `${it.name}` → `${ITEMS[it.id].name}`。
- 不改：核心玩法、数值平衡、视觉风格、无框架/无构建。

### v2.2 改动凭证（2026-12-16）
- 成就：首页入口 + 顶栏入口；修复 `openAchievements()` 先移走 mask 再取 `children[1]` 导致的 `undefined` 崩溃；补齐条件提示与进度。
- 可读性：档案抽屉与 `.dos` 卡片字号/颜色调整；浅底深字、深底浅字分别取色。
- 体积：`SOURCES` 外置 `sources.js`，SW 缓存、validate 检查、CI 语法检查同步更新。
- 不改：核心玩法、数值平衡、视觉风格、无框架/无构建。

### 下一轮优先（建议顺序）
1. **内容编辑器**（`tools/editor.html`，加新货品不用改代码）
2. **build.ps1 / build.sh**（集成 validate → simulate → 素材生成 → 打包）
3. **音效扩展**（WebAudio 加更多音效：熟客提示音、监管敲门声、季节事件的环境音）
4. **云端存档**（飞书多维表格同步，换设备不丢）
5. **分享图模板**（多套配色 / 赛季限定边框；当前已有系统分享与保存）

### 长期（P2）
- 多语言、小程序适配（抖音/微信小游戏）、AI 辅助内容生成、社区排行榜

---

## 一、v2.0 核心空白（后续优化入口，按优先级）
- 无内容编辑工具（加新货品需手动改 index.html）
- 无自动化构建/CI（改完要手动跑所有检查）
- 无云端存档（换设备进度丢失）
- 无多语言（未覆盖国际赛事）
- 无多端适配（仅 Web/PWA，未覆盖小程序/原生 APP）
- 分享图只有一套视觉模板（可扩展赛季限定边框）

---

## 二、优化路线图（分P0/P1/P2，按投入产出比排序）

### 2.1 机制优化
#### P0（1周内，可快速拉满体验）
1. **成就系统**（localStorage 数组，无后端）
   - 行为成就：第一次送检/连续3份扔货/全季节通关/S+评级
   - 收集成就：凑齐21种病原/解锁所有隐藏结局/卖过3份致命货
   - 触发方式：在现有数值/行为节点加钩子（比如「送检完成」时检查成就）
2. **季节专属事件**（在 `S.day` 推进时加概率触发）
   - 春：10%概率「连续阴雨」，当天临界档货品翻倍
   - 夏：15%概率「供货商送错」，随机1份安全货变微生物型
   - 秋：8%概率「街坊组团来退过期货」，信任-5
   - 冬：12%概率「冷害集中爆发」，2份货的坏货概率+20%
3. **致命档前置伏笔**（在 `manual` 字段加隐藏提示）
   - 比如红心甘蔗的手册里加「甘蔗芯发红时…」但只露一半，送检后才补全
   - 避免致命档完全突然，增加玩家「差点踩坑」的记忆点

#### P1（2-3周，做深玩法）
1. **供货商信誉系统**（现在只有「第四天说谎」，细化为：3个供货商，每个有不同信誉值，信誉高的说谎概率低）
2. **熟客系统**（信任≥70时，出现固定熟客，给你额外信息：比如「我之前买过这个，没事」）
3. **动态价格**（每天卖价浮动10%，比如新鲜货当天贵、隔夜货便宜）
4. **抽检机制**（现在只有「累计卖3份坏货后罚款」，细化为：信任<50时每天5%概率被抽检，抽检到坏货直接封店）

#### P2（长期，做生态）
1. **自定义关卡**（让玩家自己选季节/风险系数/货品种类）
2. **赛季制**（比如「梅雨季挑战」：7天全是梅雨+致命档翻倍，通关得专属结局）
3. **社区排行榜**（✅ v4.3 已完成：可选 `server/` + 每日榜，日期种子校验与限流；课堂模式复用同一套成绩）

### 2.2 功能优化
#### P0（1周内）
1. **一键分享**（✅ v2.0 已完成：Canvas 1080×1440 + Web Share / 保存图片）
   - 分享图内容：结局、季节、三数值、本局情报/误扔/事故、病原清单
   - 实现：结局页「生成分享图」，支持系统分享与保存
2. **内容编辑器**（Web端小工具，不用改html）
   - 输入：货品名/病害类型/提示文案/原因
   - 输出：符合 `ITEMS` 结构的JSON片段，自动插入index.html
   - 位置：`tools/editor.html`（单文件，和主游戏一样）
3. **CI脚本**（PowerShell 一键检查）
   - `build.ps1`：跑 validate → 跑 simulate → 生成素材 → 打包单文件
   - 每次改完直接 `.\build.ps1`，没问题再提交

#### P1（2-3周）
1. **云端存档**（用localStorage同步到GitHub Gist/飞书多维表格/云开发）
2. **多语言支持**（先做英文，用模板字符串替换所有中文，抽到 `lang.json`）
3. **音效扩展**（WebAudio加更多音效：致命档触发的小丑笑、结算的心跳声）

#### P2（长期）
1. **小程序适配**（用 `miniapp-builder` 插件转Taro，先做抖音小游戏）
2. **内容更新**（v4.2 已把货品外置到 `src/data/items.json`）：改完跑 `npm run check:content`，再用 `tools/editor.html` 本地编辑与导出；仍是构建时打包，不做运行时热更新与远端内容拉取。
3. **AI辅助内容生成**（用千问API自动生成新货品的 `prompt/manual/reason`，再手动润色）

### 2.3 多活动适配
| 活动类型 | 核心要求 | 改造点 |
|---|---|---|
| 阿里AI应用大赛（专业破壁） | 零依赖、科普属性、可玩 | 现有基础上补全AI生成的内容（比如AI自动出病害档案的知识点） |
| 字节抖音小游戏大赛 | 小体积、接抖音AI能力、符合审核 | 转Taro+抖音小游戏模板，用即梦生成货品插画，「喷射战士」改委婉（比如「肠胃抗议」） |
| 微信小游戏大赛 | 合规、隐私、云能力 | 转微信小游戏，用云开发做排行榜/存档，审核所有文案 |
| 独立游戏展会（比如WePlay） | 可交互Demo、周边 | 加一个「Demo模式」（直接玩第3天的致命档，快速体验核心爽点），打印海报/贴纸 |
| 教育类大赛 | 知识点密度、适配教学 | 加「科普模式」（每处理一份货就弹知识点卡），导出知识点PPT |

---

## 三、开发流程规范（单文件项目专用）

### 3.1 目录结构（整理后）
```
seven-day-grocery/
├── index.html              # 挂载点 + /src/main.js 入口（真正的代码在 src/）
├── vite.config.js          # 多文件构建（manualChunks：data / core / ui）
├── vite.config.single.js   # 单文件构建（vite-plugin-singlefile）
├── server/                 # v4.3 可选服务端：index / app / store / validate
│   ├── index.js            #   入口：环境变量、监听、优雅退出
│   ├── app.js              #   /api 路由 + dist 静态托管
│   ├── store.js            #   FileStore / KvStore / MemoryStore
│   ├── validate.js         #   日期、种子、昵称、成绩、班级码校验
│   ├── ai.js               #   v4.4 OpenAI 兼容适配（密钥只在服务端）
│   └── ai-prompts.js       #   v4.4 检索片段提示词、引用清洗、视觉结果清洗
├── src/                    # data / game / services / ui / styles
│   ├── game/knowledge.js   #   v4.4 来源 / 货品 / 档案 / 结局检索与引用
│   ├── game/photo.js       #   v4.4 症状 → 风险点（不判断能不能吃）
│   └── ui/coach.js         #   v4.4 诊断教练 + 拍照辅助面板
├── public/                 # manifest、sw.js、icons、art/scenes
├── tools/
│   ├── validate.js         # 数据校验 + 架构守卫 + 体积门禁
│   ├── simulate.js         # 平衡模拟
│   ├── check-content.js    # 货品内容门禁（构建前自动跑）
│   ├── smoke.js            # 102 项冒烟（无头 Chrome）
│   ├── test-api.js         # API 测试（99 项，含 AI 清洗与外部 REST KV 声明）
│   ├── test-degrade.js     # 断 API 降级测试（25 项，含离线教练 / 拍照）
│   ├── test-mock-ai.js     # 本地 mock OpenAI 兼容服务 + 浏览器 AI 四路径（10 项）
│   ├── eval-coach.js       # 教练评测（31 题，生成 EVAL_v4.4.md）
│   ├── build-deploy-node.js # 生成 / 校验 deploy-node/（FunctionWeb 固定输出目录）
│   └── editor.html         # 货品本地编辑器
├── dist/                   # 多文件构建产物（PWA / 部署用，不入库）
├── dist-single/            # 单文件构建产物（双击即玩，不入库）
├── build.sh / run.sh       # FunctionWeb 构建与启动脚本（单进程单端口）
├── API.md                  # 接口文档（每日榜 / 课堂模式 / AI）
├── DEPLOY_SERVER.md        # 服务端部署说明
├── UPDATE_v4.3.md / ACCEPTANCE_v4.3.md
└── README.md / ARCHITECTURE.md / DEV_GUIDE.md / PROMPT.md
```

### 3.2 迭代步骤（严格执行，避免改崩）
```mermaid
flowchart LR
A[需求/想法] --> B[改代码/改数据]
B --> C[跑 validate.js<br/>检查数据一致性]
C -->|失败| B
C -->|通过| D[跑 simulate.js<br/>检查平衡不崩]
D -->|失败| B
D -->|通过| E[本地试玩<br/>走完整流程]
E -->|有bug| B
E -->|没问题| F[生成素材<br/>render_assets.py]
F --> G[构建打包<br/>build.ps1]
G --> H[提交git<br/>打tag]
H --> I[部署/发布]
```

**强制要求**：任何修改（哪怕改一个数值）都必须走完B→C→D→E，才能进F。

### 3.3 版本管理规范
- Git 分支：`master`（稳定版）、`v2.0`、`v2.1`、`v2.2`、`v2.3`（当前版本）、`feature/<name>`（其他功能分支，比如`feature/achievement`）
- 版本号：`v主版本.次版本.修订号`，比如`v1.0.0`（基础版）、`v1.1.0`（加成就）、`v1.1.1`（修bug）
- Tag 规则：每个稳定版打tag，比如`git tag v1.1.0`，提交时必须写清楚改了什么
- Commit 规范：`[类型] 改动说明`，比如`[feat] 加成就系统`、`[fix] 修致命档触发bug`、`[data] 加5份新货品`

### 3.4 数据修改规范（最容易出错的环节）
#### 加新货品（必须满足）
1. 字段齐全：`name / scene / prompt / info / truth / manual / reason / agent / source`
2. `validate.js` 里的必填项检查通过
3. 季节池不重复（比如春夏季的货品不能重叠太多）
4. 真相分布合理：每10份货里 3安全 / 2临界 / 2微生物 / 2毒素 / 1致命
5. 平衡模拟里「加了新货后，全卖/全扔/全加工的策略不崩」

#### 改数值（必须满足）
1. 改完后跑 `simulate.js`，检查三种失败率：全卖健康归零率>80%、全扔利润归零率>60%、全加工被毒素引爆率>40%
2. S+可达（信任门槛≤75）
3. 致命档触发后1天内健康归零（延迟1天，符合当前机制）

### 3.5 发布规范
1. **Web 静态部署**：构建产物扔到 `trae-deploy` / Vercel / Netlify
2. **小程序发布**：用 `miniapp-builder` 转完后，走抖音/微信的提交审核流程
3. **素材规范**：所有图必须 ≤5MB（icon）/ ≤10MB（poster），无二维码/联系方式/非授权素材
4. **文案合规**：避免违禁词（比如「喷射战士」可改为「肠胃抗议」但要保留梗的感觉），所有科普内容加「不构成食品安全建议」的免责声明

---

## 四、工具链补全计划（按优先级）
| 工具 | 作用 | 实现难度 | 优先级 |
|---|---|---|---|
| `tools/editor.html` | 内容编辑器，加新货品不用改html | 低（单文件Web工具） | P0 |
| `build.ps1` | 一键构建脚本，集成所有检查 | 低（PowerShell脚本） | P0 |
| `tools/achievements.json` | 成就配置文件，便于维护 | 低（JSON数组） | P0 |
| `tools/share_generator.html` | 分享图生成器（✅ 已内建到结局页，无需独立工具） | 中（Canvas + 字体） | 已完成 |
| `CI脚本`（GitHub Actions） | 自动跑检查+构建+部署 | 中（YAML配置） | P1 |
| `miniapp-builder` 配置 | 转抖音/微信小游戏 | 中（Taro模板适配） | P1 |

---

## 五、风险与注意事项
1. **体积约束**：StaticWeb 限制 `dist/` ≤99 个文件、≤50 MiB（v4.6.1 当前 22 个 / 662,195 字节）；FunctionWeb 源码 ZIP ≤250 MB。新增图片、图标、数据一律独立成文件；货品数据在 `src/data/items.json`，场景图放 `public/art/scenes/`，单文件版由 `vite.config.single.js` 内联为 data URI（v4.6.1 当前 592,677 字节；200 KB 口径只针对旧的单文件版，且自 v2.6 起只是提示项）。
2. **科普准确性**：所有病害描述必须基于公开文献/国标，加新内容前查「GB 2761-2017 食品中真菌毒素限量」等标准
3. **内容合规**：避免误导性描述（比如不说「XX一定不能吃」，要说「XX加热后可灭活」），免责声明必须常驻
4. **无后端依赖**：所有功能尽量用localStorage/本地JSON实现，保持零依赖的核心优势（除非上P2的社区系统）
5. **vibecoding 效率**：每次让模型改代码时，明确说「在现有结构上改，不要重写index.html」，避免模型把整个文件覆盖

---

## 六、下一步行动（建议按这个顺序）
1. 先做 P0 的**成就系统**（1周内）：加成就触发钩子、成就图鉴、分享功能
2. 然后做**季节专属事件**（1周内）：在现有季节系数基础上加概率事件
3. 补全**内容编辑器**（3天）：让你加新货品不用改代码
4. 整理**目录结构**（1天）：把散乱的png移到assets，写build.ps1
5. 准备**抖音小游戏适配**（2周）：用miniapp-builder转一版，先参加字节的下一场大赛
