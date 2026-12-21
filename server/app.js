/* v4.3 单进程 HTTP 应用：同一个端口上同时提供 dist 静态站点与 /api。
   不部署服务端时，dist 仍然是完整可玩的静态站点；接口全部失败时前端自行降级。
   依赖只有 Node 内置模块（Node 20+）。 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import {
  MAX_BODY, MAX_TOTAL, CODE_RE, WRONG_KEYS,
  cleanText, checkCode, checkClassName, checkNickname, checkScore, dailySeed, dateKey,
  challengeSeed, checkChallengeScore
} from "./validate.js";
import {
  CHALLENGE_RETENTION_DAYS, CHALLENGE_TTL_SECONDS, globalKey, classKey, classDateKey,
  withinRetention, retentionDates, readScores, putScore, publicBoard, readClass, writeClass
} from "./challenge-board.js";
import { createAI } from "./ai.js";
import { createAICache, cacheKey } from "./ai-cache.js";
import {
  MAX_QUESTION, MAX_IMAGE_BYTES, buildPrompt, sanitizeModel, buildVisionPrompt,
  sanitizeVision, validateImage,
  sanitizeManagerContext, sanitizeReviewContext, buildManagerPrompt, buildReviewPrompt,
  managerLocalAnswer, sanitizeManagerModel, sanitizeReviewModel
} from "./ai-prompts.js";
import { answer as localAnswer } from "../src/game/knowledge.js";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/* 健康检查版本号只从 package.json 读取（根目录与 deploy-node/ 都是 server/ 的上一级），
   单一来源：不在代码里再写一份版本号；读取失败直接报错，避免悄悄返回过期版本。 */
function readAppVersion(){
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  if(!pkg || !pkg.version) throw new Error("package.json 缺少 version");
  return "v" + pkg.version;
}
const APP_VERSION = readAppVersion();
const MIME = {
  ".html":"text/html;charset=utf-8", ".js":"text/javascript;charset=utf-8",
  ".css":"text/css;charset=utf-8", ".json":"application/json;charset=utf-8",
  ".webmanifest":"application/manifest+json", ".svg":"image/svg+xml",
  ".png":"image/png", ".webp":"image/webp", ".jpg":"image/jpeg", ".jpeg":"image/jpeg",
  ".ico":"image/x-icon", ".txt":"text/plain;charset=utf-8", ".map":"application/json"
};

function sha256(s){ return crypto.createHash("sha256").update(String(s)).digest("hex"); }
function newTeacherKey(){ return crypto.randomBytes(18).toString("base64url"); }
function newCode(){
  let out = "";
  for(let i = 0; i < 6; i++) out += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return out;
}
function clientIp(req){
  if(process.env.QCR_TRUST_PROXY === "1"){
    const xf = req.headers["x-forwarded-for"];
    if(typeof xf === "string" && xf) return xf.split(",")[0].trim();
  }
  return (req.socket && req.socket.remoteAddress) || "unknown";
}

/* 固定窗口限流：单进程内存计数，够挡住手滑与脚本刷接口 */
function bucket(max, windowMs){
  const map = new Map();
  return function hit(ip){
    const now = Date.now();
    let b = map.get(ip);
    if(!b || now - b.start >= windowMs){ b = { start:now, count:0 }; map.set(ip, b); }
    b.count++;
    if(map.size > 4000){
      for(const [k, v] of map) if(now - v.start > windowMs) map.delete(k);
    }
    return { ok:b.count <= max, retry:Math.max(1, Math.ceil((b.start + windowMs - now) / 1000)) };
  };
}

class HttpError extends Error {
  constructor(status, code, message){ super(message); this.status = status; this.code = code; }
}

function sendJSON(res, status, obj, extra = {}){
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, {
    "content-type":"application/json;charset=utf-8",
    "content-length":body.length,
    "cache-control":"no-store",
    ...extra
  });
  res.end(body);
}

