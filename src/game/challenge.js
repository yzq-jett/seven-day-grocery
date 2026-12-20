/* v4.8 每日挑战：按日期做确定性种子的独立短局（5 题）。
   - 同一天所有人拿到同一题面、同一顺序，重复进入完全一致；
   - 跨天自动换题；不进入 7 天正式流程，不读写正式存档键 qcr_save_v3；
   - 本地记录单独存在 qcr_challenge_v48，离线也能完整游玩。 */
import { ITEMS } from "../data/items.js";
import { getJSON, setJSON } from "../services/storage.js";
import { dateKey, hashStr, mulberry32 } from "./seed.js";
import { ACTION_LABEL, correctAction, explain } from "./training.js";

const CHALLENGE_KEY = "qcr_challenge_v48";
const CHALLENGE_COUNT = 5;
const CHALLENGE_RETENTION_DAYS = 14;

function challengeSeed(key = dateKey()){
  return hashStr("qcr-challenge:" + key);
}

function shuffledIds(seed){
  const rand = mulberry32(seed >>> 0);
  const ids = Object.keys(ITEMS).sort();
  for(let i = ids.length - 1; i > 0; i--){
    const j = Math.floor(rand() * (i + 1));
    const t = ids[i]; ids[i] = ids[j]; ids[j] = t;
  }
  return ids;
}

function buildChallenge(key = dateKey()){
  const seed = challengeSeed(key);
  const ids = shuffledIds(seed).slice(0, CHALLENGE_COUNT);
  const questions = ids.map(id => {
    const it = ITEMS[id];
    return {
      id,
      name: it.name,
      prompt: it.prompt,
      info: it.info || [],
      answer: correctAction(it.truth),
      explain: explain(it),
      options: ["sell", "process", "discard"].map(k => ({ k, label: ACTION_LABEL[k] }))
    };
  });
  return { key, seed, total: questions.length, questions };
}

function challengeAll(){
  try{ return getJSON(CHALLENGE_KEY, {}) || {}; }catch(e){ return {}; }
}
function pruneChallenge(all){
  const keys = Object.keys(all).sort();
  while(keys.length > CHALLENGE_RETENTION_DAYS){
    const old = keys.shift();
    delete all[old];
  }
  return all;
}
function challengeRecord(key = dateKey()){
  return challengeAll()[key] || null;
}
function challengeDone(key = dateKey()){
  const r = challengeRecord(key);
  return !!(r && r.done);
}
function saveChallengeResult(rec){
  if(!rec || !rec.key) return null;
  try{
    const all = pruneChallenge(challengeAll());
    const prev = all[rec.key] || null;
    const better = !prev || rec.correct > prev.correct || (rec.correct === prev.correct && rec.score > prev.score);
    const next = better ? Object.assign({}, rec, { done:true, ts:Date.now() }) : prev;
    all[rec.key] = Object.assign({}, next, { done:true, best:true });
    setJSON(CHALLENGE_KEY, pruneChallenge(all));
    return all[rec.key];
  }catch(e){ return null; }
}
function challengeHistory(){
  const all = challengeAll();
  return Object.keys(all).sort().reverse().map(k => Object.assign({ key:k }, all[k]));
}

export {
  CHALLENGE_KEY, CHALLENGE_COUNT, CHALLENGE_RETENTION_DAYS,
  challengeSeed, buildChallenge, challengeAll, challengeRecord, challengeDone,
  saveChallengeResult, challengeHistory
};
