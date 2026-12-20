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
function dossier(){
  try{ return getJSON(DOS_KEY, {}); }catch(e){ return {}; }
}
function dossierCount(){ return Object.keys(dossier()).length; }
function threatTotal(){ return Object.values(ITEMS).filter(i => i.agent && i.agent !== "—").length; }
function unlockDossier(it){
  try{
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

export { GAL_KEY, gallery, unlockEnding, DOS_KEY, dossier, dossierCount, threatTotal, unlockDossier, HIST_KEY, hist, saveHistory };