function readJSON(req, limit = MAX_BODY){
  return new Promise((resolve, reject) => {
    let size = 0, done = false;
    const chunks = [];
    const finish = (fn, v) => { if(done) return; done = true; fn(v); };
    req.on("data", chunk => {
      if(done) return;
      size += chunk.length;
      if(size > limit){
        /* 超限立刻回 413，但把剩余请求体读掉再结束连接，避免客户端只看到 socket 断开 */
        finish(reject, new HttpError(413, "body_too_large", `请求体超过 ${Math.round(limit / 1024)} KB`));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if(done) return;
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if(!raw) return finish(resolve, null);
      try{ finish(resolve, JSON.parse(raw)); }
      catch(e){ finish(reject, new HttpError(400, "bad_json", "请求体不是合法 JSON")); }
    });
    req.on("error", e => finish(reject, e));
  });
}

function cacheFor(rel, ext){
  if(rel === "/index.html" || rel === "/sw.js") return "no-cache, no-store, must-revalidate";
  if(rel.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  if(rel.startsWith("/icons/") || rel.startsWith("/art/")) return "public, max-age=604800";
  if(ext === ".html") return "no-cache, must-revalidate";
  return "public, max-age=300";
}

function sortScores(day){
  return Object.values(day).sort((a, b) =>
    (b.correct - a.correct) || (b.score - a.score) || (a.ts - b.ts)
  );
}
function pub(rec){
  return { nickname:rec.nickname, score:rec.score, correct:rec.correct, total:rec.total, grade:rec.grade };
}

function classStats(data, code, today){
  const cls = data.classes[code];
  const memberNames = Object.keys(data.members[code] || {});
  const recs = [];
  for(const [date, day] of Object.entries(data.scores || {})){
    for(const rec of Object.values(day)) if(rec.classCode === code) recs.push(Object.assign({ date }, rec));
  }
  const todayRecs = recs.filter(r => r.date === today);
  const use = todayRecs.length ? todayRecs : recs;
  const usedDate = use.length ? use.map(r => r.date).sort().pop() : null;
  const submitted = [...new Set(use.map(r => r.nickname))];
  const memberN = memberNames.length;
  const completion = memberN ? Math.round(submitted.length / memberN * 1000) / 1000 : 0;
  const avgScore = use.length ? Math.round(use.reduce((a, r) => a + r.score, 0) / use.length) : null;

  const wrongDist = {};
  WRONG_KEYS.forEach(k => { wrongDist[k] = 0; });
  use.forEach(r => {
    for(const [k, n] of Object.entries(r.wrong || {})) if(k in wrongDist) wrongDist[k] += n;
  });

  const stuckMap = new Map();
  use.forEach(r => (r.stuck || []).forEach(s => stuckMap.set(s, (stuckMap.get(s) || 0) + 1)));
  const stuck = [...stuckMap.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([label, count]) => ({ label, count }));

  const top = use.slice().sort((a, b) => b.correct - a.correct || b.score - a.score || a.ts - b.ts)
    .slice(0, 10).map(r => Object.assign({ date:r.date }, pub(r)));

  return {
    code,
    name:cls.name || "",
    status:cls.status,
    createdAt:cls.createdAt,
    date:usedDate,
    members:memberN,
    submitted:submitted.length,
    completion,
    avgScore,
    wrongDist,
    stuck,
    missing:memberNames.filter(n => !submitted.includes(n)).slice(0, 12),
    top,
    recent:use.slice().sort((a, b) => b.ts - a.ts).slice(0, 10).map(r => Object.assign({ date:r.date }, pub(r)))
  };
}

export function createApp({ distDir, store, ai, version = APP_VERSION, now = () => new Date() } = {}){
  if(!store) throw new Error("createApp 需要 store");
  const model = ai || createAI(process.env);
  const aiCache = createAICache({ store });
  const root = path.resolve(distDir || "dist");
  const limit = {
    read:bucket(180, 60000),
    write:bucket(60, 60000),
    submit:bucket(20, 60000),
    create:bucket(10, 60000),
    join:bucket(30, 60000),
    aiAsk:bucket(20, 60000),
    manager:bucket(20, 60000),
    review:bucket(5, 60000),
    vision:bucket(8, 60000)
  };
  const managerRunQuota = new Map();
  const managerDayQuota = new Map();
  /* v4.9：本次会话的 AI 调用计数（单进程内存，仅当前会话有效）。
     used 只在真正发起模型请求时 +1（含超时 / 500 / 429 失败请求）；缓存命中只累计 cached，不计入 used。 */
  const AI_SESSION_LIMIT = Math.max(1, Math.floor(Number(process.env.QCR_AI_SESSION_LIMIT || 40)));
  const sessionUsage = new Map();
  const today = () => dateKey(now());

  function sessionIdOf(req){
    const raw = req && req.headers ? req.headers["x-qcr-session"] : "";
    const s = typeof raw === "string" ? raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) : "";
    return s || ("ip:" + clientIp(req));
  }
  function usageBucket(sid){
    let u = sessionUsage.get(sid);
    if(!u){ u = { used:0, cached:0 }; sessionUsage.set(sid, u); }
    if(sessionUsage.size > 4000){
      const first = sessionUsage.keys().next().value;
      if(first !== undefined && first !== sid) sessionUsage.delete(first);
    }
    return u;
  }
  function usageSnapshot(sid){
    const u = usageBucket(sid);
    return { used:u.used, cached:u.cached, limit:AI_SESSION_LIMIT, remaining:Math.max(0, AI_SESSION_LIMIT - u.used) };
  }
  function bumpUsed(sid){ usageBucket(sid).used++; }
  function bumpCached(sid){ usageBucket(sid).cached++; }
  function sessionLimitReached(sid){ return usageBucket(sid).used >= AI_SESSION_LIMIT; }
  function aiUsageFor(req){ return usageSnapshot(sessionIdOf(req)); }

  function hitQuota(map, key, max){
    const nowTs = Date.now();
    let b = map.get(key);
    if(!b || nowTs - b.at > 24 * 3600 * 1000){ b = { count:0, at:nowTs }; map.set(key, b); }
    b.count++;
    if(map.size > 4000){
      for(const [k, v] of map) if(nowTs - v.at > 24 * 3600 * 1000) map.delete(k);
    }
    return b.count <= max;
  }
  function quotaGate(res, ok, scope, message){
    if(ok) return true;
    sendJSON(res, 429, { ok:false, error:"rate_limited", message }, {
      "retry-after":"60",
      "x-ratelimit-scope":scope
    });
    return false;
  }
  function aiFailure(e, label){
    console.warn(`[qcr] ${label}失败，回退本地：`, e && e.message);
    if(e && e.upstreamStatus === 429) throw new HttpError(429, "ai_rate_limited", "AI 请求太频繁，已回退本地");
    throw new HttpError(502, "ai_failed", "AI 暂不可用，已回退本地");
  }

  function gate(res, b, name){
    if(b.ok) return true;
    sendJSON(res, 429, { ok:false, error:"rate_limited", message:"请求太频繁，歇一会儿再试" }, {
      "retry-after":String(b.retry),
      "x-ratelimit-scope":name
    });
    return false;
  }
  function need(value, status, code, message){
    if(!value) throw new HttpError(status, code, message);
    return value;
  }
  /* v4.8：榜单 / 班级 / AI 缓存全部走外部 REST KV；未配置 KV 时明确不可用，不写本地假持久化 */
  function kvStore(){
    return (store && store.kind === "kv" && store.persistent && typeof store.kvGet === "function") ? store : null;
  }
  function needKv(){
    return need(kvStore(), 503, "storage_unavailable", "数据不持久 · 榜单不可用（服务端未配置外部 REST KV）");
  }
  function teacherOf(data, code, req){
    const cls = data.classes[code];
    need(cls, 404, "class_not_found", "班级码不存在，或班级已被删除");
    const key = req.headers["x-teacher-key"];
    need(typeof key === "string" && key && sha256(key) === cls.teacher, 401, "teacher_key_invalid", "教师密钥不对，只有创建者能看这个班");
    return cls;
  }

  async function handleApi(req, res, url){
    const ip = clientIp(req);
    const p = url.pathname;

    if(p === "/api/health"){
      if(req.method !== "GET") throw new HttpError(405, "method_not_allowed", "只支持 GET");
      if(!gate(res, limit.read(ip), "read")) return;
      return sendJSON(res, 200, {
        ok:true,
        version,
        storage:store.kind,
        persistent:!!store.persistent,
        aiCache:aiCache.mode,
        aiCachePersistent:aiCache.persistent,
        dateKey:today(),
        seed:dailySeed(today()),
        time:new Date().toISOString()
      });
    }

    /* ---------- AI：状态 / 诊断 / 视觉 ---------- */
    if(p === "/api/ai/status"){
      if(req.method !== "GET") throw new HttpError(405, "method_not_allowed", "只支持 GET");
      if(!gate(res, limit.read(ip), "read")) return;
      const st = model.status();
      const configured = st.configured != null ? !!st.configured : !!st.chat;
      return sendJSON(res, 200, Object.assign({ ok:true, mode:st.chat ? "ai" : "local", configured }, st, {
        cacheMode:aiCache.mode,
        cachePersistent:aiCache.persistent,
        cacheTtlSeconds:aiCache.ttlSeconds,
        cacheNote:aiCache.note,
        usage:aiUsageFor(req),
        sessionLimit:AI_SESSION_LIMIT
      }));
    }

    if(p === "/api/coach"){
      if(req.method !== "POST") throw new HttpError(405, "method_not_allowed", "只支持 POST");
      if(!gate(res, limit.aiAsk(ip), "ai")) return;
      const body = await readJSON(req);
      const question = cleanText(body && body.question, MAX_QUESTION);
      need(question, 400, "question_invalid", "问题不能为空，且不超过 200 字");
      need(model.status().chat, 503, "ai_not_configured", "服务端没有配置大模型，请使用本地检索");
      const sid = sessionIdOf(req);
      const local = localAnswer(question);
      if(local.refused) return sendJSON(res, 200, Object.assign({ ok:true, mode:"guard", usage:usageSnapshot(sid) }, local));
      if(sessionLimitReached(sid)){
        throw new HttpError(429, "session_limit", "本次会话 AI 调用已达上限，已回退本地检索");
      }
      bumpUsed(sid);
      try{
        const raw = await model.chat([{ role:"user", content:buildPrompt(question, body.log) }], { json:true });
        const out = sanitizeModel(raw, question);
        if(out.insufficient){
          /* 先把本地答案摊开，再覆盖 mode/reason：否则本地 answer() 里的 reason:"" 会把 ai_insufficient 冲掉 */
          return sendJSON(res, 200, Object.assign({}, local, { ok:true, mode:"local-fallback", reason:"ai_insufficient", usage:usageSnapshot(sid) }));
        }
        return sendJSON(res, 200, {
          ok:true, mode:"ai", answer:out.answer, citations:out.citations,
          followUp:out.followUp || local.followUp, refused:false,
          rejected:out.rejected, insufficient:false, usage:usageSnapshot(sid)
        });
      }catch(e){
        console.warn("[qcr] AI 诊断失败，回退本地：", e && e.message);
        throw new HttpError(502, "ai_failed", "AI 暂不可用，已回退本地检索");
      }
    }

    if(p === "/api/manager"){
      if(req.method !== "POST") throw new HttpError(405, "method_not_allowed", "只支持 POST");
      const body = await readJSON(req);
      const question = cleanText(body && body.question, MAX_QUESTION);
      need(question, 400, "question_invalid", "问题不能为空，且不超过 200 字");
      const st = model.status();
      need(st.manager != null ? st.manager : st.chat, 503, "ai_not_configured", "服务端没有配置大模型，请使用本地规则");
      const ctx = sanitizeManagerContext(body && body.context);
      const sid = sessionIdOf(req);
      const local = managerLocalAnswer(question, ctx);
      if(local.refused) return sendJSON(res, 200, Object.assign({}, local, { ok:true, mode:"guard", usage:usageSnapshot(sid) }));
      const runId = cleanText(body && body.runId, 64) || "default";
      const runOk = hitQuota(managerRunQuota, `${ip}|${runId}`, 20);
      if(!runOk) return quotaGate(res, false, "manager_run", "本局问店长次数已达上限，已回退本地");
      const dayOk = hitQuota(managerDayQuota, `${ip}|${runId}|${ctx.day}`, 5);
      if(!dayOk) return quotaGate(res, false, "manager_day", "今天问店长次数已达上限，已回退本地");
      if(!gate(res, limit.manager(ip), "manager")) return;
      const key = cacheKey("manager", today(), ctx, question);
      const hit = await aiCache.get(key);
      if(hit && hit.mode === "ai"){
        bumpCached(sid);
        return sendJSON(res, 200, Object.assign({}, hit, {
          cached:true, cacheMode:aiCache.mode, cachePersistent:aiCache.persistent, usage:usageSnapshot(sid)
        }));
      }
      if(sessionLimitReached(sid)){
        throw new HttpError(429, "session_limit", "本次会话 AI 调用已达上限，已回退本地规则");
      }
      bumpUsed(sid);
      try{
        const raw = await model.chat([{ role:"user", content:buildManagerPrompt(question, ctx) }], { json:true });
        const out = sanitizeManagerModel(raw, question);
        if(out.insufficient){
          return sendJSON(res, 200, Object.assign({}, local, { ok:true, mode:"local-fallback", reason:"ai_insufficient", usage:usageSnapshot(sid) }));
        }
        const payload = {
          ok:true, mode:"ai", answer:out.answer, citations:out.citations,
          followUp:out.followUp || local.followUp, refused:false,
          rejected:out.rejected, insufficient:false
        };
        const stored = await aiCache.set(key, payload);
        return sendJSON(res, 200, Object.assign({}, payload, {
          cached:false, cacheMode:stored || aiCache.mode, cachePersistent:aiCache.persistent, usage:usageSnapshot(sid)
        }));
      }catch(e){
        aiFailure(e, "AI 店长");
      }
    }

    if(p === "/api/review"){
      if(req.method !== "POST") throw new HttpError(405, "method_not_allowed", "只支持 POST");
      if(!gate(res, limit.review(ip), "review")) return;
      const body = await readJSON(req);
      const ctx = sanitizeReviewContext(body && body.context);
      need(ctx.day >= 1, 400, "review_invalid", "缺少当日复盘数据");
      const st = model.status();
      need(st.review != null ? st.review : st.chat, 503, "ai_not_configured", "服务端没有配置大模型，请使用本地复盘");
      const sid = sessionIdOf(req);
      const key = cacheKey("review", today(), ctx);
      const hit = await aiCache.get(key);
      if(hit && hit.mode === "ai"){
        bumpCached(sid);
        return sendJSON(res, 200, Object.assign({}, hit, {
          cached:true, cacheMode:aiCache.mode, cachePersistent:aiCache.persistent, usage:usageSnapshot(sid)
        }));
      }
      if(sessionLimitReached(sid)){
        throw new HttpError(429, "session_limit", "本次会话 AI 调用已达上限，已回退本地复盘");
      }
      bumpUsed(sid);
      try{
        const raw = await model.chat([{ role:"user", content:buildReviewPrompt(ctx) }], { json:true });
        const out = sanitizeReviewModel(raw);
        if(out.insufficient){
          return sendJSON(res, 200, { ok:true, mode:"local-fallback", reason:"ai_insufficient", usage:usageSnapshot(sid) });
        }
        const payload = {
          ok:true, mode:"ai", answer:out.answer, summary:out.answer, tomorrow:out.followUp,
          citations:out.citations, rejected:out.rejected, insufficient:false
        };
        const stored = await aiCache.set(key, payload);
        return sendJSON(res, 200, Object.assign({}, payload, {
          cached:false, cacheMode:stored || aiCache.mode, cachePersistent:aiCache.persistent, usage:usageSnapshot(sid)
        }));
      }catch(e){
        aiFailure(e, "AI 复盘");
      }
    }

    if(p === "/api/vision"){
      if(req.method !== "POST") throw new HttpError(405, "method_not_allowed", "只支持 POST");
      if(!gate(res, limit.vision(ip), "vision")) return;
      const body = await readJSON(req, Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 8192);
      const img = validateImage(body && body.image);
      if(!img.ok){
        throw img.code === "image_too_large"
          ? new HttpError(413, "image_too_large", "图片不能超过 4 MB")
          : new HttpError(400, "image_invalid", "只支持 JPEG / PNG / WebP 的 data URL");
      }
      need(model.status().vision, 503, "vision_not_configured", "服务端没有配置视觉模型，请用手动选择");
      const sid = sessionIdOf(req);
      if(sessionLimitReached(sid)){
        throw new HttpError(429, "session_limit", "本次会话 AI 调用已达上限，已回退手动选择");
      }
      bumpUsed(sid);
      try{
        const raw = await model.vision(body.image, buildVisionPrompt());
        return sendJSON(res, 200, {
          ok:true, mode:"vision", requiresConfirm:true, candidates:sanitizeVision(raw),
          note:"识别结果只是候选：需要你确认是哪一件货，才生成风险点。",
          usage:usageSnapshot(sid)
        });
      }catch(e){
        console.warn("[qcr] 视觉识别失败：", e && e.message);
        /* v4.9：按失败原因分类，不吞掉超时 / 429 / 上游 5xx，也不回传任何伪造候选 */
        if(e && e.timeout){
          throw new HttpError(504, "vision_timeout", "视觉模型请求超时");
        }
        if(e && e.upstreamStatus === 429){
          throw new HttpError(429, "vision_rate_limited", "视觉模型请求太频繁（429）");
        }
        if(e && e.upstreamStatus){
          throw new HttpError(502, "vision_failed", `视觉模型服务异常（HTTP ${e.upstreamStatus}）`);
        }
        throw new HttpError(502, "vision_failed", "视觉模型服务异常");
      }
    }

    /* ---------- v4.8 每日挑战 / 班级异步榜（REST KV 多键） ---------- */
    async function sendChallengeBoard(req, res, url, codeRequired){
      if(!gate(res, limit.read(ip), "read")) return;
      const kv = needKv();
      const todayKey = today();
      const date = url.searchParams.get("date") || todayKey;
      need(/^\d{4}-\d{2}-\d{2}$/.test(date), 400, "date_invalid", "日期格式应为 YYYY-MM-DD");
      need(date <= todayKey, 400, "date_invalid", "不能查看未来日期");
      const codeRaw = url.searchParams.get("code") || url.searchParams.get("classCode");
      let code = null;
      if(codeRaw){
        code = checkCode(codeRaw);
        need(code, 400, "class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
      }
      if(codeRequired) need(code, 400, "class_invalid", "缺少班级码");
      const nicknameRaw = url.searchParams.get("nickname");
      const nickname = nicknameRaw ? checkNickname(nicknameRaw) : null;
      if(nicknameRaw && !nickname) throw new HttpError(400, "nickname_invalid", "昵称需为 1–16 个字符");
      let cls = null;
      if(code){
        cls = await readClass(kv, code);
        need(cls, 404, "class_not_found", "班级码不存在，或班级已被删除");
      }
      const expired = !withinRetention(date, todayKey);
      let board = { scores:{} };
      if(!expired){
        const key = code ? classDateKey(code, date) : globalKey(date);
        board = await readScores(kv, key);
      }
      const out = publicBoard(board, nickname);
      return sendJSON(res, 200, Object.assign({
        ok:true, date, code, className:cls ? cls.name : "", expired,
        retentionDays:CHALLENGE_RETENTION_DAYS, dates:retentionDates(todayKey),
        storage:store.kind, persistent:!!store.persistent, now:todayKey
      }, out));
    }

    if(p === "/api/challenge/board"){
      if(req.method !== "GET") throw new HttpError(405, "method_not_allowed", "只支持 GET");
      return sendChallengeBoard(req, res, url, false);
    }
    if(p === "/api/challenge/class/board"){
      if(req.method !== "GET") throw new HttpError(405, "method_not_allowed", "只支持 GET");
      return sendChallengeBoard(req, res, url, true);
    }
    if(p === "/api/challenge/submit"){
      if(req.method !== "POST") throw new HttpError(405, "method_not_allowed", "只支持 POST");
      if(!gate(res, limit.submit(ip), "submit")) return;
      const body = await readJSON(req);
      const checked = checkChallengeScore(body, today());
      if(!checked.ok) throw new HttpError(400, checked.error.code, checked.error.message);
      const v = checked.value;
      const kv = needKv();
      let cls = null;
      if(v.classCode){
        cls = await readClass(kv, v.classCode);
        need(cls, 404, "class_not_found", "班级码不存在，或班级已被删除");
        need(cls.status === "open", 409, "class_closed", "这个班级已经结束，不再收新的成绩");
      }
      const ts = Date.now();
      const globalBoard = await readScores(kv, globalKey(v.dateKey));
      const globalUpd = putScore(globalBoard, v.nickname, v.score, ts);
      await kv.kvSet(globalKey(v.dateKey), globalBoard, CHALLENGE_TTL_SECONDS);
      let classUpd = null;
      if(v.classCode){
        const classBoard = await readScores(kv, classDateKey(v.classCode, v.dateKey));
        classUpd = putScore(classBoard, v.nickname, v.score, ts);
        await kv.kvSet(classDateKey(v.classCode, v.dateKey), classBoard, CHALLENGE_TTL_SECONDS);
      }
      return sendJSON(res, 200, {
        ok:true, date:v.dateKey, nickname:v.nickname, score:v.score, classCode:v.classCode || null,
        best:{ nickname:v.nickname, score:globalUpd.record.score },
        kept:!globalUpd.better, rank:globalUpd.rank, total:globalUpd.total,
        classRank:classUpd ? classUpd.rank : null,
        retentionDays:CHALLENGE_RETENTION_DAYS, ttlSeconds:CHALLENGE_TTL_SECONDS,
        storage:store.kind, persistent:!!store.persistent
      });
    }
    if((p === "/api/challenge/class" || p === "/api/challenge/class/create") && req.method === "POST"){
      if(!gate(res, limit.create(ip), "class_create")) return;
      const body = await readJSON(req);
      const name = checkClassName(body && body.name);
      if(body && body.name != null && body.name !== "" && !name){
        throw new HttpError(400, "class_name_invalid", "班级名最多 24 个字，且不能含 < > &");
      }
      const kv = needKv();
      let code = newCode(), guard = 0;
      while((await kv.kvGet(classKey(code))) && guard++ < 40) code = newCode();
      const teacherKey = newTeacherKey();
      const createdAt = Date.now();
      await writeClass(kv, { code, name, createdAt, teacher:sha256(teacherKey), status:"open", members:{} });
      return sendJSON(res, 201, {
        ok:true, code, teacherKey, name, createdAt,
        joinUrl:`?class=${code}`, retentionDays:CHALLENGE_RETENTION_DAYS,
        storage:store.kind, persistent:!!store.persistent
      });
    }
    if(p === "/api/challenge/class/join" && req.method === "POST"){
      if(!gate(res, limit.join(ip), "class_join")) return;
      const body = await readJSON(req);
      const code = checkCode(body && body.code);
      need(code, 400, "class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
      const nickname = checkNickname(body && body.nickname);
      need(nickname, 400, "nickname_invalid", "昵称需为 1–16 个字符，且不能含 < > &");
      const kv = needKv();
      const cls = await readClass(kv, code);
      need(cls, 404, "class_not_found", "班级码不存在，或班级已被删除");
      need(cls.status === "open", 409, "class_closed", "这个班级已经结束，不能再加入");
      if(!cls.members[nickname]) cls.members[nickname] = { joinedAt:Date.now() };
      await writeClass(kv, cls);
      return sendJSON(res, 200, {
        ok:true, code, nickname, members:Object.keys(cls.members).length, name:cls.name || "",
        retentionDays:CHALLENGE_RETENTION_DAYS, storage:store.kind, persistent:!!store.persistent
      });
    }

    /* ---------- 每日榜 ---------- */
    if(p === "/api/daily"){
      if(req.method !== "GET") throw new HttpError(405, "method_not_allowed", "只支持 GET");
      if(!gate(res, limit.read(ip), "read")) return;
      const date = url.searchParams.get("date") || today();
      need(/^\d{4}-\d{2}-\d{2}$/.test(date), 400, "date_invalid", "日期格式应为 YYYY-MM-DD");
      const nicknameRaw = url.searchParams.get("nickname");
      const nickname = nicknameRaw ? checkNickname(nicknameRaw) : null;
      if(nicknameRaw && !nickname) throw new HttpError(400, "nickname_invalid", "昵称需为 1–16 个字符");
      const data = await store.read();
      const day = (data.scores[date] || {});
      const sorted = sortScores(day);
      const top = sorted.slice(0, 20).map((r, i) => Object.assign({ rank:i + 1 }, pub(r)));
      let me = null;
      if(nickname){
        const i = sorted.findIndex(r => r.nickname === nickname);
        if(i >= 0) me = Object.assign({ rank:i + 1 }, pub(sorted[i]));
      }
      return sendJSON(res, 200, {
        ok:true, date, top, me, total:sorted.length,
        storage:store.kind, persistent:!!store.persistent, now:today()
      });
    }

    if(p === "/api/daily/submit"){
      if(req.method !== "POST") throw new HttpError(405, "method_not_allowed", "只支持 POST");
      if(!gate(res, limit.submit(ip), "submit")) return;
      const body = await readJSON(req);
      const checked = checkScore(body, today());
      if(!checked.ok) throw new HttpError(400, checked.error.code, checked.error.message);
      const v = checked.value;

      let result;
      try{
        result = await store.mutate(data => {
          if(v.classCode){
            const cls = data.classes[v.classCode];
            need(cls, 404, "class_not_found", "班级码不存在，或班级已被删除");
            need(cls.status === "open", 409, "class_closed", "这个班级已经结束，不再收新的成绩");
          }
          const day = data.scores[v.dateKey] || (data.scores[v.dateKey] = {});
          const prev = day[v.nickname] || null;
          const better = !prev || v.correct > prev.correct || (v.correct === prev.correct && v.score > prev.score);
          const rec = {
            nickname:v.nickname,
            correct:v.correct, total:v.total, score:v.score, grade:v.grade,
            wrong:v.wrong, stuck:v.stuck,
            classCode:v.classCode || null,
            ts:Date.now(),
            submits:prev ? (prev.submits || 1) + 1 : 1
          };
          /* 同昵称同日只保留最好一次：分数不更好就保留原记录；
             但如果这次带了班级码，仍要把班级挂上，否则「先玩后入班」的学生永远进不了班级统计。 */
          if(better){
            day[v.nickname] = rec;
          }else{
            day[v.nickname] = Object.assign({}, prev, {
              classCode:v.classCode || prev.classCode || null,
              submits:rec.submits
            });
          }
          const sorted = sortScores(day);
          const mine = day[v.nickname];
          return {
            best:pub(mine),
            kept:!better,
            rank:sorted.findIndex(r => r.nickname === v.nickname) + 1,
            total:sorted.length,
            date:v.dateKey
          };
        });
      }catch(e){
        if(e instanceof HttpError) throw e;
        throw e;
      }
      return sendJSON(res, 200, Object.assign({ ok:true }, result, {
        storage:store.kind, persistent:!!store.persistent
      }));
    }

    /* ---------- 课堂模式 ---------- */
    if(p === "/api/class" && req.method === "POST"){
      if(!gate(res, limit.create(ip), "class_create")) return;
      const body = await readJSON(req);
      const name = checkClassName(body && body.name);
      if(body && body.name != null && body.name !== "" && !name){
        throw new HttpError(400, "class_name_invalid", "班级名最多 24 个字，且不能含 < > &");
      }
      const out = await store.mutate(data => {
        let code = newCode();
        let guard = 0;
        while(data.classes[code] && guard++ < 40) code = newCode();
        const teacherKey = newTeacherKey();
        const createdAt = Date.now();
        data.classes[code] = { code, name, createdAt, teacher:sha256(teacherKey), status:"open" };
        data.members[code] = {};
        return { code, teacherKey, name, createdAt };
      });
      return sendJSON(res, 201, Object.assign({ ok:true }, out, {
        joinUrl:`?class=${out.code}`,
        storage:store.kind, persistent:!!store.persistent
      }));
    }

    if(p === "/api/class/join" && req.method === "POST"){
      if(!gate(res, limit.join(ip), "class_join")) return;
      const body = await readJSON(req);
      const code = checkCode(body && body.code);
      need(code, 400, "class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
      const nickname = checkNickname(body && body.nickname);
      need(nickname, 400, "nickname_invalid", "昵称需为 1–16 个字符，且不能含 < > &");
      const out = await store.mutate(data => {
        const cls = data.classes[code];
        need(cls, 404, "class_not_found", "班级码不存在，或班级已被删除");
        need(cls.status === "open", 409, "class_closed", "这个班级已经结束，不能再加入");
        const members = data.members[code] || (data.members[code] = {});
        if(!members[nickname]) members[nickname] = { joinedAt:Date.now() };
        return { code, nickname, members:Object.keys(members).length, name:cls.name || "" };
      });
      return sendJSON(res, 200, Object.assign({ ok:true }, out, {
        storage:store.kind, persistent:!!store.persistent
      }));
    }

    if(p === "/api/class/stats" && req.method === "GET"){
      if(!gate(res, limit.read(ip), "read")) return;
      const code = checkCode(url.searchParams.get("code"));
      need(code, 400, "class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
      const data = await store.read();
      teacherOf(data, code, req);
      const stats = classStats(data, code, today());
      return sendJSON(res, 200, Object.assign({ ok:true }, stats, {
        storage:store.kind, persistent:!!store.persistent
      }));
    }

    if(p === "/api/class/finish" && req.method === "POST"){
      if(!gate(res, limit.write(ip), "write")) return;
      const body = await readJSON(req);
      const code = checkCode(body && body.code);
      need(code, 400, "class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
      const out = await store.mutate(data => {
        const cls = teacherOf(data, code, req);
        cls.status = "closed";
        cls.closedAt = Date.now();
        return { code, status:cls.status, closedAt:cls.closedAt };
      });
      return sendJSON(res, 200, Object.assign({ ok:true }, out));
    }

    if(p === "/api/class" && req.method === "DELETE"){
      if(!gate(res, limit.write(ip), "write")) return;
      const code = checkCode(url.searchParams.get("code"));
      need(code, 400, "class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
      await store.mutate(data => {
        teacherOf(data, code, req);
        delete data.classes[code];
        delete data.members[code];
        for(const [date, day] of Object.entries(data.scores || {})){
          for(const nick of Object.keys(day)) if(day[nick].classCode === code) delete day[nick];
          if(!Object.keys(day).length) delete data.scores[date];
        }
        return true;
      });
      return sendJSON(res, 200, { ok:true, code, deleted:true });
    }

    throw new HttpError(404, "not_found", "没有这个接口");
  }

  async function serveStatic(req, res, url){
    let rel;
    try{ rel = decodeURIComponent(url.pathname); }
    catch(e){ throw new HttpError(400, "bad_path", "路径编码不对"); }
    if(rel === "/") rel = "/index.html";
    const target = path.resolve(root, "." + rel);
    if(target !== root && !target.startsWith(root + path.sep)) throw new HttpError(403, "forbidden", "路径越界");
    let stat = null;
    try{ stat = await fsp.stat(target); }catch(e){ /* 不存在 */ }
    let file = target;
    if(!stat || stat.isDirectory()){
      if(/\.[a-z0-9]+$/i.test(rel)) throw new HttpError(404, "not_found", "文件不存在");
      file = path.join(root, "index.html");
      try{ stat = await fsp.stat(file); }
      catch(e){ throw new HttpError(503, "dist_missing", "没有找到 dist/index.html，请先运行 npm run build"); }
    }
    const ext = path.extname(file).toLowerCase();
    const headers = {
      "content-type":MIME[ext] || "application/octet-stream",
      "content-length":stat.size,
      "cache-control":cacheFor(rel, ext)
    };
    if(req.method === "HEAD"){ res.writeHead(200, headers); return res.end(); }
    res.writeHead(200, headers);
    fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  }

  return async function handler(req, res){
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "strict-origin-when-cross-origin");
    res.setHeader("permissions-policy", "geolocation=(), microphone=(), camera=()");
    let url;
    try{ url = new URL(req.url || "/", "http://localhost"); }
    catch(e){ return sendJSON(res, 400, { ok:false, error:"bad_url", message:"请求地址不合法" }); }

    try{
      if(url.pathname === "/api" || url.pathname.startsWith("/api/")){
        return await handleApi(req, res, url);
      }
      if(req.method !== "GET" && req.method !== "HEAD"){
        throw new HttpError(405, "method_not_allowed", "静态资源只支持 GET / HEAD");
      }
      return await serveStatic(req, res, url);
    }catch(e){
      if(e instanceof HttpError){
        const payload = { ok:false, error:e.code, message:e.message };
        /* v4.9：AI 接口失败也带会话计数，前端与实际请求次数保持一致 */
        if(/^\/api\/(ai\/status|coach|manager|review|vision)$/.test(url.pathname)){
          payload.usage = aiUsageFor(req);
        }
        return sendJSON(res, e.status, payload);
      }
      console.error("[qcr] 请求处理异常：", e && e.stack ? e.stack : e);
      return sendJSON(res, 500, { ok:false, error:"internal", message:"服务端出了点问题" });
    }
  };
}

export { HttpError, CODE_RE };
