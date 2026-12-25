# 看着坏了，其实能吃 · 七日菜店

把「看着坏了，其实能吃」的食品安全判断做成七天经营决策游戏：你是小区净菜店店主，每天面对到货的生鲜，在利润、健康和街坊信任之间做判断。它属于社会公益取向的科普作品——让玩家在低成本试错里减少误扔、认识不同变质类型、理解退货与浪费背后的代价，并习惯先看可核查依据再下判断。

**当前发布版本：`v4.30.2`**（2026-12-25，数据一致性修复 · 秋收新粮不误伤苹果 · 查货文案与真实状态对齐；发布记录见 [`docs/releases/v4.30.2.md`](docs/releases/v4.30.2.md)，上一版记录见 [`docs/releases/v4.30.1.md`](docs/releases/v4.30.1.md)，更早记录见 [`docs/releases/v4.30.0.md`](docs/releases/v4.30.0.md)）

> 当前规模简介：**59 份货 / 23 次判断 / 57 条病害档案 / 13 结局**。
>
> 版本说明：版本单一来源统一为 **`4.30.2`**——`package.json` / `package-lock.json`、`/api/health`、首页版本角标、`tools/validate.js` 版本守卫、README / SUBMISSION_KIT / 部署文档与 `src/data/changelog.js` 首条一致。`v4.14`–`v4.30.2` 在同一分支按版本各保留 1 条更新日志；历史发布记录（`docs/releases/v4.13`–`v4.30.1.md` 与 changelog 旧条目）保留当时版本号，仅作历史留痕。开发说明见 [`src/data/changelog.js`](src/data/changelog.js)。
>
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

1. **看货**：读题面里的外观与已知信息，按需要购买情报——送检、问供货商、翻手册，共 3 条渠道（第 4 条 AI 情报在菜单「课堂与设置」里手动开启，默认关闭）。
2. **选依据 + 做处置**：先从五个判断依据里选一个（气味 / 外观霉斑 / 触感 / 日期 / 切开看），再在五种处置里选一个（直接卖 / 加工出售 / 扔掉 / 退货 / 先放着）。依据与处置分开记分，处置对但依据错会记为「蒙对」。
3. **过夜与结算**：选「先放着」的货会在次日只显示方向（「比昨天更差」或「和昨天一样」）；七天结束按健康、利润、信任结算，并生成日终复盘、结局复盘与社会影响账单。

## 课堂、家庭与教学入口

| 入口 | 页面 | 用途与数据边界 |
|---|---|---|
| `?lesson=1` | 校园食品安全课（本机课堂版） | 约 45 分钟：前测 5 题 → 课堂七日经营（固定货单，共 23 次判断）→ 后测 5 题（同题换序）→ 匿名反馈 5 题 → 个人总结与 `FC1-` 课堂回执（复制 / 下载 `.txt`）。支持保存退出、刷新恢复与提前结束（0 次判断提前结束记为「未完成」）。只存本机 `qcr_foodclass_v1` / `qcr_foodclass_run_v1`，不读写正式存档与成就，零 `/api`、不调用 AI、不收集姓名。 |
| `?lesson=result` | 教师端结果页（含 A4 打印报告与班级误区地图） | 本机查看课堂结果：批量粘贴 / 导入 `FC1-` 回执并两步确认、按匿名编号去重合并、样本分档（n=0 空态、n<5 只列原始记录、5–9 小样本、≥10 常规）、前后测均分与提升 pp、逐题正确率、Top 3 错题、**班级误区地图 M1–M6**（6 类误区的 n 分档、前/后测错误人数、Top 3、3 条可折叠再教学活动；390 宽下四列表格改为逐行卡片）、家庭参与份数、局限声明与 3 条下一步教学建议。点「打印报告」按 A4 纵向只打印报告区（`#fcReport`）。试吃关当次选择派生 M6 体验观察随课堂记录 / 可选回执字段携带，旧记录缺字段显示「未记录」不补 0。数据只存本机、匿名、不排名、不报告 p 值、不称因果。 |
| `?family=1` | 家庭带回家卡 | 3 个生活场景（变色花生 / 隔夜米饭 / 结晶蜂蜜），约 3 分钟，无分数、无正确率、无排名；提交后生成 `FM1-` 回执（可复制 / 下载），背面逐景对照参考判断、解释与出处。只使用独立键 `qcr_familycard_v1` / `qcr_familycard_run_v1`，不读写正式存档、课堂记录与成就，零 `/api`。 |
| `?family=print` | 家庭卡 A5 打印页 | A5 竖版（148 × 210 mm）正反面两页：正面按效果图对齐为家庭食安小卡版式（3 景插画 + 选项 + 卡背面「一句话记住这三样」、不设姓名栏、含 18×18 mm 二维码预留位），背面参考判断、解释、出处、记忆句与回收声明；真实题面 / 5 依据 / 5 处置全部保留且屏幕与打印均不裁切；用浏览器打印或「另存为 PDF」。也可从家庭卡落地页、结果页与教师端家庭参与区块进入。 |
| `?ledger=1` | 家庭反浪费账本（L0） | 只读本机当前 / 最近一局日志：只统计误扔好货 `X = wastedSafe`，`Y = round1(X × 0.5) kg`、`Z = round1(Y × 2.5) kg CO₂e`（复用 `impact.js` 口径与 FAO 2013，标注「估算」）；不含正常丢弃的变质菜与退货。支持复制文字、下载文案、1080×1350 分享 PNG、A5 打印；无对局 / 无判断 / 读取失败有空态与失败态，不显示假数字、不写存储、零 `/api`。也可从菜单「课堂与设置 → 家庭反浪费账本」或结局页「把账本带回家」进入。 |
| `?elder=1` | 社区大字版（E0 三样菜并排 + E4） | 独立大字壳层：E0 把三样菜（磕碰苹果 / 隔夜米饭 / 变色花生）三卡并排展示，每卡 3 个相关依据 + 2 个处置按钮 + 卡内揭晓，支持「字体再大一点」；底部保留「再看一遍 / 今日账本 / 给长辈的冰箱贴」三个主行动（点击区 ≥56px）；复用试吃关固定教学货 `apple1`、`judgeTrial` 与 `judgeElderExtra`，不显示经营数值 / 分数 / 排名；正文 ≥18px、高对比、默认减少动效；E4 今日账本复用同一 X/Y/Z 口径；明确「食品安全科普，不是医疗建议」边界。只写既有 `qcr_trial_done`（第 1 样记录当次依据 / 处置，旧值 `"1"` 仍可读），不新增存储键、零 `/api`。 |
| `?elder=1&ledger=1` | 大字版「今日账本」（E4） | 直达大字版账本页（非零显示约 Y 公斤、约 Z 公斤二氧化碳排放；零份与空态 / 失败态按大字版文案）；「返回」回 E0。 |
| `?elder=1&magnet=1` | 给长辈的冰箱贴（A5） | A5 竖版单页黑白可读打印卡，正文 ≥14pt，含三看三问、三类直接丢、两类别误扔与「不是医疗建议」边界；不印二维码或短链。 |

### 首页与菜单（v4.21 / v4.21.1 / v4.22）

