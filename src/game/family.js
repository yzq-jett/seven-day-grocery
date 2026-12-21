/* 家庭带回家卡纯逻辑：FM1- 回执编解码、校验、按 rid 去重、家庭参与计数与草稿。
   约束：
   - 不碰 DOM / 网络 / AI；只读写 qcr_familycard_run_v1 与 qcr_familycard_v1；
   - 不读写 qcr_save_v3 / qcr_ach / qcr_endings / qcr_foodclass_v1 / qcr_foodclass_run_v1 等既有键；
   - 教师端只保存去重后的 rid 与纸质卡计数，不保存 3 题答案 a；
   - 与 FC1- 前缀、载荷、校验、存储完全隔离。 */
import { FAMILY, FAMILY_BASIS_OPTIONS, FAMILY_ACTION_OPTIONS, FAMILY_QUESTIONS } from "../data/family.js";
import { getRaw, setRaw, removeKey } from "../services/storage.js";

const BASIS_IDS = FAMILY_BASIS_OPTIONS.map(x => x.id);
const ACTION_IDS = FAMILY_ACTION_OPTIONS.map(x => x.id);
const RID_RE = /^[a-z0-9]{10,16}$/;
const RID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

function randomChars(n){
  const out = [];
  try{
    if(typeof crypto !== "undefined" && crypto.getRandomValues){
      const buf = new Uint8Array(n);
      crypto.getRandomValues(buf);
      for(let i = 0; i < n; i++) out.push(RID_CHARS[buf[i] % RID_CHARS.length]);
      return out.join("");
    }
  }catch(e){}
  for(let i = 0; i < n; i++) out.push(RID_CHARS[Math.floor(Math.random() * RID_CHARS.length)]);
  return out.join("");
}
function newRid(){ return "fm" + randomChars(10); }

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

/* ---------- 答案 ---------- */
function validPair(p){
  return Array.isArray(p) && p.length === 2 && BASIS_IDS.includes(p[0]) && ACTION_IDS.includes(p[1]);
}
function answersComplete(answers){
  if(!answers || typeof answers !== "object") return false;
  return FAMILY_QUESTIONS.every(q => validPair(answers[q.itemId]));
}
function answersToArray(answers){
  if(!answersComplete(answers)) return null;
  return FAMILY_QUESTIONS.map(q => [answers[q.itemId][0], answers[q.itemId][1]]);
}
function answersFromArray(arr){
  if(!Array.isArray(arr) || arr.length !== FAMILY_QUESTIONS.length) return null;
  const out = {};
  for(let i = 0; i < FAMILY_QUESTIONS.length; i++){
    if(!validPair(arr[i])) return null;
    out[FAMILY_QUESTIONS[i].itemId] = [arr[i][0], arr[i][1]];
  }
  return out;
}

/* ---------- FM1- 回执 ---------- */
function buildReceipt(rid, answers){
  const arr = Array.isArray(answers) ? answersFromArray(answers) && answers.map(p => [p[0], p[1]]) : answersToArray(answers);
  if(!arr || !RID_RE.test(String(rid || ""))) return "";
  try{
    return FAMILY.receiptPrefix + b64urlEncode(JSON.stringify({ v:1, rid, a:arr }));
  }catch(e){ return ""; }
}
function createReceipt(answers){
  const arr = answersToArray(answers);
  if(!arr) return null;
  const rid = newRid();
  const code = FAMILY.receiptPrefix + b64urlEncode(JSON.stringify({ v:1, rid, a:arr }));
  return { rid, code };
}
function parseReceipt(code){
  const raw = String(code == null ? "" : code).trim();
  if(!raw) return { ok:false, reason:"空回执" };
  if(raw.length > FAMILY.maxReceiptLen) return { ok:false, reason:`超过 ${FAMILY.maxReceiptLen} 字符` };
  if(!raw.startsWith(FAMILY.receiptPrefix)){
    if(raw.startsWith("FC1-")) return { ok:false, reason:"这是课堂回执（FC1-），家庭端不接收" };
    return { ok:false, reason:"前缀不是 FM1-" };
  }
  const body = raw.slice(FAMILY.receiptPrefix.length);
  if(!/^[A-Za-z0-9_-]+$/.test(body)) return { ok:false, reason:"Base64URL 无法解码" };
  let payload;
  try{
    payload = JSON.parse(b64urlDecode(body));
  }catch(e){
    return { ok:false, reason:"Base64URL 或 JSON 无法解析" };
  }
  if(!payload || typeof payload !== "object" || Array.isArray(payload)) return { ok:false, reason:"载荷不是对象" };
  if(payload.v !== 1) return { ok:false, reason:"版本号不是 1" };
  if(typeof payload.rid !== "string" || !RID_RE.test(payload.rid)) return { ok:false, reason:"随机编号（rid）不合规" };
  if(!Array.isArray(payload.a) || payload.a.length !== 3) return { ok:false, reason:"答案不是 3 组" };
  const a = [];
  for(const pair of payload.a){
    if(!validPair(pair)) return { ok:false, reason:"选项码不合法" };
    a.push([pair[0], pair[1]]);
  }
  /* 未知多余字段忽略、不写入 */
  return { ok:true, payload:{ v:1, rid:payload.rid, a } };
}

