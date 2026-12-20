/* 日期播种：每日一局用。
   日期按 Asia/Shanghai（UTC+8）取，所有人的「今天」以同一口径为准；
   同一个 key 生成的种子固定，货单与当天的货况因此可复现。 */

function pad(n){ return n < 10 ? "0" + n : String(n); }

function dateKey(d = new Date()){
  const t = new Date(d.getTime() + 8 * 3600 * 1000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
function dateLabel(key){
  if(!key) return "";
  const p = String(key).split("-");
  return p.length === 3 ? `${p[1]}.${p[2]}` : key;
}

/* FNV-1a：短字符串散列，足够把日期摊成 32 位种子 */
function hashStr(s){
  let h = 2166136261;
  const str = String(s);
  for(let i = 0; i < str.length; i++){
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a){
  return function(){
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dailySeed(key = dateKey()){
  return hashStr("qcr-daily:" + key);
}

export { dateKey, dateLabel, hashStr, mulberry32, dailySeed };