- **首页「一屏一件事」**：首屏只保留一句品牌句「看着坏了，其实能吃。」、一张「今日一袋」卡（试吃关固定货品图，只写问题面「表皮有磕碰，果肉没坏」，不泄露真实状态）、一个实心主按钮、一个文字链次入口。底部细带「59 份货 · 13 结局 · 科普演示」与「教师入口 · 校园食品安全课」文字链、数据签、`#rail*` 快捷入口与免责声明全部位于第二屏 `.home-more`（v4.21.1 起不再占首屏）。
- **320 窄屏顶栏**：`≤340px` 隐藏版本号角标并收紧间距，菜单键 / AI 按钮 / 品牌点完整显示不被裁切；`360px` 及以上保持版本号可见。
- **三态主/次入口**：首次 = 主按钮「30 秒判断这袋菜」`#trialBtn` / 文字链「跳过试吃，直接开张 →」`#startBtn`；已试吃 = 主按钮「开张」/ 文字链「再看一遍试吃 →」；进行中 = 主按钮「继续营业」/ 文字链「开张新的一局 →」（新 `runId`、第 1 天）。保留 `#trialBtn`、`#startBtn` 与试吃关逻辑。
- **左侧菜单四组手风琴**：默认只显示 4 个组头，点开一组再显示条目（一次只开一组）——**开始**（继续/开张、试吃关、每日一局、每日挑战、今日小报）、**我的**（成就、结局图鉴、店史档案馆、决策日志、能力雷达）、**学习**（训练模式、诊断教练、科普依据、病害档案、市场行情、规则手册、拍照辅助）、**课堂与设置**（校园食品安全课、家庭带回家卡、教师端、**家庭反浪费账本 `#hmFamilyLedger`**、**社区大字版 `#hmElder`**、联网班级、联网班级榜、每日榜、音效、AI 使用情况 / AI 店长入口 / AI 情报、更新日志、添加到桌面、重新开始、免责声明）。每项一行标题 + 一行小字，状态统一用「本机 / 需服务端 / 默认关闭（开启后为已开启）」小标签（「我的」组全部为「本机」，计数并入小字）；组副标题最多两行不截半字；服务端依赖项归入「课堂与设置」并标「需服务端」，本地课堂 / 家庭卡 / 教师端 / 账本 / 大字版放该组前部。全部既有 `#hm*`、`#rail*`、`#lessonEntry` ID 与 v4.19 焦点陷阱 / Esc 关闭 / aria 保留；结局页抽屉 Esc 关闭后焦点回到触发按钮。
- **结局页桌面滚动与布局**：`1024–1279px` 为单列纵向布局（`.ending-main` 与 `.ending-side` 上下排列、不收缩不重叠）；`≥1280px` 为两栏 grid；两种宽度都以 `.ending-cols` 为唯一滚动容器（判断路径 `.path-list` 不再内层滚动），滚动条为同色系细条（`thin` + 透明轨道 + `--c-ink-300` 滑块）；手机端仍为整页滚动。首页内层滚动同样使用同色系细滚动条（`--c-ink-500` 滑块、透明轨道）。

首页第二屏教师入口 `#lessonEntry` 与菜单「课堂与设置 → 校园食品安全课」进入 `?lesson=1`；课堂落地页可进入「查看课堂结果」（`?lesson=result`）与「家庭带回家卡」（`?family=1`）；家庭卡落地页、结果页与教师端家庭参与区块可进入 A5 打印页（`?family=print`），四个页面也可通过 URL 参数直达。试吃关为固定教学货、不写正式存档、不调 AI。

**v4.22 新入口**：结局页主栏影响账单后有「把账本带回家」`#endingLedgerBtn`，关闭结果卡后以应用内路由打开账本并保留内存对局；菜单「课堂与设置」组的 `#hmFamilyLedger` 打开账本 L0，`#hmElder` 进入大字版 E0。账本 `?ledger=1`、大字版 `?elder=1` / `?elder=1&ledger=1` / `?elder=1&magnet=1` 可在无 `?d/s/h/class` 业务参数时直达；`elder=1` 优先于 `ledger=1`；未知参数与 `elder=0` 走普通首页；既有分享 / 班级参数存在时新入口不抢占。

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

## 能力清单（v4.12 基线）

| 能力 | 有模型 Key（同时配置 `QCR_AI_BASE_URL` 与 `QCR_AI_API_KEY`） | 无 Key / 未配置模型 |
|---|---|---|
| **判断依据五选一与「蒙对」** | 纯本地逻辑，不因 Key 改变：五个中性依据 chips（气味 / 外观霉斑 / 触感 / 日期 / 切开看），未选依据时处置按钮禁用；依据与处置分开记分，处置对依据错标「蒙对」，只影响复盘准确率与文案，不改变数值、事故率、售价、结局与成就 | 同样可用 |
| **社会影响账单** | 纯本地推导，不读 Key、不依赖 KV：日终与结局显示浪费份数（含误扔好货）、退货份数、事故次数、折合重量与碳排估算，附可复制分享文案，并写明换算假设与来源 | 同样可用 |
| **AI 店长** | 首页与对局货品详情提供「AI 店长 / 问店长」；服务端经 `/api/manager` 调用模型，只发送页面可见信息，按「当天 + 局面摘要 + 归一化问题」缓存（配置外部 REST KV 时写入 KV，TTL 24 小时；否则仅进程内存）；超时、失败、越界或会话上限时回退本地规则并提示 | 本地规则与本地检索完整可用，不发起模型请求；界面如实显示「本地模式」 |
| **日终复盘** | 每晚结算页按当日真实日志与流水生成逐项复盘；模型可用时请求 `/api/review`，按当天 + 局面缓存，每天只请求 1 次，可跳过 | 本地规则复盘同样逐项可核对，可跳过；不发起模型请求 |
| **AI 情报（第 4 渠道）** | 默认关闭，菜单 → 课堂与设置开启后对本局立即生效；给出的状态区间、风险提示与可信度（高/中/低）由本地概率模拟生成，误判率常量默认 0.2，不改用外部模型；单次费用 = 当日货品均价 × 1，每局上限 2 次；日终复盘揭示当天买了几次、花费与事后对错 | 与有 Key 行为一致：本地模拟，不扣费、不发起请求；关闭时入口隐藏 |
| **每日挑战与班级榜** | 每日挑战按日期确定性出 5 题独立短局，不写正式存档键，成绩存本机 `qcr_challenge_v48`；提交分数、创建 / 加入 6 位班级码、查看班级榜需要服务端并配置外部 REST KV（按日期分键，保留 14 天）；Key 本身不参与榜单功能 | 每日挑战离线也能完整游玩，只是不提交分数；未连接服务端或未配置外部 REST KV 时显示「数据不持久 · 榜单不可用」并禁用创建 / 加入 / 提交，不写假数据 |
| **拍照辅助** | v4.29 起为独立页（取景框 + 手动观察草稿）：可上传 JPEG / PNG / WebP（≤4 MB，只在内存处理）；配置视觉模型时经 `/api/vision` 只返回候选货品，必须由用户点选并确认后才生成本地风险点与依据；超时 / 429 / 5xx 分别提示并回退手动选择 | 入口保留，明确显示「未配置视觉模型 · 手动兜底」；手动选品类 / 货品 + 17 类症状（原 12 类 + 局部褐变 / 胀袋漏气 / 断面发红 / 有哈喇味 / 无明显异常）+ 可选触感气味温度生成观察草稿、风险点与依据，不假装识别成功 |
| **离线可玩与降级** | PWA 可离线打开；`build:single` 产出双击即玩的单文件版；即使配置了 Key，服务端不可达或离线时也自动回退本地检索 / 本地规则 / 手动选择，不显示伪造结果 | 核心玩法、存档、复盘、账单与本地 AI 入口全部可用；没有 `/api` 时榜单与课堂面板如实降级；`npm run preview`（4173）只是 Vite 纯静态预览，没有 `/api`，不能用于 AI 验收 |

