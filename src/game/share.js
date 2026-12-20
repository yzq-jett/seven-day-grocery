/* v4.2 分享闭环：链接里带日期 + 当日种子 + 校验码。
   - 打开链接 → 直接进入那一天的每日一局（最近 7 天有效，未来的日期拒绝）；
   - 改 URL 里的日期 / 种子都会让校验码对不上，不能靠手改换题；
   - 校验码是 FNV 散列 + 固定盐，只防手改，不是加密，也不承担账号或云存档职责。 */
import { dateKey, dailySeed, hashStr } from "./seed.js";

const SALT = "qcr-share-v42";
function sign(key, seed){
  return (hashStr(SALT + ":" + key + ":" + seed) >>> 0).toString(36);
}
function shareUrl(key, base){
  const k = key || dateKey();
  const seed = dailySeed(k);
  const root = base || (typeof location !== "undefined"
    ? (location.protocol === "file:" ? location.href.split("?")[0] : location.origin + location.pathname)
    : "");
  const q = new URLSearchParams({ d:k, s:String(seed), h:sign(k, seed) });
  return root + "?" + q.toString();
}
/* 读取并校验当前 URL；没有分享参数时返回 null */
function readShare(search, now){
  let params;
  try{ params = new URLSearchParams(search == null ? (typeof location !== "undefined" ? location.search : "") : search); }
  catch(e){ return null; }
  const k = params.get("d"), s = params.get("s"), h = params.get("h");
  if(!k && !s && !h) return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(k || "")) return { ok:false, reason:"日期格式不对" };
  if(!/^\d+$/.test(s || "")) return { ok:false, reason:"缺少日期种子" };
  const seed = dailySeed(k);
  if(String(seed) !== String(s)) return { ok:false, reason:"种子和日期对不上" };
  if(sign(k, seed) !== String(h)) return { ok:false, reason:"校验码不匹配，链接可能被改过" };
  const today = dateKey(now || new Date());
  if(k > today) return { ok:false, reason:"这一天还没到" };
  const dayMs = 86400000;
  const age = Math.round((Date.parse(today + "T00:00:00Z") - Date.parse(k + "T00:00:00Z")) / dayMs);
  if(age > 7) return { ok:false, reason:"链接已过期（只保留最近 7 天）" };
  return { ok:true, key:k, seed, age, today:k === today };
}
/* 每日一局固定由日期种子决定季节，换设备也能拿到同一批货 */
const SEASON_BY_SEED = ["spring", "summer", "autumn", "winter"];
function seasonForSeed(seed){
  return SEASON_BY_SEED[(Number(seed) >>> 0) % 4];
}
function clearShareUrl(){
  try{
    if(typeof history !== "undefined" && history.replaceState) history.replaceState({}, "", location.pathname + location.hash);
  }catch(e){}
}

export { SALT, sign, shareUrl, readShare, seasonForSeed, clearShareUrl };
