// 数据一致性校验（v3.0：数据从 src/ 模块读取，不再解析 index.html）
// 用法：node tools/validate.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ITEMS, TRUTH_LABEL } from "../src/data/items.js";
import { DAYS } from "../src/data/days.js";
import { ENDINGS } from "../src/data/endings.js";
import { ACHIEVEMENTS } from "../src/data/achievements.js";
import { SOURCES, DEPTH } from "../src/data/sources.js";
import { SCENES, SCENE_ART } from "../src/data/scenes.js";
import { RULES_DAILY, ACH_HINT, SEASONS } from "../src/data/copy.js";
import { V410 } from "../src/game/v410.js";
import { BASES, BASIS_IDS, BASIS_LABELS, ACCEPTABLE_BASES, acceptableBases, isAcceptableBasis } from "../src/game/v411.js";
import { IMPACT_ASSUMPTIONS, buildDayImpact, buildRunImpact } from "../src/game/impact.js";
import { degrade, overnightDirection, isOvernightDirection } from "../src/game/rules.js";
import { effectiveTrust, recordSupplierReturn, statOf } from "../src/game/suppliers.js";
import { AI_INTEL_MAX_PER_RUN, AI_INTEL_WRONG_RATE, CONFIDENCE_LABELS, aiIntelVerdict } from "../src/game/ai-intel.js";
import { aiIntelEnabled, setAiIntelEnabled } from "../src/game/ai-intel-settings.js";
import { calcIntelCost, calcSellPrice } from "../src/game/pricing.js";
import { setS } from "../src/game/state.js";
import { buildChallenge, challengeSeed, CHALLENGE_KEY, CHALLENGE_COUNT } from "../src/game/challenge.js";
import { mulberry32 } from "../src/game/seed.js";
import { DEPTH_ITEMS, MISCONCEPTIONS, JUDGMENT_SKILLS } from "../src/data/depth.js";
import { buildTrialDoneRecord, parseTrialDone, trialM6Observation } from "../src/game/trial.js";
import { RESCUE_TAGS, RESCUE_FORBIDDEN_TAGS, RESCUE_MEASURED } from "../src/data/rescue.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => fs.readFileSync(path.isAbsolute(p[0]) ? p[0] : path.join(ROOT, ...p), "utf8");
const exists = (...p) => fs.existsSync(path.join(ROOT, ...p));

const errors = [];
const warn = [];
const TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];
const REQUIRED = ["name", "scene", "prompt", "info", "truth", "manual", "reason", "agent", "source"];

/* ---------- 1. 天数与每日货量 ---------- */
if (DAYS.length !== 7) errors.push(`DAYS 应为 7 天，实际 ${DAYS.length}`);
DAYS.forEach((d, i) => {
  if (![3, 5].includes(d.length)) errors.push(`第 ${i + 1} 天货量为 ${d.length}，应为 3 或 5`);
  d.forEach(id => { if (!ITEMS[id]) errors.push(`第 ${i + 1} 天引用了不存在的货品：${id}`); });
});

/* ---------- 2. 货品字段与状态 ---------- */
Object.entries(ITEMS).forEach(([id, it]) => {
  REQUIRED.forEach(k => { if (!it[k]) errors.push(`${id} 缺少字段 ${k}`); });
  if (!TRUTHS.includes(it.truth)) errors.push(`${id} 状态非法：${it.truth}`);
  if (it.info && ![2, 3].includes(it.info.length)) errors.push(`${id} 的已知信息应为 2-3 条，实际 ${it.info.length}`);
  if (it.manual && it.manual.length !== 2) errors.push(`${id} 的手册候选应为 2 条，实际 ${it.manual && it.manual.length}`);
  if (it.truth === "safe" && !it.supplier) warn.push(`${id} 是安全货但没写供货商口径（可接受）`);
});

/* ---------- 3. 场景图是否都有对应实现 ---------- */
const sceneKeysUsed = [...new Set(Object.values(ITEMS).map(i => i.scene))];
sceneKeysUsed.forEach(s => {
  if (typeof SCENES[s] !== "function" && !SCENE_ART[s]) errors.push(`场景 ${s} 没有对应 SVG 实现`);
});
Object.keys(SCENE_ART).forEach(s => {
  if (typeof SCENES[s] === "function") errors.push(`场景图 ${s} 仍保留重复的内联 SVG（v4.26 起外置图为主）`);
  if (!fs.existsSync(path.join(ROOT, "public", "art", "scenes", s + ".svg"))) errors.push(`场景图 ${s} 缺少外置 SVG`);
});

/* ---------- 4. 规则手册覆盖 ---------- */
for (let d = 2; d <= 6; d++) {
  if (!RULES_DAILY[d]) errors.push(`规则手册缺少第 ${d} 天条目`);
}

/* ---------- 5. 数量与文案 ---------- */
const endingN = Object.keys(ENDINGS).length;
if (endingN !== 13) errors.push(`结局数量 ${endingN}，预期 13`);
if (ACHIEVEMENTS.length !== 13) errors.push(`成就数量 ${ACHIEVEMENTS.length}，预期 13`);
Object.keys(ACH_HINT).forEach(id => {
  if (!ACHIEVEMENTS.some(a => a.id === id)) errors.push(`ACH_HINT 里的成就 ${id} 不存在`);
});
const threatN = Object.values(ITEMS).filter(i => i.agent && i.agent !== "—").length;
const uiText = [...walk(path.join(ROOT, "src"))].map(f => read(f)).join("\n");
if (!uiText.includes(`全部 ${threatN} 种`)) warn.push(`病害档案 ${threatN} 种，成就文案未写「全部 ${threatN} 种」（请对齐）`);
if (Object.keys(DEPTH).length < threatN) warn.push(`DEPTH ${Object.keys(DEPTH).length} 条少于病害档案 ${threatN} 种，档案会有空缺`);

/* ---------- 5.1 配图映射回归守卫（v2.1 修过的错配 + v4.5.2 黑木耳/全量巡检） ---------- */
const sceneExpect = {
  sugarcane: "sugarcane", sweetpotato: "sweetpotato", ginger: "ginger", almond: "almond", chocolate: "chocolate",
  woodear: "woodear", soymilk: "soymilk", greenbean: "greenbean", daylily: "daylily", chive: "chive",
  cowpea: "cowpea", fern: "fern", cassava: "cassava", coldTomato: "cold-tomato", greentomato: "green-tomato",
  waxApple: "wax-apple", strawberry2: "strawberry-bruise", orange2: "orange-soft", banana2: "banana-black",
  grape2: "grape-split", egg2: "egg-cracked", yogurt: "yogurt", peanut2: "peanut-sprout"
};
Object.entries(sceneExpect).forEach(([id, scene]) => {
  if (!ITEMS[id]) errors.push(`配图守卫：找不到货品 ${id}`);
  else if (ITEMS[id].scene !== scene) errors.push(`配图守卫：${id} 应使用 ${scene}，实际 ${ITEMS[id].scene}`);
});

/* ---------- 5.2 失败结局必须标 bad ---------- */
Object.entries(ENDINGS).forEach(([id, e]) => {
  if (e.grade === "✕" && !e.bad) errors.push(`结局 ${id} 是失败档但缺少 bad:true`);
});

