/* v4.1 供货商档案：把既有的 3 位供货商（copy.js 的 SUPPLIERS）人物化。
   信誉等级取 trust（10 分制）；历史履约记每次「问供货商」的结果（有没有被忽悠）。
   数据只增不改：老存档没有这一步记录时按 0 次计。 */
import { SUPPLIERS } from "../data/copy.js";
import { ITEMS } from "../data/items.js";
import { getJSON, setJSON } from "../services/storage.js";
import { V410 } from "./v410.js";

const SUP_KEY = "qcr_suppliers";

function supplierStats(){
  try{ return getJSON(SUP_KEY, {}) || {}; }catch(e){ return {}; }
}
function statOf(id){
  const s = (supplierStats()[id]) || {};
  return {
    asks:Number(s.asks) || 0,
    lies:Number(s.lies) || 0,
    returns:Number(s.returns) || 0,
    trustPenalty:Number(s.trustPenalty) || 0
  };
}
function recordSupplierAsk(id, lied){
  if(!id) return;
  try{
    const all = supplierStats();
    const s = Object.assign({ asks:0, lies:0, returns:0, trustPenalty:0 }, all[id] || {});
    s.asks += 1;
    if(lied) s.lies += 1;
    all[id] = s;
    setJSON(SUP_KEY, all);
  }catch(e){}
}
/* v4.10 退货扣供货商信誉：按累计罚分从基础 trust 扣减，范围 0–10 */
function effectiveTrust(s){
  const base = (s && s.id && SUPPLIERS.find(x => x.id === s.id)) || s || {};
  const raw = typeof base.trust === "number" ? base.trust : 5;
  const penalty = s && s.id ? statOf(s.id).trustPenalty : 0;
  return Math.max(0, Math.min(10, raw - penalty));
}
function recordSupplierReturn(id){
  if(!id) return;
  try{
    const all = supplierStats();
    const s = Object.assign({ asks:0, lies:0, returns:0, trustPenalty:0 }, all[id] || {});
    s.returns += 1;
    s.trustPenalty += V410.RETURN_TRUST_PENALTY;
    all[id] = s;
    setJSON(SUP_KEY, all);
  }catch(e){}
}
function supplierLevel(trust){
  if(trust >= 7) return { code:"A", text:"稳定可靠", tone:"good" };
  if(trust >= 4) return { code:"B", text:"时好时坏", tone:"warn" };
  return { code:"C", text:"不太靠谱", tone:"bad" };
}
function fulfillRate(s){
  return s.asks ? Math.round((s.asks - s.lies) / s.asks * 100) : null;
}
/* 档案列表：信誉 → 履约 → 专属货源，全部来自数据表，不写死文案 */
function supplierProfiles(){
  return SUPPLIERS.map(s => {
    const st = statOf(s.id);
    const rate = fulfillRate(st);
    const trust = effectiveTrust(s);
    return {
      id:s.id, name:s.name, trust, baseTrust:s.trust, returns:st.returns, trustPenalty:st.trustPenalty,
      desc:s.desc, since:s.since, bio:s.bio, tag:s.tag,
      lines:(s.lines || []),
      level:supplierLevel(trust),
      asks:st.asks, lies:st.lies, rate,
      goods:(s.goods || []).map(id => (ITEMS[id] && ITEMS[id].name) || id)
    };
  });
}

export { SUP_KEY, supplierStats, statOf, recordSupplierAsk, recordSupplierReturn, effectiveTrust, supplierLevel, fulfillRate, supplierProfiles };
