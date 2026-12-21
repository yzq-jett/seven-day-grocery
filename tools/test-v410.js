/* v4.10 规则用例（npm run test:v410）
   覆盖：退货扣 6 且供货商信誉 −1 / 文案一致 / 留夜方向只出现两种且不含精确状态与档位 /
        售价与事故概率不变 / 复盘含方向。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ITEMS, TRUTH_LABEL } from "../src/data/items.js";
import { DAYS } from "../src/data/days.js";
import { SEASONS } from "../src/data/copy.js";
import { V410 } from "../src/game/v410.js";
import { degrade, overnightDirection, isOvernightDirection } from "../src/game/rules.js";
import { calcSellPrice, supplierLieProb } from "../src/game/pricing.js";
import { effectiveTrust, statOf, recordSupplierReturn } from "../src/game/suppliers.js";
import { buildDayReview } from "../src/game/manager.js";
import { storage } from "../src/services/storage.js";
import { setS } from "../src/game/state.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ---------- 1. 数值集中 ---------- */
check("v4.10 常量集中：退货 P−6 / 信誉 −1 / 前四天 / 两种方向",
  V410.RETURN_COST === 6 && V410.RETURN_TRUST_PENALTY === 1 && V410.RETURN_LAST_DAY === 4
  && V410.OVERNIGHT_WORSE === "比昨天更差" && V410.OVERNIGHT_SAME === "和昨天一样",
  JSON.stringify(V410));

/* ---------- 2. 留夜方向：只出现两种，不含精确状态/档位 ---------- */
const TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];
const dirs = TRUTHS.map(t => overnightDirection(t, degrade(t)));
check("v4.10 留夜方向映射：安全/临界变差，其余不变",
  dirs[0] === "比昨天更差" && dirs[1] === "比昨天更差" && dirs[2] === "和昨天一样"
  && dirs[3] === "和昨天一样" && dirs[4] === "和昨天一样", dirs.join(" / "));
const dirSet = new Set(dirs);
check("v4.10 留夜方向只出现两种", dirSet.size === 2 && [...dirSet].every(isOvernightDirection), [...dirSet].join(" / "));
const labelWords = Object.values(TRUTH_LABEL);
check("v4.10 留夜方向不含精确隐藏状态/档位名",
  dirs.every(d => d !== "安全" && d !== "临界" && !/变质|致命|微生物|毒素|无解药/.test(d)
    && labelWords.every(l => !d.includes(l))));
check("v4.10 留夜降级规则不变：safe→borderline、borderline→microbe，其余不变",
  degrade("safe") === "borderline" && degrade("borderline") === "microbe"
  && degrade("microbe") === "microbe" && degrade("toxin") === "toxin" && degrade("lethal") === "lethal");

/* ---------- 3. 售价与事故概率不变 ---------- */
setS({ priceMod: 0.85, queue: [{ id: "apple1" }, { id: "banana1" }], season: "autumn" });
const sellLow = 12 * 0.85;
setS({ priceMod: 1.15, queue: [{ id: "apple1" }], season: "autumn" });
const sellHigh = 12 * 1.15;
setS({ priceMod: 1, queue: [{ id: "apple1" }], season: "autumn" });
const sellFlat = 12;
check("v4.10 次日售价仍为 0.85–1.15×12，无隔夜溢价",
  calcSellPrice() === Math.round(sellFlat)
  && calcSellPrice !== undefined
  && (setS({ priceMod: 0.85 }), calcSellPrice() === Math.round(sellLow))
  && (setS({ priceMod: 1.15 }), calcSellPrice() === Math.round(sellHigh)),
  `${Math.round(sellLow)} / ${Math.round(sellFlat)} / ${Math.round(sellHigh)}`);
