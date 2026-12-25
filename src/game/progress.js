import { getRaw, getJSON, setJSON, setRaw, removeKey } from "../services/storage.js";
import { ITEMS } from "../data/items.js";
import { ending } from "./ending.js";
import { S } from "./state.js";

const GAL_KEY = "qcr_endings";
function gallery(){
  try{ return getJSON(GAL_KEY, {}); }catch(e){ return {}; }
}
function unlockEnding(id){
  const g = gallery();
  const isNew = !g[id];
  g[id] = true;
  try{ setJSON(GAL_KEY, g); }catch(e){}
  return isNew;
}
const DOS_KEY = "qcr_dossier";
/* v4.5.2 中性化改名：旧存档的病害档案仍按原名保存，读取时映射到新名，避免已收录条目变回未收录 */
const LEGACY_NAMES = {
  "烂角苹果":"一角变褐的苹果", "霉变花生":"变色花生", "烂生姜":"一角发软的生姜", "死蟹":"不动的螃蟹",
  "假沸豆浆":"起泡豆浆", "没腌透的咸菜":"腌了三天的咸菜", "过熟香蕉":"全黑香蕉", "完好苹果":"光亮苹果",
  "褐腐桃":"褐色软斑桃", "药水荔枝":"刺鼻味荔枝", "雪白莲藕":"颜色很白的莲藕", "刚打药的豇豆":"虫眼豇豆",
  "红心甘蔗":"断面发红的甘蔗"
};
function dossier(){
  try{
    const raw = getJSON(DOS_KEY, {});
    const out = {};
    const threatNames = new Set(Object.values(ITEMS).filter(i => i.agent && i.agent !== "—").map(i => i.name));
    Object.keys(raw).forEach(k => {
      const nk = LEGACY_NAMES[k] || k;
      if(threatNames.has(nk) && !out[nk]) out[nk] = raw[k];
    });
    return out;
  }catch(e){ return {}; }
}
function dossierCount(){ return Object.keys(dossier()).length; }
function threatTotal(){ return Object.values(ITEMS).filter(i => i.agent && i.agent !== "—").length; }
function unlockDossier(it){
  try{
    if(!it || !it.agent || it.agent === "—") return;
    const d = dossier();
    if(d[it.name]) return;
    d[it.name] = { agent:it.agent, source:it.source, ts:Date.now() };
    setJSON(DOS_KEY, d);
  }catch(e){}
}
const HIST_KEY = "qcr_history";
function hist(){
  try{ return getJSON(HIST_KEY, []); }catch(e){ return []; }
}
function saveHistory(e){
  try{
    const list = hist();
    list.unshift({
      id:e.id, ending:e.title, grade:e.grade, ts:Date.now(), H:S.H, P:S.P, T:S.T, day:S.day, season:S.season,
      journal:(S.journal || []).slice(-23),
      mistakes:(S.mistakes || []).slice(),
      log:(S.log || []).slice(),
      stats:S.stats || {},
      priceHistory:(S.priceHistory || []).slice(-7)
    });
    setJSON(HIST_KEY, list.slice(0, 30));
  }catch(err){}
}

/* v4.17：放出去的坏货只统计错误售出；兼容旧存档里把微生物型「加工出售」误记为坏货的条目 */
function filterSoldMistakes(list){
  return (Array.isArray(list) ? list : []).filter(m => {
    if(!m) return false;
    if(m.truth === "safe") return false;
    if(m.truth === "microbe" && m.action === "process") return false;
    if(m.truth === "borderline" && m.action === "process") return false;
    return m.action === "sell" || m.action === "process";
  });
}

export { GAL_KEY, gallery, unlockEnding, DOS_KEY, dossier, dossierCount, threatTotal, unlockDossier, HIST_KEY, hist, saveHistory, filterSoldMistakes };
