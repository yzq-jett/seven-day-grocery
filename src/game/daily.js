/* v4.1 每日一局：按日期播种、结果分享。
   - 同一日期 = 同一个种子 = 同一批货；刷新不会换题（货单与当天货况都存在存档里）
   - 结果记在 qcr_daily 里，换设备/换浏览器只要同一天同一种子，题面一致；
     分享文本用 emoji 网格表达每一单的对错，直接复制即可发出去。 */
import { SEASONS } from "../data/copy.js";
import { getJSON, setJSON } from "../services/storage.js";
import { dateKey, dateLabel } from "./seed.js";
import { shareUrl } from "./share.js";

const DAILY_KEY = "qcr_daily";

function dailyAll(){
  try{ return getJSON(DAILY_KEY, {}) || {}; }catch(e){ return {}; }
}
function dailyRecord(key){
  const k = key || dateKey();
  return dailyAll()[k] || null;
}
function dailyDone(key){
  const r = dailyRecord(key);
  return !!(r && r.done);
}
function saveDailyResult(rec){
  if(!rec || !rec.key) return;
  try{
    const all = dailyAll();
    all[rec.key] = Object.assign({}, all[rec.key] || {}, rec, { done:true, ts:Date.now() });
    setJSON(DAILY_KEY, all);
  }catch(e){}
}
function dailyHistory(){
  const all = dailyAll();
  return Object.keys(all).sort().reverse().map(k => Object.assign({ key:k }, all[k]));
}

/* 每一单：正确 🟩 / 误扔 🟨 / 判错 🟥 */
function cellOf(x){
  if(!x) return "⬜";
  if(x.waste) return "🟨";
  return x.correct ? "🟩" : "🟥";
}
function emojiRows(log){
  const rows = [];
  (log || []).forEach(x => {
    const d = (x.day || 1) - 1;
    rows[d] = rows[d] || "";
    rows[d] += cellOf(x);
  });
  return rows.filter(Boolean);
}
function shareText(rec){
  if(!rec) return "";
  const season = (SEASONS[rec.season] && SEASONS[rec.season].name) || "";
  const rows = Array.isArray(rec.rows) ? rec.rows : (rec.cells ? [rec.cells] : []);
  const key = rec.key || dateKey();
  return [
    `七日菜店 · 每日一局 ${dateLabel(key)}`,
    rows.join("\n"),
    `判定 ${rec.correct}/${rec.total} · 评级 ${rec.grade}「${rec.title}」${season ? " · " + season : ""}`,
    `同一批货，来判这一天：${shareUrl(key)}`,
    "看着坏了，其实能吃。"
  ].filter(Boolean).join("\n");
}
function shareLink(key){
  return shareUrl(key || dateKey());
}

/* 错判明细：服务端提交与教师统计都用这份，避免两边各算一次。
   waste 指「好货被扔」，其余按真实状态归类；致命档单独一类，方便课堂讲。 */
function resultDetail(log){
  const wrong = {};
  const stuck = [];
  (log || []).forEach(x => {
    if(x.correct) return;
    const k = x.waste ? "waste"
      : x.truth === "borderline" ? "borderline"
      : x.truth === "microbe" ? "microbe"
      : x.truth === "toxin" ? "toxin"
      : x.truth === "lethal" ? "lethal" : "other";
    wrong[k] = (wrong[k] || 0) + 1;
    if(x.id && stuck.indexOf(x.id) < 0) stuck.push(x.id);
  });
  return { wrong, stuck:stuck.slice(0, 8) };
}

export { DAILY_KEY, dailyAll, dailyRecord, dailyDone, saveDailyResult, dailyHistory, cellOf, emojiRows, shareText, shareLink, resultDetail };
