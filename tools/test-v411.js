/* v4.11 规则用例（npm run test:v411）
   覆盖：证据链映射覆盖 59 货 / 依据与处置独立计分 / 蒙对标记 / 判断准确率 /
        社会影响账单与日志逐项一致 / 估算假设与来源 / 无精确状态泄露 /
        旧存档可读 / 核心数值与五档结局成就不变。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ITEMS, TRUTH_LABEL } from "../src/data/items.js";
import { ENDINGS } from "../src/data/endings.js";
import { ACHIEVEMENTS } from "../src/data/achievements.js";
import { SEASONS } from "../src/data/copy.js";
import { V410 } from "../src/game/v410.js";
import { BASES, BASIS_IDS, BASIS_LABELS, ACCEPTABLE_BASES, acceptableBases, isAcceptableBasis } from "../src/game/v411.js";
import { IMPACT_ASSUMPTIONS, buildDayImpact, buildRunImpact } from "../src/game/impact.js";
import { buildReview, basisStats } from "../src/game/review.js";
import { buildDayReview } from "../src/game/manager.js";
import { calcSellPrice } from "../src/game/pricing.js";
import { setS, S } from "../src/game/state.js";
import { storage, setRaw, getRaw } from "../src/services/storage.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ---------- 1. 证据链：五选一 + 映射覆盖 59 货 ---------- */
check("v4.11 判断依据固定五选一（气味/外观霉斑/触感/日期/切开看）",
  BASES.length === 5 && BASIS_IDS.join(",") === "smell,mold,touch,date,cut"
  && ["气味", "外观霉斑", "触感", "日期", "切开看"].every(l => Object.values(BASIS_LABELS).includes(l)),
  BASES.map(b => b.label).join("/"));
const ids = Object.keys(ITEMS);
const missing = ids.filter(id => !ACCEPTABLE_BASES[id]);
const extra = Object.keys(ACCEPTABLE_BASES).filter(id => !ITEMS[id]);
const badList = Object.entries(ACCEPTABLE_BASES).filter(([, list]) =>
  !Array.isArray(list) || !list.length || new Set(list).size !== list.length || list.some(b => !BASIS_IDS.includes(b)));
check("v4.11 可接受依据映射表覆盖 59 货且每项合法非空",
  ids.length === 59 && missing.length === 0 && extra.length === 0 && badList.length === 0,
  `items=${ids.length} map=${Object.keys(ACCEPTABLE_BASES).length}`);
check("v4.11 依据正确性按真实状态映射推导",
  isAcceptableBasis("apple1", "safe", "smell") === true
  && isAcceptableBasis("apple1", "safe", "date") === false
  && isAcceptableBasis("potato1", "toxin", "mold") === true
  && isAcceptableBasis("potato1", "toxin", "cut") === false
  && acceptableBases("apple1", "borderline").length >= 1,
  `apple1=${acceptableBases("apple1", "safe").join(",")}`);

/* ---------- 2. 依据与处置独立计分 / 蒙对 / 不改 P/H/T ---------- */
storage.clear();
globalThis.window = globalThis.window || { S: null };
const sess = await import("../src/game/session.js");
const stateMod = await import("../src/game/state.js");

function resetCase(id, truth, basis){
  sess.newGame(null, { mode:"free" });
  const st = stateMod.S;
  st.day = 2; st.phase = "day"; st.mode = "free"; st.seed = null; st.priceMod = 1;
  st.queue = [{ id, truth }];
  st.qi = 0; st.outcome = null; st.basisPick = basis || null;
  st.H = 70; st.P = 50; st.T = 60;
  st.stats = { intel:0, wasteSafe:0, accidents:0, kept:0 };
  st.ledger = { sold:0, dumped:0, intelSpent:0 };
  st.log = []; st.pending = []; st.carried = []; st.mistakes = [];
  st.supplier = { id:"zhang", name:"老张", trust:8 };
  st.intel = {};
  return st;
}

const a = resetCase("apple1", "safe", "smell");
sess.resolve("sell");
const logA = a.log[a.log.length - 1];
check("v4.11 处置对 + 依据对：两边独立记为正确，不标蒙对",
  logA.correct === true && logA.basisCorrect === true && logA.guessedRight === false
  && logA.basis === "smell" && logA.basisLabel === "气味",
  JSON.stringify({ c:logA.correct, b:logA.basisCorrect, g:logA.guessedRight }));