补充：菜单 → 课堂与设置 → 「AI 使用情况」显示当前模式、模型名、本次会话已用次数与上限（默认 40）及缓存命中次数；失败请求计入已用次数，缓存命中不计入；不显示费用、接口地址与密钥。

### v4.13–v4.30.2 新增能力

| 版本 | 内容 |
|---|---|
| v4.30.2 | **数据一致性修复 · 秋收新粮不误伤苹果 · 查货文案与真实状态对齐**：定位「打蜡苹果 / 光亮苹果查完显示毒素型」根因——秋季事件 `autumn_rush` 只按 `truth=safe` 过滤，把任何安全货运行时改成毒素型，送检又沿用静态 `reason`；现限定只影响粮食类（flour1 / rice1 / rice2 / corn1 / peanut1 / peanut2）且只做安全或临界→毒素，无目标不触发；同类事件只加重不降级（spring_rain / summer_wrong / winter_freeze），目标随机改用 `rnd`、每日一局同种子可复现；送检文案随真实状态对齐，检测方法按状态选择；病害档案只收录 57 种真实病原（agent 为「—」的安全货不混入）；新增 `test:data` 17 条（59 件 id / 名称 / 插画 / 场景 / 状态 / 手册 / 依据 / 档案映射、全仓引用、59 件逐件处置无错位、情报 day_index 绑定、苹果送检安全、事件不降级与不误伤、57 档案计数、13 结局与 13 成就触发）并接入 CI。 |
| v4.30.1 | **先查完再统一处置 · 首批 P0/P1 修复 · 口径确认收口**：正常七日经营新增两阶段交互——整张货卡可点 + 整行大按钮（桌面 64px / 手机 58px）原地查货，结果（题面线索 / 今日便条 / 已买情报）留在卡片并带「已查」标记，3 件可连续查；查完进入统一处置，结果常驻卡片、整批选依据与处置后一次「今日确认」；390 查货阶段所有货卡纵向铺开不隐藏已查件；修货品图（压住 v416 泄漏的 280px/16:9/cover）、打印/PDF（隔离大字版、等待字体与排版、纸张放宽）、日终复盘对比度、首页三摊标题与六入口横铺加高；用户确认口径写入 `docs/01-设计规范.md`，不再留待确认；新增 `test:v431` 10 条并接入 CI。 |
| v4.30.0 | **教师端四 Tab 换皮 · 每日一局 / 每日挑战 / 试吃关 / 账本纸感 · 清理旧供货商入口**：`?lesson=result` 四个 Tab 与报告 / 指标 / 表格 / 导入 / 家庭区块统一纸底、标题卡、印章与白底描边 Tab；每日一局与每日挑战侧栏改纸感面板与暖纸卡；试吃关改纸感整屏与深色可读选项；家庭反浪费账本改纸底、标题卡、旋转「估算」章；移除旧抽屉 `hmSup` 供货商入口；新增 `test:v430` 12 条并接入 CI；不改结算、第 6 天 `dailyLimit`，不回退 A/B 页面。 |
| v4.29.0 | **六维能力雷达 · 结局分享卡 · AI 店长与拍照辅助独立页 · 大字版三卡并排 · 家庭卡 A5 视觉对齐**：`game/radar.js` 四维扩六维（真菌毒素警觉 / 微生物风险 / 保质期与储存 / 农残与清洗 / 机械伤识别 / 标签与真伪），沿用真实日志与货品档案、样本 <5 如实留空，新增「能力雷达」独立页；结局页新增浅纸底 1080×1440 结局分享卡（结局名 / 评级 / 关键数据 / 六维摘要，可保存或系统分享）；AI 店长与拍照辅助从抽屉迁为独立页并保留本地规则 / 隐私边界；大字版改三样菜并排卡片（正文 ≥18px、点击区 ≥56px）；家庭卡落地与 A5 正反面按效果图对齐、真实题面与出处全部保留；新增 `test:v429` 26 条并接入 CI；不改结算、第 6 天 dailyLimit，不新增 localStorage 键。 |
| v4.28.1 | **课堂极简三选一 · 59 张货品插画 · 视觉走查 Batch A–D**：`?lesson=1` 前测 / 后测 / 七日经营每个样品只给「卖 / 加工 / 扔」三动作，不展示情报 / 依据 / 五章，FC1- 回执依据字段固定 `none` 并兼容教师统计；接入 59 张 256×256 透明底货品 SVG（静态目录 + 映射 + 缺图回退 + SW 预缓存）；按走查报告统一纸底 `#EFE9DA` / 20px 网格 / 1372 内容宽 / 34px sans 标题 / 矩形双线印章 / 顶栏与卡片描边，重做结局揭晓，恢复首页信息行与课堂步骤，修复经营页货架头对比度、右栏 292px 与处置按钮 3+2 并排，成就墙 12 卡 + 隐藏横条、结局图鉴一屏、病害档案 18/页、决策日志按天节选，补 390 移动端验收；新增 `docs/01-设计规范.md` 统一口径与真实数据冲突清单。 |
| v4.28.0 | **MVP 骨架：三卡并排 + 一次确认 · 今日账本收摊复盘 · 功能总览整页**：桌面 ≥1024 三张窄卡并排（卡内依据行 + 五枚处置章，去掉公共处置面板），每卡先选依据再选处置、只高亮不结算，底部木牌「已选 N/M，还差 K 件」→「今日确认（N/N）」一次结算盖章；第 6 天 5 件货不拆批，横向滚动轮（一屏 3 张、左右箭头 + 进度点 + 顶部提示）走「今日确认（5/5）」；手机 ≤820 单件大货卡 + 依据两行 + 五章 3+2（≥64px）+ 情报在卡片下方；新增「今日账本 · 收摊复盘」页（深咖顶栏 + 三张白票、左 2/3 三条流水可点开「你的依据 / 你的处置 / 依据对不对 / 一句知识点 + 出处」、右 1/3 七日结局图鉴 5×3 格与明日预告），原夜晚叙事 / 流水 / 社会影响估算收进折叠区；首页菜单改整页悬浮「功能总览」四组 29 项，用户路径不再出现侧滑抽屉；**A 批增补**：纸底令牌更新为 `#FFF6E3 / #FBF7EE / #FFFDF8`，新增成就墙、结局图鉴、致命结局特页、规则手册、专项训练、诊断教练、科普依据、病害档案（含详情）、决策日志、市场行情 10 个独立页，原 9 个「施工中」入口全部转正，新增 `test:pages` 34/34 并修复 `test:mock` 30/30，SW 升级 `v4.28.0-sw2`；不改判定 / 结算 / 存档 / 课堂 / 家庭卡 / 大字版逻辑，不新增 localStorage 键。 |
| v4.27.0 | **首页与经营页骨架 1:1 重排 · 货架三格 / 手机大货卡**：首页照定稿木牌 H1 区 + 三块等高等宽招牌并列（#railRescue 整卡按钮 / #startBtn+#trialBtn / 课堂三入口）+ 更多玩法默认收起木条；经营页桌面 ≥1024 货架三格同屏（当前件木牌高亮、已处理盖章淡化、待处理淡化、仅当前件可操作），手机 ≤820 同一份 DOM 断点切单件大货卡 + 顶部进度条 + 3+2 五章 ≥64px；HUD 三张小票保留真实数值与 danger 态，+N 浮字复用 S.lastDelta；右侧情报、底部处置确认与清晨 / 夜晚 / 结算 / 结局页 DOM 未动；smoke 253/253 保持全绿（仅 4 处首页布局选择器随骨架调整）。 |
| v4.26.0 | **菜市场牛皮纸皮肤 · 无障碍收口 · 性能三件套**：全站集中设计令牌换皮（纸底 #E8D9BE / 牌头 #4A3728 / 卡面 #FFF9EC / 主按钮 #B33A2B / 墨色 #241C14 / 菜叶绿 #4A7A3D），首页三块招牌并列 + 更多玩法默认收起，营业页 HUD 三根条换三张小票 + 货架三格 + 盖章处置，复核台红章与各打印页统一纸感；修复监管抽检「被查封」不可达并新增 `test:inspect`；无障碍 A1/A2/A4–A8；性能 B2 更新日志/重复场景内联清理、B1 路由与抽屉动态 import + 加载/离线兜底、B3 构建期 CSS 最终态去重 + 打印样式拆分。 |
| v4.25.0 | **家庭带回家卡体验收口 · 大字版三袋菜与白底修复**：家庭卡落地页去掉内部存储键名文案；答题左栏新增场景插画（复用 `sceneSVG`，不泄露答案）；结果页新增「带回家接着做（二选一）」：大字版三袋菜与冰箱贴打印直达。大字版新增隔夜米饭 / 变色花生两袋菜（`ELDER_EXTRA_SCENES` + 纯函数 `judgeElderExtra`），每袋 5 依据 / 5 处置独立反馈；第 1 袋苹果仍只写既有 `qcr_trial_done`，后两袋不写存储；E3 底部新增 `#elderNextBtn` 连续看下一袋；修复白底页底部黑带（`html/body/#app:has(.el-page)` 背景与滚动条轨道）。 |
| v4.24.0 | **30 秒复核台**（`?rescue=1` / 首页次级卡 `#railRescue` / 菜单 `#hmRescue`）：三个本地预置场景（白霜巧克力 / 泡发过久黑木耳 / 磕碰褐变苹果），内联 SVG 示意图，本地默认零 Key、加载后断网可跑；纯规则 `src/game/rescue-rules.js` 按「危险一票否决 → 气味/久泡不确定 → 局部褐变 → 均匀白霜 → 其余 unknown」判定；处置卡可打印 / 复制 / 再复核，`#rescuePrintSheet` 只打印当前一张卡；BYOK 折叠实验默认收起、仅内存 Key / 照片、20s 超时、严格 JSON 过滤；独立存储 `qcr_rescue_v1`，不读写任何既有 `qcr_*` 键；实测口径保持「计划 2 场 × 15 人，实测分数尚未录入」。 |
| v4.13 | 30 秒**试吃关**（固定教学货、不写正式存档）与日终 / 结局**结果卡**（1080×1350 PNG）、复盘图与经营周报导出；静态托管零 `/api` 识别；科普依据抽屉暗底可读性与窄屏点击区修复。 |
| v4.14 | **校园食品安全课 MVP**（`?lesson=1` / `?lesson=result`）：前测 / 七日体验 / 后测 / 匿名反馈 / `FC1-` 回执 / 教师端本机汇总；未选依据点击提示；本日影响压缩与桌面两栏。 |
| v4.15 | **家庭带回家卡**（`?family=1`）与 **A5 打印页**（`?family=print`）；教师端家庭参与份数统计（只存去重 `rid` 与纸质卡份数）。 |
| v4.16 | 桌面经营页两栏布局修复、首页 AI 入口「本机模式」徽标、各联网入口模式标注与帖文数字修正。 |
| v4.17 | 移动端课堂四页可滚动修复、成功后不再误弹依据提示、训练分类显式修正、图鉴数字对比度、「放出去的坏货」口径统一、场景图按需加载、每日榜静态文案、课堂 0 次判断记「未完成」等。 |
| v4.18 | **教师报告包**：`?lesson=result` 新增教师报告区与 A4 纵向「打印报告」（样本量 / 设备数 / 前后测均分与提升 pp / 逐题正确率 / Top 3 错题 / 家庭参与份数 / 局限声明 / 3 条教学建议），无数据显示「暂无有效配对」。 |
| v4.19 | **可访问性收口**：「跳到主要内容」跳过链接、抽屉 / 结果卡预览 Esc 与焦点归还、Tab 循环、图标与关闭按钮 `aria-label`、深 / 浅底统一 `:focus-visible` 焦点环、`prefers-reduced-motion` 只保留透明度变化；AI 情报标注「本地规则 · 未调用模型」、空档案馆折叠引导、空图鉴改「完成一局后解锁」、训练解析按类别定制、应用内更新日志补齐。 |
| v4.20 | 最终发布：更新 README / SUBMISSION_KIT 与发布记录，统一入口、部署形态与版本口径；不改业务代码。 |
| v4.21 | **首页「一屏一件事」**（品牌句 + 今日一袋卡 + 实心主按钮 + 文字链 + 底部细带，三态保留）、**菜单四组手风琴**（开始 / 我的 / 学习 / 课堂与设置，本机 / 需服务端 / 默认关闭标签）、**结局页桌面单滚动容器与同色系细滚动条**；不改判定 / 存档 / 课堂逻辑。 |
| v4.21.1 | 修复 **1024–1279 结局页两列重叠**（改为单列纵向布局）；**首页首屏收口**（数据签 / 教师入口移至第二屏 `.home-more`）；**320 顶栏版本号**不再裁切；菜单副标题两行不截半字、状态标签统一「本机」；首页内层滚动条同色系细条；结局页抽屉 Esc 焦点归还触发按钮。 |
| v4.22 | **家庭反浪费账本**（`?ledger=1` / 菜单 `#hmFamilyLedger` / 结局页「把账本带回家」）：只算误扔好货 X/Y/Z（0.5 kg/份、2.5 kg CO₂e/kg、FAO 2013 估算），空态 / 无判断 / 读取失败、复制 / 下载、1080×1350 分享 PNG、A5 打印；**社区/老年大字版**（`?elder=1`、`?elder=1&ledger=1`、`?elder=1&magnet=1` / 菜单 `#hmElder`）：首屏三个主行动、复用 `apple1` 试吃判定、正文 ≥18px / 点击区 56px / 高对比 ≥7:1 / 默认减少动效、今日账本、给长辈的 A5 冰箱贴；不新增后端、判定或 `qcr_*` 键。 |
| v4.23 | **深度版预览**：五步解析（10 个核心货品）、6 项判断力 A1–A6（结局页与结果卡，无总分 / 排名）、教师报告**班级误区地图**（M1–M6、n 分档、Top 3、3 条再教学活动）；课堂记录 / 可选回执字段携带 M6 体验观察；不改判定与存档键。 |
| v4.23.1 | 修复教师报告窄屏横向溢出（`minmax(0,1fr)` / `min-width:0` / 表格容器内滚动）；结果卡 6 项判断力字号 16→18px；仅修 G-1 阻断项，其余 5 条建议登记。 |
| v4.23.2 | 课堂移动端热修：≤767px 五步解析默认折叠（保留你的判断 + 真相 + 展开按钮）；试吃关 / 课堂 / 日终 / 后测按钮滚动可达；教师报告 ≥1024px 两栏、≤1023px 单栏折叠，打印前自动展开并恢复单栏。 |
| v4.23.3 | **收口版**：版本单一来源统一到 `4.23.3`（package / lock / health / validate 守卫 / README / SUBMISSION_KIT / changelog 首条）；更新日志补齐 v4.14–v4.23.3；新增 4 个模块最小测试（课堂 / 家庭账本 / 大字版 / depth）并接入 CI，smoke 增补关键 UI 路径并接入 CI；试吃关记录当次依据与处置并派生 M6，旧档 / 旧回执兼容；修复 390 宽误区地图四列换行与雷达「总分」文案；重建 `dist-single/`、`deploy-node/`，`/api/health` 返回 `v4.23.3`。 |

