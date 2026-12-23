# 架构说明 · v3.0 起（v4.3 增补可选服务端、课堂与每日榜；v4.4 增补检索教练与拍照辅助；v4.6 增补 AI 店长与日终复盘；v4.6.1 按 FunctionWeb 单进程单端口与外部 REST KV 说明部署；v4.7–v4.12 增补 AI 情报、每日挑战与班级异步榜、AI 使用可见、退货成本与过夜方向、证据链与社会影响账单、移动端排版专项）

> 七日菜店 v3.0 从「单文件 + 内联 IIFE」迁到 **Vite + ES 模块分层**。
> 目标只有一个：可扩展 —— 以后加内容、加服务端、加新界面，都不用再动一个 3600 行的 HTML。
> **玩法数值、视觉、键位、存档结构未变**（`qcr_save_v3` 等键名原样保留）。

---

## 1. 目录职责

```
index.html                 根目录只留挂载点 <div id="app"> 与 <script type="module" src="/src/main.js">
server/                    v4.3 可选服务端（单进程、单端口、零运行时依赖）
  index.js                 入口：环境变量 → createStore → createApp → 监听
  app.js                   /api 路由 + dist 静态托管（SPA 回退 / MIME / 缓存 / 路径越界）
  store.js                 FileStore（原子写）/ KvStore（REST）/ MemoryStore
  validate.js              UTC+8 日期、FNV 种子、昵称 / 成绩 / 班级码边界校验
  ai.js                    v4.4 OpenAI 兼容适配：密钥只在服务端，status() 不返回密钥
  ai-prompts.js            v4.4 检索片段提示词、引用清洗、绝对结论拦截、视觉结果清洗；v4.6 店长 / 复盘上下文白名单与输出护栏
  ai-cache.js              v4.8 店长 / 复盘缓存：当天 + 局面摘要 + 归一化问题；KV TTL 24h 或进程内存
  challenge-board.js       v4.8 每日挑战 / 班级异步榜多键 REST KV（按日期分键，保留 14 天）
src/
  main.js                  入口：装配 ui、注入 hooks、注册全局事件与 Service Worker、首屏渲染
  config.js                版本号 VERSION
  styles/
    index.css              样式入口（层序声明 + @import 顺序 = 覆盖顺序）
    tokens.css             v3.1 设计令牌：色板 / 字体栈 / 8pt 间距 / 圆角 / 阴影 / 纸纹；同时映射成 Tailwind @theme
    base.css               基础样式（原 index.html 内联 <style> 原样迁出）
    ui-v25.css / ui-v26.css  v2.5 / v2.6 的增量样式（首页菜单、同屏处置、任务卡、即时反馈）
    v31.css                v3.1 视觉层（首页 / 对局 / 顶栏 / 菜单抽屉）
    v32.css                v3.2 视觉层（结局页 / 档案 / 成就 / 依据 / 分享图预览）
    v33.css                v3.3 动效层（时长/缓动令牌、入场、按压、暗角颗粒、reduced-motion 总闸）
    v40.css                v4.0 视觉层（整屏主视觉 / 纸签 / 木牌 / 4:3 标本卡 / 细线排版）
    v41.css                v4.1 模块层（入口条 / 小报 / 行情 / 供货商 / 档案馆 / 训练 / 诊断 / 每日一局）
    v42.css                v4.2 增量（能力雷达 / 分享提示 / 供货商头像 / 便条署名）
    v43.css                v4.3 增量（每日榜 / 课堂模式面板）
    v44.css / v45.css / v452.css / v460.css / v470.css / v480.css / v490.css / v411.css / v412.css
                           v4.4–v4.12 增量（教练 / 拍照 / 店长 / 复盘 / AI 情报 / 挑战榜 / 证据链 / 移动端排版等）
  data/                    纯数据（无 DOM、无副作用，可被工具与测试直接读取）
    items.json             59 份货品数据（v4.2 起外置；字段 / 场景 / 来源由构建门禁校验）
    items.js               读取 items.json + 五档状态中文标签（唯一出口）
    days.js                7 天货单、每日货量、四季 POOL
    copy.js                季节、季节事件、供货商（含口吻台词）、规则手册文案、成就提示、复盘文案
    scenes.js              58 个场景 key 的内联 SVG + 外置图映射 SCENE_ART（10 张外置场景图）
    endings.js             13 个结局
    achievements.js        13 条成就
    sources.js             16 条科普出处 + 证据等级 + 病害深度档案 DEPTH
    changelog.js           更新日志
  game/                    规则与对局状态机（不碰 DOM、不碰 fetch、不碰 localStorage）
    state.js               唯一可变状态 S + setS()
    random.js              pick / say / shuffle
    rules.js               判定结果、品质衰减、属性夹取、动作文案
    pricing.js             季节系数、售价、供货商说谎概率、抽检风险
    season.js              季节切换、季节事件
    ending.js              结局判定（纯函数，输入状态输出结局 id）
    review.js              复盘建议；v4.11 处置 / 依据准确率与「蒙对」统计
    manager.js             v4.5.2/v4.6 AI 店长本地规则、日终复盘、页面可见上下文裁剪
    ai-intel.js            v4.7 AI 情报第 4 渠道（状态区间 / 风险 / 可信度；本地概率模拟）
    ai-intel-settings.js   v4.7 AI 情报开关（默认关闭，存 qcr_ai_intel_on）
    challenge.js           v4.8 每日挑战：日期确定性 5 题短局，成绩存 qcr_challenge_v48
    impact.js              v4.11 社会影响账单：浪费 / 退货 / 事故 / 重量 / 碳排估算
    radar.js               v4.2 能力雷达：识别/储存/来源/风险四项公式与样本门槛
    share.js               v4.2 分享链接：日期种子、校验码、按种子定季节
    achievements.js        成就条件表与判定
    progress.js            图鉴 / 病害档案 / 历史战绩（经存储适配器读写）
    log.js                 决策日志的结构、文本与导出格式
    session.js             开局、每日流程、情报购买、处置结算、夜晚结算、存档 save/load/wipe
    hooks.js               反向通道：route / toast / shake（由 main.js 注入）
    daily.js               v4.1 每日一局记录、emoji 网格、分享文本；v4.3 错判明细 resultDetail
    online.js              v4.3 昵称、班级身份、提交载荷与错误文案（localStorage 小状态）
    knowledge.js           v4.4 检索索引：sources / items / dossiers / endings；回答与引用校验
    photo.js               v4.4 症状 → 风险点 → 建议依据（不判断能不能吃）
  services/                外部世界：存储、网络、音频、PWA
    storage.js             Storage 接口 + LocalAdapter + MemoryAdapter + STORAGE_VERSION + migrate
    api.js                 真实接口：health / 每日榜 / 课堂模式 / 挑战与班级异步榜 / AI 状态、教练、店长、复盘与视觉（同源 /api，带超时与 ApiError）
    ai-usage.js            v4.9 会话 ID 与 AI 使用计数（模式 / 模型名 / 已用次数 / 缓存命中）
    sound.js               v4.2 WebAudio 合成（环境底噪/开箱/切菜/纸签/结算）+ 手势解锁 + 静音持久化
    pwa.js                 安装引导
  ui/                      渲染与事件（v4.0 hero.js / icons.js；v4.1 modules.js 八个模块抽屉；v4.2 avatars / qr / radar；v4.3 community.js 榜单与课堂；v4.4 coach.js 教练与拍照）
    dom.js                 app 挂载点、esc、下载、抖动
    router.js              按状态分发到各屏
    home.js                首页（任务卡、季节选择、左侧菜单、结局图鉴）
    game.js                对局屏（货品、情报、处置、结果、早晨、夜晚、回放）
    ending.js              结局屏（总结、复盘、判断路径、能力雷达、图鉴、分享）
    drawers.js             抽屉系统（成就、档案、科普依据、更新日志、决策日志、结局详情）
    hud.js                 顶部状态条、数值动画、新手提示、规则汇总
    scenes.js              场景图渲染（外置 SVG + 内联兜底）与预热
    source-meta.js         来源等级映射与来源条
    posters.js             分享图 / 复盘图 / 周报（Canvas，右下角本地二维码）
    modules.js             v4.1 八个模块面板（v4.2 每日一局带分享链接）
    avatars.js             v4.2 供货商 SVG 头像
    qr.js                  v4.2 本地二维码编码器（字节模式 / L / v1–5 / 掩码 0）
    radar.js               v4.2 能力雷达的 SVG 与 Canvas 呈现
public/                    构建时原样拷到 dist 根目录
  manifest.webmanifest  sw.js  icons/  art/scenes/
tools/
  check-content.js          v4.2 构建门禁：字段 / 场景 / 来源 / 货单引用
  editor.html              v4.2 本地货品编辑器（载入 items.json、校验、导出）
  validate.js              数据一致性 + 架构守卫 + 产物约束
  simulate.js              6 策略 × 10 局平衡模拟（直接 import 数据模块）
  gen_scenes.js            由 SCENES 生成 public/art/scenes/*.svg
```

