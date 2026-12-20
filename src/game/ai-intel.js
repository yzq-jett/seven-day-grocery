/* v4.7 AI 情报（第 4 渠道）
   - 每次购买给出「状态区间 + 风险提示 + 可信度（高/中/低）」；
   - 误判概率常量 AI_INTEL_WRONG_RATE 可调，默认 0.2；
   - 可信度独立抽取，误判与正确结果使用同一套文案结构与三档分布，UI 不泄露对错；
   - 不输出处置建议、不判断能不能吃、不暴露精确隐藏状态。 */
import { TRUTH_LABEL } from "../data/items.js";
import { rnd } from "./random.js";

const AI_INTEL_WRONG_RATE = 0.2;
const AI_INTEL_MAX_PER_RUN = 2;
const CONFIDENCE_LABELS = ["高", "中", "低"];
const TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];

/* 状态区间始终覆盖相邻两档，不给出单一精确状态 */
const BANDS = [
  { low:"safe", high:"borderline", risk:"偏低", hint:"目前只看到常规外观信号，暂未出现明显高风险迹象；存放时间与温度会影响后续状态。" },
  { low:"borderline", high:"microbe", risk:"中等", hint:"处于容易随时间变化的区间，温度与存放时长会放大风险，外观可能不足以说明问题。" },
  { low:"microbe", high:"toxin", risk:"偏高", hint:"已出现变质相关风险信号；不同变质类型的耐热性差异很大，单凭外观难以区分。" },
  { low:"toxin", high:"lethal", risk:"高", hint:"存在严重风险信号，部分毒素无色无味且耐热，外观正常也不代表没有风险。" }
];
const CORRECT_BAND = { safe:0, borderline:1, microbe:2, toxin:3, lethal:3 };

function bandContains(band, truth){
  const i = TRUTHS.indexOf(truth);
  const lo = TRUTHS.indexOf(band.low);
  const hi = TRUTHS.indexOf(band.high);
  return i >= lo && i <= hi;
}
function bandRange(band){
  return TRUTH_LABEL[band.low] + " ～ " + TRUTH_LABEL[band.high];
}
function confidenceFor(r){
  const v = (typeof r === "number" && isFinite(r)) ? Math.max(0, Math.min(0.999999, r)) : 0;
  return v < 1 / 3 ? "高" : v < 2 / 3 ? "中" : "低";
}

/* 纯函数：truth 为隐藏真实状态，rand 可注入（默认走对局随机源，固定种子可复现） */
function aiIntelVerdict(truth, rand, opts){
  const randFn = typeof rand === "function" ? rand : rnd;
  const wrongRate = opts && typeof opts.wrongRate === "number" ? opts.wrongRate : AI_INTEL_WRONG_RATE;
  /* 先抽可信度：与对错判定独立，误判时也保持同样的高/中/低分布 */
  const confidence = confidenceFor(randFn());
  const wrong = randFn() < wrongRate;
  let idx = CORRECT_BAND[truth] != null ? CORRECT_BAND[truth] : 0;
  if(wrong){
    const cands = BANDS.map((b, i) => i).filter(i => !bandContains(BANDS[i], truth));
    if(cands.length) idx = cands[Math.floor(randFn() * cands.length)];
  }
  const band = BANDS[idx];
  return {
    wrong,
    band: idx,
    low: band.low,
    high: band.high,
    range: bandRange(band),
    risk: band.risk,
    hint: band.hint,
    confidence
  };
}

export { AI_INTEL_WRONG_RATE, AI_INTEL_MAX_PER_RUN, CONFIDENCE_LABELS, aiIntelVerdict };
