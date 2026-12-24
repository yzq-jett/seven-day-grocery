/* v4.2 能力雷达的两种呈现：
   - radarHTML：结局页里的纸卡 + SVG；
   - drawRadarCanvas：经营周报里的画布版本。
   两边共用 game/radar.js 的同一组分数，不做第二套计算。 */
import { radarSummary } from "../game/radar.js";
import { esc } from "./dom.js";

const RING = "rgba(107,79,44,.18)";
const AXIS = "rgba(107,79,44,.26)";
const AMBER = "#B9822C";
const PAPER = "#4A3A28";
const MUTED = "rgba(74,58,40,.46)";

function point(cx, cy, r, i, n){
  const a = -Math.PI / 2 + i * Math.PI * 2 / n;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
}
function radarSVG(r){
  const W = 320, C = 160, R = 82, n = r.axes.length;
  const rings = [0.25, 0.5, 0.75, 1].map(k => `<polygon points="${r.axes.map((_, i) => point(C, C, R * k, i, n).join(",")).join(" ")}" fill="none" stroke="${RING}" stroke-width="1"/>`).join("");
  const axes = r.axes.map((_, i) => {
    const [x, y] = point(C, C, R, i, n);
    return `<line x1="${C}" y1="${C}" x2="${x}" y2="${y}" stroke="${AXIS}" stroke-width="1"/>`;
  }).join("");
  const avail = r.axes.map((a, i) => a.score == null ? -1 : i).filter(i => i >= 0);
  let poly = "";
  if(avail.length >= 2){
    const pts = avail.map(i => point(C, C, R * (r.axes[i].score / 100), i, n));
    const tag = avail.length >= 3 ? "polygon" : "polyline";
    poly = `<${tag} points="${pts.map(p => p.join(",")).join(" ")}" fill="${avail.length >= 3 ? "rgba(185,130,44,.16)" : "none"}" stroke="${AMBER}" stroke-width="2" stroke-linejoin="round"/>` +
      pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${AMBER}"/>`).join("");
  }
  const labels = r.axes.map((a, i) => {
    const [x, y] = point(C, C, R + 28, i, n);
    const anchor = Math.abs(x - C) < 6 ? "middle" : (x > C ? "start" : "end");
    const dy = y < C - 10 ? -4 : (y > C + 10 ? 12 : 4);
    const val = a.score == null ? "样本不足" : String(a.score);
    return `<text x="${x}" y="${y + dy}" text-anchor="${anchor}" font-size="13" fill="${PAPER}">${esc(a.name)}</text>
      <text x="${x}" y="${y + dy + 15}" text-anchor="${anchor}" font-size="12" fill="${a.score == null ? MUTED : AMBER}">${esc(val)}</text>`;
  }).join("");
  return `<svg class="radar-svg" viewBox="0 0 ${W} ${W}" role="img" aria-label="能力雷达：${r.axes.map(a => a.name + (a.score == null ? "样本不足" : a.score)).join("，")}">
    ${rings}${axes}${poly}${labels}
    <circle cx="${C}" cy="${C}" r="2" fill="${MUTED}"/>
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
      <b>能力雷达</b>
      <span>已出分项均分 <em>${esc(total)}</em></span>
    </div>
    <div class="radar-body">
      ${radarSVG(r)}
      <div class="radar-side">
        ${rows}
      </div>
    </div>
    <p class="radar-sum">${esc(radarSummary(r))}</p>
    <details class="radar-how">
      <summary>四项怎么算的</summary>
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
  g.textAlign = "center";
  r.axes.forEach((a, i) => {
    const [x, y] = point(cx, cy, R + 24, i, n);
    const right = x > cx + 6, left = x < cx - 6;
    const lx = x + (right ? 8 : left ? -8 : 0);
    g.textAlign = right ? "left" : left ? "right" : "center";
    g.fillStyle = "rgba(246,240,225,.78)"; g.font = "600 16px system-ui,sans-serif";
    g.fillText(a.name, lx, y);
    g.fillStyle = a.score == null ? "rgba(246,240,225,.42)" : "#E4B569";
    g.font = "500 15px system-ui,sans-serif";
    g.fillText(a.score == null ? "样本不足" : String(a.score), lx, y + 18);
  });
  g.restore();
}

export { radarSVG, radarHTML, drawRadarCanvas };
