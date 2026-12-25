import { V410 } from "./v410.js";

/* v4.11 证据链统计：处置正确性与依据正确性分开记。
   - disposalAccuracy：只看处置对错（沿用原 correct 字段）
   - basisAccuracy：只看判断依据对错（旧存档没有依据记录时不计入分母）
   - judgeAccuracy：判断准确率（处置与依据都对的比例） */
function basisStats(log){
  const list = Array.isArray(log) ? log.filter(Boolean) : [];
  const total = list.length;
  const answered = list.filter(x => typeof x.basisCorrect === "boolean");
  const basisCorrect = answered.filter(x => x.basisCorrect).length;
  const bothCorrect = answered.filter(x => x.basisCorrect && x.correct).length;
  const disposalCorrect = list.filter(x => x.correct).length;
  const guessedRight = list.filter(x => x.guessedRight || (x.correct && x.basisCorrect === false)).length;
  return {
    total,
    answered: answered.length,
    disposalCorrect,
    disposalWrong: total - disposalCorrect,
    basisCorrect,
    basisWrong: answered.length - basisCorrect,
    bothCorrect,
    guessedRight,
    disposalAccuracy: total ? Math.round(disposalCorrect / total * 100) : null,
    basisAccuracy: answered.length ? Math.round(basisCorrect / answered.length * 100) : null,
    judgeAccuracy: answered.length ? Math.round(bothCorrect / answered.length * 100) : null
  };
}

function buildReview(log, opts){
  const mini = !!(opts && opts.mini);
  const list = Array.isArray(log) ? log.filter(Boolean) : [];
  const errors = list.filter(x => !x.correct);
  const waste = list.filter(x => x.waste);
  const basis = basisStats(list);
  const tips = [];
  if(errors.some(x => x.truth === "lethal")) tips.push("致命档（断面发红的甘蔗、泡一夜的黑木耳、苦杏仁）没有加热补救，先扔再想。");
  if(errors.some(x => x.truth === "toxin")) tips.push(`毒素型：加工/出售都救不回来，只有丢弃或退货（前 ${V410.RETURN_LAST_DAY} 天可退：利润 −${V410.RETURN_COST}、供货商信誉 −${V410.RETURN_TRUST_PENALTY}）。`);
  if(errors.some(x => x.truth === "microbe")) tips.push("微生物型：加工能灭活，直接卖等于把活菌送出去。");
  if(errors.some(x => x.truth === "borderline")) tips.push("临界货只适合当天处理，别留到明天。");
  if(waste.length) tips.push(mini ? "好货被扔也会掉信任；先看清题面有没有明确变质迹象。" : "好货被扔也会掉信任；拿不准先送检或翻手册。");
  if(!mini && basis.guessedRight) tips.push(`有 ${basis.guessedRight} 件是「蒙对」：处置对了，但判断依据没选对。下次先选能验证的依据，再拍板。`);
  if(!tips.length) tips.push(mini ? "这局没有安全误判；继续先看题面线索，再选卖 / 加工 / 扔，别只凭外观。" : "这局没有安全误判；继续用送检确认高风险货，别只凭外观。");
  return { errors, waste, tips, total:list.length, correct:list.length - errors.length, basis };
}

export { buildReview, basisStats };