## 快速开始

环境：Node.js **20+**（推荐 22，CI 使用 22）。

```bash
npm ci                              # 安装依赖
npm run dev                         # Vite 开发服务（默认 5173，仅前端预览，没有 /api）
npm run build                       # 多文件构建 → dist/（PWA，含 manifest / sw.js）
VITE_STATIC_MODE=1 npm run build    # 静态站推荐构建：前端零 /api 请求
npm start                           # 单进程托管 dist/ 与 /api（默认 0.0.0.0:8080，需先 build）
npm run preview                     # Vite 纯静态预览（4173，没有 /api）
npm run build:single                # 单文件构建 → dist-single/index.html（双击即玩）
npm run build:deploy                # 生成单进程部署包 deploy-node/
npm run validate                    # 数据、架构与产物约束校验
npm run test:smoke                  # 无头 Chrome 冒烟（移动端矩阵 + 课堂 / 家庭 / 账本 / 大字版 / 试吃关关键路径）
npm run test:foodclass             # 课堂纯逻辑最小测试
npm run test:family-ledger         # 家庭卡 / 账本纯逻辑最小测试
npm run test:elder                 # 大字版 / 试吃关记录最小测试
npm run test:depth                 # 五步解析 / 误区地图 / 判断力纯逻辑最小测试
```