const riskProbs = ["spring", "summer", "autumn", "winter"].map(k => Math.min(0.7, 0.3 * SEASONS[k].risk));
check("v4.10 季节事故概率不变（0.24–0.405）",
  SEASONS.spring.risk === 1.25 && SEASONS.summer.risk === 1.35 && SEASONS.autumn.risk === 1 && SEASONS.winter.risk === 0.8
  && Math.min(...riskProbs) === 0.24 && Math.max(...riskProbs) === 0.405,
  riskProbs.join(" / "));
setS(null);

/* ---------- 4. 退货扣 6 且信誉 −1（真实 session.resolve） ---------- */
storage.clear();
globalThis.window = globalThis.window || { S: null };
const sess = await import("../src/game/session.js");
const stateMod = await import("../src/game/state.js");
sess.newGame(null, { mode: "daily", seed: 1040, dateKey: "v410-return" });
const S = stateMod.S;
S.day = 2; S.phase = "day";
S.queue = [{ id: "apple1", truth: "safe" }];
S.qi = 0; S.outcome = null;
S.H = 70; S.P = 50; S.T = 60;
S.stats = { intel: 0, wasteSafe: 0, accidents: 0, kept: 0 };
S.ledger = { sold: 0, dumped: 0, intelSpent: 0 };
S.log = [];
S.supplier = { id: "zhang", name: "老张", trust: effectiveTrust({ id: "zhang", trust: 8 }) };
const trustBefore = S.supplier.trust;
const lieBefore = supplierLieProb(S.supplier);
sess.resolve("ret");
const log0 = S.log[S.log.length - 1];
check("v4.10 退货：利润固定 −6，H/T 不变，不计 wasteSafe",
  S.P === 44 && S.H === 70 && S.T === 60 && S.stats.wasteSafe === 0
  && log0 && log0.delta && log0.delta.p === -6 && log0.delta.h === 0 && log0.delta.t === 0,
  `P=${S.P} H=${S.H} T=${S.T} wasteSafe=${S.stats.wasteSafe} delta=${JSON.stringify(log0 && log0.delta)}`);
check("v4.10 退货：当前供货商信誉 −1，并落盘累计",
  trustBefore === 8 && S.supplier.trust === 7
  && statOf("zhang").returns === 1 && statOf("zhang").trustPenalty === 1
  && effectiveTrust({ id: "zhang", trust: 8 }) === 7,
  `trust ${trustBefore}→${S.supplier.trust} · penalty=${statOf("zhang").trustPenalty}`);
check("v4.10 退货：回执与日志包含 −6 与信誉 −1",
  /利润 −6/.test(log0.result) && /供货商信誉/.test(log0.result)
  && /供货商信誉 −1/.test(log0.note || ""), log0.result);
check("v4.10 退货：信誉降低后说谎概率按原公式上升",
  Math.abs(lieBefore - 0.10) < 1e-9 && Math.abs(supplierLieProb(S.supplier) - 0.15) < 1e-9,
  `${lieBefore}→${supplierLieProb(S.supplier)}`);

/* 前四天限制：UI 使用同一常量；第 5 天逻辑保持原规则（不在 resolve 里额外放行） */
check("v4.10 退货：仅前四天可退的 UI 限制仍引用集中常量",
  /S\.day > V410\.RETURN_LAST_DAY/.test(read("src/ui/game.js")) && V410.RETURN_LAST_DAY === 4);
/* 连续退货累加并下限 0 */
S.P = 50; S.queue = [{ id: "apple1", truth: "safe" }]; S.qi = 0;
S.supplier = { id: "zhang", name: "老张", trust: effectiveTrust({ id: "zhang", trust: 8 }) };
recordSupplierReturn("zhang");
check("v4.10 退货：信誉累计扣减且下限 0",
  effectiveTrust({ id: "zhang", trust: 8 }) === 6
  && effectiveTrust({ id: "li", trust: 2 }) >= 0,
  `zhang=${effectiveTrust({ id: "zhang", trust: 8 })}`);

