import { SUPPLIERS } from "../data/copy.js";
import { curSeason } from "./season.js";
import { rnd } from "./random.js";
import { S } from "./state.js";

function pickSupplier(){ return SUPPLIERS[Math.floor(rnd() * SUPPLIERS.length)]; }
function supplierLieProb(s){ return (10 - (s && s.trust != null ? s.trust : 5)) / 20; }

/* ================================================================
   动态价格：每天卖价浮动 0.85 ~ 1.15 倍
================================================================ */
function calcSellPrice(){
  const mod = (S && S.priceMod != null) ? S.priceMod : 1;
  return Math.round(12 * mod);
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

export { pickSupplier, supplierLieProb, calcSellPrice, risk, seasonAdjust };