const b = resetCase("apple1", "safe", "date");
sess.resolve("sell");
const logB = b.log[b.log.length - 1];
check("v4.11 处置对 + 依据错：记为蒙对，处置仍正确",
  logB.correct === true && logB.basisCorrect === false && logB.guessedRight === true
  && /蒙对/.test(logB.note || ""),
  logB.note);

check("v4.11 依据不改变 P/H/T：同处置不同依据数值完全一致",
  a.P === b.P && a.H === b.H && a.T === b.T
  && JSON.stringify(logA.delta) === JSON.stringify(logB.delta),
  `P ${a.P}/${b.P} H ${a.H}/${b.H} T ${a.T}/${b.T}`);

const c = resetCase("apple1", "safe", "smell");
sess.resolve("discard");
const logC = c.log[c.log.length - 1];
check("v4.11 处置错 + 依据对：如实记为处置错、依据对",
  logC.correct === false && logC.basisCorrect === true && logC.guessedRight === false
  && /依据对但处置不对/.test(logC.note || ""),
  logC.note);

const d = resetCase("apple1", "safe", "date");
sess.resolve("discard");
const logD = d.log[d.log.length - 1];
check("v4.11 处置错 + 依据错：两边都错，不标蒙对",
  logD.correct === false && logD.basisCorrect === false && logD.guessedRight === false,
  JSON.stringify({ c:logD.correct, b:logD.basisCorrect, g:logD.guessedRight }));

/* 依据缺失（旧调用 / 模拟脚本）仍可结算，且不伪造依据结论 */
const e = resetCase("apple1", "safe", null);
sess.resolve("sell");
const logE = e.log[e.log.length - 1];
check("v4.11 未选依据的旧调用仍可结算，basisCorrect 为 null",
  logE.correct === true && logE.basis === null && logE.basisCorrect === null && logE.guessedRight === false);

/* 旧版直接调用 resolve(action) 也兼容；UI 会强制先选依据 */
const f = resetCase("apple1", "safe", "touch");
sess.resolve("sell", "date");
check("v4.11 显式传入依据优先于存档暂选依据",
  f.log[f.log.length - 1].basis === "date" && f.log[f.log.length - 1].basisCorrect === false
  && f.log[f.log.length - 1].guessedRight === true);

/* ---------- 3. 复盘判断准确率 / 蒙对统计 ---------- */
const sampleLog = [
  { day:1, id:"A", action:"sell", correct:true, basisCorrect:true, guessedRight:false, waste:false, truth:"safe", intel:[], delta:{}, delayed:0 },
  { day:1, id:"B", action:"sell", correct:true, basisCorrect:false, guessedRight:true, waste:false, truth:"safe", intel:[], delta:{}, delayed:0 },
  { day:1, id:"C", action:"discard", correct:false, basisCorrect:true, guessedRight:false, waste:false, truth:"microbe", intel:[], delta:{}, delayed:0 },
  { day:1, id:"D", action:"discard", correct:false, basisCorrect:false, guessedRight:false, waste:false, truth:"toxin", intel:[], delta:{}, delayed:0 }
];
const rv = buildReview(sampleLog);
check("v4.11 判断准确率：处置与依据都对 1/4 = 25%，依据正确 2/4 = 50%，蒙对 1 件",
  rv.basis.disposalCorrect === 2 && rv.basis.answered === 4 && rv.basis.basisCorrect === 2
  && rv.basis.judgeAccuracy === 25 && rv.basis.basisAccuracy === 50 && rv.basis.guessedRight === 1,
  JSON.stringify(rv.basis));
check("v4.11 复盘策略提示包含蒙对提醒",
  rv.tips.some(t => /蒙对/.test(t)), rv.tips.join(" | ").slice(0, 60));
const drv = buildDayReview(1, sampleLog, { sold:2, dumped:2, intelSpent:0 });
check("v4.11 日终复盘携带依据统计与判断准确率",
  drv.basis && drv.basis.judgeAccuracy === 25 && drv.basis.guessedRight === 1
  && drv.mistakes.length === 2 && drv.mistakes[0].basisCorrect === true,
  JSON.stringify({ j:drv.basis.judgeAccuracy, g:drv.basis.guessedRight }));