## 2. 模块边界

```
data/  ←  game/  ←  ui/  ←  main.js
             ↑
        services/（storage / api / sound / pwa）
```

硬规则（`tools/validate.js` 会检查）：

1. **`game/` 不碰 DOM、不 fetch、不直接读写 localStorage。** 需要界面反馈时调用 `game/hooks.js`；
   存档一律走 `services/storage.js` 的适配器。
2. **`data/` 不 import 任何模块**，只有常量与纯数据表，工具脚本可以放心 `import`。
3. **`ui/` 单向依赖 `game/` 与 `data/`**，不反向被依赖。
4. **`services/api.js` 是唯一的网络出口**，`game/` 与 `ui/` 都不直接 `fetch`。

`game/hooks.js` 是唯一的反向通道：

```js
export const hooks = { route(){}, toast(){}, shake(){} };
// main.js 启动时注入
hooks.route = route;            // 跳转/重渲染
hooks.toast = showAchieveToast; // 成就弹窗
hooks.shake = (sel, key) => shakeEl(document.querySelector(sel), key);
```

同步调用，行为与 v2.7 完全一致；解耦后 `game/` 才能被 Node 脚本（simulate / 以后的服务端判题）直接复用。

## 3. Storage 接口

`src/services/storage.js`

```ts
interface StorageLike {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

class LocalAdapter implements StorageLike { /* localStorage，带 try/catch */ }
class MemoryAdapter implements StorageLike { /* 隐私模式/SSR 兜底，接口一致 */ }

export const STORAGE_VERSION = 4;
export const storage = createStorage();       // 优先 LocalAdapter，不可用时退回 MemoryAdapter
export function getJSON(key, fallback)
export function setJSON(key, value)
export function getRaw(key) / setRaw(key, value) / removeKey(key)
export function migrate(raw)                  // schemaVersion 迁移入口
export const MIGRATIONS = {
  2: data => ({ ...data, __v: 3 }),
  3: data => ({ ...data, __v: 4, mode, seed, dateKey, priceHistory, notice })
};
```

