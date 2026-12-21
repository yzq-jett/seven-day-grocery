/* v4.8 每日挑战 · 班级异步榜（REST KV 多键存储）
   键约定（全部落在外部 REST KV；无 KV 时不提供这些接口）：
     qcr:v48:challenge:{YYYY-MM-DD}            全服每日挑战榜（TTL 14 天）
     qcr:v48:class:{CODE}                      班级元数据与成员昵称
     qcr:v48:class:{CODE}:score:{YYYY-MM-DD}   班级当日榜（TTL 14 天）
   榜单记录只含昵称、分数与提交时间；不保存身份、设备或其他数据。 */

export const CHALLENGE_RETENTION_DAYS = 14;
export const CHALLENGE_TTL_SECONDS = CHALLENGE_RETENTION_DAYS * 24 * 3600;

export function globalKey(date){ return `qcr:v48:challenge:${date}`; }
export function classKey(code){ return `qcr:v48:class:${code}`; }
export function classDateKey(code, date){ return `qcr:v48:class:${code}:score:${date}`; }

function pad(n){ return n < 10 ? "0" + n : String(n); }
export function addDays(date, n){
  const t = new Date(date + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export function daysBetween(from, to){
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
}
export function retentionDates(today, n = CHALLENGE_RETENTION_DAYS){
  const out = [];
  for(let i = 0; i < n; i++) out.push(addDays(today, -i));
  return out;
}
export function withinRetention(date, today){
  if(date > today) return false;
  return daysBetween(date, today) < CHALLENGE_RETENTION_DAYS;
}

function emptyScores(){ return { scores:{} }; }
function normalizeScores(raw){
  if(!raw || typeof raw !== "object" || !raw.scores || typeof raw.scores !== "object") return emptyScores();
  const scores = {};
  for(const [nick, rec] of Object.entries(raw.scores)){
    if(!rec || typeof rec !== "object") continue;
    const score = Number(rec.score);
    if(typeof nick !== "string" || !Number.isFinite(score)) continue;
    scores[nick] = { nickname:nick, score:Math.max(0, Math.min(100, Math.round(score))), ts:Number(rec.ts) || 0 };
  }
  return { scores, updatedAt:Number(raw.updatedAt) || 0 };
}

export async function readScores(kv, key){
  const raw = await kv.kvGet(key);
  return normalizeScores(raw);
}

/* 同昵称同日只保留最好分数；返回写入后的榜单与名次 */
export function putScore(board, nickname, score, ts = Date.now()){
  const prev = board.scores[nickname] || null;
  const better = !prev || score > prev.score;
  if(better){
    board.scores[nickname] = { nickname, score, ts };
  }
  board.updatedAt = ts;
  const list = Object.values(board.scores)
    .sort((a, b) => (b.score - a.score) || (a.ts - b.ts) || a.nickname.localeCompare(b.nickname));
  const rank = list.findIndex(r => r.nickname === nickname) + 1;
  return { better, rank, total:list.length, record:board.scores[nickname] };
}

/* 对外只暴露名次、昵称、分数；不含正确数、评级、错判等任何其他数据 */
export function publicBoard(board, nickname){
  const list = Object.values(board.scores || {})
    .sort((a, b) => (b.score - a.score) || (a.ts - b.ts) || a.nickname.localeCompare(b.nickname));
  const top = list.slice(0, 20).map((r, i) => ({ rank:i + 1, nickname:r.nickname, score:r.score }));
  let me = null;
  if(nickname){
    const i = list.findIndex(r => r.nickname === nickname);
    if(i >= 0) me = { rank:i + 1, nickname:list[i].nickname, score:list[i].score };
  }
  return { top, me, total:list.length };
}

export async function readClass(kv, code){
  const raw = await kv.kvGet(classKey(code));
  if(!raw || typeof raw !== "object" || raw.code !== code) return null;
  const members = raw.members && typeof raw.members === "object" ? raw.members : {};
  return {
    code:raw.code,
    name:typeof raw.name === "string" ? raw.name : "",
    createdAt:Number(raw.createdAt) || 0,
    teacher:typeof raw.teacher === "string" ? raw.teacher : "",
    status:raw.status === "closed" ? "closed" : "open",
    members
  };
}
export async function writeClass(kv, cls){
  await kv.kvSet(classKey(cls.code), cls);
  return cls;
}