/* 旧日志没有依据字段：不产生 NaN，分母只算有依据记录的 */
const legacyStats = basisStats([
  { correct:true, basisCorrect:undefined },
  { correct:false, basisCorrect:null }
]);
check("v4.11 旧日志无依据字段时判断准确率为空而非 NaN",
  legacyStats.answered === 0 && legacyStats.judgeAccuracy === null && legacyStats.basisAccuracy === null);

/* ---------- 4. 社会影响账单：数字与日志逐项一致 ---------- */
const dayLogs = [
  { day:2, id:"X", action:"discard", waste:true, delayed:0, correct:false },
  { day:2, id:"Y", action:"discard", waste:false, delayed:0, correct:true },
  { day:2, id:"Z", action:"ret", waste:false, delayed:0, correct:true },
  { day:2, id:"W", action:"sell", waste:false, delayed:1, correct:false },
  { day:2, id:"V", action:"keep", waste:false, delayed:0, correct:true },
  { day:1, id:"OLD", action:"discard", waste:true, delayed:2, correct:false }
];
const ledger = { sold:1, dumped:3, intelSpent:0 };
const imp = buildDayImpact(2, dayLogs, ledger);
const day2 = dayLogs.filter(x => x.day === 2);
check("v4.11 本日账单数字与当日日志逐项一致",
  imp.wasted === day2.filter(x => x.action === "discard").length
  && imp.wastedSafe === day2.filter(x => x.action === "discard" && x.waste).length
  && imp.returned === day2.filter(x => x.action === "ret").length
  && imp.incidents === day2.filter(x => x.delayed > 0).length
  && imp.wasted === 2 && imp.wastedSafe === 1 && imp.returned === 1 && imp.incidents === 1,
  JSON.stringify({ w:imp.wasted, ws:imp.wastedSafe, r:imp.returned, i:imp.incidents }));
check("v4.11 本日账单重量与碳排按写明假设换算（0.5 kg/份 · 2.5 kg CO2e/kg）",
  IMPACT_ASSUMPTIONS.weightKgPerPortion === 0.5 && IMPACT_ASSUMPTIONS.carbonKgPerKg === 2.5
  && imp.weightKg === 1.5 && imp.carbonKg === 3.8 && imp.ledgerDumped === ledger.dumped,
  `kg=${imp.weightKg} co2=${imp.carbonKg} ledgerDumped=${imp.ledgerDumped}`);
check("v4.11 账单标注估算、写明假设与来源名、分享文案可复制",
  /估算/.test(imp.shareText) && /估算/.test(imp.assumptionsText)
  && imp.assumptionsText.includes("中国食物成分表") && imp.assumptionsText.includes("FAO")
  && imp.shareText.includes("浪费 2 份") && imp.shareText.includes("退货 1 份")
  && imp.shareText.includes("事故 1 次") && imp.shareText.includes("1.5 kg") && imp.shareText.includes("3.8 kg CO2e"),
  imp.shareText);
const runImp = buildRunImpact(dayLogs);
check("v4.11 本局账单聚合全部日志且与逐日口径一致",
  runImp.wasted === 3 && runImp.wastedSafe === 2 && runImp.returned === 1
  && runImp.incidents === 2 && runImp.weightKg === 2 && runImp.carbonKg === 5,
  JSON.stringify({ w:runImp.wasted, ws:runImp.wastedSafe, r:runImp.returned, i:runImp.incidents, kg:runImp.weightKg, co2:runImp.carbonKg }));

/* ---------- 5. 无精确状态 / 档位名泄露 ---------- */
const truthLabels = Object.values(TRUTH_LABEL);
check("v4.11 依据名称不含精确状态或档位名",
  Object.values(BASIS_LABELS).every(l => truthLabels.every(t => !l.includes(t) && !t.includes(l))),
  Object.values(BASIS_LABELS).join("/"));
const gameUi = read("src/ui/game.js");
check("v4.11 界面不引用可接受依据映射表，只渲染五个中性 chips",
  !/acceptableBases|ACCEPTABLE_BASES|TRUTH_LABEL/.test(gameUi.split("basisRow")[1].split("act-grid")[0] || "")
  && /BASES\.map/.test(gameUi) && /basis-chip/.test(gameUi));