/* ---------- 5. 留夜次日出队：方向进队列但不泄露精确状态 ---------- */
storage.clear();
sess.newGame(null, { mode: "daily", seed: 1040, dateKey: "v410-night" });
const S2 = stateMod.S;
S2.day = 2; S2.mode = "free"; S2.season = "autumn"; S2.seed = null;
S2.days = DAYS.slice();
S2.carried = [
  { id: "apple1", truth: "safe" },
  { id: "tomato1", truth: "borderline" },
  { id: "flour1", truth: "toxin" }
];
sess.startDay();
const carriedQ = S2.queue.filter(x => x.carried);
const dirsOut = carriedQ.map(x => x.overnightDir);
check("v4.10 次日队列：每份留夜货只带两种方向之一",
  carriedQ.length === 3 && dirsOut.every(isOvernightDirection)
  && carriedQ[0].overnightDir === "比昨天更差" && carriedQ[1].overnightDir === "比昨天更差"
  && carriedQ[2].overnightDir === "和昨天一样" && carriedQ[0].truth === "borderline"
  && carriedQ[1].truth === "microbe" && carriedQ[2].truth === "toxin",
  dirsOut.join(" / "));
check("v4.10 次日售价仍按 priceMod×12，无隔夜溢价（startDay 后）",
  S2.priceMod >= 0.85 && S2.priceMod <= 1.15 && calcSellPrice() === Math.round(12 * S2.priceMod),
  `priceMod=${S2.priceMod.toFixed(3)} price=${calcSellPrice()}`);

/* ---------- 6. 复盘含方向 ---------- */
const rv = buildDayReview(2, [{
  day: 2, id: "磕碰苹果", action: "sell", correct: false, waste: false, truth: "borderline",
  overnightDir: "比昨天更差", delta: { h: -8, t: -5, p: 0 }, note: "x", result: "x"
}], { sold: 1, dumped: 0, intelSpent: 0 });
check("v4.10 日终复盘：包含留夜方向与误判方向",
  Array.isArray(rv.overnight) && rv.overnight.length === 1 && rv.overnight[0].dir === "比昨天更差"
  && rv.mistakes[0].overnightDir === "比昨天更差" && rv.lossItems[0].overnightDir === "比昨天更差",
  JSON.stringify(rv.overnight));
check("v4.10 日终复盘 UI：有「昨夜存货」方向段",
  /dayReviewOvernight/.test(read("src/ui/manager.js")) && /昨夜存货/.test(read("src/ui/manager.js")));

/* ---------- 7. 文案与手册一致 ---------- */
const gameSrc = read("src/ui/game.js");
const sourceSrc = read("src/data/sources.js");
const drawerSrc = read("src/ui/drawers.js");
const modulesSrc = read("src/ui/modules.js");
const reviewSrc = read("src/game/review.js");
const sessionSrc = read("src/game/session.js");
const retLines = sourceSrc.match(/ret:\s*\[([\s\S]*?)\]/)[1].match(/"[^"]*"/g) || [];
check("v4.10 文案一致：所有退货回执都写利润 −6 与供货商信誉 −1",
  retLines.length === 4 && retLines.every(l => l.includes("利润 −6") && l.includes("供货商信誉 −1")),
  `${retLines.length} 条`);
check("v4.10 文案一致：按钮、手册、供货商档案、复盘提示均用集中常量，无旧 −3",
  /V410\.RETURN_COST/.test(gameSrc) && /供货商信誉/.test(gameSrc)
  && !/利润 −3/.test(gameSrc) && !/S\.P -= 3/.test(sessionSrc)
  && /退货规则/.test(drawerSrc) && /V410\.RETURN_COST/.test(drawerSrc)
  && /退货每次扣当前供货商信誉/.test(modulesSrc) && /V410\.RETURN_COST/.test(modulesSrc)
  && /V410\.RETURN_COST/.test(reviewSrc));

/* ---------- 汇总 ---------- */
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("失败项：" + failed.map(f => f.name).join("、"));
  process.exit(1);
}