### 部署形态

| 形态 | 构建 / 启动 | 能力与边界 |
|---|---|---|
| **静态站** | `VITE_STATIC_MODE=1 npm run build`，把 `dist/` 放到任意静态托管（如 Netlify / 对象存储 / Nginx） | 没有 `/api`：正式对局、试吃关、结果卡、课堂版 `?lesson=1`、教师端 `?lesson=result`、家庭卡 `?family=1` / `?family=print`、家庭反浪费账本 `?ledger=1`、社区大字版 `?elder=1` / `?elder=1&ledger=1` / `?elder=1&magnet=1`、存档与 PWA 离线全部在本机可用；每日榜、班级榜、联网班级与云端 AI 增强如实显示本机模式并本地降级，不写假数据。**推荐带 `VITE_STATIC_MODE=1` 构建**：`src/services/api.js` 在构建期固定进入本机模式，一次 `/api` 请求都不发（控制台无 404 噪音）；不带该变量时也会在首次探测到 404 / 200-HTML 后写入 `sessionStorage` 并短路后续请求，但推荐显式声明。 |
| **Node 服务端** | `npm run build && npm start`（同源托管 `dist/` 与 `/api`，默认 `0.0.0.0:8080`）；或 `npm run build:deploy` / `sh build.sh && sh run.sh` 启动固定目录 `deploy-node/` 单进程单端口 | 由同一个 Node 进程同时提供静态页与 `/api`。**不要**用 `VITE_STATIC_MODE=1` 构建，否则前端固定走本机模式，榜单与 AI 不会请求服务端。配置 `QCR_KV_REST_URL` + `QCR_KV_REST_TOKEN` 后才启用云端每日榜 / 班级榜 / 课堂挑战榜持久化与 AI 缓存；同时配置 `QCR_AI_BASE_URL` + `QCR_AI_API_KEY` 后才启用模型增强。未配置 KV 或模型 Key 时仍可启动，服务端能力逐项本机降级并在界面如实标注。 |

```bash
# 静态站
VITE_STATIC_MODE=1 npm run build
# Node 服务端（单进程）
npm run build
npm start
curl -sS http://127.0.0.1:8080/api/health
curl -sS http://127.0.0.1:8080/api/ai/status
# 或使用部署包
sh build.sh
sh run.sh
```

开发服务 `npm run dev`（5173）与 `npm run preview`（4173）都是纯前端预览，没有 `/api`，不能用于 AI / 榜单验收。服务端环境变量（只列名称，值由部署方提供）：`PORT`、`HOST`、`QCR_DIST`、`QCR_DATA_DIR`、`QCR_DATA_FILE`、`QCR_STORE`、`QCR_KV_REST_URL`、`QCR_KV_REST_TOKEN`、`QCR_KV_KEY`、`QCR_TRUST_PROXY`、`QCR_AI_BASE_URL`、`QCR_AI_API_KEY`、`QCR_AI_MODEL`、`QCR_AI_VISION_MODEL`、`QCR_AI_VISION`、`QCR_AI_TIMEOUT_MS`、`QCR_AI_SESSION_LIMIT`。前端可选构建变量：`VITE_API_BASE`（跨域 API 基址）、`VITE_STATIC_MODE=1`（静态站强制本机模式，零 `/api`）。密钥只放部署配置，不写入源码、README 或日志；本地 JSON 无持久磁盘，重新部署即清空，持久化只走外部 REST KV。详见 [`DEPLOY_SERVER.md`](DEPLOY_SERVER.md) 与 [`tools/deploy-node-README.md`](tools/deploy-node-README.md)。

## 测试与质量门禁

无聚合 `npm test`，按需执行。以下为 **v4.30.2 实测（2026-12-25，数据一致性修复 · 秋收新粮不误伤苹果 · 查货文案与真实状态对齐）**：

```bash
npm run validate             # 通过：59 货 · 13 结局 · 13 成就 · 57 档案 · 16 出处 · 7 天 23 判断；dist 98 文件 / 1663 KB
npm run test:data            # 17/17 通过（59 件货映射 / 全仓引用 / 逐件处置 / 情报索引 / 苹果送检 / 季节事件不降级 / 57 档案 / 13 结局与 13 成就）
npm run test:smoke           # 255/255 通过（无头 Chrome，移动矩阵 + 大字版 / 家庭卡关键路径 + 结局分享卡）
npm run test:v431            # 10/10 通过（1440/390 查货阶段 / 点卡片原地结果 / 连续查 3 件 / 情报进结果 / 统一处置 / 整批结算）
npm run test:v430            # 12/12 通过（教师端四 Tab 换皮 / 每日一局 / 每日挑战 / 试吃关 / 账本 / 旧供货商入口清理）
npm run test:fixes           # 12/12 通过（首页版式 / 日终复盘对比度 / 打印等待与冰箱贴·大字版·家庭卡·教师报告·账本 PDF）
npm run test:v429            # 26/26 通过（六维雷达 / 店长独立页 / 拍照辅助独立页 / 大字版三卡 / 家庭卡 A5 打印）
npm run test:pages           # 39/39 通过（A 批 10 个独立页 + 能力雷达 / 店长 / 拍照辅助独立页 + 移动端无横向溢出）
npm run test:art             # 33/33 通过（59 张货品插画接入 / 真实渲染方形可见 / 缺图回退 / 移动端）
npm run test:lesson          # 27/27 通过（课堂极简三选一 / FC1 兼容映射）
npm run test:api             # 137/137 通过
npm run test:degrade         # 44/44 通过
npm run test:v410            # 19/19 通过
npm run test:v411            # 27/27 通过
npm run test:foodclass       # 28/28 通过
npm run test:family-ledger   # 24/24 通过（含 v4.29 记忆句与 A5 版式字段 1 条）
npm run test:elder           # 29/29 通过（原 28 条 + v4.29 三卡展示字段 1 条）
npm run test:depth           # 22/22 通过
npm run test:rescue          # 38/38 通过（v4.24 复核台规则 / 卡片 / 独立存储隔离）
npm run test:inspect         # 5/5 通过（v4.26 监管抽检 inspect_close 回归）
sh build.sh                  # 通过：npm ci + build + build:deploy；dist 98 文件 / 1663 KB，deploy-node 同步 122 文件 / 1,924,525 字节
npm run build:single         # 通过：dist-single/index.html 1,738.64 kB（gzip 454.27 kB）
npm run test:mock            # 30/30 通过（已适配 v4.28 批量确认流程与 v4.29 独立页）
npm run check:deploy-deps    # 通过：server → src 运行时依赖闭包
```

