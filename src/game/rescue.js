/* v4.24.0 · 复核台独立存储（只写 qcr_rescue_v1）
   规则：
   - 只保存当前复核进度与最后一张卡的非敏感配置；
   - 绝不保存 API Key、照片 dataURL、图片内容；
   - 不读写任何既有 qcr_* 键，不调用 loadStore/saveStore/loadRun/saveRun/clearRun/upsertRecord；
   - 不碰 S / save() / wipe()，不调用 LocalAdapter.clear() / keys()。 */
const KEY = "qcr_rescue_v1";

function storage(){
  try{
    if(typeof localStorage === "undefined") return null;
    return localStorage;
  }catch(e){ return null; }
}

function safeJsonParse(raw){
  if(!raw || typeof raw !== "string") return null;
  try{ return JSON.parse(raw); }catch(e){ return null; }
}

function cleanString(v, fallback = ""){
  return typeof v === "string" ? v : fallback;
}

function cleanStringList(v, max = 8){
  if(!Array.isArray(v)) return [];
  return v.filter(x => typeof x === "string").slice(0, max);
}

export function sanitizeRescueState(input){
  const src = input && typeof input === "object" ? input : {};
  const byok = src.byok && typeof src.byok === "object" ? src.byok : {};
  const last = src.lastCard && typeof src.lastCard === "object" ? src.lastCard : null;
  return {
    v: 1,
    scenarioId: cleanString(src.scenarioId, "white_chocolate"),
    observation: cleanString(src.observation, ""),
    tags: cleanStringList(src.tags),
    risk_flags: cleanStringList(src.risk_flags),
    smell: cleanString(src.smell, "无"),
    soak: cleanString(src.soak, "否"),
    source: cleanString(src.source, "preset"),
    byok: {
      baseUrl: cleanString(byok.baseUrl, "https://api.openai.com/v1"),
      model: cleanString(byok.model, "gpt-4o-mini")
    },
    lastCard: last ? {
      outcome: cleanString(last.outcome, "unknown"),
      ruleCode: cleanString(last.ruleCode, "R-03"),
      ruleName: cleanString(last.ruleName, "依据不足 · 暂缓判断")
    } : null
  };
}

export function defaultRescueState(){
  return sanitizeRescueState({});
}

export function loadRescue(){
  const s = storage();
  if(!s) return defaultRescueState();
  try{
    const raw = s.getItem(KEY);
    if(!raw) return defaultRescueState();
    const parsed = safeJsonParse(raw);
    if(!parsed || typeof parsed !== "object") return defaultRescueState();
    return sanitizeRescueState(parsed);
  }catch(e){
    return defaultRescueState();
  }
}

export function saveRescue(input){
  const clean = sanitizeRescueState(input);
  const s = storage();
  if(!s) return clean;
  try{ s.setItem(KEY, JSON.stringify(clean)); }catch(e){ /* 存储不可用时只保留内存态 */ }
  return clean;
}

export function clearRescue(){
  const s = storage();
  if(!s) return;
  try{ s.removeItem(KEY); }catch(e){}
}

export const RESCUE_STORAGE_KEY = KEY;
