/* 随机源：默认 Math.random；「每日一局」时换成按日期播种的确定性随机数。
   这样同一日期、同一份货单，所有人拿到的是同一批货，刷新也不会换题。 */
import { mulberry32 } from "./seed.js";

let _rng = null;

function seedRng(seed){
  _rng = (seed === null || seed === undefined) ? null : mulberry32(seed >>> 0);
}
function rnd(){ return _rng ? _rng() : Math.random(); }

function pick(a){ return a[Math.floor(rnd() * a.length)]; }
function say(arr, it){ return pick(arr).replace(/\{n\}/g, it.name); }

/* ---------------- 每日出场顺序 ---------------- */
function shuffle(a){
  const r = a.slice();
  for(let i = r.length - 1; i > 0; i--){
    const j = Math.floor(rnd() * (i + 1));
    const t = r[i]; r[i] = r[j]; r[j] = t;
  }
  return r;
}

export { pick, say, shuffle, rnd, seedRng };
