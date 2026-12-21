import { S } from "./state.js";
import { V410 } from "./v410.js";

function testMethod(it){
  const a = it.agent || "";
  if(/毒素|DON|黄曲霉|展青|赤霉|米酵菌酸|龙葵素|烯酮/.test(a)) return "胶体金免疫层析试纸条，约 10 分钟出结果；阳性需 LC-MS/MS 复核";
  if(/菌|杆菌|假单胞|青霉|灰霉|炭疽/.test(a)) return "菌落培养计数 + 增菌；产毒株需 PCR 或质谱确认";
  if(/酶|褐变|冷害|失水|后熟|生理/.test(a)) return "非污染物，检测的是品质指标：色泽、硬度、可溶性固形物";
  return "感官检验 + 常规理化指标";
}

function degrade(t){
  return t==="safe" ? "borderline" : t==="borderline" ? "microbe" : t;
}
/* v4.10 过夜揭示：只给方向，不给精确状态/档位名 */
function overnightDirection(before, after){
  return after !== before ? V410.OVERNIGHT_WORSE : V410.OVERNIGHT_SAME;
}
function isOvernightDirection(v){
  return v === V410.OVERNIGHT_WORSE || v === V410.OVERNIGHT_SAME;
}
function clampStats(){
  S.H = Math.max(0, Math.min(100, S.H));
  S.P = Math.max(0, Math.min(100, S.P));
  S.T = Math.max(0, Math.min(100, S.T));
}
function actionLabel(a){
  return {sell:"卖了", process:"加工出售", discard:"扔了", ret:"退了", keep:"留下了"}[a];
}

/* ===== v2.4 决策日志 / 结局复盘 ===== */

export { testMethod, degrade, overnightDirection, isOvernightDirection, clampStats, actionLabel };