**键名与数据结构保持 v2.x 兼容**：

| 键 | 内容 | 说明 |
|---|---|---|
| `qcr_save_v3` | 当前对局 | 正式存档键名不变；`__v` 升到 4，v4.11 起含依据字段，旧存档缺字段时按未记录处理 |
| `qcr_ach` / `qcr_ach_per` | 已解锁成就 / 跨局计数 | 不变 |
| `qcr_endings` | 结局图鉴 | 不变 |
| `qcr_dossier` | 病害档案 | 不变 |
| `qcr_history` | 历史战绩 | 不变 |
| `qcr_mute` / `qcr_guide` | 静音、新手提示 | 不变 |
| `qcr_daily` / `qcr_challenge_v48` | 每日一局 / 每日挑战记录 | v4.8 挑战独立存储，不写 `qcr_save_v3` |
| `qcr_class` / `qcr_nick` / `qcr_suppliers` / `qcr_train` | 班级身份 / 昵称 / 供货商履约 / 训练记录 | 均只存本机 |
| `qcr_ai_intel_on` / `qcr_ai_entry_hidden` / `qcr_ai_session` | AI 情报开关 / 店长入口开关 / 本次会话 ID | v4.7 / v4.9 |

迁移骨架：`migrate()` 读 `__v`（缺省视为 2），逐级跑 `MIGRATIONS[n]`，写入前由 `save()` 打上最新 `__v`。
v3.0 的 2→3 只补版本号；v4.1 的 3→4 只新增 `mode / seed / dateKey / priceHistory / notice`，旧档可直接续玩。

## 4. API 接口

### 前端服务层（`src/services/api.js`）

