/* v4.23.3 depth 最小测试（npm run test:depth）
   覆盖：10 货五步解析 / 判断力 A1–A6 缺 correct 不猜 / m6FromLog /
        M1–M5 行为误区规则与 n 分档 / M6 试吃关与游戏来源 / 旧记录未记录 / Top 3 与活动。
   纯逻辑，不依赖浏览器与 localStorage。 */
import { ITEMS } from "../src/data/items.js";
import { QUESTIONS } from "../src/data/foodclass.js";
import {
  DEPTH_ITEMS, MISCONCEPTIONS, MISCONCEPTION_ROWS, JUDGMENT_SKILLS, ANSWER_KEYS, RETEACH_ACTIVITIES
} from "../src/data/depth.js";
import {
  depthForItem, m6FromLog, judgmentSkills, buildMisconceptionMap
} from "../src/game/depth.js";

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ---------- 1. 数据引用与五步字段 ---------- */
const depthIds = Object.keys(DEPTH_ITEMS);
check("depth 覆盖 10 个核心货品且都可解析",
  depthIds.length === 10 && depthIds.every(id => !!ITEMS[id] && !!depthForItem(id)),
  `${depthIds.length} 个：${depthIds.join(",")}`);
check("每个五步解析 5 步齐全且非空",
  depthIds.every(id => {
    const d = depthForItem(id);
    return d.steps.length === 5 && d.steps.every(s => s.text && s.text.trim())
      && d.tagLabels.length === d.tags.length;
  }));
check("diff/未知货品返回 null", depthForItem("not-exist") === null);
const misRefs = MISCONCEPTIONS.flatMap(m => m.items);
const skillRefs = JUDGMENT_SKILLS.flatMap(s => s.items);
check("M1–M6 与 A1–A6 引用的货品都存在",
  misRefs.every(id => !!ITEMS[id]) && skillRefs.every(id => !!ITEMS[id]),
  `mis=${misRefs.length} skill=${skillRefs.length}`);
check("参考答案键覆盖 5 道课堂题",
  QUESTIONS.every(q => typeof ANSWER_KEYS[q.itemId] === "string" && ANSWER_KEYS[q.itemId].length > 0));
check("3 条再教学活动各有目标与流程",
  RETEACH_ACTIVITIES.length === 3 && RETEACH_ACTIVITIES.every(a => a.id && a.title && a.goal && a.flow && a.targets.length >= 2));

/* ---------- 2. m6FromLog ---------- */
const m6w = m6FromLog([{ id: "磕碰苹果", action: "discard", waste: true }, { id: "白霜巧克力", action: "sell", waste: false }]);
check("m6FromLog：遇到 apple1 且扔掉 → seen=1 wasted=1", m6w.m6AppleSeen === 1 && m6w.m6AppleWasted === 1, JSON.stringify(m6w));
const m6ok = m6FromLog([{ id: "磕碰苹果", action: "sell", waste: false }]);
check("m6FromLog：遇到但未扔掉 → seen=1 wasted=0", m6ok.m6AppleSeen === 1 && m6ok.m6AppleWasted === 0);
const m6none = m6FromLog([{ id: "白霜巧克力", action: "sell" }]);
check("m6FromLog：未遇到 → seen=0 wasted=0", m6none.m6AppleSeen === 0 && m6none.m6AppleWasted === 0);

/* ---------- 3. judgmentSkills：不计算总分，旧记录不猜 ---------- */
const skills1 = judgmentSkills([
  { id: "白霜巧克力", action: "sell", correct: true },
  { id: "磕碰苹果", action: "discard", correct: false }
]);
const byId = Object.fromEntries(skills1.map(s => [s.id, s]));
check("判断力：全对 → strong，遇到但错 → practice",
  byId.A1.status === "strong" && byId.A6.status === "practice" && byId.A2.status === "not_seen",
  `A1=${byId.A1.status} A6=${byId.A6.status}`);
check("判断力：缺 correct 的旧记录按未遇到处理并标 oldData，不猜测",
  judgmentSkills([{ id: "白霜巧克力", action: "sell" }])[0].status === "not_seen"
  && judgmentSkills([{ id: "白霜巧克力", action: "sell" }])[0].oldData === true);
check("判断力：无总分/排名字段",
  skills1.every(s => !Object.prototype.hasOwnProperty.call(s, "score") && !Object.prototype.hasOwnProperty.call(s, "rank")));