check("v4.11 影响账单纯本地，不联网 / 不读 Key / 不依赖 KV",
  !/fetch\s*\(|localStorage|apiKey|QCR_KV|QCR_AI/.test(read("src/game/impact.js"))
  && !/fetch\s*\(|localStorage|apiKey|QCR_KV|QCR_AI/.test(read("src/ui/impact.js")));

/* ---------- 6. 旧存档可读（v4.10 无 basis 字段） ---------- */
storage.clear();
sess.newGame(null, { mode:"daily", seed: 1111, dateKey: "v411-old" });
const fresh = stateMod.S;
fresh.day = 2; fresh.phase = "day"; fresh.qi = 1;
fresh.log = [{ day:1, idx:1, id:"磕碰苹果", truth:"safe", intel:[], action:"sell", correct:true, waste:false, delta:{h:0,t:3,p:12}, delayed:0, note:"安全货正常流通", agent:"多酚氧化酶 · 酶促褐变", source:"食品化学常识", result:"卖掉了", carried:false, overnightDir:null }];
delete fresh.basisPick;
fresh.log.forEach(x => { delete x.basis; delete x.basisLabel; delete x.basisCorrect; delete x.guessedRight; });
setRaw("qcr_save_v3", JSON.stringify(fresh));
const loaded = sess.load();
check("v4.11 旧存档（无 basisPick / 无 basis 字段）可读取并补齐兼容字段",
  loaded === true && stateMod.S && stateMod.S.basisPick === null
  && stateMod.S.log.length === 1 && stateMod.S.log[0].basis === undefined,
  `loaded=${loaded} log=${stateMod.S && stateMod.S.log.length}`);
const oldReview = buildReview(stateMod.S.log);
const oldDay = buildDayReview(1, stateMod.S.log, { sold:1, dumped:0, intelSpent:0 });
const oldImpact = buildDayImpact(1, stateMod.S.log, { sold:1, dumped:0, intelSpent:0 });
check("v4.11 旧存档复盘 / 账单不报错且判断准确率为空、账单为 0",
  oldReview.basis.answered === 0 && oldReview.basis.judgeAccuracy === null
  && oldDay.basis.answered === 0 && oldImpact.wasted === 0 && oldImpact.returned === 0 && oldImpact.weightKg === 0,
  `answered=${oldReview.basis.answered} kg=${oldImpact.weightKg}`);
check("v4.11 存档键仍为 qcr_save_v3（未改键名）",
  read("src/game/session.js").includes('const SAVE_KEY = "qcr_save_v3"')
  && !!getRaw("qcr_save_v3"));

/* ---------- 7. 核心数值 / 五档 / 结局 / 成就不变 ---------- */
const truthCounts = ["safe", "borderline", "microbe", "toxin", "lethal"].map(t => Object.values(ITEMS).filter(i => i.truth === t).length);
check("v4.11 五档构成不变（13/8/14/19/5）、13 结局、13 成就",
  truthCounts.join(",") === "13,8,14,19,5" && Object.keys(ENDINGS).length === 13 && ACHIEVEMENTS.length === 13,
  truthCounts.join("/"));
setS({ priceMod: 0.85, queue: [{ id:"apple1" }], season:"autumn" });
const low = calcSellPrice();
setS({ priceMod: 1.15, queue: [{ id:"apple1" }], season:"autumn" });
const high = calcSellPrice();
setS({ priceMod: 1, queue: [{ id:"apple1" }], season:"autumn" });
const flat = calcSellPrice();
check("v4.11 售价仍为 0.85–1.15×12、季节风险与退货常量不变",
  low === Math.round(12 * 0.85) && flat === 12 && high === Math.round(12 * 1.15)
  && SEASONS.spring.risk === 1.25 && SEASONS.summer.risk === 1.35 && SEASONS.autumn.risk === 1 && SEASONS.winter.risk === 0.8
  && V410.RETURN_COST === 6 && V410.RETURN_TRUST_PENALTY === 1 && V410.RETURN_LAST_DAY === 4,
  `${low}/${flat}/${high}`);
const g = resetCase("apple1", "safe", "smell");
sess.resolve("sell");
check("v4.11 核心处置数值不变：安全货卖出利润 +12、信任 +3",
  g.P === 62 && g.T === 63 && g.H === 70 && g.ledger.sold === 1,
  `P=${g.P} T=${g.T} H=${g.H}`);

/* ---------- 汇总 ---------- */
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("失败项：" + failed.map(f => f.name).join("、"));
  process.exit(1);
}