/* ---------- 6. 科普来源 ---------- */
const LEVELS = ["国家标准", "机构指南", "机构评估", "同行评议", "教材", "科普辟谣", "地方机构"];
if (!SOURCES.length) errors.push("SOURCES 为空");
SOURCES.forEach((s, i) => {
  if (!LEVELS.includes(s.level)) errors.push(`第 ${i + 1} 条出处证据等级非法：${s.level}`);
  if (!s.org) errors.push(`第 ${i + 1} 条出处缺少 org`);
});
Object.entries(ITEMS).forEach(([id, it]) => {
  if (!it.source || !String(it.source).trim()) errors.push(`${id} 的 source 为空`);
  if (/【待核/.test(String(it.source))) errors.push(`${id} 的 source 仍标注【待核】`);
});
const noSourceN = Object.values(ITEMS).filter(i => String(i.source).includes("暂无专项权威来源")).length;
if (noSourceN > 0) warn.push(`${noSourceN} 份货标注「暂无专项权威来源」，已使用保守表述（可接受）`);

/* ---------- 7. PWA 静态资源 ---------- */
const pwaFiles = ["manifest.webmanifest", "sw.js",
  "icons/icon-192.png", "icons/icon-512.webp", "icons/icon-maskable-512.webp", "icons/apple-touch-icon.png"];
pwaFiles.forEach(f => { if (!exists("public", f)) errors.push(`缺少 PWA 文件：public/${f}`); });
const indexHtml = read("index.html");
if (!indexHtml.includes('rel="manifest"')) errors.push("index.html 未引用 manifest");
if (!indexHtml.includes('src="/src/main.js"')) errors.push("index.html 未挂载 /src/main.js 入口");
if (!indexHtml.includes("viewport-fit=cover")) errors.push("viewport 缺少 viewport-fit=cover（iOS 安全区）");
if (!uiText.includes("env(safe-area-inset-top)")) errors.push("缺少 iOS 安全区内边距 env(safe-area-inset-*)");

const swTxt = read("public", "sw.js");
if (!swTxt.includes("./icons/icon-192.png")) errors.push("Service Worker 缓存清单缺少图标");
if (!uiText.includes('navigator.serviceWorker.register("./sw.js")')) errors.push("入口未注册 service worker");

