/* v4.11 社会影响账单：只由当日 / 本局决策日志与流水推导，不新增埋点。
   所有换算写明假设与来源名，并统一标注「估算」；无 KV、无 Key 时照常显示。 */

const IMPACT_ASSUMPTIONS = {
  /* 每份货按 0.5 kg 可食部估算（常见市售一份蔬菜/水果的保守份量） */
  weightKgPerPortion: 0.5,
  weightSource: "《中国食物成分表（第6版）》常见市售份量估算",
  /* 每 kg 食物浪费约 2.5 kg CO₂e（FAO 2013 食物浪费足迹报告口径） */
  carbonKgPerKg: 2.5,
  carbonSource: "FAO《Food Wastage Footprint: Impacts on Natural Resources》(2013)"
};

function round1(v){ return Math.round((Number(v) || 0) * 10) / 10; }
function num(v){ return typeof v === "number" && isFinite(v) ? v : 0; }

/* 核心计算：传入一批决策日志，逐项推导影响数字 */
function impactFromLogs(logs, scope, day){
  const list = Array.isArray(logs) ? logs.filter(Boolean) : [];
  const discarded = list.filter(x => x.action === "discard");
  const returnedLogs = list.filter(x => x.action === "ret");
  const incidents = list.filter(x => num(x.delayed) > 0);
  const wasted = discarded.length;
  const wastedSafe = discarded.filter(x => x.waste).length;
  const returned = returnedLogs.length;
  const portions = wasted + returned;
  const weightKg = round1(portions * IMPACT_ASSUMPTIONS.weightKgPerPortion);
  const carbonKg = round1(weightKg * IMPACT_ASSUMPTIONS.carbonKgPerKg);
  const isDay = scope === "day";
  /* 分享文案压成一行，只在复制/展示时生成；估算假设收进面板折叠说明 */
  const shareText = isDay
    ? `第${day}天：浪费 ${wasted} 份 · 退货 ${returned} 份 · 事故 ${incidents.length} 次 · ${weightKg} kg 食物 · ${carbonKg} kg CO₂e（估算）`
    : `本局社会影响账单（估算）：浪费 ${wasted} 份 · 退货 ${returned} 份 · 事故 ${incidents.length} 次 · ${weightKg} kg 食物 · ${carbonKg} kg CO₂e`;
  return {
    scope: isDay ? "day" : "run",
    day: isDay ? day : null,
    wasted, wastedSafe, returned, incidents: incidents.length,
    portions, weightKg, carbonKg,
    shareText,
    assumptions: IMPACT_ASSUMPTIONS,
    assumptionsText: `每份按 ${IMPACT_ASSUMPTIONS.weightKgPerPortion} kg 可食部估算（来源：${IMPACT_ASSUMPTIONS.weightSource}）；碳排按 ${IMPACT_ASSUMPTIONS.carbonKgPerKg} kg CO₂e/kg 食物浪费估算（来源：${IMPACT_ASSUMPTIONS.carbonSource}）。以上均为估算，仅由当日决策日志与流水推导。`,
    note: "只统计日志与流水中已有的丢弃、退货、挂账事故，不新增埋点。"
  };
}

function buildDayImpact(day, log, ledger){
  const logs = (Array.isArray(log) ? log : []).filter(x => x && x.day === day);
  const imp = impactFromLogs(logs, "day", day);
  /* 流水只用于交叉核对：丢弃/退回份数应与当日日志里的 discard + ret 一致 */
  imp.ledgerDumped = num(ledger && ledger.dumped);
  return imp;
}

function buildRunImpact(log){
  const logs = Array.isArray(log) ? log.filter(Boolean) : [];
  return impactFromLogs(logs, "run");
}

export { IMPACT_ASSUMPTIONS, round1, impactFromLogs, buildDayImpact, buildRunImpact };
