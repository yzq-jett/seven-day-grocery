/* v4.9 AI 使用可见：
   - 只保存「本次会话」的会话 ID 与计数展示状态；会话 ID 放 sessionStorage（关标签页即新会话）；
   - 只显示模式、模型名、已用次数 / 上限与缓存命中次数；不保存也不显示费用、接口地址与密钥；
   - 计数以服务端返回的 usage 为准：真实模型请求 +1，缓存命中只记 cached，不计入 used。 */
function esc(s){
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" }[c]));
}

const SESSION_KEY = "qcr_ai_session";
const DEFAULT_LIMIT = 40;

let memId = "";
const state = {
  status:null,
  usage:{ used:0, cached:0, limit:DEFAULT_LIMIT, remaining:DEFAULT_LIMIT }
};

function makeId(){
  try{
    if(typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  }catch(e){ /* 退回随机串 */ }
  return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function getAiSessionId(){
  if(memId) return memId;
  try{
    let v = sessionStorage.getItem(SESSION_KEY);
    if(!v){ v = makeId(); sessionStorage.setItem(SESSION_KEY, v); }
    memId = v;
  }catch(e){
    memId = makeId();
  }
  return memId;
}

function normalizeUsage(u, fallbackLimit){
  const limit = Number.isFinite(Number(u && u.limit)) && Number(u.limit) > 0
    ? Math.floor(Number(u.limit))
    : (Number.isFinite(Number(fallbackLimit)) && Number(fallbackLimit) > 0 ? Math.floor(Number(fallbackLimit)) : DEFAULT_LIMIT);
  const used = Math.max(0, Math.floor(Number(u && u.used) || 0));
  const cached = Math.max(0, Math.floor(Number(u && u.cached) || 0));
  return {
    used,
    cached,
    limit,
    remaining:Number.isFinite(Number(u && u.remaining)) ? Math.max(0, Math.floor(Number(u.remaining))) : Math.max(0, limit - used)
  };
}

export function setAiUsage(u, fallbackLimit){
  state.usage = normalizeUsage(u, fallbackLimit != null ? fallbackLimit : state.usage.limit);
  return getAiUsage();
}
export function getAiUsage(){ return Object.assign({}, state.usage); }
export function applyAiUsage(u){ if(u && typeof u === "object") setAiUsage(u); }

export function noteAiStatus(st){
  if(!st){
    state.status = null;
    return;
  }
  state.status = Object.assign({}, st);
  if(st.reachable){
    if(st.usage) setAiUsage(st.usage, st.sessionLimit);
  }else{
    /* 无服务端 / 连不上：明确本地模式，本次会话不会有任何模型调用 */
    state.status.reachable = false;
    state.usage = normalizeUsage({ used:0, cached:0, limit:st.sessionLimit || DEFAULT_LIMIT });
  }
}
export function getAiStatus(){ return state.status; }

export function aiModeKey(st){
  const s = st === undefined ? state.status : st;
  if(!s || !s.reachable) return "local";
  if(!s.chat) return "unconfigured";
  return "ai";
}
export function aiModeLabel(st){
  const s = st === undefined ? state.status : st;
  if(!s) return "正在检测…";
  if(!s.reachable) return "本地模式";
  if(!s.chat) return "本地模式 · 接口已接未配置模型";
  return "AI 模式";
}
export function aiModeDetail(st){
  const s = st === undefined ? state.status : st;
  if(!s) return "正在检测服务端与模型配置…";
  if(!s.reachable) return "未连接服务端：本地模式，入口仍可用，只给本地结果，不调用模型。";
  if(!s.chat) return "接口已接未配置模型：本地模式，入口仍可用，只给本地结果，不调用模型。";
  return "AI 模式：模型可用；回答与视觉仍只给候选与依据，不自动下结论。";
}

/* 面板 HTML（compact 用于店长 / 教练 / 拍照顶部，detail 用于设置里的独立面板） */
export function aiUsageHTML(st, opts){
  const o = opts || {};
  const s = st === undefined ? state.status : st;
  const u = state.usage;
  const key = aiModeKey(s);
  const model = s && s.reachable && s.chat && s.model ? s.model : "—";
  const vision = s && s.reachable && s.vision ? (s.visionModel || s.model || "—") : "—";
  const cacheLabel = u.cached > 0
    ? `缓存命中 ${u.cached} 次（缓存，不计入调用）`
    : "缓存命中 0 次（缓存不计入调用）";
  const rows = [];
  rows.push(`<div class="ai-usage-row"><span>本次会话已用 <b>${u.used}</b> / ${u.limit} 次</span><span class="ai-usage-cache">${esc(cacheLabel)}</span></div>`);
  if(o.detail){
    rows.push(`<div class="ai-usage-row"><span>当前模式：${esc(aiModeLabel(s))}</span><span>模型名：${esc(model)}</span></div>`);
    rows.push(`<div class="ai-usage-row"><span>视觉模型：${esc(vision)}</span><span>${s && s.reachable && s.cacheMode ? "缓存：" + esc(s.cachePersistent ? "外部 KV" : "仅进程内存") : "缓存：—"}</span></div>`);
    rows.push(`<p class="ai-usage-note">${esc(aiModeDetail(s))}</p>`);
    rows.push(`<p class="ai-usage-note">只显示模式、模型名与调用计数，不展示任何敏感配置信息。计数按实际发起模型请求统计（失败请求同样计入），缓存命中不计入调用次数。</p>`);
  }else{
    rows.push(`<div class="ai-usage-row"><span>模型名：${esc(model)}</span>${o.vision ? `<span>视觉模型：${esc(vision)}</span>` : ``}</div>`);
  }
  return `<div class="ai-usage${o.detail ? " detail" : " compact"}" data-mode="${key}">
    <div class="ai-usage-top"><span class="ai-usage-mode">${esc(aiModeLabel(s))}</span></div>
    ${rows.join("")}
  </div>`;
}
