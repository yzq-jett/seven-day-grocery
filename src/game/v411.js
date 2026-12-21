/* v4.11 证据链：五种判断依据 + 每种货的可接受依据映射表。
   集中在这一处，回滚或调整口径只改这里；validate 会核对 59 份货全部覆盖。
   可接受依据按「真实状态 + 题面/信息标签里的可见线索」推导：
   - 不改变 P/H/T、事故概率、售价、结局与成就；
   - 界面只展示五个中性依据名，不展示真实状态、档位名或本表内容。 */
import { ITEMS } from "../data/items.js";

const BASES = [
  { id:"smell", label:"气味" },
  { id:"mold", label:"外观霉斑" },
  { id:"touch", label:"触感" },
  { id:"date", label:"日期" },
  { id:"cut", label:"切开看" }
];
const BASIS_IDS = BASES.map(b => b.id);
const BASIS_LABELS = BASES.reduce((acc, b) => { acc[b.id] = b.label; return acc; }, {});

/* 每种货的可接受依据（五选一依据 id 列表）。
   键覆盖 ITEMS 全部 59 份货；每项都能从题面、信息标签与真实状态找到对应线索。 */
const ACCEPTABLE_BASES = {
  banana1:["smell","mold","touch"],
  flour1:["smell","mold","touch"],
  apple1:["smell","mold","touch"],
  strawberry1:["smell","mold","date"],
  greens1:["smell","mold","touch"],
  tomato1:["mold","touch","cut"],
  potato1:["mold"],
  watermelon1:["touch","date","cut"],
  apple2:["smell","mold","touch"],
  orange1:["mold","cut"],
  rice1:["smell","mold","touch"],
  garlic1:["mold","touch"],
  peanut1:["smell","mold"],
  corn1:["smell","mold","date"],
  tremella1:["smell","mold","date"],
  strawberry2:["mold","touch","date"],
  rice2:["smell","touch"],
  greens2:["smell","touch"],
  orange2:["mold","touch"],
  banana2:["smell","mold","touch","cut"],
  apple3:["smell","mold","touch"],
  waxApple:["smell","mold","touch"],
  coldTomato:["touch","date","cut"],
  sugarcane:["smell","cut"],
  sweetpotato:["smell","mold","cut"],
  soymilk:["smell","mold","date"],
  greenbean:["mold","touch","date"],
  daylily:["smell","date"],
  pickle:["touch","date"],
  woodear:["mold","touch","date"],
  egg:["mold","date","cut"],
  rawmilk:["smell","date"],
  farmoil:["smell","mold","date"],
  greentomato:["mold","touch"],
  almond:["smell","mold"],
  ginger:["smell","mold","touch"],
  deadcrab:["smell","touch","date"],
  honey:["smell","mold","touch","date"],
  chocolate:["smell","mold"],
  yogurt:["smell","mold","date"],
  chive:["smell","mold","date"],
  cowpea:["mold","touch","date"],
  grape1:["smell","mold","date"],
  grape2:["smell","mold","touch","cut"],
  peach:["smell","mold","touch"],
  cucumber:["smell","mold","date"],
  mushroom:["smell","mold","touch","date"],
  lotus:["smell","mold","cut"],
  lychee:["smell","mold","date"],
  egg2:["mold","date"],
  chicken:["smell","mold","touch","date"],
  ricebowl:["smell","touch","date"],
  salad:["smell","touch","date"],
  peanut2:["smell","mold","touch","date"],
  persimmon:["smell","mold","touch"],
  ginkgo:["date","cut"],
  cassava:["mold","date","cut"],
  fern:["smell","date"],
  sprout:["mold","date"]
};

/* 真实状态变化（季节调整 / 留夜降级）后的兜底可接受依据：
   只在原映射缺少该状态的线索时并入，保证任何状态下都至少有一条可接受依据。 */
const TRUTH_FALLBACK_BASES = {
  safe:["smell","mold","touch"],
  borderline:["touch","date","cut"],
  microbe:["smell","mold","cut"],
  toxin:["smell","mold","date"],
  lethal:["cut","smell","date"]
};

function acceptableBases(id, truth){
  const base = ACCEPTABLE_BASES[id];
  const t = truth || (ITEMS[id] && ITEMS[id].truth) || "safe";
  if(!base) return (TRUTH_FALLBACK_BASES[t] || TRUTH_FALLBACK_BASES.safe).slice();
  if(!truth || !ITEMS[id] || ITEMS[id].truth === truth) return base.slice();
  return Array.from(new Set(base.concat(TRUTH_FALLBACK_BASES[t] || [])));
}
function basisLabel(id){ return BASIS_LABELS[id] || "未选"; }
function isAcceptableBasis(id, truth, basisId){
  return BASIS_IDS.includes(basisId) && acceptableBases(id, truth).includes(basisId);
}

export {
  BASES, BASIS_IDS, BASIS_LABELS, ACCEPTABLE_BASES, TRUTH_FALLBACK_BASES,
  acceptableBases, basisLabel, isAcceptableBasis
};
