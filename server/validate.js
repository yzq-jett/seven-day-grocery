/* v4.3 服务端校验
   与前端 src/game/seed.js 用同一套 FNV-1a 与 UTC+8 日期口径，但这里是独立实现：
   前端算出的种子只作为「声明」，真正比对以服务端为准，改 URL / 改请求体都过不了。
   只做边界校验（类型、长度、上下界、区间一致性），不做语义审核。 */

export const MAX_BODY = 16 * 1024;      // 请求体上限 16 KB
export const MAX_TOTAL = 23;            // 每日一局最多 23 次判断（3+3+3+3+3+5+3）
export const NICK_MAX = 16;             // 昵称最多 16 个字符
export const NAME_MAX = 24;             // 班级名最多 24 个字符
export const STUCK_MAX = 8;             // 卡点最多 8 件货
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;   // 去掉 I / O / 0 / 1，避免抄错
export const GRADES = new Set(["S+", "S", "A+", "A", "B", "C", "?", "✕"]);
export const WRONG_KEYS = ["microbe", "toxin", "lethal", "borderline", "waste", "other"];

function pad(n){ return n < 10 ? "0" + n : String(n); }

/* 与中国标准时间对齐的日期键，服务端与前端同一口径 */
export function dateKey(d = new Date()){
  const t = new Date(d.getTime() + 8 * 3600 * 1000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export function hashStr(s){
  let h = 2166136261;
  const str = String(s);
  for(let i = 0; i < str.length; i++){
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function dailySeed(key){
  return hashStr("qcr-daily:" + key);
}
/* v4.8 每日挑战：独立种子与独立 5 题短局，不与 7 天正式流程共用 */
export const CHALLENGE_TOTAL = 5;
export function challengeSeed(key){
  return hashStr("qcr-challenge:" + key);
}

/* 去控制字符、替掉 <> &，避免把 HTML 片段带进榜单与教师页 */
export function cleanText(value, max){
  if(typeof value !== "string") return null;
  const s = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if(!s) return null;
  if([...s].length > max) return null;
  if(/[<>&]/.test(s)) return null;
  return s;
}
export function checkNickname(value){ return cleanText(value, NICK_MAX); }
export function checkClassName(value){
  if(value == null || value === "") return "";
  return cleanText(value, NAME_MAX);
}
export function checkCode(value){
  if(typeof value !== "string") return null;
  const s = value.trim().toUpperCase();
  return CODE_RE.test(s) ? s : null;
}

function isInt(v){ return typeof v === "number" && Number.isInteger(v); }
function fail(code, message){ return { ok:false, error:{ code, message } }; }

function checkWrong(wrong, total){
  if(wrong == null) return { ok:true, wrong:{} };
  if(typeof wrong !== "object" || Array.isArray(wrong)) return fail("wrong_invalid", "错判分布格式不对");
  const out = {}, keys = Object.keys(wrong);
  if(keys.length > WRONG_KEYS.length) return fail("wrong_invalid", "错判分布字段过多");
  let sum = 0;
  for(const k of keys){
    if(!WRONG_KEYS.includes(k)) return fail("wrong_invalid", `未知的错判类型：${k.slice(0, 12)}`);
    const n = wrong[k];
    if(!isInt(n) || n < 0 || n > total) return fail("wrong_range", "错判数量超出本局判断总数");
    sum += n;
    if(n) out[k] = n;
  }
  if(sum > total) return fail("wrong_range", "错判数量之和超过本局判断总数");
  return { ok:true, wrong:out };
}

function checkStuck(stuck){
  if(stuck == null) return { ok:true, stuck:[] };
  if(!Array.isArray(stuck)) return fail("stuck_invalid", "卡点列表格式不对");
  if(stuck.length > STUCK_MAX) return fail("stuck_invalid", "卡点最多 8 条");
  const out = [];
  for(const raw of stuck){
    const s = cleanText(raw, 24);
    if(!s) return fail("stuck_invalid", "卡点名称不能为空且不超过 24 字");
    if(!out.includes(s)) out.push(s);
    if(out.length > STUCK_MAX) return fail("stuck_invalid", "卡点最多 8 条");
  }
  return { ok:true, stuck:out };
}

/* 成绩单：日期必须是今天，种子必须由日期推出，分数必须落在本局上下界内 */
export function checkScore(body, today){
  if(!body || typeof body !== "object" || Array.isArray(body)) return fail("body_invalid", "请求体必须是对象");
  const nickname = checkNickname(body.nickname);
  if(!nickname) return fail("nickname_invalid", `昵称需为 1–${NICK_MAX} 个字符，且不能含 < > &`);

  const key = body.dateKey;
  if(typeof key !== "string" || !DATE_RE.test(key)) return fail("date_invalid", "日期格式应为 YYYY-MM-DD");
  if(key !== today) return fail("date_not_today", "只能提交今天的每日一局；旧链接可以玩，但不上今天的榜");

  const seed = body.seed;
  if(!isInt(seed)) return fail("seed_invalid", "缺少日期种子");
  if(seed !== dailySeed(key)) return fail("seed_mismatch", "种子与日期对不上，拒绝提交");

  const { correct, total, grade } = body;
  if(!isInt(total) || total < 1 || total > MAX_TOTAL) return fail("total_invalid", `判断总数应为 1–${MAX_TOTAL}`);
  if(!isInt(correct) || correct < 0 || correct > total) return fail("correct_invalid", "判对数不能超过判断总数");
  if(typeof grade !== "string" || !GRADES.has(grade)) return fail("grade_invalid", "评级不在允许范围内");

  const w = checkWrong(body.wrong, total);
  if(!w.ok) return w;
  const st = checkStuck(body.stuck);
  if(!st.ok) return st;

  let classCode = null;
  if(body.classCode != null && body.classCode !== ""){
    classCode = checkCode(body.classCode);
    if(!classCode) return fail("class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
  }

  return {
    ok:true,
    value:{
      nickname,
      dateKey:key,
      seed,
      correct,
      total,
      score:Math.round(correct / total * 100),
      grade,
      wrong:w.wrong,
      stuck:st.stuck,
      classCode
    }
  };
}

/* v4.8 每日挑战成绩：固定 5 题、日期必须今天、种子由日期推出；榜单只存昵称与分数 */
export function checkChallengeScore(body, today){
  if(!body || typeof body !== "object" || Array.isArray(body)) return fail("body_invalid", "请求体必须是对象");
  const nickname = checkNickname(body.nickname);
  if(!nickname) return fail("nickname_invalid", `昵称需为 1–${NICK_MAX} 个字符，且不能含 < > &`);
  const key = body.dateKey;
  if(typeof key !== "string" || !DATE_RE.test(key)) return fail("date_invalid", "日期格式应为 YYYY-MM-DD");
  if(key !== today) return fail("date_not_today", "只能提交今天的每日挑战；旧局可以玩，但不能上榜");
  const seed = body.seed;
  if(!isInt(seed)) return fail("seed_invalid", "缺少日期种子");
  if(seed !== challengeSeed(key)) return fail("seed_mismatch", "种子与日期对不上，拒绝提交");
  const total = body.total;
  if(total !== CHALLENGE_TOTAL) return fail("total_invalid", `每日挑战固定为 ${CHALLENGE_TOTAL} 题`);
  const correct = body.correct;
  if(!isInt(correct) || correct < 0 || correct > total) return fail("correct_invalid", "答对题数不在有效范围内");
  let classCode = null;
  if(body.classCode != null && body.classCode !== ""){
    classCode = checkCode(body.classCode);
    if(!classCode) return fail("class_invalid", "班级码应为 6 位（去掉 I/O/0/1）");
  }
  return {
    ok:true,
    value:{
      nickname, dateKey:key, seed, correct, total,
      score:Math.round(correct / total * 100),
      classCode
    }
  };
}