/* ---------- 8. 架构守卫（v3.0） ---------- */
const gameFiles = [...walk(path.join(ROOT, "src", "game"), ".js")];
gameFiles.forEach(f => {
  const t = read(f);
  const rel = path.relative(ROOT, f);
  if (/\bdocument\./.test(t)) errors.push(`${rel} 直接操作 DOM，game/ 应保持不碰 DOM`);
  if (/\bfetch\s*\(/.test(t)) errors.push(`${rel} 直接 fetch，应走 services/api.js`);
  if (/localStorage\./.test(t)) errors.push(`${rel} 直接访问 localStorage，应走 services/storage.js`);
  if (/from "\.\.\/ui\//.test(t)) errors.push(`${rel} 反向依赖 ui/，请走 game/hooks.js`);
});
const managerUiTxt = read("src", "ui", "manager.js");
if (/\bfetch\s*\(/.test(managerUiTxt)) {
  errors.push("ui/manager.js 不得直接 fetch，应走 services/api.js");
}
if (!/from\s+["'][^"']*services\/api/.test(managerUiTxt)) {
  errors.push("ui/manager.js 应通过 services/api.js 接入 /api/manager 与 /api/review");
}
["api.manager", "api.review", "aiStatus", "AI 暂不可用，已回退本地", "reviewCache", "hydrateDayReview"].forEach(k => {
  if (!managerUiTxt.includes(k)) errors.push(`ui/manager.js 缺少 v4.6 接入锚点 ${k}`);
});
const appTxt = read("server", "app.js");
["/api/manager", "/api/review", "manager_run", "manager_day"].forEach(k => {
  if (!appTxt.includes(k)) errors.push(`server/app.js 缺少 ${k}`);
});
const promptsTxt = read("server", "ai-prompts.js");
["buildManagerPrompt", "sanitizeManagerModel", "buildReviewPrompt", "sanitizeReviewModel", "sanitizeManagerContext", "sanitizeReviewContext"].forEach(k => {
  if (!promptsTxt.includes(k)) errors.push(`server/ai-prompts.js 缺少 ${k}`);
});
["services/storage.js", "services/api.js"].forEach(f => {
  if (!exists("src", f)) errors.push(`缺少 src/${f}`);
});
const storageTxt = read("src", "services", "storage.js");
["STORAGE_VERSION", "LocalAdapter", "migrate", "MIGRATIONS"].forEach(k => {
  if (!storageTxt.includes(k)) errors.push(`storage.js 缺少 ${k}`);
});
const apiTxt = read("src", "services", "api.js");
["isRemoteEnabled", "ApiError", "health", "dailyBoard", "submitDaily", "createClass", "joinClass", "classStats", "finishClass", "deleteClass", "leaderboard", "aiStatus", "coach", "manager", "review", "vision"].forEach(k => {
  if (!apiTxt.includes(k)) errors.push(`api.js 缺少接口 ${k}`);
});

/* ---------- 9. UI 回归守卫（锚点仍在源码里） ---------- */
const uiGuards = [
  ["hmAch", "首页菜单缺少成就入口 hmAch"],
  ["ach-prog", "成就面板缺少进度样式 ach-prog"],
  ["ACH_HINT", "成就面板缺少条件提示 ACH_HINT"],
  ["dossier-drawer", "病害档案缺少 dossier-drawer 样式类"],
  ["drawerClose", "抽屉缺少统一关闭按钮 drawerClose"],
  ["drawer-body", "抽屉缺少独立滚动容器 .drawer-body"],
  ["min-height:44px", "移动端缺少 44px 最小触控目标"],
  ["overscroll-behavior:contain", "抽屉缺少滚动隔离 overscroll-behavior"],
  ["const item = ITEMS[it.id]", "熟客线索缺少 ITEMS[it.id] 取名兜底"],
  ["logDecision", "缺少决策日志 logDecision"],
  ["openDecisionLog", "缺少决策日志抽屉 openDecisionLog"],
  ["reviewHTML", "缺少复盘 reviewHTML"],
  ["makeReviewPoster", "缺少复盘图 makeReviewPoster"],
  ["logHudBtn", "缺少对局日志入口 logHudBtn"],
  ["hmLog", "首页菜单缺少决策日志入口 hmLog"],
  ["downloadData", "缺少导出函数 downloadData"],
  ["homeMenuBtn", "缺少首页菜单按钮 homeMenuBtn"],
  ["openHomeMenu", "缺少首页菜单 openHomeMenu"],
  ["hmDos", "首页菜单缺少病害档案 hmDos"],
  ["hmGal", "首页菜单缺少结局图鉴 hmGal"],
  ["hmSrc", "首页菜单缺少科普依据 hmSrc"],
  ["hmUpd", "首页菜单缺少更新日志 hmUpd"],
  ["hmRestart", "首页菜单缺少重新开始 hmRestart"],
  ["aiManagerBtn", "缺少 AI 店长首页入口 aiManagerBtn"],
  ["askManagerBtn", "缺少对局内问店长入口 askManagerBtn"],
  ["dayReview", "缺少日终复盘区块 dayReview"],
  ["skipDayReview", "日终复盘缺少跳过按钮 skipDayReview"],
  ["home-drawer", "缺少 home-drawer 样式类"],
  ["scene-fold", "缺少对局折叠看货 scene-fold"],
  ["act-bar", "缺少手机底部动作栏 act-bar"],
  ["dc-mini", "缺少紧凑货品信息 dc-mini"],
  ["taskCard", "缺少首页任务卡 taskCard"],
  ["tc-goal", "任务卡缺少今日目标 tc-goal"],
  ["tc-facts", "任务卡缺少四项数字 tc-facts"],
  ["oc-know", "结果页缺少知识点 oc-know"],
  ["oc-src", "结果页缺少来源条 oc-src"],
  ["srcMeta", "缺少来源等级映射 srcMeta"],
  ["sourceStrip", "缺少来源条 sourceStrip"],
  ["next-bar", "缺少手机结果页底部主按钮 next-bar"],
  ["pathFold", "结局页缺少判断路径 pathFold"],
  ["path-list", "判断路径缺少可滚动列表 path-list"],
  ["scene-img", "sceneSVG 未使用受约束的 .scene-img 图片节点"],
  ["今日目标", "首页任务卡缺少「今日目标」"],
  ["本局剩余判断", "首页任务卡缺少剩余判断次数"],
  ["证据等级怎么读", "科普依据面板缺少证据等级说明"],
  ["hmBoard", "首页菜单缺少每日榜入口 hmBoard"],
  ["hmClass", "首页菜单缺少课堂模式入口 hmClass"],
  ["openClassroom", "缺少课堂模式 openClassroom"],
  ["本期榜单仅本机", "缺少无服务端时的「本期榜单仅本机」提示"],
  ["cm-status", "每日榜 / 课堂模式缺少连接状态样式 cm-status"],
  ["hmPhoto", "首页菜单缺少拍照辅助入口 hmPhoto"],
  ["现有依据不足", "诊断教练缺少「现有依据不足」的拒答文案"],
  ["photoAdvice", "拍照辅助缺少风险点生成函数 photoAdvice"],
  ["coachAnswer", "诊断教练缺少带来源的回答函数 coachAnswer"]
];
uiGuards.forEach(([k, msg]) => { if (!uiText.includes(k)) errors.push(msg); });
if (!read("src", "styles", "ui-v26.css").includes("object-fit:contain")) {
  errors.push("ui-v26.css 缺少货品图 object-fit:contain 约束");
}

/* ---------- 10. 场景图与图标 ---------- */
sceneKeysUsed.forEach(s => {
  if (!uiText.includes(`"./art/scenes/${s}.svg"`) && !uiText.includes(`${s}:"./art/scenes/${s}.svg"`)) return;
});
const artKeys = ["apple-bruise", "strawberry", "banana", "potato", "flour", "peanut", "tremella", "sugarcane", "tomato", "crab"];
artKeys.forEach(k => {
  if (!exists("public", "art", "scenes", k + ".svg")) errors.push(`缺少增强场景图：public/art/scenes/${k}.svg`);
  if (!swTxt.includes(`./art/scenes/${k}.svg`)) errors.push(`Service Worker 未缓存场景图：${k}.svg`);
});
/* v4.28 货品插画：59 张 id.svg 一一对应 items.json，静态目录 + 映射 + SW 预缓存 + 单文件内联 */
const itemArtTxt = exists("src", "data", "item-art.js") ? read("src", "data", "item-art.js") : "";
const itemArtIds = Object.keys(ITEMS);
itemArtIds.forEach(id => {
  if (!exists("public", "art", "items", id + ".svg")) errors.push(`缺少货品插画：public/art/items/${id}.svg`);
  if (!itemArtTxt.includes(`"./art/items/${id}.svg"`)) errors.push(`item-art.js 缺少映射：${id}`);
  if (!swTxt.includes(`./art/items/${id}.svg`)) errors.push(`Service Worker 未缓存货品插画：${id}.svg`);
});
const heavy = [];
["icons/icon-192.png", "icons/icon-512.webp", "icons/icon-maskable-512.webp", "icons/apple-touch-icon.png"].forEach(f => {
  const p = path.join(ROOT, "public", f);
  if (exists("public", f) && fs.statSync(p).size > 120 * 1024) heavy.push(`public/${f} ${Math.round(fs.statSync(p).size / 1024)} KB`);
});
artKeys.forEach(k => {
  const p = path.join(ROOT, "public", "art", "scenes", k + ".svg");
  if (fs.existsSync(p) && fs.statSync(p).size > 24 * 1024) heavy.push(`art/scenes/${k}.svg ${Math.round(fs.statSync(p).size / 1024)} KB`);
});
itemArtIds.forEach(id => {
  const p = path.join(ROOT, "public", "art", "items", id + ".svg");
  if (fs.existsSync(p) && fs.statSync(p).size > 16 * 1024) heavy.push(`art/items/${id}.svg ${Math.round(fs.statSync(p).size / 1024)} KB`);
});
if (heavy.length) warn.push("以下图片资源偏大，检查是否还能降尺寸：" + heavy.join("、"));

/* ---------- 11. 构建产物约束（插件：≤99 文件、≤50 MiB） ---------- */
const dist = path.join(ROOT, "dist");
let distInfo = null;
if (fs.existsSync(dist)) {
  const files = [...walk(dist)].filter(f => fs.statSync(f).isFile());
  const bytes = files.reduce((a, f) => a + fs.statSync(f).size, 0);
  distInfo = { n: files.length, bytes };
  if (files.length > 99) errors.push(`dist 文件数 ${files.length} 超过部署插件上限 99`);
  if (bytes > 50 * 1024 * 1024) errors.push(`dist 总量 ${(bytes / 1024 / 1024).toFixed(1)} MiB 超过上限 50 MiB`);
  ["index.html", "manifest.webmanifest", "sw.js"].forEach(f => {
    if (!fs.existsSync(path.join(dist, f))) errors.push(`dist 根目录缺少 ${f}`);
  });
  ["icons", "art"].forEach(d => {
    if (!fs.existsSync(path.join(dist, d))) errors.push(`dist 根目录缺少 ${d}/`);
  });
  itemArtIds.forEach(id => {
    if (!fs.existsSync(path.join(dist, "art", "items", id + ".svg"))) errors.push(`dist 缺少货品插画：art/items/${id}.svg`);
  });
  if (files.length > 0 && files.length < 6) warn.push("dist 文件数异常偏少，确认构建是否完整");
} else {
  warn.push("dist 尚未构建（先跑 npm run build 再验产物约束）");
}
const single = path.join(ROOT, "dist-single", "index.html");
if (fs.existsSync(single)) {
  const t = fs.readFileSync(single, "utf8");
  if (t.includes('src="./art/scenes/')) errors.push("单文件版仍残留外置场景图引用");
  if (t.includes("./art/items/")) errors.push("单文件版仍残留外置货品插画引用");
  if (!t.includes("data:image/svg+xml;base64,")) errors.push("单文件版场景图未转 data URI");
  if (!t.includes('name="qcr-single"')) errors.push("单文件版缺少 qcr-single 标记");
} else {
  warn.push("dist-single 尚未构建（npm run build:single）");
}

/* ---------- 12. v4.7 AI 情报第 4 渠道守卫 ---------- */
if (AI_INTEL_WRONG_RATE !== 0.2) errors.push(`AI 情报误判概率常量应为 0.2，实际 ${AI_INTEL_WRONG_RATE}`);
if (AI_INTEL_MAX_PER_RUN !== 2) errors.push(`AI 情报每局上限应为 2，实际 ${AI_INTEL_MAX_PER_RUN}`);
["src/game/ai-intel.js", "src/game/ai-intel-settings.js", "src/styles/v470.css"].forEach(f => {
  if (!exists(f)) errors.push(`缺少 v4.7 文件：${f}`);
});
const aiIntelUiGuards = [
  ["hmAiIntelToggle", "首页菜单设置缺少 AI 情报开关 hmAiIntelToggle"],
  ["aiIntelReview", "日终复盘缺少 AI 情报当日汇总 aiIntelReview"],
  ["data-k=\"ai\"", "对局情报区缺少 AI 情报入口 data-k=\"ai\""],
  ["AI_INTEL_MAX_PER_RUN", "对局页未引用每局上限常量 AI_INTEL_MAX_PER_RUN"],
  ["calcIntelCost", "对局页未按均价计算 AI 情报费用 calcIntelCost"],
  ["aiIntelEnabled", "缺少 AI 情报默认关闭开关读取 aiIntelEnabled"],
  ["qcr:ai-intel-visibility", "缺少 AI 情报开关即时生效事件 qcr:ai-intel-visibility"],
  ["aiIntel", "决策日志缺少 AI 情报字段 aiIntel"]
];
aiIntelUiGuards.forEach(([k, msg]) => { if (!uiText.includes(k)) errors.push(msg); });

/* 默认关闭：未写入设置键时为关闭；开启/关闭可切换 */
if (aiIntelEnabled()) errors.push("AI 情报默认应为关闭，实际为开启");
setAiIntelEnabled(true);
if (!aiIntelEnabled()) errors.push("AI 情报开关打开后应生效");
setAiIntelEnabled(false);
if (aiIntelEnabled()) errors.push("AI 情报开关关闭后应恢复关闭");

/* 费用按当局实际价格计算（不是写死常量） */
setS({ priceMod: 1.15, queue: [{ id: "a" }, { id: "b" }, { id: "c" }] });
const costHigh = calcIntelCost();
setS({ priceMod: 0.85, queue: [{ id: "a" }, { id: "b" }] });
const costLow = calcIntelCost();
setS(null);
if (costHigh !== Math.round(12 * 1.15)) errors.push(`AI 情报费用应随当日价格变化：1.15 倍应为 ${Math.round(12 * 1.15)}，实际 ${costHigh}`);
if (costLow !== Math.round(12 * 0.85)) errors.push(`AI 情报费用应随当日价格变化：0.85 倍应为 ${Math.round(12 * 0.85)}，实际 ${costLow}`);
if (costHigh === costLow) errors.push("AI 情报费用疑似写死常量");

/* 固定种子可复现：误判率约 20%，范围/可信度/文案边界稳定 */
const AI_TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];
const LABELS = { safe:"安全", borderline:"临界", microbe:"变质 · 微生物型", toxin:"变质 · 毒素型", lethal:"致命 · 无解药" };
const BAD_AI_TEXT_RE = /建议|最好|应该|扔掉|卖掉|加工|退货|能吃|不能吃|放心吃|直接卖|留着|留下/;
function runFixed(seed, n) {
  const rand = mulberry32(seed);
  const out = [];
  for (let i = 0; i < n; i++) out.push(aiIntelVerdict(AI_TRUTHS[i % AI_TRUTHS.length], rand));
  return out;
}
const fixedA = runFixed(20261220, 3000);
const fixedB = runFixed(20261220, 3000);
if (JSON.stringify(fixedA) !== JSON.stringify(fixedB)) errors.push("AI 情报固定种子结果不可复现");
const wrongCount = fixedA.filter(x => x.wrong).length;
const wrongRate = wrongCount / fixedA.length;
if (wrongRate < 0.17 || wrongRate > 0.23) errors.push(`AI 情报误判率偏离 20%：${(wrongRate * 100).toFixed(1)}%`);
fixedA.forEach((v, i) => {
  const truth = AI_TRUTHS[i % AI_TRUTHS.length];
  if (!CONFIDENCE_LABELS.includes(v.confidence)) errors.push(`AI 情报可信度非法：${v.confidence}`);
  if (!v.range.includes("～")) errors.push(`AI 情报应给状态区间而非精确状态：${v.range}`);
  const labels = v.range.split("～").map(s => s.trim());
  if (labels.length !== 2 || !labels.every(l => Object.values(LABELS).includes(l))) errors.push(`AI 情报状态区间格式异常：${v.range}`);
  if (!v.wrong && !v.range.includes(LABELS[truth])) errors.push(`AI 情报正确判断未覆盖真实状态：${truth} / ${v.range}`);
  if (v.wrong && v.range.includes(LABELS[truth])) errors.push(`AI 情报误判仍暴露真实状态：${truth} / ${v.range}`);
  if (/%/.test(v.range + v.hint + v.risk + v.confidence)) errors.push("AI 情报文案出现百分比");
  if (BAD_AI_TEXT_RE.test(v.range + v.hint + v.risk)) errors.push(`AI 情报出现处置/食用结论：${v.range} / ${v.hint}`);
});
/* 误判时也显示同样的高/中/低三档，不因对错改变可信度分布 */
const wrongConf = new Set(fixedA.filter(x => x.wrong).map(x => x.confidence));
const rightConf = new Set(fixedA.filter(x => !x.wrong).map(x => x.confidence));
if (wrongConf.size !== 3 || rightConf.size !== 3) errors.push("AI 情报误判/正确结果的可信度分布不一致（可能靠 UI 露馅）");

/* ---------- 13. v4.8 每日挑战 / 班级榜 / KV 降级守卫 ---------- */
if (CHALLENGE_COUNT !== 5) errors.push(`每日挑战题数应为 5，实际 ${CHALLENGE_COUNT}`);
if (CHALLENGE_KEY === "qcr_save_v3") errors.push("每日挑战不能写入正式存档键 qcr_save_v3");
["src/game/challenge.js", "src/ui/challenge.js", "src/styles/v480.css"].forEach(f => {
  if (!exists(f)) errors.push(`缺少 v4.8 文件：${f}`);
});
const chA = buildChallenge("2026-12-20");
const chB = buildChallenge("2026-12-20");
const chC = buildChallenge("2026-12-21");
if (JSON.stringify(chA) !== JSON.stringify(chB)) errors.push("每日挑战同一天两次题面不一致");
if (JSON.stringify(chA.questions.map(q => q.id)) === JSON.stringify(chC.questions.map(q => q.id))) errors.push("每日挑战跨天没有换题");
if (chA.seed !== challengeSeed("2026-12-20")) errors.push("每日挑战种子与日期种子函数不一致");
if (chA.questions.length !== 5 || chA.questions.some(q => !q.id || !q.prompt || !q.answer || !q.options || q.options.length !== 3)) errors.push("每日挑战题面字段不完整");
if (chA.questions.some(q => !["sell", "process", "discard"].includes(q.answer))) errors.push("每日挑战答案不在三处置内");
if (!uiText.includes("railChallenge") || !uiText.includes("hmChallenge")) errors.push("每日挑战缺少首页 / 菜单入口");
if (/qcr_save_v3/.test(read("src", "game", "challenge.js"))) {
  const code = read("src", "game", "challenge.js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  if (/qcr_save_v3/.test(code)) errors.push("challenge.js 不应读写正式存档键 qcr_save_v3");
}
if (!exists("server", "challenge-board.js") || !exists("server", "ai-cache.js") || !exists("src", "ui", "classboard.js")) {
  errors.push("缺少 v4.8 服务端榜单 / AI 缓存 / 班级榜模块");
}
if (!uiText.includes("数据不持久 · 榜单不可用")) errors.push("未配置 KV 时缺少「数据不持久 · 榜单不可用」提示");
if (!uiText.includes("railChallenge") || !uiText.includes("hmClassBoard")) errors.push("缺少班级异步榜入口");
const boardSrc = read("server", "challenge-board.js");
if (!/CHALLENGE_RETENTION_DAYS\s*=\s*14/.test(boardSrc)) errors.push("榜单保留天数应为 14 天");
if (!/CHALLENGE_TTL_SECONDS\s*=\s*CHALLENGE_RETENTION_DAYS \* 24 \* 3600/.test(boardSrc)) errors.push("榜单 KV 键未设置 14 天 TTL");
if (!/qcr:v48:challenge:/.test(boardSrc) || !/qcr:v48:class:/.test(boardSrc)) errors.push("榜单/班级未按日期分键");
if (!/qcr:v48:aicache:/.test(read("server", "ai-cache.js"))) errors.push("AI 缓存未使用独立 KV 键");
const pkgJson = JSON.parse(read("package.json"));
if (pkgJson.version !== "4.31.3") errors.push(`package.json 版本应为 4.31.3，实际 ${pkgJson.version}`);
const lockJson = JSON.parse(read("package-lock.json"));
if (lockJson.version !== "4.31.3" || (lockJson.packages && lockJson.packages[""] && lockJson.packages[""].version !== "4.31.3")) errors.push("package-lock.json 版本应为 4.31.3");
if (!swTxt.includes('const SW_VERSION = "v4.31.3-sw1"')) errors.push("Service Worker SW_VERSION 应为 v4.31.3-sw1");
if (!/if \(hit && hit\.ok\) return hit;/.test(swTxt) || !/if \(res && res\.ok\)/.test(swTxt)) errors.push("Service Worker 未守卫非 2xx 响应，不能写进缓存");
if (!read("src", "data", "changelog.js").includes('v:"v4.12.1"')) errors.push("更新日志缺少 v4.12.1 条目");
if (!read("src", "data", "changelog.js").includes("对比度热修") || !read("src", "data", "changelog.js").includes("桌面右栏收纳")) errors.push("v4.12.1 更新日志内容不完整");
if (!read("src", "data", "changelog.js").includes('v:"v4.12.0"')) errors.push("更新日志缺少 v4.12.0 条目");
if (!read("src", "data", "changelog.js").includes("移动端排版专项") || !read("src", "data", "changelog.js").includes("容器查询")) errors.push("v4.12.0 更新日志内容不完整");
if (!read("src", "data", "changelog.js").includes('v:"v4.11.0"')) errors.push("更新日志缺少 v4.11.0 条目");
if (!read("src", "data", "changelog.js").includes("证据链") || !read("src", "data", "changelog.js").includes("社会影响账单")) errors.push("v4.11.0 更新日志内容不完整");
if (!read("src", "data", "changelog.js").includes('v:"v4.10.0"')) errors.push("更新日志缺少 v4.10.0 条目");
if (!read("src", "data", "changelog.js").includes("退货成本与文案一致") || !read("src", "data", "changelog.js").includes("过夜只揭示方向")) errors.push("v4.10.0 更新日志内容不完整");
if (!read("src", "data", "changelog.js").includes('v:"v4.9.0"')) errors.push("更新日志缺少 v4.9.0 条目");
if (!read("src", "data", "changelog.js").includes("拍照辅助") || !read("src", "data", "changelog.js").includes("AI 使用可见")) errors.push("v4.9.0 更新日志内容不完整");
if (!read("src", "data", "changelog.js").includes('v:"v4.8.0"')) errors.push("更新日志缺少 v4.8.0 条目");

/* ---------- 14. v4.9 拍照辅助 / AI 使用可见守卫 ---------- */
["src/services/ai-usage.js", "src/ui/ai-usage-ui.js", "src/styles/v490.css"].forEach(f => {
  if (!exists(f)) errors.push(`缺少 v4.9 文件：${f}`);
});
const v49Guards = [
  ["未配置视觉模型 · 手动兜底", "拍照辅助缺少「未配置视觉模型 · 手动兜底」提示"],
  ["visionErrorText", "拍照辅助缺少视觉失败分类提示"],
  ["hmAiUsage", "首页设置缺少 AI 使用情况入口"],
  ["AI 使用情况", "缺少 AI 使用情况面板文案"],
  ["x-qcr-session", "AI 请求未带会话 ID 头"],
  ["session_limit", "服务端缺少会话调用上限错误码"],
  ["noteAiStatus", "缺少 AI 状态 / 计数同步"]
];
v49Guards.forEach(([k, msg]) => {
  const hay = k === "session_limit" ? appTxt : k === "visionErrorText" ? read("src", "ui", "coach.js") : uiText;
  if (!hay.includes(k)) errors.push(msg);
});
/* 计数口径与上限守卫：真实请求才计 used，缓存命中只记 cached */
["bumpUsed(sid)", "bumpCached(sid)", "AI_SESSION_LIMIT"].forEach(k => {
  if (!appTxt.includes(k)) errors.push(`server/app.js 缺少会话计数锚点 ${k}`);
});
if (!/use:0, cached:0, limit:AI_SESSION_LIMIT/.test(appTxt) && !/AI_SESSION_LIMIT\s*=/.test(appTxt)) errors.push("server/app.js 缺少会话上限常量");
const aiUsageSrc = read("src", "services", "ai-usage.js");
if (/QCR_AI_API_KEY|QCR_AI_BASE_URL|apiKey|baseUrl/.test(aiUsageSrc)) errors.push("ai-usage.js 不应包含密钥或接口地址字段");
const v49UiAll = uiText + read("src", "ui", "ai-usage-ui.js");
if (/QCR_AI_API_KEY|QCR_AI_BASE_URL/.test(read("src", "ui", "coach.js") + read("src", "ui", "manager.js") + read("src", "ui", "ai-usage-ui.js"))) {
  errors.push("界面源码不应显示密钥 / 接口地址环境变量名");
}

/* ---------- 15. v4.10 退货成本 / 过夜揭示守卫 ---------- */
if (V410.RETURN_COST !== 6 || V410.RETURN_TRUST_PENALTY !== 1 || V410.RETURN_LAST_DAY !== 4) {
  errors.push(`v4.10 退货常量应为 P−6 / 信誉−1 / 前四天，实际 ${JSON.stringify(V410)}`);
}
if (V410.OVERNIGHT_WORSE !== "比昨天更差" || V410.OVERNIGHT_SAME !== "和昨天一样") {
  errors.push("v4.10 过夜方向文案应为「比昨天更差」与「和昨天一样」");
}
const v410Dirs = ["safe", "borderline", "microbe", "toxin", "lethal"].map(t => overnightDirection(t, degrade(t)));
if (new Set(v410Dirs).size !== 2 || !v410Dirs.every(isOvernightDirection)
  || v410Dirs.some(d => /安全|临界|变质|致命|微生物|毒素|无解药/.test(d))) {
  errors.push(`v4.10 过夜方向异常：${v410Dirs.join(" / ")}`);
}
/* 售价与事故概率不因过夜揭示改变 */
setS({ priceMod: 0.85, queue: [{ id: "a" }], season: "autumn" });
const v410P1 = calcSellPrice();
setS({ priceMod: 1.15, queue: [{ id: "a" }], season: "autumn" });
const v410P2 = calcSellPrice();
setS({ priceMod: 1, queue: [{ id: "a" }], season: "autumn" });
const v410P0 = calcSellPrice();
setS(null);
if (v410P1 !== Math.round(12 * 0.85) || v410P0 !== 12 || v410P2 !== Math.round(12 * 1.15)) {
  errors.push(`v4.10 售价应仍为 0.85–1.15×12，实际 ${v410P1}/${v410P0}/${v410P2}`);
}
const v410Risk = ["spring", "summer", "autumn", "winter"].map(k => Math.min(0.7, 0.3 * SEASONS[k].risk));
if (Math.min(...v410Risk) !== 0.24 || Math.max(...v410Risk) !== 0.405) {
  errors.push(`v4.10 季节风险概率应保持 0.24–0.405，实际 ${v410Risk.join("/")}`);
}
/* 退货扣信誉：累计落盘并保持下限 */
recordSupplierReturn("zhang");
if (effectiveTrust({ id: "zhang", trust: 8 }) !== 7 || statOf("zhang").trustPenalty !== 1) {
  errors.push("v4.10 退货应扣供货商信誉 1 点并落盘");
}
if (effectiveTrust({ id: "li", trust: 2 }) < 0) errors.push("v4.10 供货商信誉不应低于 0");
/* 文案一致：无旧 −3 / 旧说法，按钮/手册/档案/回执均引用集中常量 */
["利润 −3", "P -= 3", "亏点运费", "未必还给你留好货"].forEach(t => {
  if (uiText.includes(t)) errors.push(`v4.10 仍残留旧退货文案：${t}`);
});
if (!read("src", "ui", "game.js").includes("V410.RETURN_COST") || !read("src", "ui", "drawers.js").includes("退货规则")) {
  errors.push("v4.10 退货按钮或规则手册未引用集中常量 / 退货规则");
}
if (!read("src", "data", "sources.js").includes("供货商信誉 −1") || !read("src", "game", "review.js").includes("V410.RETURN_COST")) {
  errors.push("v4.10 退货回执或复盘提示文案未与实际一致");
}
if (!read("src", "ui", "manager.js").includes("dayReviewOvernight") || !read("src", "game", "log.js").includes("过夜方向")) {
  errors.push("v4.10 日终复盘或决策日志缺少过夜方向");
}

/* ---------- 16. v4.11 证据链 / 社会影响账单守卫 ---------- */
["src/game/v411.js", "src/game/impact.js", "src/ui/impact.js", "src/styles/v411.css"].forEach(f => {
  if (!exists(f)) errors.push(`缺少 v4.11 文件：${f}`);
});
if (BASES.length !== 5 || BASIS_IDS.join(",") !== "smell,mold,touch,date,cut") {
  errors.push(`v4.11 判断依据应为五选一（气味/外观霉斑/触感/日期/切开看），实际 ${BASES.map(b => b.label).join("/")}`);
}
if (["气味", "外观霉斑", "触感", "日期", "切开看"].some(l => !Object.values(BASIS_LABELS).includes(l))) {
  errors.push("v4.11 判断依据名称缺失或改动");
}
/* 可接受依据映射表必须覆盖 59 份货，且每项非空、无重复、id 合法 */
const itemIds = Object.keys(ITEMS);
const mapIds = Object.keys(ACCEPTABLE_BASES);
if (itemIds.length !== 59) errors.push(`v4.11 货品数量应为 59，实际 ${itemIds.length}`);
itemIds.forEach(id => {
  if (!ACCEPTABLE_BASES[id]) errors.push(`v4.11 可接受依据映射缺少货品：${id}`);
});
mapIds.forEach(id => {
  if (!ITEMS[id]) errors.push(`v4.11 可接受依据映射含未知货品：${id}`);
  const list = ACCEPTABLE_BASES[id];
  if (!Array.isArray(list) || !list.length) errors.push(`v4.11 ${id} 的可接受依据为空`);
  else {
    if (new Set(list).size !== list.length) errors.push(`v4.11 ${id} 的可接受依据有重复`);
    list.forEach(b => { if (!BASIS_IDS.includes(b)) errors.push(`v4.11 ${id} 的可接受依据非法：${b}`); });
  }
});
TRUTHS.forEach(t => {
  const any = itemIds.some(id => acceptableBases(id, t).length > 0);
  if (!any) errors.push(`v4.11 状态 ${t} 下没有任何可接受依据`);
});
if (!isAcceptableBasis("apple1", "safe", "smell") || isAcceptableBasis("apple1", "safe", "date")) {
  errors.push("v4.11 依据判定应按货品可接受映射表推导（apple1 应接受气味、拒绝日期）");
}
/* 界面只显示五个中性依据名，不泄露精确状态 / 档位名 */
const basisUiTxt = read("src", "ui", "game.js");
if (!basisUiTxt.includes("BASES.map") || !basisUiTxt.includes("basis-chip") || !basisUiTxt.includes("basis-row")) {
  errors.push("v4.11 对局界面缺少一行五选一依据 chips");
}
const uiOnlyTxt = [...walk(path.join(ROOT, "src", "ui"), ".js")].map(f => read(f)).join("\n");
if (/acceptableBases|ACCEPTABLE_BASES/.test(uiOnlyTxt)) {
  errors.push("v4.11 界面源码不应引用可接受依据映射表（避免泄露判定）");
}
Object.values(TRUTH_LABEL).forEach(l => {
  if (Object.values(BASIS_LABELS).some(b => b.includes(l) || l.includes(b))) {
    errors.push(`v4.11 依据名称不应包含精确状态/档位名：${l}`);
  }
});
/* 影响账单：常量、假设与来源名、估算口径、只读日志 */
if (IMPACT_ASSUMPTIONS.weightKgPerPortion !== 0.5 || IMPACT_ASSUMPTIONS.carbonKgPerKg !== 2.5) {
  errors.push(`v4.11 影响账单换算常量应为 0.5 kg/份 与 2.5 kg CO2e/kg，实际 ${JSON.stringify(IMPACT_ASSUMPTIONS)}`);
}
const impactSrc = read("src", "game", "impact.js");
["估算", "FAO", "中国食物成分表"].forEach(k => {
  if (!impactSrc.includes(k)) errors.push(`v4.11 影响账单缺少假设 / 来源名：${k}`);
});
if (/fetch\s*\(|localStorage|apiKey|QCR_KV|QCR_AI/.test(impactSrc)) {
  errors.push("v4.11 影响账单不应联网 / 读 Key / 依赖 KV");
}
const impSample = buildDayImpact(1, [
  { day:1, action:"discard", waste:true, delayed:0 },
  { day:1, action:"ret", delayed:0 },
  { day:1, action:"sell", delayed:1 }
], { sold:1, dumped:2, intelSpent:0 });
if (impSample.wasted !== 1 || impSample.returned !== 1 || impSample.incidents !== 1
  || impSample.weightKg !== 1 || impSample.carbonKg !== 2.5
  || !impSample.shareText.includes("估算") || !impSample.assumptionsText.includes("估算")) {
  errors.push(`v4.11 影响账单样例计算异常：${JSON.stringify({ w:impSample.wasted, r:impSample.returned, i:impSample.incidents, kg:impSample.weightKg, co2:impSample.carbonKg })}`);
}
const impRun = buildRunImpact([{ day:1, action:"discard", waste:false }, { day:2, action:"discard", waste:true }]);
if (impRun.wasted !== 2 || impRun.weightKg !== 1 || impRun.carbonKg !== 2.5) {
  errors.push("v4.11 本局影响账单聚合异常");
}
["dayImpact", "runImpact", "dayBasisReview", "endingBasisReview", "basisCorrect", "guessedRight"].forEach(k => {
  if (!uiText.includes(k)) errors.push(`v4.11 界面缺少锚点 ${k}`);
});
if (!read("src", "ui", "game.js").includes("buildDayImpact") || !read("src", "ui", "ending.js").includes("buildRunImpact")) {
  errors.push("v4.11 日终复盘 / 结局未接入影响账单");
}
if (!read("src", "game", "session.js").includes("isAcceptableBasis") || !read("src", "game", "session.js").includes("guessedRight")) {
  errors.push("v4.11 决策结算未分开记录依据正确性与「蒙对」");
}
if (!read("src", "game", "review.js").includes("judgeAccuracy")) {
  errors.push("v4.11 复盘缺少判断准确率");
}
/* 核心不变量：五档构成、结局、成就、售价与季节风险不变 */
const truthCounts = TRUTHS.map(t => Object.values(ITEMS).filter(i => i.truth === t).length);
if (truthCounts.join(",") !== "13,8,14,19,5") errors.push(`v4.11 五档构成被改动：${truthCounts.join("/")}`);
if (endingN !== 13 || ACHIEVEMENTS.length !== 13) errors.push("v4.11 结局或成就数量被改动");

/* ---------- 17. v4.12 移动端排版专项守卫 ---------- */
if (!exists("src", "styles", "v412.css")) errors.push("缺少 v4.12 样式文件：src/styles/v412.css");
const v412Txt = read("src", "styles", "v412.css");
[["100dvh", "缺少 100dvh 动态视口高度"], ["@container", "缺少 @container 容器查询"], ["env(safe-area-inset-bottom)", "缺少底部安全区适配"], ["min-height:44px", "缺少 ≥44px 点击区规则"]].forEach(([k, msg]) => {
  if (!v412Txt.includes(k)) errors.push(`v4.12 ${msg}`);
});
if (!/height:100vh;height:100dvh/.test(read("src", "styles", "base.css"))) errors.push("v4.12 #app 应提供 100vh 降级到 100dvh");
if (!read("src", "styles", "index.css").includes('@import "./v412.css"')) errors.push("v4.12 样式入口未引入 v412.css");
const smokeTxt = read("tools", "smoke.js");
["360, 640", "412, 915", "768, 1024", "844, 390"].forEach(tag => {
  if (!smokeTxt.includes(tag)) errors.push(`v4.12 冒烟测试缺少设备档位 ${tag}`);
});
["v4.12 首页无横向滚动", "v4.12 AI 店长抽屉无溢出", "v4.12 结局账单可读"].forEach(k => {
  if (!smokeTxt.includes(k)) errors.push(`v4.12 冒烟测试缺少断言：${k}`);
});

/* ---------- 18. v4.12.1 对比度热修 + 右栏收纳守卫 ---------- */
if (!exists("src", "styles", "v4121.css")) errors.push("缺少 v4.12.1 样式文件：src/styles/v4121.css");
if (!read("src", "styles", "index.css").includes('@import "./v4121.css"')) errors.push("v4.12.1 样式入口未引入 v4121.css");
["v4.12.1 右栏无溢出", "v4.12.1 右栏次要信息收纳"].forEach(k => {
  if (!smokeTxt.includes(k)) errors.push(`v4.12.1 冒烟测试缺少断言：${k}`);
});

/* ---------- 19. v4.23–v4.23.3 深度版 / 模块 / 测试 / 文档守卫 ---------- */
const clTxt = read("src", "data", "changelog.js");
["v4.14", "v4.15", "v4.16", "v4.17", "v4.18", "v4.19", "v4.20", "v4.21", "v4.21.1", "v4.22", "v4.23", "v4.23.1", "v4.23.2", "v4.23.3", "v4.24.0"].forEach(v => {
  if (!clTxt.includes(`v:"${v}"`)) errors.push(`更新日志缺少 ${v} 条目`);
});
if (!read("README.md").includes("v4.24.0")) errors.push("README 未标注当前版本 v4.24.0");
if (!read("README.md").includes("v4.24")) errors.push("README 缺少 v4.24 复核台说明");
[
  "src/data/depth.js", "src/game/depth.js", "src/ui/depth.js",
  "src/data/foodclass.js", "src/game/foodclass.js", "src/ui/foodclass.js",
  "src/data/family.js", "src/game/family.js", "src/ui/family.js",
  "src/data/elder.js", "src/ui/elder.js", "src/game/ledger.js", "src/ui/ledger.js",
  "src/data/rescue.js", "src/game/rescue-rules.js", "src/game/rescue.js", "src/ui/rescue.js", "src/styles/rescue.css",
  "src/styles/family.css", "src/styles/foodclass.css", "src/styles/v423.css", "src/styles/v4232.css",
  "tools/test-foodclass.js", "tools/test-family-ledger.js", "tools/test-elder.js", "tools/test-depth.js", "tools/test-rescue.js"
].forEach(f => { if (!exists(f)) errors.push(`缺少 v4.23.3 / v4.24.0 模块 / 测试文件：${f}`); });
if (!read("src", "styles", "index.css").includes('@import "./rescue.css"')) errors.push("样式入口未引入 v4.24 rescue.css");
const rescueGameTx = read("src", "game", "rescue.js");
if (!rescueGameTx.includes("qcr_rescue_v1")) errors.push("复核台独立存储键应为 qcr_rescue_v1");
if (/qcr_foodclass_v1|qcr_foodclass_run_v1|qcr_familycard_v1|qcr_familycard_run_v1|qcr_save_v3|qcr_history|qcr_trial_done/.test(rescueGameTx.replace(/\/\*[\s\S]*?\*\//g, ""))) {
  errors.push("rescue.js 不得读写既有 qcr_* 键");
}
if (/loadStore|saveStore|loadRun|saveRun|clearRun|upsertRecord|LocalAdapter/.test(rescueGameTx.replace(/\/\*[\s\S]*?\*\//g, ""))) {
  errors.push("rescue.js 不得调用课堂 / 家庭 / 本地存储适配器函数");
}
const rescueDataTx = read("src", "data", "rescue.js");
if (RESCUE_TAGS.some(t => RESCUE_FORBIDDEN_TAGS.includes(t))) errors.push("复核台标签枚举不得含禁用标签 off_odor / heat_stable_toxin_risk");
if (!RESCUE_MEASURED || RESCUE_MEASURED.status !== "待录入") errors.push("复核台实测口径应保持待录入，不编造数字");
if (!rescueDataTx.includes("待录入")) errors.push("复核台数据缺少待录入口径");
const depthIds = Object.keys(DEPTH_ITEMS);
if (depthIds.length !== 10) errors.push(`depth 五步解析应覆盖 10 个核心货品，实际 ${depthIds.length}`);
depthIds.forEach(id => { if (!ITEMS[id]) errors.push(`depth 五步解析引用了不存在的货品：${id}`); });
MISCONCEPTIONS.forEach(m => (m.items || []).forEach(id => { if (!ITEMS[id]) errors.push(`误区 ${m.id} 引用了不存在的货品：${id}`); }));
JUDGMENT_SKILLS.forEach(s => (s.items || []).forEach(id => { if (!ITEMS[id]) errors.push(`判断力 ${s.id} 引用了不存在的货品：${id}`); }));
if (MISCONCEPTIONS.length !== 6 || JUDGMENT_SKILLS.length !== 6) {
  errors.push(`误区 / 判断力应为 6 类，实际 ${MISCONCEPTIONS.length} / ${JUDGMENT_SKILLS.length}`);
}
const trialRec = parseTrialDone(buildTrialDoneRecord("touch", "discard"));
if (!trialRec.done || !trialRec.observed || !trialRec.wrong) errors.push("试吃关完成记录应能解析依据/处置并派生 M6 错误");
if (JSON.stringify(trialM6Observation(buildTrialDoneRecord("touch", "discard"))) !== JSON.stringify({ m6TrialSeen:1, m6TrialWrong:1 })) {
  errors.push("试吃关 M6 派生字段应为 seen=1 / wrong=1");
}
const legacyTrial = parseTrialDone("1");
if (!legacyTrial.done || legacyTrial.observed || trialM6Observation("1") !== null) {
  errors.push("试吃关旧值 \"1\" 应视为已完成且未记录选择，不补 0");
}
["v4.23.3 课堂误区地图", "v4.23.3 家庭卡关键路径", "v4.23.3 账本关键路径", "v4.23.3 大字版关键路径", "v4.23.3 试吃关 M6 记录"].forEach(k => {
  if (!smokeTxt.includes(k)) errors.push(`v4.23.3 冒烟测试缺少断言：${k}`);
});
["test:foodclass", "test:family-ledger", "test:elder", "test:depth", "test:rescue", "test:data", "test:v4310", "test:v4311", "test:v4312", "test:v4313"].forEach(k => {
  if (!pkgJson.scripts || !pkgJson.scripts[k]) errors.push(`package.json 缺少测试脚本 ${k}`);
});
const ciTxt = exists(".github", "workflows", "ci.yml") ? read(".github", "workflows", "ci.yml") : "";
["npm run test:data", "npm run test:smoke", "npm run test:api", "npm run test:degrade", "npm run test:foodclass", "npm run test:family-ledger", "npm run test:elder", "npm run test:depth", "npm run test:rescue", "npm run test:v4310", "npm run test:v4311", "npm run test:v4312", "npm run test:v4313"].forEach(k => {
  if (!ciTxt.includes(k)) errors.push(`CI 缺少步骤：${k}`);
});
["v4.24 首页复核入口", "v4.24 复核台三场景", "v4.24 复核台气味不确定", "v4.24 打印根", "v4.24 375 无横向滚动", "v4.24 存储隔离"].forEach(k => {
  if (!smokeTxt.includes(k)) errors.push(`v4.24 冒烟测试缺少断言：${k}`);
});
if (!read("README.md").includes("59 份货 / 23 次判断 / 57 条病害档案 / 13 结局")) errors.push("README 当前规模简介未统一为 59 份货 / 23 次判断 / 57 条病害档案 / 13 结局");
if (!exists("docs", "releases", "v4.24.md")) errors.push("缺少发布记录 docs/releases/v4.24.md");
if (!smokeTxt.includes("v4.23.3 教师报告四列折叠")) errors.push("v4.23.3 冒烟测试缺少 390 四列折叠断言");
if (read("src", "ui", "radar.js").includes("总分 <em>") || read("src", "ui", "posters.js").includes("总分 ")) {
  errors.push("雷达图仍残留「总分」易混淆文案");
}

/* ---------- 报告 ---------- */
const sceneBytes = artKeys.reduce((a, k) => a + fs.statSync(path.join(ROOT, "public", "art", "scenes", k + ".svg")).size, 0);
console.log(`货品 ${Object.keys(ITEMS).length} 份 · ${DAYS.length} 天 · 每日 ${DAYS.map(d => d.length).join("/")}`);
console.log(`结局 ${endingN} 个 · 成就 ${ACHIEVEMENTS.length} 条 · 病害档案 ${threatN} 种 · 出处 ${SOURCES.length} 条`);
console.log(`场景图 ${artKeys.length} 个 · 共 ${(sceneBytes / 1024).toFixed(1)} KB · 状态 ${TRUTHS.map(t => `${TRUTH_LABEL[t]} ${Object.values(ITEMS).filter(i => i.truth === t).length}`).join(" · ")}`);
if (distInfo) console.log(`dist：${distInfo.n} 个文件 · ${(distInfo.bytes / 1024).toFixed(0)} KB（上限 99 个 / 50 MiB）`);
warn.forEach(w => console.log("  warn  " + w));
if (errors.length) {
  errors.forEach(e => console.log("  ERROR " + e));
  console.log(`\n✕ 校验失败：${errors.length} 项`);
  process.exit(1);
}
console.log("\n✓ 数据校验通过");

function* walk(dir, ext) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) yield* walk(p, ext);
    else if (!ext || name.endsWith(ext)) yield p;
  }
}