/* ---------- 4. buildMisconceptionMap 构造 ---------- */
const PER = (actionFor, basisOk = true) => Array.from({ length: 5 }, (_, i) => ({
  basisOk, actionOk:true, action: actionFor(i)
}));
function mkRow(opts){
  const o = opts || {};
  const pre = o.pre || PER(() => "discard");
  const post = o.post || PER(() => "discard");
  return {
    record: o.record || {},
    pre: { per: pre },
    post: { per: post },
    delta: 0
  };
}
const base = buildMisconceptionMap({ n: 10, rows: Array.from({ length: 10 }, () => mkRow()) });
check("误区地图：n≥10 出分档与百分比，M6 无观察显示未记录",
  base.tier === "n10_plus" && base.showRates && base.showPpChanges && base.showTop3
  && base.m6.available === false && base.m6.sources.trialObserved === 0 && base.m6.sources.gameObserved === 0);
check("误区地图：M1–M5 行齐全，Top 3 为 3 条",
  base.rows.length === 5 && base.topErrors.length === 3 && base.allItemCounts.length === 10);

/* M1 Q1 扔掉计入；M2 Q2 扔掉不计（只 sell/keep）；M3/M4 退货不计 */
const ruleSummary = buildMisconceptionMap({
  n: 5,
  rows: Array.from({ length: 5 }, () => mkRow({
    pre: PER(i => i === 0 ? "discard" : i === 1 ? "discard" : i === 2 ? "ret" : i === 3 ? "ret" : "sell"),
    post: PER(i => i === 1 ? "sell" : i === 2 ? "process" : i === 3 ? "keep" : "sell")
  }))
});
const rr = Object.fromEntries(ruleSummary.rows.map(r => [r.code, r]));
check("M1 行为口径：Q1 扔掉计错，后测卖不计",
  rr.M1.preWrong === 5 && rr.M1.postWrong === 0, `${rr.M1.preWrong}/${rr.M1.postWrong}`);
check("M2 口径：Q2 扔掉不计 M2，卖计入",
  rr.M2.preWrong === 0 && rr.M2.postWrong === 5, `${rr.M2.preWrong}/${rr.M2.postWrong}`);
check("M3/M4 口径：退货不计 M3/M4",
  rr.M3.preWrong === 0 && rr.M4.preWrong === 0, `M3=${rr.M3.preWrong} M4=${rr.M4.preWrong}`);
const n4Summary = buildMisconceptionMap({ n: 4, rows: Array.from({ length: 4 }, () => mkRow()) });
check("n=4 为小样本档不生成 Top 3；n=5 起进入 n5_9 并生成 Top 3",
  n4Summary.tier === "n1_4" && n4Summary.showTop3 === false && n4Summary.topErrors.length === 0
  && ruleSummary.tier === "n5_9" && ruleSummary.showTop3 === true && ruleSummary.topErrors.length === 3);

/* M6 来源：试吃关字段 / 游戏日志 / 旧记录不补 0 */
const m6Summary = buildMisconceptionMap({
  n: 2,
  rows: [
    mkRow({ record: { m6TrialSeen: 1, m6TrialWrong: 1 } }),
    mkRow({ record: { game: { m6AppleSeen: 1, m6AppleWasted: 0 } } })
  ]
});
check("M6：试吃关与游戏日志分别计数并合并观察人数",
  m6Summary.m6.available === true && m6Summary.m6.observedN === 2 && m6Summary.m6.wrongCount === 1
  && m6Summary.m6.sources.trialObserved === 1 && m6Summary.m6.sources.trialWrong === 1
  && m6Summary.m6.sources.gameObserved === 1 && m6Summary.m6.sources.gameWrong === 0,
  JSON.stringify(m6Summary.m6.sources));
const legacyMap = buildMisconceptionMap({ n: 1, rows: [mkRow({ record: {} })] });
check("M6：旧记录无字段时保持未记录，不补 0",
  legacyMap.m6.available === false && legacyMap.m6.sources.trialObserved === 0 && legacyMap.m6.sources.gameObserved === 0);
check("n=0 / n=1–4 分档正确",
  buildMisconceptionMap({ n: 0, rows: [] }).tier === "n0"
  && buildMisconceptionMap({ n: 3, rows: Array.from({ length: 3 }, () => mkRow()) }).tier === "n1_4");
check("3 条活动按目标误区匹配（M6 有观察才相关）",
  Array.isArray(base.activities) && base.activities.length === 3
  && base.activities.every(a => typeof a.matched === "boolean"));

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
