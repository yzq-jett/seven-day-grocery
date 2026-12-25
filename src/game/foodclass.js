/* 校园食品安全课纯逻辑：评分、回执编解码、去重导入、统计与导出。
   约束：
   - 不碰 DOM / 网络 / AI；只读写 qcr_foodclass_v1 与 qcr_foodclass_run_v1；
   - 不读写正式存档 qcr_save_v3 / qcr_ach / qcr_endings / qcr_history 等既有键；
   - 统计只做本机汇总，不做显著性检验、不展示 p 值。 */
import { ENDINGS } from "../data/endings.js";
import {
  FC, BASIS_OPTIONS, ACTION_OPTIONS, NO_BASIS, MINI_ACTION_IDS, QUESTIONS, LIKERT_LABELS,
  FEEDBACK_QUESTIONS, PRE_ORDER, POST_ORDER, BANNED_WORDS
} from "../data/foodclass.js";
import { getRaw, setRaw, removeKey } from "../services/storage.js";
import { dateKey } from "./seed.js";
import { buildMisconceptionMap, m6FromLog } from "./depth.js";

const BASIS_IDS = BASIS_OPTIONS.map(x => x.id);
const ACTION_IDS = ACTION_OPTIONS.map(x => x.id);
const ENDING_IDS = Object.keys(ENDINGS).concat("unknown");
const ANON_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const QUESTION_BY_ITEM = QUESTIONS.reduce((a, q) => { a[q.itemId] = q; return a; }, {});

function randChar(chars){
  const i = Math.floor(Math.random() * chars.length);
  return chars[i];
}
function randHex(n){
  let s = "";
  for(let i = 0; i < n; i++) s += "0123456789abcdef"[Math.floor(Math.random() * 16)];
  return s;
}

/* ---------- 匿名编号 / attemptId ---------- */
function newAnonCode(){
  return "K-" + [0, 1, 2, 3].map(() => randChar(ANON_CHARS)).join("");
}
function newAttemptId(anonCode){
  const d = dateKey().replace(/-/g, "");
  const code = String(anonCode || newAnonCode()).replace(/^K-/, "").toLowerCase();
  return `fcl_${d}_${code}_${randHex(6)}`;
}
function isValidAnonCode(s){
  return typeof s === "string" && /^K-[A-HJ-NP-Z2-9]{4}$/.test(s);
}
function isValidAttemptId(s){
  return typeof s === "string" && /^[a-z0-9_]{8,48}$/.test(s);
}

