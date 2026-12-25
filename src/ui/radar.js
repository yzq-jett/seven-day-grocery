/* v4.29 六维能力雷达的两种呈现：
   - radarHTML：结局页里的纸卡 + SVG（可打开完整能力雷达页）；
   - drawRadarCanvas：经营周报里的画布版本。
   两边共用 game/radar.js 的同一组分数，不做第二套计算。 */
import { radarSummary } from "../game/radar.js";
import { esc } from "./dom.js";

const RING = "rgba(74,55,40,.2)";
const AXIS = "rgba(74,55,40,.28)";
const AMBER = "#9A6A1E";
const PAPER = "#2E2319";
const MUTED = "rgba(46,35,25,.55)";
const LABEL_LINES = {
  toxin:["真菌毒素","警觉"],
  microbe:["微生物","风险"],
  storage:["保质期","与储存"],
  residue:["农残","与清洗"],
  mechanic:["机械伤","识别"],
  label:["标签","与真伪"]
};

function point(cx, cy, r, i, n){
  const a = -Math.PI / 2 + i * Math.PI * 2 / n;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
}
function labelLines(a){
  if(LABEL_LINES[a.id]) return LABEL_LINES[a.id];
  const s = String(a.name || "");
  return s.length > 4 ? [s.slice(0, Math.ceil(s.length / 2)), s.slice(Math.ceil(s.length / 2))] : [s];
}
function radarSVG(r){
  const W = 360, H = 344, C = 180, CY = 172, R = 92, n = r.axes.length;
  const rings = [0.25, 0.5, 0.75, 1].map(k => `<polygon points="${r.axes.map((_, i) => point(C, CY, R * k, i, n).join(",")).join(" ")}" fill="none" stroke="${RING}" stroke-width="1"/>`).join("");
  const axes = r.axes.map((_, i) => {
    const [x, y] = point(C, CY, R, i, n);
    return `<line x1="${C}" y1="${CY}" x2="${x}" y2="${y}" stroke="${AXIS}" stroke-width="1"/>`;
  }).join("");
  const avail = r.axes.map((a, i) => a.score == null ? -1 : i).filter(i => i >= 0);
  let poly = "";
  if(avail.length >= 2){
    const pts = avail.map(i => point(C, CY, R * (r.axes[i].score / 100), i, n));
    const tag = avail.length >= 3 ? "polygon" : "polyline";
    poly = `<${tag} points="${pts.map(p => p.join(",")).join(" ")}" fill="${avail.length >= 3 ? "rgba(185,130,44,.18)" : "none"}" stroke="${AMBER}" stroke-width="2.2" stroke-linejoin="round"/>` +
      pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="${AMBER}"/>`).join("");
  }
  const labels = r.axes.map((a, i) => {
    const [x, y] = point(C, CY, R + 22, i, n);
    const anchor = Math.abs(x - C) < 6 ? "middle" : (x > C ? "start" : "end");
    const lines = labelLines(a);
    const isTop = i === 0;
    const isBottom = n % 2 === 0 && i === n / 2;
    const baseY = isTop ? y - 18 : isBottom ? y - 2 : y - 8;
    const nameTspans = lines.map((ln, li) => `<tspan x="${x.toFixed(1)}" dy="${li === 0 ? 0 : 13}">${esc(ln)}</tspan>`).join("");
    const scoreY = baseY + (lines.length - 1) * 13 + 16;
    const val = a.score == null ? "样本不足" : String(a.score);
    return `<text x="${x.toFixed(1)}" y="${baseY.toFixed(1)}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="${PAPER}">${nameTspans}</text>
      <text x="${x.toFixed(1)}" y="${scoreY.toFixed(1)}" text-anchor="${anchor}" font-size="${a.score == null ? 10.5 : 12.5}" font-weight="${a.score == null ? 600 : 800}" fill="${a.score == null ? MUTED : AMBER}">${esc(val)}</text>`;
  }).join("");
  return `<svg class="radar-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="六维能力雷达：${r.axes.map(a => a.name + (a.score == null ? "样本不足" : a.score)).join("，")}">
    ${rings}${axes}${poly}${labels}
    <circle cx="${C}" cy="${CY}" r="2" fill="${MUTED}"/>
  </svg>`;
}
function radarHTML(r){
  const total = r.overall == null ? "样本不足" : String(r.overall);
  const rows = r.axes.map(a => `<div class="radar-row">
    <b>${esc(a.name)}</b>
    <span class="radar-score ${a.score == null ? "na" : ""}">${a.score == null ? "样本不足" : a.score}</span>
    <small>样本 ${a.sample}${a.score == null ? ` · 至少 ${a.need}` : ""}</small>
  </div>`).join("");
  return `<div class="radar-card">
    <div class="radar-head">
      <b>六维能力雷达</b>
      <span>已出分项均分 <em>${esc(total)}</em></span>
    </div>
    <div class="radar-body">
      ${radarSVG(r)}
      <div class="radar-side">
        ${rows}
      </div>
    </div>
    <p class="radar-sum">${esc(radarSummary(r))}</p>
    <div class="radar-full-row"><button class="btn ghost radar-full-btn" id="radarFullBtn" type="button">打开完整能力雷达 →</button></div>
    <details class="radar-how">
      <summary>六项怎么算的</summary>
      <ul>
        ${r.axes.map(a => `<li><b>${esc(a.name)}</b>：${esc(a.formula)}。样本 ${a.sample}${a.score == null ? `，少于 ${a.need} 不给分` : "，已出分"}。</li>`).join("")}
      </ul>
      <p>样本不足时只写「样本不足」，不拿小样本凑一个看起来精确的数；均分只是已出分轴的平均，用于自我参考，不是考试总分、不是排名，也不代表「能不能吃」的结论。</p>
    </details>
  </div>`;
}

/* 经营周报的画布版本：无 DOM，只画 */
function drawRadarCanvas(g, cx, cy, R, r){
  const n = r.axes.length;
  g.save();
  for(let k = 1; k <= 4; k++){
    g.beginPath();
    for(let i = 0; i < n; i++){
      const [x, y] = point(cx, cy, R * k / 4, i, n);
      if(i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.strokeStyle = "rgba(228,181,105,.20)"; g.lineWidth = 1; g.stroke();
  }
  for(let i = 0; i < n; i++){
    const [x, y] = point(cx, cy, R, i, n);
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y);
    g.strokeStyle = "rgba(246,240,225,.16)"; g.stroke();
  }
  const avail = r.axes.map((a, i) => a.score == null ? -1 : i).filter(i => i >= 0);
  if(avail.length >= 2){
    g.beginPath();
    avail.forEach((i, k) => {
      const [x, y] = point(cx, cy, R * (r.axes[i].score / 100), i, n);
      if(k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    if(avail.length >= 3) g.closePath();
    g.fillStyle = "rgba(228,181,105,.18)"; g.fill();
    g.strokeStyle = "#E4B569"; g.lineWidth = 2; g.stroke();
  }
  r.axes.forEach((a, i) => {
    const [x, y] = point(cx, cy, R + 20, i, n);
    const right = x > cx + 6, left = x < cx - 6;
    const lx = x + (right ? 6 : left ? -6 : 0);
    g.textAlign = right ? "left" : left ? "right" : "center";
    g.fillStyle = "rgba(246,240,225,.78)"; g.font = "600 12px system-ui,sans-serif";
    g.fillText(a.short || a.name, lx, y - 2);
    g.fillStyle = a.score == null ? "rgba(246,240,225,.42)" : "#E4B569";
    g.font = "500 12px system-ui,sans-serif";
    g.fillText(a.score == null ? "样本不足" : String(a.score), lx, y + 12);
  });
  g.restore();
}

export { radarSVG, radarHTML, drawRadarCanvas };
