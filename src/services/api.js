/* v4.3 服务层：每日榜与课堂模式的真实接口。
 *
 * 部署形态：同一个 Node 进程、同一个端口既托管 dist 静态文件，也提供 /api。
 * 因此默认同源请求 /api；需要指向别的服务时设 VITE_API_BASE。
 *
 * 约定：
 *   1. 静态部署（没有 /api）时，health() 返回 online:false，界面显示「本期榜单仅本机」，
 *      其余功能完全不受影响——本文件从不抛未捕获异常给调用方以外的模块。
 *   2. 所有方法失败都抛 ApiError（带 code），由 ui/community.js 决定怎么提示；
 *      探测类接口 health() 不抛，直接返回状态对象。
 *   3. 只提交昵称与成绩，不提交任何设备标识、真实姓名或联系方式。
 */

import { applyAiUsage, getAiSessionId, getAiUsage, noteAiStatus } from "./ai-usage.js";

export class ApiError extends Error {
  constructor(message, code = "api_error", status = 0){
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export const API_BASE = (import.meta.env && import.meta.env.VITE_API_BASE) || "/api";

/* v4.13.1 静态托管识别：纯静态托管（如比赛用站点）没有 /api，任何请求都会 404。
   - 构建时显式声明：VITE_STATIC_MODE=1 时直接进入本机模式，一次 /api 都不发；
   - 没声明时按需探测：第一次有人开榜单 / AI 店长才探一次，404 或非 JSON 响应即认定为
     静态托管，并在本次会话内记住，之后所有 api.* 都短路走本地降级，不再产生 404。
   主路径（首页 → 试吃关 → 对局 → 夜晚 → 结局）本身不发任何 /api 请求。 */
const STATIC_BUILD = !!(import.meta.env && import.meta.env.VITE_STATIC_MODE);
const MODE_KEY = "qcrApiMode";
let backend = STATIC_BUILD ? "static" : "unknown";
try{
  if(!STATIC_BUILD && sessionStorage.getItem(MODE_KEY) === "static") backend = "static";
}catch(e){ /* 隐私模式下 sessionStorage 可能不可用，忽略 */ }

function markStatic(){
  if(backend === "static") return;
  backend = "static";
  try{ sessionStorage.setItem(MODE_KEY, "static"); }catch(e){}
}
export function isStaticMode(){ return backend === "static"; }
/* 供测试与「重试连接」按钮恢复探测 */
export function resetStaticMode(){
  if(STATIC_BUILD) return;
  backend = "unknown";
  try{ sessionStorage.removeItem(MODE_KEY); }catch(e){}
}

/* 兼容旧接口名：只是「配置里有没有远端地址」，不代表服务一定活着 */
export function isRemoteEnabled(){
  return Boolean(API_BASE);
}

function withTimeout(ms){
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, ms);
  return { signal:ctrl.signal, done:() => clearTimeout(timer), isTimeout:() => timedOut };
}

async function request(path, { method = "GET", body, headers = {}, timeout = 6000 } = {}){
  /* 已经确认是静态托管：直接按「连不上服务端」处理，不发请求、不产生 404 红错 */
  if(backend === "static") throw new ApiError("静态托管：本机模式，没有服务端", "network", 0);
  const t = withTimeout(timeout);
  try{
    const res = await fetch(API_BASE + path, {
      method,
      headers: Object.assign({ "content-type":"application/json" }, headers),
      body: body === undefined ? undefined : JSON.stringify(body),
      cache:"no-store",
      signal:t.signal
    });
    const text = await res.text();
    let data = null;
    try{ data = text ? JSON.parse(text) : null; }catch(e){ /* 非 JSON 响应按空处理 */ }
    /* 静态托管的两种表现：/api 404，或回退到 index.html 的 200 HTML。都认定为静态托管 */
    if(res.status === 404 || (res.ok && !data && /^\s*</.test(text || ""))){
      markStatic();
      throw new ApiError("静态托管：本机模式，没有服务端", "network", 0);
    }
    if(!res.ok){
      const err = new ApiError(
        (data && data.message) || `请求失败（HTTP ${res.status}）`,
        (data && data.error) || "http_error",
        res.status
      );
      if(data && data.usage) err.usage = data.usage;
      err.payload = data;
      throw err;
    }
    return data;
  }catch(e){
    if(e instanceof ApiError) throw e;
    if(t.isTimeout()) throw new ApiError("请求超时", "timeout", 0);
    const offline = e && (e.name === "AbortError" || e.name === "TypeError");
    throw new ApiError(
      offline ? "连不上服务端" : (e && e.message) || "请求失败",
      offline ? "network" : "api_error",
      0
    );
  }finally{
    t.done();
  }
}

/* v4.9：所有 AI 请求带会话 ID；成功或失败都用服务端返回的 usage 同步本次会话计数 */
function aiHeaders(extra = {}){
  return Object.assign({ "x-qcr-session":getAiSessionId() }, extra);
}
async function aiRequest(path, opts = {}){
  try{
    const data = await request(path, Object.assign({}, opts, {
      headers:aiHeaders(opts.headers || {})
    }));
    if(data && data.usage) applyAiUsage(data.usage);
    return data;
  }catch(e){
    if(e && e.usage) applyAiUsage(e.usage);
    throw e;
  }
}

/* 健康检查：30 秒内复用结果；失败缓存也短，避免每次开面板都等一次超时 */
let healthCache = { at:0, value:null };
const HEALTH_TTL = 30000;

export async function health(force = false){
  if(backend === "static"){
    healthCache = { at:Date.now(), value:{ online:false, persistent:false, storage:"none", error:"static" } };
    return healthCache.value;
  }
  const now = Date.now();
  if(!force && healthCache.value && now - healthCache.at < HEALTH_TTL) return healthCache.value;
  try{
    const data = await request("/health", { timeout:2500 });
    healthCache = {
      at:now,
      value:{
        online:true,
        persistent:!!data.persistent,
        storage:data.storage || "unknown",
        dateKey:data.dateKey || "",
        seed:data.seed,
        version:data.version || ""
      }
    };
  }catch(e){
    healthCache = {
      at:now,
      value:{ online:false, persistent:false, storage:"none", error:e.code || "network" }
    };
  }
  return healthCache.value;
}
export function resetHealthCache(){ healthCache = { at:0, value:null }; }

/* v4.4 AI 能力探测：与 health 分开缓存，避免没配模型时反复打接口 */
let aiCache = { at:0, value:null };
const AI_TTL = 30000;
export async function aiStatus(force = false){
  if(backend === "static"){
    /* 静态托管没有服务端：直接给「本地模式」状态，不探接口也不产生 404 */
    const local = {
      reachable:false, mode:"local", configured:false, chat:false, vision:false,
      manager:false, review:false, model:"", visionModel:"",
      cacheMode:"memory", cachePersistent:false, cacheNote:"", sessionLimit:0, usage:getAiUsage()
    };
    aiCache = { at:Date.now(), value:local };
    noteAiStatus(local);
    return local;
  }
  const now = Date.now();
  if(!force && aiCache.value && now - aiCache.at < AI_TTL){
    /* 状态可缓存，计数不能缓存：始终带当前会话的最新 usage */
    const cached = Object.assign({}, aiCache.value, { usage:getAiUsage() });
    noteAiStatus(cached);
    return cached;
  }
  try{
    const data = await request("/ai/status", { timeout:2500, headers:aiHeaders() });
    const value = {
      reachable:true,
      mode:data.mode || "local",
      configured:data.configured != null ? !!data.configured : !!data.chat,
      chat:!!data.chat,
      vision:!!data.vision,
      manager:!!data.manager,
      review:!!data.review,
      model:data.model || "",
      visionModel:data.visionModel || "",
      cacheMode:data.cacheMode || "memory",
      cachePersistent:!!data.cachePersistent,
      cacheNote:data.cacheNote || "",
      sessionLimit:Number(data.sessionLimit) || 0,
      usage:data.usage || null
    };
    if(value.usage) applyAiUsage(value.usage);
    aiCache = { at:now, value };
    noteAiStatus(value);
    return value;
  }catch(e){
    const value = {
      reachable:false, mode:"local", configured:false, chat:false, vision:false,
      manager:false, review:false, model:"", visionModel:"",
      cacheMode:"memory", cachePersistent:false, cacheNote:"", sessionLimit:0, usage:null
    };
    aiCache = { at:now, value };
    noteAiStatus(value);
    return value;
  }
}

export const api = {
  health,
  aiStatus,

  /* ---------- 每日榜 ---------- */
  async dailyBoard(date, nickname){
    const q = new URLSearchParams();
    if(date) q.set("date", date);
    if(nickname) q.set("nickname", nickname);
    const tail = q.toString();
    return request("/daily" + (tail ? "?" + tail : ""));
  },
  async submitDaily(payload){
    return request("/daily/submit", { method:"POST", body:payload, timeout:8000 });
  },

  /* ---------- v4.8 每日挑战与班级异步榜 ---------- */
  async challengeBoard(date, nickname, code){
    const q = new URLSearchParams();
    if(date) q.set("date", date);
    if(nickname) q.set("nickname", nickname);
    if(code) q.set("code", code);
    const tail = q.toString();
    return request("/challenge/board" + (tail ? "?" + tail : ""));
  },
  async submitChallenge(payload){
    return request("/challenge/submit", { method:"POST", body:payload, timeout:8000 });
  },
  async createChallengeClass(name){
    return request("/challenge/class", { method:"POST", body:{ name:name || "" }, timeout:8000 });
  },
  async joinChallengeClass(code, nickname){
    return request("/challenge/class/join", { method:"POST", body:{ code, nickname }, timeout:8000 });
  },
  async challengeClassBoard(code, date, nickname){
    const q = new URLSearchParams();
    q.set("code", code);
    if(date) q.set("date", date);
    if(nickname) q.set("nickname", nickname);
    return request("/challenge/class/board?" + q.toString());
  },

  /* ---------- 课堂模式 ---------- */
  async createClass(name){
    return request("/class", { method:"POST", body:{ name:name || "" }, timeout:8000 });
  },
  async joinClass(code, nickname){
    return request("/class/join", { method:"POST", body:{ code, nickname }, timeout:8000 });
  },
  async classStats(code, teacherKey){
    return request(`/class/stats?code=${encodeURIComponent(code)}`, {
      headers:{ "x-teacher-key":teacherKey }
    });
  },
  async finishClass(code, teacherKey){
    return request("/class/finish", {
      method:"POST", body:{ code }, headers:{ "x-teacher-key":teacherKey }
    });
  },
  async deleteClass(code, teacherKey){
    return request(`/class?code=${encodeURIComponent(code)}`, {
      method:"DELETE", headers:{ "x-teacher-key":teacherKey }
    });
  },

  /* ---------- v4.4 AI（可选） ---------- */
  async coach(question, log){
    return aiRequest("/coach", { method:"POST", body:{ question, log:log || [] }, timeout:30000 });
  },
  async manager(question, context, meta = {}){
    return aiRequest("/manager", {
      method:"POST",
      body:Object.assign({ question, context }, meta),
      timeout:30000
    });
  },
  async review(payload){
    return aiRequest("/review", { method:"POST", body:payload, timeout:30000 });
  },
  async vision(image){
    return aiRequest("/vision", { method:"POST", body:{ image }, timeout:45000 });
  },

  /* 旧版本留下的空实现现在有了真实去处：按日期榜单 */
  async leaderboard(date, nickname){ return this.dailyBoard(date, nickname); }
};