/* ---------- Base64URL / UTF-8 ---------- */
function b64urlEncode(str){
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function b64urlDecode(s){
  const b = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const pad = b + "=".repeat((4 - (b.length % 4)) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* ---------- 前后测答案 ---------- */
function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }

/* v4.28 极简课堂：三选一答案编码为 [NO_BASIS, action]。
   旧版五依据答案 [basis, action] 继续合法，统计按各自口径处理。 */
function isNoBasis(basis){ return basis === NO_BASIS; }
function validPairAnswer(pair){
  return Array.isArray(pair) && pair.length === 2
    && (BASIS_IDS.includes(pair[0]) || isNoBasis(pair[0])) && ACTION_IDS.includes(pair[1]);
}
function isAnswersComplete(answers){
  if(!answers || typeof answers !== "object") return false;
  return QUESTIONS.every(q => validPairAnswer(answers[q.itemId]));
}
function answerArray(answers){
  const complete = isAnswersComplete(answers);
  if(!complete) return null;
  return QUESTIONS.map(q => {
    const p = answers[q.itemId];
    return [p[0], p[1]];
  });
}
function answersFromArray(arr){
  if(!Array.isArray(arr)) return {};
  const out = {};
  QUESTIONS.forEach((q, i) => {
    const p = arr[i];
    if(validPairAnswer(p)) out[q.itemId] = [p[0], p[1]];
  });
  return out;
}

/* 评分：B 依据命中（0-5）、A 处置命中（0-5）、S=B+A（旧版 0-10 / 极简版 0-5）。
   极简版 basis=NO_BASIS：依据不计分、不记蒙对；唯一计分项处置答对即视为「完整判断」。 */
function scoreAnswers(answers){
  const per = QUESTIONS.map(q => {
    const p = answers && answers[q.itemId];
    const has = validPairAnswer(p);
    const basis = has ? p[0] : null;
    const action = has ? p[1] : null;
    const actionOnly = has && isNoBasis(basis);
    const basisOk = has && !actionOnly && basis === q.basis;
    const actionOk = has && q.actions.includes(action);
    return {
      id: q.id, itemId: q.itemId, name: q.name,
      basis, action, answered: has, actionOnly,
      basisOk, actionOk,
      both: actionOnly ? actionOk : (basisOk && actionOk),
      guessed: has && !actionOnly && !basisOk && actionOk,
      q1Waste: q.itemId === "chocolate" && action === "discard"
    };
  });
  const basis = per.filter(x => x.basisOk).length;
  const action = per.filter(x => x.actionOk).length;
  const both = per.filter(x => x.both).length;
  const guessed = per.filter(x => x.guessed).length;
  const answered = per.filter(x => x.answered).length;
  const actionOnly = answered === QUESTIONS.length && per.every(x => x.actionOnly);
  const basisApplicable = per.filter(x => x.answered && !x.actionOnly).length;
  return {
    basis, action, total: basis + action, both, guessed,
    q1Waste: per[0] && per[0].q1Waste ? 1 : 0,
    answered, complete: answered === QUESTIONS.length,
    actionOnly, basisApplicable, maxPoints: actionOnly ? 5 : 10, per
  };
}

/* ---------- 课堂游戏摘要 ---------- */
function countWrongByType(log){
  const out = { safe: 0, borderline: 0, microbe: 0, toxin: 0, lethal: 0 };
  (Array.isArray(log) ? log : []).forEach(x => {
    if(x && x.correct === false && out[x.truth] != null) out[x.truth]++;
  });
  return out;
}

function buildGameSummary(S, e, opts){
  const o = opts || {};
  const log = Array.isArray(S && S.log) ? S.log.filter(Boolean) : [];
  const now = Date.now();
  const startedAt = (S && S.lessonStartedAt) || o.startedAt || null;
  const endedAt = o.endedAt || now;
  const durationSec = o.durationSec != null
    ? o.durationSec
    : (startedAt ? Math.max(0, Math.round((endedAt - startedAt) / 1000)) : 0);
  const answered = log.filter(x => typeof x.basisCorrect === "boolean");
  const basisCorrect = answered.filter(x => x.basisCorrect).length;
  const disposalCorrect = log.filter(x => x.correct).length;
  const bothCorrect = answered.filter(x => x.basisCorrect && x.correct).length;
  const guessedRight = log.filter(x => x.guessedRight || (x.correct && x.basisCorrect === false)).length;
  const safeSeen = log.filter(x => x.truth === "safe").length;
  const wasteSafe = log.filter(x => x.waste === true).length;
  const discarded = log.filter(x => x.action === "discard").length;
  const returned = log.filter(x => x.action === "ret").length;
  let daysCompleted;
  if(o.daysCompleted != null) daysCompleted = o.daysCompleted;
  else if(o.status !== "stopped" && !S.over && !S.lethalHit && !S.lessonStopped && S.day >= 7) daysCompleted = 7;
  else if(S.phase === "night") daysCompleted = Math.max(0, Math.min(7, S.day));
  else daysCompleted = Math.max(0, Math.min(7, S.day - 1));
  const status = o.status || (S.lessonStopped ? "stopped" : "ended");
  const endingId = (e && e.id) || "unknown";
  const endingTitle = (e && e.title) || (ENDINGS[endingId] && ENDINGS[endingId].title) || "未知结局";
  return {
    startedAt, endedAt, durationSec,
    seed: (S && S.seed) || FC.seed,
    season: (S && S.season) || FC.season,
    status,
    daysCompleted,
    judgments: log.length,
    endedEarly: o.endedEarly != null ? !!o.endedEarly : (daysCompleted < 7),
    endingId, endingTitle,
    /* v4.17：0 次判断就提前结束不给评级，记为「未完成」 */
    grade: log.length === 0 ? "未完成" : ((e && e.grade) || "—"),
    basisAnswered: answered.length,
    basisCorrect, disposalCorrect, bothCorrect, guessedRight,
    safeSeen, wasteSafe, discarded, returned,
    accidents: (S && S.stats && S.stats.accidents) || 0,
    lethalHit: !!(S && S.lethalHit),
    H: S ? S.H : null, P: S ? S.P : null, T: S ? S.T : null,
    intelUsed: (S && S.stats && S.stats.intel) || 0,
    wrongByType: countWrongByType(log),
    /* v4.23：M6 体验观察派生值（只读；按中文名映射 apple1；试吃关来源见 v4.23.3 记录字段） */
    ...m6FromLog(log)
  };
}

/* ---------- 回执码 ---------- */
function gameToShort(g){
  if(!g || typeof g !== "object") return null;
  const w = g.wrongByType || {};
  const out = {
    status: g.status === "stopped" ? "stopped" : "ended",
    days: Number(g.daysCompleted) || 0,
    j: Number(g.judgments) || 0,
    ba: Number(g.basisAnswered) || 0,
    bc: Number(g.basisCorrect) || 0,
    dc: Number(g.disposalCorrect) || 0,
    both: Number(g.bothCorrect) || 0,
    guess: Number(g.guessedRight) || 0,
    safe: Number(g.safeSeen) || 0,
    waste: Number(g.wasteSafe) || 0,
    acc: Number(g.accidents) || 0,
    H: Number(g.H) || 0,
    P: Number(g.P) || 0,
    T: Number(g.T) || 0,
    intel: Number(g.intelUsed) || 0,
    ending: ENDING_IDS.includes(g.endingId) ? g.endingId : "unknown",
    grade: String(g.grade || "—").slice(0, 4),
    early: g.endedEarly ? 1 : 0,
    sec: Math.max(0, Math.round(Number(g.durationSec) || 0)),
    wrong: {
      safe: Number(w.safe) || 0,
      borderline: Number(w.borderline) || 0,
      microbe: Number(w.microbe) || 0,
      toxin: Number(w.toxin) || 0,
      lethal: Number(w.lethal) || 0
    }
  };
  /* v4.23 M6 体验观察派生值（可选字段；旧记录/旧回执无此字段，不补 0） */
  if(g.m6AppleSeen === 0 || g.m6AppleSeen === 1){
    out.m6s = g.m6AppleSeen;
    out.m6w = g.m6AppleWasted === 1 ? 1 : 0;
  }
  return out;
}

function gameFromShort(g, defaultEndingTitle){
  if(!g) return null;
  const id = ENDING_IDS.includes(g.ending) ? g.ending : "unknown";
  const out = {
    startedAt: null, endedAt: null,
    durationSec: Number(g.sec) || 0,
    seed: FC.seed, season: FC.season,
    status: g.status === "stopped" ? "stopped" : "ended",
    daysCompleted: Number(g.days) || 0,
    judgments: Number(g.j) || 0,
    endedEarly: !!g.early,
    endingId: id,
    endingTitle: (ENDINGS[id] && ENDINGS[id].title) || defaultEndingTitle || "未知结局",
    grade: g.grade || "—",
    basisAnswered: Number(g.ba) || 0,
    basisCorrect: Number(g.bc) || 0,
    disposalCorrect: Number(g.dc) || 0,
    bothCorrect: Number(g.both) || 0,
    guessedRight: Number(g.guess) || 0,
    safeSeen: Number(g.safe) || 0,
    wasteSafe: Number(g.waste) || 0,
    discarded: 0, returned: 0,
    accidents: Number(g.acc) || 0,
    lethalHit: id === "lethal",
    H: Number(g.H) || 0, P: Number(g.P) || 0, T: Number(g.T) || 0,
    intelUsed: Number(g.intel) || 0,
    wrongByType: {
      safe: Number(g.wrong && g.wrong.safe) || 0,
      borderline: Number(g.wrong && g.wrong.borderline) || 0,
      microbe: Number(g.wrong && g.wrong.microbe) || 0,
      toxin: Number(g.wrong && g.wrong.toxin) || 0,
      lethal: Number(g.wrong && g.wrong.lethal) || 0
    }
  };
  if(g.m6s === 0 || g.m6s === 1){
    out.m6AppleSeen = g.m6s;
    out.m6AppleWasted = g.m6w === 1 ? 1 : 0;
  }
  return out;
}

function recordDate(record){
  if(record && typeof record.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(record.dateKey)) return record.dateKey;
  const t = record && record.createdAt ? new Date(record.createdAt) : new Date();
  return dateKey(isNaN(t.getTime()) ? new Date() : t);
}

function buildReceiptPayload(record){
  const pre = answerArray(record && record.pre && record.pre.answers);
  const post = answerArray(record && record.post && record.post.answers);
  const fb = hasCompleteFeedback(record && record.feedback)
    ? FEEDBACK_QUESTIONS.map(q => Number(record.feedback[q.id]))
    : null;
  const out = {
    v: 1,
    aid: record.attemptId,
    id: record.anonCode,
    d: recordDate(record),
    pre,
    post,
    fb,
    game: record.game ? gameToShort(record.game) : null
  };
  /* v4.23.3 试吃关 M6 可选观察字段（旧记录缺省合法，不补 0） */
  if(record && (record.m6TrialSeen === 0 || record.m6TrialSeen === 1)){
    out.m6ts = record.m6TrialSeen;
    out.m6tw = record.m6TrialWrong === 1 ? 1 : 0;
  }
  return out;
}

function buildReceipt(record){
  try{
    const payload = buildReceiptPayload(record);
    return FC.receiptPrefix + b64urlEncode(JSON.stringify(payload));
  }catch(e){ return ""; }
}

function receiptFingerprint(record){
  const p = buildReceiptPayload(record);
  return JSON.stringify({ aid:p.aid, id:p.id, pre:p.pre, post:p.post, fb:p.fb, game:p.game, m6ts:p.m6ts, m6tw:p.m6tw });
}

function asInt(v, min, max){
  return Number.isInteger(v) && v >= min && v <= max;
}

function validatePayload(p){
  if(!p || typeof p !== "object" || Array.isArray(p)) return "回执内容不是对象";
  if(p.v !== 1) return "版本不符";
  if(!isValidAttemptId(p.aid)) return "attemptId 非法（aid）";
  if(!isValidAnonCode(p.id)) return "课堂编号非法";
  if(p.d != null && !(typeof p.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.d))) return "日期非法";
  const checkPairList = (arr, label) => {
    if(!Array.isArray(arr) || arr.length !== QUESTIONS.length) return `${label}选项不全`;
    for(const pair of arr){
      if(!validPairAnswer(pair)) return `${label}选项不全`;
    }
    return "";
  };
  const preErr = checkPairList(p.pre, "前测");
  if(preErr) return preErr;
  const postErr = checkPairList(p.post, "后测");
  if(postErr) return postErr;
  if(p.fb !== null){
    if(!Array.isArray(p.fb) || p.fb.length !== 5 || !p.fb.every(v => asInt(v, 1, 5))) return "反馈选项非法";
  }
  /* v4.23.3 试吃关 M6 可选观察字段：旧回执缺省合法 */
  if(p.m6ts !== undefined && !(p.m6ts === 0 || p.m6ts === 1)) return "M6 试吃关字段非法";
  if(p.m6tw !== undefined && !(p.m6tw === 0 || p.m6tw === 1)) return "M6 试吃关字段非法";
  if(p.m6tw === 1 && p.m6ts !== 1) return "M6 试吃关字段非法";
  if(p.game !== null){
    const g = p.game;
    if(!g || typeof g !== "object" || Array.isArray(g)) return "游戏摘要非法";
    if(!["ended", "stopped"].includes(g.status)) return "游戏状态非法";
    if(!asInt(g.days, 0, 7)) return "完成天数非法";
    if(!asInt(g.j, 0, 60)) return "判断次数非法";
    if(!asInt(g.j, 0, 60) || !asInt(g.ba, 0, 60) || !asInt(g.bc, 0, 60) || !asInt(g.dc, 0, 60)
      || !asInt(g.both, 0, 60) || !asInt(g.guess, 0, 60) || !asInt(g.safe, 0, 60)
      || !asInt(g.waste, 0, 60) || !asInt(g.acc, 0, 60) || !asInt(g.intel, 0, 100)) return "游戏摘要数值非法";
    if(!asInt(g.H, 0, 100) || !asInt(g.P, 0, 100) || !asInt(g.T, 0, 100)) return "游戏三项数值非法";
    if(!ENDING_IDS.includes(g.ending)) return "结局编号非法";
    if(typeof g.grade !== "string" || !g.grade.trim() || g.grade.length > 4) return "评级非法";
    if(!(g.early === 0 || g.early === 1)) return "提前结束标记非法";
    if(!asInt(g.sec, 0, 86400)) return "用时非法";
    const w = g.wrong;
    if(!w || typeof w !== "object" || Array.isArray(w)) return "错误分类非法";
    for(const k of ["safe", "borderline", "microbe", "toxin", "lethal"]){
      if(!asInt(w[k], 0, 60)) return "错误分类非法";
    }
    /* v4.23 可选 M6 体验观察派生字段（旧回执缺省合法，不补 0） */
    if(g.m6s !== undefined && !(g.m6s === 0 || g.m6s === 1)) return "M6 观察字段非法";
    if(g.m6w !== undefined && !(g.m6w === 0 || g.m6w === 1)) return "M6 观察字段非法";
    if(g.m6w === 1 && g.m6s !== 1) return "M6 观察字段非法";
  }
  return "";
}

function parseReceipt(code, now){
  const raw = String(code == null ? "" : code).trim();
  if(!raw) return { ok:false, reason:"空回执" };
  if(raw.length > FC.maxReceiptLen) return { ok:false, reason:"回执过长" };
  if(!raw.startsWith(FC.receiptPrefix)) return { ok:false, reason:"不是 FC1- 回执" };
  const body = raw.slice(FC.receiptPrefix.length);
  if(!/^[A-Za-z0-9_-]+$/.test(body)) return { ok:false, reason:"编码无法解析" };
  let payload;
  try{
    payload = JSON.parse(b64urlDecode(body));
  }catch(e){ return { ok:false, reason:"编码无法解析" }; }
  const err = validatePayload(payload);
  if(err) return { ok:false, reason:err };
  return { ok:true, payload };
}

function recordFromPayload(p, now){
  const ts = now == null ? Date.now() : now;
  const feedback = Array.isArray(p.fb)
    ? { q1:p.fb[0], q2:p.fb[1], q3:p.fb[2], q4:p.fb[3], q5:p.fb[4], submittedAt:null }
    : null;
  const rec = {
    attemptId: p.aid,
    anonCode: p.id,
    createdAt: ts,
    updatedAt: ts,
    source: "receipt",
    dateKey: p.d || dateKey(new Date(ts)),
    pre: { answers: answersFromArray(p.pre), startedAt:null, submittedAt:null, durationMs:null },
    game: gameFromShort(p.game),
    post: { answers: answersFromArray(p.post), startedAt:null, submittedAt:null, durationMs:null },
    feedback,
    importedAt: ts
  };
  if(p.m6ts === 0 || p.m6ts === 1){
    rec.m6TrialSeen = p.m6ts;
    rec.m6TrialWrong = p.m6tw === 1 ? 1 : 0;
  }
  return rec;
}

/* ---------- 完整性 / 去重导入 ---------- */
function hasCompleteFeedback(fb){
  if(!fb || typeof fb !== "object") return false;
  return FEEDBACK_QUESTIONS.every(q => asInt(fb[q.id], 1, 5));
}
function completenessScore(record){
  if(!record) return 0;
  let s = 0;
  if(isAnswersComplete(record.pre && record.pre.answers)) s++;
  if(record.game) s++;
  if(isAnswersComplete(record.post && record.post.answers)) s++;
  if(hasCompleteFeedback(record.feedback)) s++;
  return s;
}
function mergeRecord(existing, incoming, now){
  const out = Object.assign({}, existing);
  const pick = (field, test) => {
    const a = test(existing[field]);
    const b = test(incoming[field]);
    if(b > a) out[field] = incoming[field];
  };
  pick("pre", v => isAnswersComplete(v && v.answers) ? 1 : 0);
  pick("game", v => v ? 1 : 0);
  pick("post", v => isAnswersComplete(v && v.answers) ? 1 : 0);
  pick("feedback", v => hasCompleteFeedback(v) ? 1 : 0);
  /* v4.23.3：后续回执补上试吃关 M6 观察时合并进来，不覆盖已有值 */
  if(out.m6TrialSeen == null && (incoming.m6TrialSeen === 0 || incoming.m6TrialSeen === 1)){
    out.m6TrialSeen = incoming.m6TrialSeen;
    out.m6TrialWrong = incoming.m6TrialWrong === 1 ? 1 : 0;
  }
  out.updatedAt = now;
  out.importedAt = existing.importedAt || incoming.importedAt || now;
  out.dateKey = existing.dateKey || incoming.dateKey;
  out.source = existing.source || incoming.source || "receipt";
  return out;
}

function mergeReceipts(newRecords, existingRecords, now){
  const ts = now == null ? Date.now() : now;
  const records = Array.isArray(existingRecords) ? existingRecords.map(clone) : [];
  let added = 0, updated = 0, duplicate = 0, invalid = 0;
  for(const nr of (newRecords || [])){
    const i = records.findIndex(r => r && r.attemptId === nr.attemptId);
    if(i < 0){
      records.push(clone(nr));
      added++;
      continue;
    }
    const ex = records[i];
    if(receiptFingerprint(ex) === receiptFingerprint(nr)){ duplicate++; continue; }
    const exHasTrial = ex.m6TrialSeen === 0 || ex.m6TrialSeen === 1;
    const nrHasTrial = nr.m6TrialSeen === 0 || nr.m6TrialSeen === 1;
    if(completenessScore(nr) > completenessScore(ex) || (!exHasTrial && nrHasTrial)){
      records[i] = mergeRecord(ex, nr, ts);
      updated++;
    } else {
      duplicate++;
    }
  }
  return { records, added, updated, duplicate, invalid };
}

function parseReceiptBatch(text, now){
  const raw = String(text == null ? "" : text).trim();
  const valid = [];
  const invalid = [];
  if(!raw) return { total:0, valid, invalid, overLimit:false };
  let tokens = raw.split(/[\s,，;；]+/).filter(Boolean);
  const overLimit = tokens.length > FC.maxBatch;
  if(overLimit) tokens = tokens.slice(0, FC.maxBatch);
  tokens.forEach((tok, i) => {
    const r = parseReceipt(tok, now);
    if(r.ok) valid.push(r.payload);
    else invalid.push({ index:i + 1, reason:r.reason });
  });
  if(overLimit) invalid.push({ index:FC.maxBatch + 1, reason:"超过单次 200 条上限，仅处理前 200 条" });
  return { total: raw.split(/[\s,，;；]+/).filter(Boolean).length, valid, invalid, overLimit };
}

/* 预览：解析 + 生成待导入记录 + 与现有记录比对（不落盘） */
function previewReceiptImport(text, existingRecords, now){
  const ts = now == null ? Date.now() : now;
  const parsed = parseReceiptBatch(text, ts);
  const incoming = parsed.valid.map(p => recordFromPayload(p, ts));
  const merged = mergeReceipts(incoming, existingRecords || [], ts);
  return {
    total: parsed.total,
    valid: parsed.valid.length,
    invalid: parsed.invalid,
    overLimit: parsed.overLimit,
    added: merged.added,
    updated: merged.updated,
    duplicate: merged.duplicate,
    incoming,
    records: merged.records
  };
}

/* ---------- 本地存储（只碰课堂两个键） ---------- */
function defaultSettings(){
  return { className: "", presentCount: null, deviceCount: null, testDate: dateKey() };
}
function loadStore(){
  let d = null;
  try{ d = JSON.parse(getRaw(FC.storeKey) || "null"); }catch(e){ d = null; }
  if(!d || typeof d !== "object") d = {};
  if(!Array.isArray(d.records)) d.records = [];
  const st = (d.settings && typeof d.settings === "object") ? d.settings : {};
  const settings = {
    className: typeof st.className === "string" ? st.className.slice(0, 80) : "",
    presentCount: Number.isInteger(st.presentCount) && st.presentCount >= 0 ? st.presentCount : null,
    deviceCount: Number.isInteger(st.deviceCount) && st.deviceCount >= 0 ? st.deviceCount : null,
    testDate: typeof st.testDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(st.testDate) ? st.testDate : dateKey()
  };
  return { v:1, updatedAt: Number(d.updatedAt) || null, settings, records: d.records.filter(r => r && r.attemptId) };
}
function saveStore(store){
  try{
    const out = {
      v: 1,
      updatedAt: Date.now(),
      settings: store.settings || defaultSettings(),
      records: Array.isArray(store.records) ? store.records : []
    };
    const text = JSON.stringify(out);
    setRaw(FC.storeKey, text);
    return getRaw(FC.storeKey) === text;
  }catch(e){ return false; }
}
function loadRun(){
  let run = null;
  try{ run = JSON.parse(getRaw(FC.runKey) || "null"); }catch(e){ run = null; }
  if(!run || typeof run !== "object" || !run.attemptId) return null;
  return run;
}
function saveRun(run){
  try{
    const out = Object.assign({}, run, { v:1, updatedAt:Date.now() });
    const text = JSON.stringify(out);
    setRaw(FC.runKey, text);
    return getRaw(FC.runKey) === text;
  }catch(e){ return false; }
}
function clearRun(){ try{ removeKey(FC.runKey); }catch(e){} }

function upsertRecord(store, record){
  const s = store || loadStore();
  const i = s.records.findIndex(r => r && r.attemptId === record.attemptId);
  if(i >= 0) s.records[i] = record;
  else s.records.push(record);
  s.updatedAt = Date.now();
  return s;
}

function buildLocalRecord(run, now, trialObs){
  if(!run || !run.attemptId) return null;
  const ts = now == null ? Date.now() : now;
  const pre = run.pre || {}, post = run.post || {};
  const fb = hasCompleteFeedback(run.feedback)
    ? { q1:run.feedback.q1, q2:run.feedback.q2, q3:run.feedback.q3, q4:run.feedback.q4, q5:run.feedback.q5, submittedAt:run.feedback.submittedAt || ts }
    : null;
  const rec = {
    attemptId: run.attemptId,
    anonCode: run.anonCode,
    createdAt: run.createdAt || ts,
    updatedAt: ts,
    source: "local",
    dateKey: run.dateKey || dateKey(new Date(run.createdAt || ts)),
    pre: {
      answers: clone(pre.answers || {}),
      startedAt: pre.startedAt || null,
      submittedAt: pre.submittedAt || null,
      durationMs: pre.durationMs != null ? pre.durationMs : ((pre.startedAt && pre.submittedAt) ? pre.submittedAt - pre.startedAt : null)
    },
    game: run.gameSummary ? clone(run.gameSummary) : null,
    post: {
      answers: clone(post.answers || {}),
      startedAt: post.startedAt || null,
      submittedAt: post.submittedAt || null,
      durationMs: post.durationMs != null ? post.durationMs : ((post.startedAt && post.submittedAt) ? post.submittedAt - post.startedAt : null)
    },
    feedback: fb,
    importedAt: null
  };
  /* v4.23.3：本机试吃关有当次选择时附带 M6 体验观察（旧档缺省不补 0） */
  if(trialObs && (trialObs.m6TrialSeen === 0 || trialObs.m6TrialSeen === 1)){
    rec.m6TrialSeen = trialObs.m6TrialSeen;
    rec.m6TrialWrong = trialObs.m6TrialWrong === 1 ? 1 : 0;
  }
  return rec;
}

/* ---------- 统计 ---------- */
function pct(num, den){ return den ? (num / den * 100) : null; }
function round1(x){ return x == null ? null : Math.round(x * 10) / 10; }

function buildFeedbackStats(fbList){
  const n = fbList.length;
  const q = {};
  FEEDBACK_QUESTIONS.forEach(fq => {
    const dist = [0, 0, 0, 0, 0];
    fbList.forEach(r => {
      const v = r.feedback && r.feedback[fq.id];
      if(asInt(v, 1, 5)) dist[v - 1]++;
    });
    const agree = dist[3] + dist[4];
    const disagree = dist[0] + dist[1];
    q[fq.id] = {
      type: fq.type, reverse: !!fq.reverse, title: fq.title, dist, n,
      agree, disagree,
      agreeRate: pct(agree, n), disagreeRate: pct(disagree, n)
    };
  });
  return { n, q };
}

function median(arr){
  if(!arr.length) return null;
  const a = arr.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function buildGameStats(gameList){
  const list = gameList.filter(r => r && r.game);
  const n = list.length;
  if(!n) return { n: 0 };
  const sum = fn => list.reduce((s, r) => s + fn(r), 0);
  const durations = list.map(r => Number(r.game.durationSec) || 0).filter(x => x > 0);
  const basisAnswered = sum(r => Number(r.game.basisAnswered) || 0);
  const bothCorrect = sum(r => Number(r.game.bothCorrect) || 0);
  const judgments = sum(r => Number(r.game.judgments) || 0);
  const disposalCorrect = sum(r => Number(r.game.disposalCorrect) || 0);
  const safeSeen = sum(r => Number(r.game.safeSeen) || 0);
  const wasteSafe = sum(r => Number(r.game.wasteSafe) || 0);
  const endingMap = {};
  list.forEach(r => {
    const id = r.game.endingId || "unknown";
    if(!endingMap[id]) endingMap[id] = { id, title: (ENDINGS[id] && ENDINGS[id].title) || r.game.endingTitle || "未知结局", count: 0 };
    endingMap[id].count++;
  });
  const wrongTypes = ["safe", "borderline", "microbe", "toxin", "lethal"];
  const wrongTotals = {}, wrongPeople = {};
  wrongTypes.forEach(k => {
    wrongTotals[k] = sum(r => Number(r.game.wrongByType && r.game.wrongByType[k]) || 0);
    wrongPeople[k] = list.filter(r => Number(r.game.wrongByType && r.game.wrongByType[k]) > 0).length;
  });
  return {
    n,
    completed7: list.filter(r => r.game.status === "ended" && r.game.daysCompleted === 7).length,
    earlyEnded: list.filter(r => r.game.status === "ended" && r.game.daysCompleted < 7).length,
    stopped: list.filter(r => r.game.status === "stopped").length,
    avgDurationSec: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
    medianDurationSec: median(durations),
    /* 极简版课堂游戏不选依据（ba=0）：判断准确率按三选一处置命中率计；旧记录仍按依据+处置都对 */
    actionOnly: basisAnswered === 0 && judgments > 0,
    disposalAccuracy: judgments ? pct(disposalCorrect, judgments) : null,
    judgeAccuracy: basisAnswered ? pct(bothCorrect, basisAnswered) : (judgments ? pct(disposalCorrect, judgments) : null),
    wasteRate: safeSeen ? pct(wasteSafe, safeSeen) : null,
    perCapitaWaste: wasteSafe / n,
    intelUsers: list.filter(r => (Number(r.game.intelUsed) || 0) > 0).length,
    avgIntel: sum(r => Number(r.game.intelUsed) || 0) / n,
    accidentPeople: list.filter(r => (Number(r.game.accidents) || 0) > 0).length,
    lethalPeople: list.filter(r => r.game.lethalHit || r.game.endingId === "lethal").length,
    endings: Object.values(endingMap).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
    wrongTotals, wrongPeople
  };
}

function summarizeClassroom(records){
  const list = Array.isArray(records) ? records.filter(Boolean) : [];
  const preComplete = r => isAnswersComplete(r.pre && r.pre.answers);
  const postComplete = r => isAnswersComplete(r.post && r.post.answers);
  const valid = list.filter(r => preComplete(r) && postComplete(r) && r.game);
  const fbList = valid.filter(r => hasCompleteFeedback(r.feedback));
  const flow = {
    records: list.length,
    preSubmitted: list.filter(preComplete).length,
    gameStarted: list.filter(r => !!r.game).length,
    gameComplete7: list.filter(r => r.game && r.game.status === "ended" && r.game.daysCompleted === 7).length,
    postSubmitted: list.filter(postComplete).length,
    validPairs: valid.length,
    feedbackComplete: fbList.length
  };
  const judgePct = s => s.total / (s.actionOnly ? 5 : 10) * 100;
  const rows = valid.map(r => {
    const pre = scoreAnswers(r.pre.answers);
    const post = scoreAnswers(r.post.answers);
    return {
      record: r, pre, post,
      delta: post.total - pre.total,
      deltaPct: judgePct(post) - judgePct(pre)
    };
  });
  const n = rows.length;
  const mode = !n ? "empty"
    : rows.every(r => r.pre.actionOnly && r.post.actionOnly) ? "actionOnly"
      : rows.some(r => r.pre.actionOnly || r.post.actionOnly) ? "mixed" : "full";
  rows.sort((a, b) =>
    b.deltaPct - a.deltaPct || b.post.total - a.post.total
    || String(a.record.anonCode || "").localeCompare(String(b.record.anonCode || ""))
  );
  const avg = (fn, list) => {
    const arr = list || rows;
    return arr.length ? arr.reduce((s, r) => s + fn(r), 0) / arr.length : null;
  };
  let metrics = null;
  if(n){
    const preTotal = rows.reduce((s, r) => s + r.pre.total, 0);
    const postTotal = rows.reduce((s, r) => s + r.post.total, 0);
    const preBasis = rows.reduce((s, r) => s + r.pre.basis, 0);
    const postBasis = rows.reduce((s, r) => s + r.post.basis, 0);
    const preAction = rows.reduce((s, r) => s + r.pre.action, 0);
    const postAction = rows.reduce((s, r) => s + r.post.action, 0);
    const preBoth = rows.reduce((s, r) => s + r.pre.both, 0);
    const postBoth = rows.reduce((s, r) => s + r.post.both, 0);
    const q1Pre = rows.filter(r => r.pre.q1Waste === 1).length;
    const q1Post = rows.filter(r => r.post.q1Waste === 1).length;
    const preBasisRows = rows.filter(r => !r.pre.actionOnly);
    const postBasisRows = rows.filter(r => !r.post.actionOnly);
    const maxPoints = mode === "actionOnly" ? 5 : 10;
    metrics = {
      mode, maxPoints,
      basisApplicable: { pre: preBasisRows.length, post: postBasisRows.length },
      judge: { pre: avg(r => judgePct(r.pre)), post: avg(r => judgePct(r.post)) },
      basis: {
        pre: preBasisRows.length ? avg(r => r.pre.basis / 5 * 100, preBasisRows) : null,
        post: postBasisRows.length ? avg(r => r.post.basis / 5 * 100, postBasisRows) : null
      },
      action: { pre: avg(r => r.pre.action / 5 * 100), post: avg(r => r.post.action / 5 * 100) },
      both: { pre: avg(r => r.pre.both / 5 * 100), post: avg(r => r.post.both / 5 * 100) },
      guessedPost: avg(r => r.post.guessed / 5 * 100),
      q1Waste: { preCount: q1Pre, postCount: q1Post, preRate: pct(q1Pre, n), postRate: pct(q1Post, n) },
      improved: rows.filter(r => r.deltaPct > 0).length,
      same: rows.filter(r => r.deltaPct === 0).length,
      worse: rows.filter(r => r.deltaPct < 0).length,
      meanPreTotal: preTotal / n,
      meanPostTotal: postTotal / n,
      preCounts: { basis:preBasis, action:preAction, both:preBoth, total:preTotal },
      postCounts: { basis:postBasis, action:postAction, both:postBoth, total:postTotal }
    };
  }
  const miniMode = mode === "actionOnly";
  const perQuestion = QUESTIONS.map((q, qi) => {
    const preBasis = rows.filter(r => r.pre.per[qi].basisOk).length;
    const postBasis = rows.filter(r => r.post.per[qi].basisOk).length;
    const preAction = rows.filter(r => r.pre.per[qi].actionOk).length;
    const postAction = rows.filter(r => r.post.per[qi].actionOk).length;
    const preBoth = rows.filter(r => r.pre.per[qi].both).length;
    const postBoth = rows.filter(r => r.post.per[qi].both).length;
    const actions = miniMode ? q.actions.filter(a => MINI_ACTION_IDS.includes(a)) : q.actions;
    return {
      id: q.id, itemId: q.itemId, name: q.name,
      preBasis, postBasis, preAction, postAction,
      preBoth, postBoth,
      preBasisRate: pct(preBasis, n), postBasisRate: pct(postBasis, n),
      preActionRate: pct(preAction, n), postActionRate: pct(postAction, n),
      preBothRate: pct(preBoth, n), postBothRate: pct(postBoth, n),
      basisLabel: miniMode ? "极简版未选依据" : ((BASIS_OPTIONS.find(b => b.id === q.basis) || {}).label || q.basis),
      actionLabel: actions.map(a => (ACTION_OPTIONS.find(x => x.id === a) || {}).label || a).join(" / ")
    };
  });
  return {
    n, mode,
    small: n > 0 && n < FC.smallSample,
    medium: n >= FC.smallSample && n < FC.fullSample,
    full: n >= FC.fullSample,
    flow, rows, metrics, perQuestion,
    feedback: buildFeedbackStats(fbList),
    game: buildGameStats(list.filter(r => !!r.game)),
    totalRecords: list.length
  };
}

/* ---------- 导出 ---------- */
function csvCell(v){
  if(v == null) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function buildCsv(records){
  const cols = [
    "attemptId", "anonCode", "source",
    "preBasis", "preAction", "preTotal", "preBoth",
    "postBasis", "postAction", "postTotal", "postBoth", "postGuessed",
    "wastePre", "wastePost",
    "gameStatus", "daysCompleted", "judgments",
    "gameBasisCorrect", "gameDisposalCorrect", "gameBothCorrect", "gameGuessedRight",
    "gameSafeSeen", "gameWasteSafe", "gameAccidents",
    "gameH", "gameP", "gameT", "gameEndingId", "gameGrade", "durationSec",
    "fbQ1", "fbQ2", "fbQ3", "fbQ4", "fbQ5", "importedAt"
  ];
  const lines = [cols.join(",")];
  (Array.isArray(records) ? records : []).filter(Boolean).forEach(r => {
    const preOk = isAnswersComplete(r.pre && r.pre.answers);
    const postOk = isAnswersComplete(r.post && r.post.answers);
    const pre = preOk ? scoreAnswers(r.pre.answers) : null;
    const post = postOk ? scoreAnswers(r.post.answers) : null;
    const g = r.game || null;
    const fb = hasCompleteFeedback(r.feedback) ? r.feedback : null;
    const row = [
      r.attemptId, r.anonCode, r.source || "",
      pre ? pre.basis : "", pre ? pre.action : "", pre ? pre.total : "", pre ? pre.both : "",
      post ? post.basis : "", post ? post.action : "", post ? post.total : "", post ? post.both : "", post ? post.guessed : "",
      pre ? pre.q1Waste : "", post ? post.q1Waste : "",
      g ? g.status : "", g ? g.daysCompleted : "", g ? g.judgments : "",
      g ? g.basisCorrect : "", g ? g.disposalCorrect : "", g ? g.bothCorrect : "", g ? g.guessedRight : "",
      g ? g.safeSeen : "", g ? g.wasteSafe : "", g ? g.accidents : "",
      g ? g.H : "", g ? g.P : "", g ? g.T : "", g ? g.endingId : "", g ? g.grade : "", g ? g.durationSec : "",
      fb ? fb.q1 : "", fb ? fb.q2 : "", fb ? fb.q3 : "", fb ? fb.q4 : "", fb ? fb.q5 : "",
      r.importedAt ? new Date(r.importedAt).toISOString() : ""
    ];
    lines.push(row.map(csvCell).join(","));
  });
  return "\uFEFF" + lines.join("\r\n");
}

function buildJsonExport(store, version){
  const s = store || loadStore();
  return {
    exportedAt: new Date().toISOString(),
    app: "七日菜店",
    version: version || "",
    schema: "qcr_foodclass_v1",
    settings: s.settings || defaultSettings(),
    records: s.records || []
  };
}

function signedPp(delta){
  if(delta == null) return "—";
  const v = Math.round(delta * 10) / 10;
  return `${v > 0 ? "+" : ""}${v.toFixed(1)} pp`;
}

function buildSummaryText(summary, settings, date){
  const st = settings || defaultSettings();
  const name = st.className || "课堂名称未填";
  const present = st.presentCount == null ? "未记录" : `${st.presentCount} 人`;
  const d = (settings && settings.testDate) || date || dateKey();
  const lines = [];
  lines.push(`${name} · 校园食品安全课课堂摘要`);
  lines.push(`日期：${d} ｜ 实到：${present} ｜ 收到记录：${summary.flow.records} 份`);
  if(summary.n === 0){
    lines.push("本机汇总 · n=0：暂无有效配对，不计算平均变化。");
  }else if(summary.n < FC.smallSample){
    lines.push(`本机汇总 · n=${summary.n}：有效配对不足 5 份，只列出原始记录，不计算平均变化。`);
  }else{
    const m = summary.metrics;
    const mini = m.mode === "actionOnly";
    lines.push(`本机汇总 · n=${summary.n} 份有效配对${summary.medium ? "（小样本 n<10）" : ""}${mini ? " · 极简版三选一（卖/加工/扔）" : ""}`);
    lines.push(`${mini ? "判断得分率（三选一处置）" : "判断得分率"}：${m.judge.pre.toFixed(1)}% → ${m.judge.post.toFixed(1)}%（${signedPp(m.judge.post - m.judge.pre)}），提高 ${m.improved} 人 / 不变 ${m.same} 人 / 下降 ${m.worse} 人（${m.maxPoints} 个计分点）`);
    if(mini || m.basis.pre == null || m.basis.post == null){
      lines.push("依据得分率：极简版不选依据、不计分（FC1 依据字段记为 none）");
    }else{
      lines.push(`依据得分率：${m.basis.pre.toFixed(1)}% → ${m.basis.post.toFixed(1)}%（${signedPp(m.basis.post - m.basis.pre)}）`);
    }
    lines.push(`处置得分率：${m.action.pre.toFixed(1)}% → ${m.action.post.toFixed(1)}%（${signedPp(m.action.post - m.action.pre)}）`);
    lines.push(`完整判断率：${m.both.pre.toFixed(1)}% → ${m.both.post.toFixed(1)}%（${signedPp(m.both.post - m.both.pre)}）${mini ? "（三选一处置答对即计）" : ""}`);
    lines.push(`情境题 Q1 误扔选择：${m.q1Waste.preCount}/${summary.n} → ${m.q1Waste.postCount}/${summary.n}`);
    lines.push(`反馈 n=${summary.feedback.n}/${summary.n}${summary.feedback.n ? `：下次先核对依据 ${summary.feedback.q.q2.dist[1]}/${summary.feedback.n}；误区留存（Q5 同意 4–5）${summary.feedback.q.q5.agree}/${summary.feedback.n}` : "（未收到反馈）"}`);
    if(summary.game && summary.game.n){
      const g = summary.game;
      lines.push(`游戏内表现（仅体验后，无前测基线）：n=${g.n}，完整走完 7 天 ${g.completed7} 人，提前结束 ${g.earlyEnded} 人，提前停止 ${g.stopped} 人；${g.actionOnly ? "处置准确率" : "判断准确率"} ${g.judgeAccuracy == null ? "—" : g.judgeAccuracy.toFixed(1) + "%"}；人均误扔好货 ${g.perCapitaWaste.toFixed(1)} 份`);
    }
    lines.push("局限：本机汇总；非随机、单组前后测、无对照；同题仅换序，可能有练习效应；反馈为匿名自报；Q5 为近迁移；样本小，不能外推，也不构成食品安全或医疗建议。");
  }
  const all = lines.join("\n");
  /* 兜底：摘要文本不出现禁用词（不改变统计数字） */
  return BANNED_WORDS.reduce((t, w) => t.split(w).join(""), all);
}

/* ================================================================
   v4.18 教师报告包：按样本量分档输出结构化的报告数据
   - n=0：暂无有效配对，不给出 0% 指标
   - n<5：只列原始记录，不计算均分 / 提升 / 正确率 / Top 3
   - 5–9：标小样本
   - 始终：不报告 p 值、不称因果、只存本机、匿名、不排名
================================================================ */
function buildTeacherReport(summary, settings, family, date){
  const st = settings || defaultSettings();
  const sm = summary || { n:0, flow:{}, rows:[], perQuestion:[] };
  const n = typeof sm.n === "number" ? sm.n : 0;
  const flow = sm.flow || {};
  const fc = family || {};
  const online = Number.isFinite(fc.online) ? Math.max(0, fc.online) : 0;
  const paper = (Number.isInteger(fc.paper) && fc.paper >= 0) ? fc.paper : null;
  const famTotal = paper == null ? null : online + paper;
  const enough = n >= FC.smallSample;
  const smallSample = enough && n < FC.fullSample;
  const tiny = n > 0 && n < FC.smallSample;
  const empty = n === 0;
  const m = enough ? sm.metrics : null;
  const className = (st.className && String(st.className).trim()) || "未填";
  const testDate = st.testDate || date || dateKey();
  const presentText = st.presentCount == null ? "未记录" : `${st.presentCount} 人`;
  const deviceText = st.deviceCount == null ? "未记录" : `${st.deviceCount} 台`;

  const mode = m ? m.mode : (sm.mode || "empty");
  const mini = mode === "actionOnly";
  const hasBasisMetric = !!(m && m.basis && m.basis.pre != null && m.basis.post != null);
  const means = m ? {
    judgePre:m.judge.pre, judgePost:m.judge.post, judgeDelta:m.judge.post - m.judge.pre,
    basisPre:hasBasisMetric ? m.basis.pre : null,
    basisPost:hasBasisMetric ? m.basis.post : null,
    basisDelta:hasBasisMetric ? m.basis.post - m.basis.pre : null,
    actionPre:m.action.pre, actionPost:m.action.post, actionDelta:m.action.post - m.action.pre,
    bothPre:m.both.pre, bothPost:m.both.post, bothDelta:m.both.post - m.both.pre,
    improved:m.improved, same:m.same, worse:m.worse,
    q1Pre:m.q1Waste.preCount, q1Post:m.q1Waste.postCount,
    q1PreRate:m.q1Waste.preRate, q1PostRate:m.q1Waste.postRate
  } : null;

  const perQuestion = (sm.perQuestion || []).map(q => ({
    id:q.id, name:q.name, basisLabel:q.basisLabel, actionLabel:q.actionLabel,
    preBoth: enough ? q.preBoth : null,
    postBoth: enough ? q.postBoth : null,
    preRate: enough ? q.preBothRate : null,
    postRate: enough ? q.postBothRate : null,
    delta: (enough && q.preBothRate != null && q.postBothRate != null) ? q.postBothRate - q.preBothRate : null
  }));
  const topWrong = enough ? perQuestion.slice().sort((a, b) =>
    ((n - b.postBoth) - (n - a.postBoth)) || ((a.postRate == null ? 101 : a.postRate) - (b.postRate == null ? 101 : b.postRate)) || a.id.localeCompare(b.id)
  ).slice(0, 3).map(q => Object.assign({}, q, { errorCount:n - q.postBoth })) : [];

  const rawRows = (sm.rows || []).map(r => ({
    code: (r.record && r.record.anonCode) || "—",
    pre: r.pre.total, post: r.post.total, delta: r.delta
  }));

  const limits = [];
  if(n < FC.smallSample) limits.push("n<5：只列原始记录，不计算均分、提升与逐题正确率。");
  else if(n < FC.fullSample) limits.push("小样本（5≤n≤9）：数字波动大，仅作本次课堂观察，不作推广依据。");
  if(mini) limits.push("极简版三选一：卖/加工/扔；不选判断依据、不获取情报。依据字段在 FC1 中记为 none，不计依据分与蒙对；判断得分率按三选一处置计（5 个计分点）。");
  limits.push("不报告 p 值，不作统计检验或推断。");
  limits.push("不称因果：只描述本次课堂的前后变化，不把变化归因为课程或游戏本身。");
  limits.push("非随机、单组前后测、无对照；同题仅换序，可能有练习效应；家庭参与只计回收份数，不是参与率或效果指标；匿名自报未核验。");
  limits.push("数据只保存在本机浏览器，匿名记录、不排名、不上传服务器；不构成食品安全或医疗建议。");

  let advice;
  if(empty){
    advice = [
      "先完成前测 5 题、七日体验与后测 5 题，或导入学生 FC1- 回执，形成有效配对后再打印报告。",
      "核对回执是否成对：有效配对需要前测、体验、后测三部分齐全；缺一项先让学生补做或重新导入。",
      "还没有数据时，可先用课堂说明与试吃关做约 10 分钟导入，再开始正式前后测。"
    ];
  }else if(tiny){
    advice = [
      `当前只有 n=${n} 份有效配对（n<5）：先补足到至少 5 份，再计算均分、提升与逐题正确率。`,
      "核对未完成前测/后测或未交回执的学生，必要时让他们在本机补做并重新生成 FC1- 回执。",
      mini
        ? "样本补齐前，只用原始记录逐份查看学生的三选一处置，不作班级层面的统计结论或排名。"
        : "样本补齐前，只用原始记录逐份查看学生的依据与处置，不作班级层面的统计结论或排名。"
    ];
  }else{
    advice = [];
    const t1 = topWrong[0], t2 = topWrong[1];
    if(t1) advice.push(mini
      ? `重点回讲 ${t1.id} ${t1.name}：后测正确率 ${pctTextForReport(t1.postRate)}（${t1.postBoth}/${n} 人对），仍有 ${t1.errorCount} 人错；对照正确处置「${t1.actionLabel}」，带学生说清卖 / 加工 / 扔各自的适用条件。`
      : `重点回讲 ${t1.id} ${t1.name}：后测正确率 ${pctTextForReport(t1.postRate)}（${t1.postBoth}/${n} 人对），仍有 ${t1.errorCount} 人错；对照正确依据「${t1.basisLabel}」与处置「${t1.actionLabel}」，带学生按「先依据、后处置」说一遍。`);
    if(t2) advice.push(mini
      ? `用 ${t2.id} ${t2.name} 做一次变式练习：后测正确率 ${pctTextForReport(t2.postRate)}（${t2.postBoth}/${n}），请学生在卖 / 加工 / 扔里选一个并说明为什么另一种处置不合适。`
      : `用 ${t2.id} ${t2.name} 做一次变式练习：后测正确率 ${pctTextForReport(t2.postRate)}（${t2.postBoth}/${n}），请学生先指出依据，再选处置，并说明为什么另一种处置不合适。`);
    if(m){
      if(m.q1Waste.postCount > 0) advice.push(mini
        ? `情境题 Q1 仍有 ${m.q1Waste.postCount}/${n} 人选择「扔掉」（前测 ${m.q1Waste.preCount}/${n}）：下节课用「先看题面线索，再决定卖/加工/扔」角色扮演，专门减少把安全货误扔。`
        : `情境题 Q1 仍有 ${m.q1Waste.postCount}/${n} 人选择「扔掉」（前测 ${m.q1Waste.preCount}/${n}）：下节课用「先核对依据，再决定卖/加工/扔」角色扮演，专门减少把安全货误扔。`);
      else advice.push(mini
        ? `情境题 Q1 误扔为 0/${n}：用家庭带回家卡把「先看线索，再决定卖/加工/扔」带到家庭，巩固迁移。`
        : `情境题 Q1 误扔为 0/${n}：用家庭带回家卡把「先核对依据，再决定处置」带到家庭，巩固迁移。`);
    }
    while(advice.length < 3) advice.push(mini
      ? "下节课前用 2 分钟回顾三选一：先看题面里的外观与已知信息，再选卖 / 加工 / 扔。"
      : "下节课前用 2 分钟回顾「气味、外观、触感、日期、切开看」五种依据，再进入七日体验。");
    advice = advice.slice(0, 3);
  }

  return {
    meta: {
      className, testDate, presentText, deviceText,
      n, validPairs: n, records: flow.records || 0,
      familyLine: famTotal == null
        ? `线上有效回执 ${online} 份 ｜ 纸质卡未记录 ｜ 合计未记录`
        : `家庭参与份数：${famTotal} 份（线上 ${online} + 纸质 ${paper}）`
    },
    empty, tiny, smallSample, enough,
    mode, mappingNote: "极简版三选一映射：直接卖→sell、加工出售→process、扔掉→discard；依据字段固定 none（不选、不计分、不记蒙对）。旧版五依据 10 计分点 FC1 回执仍按原口径统计。",
    means, perQuestion, topWrong, rawRows,
    family: { online, paper, total:famTotal },
    misconceptionMap: buildMisconceptionMap(sm),
    limits, advice
  };
}
function pctTextForReport(v){
  return v == null ? "—" : (Math.round(v * 10) / 10).toFixed(1) + "%";
}

export {
  FC, BASIS_IDS, ACTION_IDS, NO_BASIS, ENDING_IDS, QUESTION_BY_ITEM,
  newAnonCode, newAttemptId, isValidAnonCode, isValidAttemptId,
  b64urlEncode, b64urlDecode,
  validPairAnswer, isAnswersComplete, answerArray, answersFromArray,
  scoreAnswers, countWrongByType, buildGameSummary,
  gameToShort, gameFromShort, buildReceiptPayload, buildReceipt, receiptFingerprint,
  parseReceipt, recordFromPayload, validatePayload,
  hasCompleteFeedback, completenessScore, mergeRecord, mergeReceipts, parseReceiptBatch, previewReceiptImport,
  loadStore, saveStore, loadRun, saveRun, clearRun, upsertRecord, buildLocalRecord, defaultSettings,
  summarizeClassroom, buildCsv, buildJsonExport, buildSummaryText, buildTeacherReport, signedPp, round1,
  PRE_ORDER, POST_ORDER, LIKERT_LABELS
};
