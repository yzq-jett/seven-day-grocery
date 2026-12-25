import { getRaw, setRaw } from "../services/storage.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { RULES_BASE, RULES_DAILY } from "../data/copy.js";
import { achCount } from "../game/achievements.js";
import { curSeason } from "../game/season.js";
import { S } from "../game/state.js";
import { MUTED } from "../services/sound.js";
import { icon } from "./icons.js";

function statBar(label, v, cls){
  const danger = v <= 25 ? " danger" : "";
  return `<div class="stat receipt${danger}" data-k="${cls.toUpperCase()}"><span class="stat-label">${label}</span><b class="stat-num">${v}</b></div>`;
}
function playDelta(){
  const d = S && S.lastDelta; if(!d) return;
  ["H","P","T"].forEach(k => {
    const v = d[k]; if(!v) return;
    const box = document.querySelector('.stat[data-k="' + k + '"]');
    if(!box) return;
    const el = document.createElement("span");
    el.className = "float-delta " + (v > 0 ? "up" : "down");
    el.textContent = (v > 0 ? "+" : "") + v;
    box.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  });
  S.lastDelta = null;
}
function maybeGuide(){
  if(S && S.mode === "lesson") return;
  if(getRaw("qcr_guide")) return;
  if(!S || S.day !== 1 || S.qi !== 0 || S.outcome) return;
  const grid = document.querySelector(".act-grid");
  if(!grid) return;
  const tip = document.createElement("div");
  tip.className = "guide-tip";
  tip.textContent = "第一次来？先选依据，再点『直接卖』开始";
  grid.appendChild(tip);
  setRaw("qcr_guide", "1");
  setTimeout(() => tip.remove(), 3600);
}
function clockText(sec){
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60), r = s % 60;
  return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}