```ts
class ApiError extends Error { code; status }
isRemoteEnabled(): boolean          // 只要配了 API 地址（默认同源 /api）就为 true
health(force?): Promise<{ online, persistent, storage, dateKey, seed }>

api.dailyBoard(date, nickname)      // GET  /api/daily
api.submitDaily(payload)            // POST /api/daily/submit
api.challengeBoard(date, nickname, code) // GET  /api/challenge/board
api.submitChallenge(payload)        // POST /api/challenge/submit
api.createChallengeClass(name)      // POST /api/challenge/class
api.joinChallengeClass(code, nickname)   // POST /api/challenge/class/join
api.challengeClassBoard(code, date, nickname) // GET /api/challenge/class/board
api.createClass(name)               // POST /api/class
api.joinClass(code, nickname)       // POST /api/class/join
api.classStats(code, teacherKey)    // GET  /api/class/stats（x-teacher-key）
api.finishClass(code, teacherKey)   // POST /api/class/finish
api.deleteClass(code, teacherKey)   // DELETE /api/class
aiStatus(force?)                    // GET  /api/ai/status
api.coach(question, log)            // POST /api/coach（未配置时 503 → 本地）
api.manager(question, context, meta) // POST /api/manager（AI 店长；未配置时 503 → 本地规则）
api.review(payload)                 // POST /api/review（日终复盘；未配置时 503 → 本地复盘）
api.vision(imageDataUrl)            // POST /api/vision（未配置时 503 → 手选）
```

- `health()` 失败不抛异常，返回 `online:false`，前端据此显示「本期榜单仅本机」。
- 所有请求带超时（2.5–8s），失败统一抛 `ApiError(code)`，由 `ui/community.js` 翻成人话。
- `ui/community.js` 只依赖这一层，不直接 `fetch`；`game/online.js` 管昵称、班级身份与提交载荷。

### 服务端（`server/`，v4.3 新增，可选）

```
server/index.js    读环境变量 → createStore → http.createServer(createApp) → 监听
server/app.js      /api 路由 + dist 静态托管；createApp() 返回标准 (req,res) handler
server/store.js    FileStore（原子写）/ KvStore（REST，含多键读写）/ MemoryStore
server/validate.js 日期（UTC+8）、FNV 种子、昵称、成绩、班级码 / 挑战成绩校验
server/ai.js / ai-prompts.js  OpenAI 兼容调用、引用清洗、店长 / 复盘上下文白名单与护栏
server/ai-cache.js / challenge-board.js  店长 / 复盘缓存；每日挑战与班级异步榜多键存储
```

- 单进程、单端口、零运行时依赖；静态与 API 同源，无 CORS。
- 存储：本地 JSON 文件（临时文件 → fsync → rename）默认，但 FunctionWeb 无持久磁盘、重新部署即清空，`/api/health` 标 `storage:"file", persistent:false`；持久化只走外部 REST KV（`QCR_KV_REST_URL` / `QCR_KV_REST_TOKEN`），配置后 `storage:"kv", persistent:true`；内存兜底同样 `persistent:false`。v4.8 的每日挑战榜、班级榜与 AI 缓存复用同一 REST KV，但使用按日期 / 班级 / 缓存键拆分的独立键（保留 14 天 / 24 小时）。
- 教师密钥服务端只存 SHA-256；不存 IP、真实姓名、手机号或学校。
- 不部署服务端时 `dist/` 仍完整可玩；`public/sw.js` 跳过 `/api/`，榜单不被离线缓存。
- 接口细节见 `API.md`，部署见 `DEPLOY_SERVER.md`。

### AI 与检索（v4.4 起，v4.6–v4.9 扩展）

```
src/game/knowledge.js   检索 sources / items / dossiers / endings；引用只认 S1–S16
src/game/photo.js       症状 → 风险点；不判断能不能吃
src/game/manager.js     AI 店长本地规则、日终复盘、页面可见上下文裁剪（v4.6）
src/game/ai-intel.js    AI 情报第 4 渠道（本地概率模拟，不调用模型；v4.7）
src/ui/coach.js         教练面板（本地 → AI 增强）+ 拍照辅助（视觉候选 → 用户确认）
src/ui/manager.js       AI 店长与日终复盘界面（模型可用时请求 /api/manager、/api/review）
server/ai.js            OpenAI 兼容调用；密钥只在服务端
server/ai-prompts.js    检索片段提示词；引用逐条校验；绝对结论拦截；视觉未知货品过滤；店长 / 复盘护栏
server/ai-cache.js      店长 / 复盘缓存：当天 + 局面 + 归一化问题（KV TTL 24h / 内存）
```