v4.30.2 数据一致性修复：用户反馈「打蜡苹果 / 光亮苹果查完显示毒素型」。复现确认不是货品自身设定（两者静态 `truth` 均为 `safe`），也不是查货结果索引错位（情报键 `day_index` 与货品一一对应）；根因是秋季季节事件 `autumn_rush`（新粮 · 烘干不足）只按 `truth=safe` 过滤，把任意安全货运行时改成 `toxin`，送检回执又沿用货品静态 `reason`，出现「变质 · 毒素型 + 水果打蜡是允许的保鲜手段」自相矛盾。修复：秋收事件限定只影响粮食类货品且只做安全/临界→毒素，无合适目标不触发；`spring_rain` 不再把微生物型降回临界，`summer_wrong` 只把本来安全的货改成微生物型，`winter_freeze` 无安全目标不触发；事件随机源统一用 `rnd`，每日一局同种子可复现；送检文案与检测方法随真实状态对齐；病害档案只收录 57 种真实病原；新增 `test:data` 17/17 并接入 CI。全量测试：validate 通过、simulate 可运行、data 17/17、smoke 255/255、v431 10/10、fixes 12/12、art 33/33、v430 12/12、v429 26/26、pages 39/39、lesson 27/27、mock 30/30、degrade 44/44、api 137/137；三套构建通过。详见 [`docs/releases/v4.30.2.md`](docs/releases/v4.30.2.md)。

v4.30.1 先查完再统一处置 + 首批 P0/P1 修复 + 口径确认收口：正常七日经营整张货卡可点 + 整行大按钮原地查货，查货结果（题面线索 / 便条 / 已买情报）留在卡片并带「已查」标记，可连续查完；390 查货阶段所有货卡纵向铺开不隐藏已查件；查完进入统一处置，查货结果常驻卡片、整批一次确认仍走原结算；同步修复货品图不显示、打印/PDF 不完整、日终复盘对比度与首页版式；用户确认的 15 条口径写入 `docs/01-设计规范.md`，不再留待确认。全量测试：validate 通过、simulate 可运行、v431 10/10、fixes 12/12、art 33/33、smoke 255/255、v430 12/12、v429 26/26、pages 39/39、lesson 27/27、mock 30/30、degrade 44/44；`sh build.sh`、`build:single`、`check:deploy` 通过；本机 deploy-node 巡检 health `v4.30.1`、SW `v4.30.1-sw1` 与全部路由 200。详见 [`docs/releases/v4.30.1.md`](docs/releases/v4.30.1.md)。

v4.30.0 教师端四 Tab 换皮 + 每日一局 / 每日挑战 / 试吃关 / 账本纸感 + 清理旧抽屉供货商入口：`?lesson=result` 四 Tab、标题卡印章、指标 / 表格 / 设置 / 导入 / 家庭区块统一纸底与暖纸卡，A4 打印仍只输出 `#fcReport`；每日一局与每日挑战侧栏改纸感面板，试吃关改纸感整屏，家庭反浪费账本改纸底与旋转「估算」章；移除 `home.js` 旧菜单 `hmSup` 供货商入口，保留内部数据逻辑；新增 `test:v430` 12/12 并接入 CI。全量测试：validate 通过、smoke 255/255、v430 12/12、v429 26/26、pages 39/39、art 32/32、lesson 27/27、mock 30/30、degrade 44/44；`sh build.sh` 与 `build:single` 通过；本机 deploy-node 巡检 health `v4.30.0`、SW `v4.30.0-sw1` 与页面均 200。详见 [`docs/releases/v4.30.0.md`](docs/releases/v4.30.0.md)。

v4.29.0 六维能力雷达 + 结局分享卡 + AI 店长与拍照辅助独立页 + 大字版三卡并排 + 家庭卡 A5 对齐：`game/radar.js` 从四维扩为六维（真菌毒素警觉 / 微生物风险 / 保质期与储存 / 农残与清洗 / 机械伤识别 / 标签与真伪），全部沿用真实日志与货品档案、样本 <5 如实留空，新增「能力雷达」独立页；结局页新增浅纸底 1080×1440 结局分享卡（结局名 / 评级 / 关键数据 / 六维摘要，可保存或系统分享）；AI 店长与拍照辅助从抽屉迁为独立页并保留本机规则与隐私边界；大字版 E0 改三样菜并排卡片（正文 ≥18px、点击区 ≥56px）；家庭卡落地与 A5 正反面按效果图对齐、真实题面 / 5 依据 / 5 处置 / 出处全部保留且打印不裁切。全量测试：validate 通过、art 32/32、v429 26/26、pages 39/39、lesson 27/27、smoke 255/255、mock 30/30、degrade 44/44；三套构建通过。详见 [`docs/releases/v4.29.0.md`](docs/releases/v4.29.0.md)。

v4.28.1 课堂极简三选一 + 59 张货品插画 + 视觉走查 Batch A–D：`?lesson=1` 前测 / 后测 / 七日经营改为「卖 / 加工 / 扔」三动作并保持 FC1- 兼容；所有出现货品的卡片接入 59 张 SVG 并带缺图回退；按走查报告统一全局壳、重做结局揭晓、恢复首页三卡信息行与课堂步骤、修复经营页标题对比度 / 右栏 292px / 处置按钮 3+2、成就墙 / 结局图鉴 / 病害档案 / 决策日志密度收口并补 390 验收。全量测试：validate 通过、art 32/32、pages 38/38、lesson 27/27、smoke 253/253；三套构建通过。详见 [`docs/releases/v4.28.1.md`](docs/releases/v4.28.1.md)。

v4.28.0 MVP 骨架：经营页改三张窄卡并排 + 卡内依据 / 五章 + 底部「今日确认（N/N）」一次结算（第 6 天 5 件走横向滚动轮）；新增「今日账本 · 收摊复盘」页替代原夜晚页（流水可展开复盘、结局图鉴 5×3、原夜晚叙事 / 流水 / 社会影响估算收进折叠区）；首页菜单改整页悬浮「功能总览」四组 29 项。A 批增补：纸底令牌更新为 `#FFF6E3 / #FBF7EE / #FFFDF8`（朱红、墨绿对比度 ≥5.3:1），新增 10 个独立页（成就墙 / 结局图鉴 / 致命结局特页 / 规则手册 / 专项训练 / 诊断教练 / 科普依据 / 病害档案含详情 / 决策日志 / 市场行情），原 9 个施工中入口全部转正；`test:mock` 已适配批量确认流程。全量测试保持全绿（smoke 253/253、pages 34/34、mock 30/30、foodclass 16/16、rescue 38/38、depth 22/22、family-ledger 23/23、elder 28/28、v410 19/19、v411 27/27、inspect 5/5、api 137/137、degrade 44/44）；截图与线上验证见 [`docs/releases/v4.28.md`](docs/releases/v4.28.md)。

