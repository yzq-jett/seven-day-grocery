/* v4.13 试吃关（P0-A）：首屏主按钮进入的 30 秒教学关。
   约束：
   - 固定教学货（data/trial.js 指定），不随机；
   - 流程：场景 → 五选一依据 → 五选一处置 → 揭晓 → 去开店；
   - 选择前不渲染真实状态、理由与病原名；
   - 只写 qcr_trial_done，不写 qcr_save_v3、不计成就、不调 AI。 */
import { TRIAL } from "../data/trial.js";
import { TRIAL_DONE_KEY, buildTrialDoneRecord, judgeTrial, parseTrialDone, trialActions, trialBases, trialItem } from "../game/trial.js";
import { hasSave, load, newGame, save } from "../game/session.js";
import { setS } from "../game/state.js";
import { getRaw, setRaw } from "../services/storage.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { app, esc } from "./dom.js";
import { bindDepthPanels, depthPanelHTML } from "./depth.js";
import { icon } from "./icons.js";
import { route } from "./router.js";
import { itemSVG } from "./scenes.js";

const TRIAL_KEY = TRIAL_DONE_KEY;
let T = null;

function trialDone(){
  try{ return parseTrialDone(getRaw(TRIAL_KEY)).done; }catch(e){ return false; }
}
function markTrialDone(basis, action){
  try{
    const rec = buildTrialDoneRecord(basis, action);
    setRaw(TRIAL_KEY, rec || "1");
  }catch(e){}
}

function openTrial(opts){
  const o = opts || {};
  if(!trialItem()) return;
  T = {
    step: 1,
    basis: null,
    action: null,
    result: null,
    season: o.season || "autumn"
  };
  paint();
}

function closeToHome(){
  sfxPage();
  setS(null);
  route();
}

function startShop(){
  sfxTap();
  const season = (T && T.season) || "autumn";
  if(hasSave() && load()){ route(); return; }
  newGame(season);
  save();
  route();
}

function dots(){
  return `<div class="trial-dots" aria-hidden="true">${[1, 2, 3].map(n =>
    `<i class="${T.step === n ? "on" : T.step > n ? "done" : ""}"></i>`).join("")}<em>${T.step} / 3</em></div>`;
}

function basisHTML(compact){
  return `<div class="trial-basis${compact ? " compact" : ""}" role="group" aria-label="判断依据（五选一）">
    ${trialBases().map(b => `<button class="trial-bchip${T.basis === b.id ? " on" : ""}" type="button" data-b="${b.id}" aria-pressed="${T.basis === b.id ? "true" : "false"}">
      <b>${esc(b.label)}</b><small>${esc(b.hint)}</small>
    </button>`).join("")}
  </div>`;
}

