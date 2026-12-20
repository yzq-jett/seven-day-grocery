/* v4.1 市场行情：复用既有的 priceMod 与季节事件，不引入新数值。
   - priceSeries：逐日菜价（S.priceHistory，每天 push 一条）
   - todayChange：今日相对昨日涨跌
   - sparkPath：把 7 个点画成 SVG 路径（面板里用）
   - seasonPreview：本季还没过期的事件窗口，只给模糊预告 */
import { SEASON_EVENTS, SEASONS } from "../data/copy.js";

function priceSeries(S){
  const h = (S && Array.isArray(S.priceHistory)) ? S.priceHistory : [];
  return h.slice(-7).map(x => ({ day:x.day, mod:x.mod }));
}
function todayChange(S){
  const s = priceSeries(S);
  if(!s.length) return { pct:0, dir:"flat", label:"还没有行情" };
  const now = s[s.length - 1].mod;
  const prev = s.length > 1 ? s[s.length - 2].mod : null;
  if(prev == null) return { pct:0, dir:"flat", label:"开张价 × " + Math.round(now * 100) + "%" };
  const diff = (now - prev) * 100;
  const pct = Math.round(diff);
  return {
    pct,
    dir: pct > 1 ? "up" : pct < -1 ? "down" : "flat",
    label: pct > 1 ? `较昨日 +${pct} 个点` : pct < -1 ? `较昨日 −${Math.abs(pct)} 个点` : "与昨日持平"
  };
}
/* values：0.85~1.15 的倍率数组；按 min/max 自适应，返回 path 的 d */
function sparkPath(values, w, h, pad){
  const p = pad == null ? 3 : pad;
  if(!values.length) return "";
  const min = Math.min.apply(null, values), max = Math.max.apply(null, values);
  const span = (max - min) || 0.05;
  const step = values.length > 1 ? (w - p * 2) / (values.length - 1) : 0;
  return values.map((v, i) => {
    const x = p + step * i;
    const y = h - p - ((v - min) / span) * (h - p * 2);
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}
function sparkPoints(values, w, h, pad){
  const p = pad == null ? 3 : pad;
  if(!values.length) return [];
  const min = Math.min.apply(null, values), max = Math.max.apply(null, values);
  const span = (max - min) || 0.05;
  const step = values.length > 1 ? (w - p * 2) / (values.length - 1) : 0;
  return values.map((v, i) => ({
    x:+(p + step * i).toFixed(1),
    y:+(h - p - ((v - min) / span) * (h - p * 2)).toFixed(1)
  }));
}
function seasonPreview(S){
  if(!S) return [];
  return SEASON_EVENTS
    .filter(e => e.season === S.season && e.minDay > S.day)
    .map(e => ({
      id:e.id,
      label:e.label || e.id,
      window:`第 ${e.minDay}–${e.maxDay} 天`,
      season:(SEASONS[e.season] || {}).name || e.season
    }));
}

export { priceSeries, todayChange, sparkPath, sparkPoints, seasonPreview };