v4.27.0 重排首页与经营页骨架：首页三块招牌并列、更多玩法默认收起；经营页桌面三格货架 + 底部五章 + 右侧情报，手机同一 DOM 断点切单件大货卡 + 3+2 五章（≥64px）+ 顶部进度条；HUD 三张小票与 +N 浮字沿用既有机制。全量测试保持全绿（smoke 253/253、foodclass 16/16、rescue 38/38、depth 22/22、family-ledger 23/23、elder 28/28、v410 19/19、v411 27/27、inspect 5/5、api 137/137、degrade 44/44）；截图与线上验证见 [`docs/releases/v4.27.md`](docs/releases/v4.27.md)。

v4.26.0 新增 `tools/test-inspect.js`（5/5）：验证清晨抽检读取上一日已结算错误售出记录后 `inspect_close` 可达、无错误售出只罚款、旧存档回退 `S.log`、更早记录不追查封店、未抽中不改变概率结构。全量测试保持全绿（smoke 253/253、foodclass 16/16、rescue 38/38、depth 22/22、family-ledger 23/23、elder 28/28、v410 19/19、v411 27/27、api 137/137、degrade 44/44、mock 30/30）；无障碍 axe 14 个页面状态 0 violations；性能 B1/B2/B3 详见 [`docs/releases/v4.26.md`](docs/releases/v4.26.md)。

v4.25.0 追加 `tools/test-elder.js` 6 条断言（原 22 条不变，共 28/28）：两个额外场景 5 依据 / 5 处置反馈齐全、隔夜米饭 `date/touch` 站得住且 `mold` 不站得住、变色花生 `mold/smell` 站得住且 `cut` 不站得住、两袋 `discard` 为「合适」而 `process` 不是、额外场景文案不含分数 / 排名 / 经营数值。家庭卡与大字版 smoke 关键路径保持全绿（253/253）。

v4.24.0 新增 `tools/test-rescue.js`（38/38）：三场景与枚举、危险一票否决优先、unknown / trim_then_eat / can_eat、discard 依据分支（R-02 木耳久泡 / R-02b 霉斑与异味红线 / R-01 通用高风险）、BYOK 自定义图默认不确定、模型字段过滤、卡片文案、独立存储 `qcr_rescue_v1`（不存 Key / 照片、不碰既有 `qcr_*` 键）。smoke 新增 11 条 v4.24 断言（首页复核入口、三场景、气味不确定、打印根、存储隔离、打印只一张卡、复制不含 Key、自定义图默认不确定、键盘可达、375 无横向滚动等）。

v4.23.3 新增最小自动化测试合计 **83/83**：`tools/test-foodclass.js`（16）、`tools/test-family-ledger.js`（23）、`tools/test-elder.js`（22）、`tools/test-depth.js`（22）；详见 [`docs/releases/v4.23.3.md`](docs/releases/v4.23.3.md)。

v4.14–v4.22 历史专项与回归记录：v4.22 专项 96/96、纯逻辑 8/8；v4.21.1 回归 66/66；v4.19 代码基线（`f5f3876`）专项与回归（课堂 UI 138、课堂纯逻辑 32、家庭卡 UI 0 失败 / 纯逻辑 40、v4.14 UI 139、v4.16 布局 111、v4.17 修复 45、v4.18 教师报告 34、v4.19 可访问性 58 + 34）；v4.20 为纯文档发布。以上为历史记录，未入库脚本不作为当前 CI 门禁。

其余质量脚本按需执行：

```bash
npm run check:content # 通过：货品字段 / 场景 / 来源 / 货单引用
npm run simulate      # 通过：9 种策略 × 每策略 400 局（共 3600 局）平衡模拟（固定种子，可 --legacy 对照）
npm run test:mock     # 30/30 通过（本地 mock OpenAI 兼容服务 + mock KV + 浏览器 AI 路径）
npm run eval:coach    # 31/31 通过（引用准确率 18/18、拒答正确率 13/13、编造来源 0）
```

构建产物（v4.30.2 实测，详见 docs/releases/v4.30.2.md）：`dist/` 由 `sh build.sh` 产出（98 文件 / 1,702,515 字节 ≈ 1662.6 KB）；`dist-single/index.html` 1,738.64 kB（gzip 454.27 kB）；`deploy-node/` 已重建（同步 122 文件 / 1,924,525 字节 + 可执行 `run.sh`，合计 123 文件 / 1,925,334 字节），运行时 `src` 模块由 `server/` 相对 import 递归收集。

CI（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在 push / PR 时执行模块语法检查、`check:deploy-deps`、`validate`、`simulate`、`test:data` / `test:v410` / `test:v411` / `test:foodclass` / `test:family-ledger` / `test:elder` / `test:depth` / `test:rescue`、`build`、`test:api`、`test:degrade`、`test:smoke`、`test:pages`、`test:v429`、`test:v430`、`test:fixes`、`test:v431`、部署体积约束（`dist/` ≤99 文件 / ≤50 MiB）、`build:single` 以及 manifest / Service Worker / 单文件内联检查。

## 目录结构

