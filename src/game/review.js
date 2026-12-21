import { V410 } from "./v410.js";

function buildReview(log){
  const errors = log.filter(x => !x.correct);
  const waste = log.filter(x => x.waste);
  const tips = [];
  if(errors.some(x => x.truth === "lethal")) tips.push("致命档（断面发红的甘蔗、泡一夜的黑木耳、苦杏仁）没有加热补救，先扔再想。");
  if(errors.some(x => x.truth === "toxin")) tips.push(`毒素型：加工/出售都救不回来，只有丢弃或退货（前 ${V410.RETURN_LAST_DAY} 天可退：利润 −${V410.RETURN_COST}、供货商信誉 −${V410.RETURN_TRUST_PENALTY}）。`);
  if(errors.some(x => x.truth === "microbe")) tips.push("微生物型：加工能灭活，直接卖等于把活菌送出去。");
  if(errors.some(x => x.truth === "borderline")) tips.push("临界货只适合当天处理，别留到明天。");
  if(waste.length) tips.push("好货被扔也会掉信任；拿不准先送检或翻手册。");
  if(!tips.length) tips.push("这局没有安全误判；继续用送检确认高风险货，别只凭外观。");
  return { errors, waste, tips, total:log.length, correct:log.length - errors.length };
}

export { buildReview };