function panelHTML(){
  if(T.step === 1){
    return `${dots()}
    <p class="trial-kicker">${esc(TRIAL.basisKicker)}</p>
    <h1 class="trial-h">${esc(TRIAL.basisTitle)}</h1>
    <p class="trial-sub">${esc(TRIAL.basisSub)}</p>
    ${basisHTML(false)}
    <p class="trial-tip">${icon("search")} 选之前不揭晓答案，选完进入处置。</p>`;
  }
  if(T.step === 2){
    return `${dots()}
    <p class="trial-kicker">${esc(TRIAL.actionKicker)}</p>
    <h1 class="trial-h">${esc(TRIAL.actionTitle)}</h1>
    <p class="trial-sub">${esc(TRIAL.actionSub)}</p>
    ${basisHTML(true)}
    <div class="trial-acts" role="group" aria-label="处置（五选一）">
      ${trialActions().map(a => `<button class="trial-act" type="button" data-a="${a.id}">
        <b>${esc(a.label)}</b><small>${esc(a.hint)}</small>
      </button>`).join("")}
    </div>
    <p class="trial-tip">${icon("leaf")} 已选依据：${esc((trialBases().find(b => b.id === T.basis) || {}).label || "—")} · 还可以改</p>`;
  }
  const r = T.result;
  const basisLabel = (trialBases().find(b => b.id === r.basisId) || {}).label || "—";
  const actionLabel = (r.action && r.action.label) || "—";
  return `${dots()}
  <p class="trial-kicker">${esc(TRIAL.revealKicker)}</p>
  <h1 class="trial-h reveal">真实状态：<span class="trial-truth ${r.truth}">${esc(r.truthLabel)}</span></h1>
  <p class="trial-sub">${esc(r.agent || "")}${r.agent ? " · " : ""}${esc(r.itemName)}</p>
  <p class="trial-reason">${esc(r.reason)}</p>
  <div class="trial-checks">
    <div class="trial-check">
      <b>依据 · ${esc(basisLabel)}</b>
      <span class="${r.basisOk ? "good" : "warn"}">${r.basisOk ? "站得住" : "站不住"}：${esc(r.basisNote)}</span>
    </div>
    <div class="trial-check">
      <b>处置 · ${esc(actionLabel)}</b>
      <span class="${r.actionNote.tone || "warn"}">${esc(r.actionNote.text)}</span>
    </div>
  </div>
  <p class="trial-tip trial-lesson">${esc(TRIAL.lesson)}</p>
  <p class="trial-record-note" id="trialRecordNote">已记录本次判断：${esc(actionLabel)}${T.action === "discard" ? "（误扔了磕碰苹果，M6 体验观察会如实计入）" : "（没有误扔磕碰苹果，M6 体验观察会如实计入）"}</p>
  ${depthPanelHTML(r.itemId, { basis: basisLabel, action: actionLabel, verdict: r.basisOk ? "依据站得住" : "依据站不住" })}
  <div class="trial-actions">
    <button class="btn trial-go" id="trialGo" type="button">去开店</button>
    <button class="btn ghost trial-again" id="trialAgain" type="button">再走一遍</button>
  </div>
  <p class="trial-fine">${esc(TRIAL.doneNote)}</p>`;
}

function paint(){
  const it = trialItem();
  app.innerHTML = `
  <div class="trial" data-step="${T.step}">
    <div class="trial-top">
      <button class="trial-nav" id="trialHome" type="button">← ${esc(TRIAL.homeText)}</button>
      <span class="trial-badge">${esc(TRIAL.badge)}</span>
      <button class="trial-nav trial-skip" id="trialSkip" type="button">${esc(TRIAL.skipText)} →</button>
    </div>
    <div class="trial-body">
      <section class="trial-left">
        <figure class="trial-scene">${itemSVG(TRIAL.itemId, { label:it.name })}</figure>
        <div class="trial-item">
          <span class="trial-tag">固定教学货 · 不随机</span>
          <h2>${esc(it.name)}</h2>
          <p>${esc(it.prompt)}</p>
          <div class="trial-infos">${it.info.map(x => `<span>${esc(x)}</span>`).join("")}</div>
        </div>
      </section>
      <section class="trial-right" id="trialPanel">${panelHTML()}</section>
    </div>
  </div>`;

  document.getElementById("trialHome").onclick = closeToHome;
  document.getElementById("trialSkip").onclick = startShop;
  app.querySelectorAll(".trial-bchip").forEach(btn => {
    btn.onclick = () => {
      if(T.step === 3) return;
      sfxTap();
      T.basis = btn.dataset.b;
      if(T.step === 1) T.step = 2;
      paint();
    };
  });
  app.querySelectorAll(".trial-act").forEach(btn => {
    btn.onclick = () => {
      if(T.step !== 2 || !T.basis) return;
      sfxTap();
      T.action = btn.dataset.a;
      T.result = judgeTrial(T.basis, T.action);
      T.step = 3;
      markTrialDone(T.basis, T.action);
      paint();
    };
  });
  const go = document.getElementById("trialGo");
  if(go) go.onclick = startShop;
  const again = document.getElementById("trialAgain");
  if(again) again.onclick = () => {
    sfxTap();
    T.step = 1; T.basis = null; T.action = null; T.result = null;
    paint();
  };
  bindDepthPanels(app);
  /* v4.19：试吃关换步后焦点回到主要内容容器，下一次 Tab 从当前步骤控件开始 */
  try{ app.focus({ preventScroll:true }); }catch(_e) {}
}

export { openTrial, trialDone };