- 链路：本地检索 → 命中安全护栏则就地拒答 → 配了模型才发给服务端 → 服务端再检索并清洗引用 → 前端展示。
- 引用校验：编号必须在 `SOURCES` 内，片段必须是该来源原文子串；否则丢弃并计数。
- 店长 / 复盘：只接收页面可见信息（按白名单裁剪，不含隐藏真实状态、结局表与成就条件）；未配置返回 503，模型失败 / 超时 / 越界回退本地；缓存不重复调用模型。
- AI 情报（v4.7）：设置中默认关闭；开启后给出状态区间、风险提示与可信度，误判率常量默认 0.2，每局上限 2 次；完全本地模拟，不调用模型。
- 图片：前端 FileReader → data URL → `/api/vision` 内存转发；不落盘、不写日志；失败按超时 / 429 / 5xx 分类提示并回退手动选择。
- 降级：没有 `/api` 或没有 key 时，教练走本地、拍照走手动、店长与复盘保持本地规则，主流程不受影响。
- 使用可见（v4.9）：`/api/ai/status` 与各 AI 面板显示模式、模型名、会话已用 / 上限（默认 40，可用 `QCR_AI_SESSION_LIMIT` 调整）与缓存命中；失败请求计入，缓存命中不计入。
- 评测：`tools/eval-coach.js` 31 题，结果写入 `EVAL_v4.4.md`。

### 以后扩展的接入点

1. 换存储：实现 `server/store.js` 的 `read()` / `mutate()` 两个方法即可（多实例需带事务的 Redis）。
2. 换前端宿主：设 `VITE_API_BASE` 指向独立服务，静态站点与 API 可以分开部署。
3. 判题下沉：`game/rules.js`、`game/pricing.js`、`game/ending.js` 都是纯函数，可原样搬到 Node 复核提交，
   避免只靠前端算分。
4. 诊断接模型：`game/coach.js` 已留 `{ id, label, needsKey, run(log) }` 适配接口，AI 批次替换实现即可。

## 5. 从 v2.7 迁到 v3.0 做了什么（迁移步骤）

1. 抽离内联 `<style>` → `src/styles/base.css`，外置 `ui-v25.css` / `ui-v26.css` 并入 `src/styles/`，用 `index.css` 按原顺序 `@import`。
2. 按「顶层声明」机械搬移 3600 行 IIFE：数据 → `data/`，规则与流程 → `game/`，渲染与事件 → `ui/`，音效/存储/安装 → `services/`。
   搬移保持函数体逐字不变，只补 `import` / `export`。
3. `let S` 改为 `game/state.js` 的唯一可变绑定，写入统一走 `setS()`。
4. 三处 `game → ui` 调用改成 `hooks`，其余 UI 依赖保持单向 `ui → game`。
5. `localStorage.*` 全部换成 `storage.*` 适配器；`save/load/wipe` 迁到 `session.js`（领域逻辑），存储层只管键值与迁移。
6. 构建：Vite + `manualChunks`（data / core / ui）；`public/` 放 manifest、sw、icons、art。
7. 工具：`validate.js`、`simulate.js` 改为 `import` 模块；`build_single.js` / `build_netlify.js` 删除，由 Vite 与
   `vite-plugin-singlefile` 取代。

> 补回遗漏的守卫：搬运时漏掉的 `lastLogEntry` / `nextLabel` 已恢复；`validate.js` 增加架构守卫防止再次漂移。

## 6. 构建与部署

