import { SUPPLIERS } from "../data/copy.js";
import { curSeason } from "./season.js";
import { rnd } from "./random.js";
import { S } from "./state.js";
import { effectiveTrust } from "./suppliers.js";

function pickSupplier(){
  const s = SUPPLIERS[Math.floor(rnd() * SUPPLIERS.length)];
  return Object.assign({}, s, { trust:effectiveTrust(s) });
}
function supplierLieProb(s){
  /* 课堂模式只按对局内信誉计算，不读取正式档案里的累计罚分，保证同班同一概率 */
  const t = (S && S.mode === "lesson")
    ? (s && s.trust != null ? s.trust : 5)
    : ((s && s.id) ? effectiveTrust(s) : (s && s.trust != null ? s.trust : 5));
  return (10 - t) / 20;
}

/* ================================================================
   动态价格：每天卖价浮动 0.85 ~ 1.15 倍
================================================================ */
function calcSellPrice(){
  const mod = (S && S.priceMod != null) ? S.priceMod : 1;
  return Math.round(12 * mod);
}
/* v4.7 AI 情报单次费用 = 当日货品均价 × 1（按当局实际货品价格计算，不写死） */
function calcIntelCost(){
  const q = (S && Array.isArray(S.queue)) ? S.queue : [];
  if(!q.length) return Math.max(1, calcSellPrice());
  const total = q.reduce((sum) => sum + calcSellPrice(), 0);
  return Math.max(1, Math.round(total / q.length));
}
function risk(){ return curSeason().risk; }
// 季节只加重、不减负：让梅雨和盛夏真的有代价，寒冬靠低风险系数体现
function seasonAdjust(id, truth){
  const s = S && S.season;
  if(s === "spring" && (id.indexOf("strawberry") === 0 || id === "flour1"))
    return truth === "safe" ? "borderline" : truth === "borderline" ? "microbe" : truth;
  if(s === "summer" && (id === "tremella1" || id === "rice1" || id === "rice2"))
    return truth === "borderline" ? "microbe" : truth;
  return truth;
}

/* ================================================================
   状态机
================================================================ */

export { pickSupplier, supplierLieProb, calcSellPrice, calcIntelCost, risk, seasonAdjust };