/* ---------- 批量导入：按 rid 去重；只保留 rid ---------- */
function defaultStore(){
  return { v:1, rids:[], paperCount:null };
}
function normalizeStore(d){
  const out = defaultStore();
  if(!d || typeof d !== "object" || Array.isArray(d)) return out;
  if(Array.isArray(d.rids)){
    const seen = new Set();
    for(const r of d.rids){
      if(typeof r === "string" && RID_RE.test(r) && !seen.has(r)){
        seen.add(r);
        out.rids.push(r);
      }
    }
  }
  if(Number.isInteger(d.paperCount) && d.paperCount >= 0 && d.paperCount <= FAMILY.paperMax){
    out.paperCount = d.paperCount;
  }else if(d.paperCount === 0){
    out.paperCount = 0;
  }
  return out;
}
function parseBatch(text){
  const raw = String(text == null ? "" : text).trim();
  if(!raw) return { total:0, lines:[], overLimit:false };
  let lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const total = lines.length;
  const overLimit = lines.length > FAMILY.maxBatch;
  if(overLimit) lines = lines.slice(0, FAMILY.maxBatch);
  return { total, lines, overLimit };
}
function importReceipts(text, existingStore){
  const store = normalizeStore(existingStore);
  const parsed = parseBatch(text);
  const known = new Set(store.rids);
  const seenInBatch = new Map();
  const invalid = [];
  let added = 0, duplicate = 0, conflict = 0;
  parsed.lines.forEach((line, i) => {
    const r = parseReceipt(line);
    if(!r.ok){
      invalid.push({ index:i + 1, reason:r.reason });
      return;
    }
    const { rid, a } = r.payload;
    const canon = JSON.stringify(a);
    if(known.has(rid)){
      duplicate++;
      return;
    }
    if(seenInBatch.has(rid)){
      duplicate++;
      if(seenInBatch.get(rid) !== canon) conflict++;
      return;
    }
    seenInBatch.set(rid, canon);
    store.rids.push(rid);
    added++;
  });
  if(parsed.overLimit){
    invalid.push({ index:FAMILY.maxBatch + 1, reason:`超过单次 ${FAMILY.maxBatch} 条上限，仅处理前 ${FAMILY.maxBatch} 条` });
  }
  return {
    total: parsed.total,
    added, duplicate, conflict, invalid,
    valid: added + duplicate,
    store
  };
}
function counts(store){
  const s = normalizeStore(store);
  const online = s.rids.length;
  const paper = s.paperCount;
  return {
    online,
    paper,
    onlineCount: online,
    paperCount: paper,
    total: paper == null ? null : online + paper
  };
}

/* ---------- 本地存储 ---------- */
function loadStore(){
  let d = null;
  try{ d = JSON.parse(getRaw(FAMILY.storeKey) || "null"); }catch(e){ d = null; }
  return normalizeStore(d);
}
function saveStore(store){
  try{
    const s = normalizeStore(store);
    const out = { v:1, rids:s.rids, paperCount:s.paperCount, updatedAt:Date.now() };
    const text = JSON.stringify(out);
    setRaw(FAMILY.storeKey, text);
    return getRaw(FAMILY.storeKey) === text;
  }catch(e){ return false; }
}
function clearStore(){ try{ removeKey(FAMILY.storeKey); }catch(e){} }

/* ---------- 答题草稿 / 本次回执（仅本机） ---------- */
function normalizeRun(run){
  if(!run || typeof run !== "object" || Array.isArray(run)) return null;
  if(run.stage === "submitted"){
    const parsed = parseReceipt(run.receipt);
    if(!parsed.ok) return null;
    const answers = answersFromArray(parsed.payload.a);
    if(!answers) return null;
    return {
      v:1, stage:"submitted",
      answers,
      cursor:2,
      rid: parsed.payload.rid,
      receipt: run.receipt,
      submittedAt: Number.isFinite(run.submittedAt) ? run.submittedAt : null,
      saved: run.saved !== false
    };
  }
  if(run.stage !== "answering") return null;
  const src = (run.answers && typeof run.answers === "object" && !Array.isArray(run.answers)) ? run.answers : {};
  const answers = {};
  for(const q of FAMILY_QUESTIONS){
    const p = src[q.itemId];
    if(Array.isArray(p) && p.length === 2){
      const b = BASIS_IDS.includes(p[0]) ? p[0] : null;
      const a = ACTION_IDS.includes(p[1]) ? p[1] : null;
      if(b || a) answers[q.itemId] = [b, a];
    }
  }
  const cursor = Number.isInteger(run.cursor) && run.cursor >= 0 && run.cursor <= 2 ? run.cursor : 0;
  return { v:1, stage:"answering", answers, cursor };
}
function loadRun(){
  let d = null;
  try{ d = JSON.parse(getRaw(FAMILY.runKey) || "null"); }catch(e){ d = null; }
  return normalizeRun(d);
}
function saveRun(run){
  try{
    const out = Object.assign({}, run, { v:1, updatedAt:Date.now() });
    const text = JSON.stringify(out);
    setRaw(FAMILY.runKey, text);
    return getRaw(FAMILY.runKey) === text;
  }catch(e){ return false; }
}
function clearRun(){ try{ removeKey(FAMILY.runKey); }catch(e){} }

function newDraftRun(){
  return { v:1, stage:"answering", answers:{}, cursor:0 };
}
function submitRun(run, now){
  if(!run || run.stage === "submitted") return run;
  const made = createReceipt(run.answers || {});
  if(!made) return run;
  const out = {
    v:1, stage:"submitted",
    answers: JSON.parse(JSON.stringify(run.answers || {})),
    cursor:2,
    rid: made.rid,
    receipt: made.code,
    submittedAt: now == null ? Date.now() : now
  };
  return out;
}

export {
  FAMILY, BASIS_IDS, ACTION_IDS, RID_RE,
  newRid, b64urlEncode, b64urlDecode,
  validPair, answersComplete, answersToArray, answersFromArray,
  buildReceipt, createReceipt, parseReceipt,
  defaultStore, normalizeStore, parseBatch, importReceipts, counts,
  loadStore, saveStore, clearStore,
  loadRun, saveRun, clearRun, newDraftRun, submitRun
};