```bash
npm ci                 # 安装 vite / vite-plugin-singlefile / tailwindcss / @tailwindcss/vite / daisyui
npm run dev            # 开发：http://127.0.0.1:5173
npm run build          # 多文件构建 → dist/（PWA 用这个）
npm run preview        # 仅 Vite 纯静态预览：http://127.0.0.1:4173（没有 /api，不能用于 AI 验收）
npm run build:single   # 单文件构建 → dist-single/index.html
npm run validate       # 数据 + 架构 + 产物约束校验
npm run simulate       # 平衡模拟
npm run test:smoke     # 231 项无头冒烟：首页 / 五处置 / 依据 chips / 抽屉 / 设备矩阵 / 控制台（需本机 Chrome）
sh build.sh            # v4.23.3 FunctionWeb 构建：输出固定目录 deploy-node/（结尾断言入口 / 静态 index / 服务端入口）
sh run.sh              # v4.23.3 FunctionWeb 启动：单进程单端口（HOST=0.0.0.0，PORT 默认 8080，exec node）
npm start              # 本地开发：单进程同时托管 dist 与 /api（默认 8080）
npm run test:api       # 137 项 API 测试（班级 / 榜单 / 挑战榜 / 校验 / 限流 / AI 护栏 / 会话计数 / 缓存 / 外部 REST KV）
npm run test:degrade   # 44 项断 API 降级测试（静态站仍可玩）
npm run test:mock      # 30 项本地 mock OpenAI 兼容服务 + 浏览器 AI 路径
npm run test:v410      # 19 项退货成本与过夜方向回归
npm run test:v411      # 27 项证据链与社会影响账单回归
npm run eval:coach     # 31 题教练评测（引用 / 拒答 / 编造）
node tools/gen_scenes.js   # 重新生成 public/art/scenes/*.svg
```

`dist/` 结构（部署插件的硬性限制：**文件数 ≤99、总量 ≤50 MiB**）：

```
dist/
  index.html
  manifest.webmanifest
  sw.js
  icons/            4 个
  art/scenes/       10 个 SVG
  assets/           1 个 CSS + 5 个 JS（data / core / ui / 入口 / 预加载）
```

`manualChunks` 故意只切三刀：`data`、`core`（game+services）、`ui`，**不按文件拆碎片**。
当前 22 个文件、752,129 字节（约 734 KB，远低于上限）。

### 样式层与层叠顺序（v3.1 起）

```css
@layer theme, base, components, utilities;   /* Tailwind 层 */
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities);   /* 故意不引 preflight */
@import "./tokens.css";        /* 令牌：留在层外，变量永远最强 */
@import "./base.css";          /* 以下四个都在层外，导入顺序 = 覆盖顺序 */
@import "./ui-v25.css";
@import "./ui-v26.css";
@import "./v31.css";           /* v3.1 视觉层 */
@import "./v32.css";           /* v3.2 视觉层 */
@import "./v33.css";           /* v3.3 动效层 */
@import "./v40.css";           /* v4.0 画册 / 标本风 */
@import "./v41.css";           /* v4.1 模块层 */
@import "./v42.css";           /* v4.2 增量 */
@import "./v43.css";           /* v4.3 每日榜 / 课堂模式 */
@import "./v44.css";           /* v4.4 教练 / 拍照 */
@import "./v45.css";           /* v4.5 桌面首页构图 */
@import "./v452.css";          /* v4.5.2 AI 店长与日终复盘 */
@import "./v460.css";          /* v4.6 模型对比 / 状态 */
@import "./v470.css";          /* v4.7 AI 情报 */
@import "./v480.css";          /* v4.8 每日挑战 / 班级榜 */
@import "./v490.css";          /* v4.9 AI 使用可见 */
@import "./v411.css";          /* v4.11 证据链 / 社会影响账单 */
@import "./v412.css";          /* v4.12 移动端排版，永远最后一层 */
```

- 为什么不引 preflight：v2.x 以来标题字重、按钮边框、列表缩进都是逐项校准的，全局 reset 会一起抹掉。
- daisyUI 用 `prefix: "d-"` + `themes: false` + `include: btn, badge`，只借无障碍结构；
  它的样式落在 `@layer` 里，层外的 v3.1 天然覆盖它，因此**不会出现「默认配色 / 默认圆角」漏出来**。
- 新增视觉改动一律写进 `v31.css` 并通过 `tokens.css` 的变量取值，不要在组件里写死色值。

### 单文件版（`npm run build:single`）

- 产出 `dist-single/index.html`，JS/CSS/10 张场景图全部内联，双击即可玩。
- **不支持 PWA / Service Worker**：`file://` 下浏览器不注册 SW，且单文件没有独立的 `sw.js` / `manifest` / `icons`。
  需要安装与离线能力请部署 `dist/`。
- 单文件里会带 `<meta name="qcr-single">` 标记，便于识别。

### Netlify

`netlify.toml` 已改为 `command = "npm run validate && npm run build"`、`publish = "dist"`。
也可以直接拖 `seven-day-grocery-v3.1-dist.zip`（解压即站点根目录）。
