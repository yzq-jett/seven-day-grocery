/* v4.22 家庭反浪费账本纯逻辑
   口径：
   - 只统计「误扔好货」X = 日志里 action === "discard" && waste === true 的条数；
   - Y = round1(X × 0.5) kg，Z = round1(Y × 2.5) kg CO₂e；
   - 复用 src/game/impact.js 的 IMPACT_ASSUMPTIONS / round1 / buildRunImpact，不另立系数；
   - 只读本机记录（当前内存对局 S、qcr_save_v3、qcr_history），不写存储、不调用网络/AI。 */
import { IMPACT_ASSUMPTIONS, buildRunImpact, round1 } from "./impact.js";
import { readJSONStrict } from "../services/storage.js";
import { S } from "./state.js";

const SAVE_KEY = "qcr_save_v3";
const HIST_KEY = "qcr_history";

function fmtNum(v){
  const n = Math.round((Number(v) || 0) * 10) / 10;
  return String(n);
}

/* X / Y / Z 计算：只对误扔好货换算，不混入退货与正常丢弃 */
function ledgerFromLogs(logs){
  const list = Array.isArray(logs) ? logs.filter(Boolean) : [];
  const X = buildRunImpact(list).wastedSafe;
  const Y = round1(X * IMPACT_ASSUMPTIONS.weightKgPerPortion);
  const Z = round1(Y * IMPACT_ASSUMPTIONS.carbonKgPerKg);
  /* 旧记录缺少 action / waste 字段时只提示，不猜测、不补算 */
  const legacy = list.some(x => !x || typeof x !== "object"
    || !Object.prototype.hasOwnProperty.call(x, "action")
    || !Object.prototype.hasOwnProperty.call(x, "waste"));
  return { X, Y, Z, legacy, count: list.length, assumptions: IMPACT_ASSUMPTIONS };
}

function statusOf(day, ended){
  if(ended) return "本局 · 已结束";
  const d = (typeof day === "number" && day >= 1) ? day : 1;
  return `本局 · 进行中（第 ${d} 天）`;
}
function withStatus(base, state, statusLabel, extra){
  return Object.assign({ state, statusLabel, recent:false }, base, extra || {});
}

/* 读取顺序（规格 §3.1）：
   1) 内存当前对局 S 有非空 log；
   2) 否则 qcr_save_v3 有非空 log；
   3) 否则 qcr_history 最近一条含非空 log 的记录；
   4) 否则：进行中但无判断 -> startedEmpty；都没有 -> empty。
   localStorage 不可用或 JSON 损坏 -> error（不清空、不覆盖原记录）。 */
function ledgerData(){
  if(S && Array.isArray(S.log) && S.log.length){
    const ended = !!(S.over || S.screen === "ending");
    return withStatus(ledgerFromLogs(S.log), ended ? "ended" : "active", statusOf(S.day, ended));
  }
  const saveParsed = readJSONStrict(SAVE_KEY);
  if(!saveParsed.ok) return { state:"error" };
  const sv = (saveParsed.value && typeof saveParsed.value === "object") ? saveParsed.value : null;
  if(sv && Array.isArray(sv.log) && sv.log.length){
    const ended = !!(sv.over || sv.screen === "ending");
    return withStatus(ledgerFromLogs(sv.log), ended ? "ended" : "active", statusOf(sv.day, ended));
  }
  /* 本局已开始但还没有任何判断记录（优先于历史记录，按 §6 表） */
  const currentInProgress = !!(S && S.screen !== "ending" && !S.over)
    || !!(sv && sv.screen !== "ending" && !sv.over);
  if(currentInProgress) return { state:"startedEmpty", statusLabel:"本局还没有判断记录", recent:false, count:0 };
  const histParsed = readJSONStrict(HIST_KEY);
  if(!histParsed.ok) return { state:"error" };
  const list = Array.isArray(histParsed.value) ? histParsed.value : [];
  const rec = list.find(h => h && Array.isArray(h.log) && h.log.length);
  if(rec){
    const dayNote = (typeof rec.day === "number" && rec.day >= 1) ? `第 ${rec.day} 天结束` : "";
    return withStatus(ledgerFromLogs(rec.log), "recent", "最近一局", { recent:true, dayNote });
  }
  return { state:"empty", statusLabel:"", recent:false, count:0 };
}

export { ledgerFromLogs, ledgerData, fmtNum, IMPACT_ASSUMPTIONS };