function lessonHud(){
  const elapsed = S && S.lessonStartedAt ? Math.max(0, Math.round((Date.now() - S.lessonStartedAt) / 1000)) : 0;
  return `<header class="hud lesson-hud">
    <span class="logo">七日<em>菜店</em></span>
    <span class="lesson-strip">校园食品安全课 · 七日体验</span>
    <span class="day-chip"><span class="dc-full">${curSeason().name} · 第 ${S.day} / 7 天</span><span class="dc-mini">${S.day}/7</span></span>
    <span class="lesson-clock" id="lessonClock" aria-label="课堂已用时间">已用 ${clockText(elapsed)}</span>
    <div class="stats">
      ${statBar("健康", S.H, "h")}${statBar("利润", S.P, "p")}${statBar("信任", S.T, "t")}
    </div>
    <div class="hud-tools">
      <button class="icon-btn lesson-guide-btn" id="lessonGuideBtn" title="课堂说明" aria-label="课堂说明">${icon("book")}<span class="ic-tx"> 课堂说明</span></button>
      <button class="mute" id="muteBtn" title="音效开关" aria-label="音效开关">${icon(MUTED ? "mute" : "sound")}</button>
    </div>
  </header>`;
}
function hud(){
  if(S && S.mode === "lesson") return lessonHud();
  return `<header class="hud">
    <span class="logo">七日<em>菜店</em></span>
    <span class="day-chip"><span class="dc-full">${curSeason().name} · 第 ${S.day} / 7 天</span><span class="dc-mini">${S.day}/7</span></span>
    <div class="stats">
      ${statBar("健康", S.H, "h")}${statBar("利润", S.P, "p")}${statBar("信任", S.T, "t")}
    </div>
    <div class="hud-tools">
      <button class="icon-btn" id="ruleBtn" title="规则手册" aria-label="规则手册">${icon("book")}<span class="ic-tx"> 手册 (${allRules().length})</span></button>
      <button class="icon-btn ach" id="achBtn" title="查看全部成就" aria-label="成就 ${achCount()}/${ACHIEVEMENTS.length} · 查看全部成就">${icon("trophy")}<span class="ic-tx"> 成就 ${achCount()}/${ACHIEVEMENTS.length}</span></button>
      <button class="icon-btn" id="logHudBtn" title="决策日志" aria-label="决策日志">${icon("receipt")}<span class="ic-tx"> 日志</span></button>
      <button class="icon-btn" id="marketBtn" title="市场行情" aria-label="市场行情">${icon("chart")}<span class="ic-tx"> 行情</span></button>
      <button class="mute" id="quitBtn" title="暂存并回到首页" aria-label="暂存并回到首页">${icon("pause")}</button>
      <button class="mute" id="muteBtn" title="音效开关" aria-label="音效开关">${icon(MUTED ? "mute" : "sound")}</button>
    </div>
  </header>`;
}
function gameHud(){
  const total = S.queue.length;
  const done = S.outcome ? Math.min(S.qi + 1, total) : Math.min(S.qi, total);
  const dots = Array.from({length:7}, (_, i) => `<i class="${i < S.day ? "on" : ""}"></i>`).join("");
  const bars = S.queue.map((_, i) => `<i class="${i < done ? "done" : (i === S.qi && !S.outcome ? "half" : "")}"></i>`).join("");
  return `<header class="hud v427-hud" aria-label="第 ${S.day} 天货架">
    <span class="nail n1"></span><span class="nail n2"></span>
    <span class="nail n3"></span><span class="nail n4"></span>
    <div class="head-left">
      <span class="kicker">主摊 · 七日经营</span>
      <div class="day-row"><b>第 ${S.day} 天</b><span>/ 共 7 天</span><span class="day-dots" aria-hidden="true">${dots}</span><span class="sr-only">第 ${S.day} / 7 天</span></div>
      <div class="head-sub-line">
        <span class="head-sub">第 ${Math.min(S.qi + 1, total)} / ${total} 件 · 今日还剩 ${Math.max(0, total - done)} 件</span>
        <span class="progress-wood" aria-label="今日已处理 ${done} 件，共 ${total} 件">${bars}</span>
        <span class="progress-note">已处理 ${done} / ${total}</span>
      </div>
    </div>
    <div class="stat-tickets" aria-label="摊位计数：健康 ${S.H}，利润 ${S.P}，信任 ${S.T}">
      <div class="stat-ticket t-health">${statBar("健康", S.H, "h")}</div>
      <div class="stat-ticket t-profit">${statBar("利润", S.P, "p")}</div>
      <div class="stat-ticket t-trust">${statBar("信任", S.T, "t")}</div>
    </div>
    <div class="hud-tools">
      <button class="icon-btn" id="ruleBtn" title="规则手册" aria-label="规则手册">${icon("book")}<span class="ic-tx"> 手册 (${allRules().length})</span></button>
      <button class="icon-btn ach" id="achBtn" title="查看全部成就" aria-label="成就 ${achCount()}/${ACHIEVEMENTS.length} · 查看全部成就">${icon("trophy")}<span class="ic-tx"> 成就 ${achCount()}/${ACHIEVEMENTS.length}</span></button>
      <button class="icon-btn" id="logHudBtn" title="决策日志" aria-label="决策日志">${icon("receipt")}<span class="ic-tx"> 日志</span></button>
      <button class="icon-btn" id="marketBtn" title="市场行情" aria-label="市场行情">${icon("chart")}<span class="ic-tx"> 行情</span></button>
      <button class="mute" id="quitBtn" title="暂存并回到首页" aria-label="暂存并回到首页">${icon("pause")}</button>
      <button class="mute" id="muteBtn" title="音效开关" aria-label="音效开关">${icon(MUTED ? "mute" : "sound")}</button>
    </div>
  </header>`;
}
function allRules(){
  const r = RULES_BASE.slice();
  const s = curSeason();
  r.push("【" + s.name + "】" + s.rule);
  const upto = S ? Math.min(S.day, 6) : 1;
  for(let d = 2; d <= upto; d++) if(RULES_DAILY[d]) r.push(RULES_DAILY[d]);
  return r;
}

/* ---------- 首页 ---------- */

export { statBar, playDelta, maybeGuide, hud, gameHud, allRules, clockText };
