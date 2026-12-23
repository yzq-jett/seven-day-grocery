/* v4.13 试吃关纯逻辑：只读教学货数据，不碰 DOM / 存档 / 网络 / AI。
   - 固定教学货来自 data/trial.js 的 itemId（当前为磕碰苹果 apple1）；
   - 依据是否站得住沿用 v4.11 的 ACCEPTABLE_BASES 口径，与正式对局判定一致；
   - 处置反馈是教学文案，不写任何游戏状态。
   v4.23.3：试吃关完成记录可携带当次依据/处置（写入既有 qcr_trial_done），
   派生 M6 体验观察；旧值 "1" 仍视为已完成且「未记录选择」。 */
import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { TRIAL } from "../data/trial.js";
import { BASES, isAcceptableBasis } from "./v411.js";

const TRIAL_DONE_KEY = "qcr_trial_done";

function trialItem(){
  return ITEMS[TRIAL.itemId] || null;
}

/* 解析 qcr_trial_done：兼容旧的 "1" 与新的 JSON 记录；非法值按未完成处理 */
function parseTrialDone(raw){
  const empty = { done:false, observed:false, legacy:false, itemId:TRIAL.itemId, basis:"", action:"", wrong:false };
  if(raw == null) return empty;
  const text = String(raw).trim();
  if(!text) return empty;
  if(text === "1" || text === "true") return Object.assign({}, empty, { done:true, legacy:true });
  try{
    const d = JSON.parse(text);
    if(!d || typeof d !== "object" || Array.isArray(d)) return empty;
    if(!d.done && !d.seen) return empty;
    const basis = BASES.some(b => b.id === d.basis) ? d.basis : "";
    const action = TRIAL.actions.some(a => a.id === d.action) ? d.action : "";
    return {
      done:true,
      observed:!!(basis && action),
      legacy:false,
      itemId:TRIAL.itemId,
      basis,
      action,
      wrong:action === "discard"
    };
  }catch(e){ return empty; }
}

/* 生成写入 qcr_trial_done 的 JSON 字符串（仅当依据与处置都合法） */
function buildTrialDoneRecord(basisId, actionId, now){
  const okBasis = BASES.some(b => b.id === basisId);
  const okAction = TRIAL.actions.some(a => a.id === actionId);
  if(!okBasis || !okAction) return "";
  return JSON.stringify({
    v: 1,
    done: true,
    seen: 1,
    itemId: TRIAL.itemId,
    basis: basisId,
    action: actionId,
    wrong: actionId === "discard" ? 1 : 0,
    at: now == null ? Date.now() : now
  });
}

/* 派生课堂记录 / 教师报告 M6 体验观察字段；旧值或未选择时返回 null（不补 0） */
function trialM6Observation(raw){
  const t = parseTrialDone(raw);
  if(!t.observed) return null;
  return { m6TrialSeen: 1, m6TrialWrong: t.wrong ? 1 : 0 };
}

function trialBases(){
  return BASES.map(b => ({ id: b.id, label: b.label, hint: TRIAL.basisHints[b.id] || "" }));
}

function trialActions(){
  return TRIAL.actions.map(a => ({ id: a.id, label: a.label, hint: a.hint }));
}

/* 结算：依据对错 + 处置反馈 + 真实状态（只在最后一步调用） */
function judgeTrial(basisId, actionId){
  const item = trialItem();
  if(!item) return null;
  const truth = item.truth;
  const basisOk = isAcceptableBasis(TRIAL.itemId, truth, basisId);
  const action = TRIAL.actions.find(a => a.id === actionId) || null;
  return {
    itemId: TRIAL.itemId,
    itemName: item.name,
    truth,
    truthLabel: TRUTH_LABEL[truth] || truth,
    agent: item.agent,
    reason: item.reason,
    basisId,
    basisOk,
    basisNote: TRIAL.basisNotes[basisId] || "",
    action,
    actionNote: TRIAL.actionNotes[actionId] || { tone: "warn", text: "" }
  };
}

export {
  TRIAL_DONE_KEY, trialItem, trialBases, trialActions, judgeTrial,
  parseTrialDone, buildTrialDoneRecord, trialM6Observation
};