```text
.
├── index.html                 Vite 入口
├── src/
│   ├── main.js                启动、路由、Service Worker 注册、分享链接入口
│   ├── config.js              版本号（读 package.json）
│   ├── game/                  纯逻辑：session / rules / pricing / market / seed / share / ending /
│   │                          knowledge / photo / review / radar / manager / ai-intel / challenge /
│   │                          impact / trial / foodclass / family / ledger / training / v410 / v411 …
│   ├── ui/                    视图：home / hero / game / ending / posters / trial / foodclass /
│   │                          lesson-guide / family / ledger / elder / coach / manager / challenge / classboard /
│   │                          impact / drawers / scenes / ai-usage-ui …
│   ├── data/                  静态数据：items.json、sources、endings、days、notes、achievements、
│   │                          trial、foodclass、family、elder、changelog …
│   ├── services/              storage / api / ai-usage / pwa / sound
│   └── styles/                CSS tokens 与各版本样式（index.css 汇总，含 v44–v412 与 v413–v4232）
├── server/                    Node 服务端（零第三方运行时依赖）：index / app / store / validate /
│                              ai / ai-prompts / ai-cache / challenge-board
├── public/                    manifest.webmanifest、sw.js、icons/、art/scenes/（10 张增强场景 SVG）
├── tools/                     质量与构建工具：validate / simulate / check-content / smoke / test-api /
│                              test-degrade / test-mock-ai / test-v410 / test-v411 /
│                              test-foodclass / test-family-ledger / test-elder / test-depth / test-rescue /
│                              eval-coach / build-deploy-node / gen_scenes / render_assets / editor.html /
│                              deploy-node-README.md
├── art/                       素材源文件：icon.html / poster.html / pwa-icon.html、architecture.mmd/.svg
├── build.sh / run.sh          FunctionWeb 构建与启动脚本（固定输出 deploy-node/，单进程单端口）
├── docs/screenshots/          界面截图（10 张；源码 ZIP 不打包）
├── docs/releases/             发布记录：v4.13 · v4.14 · v4.15 · v4.16 · v4.17 · v4.18 · v4.19 · v4.20 ·
│                              v4.21 · v4.21.1 · v4.22 · v4.23 · v4.23.1 · v4.23.2 · v4.23.3 · v4.24 · v4.25 · v4.26 · v4.27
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
- [`SUBMISSION_KIT.md`](SUBMISSION_KIT.md)：提交素材清单（v4.25.0：入口、素材占位、版本说明与 v4.13→v4.25.0 迭代简表）
- [`docs/releases/v4.30.2.md`](docs/releases/v4.30.2.md)：v4.30.2 数据一致性修复 / 秋收新粮不误伤苹果 / 查货文案与真实状态对齐记录（含线上部署与自检）
- [`docs/releases/v4.30.1.md`](docs/releases/v4.30.1.md)：v4.30.1 先查完再统一处置 / 首批 P0/P1 修复 / 口径确认收口记录（含线上部署与自检）
- [`docs/releases/v4.30.0.md`](docs/releases/v4.30.0.md)：v4.30.0 教师端四 Tab 换皮 / 每日·挑战·试吃·账本纸感 / 清理旧供货商入口记录
- [`docs/releases/v4.29.0.md`](docs/releases/v4.29.0.md)：v4.29.0 六维能力雷达 / 结局分享卡 / AI 店长与拍照辅助独立页 / 大字版三卡 / 家庭卡 A5 对齐记录（含线上部署与自检）
- [`docs/releases/v4.28.1.md`](docs/releases/v4.28.1.md)：v4.28.1 课堂极简三选一 / 59 张货品插画 / 视觉走查 Batch A–D 记录
- [`docs/releases/v4.28.md`](docs/releases/v4.28.md)：v4.28.0 MVP 骨架 + A 批记录（三卡一次确认、收摊复盘页、功能总览页、10 个独立页、测试选择器调整、截图与线上验证）
- [`docs/releases/v4.27.md`](docs/releases/v4.27.md)：v4.27.0 首页与经营页骨架重排记录（效果图对齐、测试选择器调整、截图与线上验证）
- [`docs/releases/v4.25.md`](docs/releases/v4.25.md)：v4.25.0 家庭卡与大字版记录（插画、结果页出口、三袋菜、白底修复、测试与产物哈希）
- [`docs/releases/v4.24.md`](docs/releases/v4.24.md)：v4.24.0 复核台记录（三场景、规则顺序、存放隔离、测试与产物哈希）
- [`docs/releases/v4.23.3.md`](docs/releases/v4.23.3.md)：v4.23.3 收口版记录（版本统一、5 条遗留结论、新增测试、M6 修复、产物哈希）
- [`docs/releases/v4.23.md`](docs/releases/v4.23.md) / [`v4.23.1.md`](docs/releases/v4.23.1.md) / [`v4.23.2.md`](docs/releases/v4.23.2.md)：v4.23 深度版与两次修复记录（五步解析、误区地图、6 项判断力、移动端折叠）
- [`docs/releases/v4.22.md`](docs/releases/v4.22.md)：v4.22 发布记录（家庭反浪费账本 X/Y/Z 与空态、社区/老年大字版与冰箱贴、A5 打印与 1080×1350 分享卡、无障碍实测、验证与完整 bundle）
- [`docs/releases/v4.21.1.md`](docs/releases/v4.21.1.md)：v4.21.1 修复记录（结局页 1024–1279 单列防重叠、首页首屏收口、320 顶栏与菜单细节、抽屉焦点归还、完整 bundle）
- [`docs/releases/v4.21.md`](docs/releases/v4.21.md)：v4.21 功能发布记录（首页「一屏一件事」、菜单四组重构、结局页双栏滚动条修复）
- [`docs/releases/v4.20.md`](docs/releases/v4.20.md)：v4.20 最终发布记录（含 v4.13–v4.19 历史记录同目录）
- [`UPDATE_v4.5.md`](UPDATE_v4.5.md) / [`ACCEPTANCE_v4.5.md`](ACCEPTANCE_v4.5.md)：v4.5 历史更新与验收记录
- [`src/data/changelog.js`](src/data/changelog.js)：应用内完整版本日志
- [`.env.example`](.env.example)：环境变量名与说明（无真实值）

## 隐私与免责声明

- 单机进度存 `localStorage`（如 `qcr_save_v3`、`qcr_daily`、`qcr_challenge_v48`、`qcr_ach`、`qcr_class`、`qcr_train`、`qcr_ai_intel_on`、`qcr_trial_done` 等）；课堂版使用 `qcr_foodclass_v1` / `qcr_foodclass_run_v1`，家庭卡使用 `qcr_familycard_v1` / `qcr_familycard_run_v1`，均与正式存档隔离；无账号、无登录、无第三方统计脚本。
- 家庭反浪费账本只读本机当前 / 最近一局日志（`qcr_save_v3` / `qcr_history`），不写回、不清空、不上传；大字版复用既有 `qcr_trial_done`（v4.23.3 起该键可保存当次依据 / 处置以派生 M6，旧值 `"1"` 仍兼容），不新增偏好或账号存储。两者均不调用 `/api` 或 AI，分享卡、打印卡与复制文案都在浏览器本地生成。
- v4.24 复核台只写独立键 `qcr_rescue_v1`（保存当前复核进度与最后一张卡的非敏感配置），不保存 API Key、照片 dataURL，不读写任何既有 `qcr_*` 键；BYOK 的 Key 与照片只在当前页面内存，关闭或刷新即丢弃。
- v4.25 大字版新增的隔夜米饭、变色花生两袋菜只在当次浏览里练习，不写任何新存储键；第 1 袋苹果仍只写既有 `qcr_trial_done`。家庭卡仍只读写 `qcr_familycard_run_v1` / `qcr_familycard_v1`，落地页不再向用户展示键名。
- 课堂版 `?lesson=1`、教师端 `?lesson=result` 与家庭卡 `?family=1` / `?family=print` 全程零 `/api`、不调用 AI：学生以匿名编号出现，不收集姓名、手机号或学校，教师端只汇总本机已导入的匿名回执；教师报告声明「数据只存本机、匿名、不排名」，不报告 p 值、不称因果。
- 服务端只在启用时保存昵称、每日榜 / 挑战榜成绩、班级码与教师密钥哈希，不保存真实姓名、手机号、学校、设备标识或图片；教师密钥服务端只存 SHA-256。未配置外部 REST KV 时本地 JSON 仅当前实例有效、重新部署即清空，界面不声称已持久化。
- 配置模型后，只有用户主动提问、点击视觉识别或进入日终复盘时才把页面可见信息 / 图片转发给所配置的 OpenAI 兼容服务商；服务端按白名单裁剪，不发送隐藏真实状态、结局表与成就条件；图片不落盘、不写日志。模型回答与复盘缓存按接口约定处理（配置 KV 时写 KV，否则仅进程内存）。
- 拍照辅助用于外观候选匹配与风险点提示，**不是疾病诊断**；教练、店长、复盘与故事结论都**不构成食用建议**，也不给出「能不能吃」的绝对结论。详见 [`PRIVACY_v4.4.md`](PRIVACY_v4.4.md) 与 [`AI_RUNBOOK.md`](AI_RUNBOOK.md)。
