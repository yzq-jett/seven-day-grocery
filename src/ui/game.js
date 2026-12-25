import { VERSION } from "../config.js";
import { REPLAY, RULES_DAILY, SEASONS, SEASON_COLOR, SIGNOFF } from "../data/copy.js";
import { ENDINGS } from "../data/endings.js";
import { ITEMS, TRUTH_DESC, TRUTH_LABEL } from "../data/items.js";
import { DEPTH, SOURCES } from "../data/sources.js";
import { calcIntelCost, calcSellPrice } from "../game/pricing.js";
import { AI_INTEL_MAX_PER_RUN } from "../game/ai-intel.js";
import { aiIntelEnabled } from "../game/ai-intel-settings.js";
import { buildDayReview } from "../game/manager.js";
import { buildDayImpact } from "../game/impact.js";
import { gallery } from "../game/progress.js";
import { pick } from "../game/random.js";
import { testMethod, testReceiptText, actionLabel } from "../game/rules.js";
import { curSeason } from "../game/season.js";
import { V410 } from "../game/v410.js";
import { BASES } from "../game/v411.js";
import { buyInfo, cur, curItem, getIntel, nextDay, resolveBatch } from "../game/session.js";
import { S, setS } from "../game/state.js";
import { sfxDoor, sfxNight, sfxTap } from "../services/sound.js";
import { save } from "../game/session.js";
import { app, esc, printPage } from "./dom.js";
import { openAchievements, openDrawer } from "./drawers.js";
import { gameHud, hud, maybeGuide, playDelta } from "./hud.js";
import { icon } from "./icons.js";
import { bindImpactCopy, impactBillHTML } from "./impact.js";
import { aiEntryHidden } from "../services/ai-entry-settings.js";
import { bindDepthPanels, depthPanelHTML } from "./depth.js";
import { route } from "./router.js";
import { sceneSVG, itemSVG } from "./scenes.js";
import { sourceStrip } from "./source-meta.js";
import { withLazy } from "./loading.js";

const BAY_STAMPS = [["sell","直接卖"],["process","加工出售"],["discard","扔掉"],["ret","退货"],["keep","先放着"]];
const ACTION_TEXT = { sell:"直接卖", process:"加工出售", discard:"扔掉", ret:"退货", keep:"先放着" };

/* v4.30.1 交互：「先查完、再统一处置」。
   查货 / 处置阶段与勾选只看内存（不新增 localStorage 键）；同一天刷新页面重新查货，不影响存档结构。 */
const BATCH = { runId:null, day:0, map:{}, mobile:0, phase:"inspect", checked:{}, skipped:false };
function resetBatchIfNeeded(){
  if(!S) return;
  if(BATCH.runId !== S.runId || BATCH.day !== S.day){
    BATCH.runId = S.runId;
    BATCH.day = S.day;
    BATCH.map = {};
    BATCH.mobile = 0;
    BATCH.phase = "inspect";
    BATCH.checked = {};
    BATCH.skipped = false;
  }
}
function pickOf(i){
  if(!BATCH.map[i]) BATCH.map[i] = { basis:null, action:null };
  return BATCH.map[i];
}
function lessonMode(){ return !!(S && S.mode === "lesson"); }
function isInspectPhase(){ return !lessonMode() && BATCH.phase !== "dispose"; }
function checkedOf(i){ return !!(BATCH.checked && BATCH.checked[i]); }
function pickDone(p){
  if(!p) return false;
  return lessonMode() ? !!p.action : !!(p.basis && p.action);
}
function pickHalf(p){
  if(!p) return false;
  return lessonMode() ? false : !!p.basis;
}
function batchLimit(){
  /* v4.28：第 6 天 5 件货也一天处理完；所有货品都要选好再统一确认 */
  return S.queue.length;
}
function batchCounts(){
  const total = batchLimit();
  let done = 0;
  for(let i = 0; i < total; i++){
    if(pickDone(BATCH.map[i])) done++;
  }
  return { total, done, remain: total - done };
}
function inspectCount(){
  const total = batchLimit();
  let done = 0;
  for(let i = 0; i < total; i++){
    if(checkedOf(i)) done++;
  }
  return { total, done, remain: total - done, all: total > 0 && done >= total };
}
function isMobileBoard(){
  return !!(window.matchMedia && window.matchMedia("(max-width:820px)").matches);
}

function actionCls(a){
  return a === "sell" ? "sell" : a === "process" ? "process" : a === "discard" ? "toss" : a === "ret" ? "ret" : "keep";
}

/* ---------- v4.30.1 查货结果：题面 / 线索 / 便条 / 已买情报，原地留在卡片上 ---------- */
function intelForIdx(i){
  const key = S.day + "_" + i;
  return (S.intel && S.intel[key]) || {};
}
function inspectResultHTML(i, it, opts){
  const st = intelForIdx(i);
  const dispose = !!(opts && opts.dispose);
  const baseIt = ITEMS[(S.queue[i] || {}).id] || it;
  const rows = [`<div class="ir-row seen"><b>看到</b><span>${(it.info || []).map(esc).join("；") || "未见明显异常"}</span></div>`];
  const noticeHit = S.notice && S.notice.name && S.notice.name === it.name ? S.notice : null;
  if(noticeHit) rows.push(`<div class="ir-row notice"><b>便条</b><span>${esc(noticeHit.text)}</span></div>`);
  if(st.testing) rows.push(`<div class="ir-row"><b>送检</b><span>试纸浸入样品，显色中…约 1 秒出结果</span></div>`);
  if(st.ask) rows.push(`<div class="ir-row"><b>供货商</b><span>“${esc(st.ask.text)}”</span></div>`);
  if(st.manual) rows.push(`<div class="ir-row"><b>手册</b><span>排除到两种：${st.manual.opts.map(esc).join(" / ")}</span></div>`);
  if(st.test) rows.push(`<div class="ir-row"><b>送检</b><span><em class="truth ${st.test.truth}">${TRUTH_LABEL[st.test.truth]}</em> ${esc(testReceiptText(baseIt, st.test))}</span></div>`);
  if(st.ai) rows.push(`<div class="ir-row"><b>AI 情报</b><span>可信度 ${esc(st.ai.confidence)} · 区间 ${esc(st.ai.range)} · ${esc(st.ai.hint)}</span></div>`);
  if(rows.length === 1) rows.push(`<div class="ir-empty">未买额外情报；按题面与线索判断。</div>`);
  return `<div class="inspect-result${dispose ? " in-dispose" : ""}" aria-label="已查：查货结果">
    <div class="ir-head"><span class="ir-title">查货结果</span><span class="checked-stamp">已查 ✓</span></div>
    <div class="ir-body">
      ${rows.join("")}
    </div>
  </div>`;
}
function inspectWaitHTML(){
  return `<div class="inspect-wait">
    <span class="iw-mark">未查</span>
    <div><b>还没查这件</b><small>点卡片或下方大按钮，原地查看题面、线索与现有情报。</small></div>
  </div>`;
}
/* v4.31.2：允许跳过查货直接处置；未查的货保留「未查」标记，按题面与线索直接选依据与处置 */
function inspectSkipHTML(){
  return `<div class="inspect-skip" aria-label="未查：已跳过查货">
    <span class="iw-mark">未查</span>
    <div><b>已跳过查货</b><small>按题面与线索，直接选依据与处置。</small></div>
  </div>`;
}

/* ---------- v4.30.1 经营页：查货阶段整批查完 → 处置阶段整批确认 ---------- */
function bayCardParts(i, { lesson, st }){
  const q = S.queue[i];
  const it = Object.assign({}, ITEMS[q.id] || {}, q);
  const p = pickOf(i);
  const inspect = !lesson && isInspectPhase();
  const checked = !lesson && checkedOf(i);
  const ready = lesson ? !!p.action : !!(p.basis && p.action);
  const picked = lesson ? !!p.action : !!p.basis;
  const isMobileCur = i === BATCH.mobile;
  const cls = [
    "bay",
    isMobileCur ? "cur" : "",
    inspect ? "inspect-step" : "",
    checked ? "checked" : "",
    inspect ? "" : (ready ? "ready" : ""),
    inspect ? "" : (picked ? "picked" : "")
  ].filter(Boolean).join(" ");
  const priceNow = calcSellPrice();
  const stageText = `${it.carried ? `昨日存货 · ${it.overnightDir || "已经放了一夜"}` : "今日到货"}`;
  const capText = it.carried
    ? `过夜 · ${it.overnightDir || "已放一夜"}`
    : it.prompt;
  const stateText = inspect
    ? (checked ? "已查 ✓" : "未查")
    : (lesson
      ? (ready ? "已选好" : "待选择")
      : (checked ? (ready ? "已选好" : picked ? "已选依据" : "待处置")
        : (ready ? "未查 · 已选好" : picked ? "未查 · 已选依据" : "未查")));
  const basisLabel = p.basis ? "已选依据" : "先选依据";
  const stampLabel = p.action
    ? `已选「${ACTION_TEXT[p.action]}」· 可再改`
    : (lesson ? "选一个动作：卖 / 加工 / 扔" : (p.basis ? "挑一个章，按下去" : "先选依据，再盖章"));
  const dis = a => {
    if(lesson) return "";
    if(!p.basis) return "disabled";
    if(a === "ret" && S.day > V410.RETURN_LAST_DAY) return "disabled";
    if(a === "keep" && S.day >= 7) return "disabled";
    return "";
  };
  const actBtn = (a, label, small) => {
    const on = p.action === a;
    return `<button class="act ${actionCls(a)}${on ? " selected" : ""}" data-a="${a}" data-idx="${i}" ${dis(a)} aria-pressed="${on ? "true" : "false"}">${label}<small>${small}</small></button>`;
  };
  const actionsHTML = lesson
    ? `${actBtn("sell", "直接卖", `利润 +${priceNow}${S.priceMod > 1.05 ? " · 今日高价" : S.priceMod < 0.95 ? " · 今日低价" : ""}`)}
       ${actBtn("process", "加工出售", "利润 +6 · 能灭微生物")}
       ${actBtn("discard", "扔掉", "利润 −8")}`
    : `${actBtn("sell", "直接卖", `利润 +${priceNow}${S.priceMod > 1.05 ? " · 今日高价" : S.priceMod < 0.95 ? " · 今日低价" : ""}`)}
       ${actBtn("process", "加工出售", "利润 +6 · 能灭微生物")}
       ${actBtn("discard", "扔掉", "利润 −8")}
       ${actBtn("ret", "退货", `利润 −${V410.RETURN_COST} · 供货商信誉 −${V410.RETURN_TRUST_PENALTY}${S.day > V410.RETURN_LAST_DAY ? " · 已不可退" : " · 仅前四天"}`)}
       ${actBtn("keep", "先放着", `${S.day >= 7 ? "今晚就结算了，留不到明天" : "留到明天 · 状态会变化"}`)}`;
  const resultHTML = checked ? inspectResultHTML(i, it, { dispose: !inspect }) : "";
  const skipHTML = (!lesson && !inspect && !checked) ? inspectSkipHTML() : "";
  const inspectBtn = `<button class="focus-btn inspect-btn${checked ? " is-checked" : ""}" type="button" data-focus="${i}" aria-pressed="${checked ? "true" : "false"}" aria-label="${checked ? `已查：${esc(it.name)}，再看一遍` : `查这件：${esc(it.name)}`}">
    <span class="ib-ic" aria-hidden="true">${icon("search")}</span>
    <span class="ib-txt"><b>${checked ? "已查 ✓ · 再看一遍" : "查这件"}</b><small>${checked ? "结果留在卡片上，可继续查下一件" : "点卡片或这里，原地看题面、线索与情报"}</small></span>
    <span class="ib-go" aria-hidden="true">›</span>
  </button>`;
  const html = `
    <div class="bay-top">
      <span class="kicker">货品 ${String(i + 1).padStart(2, "0")}</span>
      <span class="bay-top-right">
        <span class="price-tag">${priceNow} 元</span>
        <span class="bay-state${checked ? " is-checked" : (!inspect && !lesson ? " is-unchecked" : "")}">${stateText}</span>
      </span>
    </div>
    <div class="bay-head">
      <figure class="scene-card specimen">
        <div class="specimen-art">${itemSVG(q.id || it.id, { label:it.name })}</div>
        ${checked ? `<span class="checked-ribbon" aria-hidden="true">已查</span>` : ""}
      </figure>
      <div class="bay-head-text">
        <h3 class="bay-name">${esc(it.name)}</h3>
        <div class="specimen-cap"><span>${esc(capText)}</span></div>
      </div>
    </div>
    <div class="bay-info">
      <span class="stage-tag">${esc(stageText)}</span>
      <div class="look-label">题面</div>
      <h2 class="prompt">${esc(it.prompt)}</h2>
      <div class="infos">${it.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
      ${inspect ? (checked ? resultHTML : inspectWaitHTML()) : (resultHTML || skipHTML)}
    </div>
    ${inspect ? inspectBtn : `
      ${lesson ? "" : `<div class="basis-row"${i === 0 ? ' id="basisRow"' : ""} role="group" aria-label="选择判断依据（五选一）">
        <span class="basis-label"${i === 0 ? ' id="basisLabel"' : ""}>${basisLabel}</span>
        ${BASES.map(b => `<button class="basis-chip${p.basis === b.id ? " on" : ""}" type="button" data-b="${b.id}" data-idx="${i}" aria-pressed="${p.basis === b.id ? "true" : "false"}" aria-label="判断依据：${b.label}">${b.label}</button>`).join("")}
      </div>`}
      <div class="stamp-area">
        <div class="stamp-label">${esc(stampLabel)}</div>
        <div class="act-grid${!lesson && st.testing && i === S.qi ? " is-testing" : ""}" ${!lesson && st.testing && i === S.qi ? 'style="pointer-events:none"' : ""}>
          ${actionsHTML}
        </div>
      </div>
      ${isMobileCur && p.action ? `<button class="next-bay-btn" id="nextBayBtn" type="button">下一件 →</button>` : ``}
    `}
  `;
  return { cls, html };
}
function bayCardHTML(i, opts){
  const { cls, html } = bayCardParts(i, opts);
  return `<article class="${cls}" data-bay="${i}">${html}</article>`;
}

function confirmBarHTML(){
  if(isInspectPhase()){
    const { total, done, remain, all } = inspectCount();
    const dots = Array.from({ length: total }, (_, i) => `<i class="${checkedOf(i) ? "on" : ""}"></i>`).join("");
    const skipBtn = remain
      ? `<button class="skip-inspect-btn" id="skipInspectBtn" type="button" aria-label="不查了，直接处置；未查的 ${remain} 件保留未查标记">不查了，直接处置</button>`
      : "";
    return `<div class="confirm-bar inspect-bar" id="confirmBar" aria-label="先查完再统一处置，已查 ${done}/${total}，还差 ${remain} 件">
      <div class="confirm-left">
        <span class="confirm-title">先查完 · 再统一处置</span>
        <span class="confirm-dots" aria-hidden="true">${dots}</span>
        <span class="confirm-sub">已查 <b>${done}/${total}</b> · ${remain ? `还差 <b>${remain} 件</b>，点卡片或大按钮继续查` : "都查完了，进入统一处置"}</span>
      </div>
      <div class="confirm-actions">
        ${skipBtn}
        <button class="confirm-btn" id="startDisposeBtn" type="button" ${all ? "" : "disabled"}>${all ? `进入统一处置（${total}/${total}）→` : `还有 ${remain} 件未查`}</button>
      </div>
    </div>`;
  }
  const { total, done, remain } = batchCounts();
  const lesson = lessonMode();
  const uncheckedN = Math.max(0, total - inspectCount().done);
  const dots = Array.from({ length: total }, (_, i) => {
    const p = BATCH.map[i];
    return `<i class="${pickDone(p) ? "on" : (pickHalf(p) ? "half" : "")}"></i>`;
  }).join("");
  const skipNote = (!lesson && uncheckedN > 0) ? ` · 未查 <b>${uncheckedN} 件</b>` : "";
  const sub = remain
    ? `已选 <b>${done}/${total}</b>，还差 <b>${remain} 件</b>${skipNote} · ${lesson ? "每件选好卖 / 加工 / 扔才能一起确认" : "三格都选好才能同时盖章"}`
    : `已选 <b>${done}/${total}</b>${skipNote} · ${lesson ? "都选好了，按下确认本日处理" : "三格都选好了，按下同时盖章"}`;
  return `<div class="confirm-bar dispose-bar" id="confirmBar" aria-label="今日确认，已选 ${done}/${total}，还差 ${remain} 件">
    <div class="confirm-left">
      <span class="confirm-title">今日确认</span>
      <span class="confirm-dots" aria-hidden="true">${dots}</span>
      <span class="confirm-sub">${sub}</span>
    </div>
    <button class="confirm-btn" id="confirmBatchBtn" type="button" ${remain ? "disabled" : ""}>${remain ? `还差 ${remain} 件` : `今日确认（${total}/${total}）`}</button>
  </div>`;
}

function refreshShelfProgress(){
  const inspect = isInspectPhase();
  const { total, done } = inspect ? inspectCount() : batchCounts();
  const shelf = app.querySelector(".shelf-progress");
  if(!shelf) return;
  const wood = shelf.querySelector(".progress-wood");
  if(wood){
    wood.setAttribute("aria-label", `${inspect ? "今日已查" : "今日已选"} ${done} 件，共 ${total} 件`);
    wood.innerHTML = Array.from({ length: total }, (_, i) => {
      const p = BATCH.map[i];
      const on = inspect ? checkedOf(i) : pickDone(p);
      const half = inspect ? false : pickHalf(p);
      return `<i class="${on ? "done" : (half ? "half" : "")}"></i>`;
    }).join("");
  }
  const note = shelf.querySelector(".progress-note");
  if(note) note.textContent = `${inspect ? "已查" : "已选"} ${done} / ${total}`;
}
function refreshConfirmBar(){
  const bar = document.getElementById("confirmBar");
  if(!bar) return;
  bar.outerHTML = confirmBarHTML();
  bindConfirm();
}
function bindConfirm(){
  const skip = document.getElementById("skipInspectBtn");
  if(skip){
    skip.onclick = () => {
      if(skip.disabled) return;
      sfxTap();
      BATCH.skipped = true;
      BATCH.phase = "dispose";
      BATCH.mobile = 0;
      S.qi = 0;
      save();
      renderGame();
      if(typeof window !== "undefined") window.scrollTo(0, 0);
    };
  }
  const start = document.getElementById("startDisposeBtn");
  if(start){
    start.onclick = () => {
      if(start.disabled) return;
      const { total, done } = inspectCount();
      if(done < total) return;
      sfxTap();
      BATCH.skipped = false;
      BATCH.phase = "dispose";
      BATCH.mobile = 0;
      S.qi = 0;
      save();
      renderGame();
      if(typeof window !== "undefined") window.scrollTo(0, 0);
    };
    return;
  }
  const btn = document.getElementById("confirmBatchBtn");
  if(!btn) return;
  btn.onclick = () => {
    if(btn.disabled) return;
    const { total, done } = batchCounts();
    if(done < total) return;
    sfxTap();
    const lesson = lessonMode();
    const picks = [];
    for(let i = 0; i < total; i++){
      const p = BATCH.map[i] || {};
      picks.push({ basis: lesson ? null : p.basis, action:p.action });
    }
    resolveBatch(picks);
    BATCH.map = {};
    BATCH.mobile = 0;
    BATCH.phase = "inspect";
    BATCH.checked = {};
    BATCH.skipped = false;
    route();
  };
}

function intelPanelHTML(it, st, aiOn){
  const aiCost = calcIntelCost();
  const aiUsed = S.aiIntelUsed || 0;
  return `<div class="intel-top">
      <h3>今日情报</h3>
      <span class="intel-target">第 ${Math.min(S.qi + 1, S.queue.length)} 件 · ${esc(it.name)}</span>
    </div>
    <div class="intel-block notice-block">
      <div class="ib-head"><span class="ib-no">便条</span><b>今日便条</b></div>
      ${S.notice ? `<details class="notice-fold" id="noticeFold">
        <summary><span class="nl-k">${esc(S.notice.text)}</span></summary>
        <button class="notice-line" id="noticeBtn">
          <span class="nl-t">${esc(S.notice.text)}</span>
          ${S.notice.who ? `<span class="nl-sig">—— ${esc(S.notice.who)}</span>` : ``}
        </button>
      </details>` : `<p class="intel-empty">今天没有便条。</p>`}
    </div>
    <div class="intel-block ask-block">
      <div class="ib-head"><span class="ib-no">供货商</span><b>问供货商</b></div>
      <div class="intel-btns">
        <button class="intel-btn ${st.ask ? "done" : ""}" data-k="ask">
          <span class="ic">${icon("phone")}</span><span>问供货商<small>${st.ask ? "已问过 · 点一下回看" : S.day >= 7 ? "供货商电话停机了" : "免费 · " + (S.supplier ? S.supplier.name + "今日" + (S.supplier.trust >= 7 ? "基本实诚" : S.supplier.trust >= 4 ? "有时说不清楚" : "十句里三句假") : "")}</small></span>
        </button>
      </div>
    </div>
    <div class="intel-block test-block">
      <div class="ib-head"><span class="ib-no">送检</span><b>送检结果</b></div>
      <div class="intel-btns${aiOn ? " has-ai" : ""}">
        <button class="intel-btn ${st.test ? "done" : ""}" data-k="test" ${(S.P < 10 && !st.test) || st.testing || (S.testedToday >= 1 && !st.test) ? "disabled" : ""}>
          <span class="ic">${icon("flask")}</span><span>送检<small>${st.test ? "已拿到结论 · 点一下回看" : st.testing ? "检测中…" : S.testedToday >= 1 ? "今天已送检过 · 一天只有一趟" : S.P < 10 ? "利润不够（需要 10）" : "利润 −10 · 拿到真相"}</small></span>
        </button>
        <button class="intel-btn ${st.manual ? "done" : ""}" data-k="manual">
          <span class="ic">${icon("book")}</span><span>翻手册<small>${st.manual ? "已查过 · 点一下回看" : "免费 · 只能排除到两种"}</small></span>
        </button>
        ${aiOn ? `<button class="intel-btn ai ${st.ai ? "done" : ""}" data-k="ai" ${(!st.ai && (aiUsed >= AI_INTEL_MAX_PER_RUN || S.P < aiCost)) ? "disabled" : ""} aria-label="AI 情报（本地规则 · 未调用模型）">
          <span class="ic">${icon("spark")}</span><span>AI 情报<em class="ai-local-tag">本地规则 · 未调用模型</em><small>${st.ai ? "已拿到判断 · 点一下回看" : aiUsed >= AI_INTEL_MAX_PER_RUN ? "本局已买 " + AI_INTEL_MAX_PER_RUN + " 次 · 已达上限" : S.P < aiCost ? "利润不够（需要 " + aiCost + "）" : "利润 −" + aiCost + " · 本局 " + aiUsed + "/" + AI_INTEL_MAX_PER_RUN + " · 带可信度判断"}</small></span>
        </button>` : ``}
      </div>
      ${intelListHTML(st)}
    </div>`;
}
function bindIntelPanel(){
  app.querySelectorAll(".intel-btn").forEach(b => b.onclick = () => {
    buyInfo(b.dataset.k); route();
  });
}
function syncIntelPanel(){
  if(lessonMode()) return;
  const panel = app.querySelector(".intel-panel");
  if(!panel) return;
  panel.innerHTML = intelPanelHTML(curItem(), getIntel(), aiIntelEnabled());
  bindIntelPanel();
}

function bindBasisChip(chip){
  chip.onclick = () => {
    if(S.phase !== "day" || S.outcome) return;
    const i = Number(chip.dataset.idx) || 0;
    const p = pickOf(i);
    sfxTap();
    p.basis = chip.dataset.b;
    BATCH.mobile = i;
    const card = chip.closest(".bay");
    if(card){
      card.querySelectorAll(".basis-chip").forEach(c => {
        const on = c.dataset.b === p.basis;
        c.classList.toggle("on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const label = card.querySelector(".basis-label");
      if(label) label.textContent = "已选依据";
      card.classList.add("picked");
      const stLabel = card.querySelector(".bay-state");
      if(stLabel){
        const skipMark = !lessonMode() && !checkedOf(i);
        stLabel.textContent = p.action ? (skipMark ? "未查 · 已选好" : "已选好") : (skipMark ? "未查 · 已选依据" : "已选依据");
      }
      const stampLabel = card.querySelector(".stamp-label");
      if(stampLabel) stampLabel.textContent = p.action ? `已选「${ACTION_TEXT[p.action]}」· 可再改` : "挑一个章，按下去";
      card.querySelectorAll(".act").forEach(btn => {
        const a = btn.dataset.a;
        if(a === "ret" && S.day > V410.RETURN_LAST_DAY) return;
        if(a === "keep" && S.day >= 7) return;
        btn.disabled = false;
      });
    }
    refreshShelfProgress();
    hideBasisHint(card ? card.querySelector(".basis-row") : null);
  };
}
function bindActButton(btn){
  btn.onclick = e => {
    if(e && e.stopPropagation) e.stopPropagation();
    if(btn.disabled) return;
    const i = Number(btn.dataset.idx) || 0;
    const p = pickOf(i);
    if(!lessonMode() && !p.basis){ showBasisHint(btn.closest(".bay") ? btn.closest(".bay").querySelector(".basis-row") : null); return; }
    if(!lessonMode()) hideBasisHint(btn.closest(".bay") ? btn.closest(".bay").querySelector(".basis-row") : null);
    sfxTap();
    p.action = btn.dataset.a;
    BATCH.mobile = i;
    if(lessonMode()){
      S.qi = i;
      save();
      renderGame();
      return;
    }
    const card = btn.closest(".bay");
    if(card){
      card.querySelectorAll(".act").forEach(a => {
        const on = a.dataset.a === p.action;
        a.classList.toggle("selected", on);
        a.setAttribute("aria-pressed", on ? "true" : "false");
      });
      card.classList.add("ready");
      const stLabel = card.querySelector(".bay-state");
      if(stLabel){
        const skipMark = !lessonMode() && !checkedOf(i);
        stLabel.textContent = skipMark ? "未查 · 已选好" : "已选好";
      }
      const stampLabel = card.querySelector(".stamp-label");
      if(stampLabel) stampLabel.textContent = `已选「${ACTION_TEXT[p.action]}」· 可再改`;
    }
    refreshShelfProgress();
    refreshConfirmBar();
  };
}
function bindBayCard(card){
  const i = Number(card.dataset.bay) || 0;
  const inspectBtn = card.querySelector(".inspect-btn");
  if(inspectBtn) inspectBtn.onclick = e => {
    if(e && e.stopPropagation) e.stopPropagation();
    inspectItem(i);
  };
  card.querySelectorAll(".basis-chip").forEach(bindBasisChip);
  card.querySelectorAll(".act").forEach(bindActButton);
}
function inspectItem(i){
  if(!isInspectPhase() || S.phase !== "day" || S.outcome) return;
  const already = checkedOf(i);
  sfxTap();
  BATCH.checked[i] = true;
  BATCH.mobile = i;
  S.qi = i;
  save();
  const card = app.querySelector(`.bay[data-bay="${i}"]`);
  if(card){
    const parts = bayCardParts(i, { lesson:false, st:getIntel(), price:calcSellPrice() });
    card.className = parts.cls;
    card.innerHTML = parts.html;
    bindBayCard(card);
    if(!already){
      card.classList.add("just-checked");
      setTimeout(() => { if(card && card.isConnected) card.classList.remove("just-checked"); }, 700);
    }
  }
  refreshShelfProgress();
  refreshConfirmBar();
  syncIntelPanel();
}

async function renderGame(){
  if(S.phase === "morning") return renderMorning();
  if(S.phase === "night") return renderNight();
  resetBatchIfNeeded();

  const it = curItem(), st = getIntel();
  const lesson = S.mode === "lesson";
  const aiOn = !lesson && aiIntelEnabled();
  const inspectPhase = isInspectPhase();
  const { total, done } = inspectPhase ? inspectCount() : batchCounts();
  const skippedUnchecked = (!lesson && !inspectPhase && BATCH.skipped) ? Math.max(0, total - inspectCount().done) : 0;
  const shelfSub = lesson
    ? "每个样品只选卖 / 加工 / 扔；全部选好，底部「今日确认」结算"
    : (inspectPhase
      ? "先逐件查货：点货卡或大按钮，结果留在卡片上；查完再统一处置"
      : (skippedUnchecked > 0
        ? `已跳过查货 · ${skippedUnchecked} 件保留「未查」标记；逐件选依据与处置，全部选好一次结算`
        : (total > 3 ? `第 ${S.day} 天一共 ${total} 件，左右滑动看全` : "逐件选依据与处置；全部选好，底部「今日确认」一次结算")));

  app.innerHTML = `
  ${lesson ? hud() : gameHud()}
  <main class="board v427-board v428-board${lesson ? " lesson-mini" : ""}${inspectPhase ? " phase-inspect" : " phase-dispose"}">
    <h1 class="sr-only">七日经营 · 第 ${S.day} 天 · ${inspectPhase ? "先逐件查货，再统一处置" : "统一处置今日货品"}</h1>
    <div class="game-left">
      <section class="evidence shelf" aria-label="今日货架">
        <div class="shelf-head">
          <b>今日货架 · ${S.queue.length} 格</b>
          <span class="shelf-sub">${esc(shelfSub)}</span>
          <span class="shelf-progress">
            <span class="progress-wood" aria-label="今日${inspectPhase ? "已查" : "已选"} ${done} 件，共 ${total} 件">${Array.from({ length: total }, (_, i) => {
              const p = BATCH.map[i];
              const on = inspectPhase ? checkedOf(i) : pickDone(p);
              const half = inspectPhase ? false : pickHalf(p);
              return `<i class="${on ? "done" : (half ? "half" : "")}"></i>`;
            }).join("")}</span>
            <span class="progress-note">${inspectPhase ? "已查" : "已选"} ${done} / ${total}</span>
          </span>
          <span class="shelf-rail" aria-label="货架左右翻看">
            <button class="shelf-arrow prev" id="shelfPrev" type="button" aria-label="看前面一批货">‹</button>
            <span class="shelf-dots" id="shelfDots" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i === 0 ? "on" : ""}" data-dot="${i}"></i>`).join("")}</span>
            <button class="shelf-arrow next" id="shelfNext" type="button" aria-label="看后面一批货">›</button>
          </span>
          ${!lesson && !aiEntryHidden() ? `<button class="ask-manager-btn" id="askManagerBtn" type="button" aria-label="问店长 · 问 AI 店长（未配置模型时为本地规则）" title="问店长（位于货品详情右上角）">${icon("spark")}<span>问店长</span></button>` : ""}
        </div>
        ${total > 3 ? `<div class="shelf-hint" id="shelfHint">第 ${S.day} 天一共 ${total} 件，左右滑动看全</div>` : ``}
        <div class="bays" id="shelfBays">
          ${S.queue.map((_, i) => bayCardHTML(i, { lesson, st, price:calcSellPrice() })).join("")}
        </div>
        ${S.carried.length ? `<div class="carry-note">仓库里还有 <b>${S.carried.length}</b> 份留到明天的货。放得越久，越说不准。</div>` : ``}
      </section>
    </div>
    ${lesson ? "" : `<aside class="decide has-act">
      <div class="panel intel-panel">${intelPanelHTML(it, st, aiOn)}</div>
      <div class="panel ledger-panel">
        <h3>今日流水</h3>
        <div class="ledger">
          <div>今日卖出<b>${S.ledger.sold}</b></div>
          <div>丢弃/退回<b>${S.ledger.dumped}</b></div>
          <div>情报支出<b>${S.ledger.intelSpent}</b></div>
        </div>
      </div>
      <details class="decide-more" id="decideMore">
        <summary>这几天的账 · 店签<span>长记录默认收起</span></summary>
        <div class="panel journal">
          <h3>这几天的账</h3>
          ${S.journal.slice(-4).map(j => `<div>${esc(j)}</div>`).join("") || "<div>还没有记录。</div>"}
        </div>
        <div class="signoff">${pick(SIGNOFF)}</div>
      </details>
    </aside>`}
  </main>
  ${confirmBarHTML()}`;

  bindGameHud();
  const askBtn = document.getElementById("askManagerBtn");
  if(askBtn) askBtn.onclick = async () => {
    const m = await withLazy("问店长", () => import("./manager.js"));
    m.openManager({ from:"game" });
  };
  bindIntelPanel();
  /* 查货阶段：点整张货卡或大按钮都能查；原地更新当前卡与底部进度，不整页跳转 */
  app.querySelectorAll(".bay").forEach(card => {
    const i = Number(card.dataset.bay) || 0;
    card.onclick = e => {
      if(!isInspectPhase()) return;
      if(e.target && e.target.closest && e.target.closest("button, a, summary, input, .intel-panel")) return;
      inspectItem(i);
    };
    bindBayCard(card);
  });
  bindConfirm();
  /* 点顶部进度点：查货阶段定位到对应货卡，处置阶段切换当前大货卡 */
  app.querySelectorAll(".shelf-progress .progress-wood i").forEach((dot, i) => {
    dot.style.cursor = "pointer";
    dot.onclick = () => {
      sfxTap();
      BATCH.mobile = i;
      S.qi = i;
      save();
      if(isInspectPhase()){
        const card = app.querySelector(`.bay[data-bay="${i}"]`);
        if(card) card.scrollIntoView({ behavior:"smooth", block:"start" });
        syncIntelPanel();
        return;
      }
      route();
    };
  });
  const shelfBays = document.getElementById("shelfBays");
  const shelfDots = document.getElementById("shelfDots");
  if(shelfBays){
    const cardStep = () => {
      const card = shelfBays.querySelector(".bay");
      if(!card) return 280;
      const cs = getComputedStyle(shelfBays);
      const gap = parseFloat(cs.columnGap || cs.gap || "12") || 12;
      return card.getBoundingClientRect().width + gap;
    };
    const syncDots = () => {
      if(!shelfDots) return;
      const step = cardStep();
      const idx = Math.max(0, Math.min(shelfDots.children.length - 1, Math.round(shelfBays.scrollLeft / step)));
      [...shelfDots.children].forEach((d, i) => d.classList.toggle("on", i === idx));
    };
    const prev = document.getElementById("shelfPrev");
    const next = document.getElementById("shelfNext");
    if(prev) prev.onclick = () => { sfxTap(); shelfBays.scrollBy({ left:-cardStep(), behavior:"smooth" }); };
    if(next) next.onclick = () => { sfxTap(); shelfBays.scrollBy({ left:cardStep(), behavior:"smooth" }); };
    shelfBays.addEventListener("scroll", syncDots, { passive:true });
    if(shelfDots) [...shelfDots.children].forEach((d, i) => d.onclick = () => {
      sfxTap();
      shelfBays.scrollTo({ left:i * cardStep(), behavior:"smooth" });
    });
    syncDots();
  }
  /* v4.13 交互反馈：按钮保持原生 disabled；禁用态收不到 click，用 pointerdown/touchstart/click 兜底提示（仅小店经营） */
  if(!lesson){
    app.querySelectorAll(".act-grid").forEach(grid => {
      const hintIfLocked = e => {
        if(S.phase !== "day" || S.outcome) return;
        const btn = e.target && e.target.closest ? e.target.closest(".act") : null;
        if(btn && !btn.disabled) return;
        const i = btn ? (Number(btn.dataset.idx) || 0) : 0;
        const p = BATCH.map[i];
        if(p && p.basis) return;
        if(btn) showBasisHint(btn.closest(".bay") ? btn.closest(".bay").querySelector(".basis-row") : null);
      };
      grid.addEventListener("pointerdown", hintIfLocked, { passive: true });
      grid.addEventListener("touchstart", hintIfLocked, { passive: true });
      grid.addEventListener("click", hintIfLocked);
    });
  }
  const nextBay = document.getElementById("nextBayBtn");
  if(nextBay) nextBay.onclick = () => {
    sfxTap();
    let nxt = -1;
    for(let k = 1; k <= batchLimit(); k++){
      const j = (BATCH.mobile + k) % batchLimit();
      if(!pickDone(BATCH.map[j])){ nxt = j; break; }
    }
    if(nxt < 0) nxt = (BATCH.mobile + 1) % batchLimit();
    BATCH.mobile = nxt;
    S.qi = nxt;
    save();
    route();
  };
  bindDepthPanels(app);
  maybeGuide();
}

/* ---------- v4.13 交互反馈：未选依据点禁用的处置按钮 ---------- */
let basisHintTimer = null;
function hideBasisHint(rowArg){
  if(basisHintTimer){ clearTimeout(basisHintTimer); basisHintTimer = null; }
  const t = document.getElementById("basisHintToast");
  if(t) t.classList.remove("show");
  const rows = rowArg ? [rowArg] : [...document.querySelectorAll(".basis-row")];
  rows.forEach(r => r.classList.remove("need-basis"));
}
function showBasisHint(rowArg){
  const row = rowArg || document.getElementById("basisRow");
  let t = document.getElementById("basisHintToast");
  if(!t){
    t = document.createElement("div");
    t.id = "basisHintToast";
    t.className = "basis-hint-toast";
    t.setAttribute("role", "status");
    t.setAttribute("aria-live", "polite");
    document.body.appendChild(t);
  }
  t.textContent = "先选一个判断依据";
  if(row){
    /* 悬在依据行上方：手机上在固定操作栏之上，桌面上在处置区标题附近，都不盖住五个处置按钮 */
    const r = row.getBoundingClientRect();
    t.style.bottom = Math.max(10, Math.round(window.innerHeight - r.top + 8)) + "px";
    row.classList.add("need-basis");
  }
  t.classList.remove("show");
  void t.offsetWidth;
  t.classList.add("show");
  if(basisHintTimer) clearTimeout(basisHintTimer);
  basisHintTimer = setTimeout(() => {
    if(t) t.classList.remove("show");
    if(row) row.classList.remove("need-basis");
    basisHintTimer = null;
  }, 2400);
}

/* 顶栏上的 v4.1 入口：行情 / 今日便条 */
function bindHud(){
  const mb = document.getElementById("marketBtn");
  if(mb) mb.onclick = async () => { sfxTap(); const m = await withLazy("市场行情", () => import("./modules.js")); m.openMarket(); };
  const nb = document.getElementById("noticeBtn");
  if(nb) nb.onclick = async () => { sfxTap(); const m = await withLazy("今日小报", () => import("./modules.js")); m.openNotice(); };
}
/* 常规顶栏与课堂顶栏的按钮绑定（课堂模式不显示成就/规则/日志/行情） */
function bindGameHud(){
  const ruleBtn = document.getElementById("ruleBtn");
  if(ruleBtn) ruleBtn.onclick = openDrawer;
  const achBtn = document.getElementById("achBtn");
  if(achBtn) achBtn.onclick = () => { sfxTap(); openAchievements(); };
  const lg = document.getElementById("lessonGuideBtn");
  if(lg) lg.onclick = async () => (await withLazy("课堂说明", () => import("./lesson-guide.js"))).openLessonGuide({
    onExit: () => {
      if(!S || S.mode !== "lesson") return;
      save();
      location.href = location.pathname + "?lesson=1";
    },
    onStop: () => {
      if(!S || S.mode !== "lesson") return;
      S.lessonStopped = true;
      S.screen = "ending";
      save();
      route();
    }
  });
  bindHud();
}

function intelListHTML(st){  const rows = [];
  if(st.testing) rows.push(`<div class="assay">
    <div class="strip"><i></i></div>
    <div class="txt"><b><span class="dotpulse"></span>试纸浸入样品，显色中…</b>约 1 秒出结果</div>
  </div>`);
  if(st.test){
    const itd = curItem(), dep = DEPTH[cur().id] || {};
    /* 状态被季节事件/过夜改变后，不再展示该货平日状态的「为什么 / 怎么变成这样」，避免与真实状态矛盾 */
    const changed = !!(itd && st.test.truth !== itd.truth);
    rows.push(`<div class="intel-item ${st.last === "test" ? "flash" : ""}">
    <div class="ih">${icon("flask")} 送检回执 <span class="truth ${st.test.truth}" style="margin:0">${TRUTH_LABEL[st.test.truth]}</span></div>
    ${changed ? `` : `<div style="color:var(--c-ink-muted-paper);font-size:12px;margin-bottom:4px">${TRUTH_DESC[st.test.truth]}</div>`}
    ${esc(testReceiptText(itd, st.test))}
    <div class="dep"><b>检测方法</b>${esc(testMethod(itd, st.test.truth))}</div>
    ${!changed && dep.mech ? `<div class="dep"><b>为什么</b>${esc(dep.mech)}</div>` : ``}
    ${sourceStrip(itd)}
    ${!changed && dep.trace ? `<details class="trace"><summary>它怎么变成这样的</summary><div>${esc(dep.trace)}</div></details>` : ``}
  </div>`);
  }
  if(st.ask) rows.push(`<div class="intel-item ${st.last === "ask" ? "flash" : ""}">
    <div class="ih">${icon("phone")} 供货商说</div>“${esc(st.ask.text)}”</div>`);
  if(st.manual) rows.push(`<div class="intel-item ${st.last === "manual" ? "flash" : ""}">
    <div class="ih">${icon("book")} 手册排除到这两种</div>${st.manual.opts.map(o => "· " + esc(o)).join("<br>")}</div>`);
  if(aiIntelEnabled() && st.ai){
    const confCls = st.ai.confidence === "高" ? "high" : st.ai.confidence === "中" ? "mid" : "low";
    rows.push(`<div class="intel-item ai-intel ${st.last === "ai" ? "flash" : ""}">
    <div class="ih">${icon("spark")} AI 情报 · 可信度 <span class="ai-conf ${confCls}">${esc(st.ai.confidence)}</span><em class="ai-local-tag">本地规则 · 未调用模型</em></div>
    <div class="ai-range"><b>状态区间</b>${esc(st.ai.range)}</div>
    <div class="ai-risk"><b>风险提示（${esc(st.ai.risk)}）</b>${esc(st.ai.hint)}</div>
    <div class="ai-foot">仅给状态区间与风险提示，不替代送检，也不替你决定怎么处理。</div>
  </div>`);
  }
  if(!rows.length) return `<div class="intel-list"><div class="intel-item none">${S.mode !== "lesson" && aiIntelEnabled() ? "还没买情报。四样都能查" : "还没买情报。三样都能查"}，结果会一直留在这里。</div></div>`;
  return `<div class="intel-head"><span>情报回执</span><em>可滚动查看</em></div><div class="intel-list">${rows.join("")}</div>`;
}

/* ---------- v2.6 来源可见化：把货品的 source 文本对上 SOURCES 条目 ---------- */
function lastLogEntry(){
  return (S && Array.isArray(S.log) && S.log.length) ? S.log[S.log.length - 1] : null;
}
function nextLabel(){
  return (S.qi + 1 >= S.queue.length) ? "打烊，进入夜晚" : "下一份货";
}

function renderOutcome(o){
  const dep = DEPTH[cur().id] || {};
  const rec = lastLogEntry();
  const verdict = rec
    ? (rec.guessedRight ? { cls:"warn", t:"蒙对" } : rec.waste ? { cls:"warn", t:"好货被扔" } : rec.correct && rec.basisCorrect !== false ? { cls:"good", t:"判断站得住" } : rec.correct && rec.basisCorrect === false ? { cls:"warn", t:"蒙对" } : !rec.correct && rec.basisCorrect ? { cls:"bad", t:"依据对 · 处置偏了" } : { cls:"bad", t:"判断偏了" })
    : null;
  const pickLabel = (rec && rec.basisLabel) || o.pickBasisLabel || "";
  const pickNote = rec && typeof rec.basisCorrect === "boolean"
    ? (rec.basisCorrect ? "依据对得上" : "依据不对")
    : "";
  return `<div class="outcome">
    <div class="oc-top">
      <span class="oc-what">${esc(curItem().name)} · 第 ${S.qi + 1}/${S.queue.length} 份</span>
      ${verdict ? `<span class="oc-badge ${verdict.cls}">${verdict.t}</span>` : ``}
      ${o.fx.length ? `<div class="delta">${o.fx.map(f =>
        `<span class="${f.v > 0 ? "up" : f.d ? "wait" : "down"}">${f.k === "H" ? "健康" : f.k === "P" ? "利润" : "信任"} ${f.v > 0 ? "+" : ""}${f.v}${f.d ? " ⏳" : ""}</span>`).join("")}</div>` : ``}
    </div>
    ${o.fx.some(f => f.d) ? `<p style="font-size:12px;color:var(--amber)">⏳ 带 ⏳ 的影响不会立刻发生，会在未来某天的清晨结算。</p>` : ``}
    <p>${esc(o.text)}</p>
    ${pickLabel ? `<p class="basis basis-pick"><b>判断依据</b>${esc(pickLabel)}${pickNote ? ` · ${pickNote}` : ""}${rec && rec.guessedRight ? " · 处置对但依据不对（蒙对）" : rec && !rec.correct && rec.basisCorrect ? " · 依据对但处置不对" : ""}</p>` : ``}
    ${dep.mech ? `<div class="oc-know"><b>知识点</b><p>${esc(dep.mech)}</p></div>` : ``}
    ${depthPanelHTML(cur().id, { basis: pickLabel, action: rec ? actionLabel(rec.action) : "", verdict: verdict ? verdict.t : "" })}
    ${o.basis ? `<p class="basis"><b>依据</b>${esc(o.basis)}</p>` : ``}
    ${rec && rec.note ? `<p class="oc-note">${esc(rec.note)}</p>` : ``}
    ${sourceStrip(curItem())}
    <button class="btn dark oc-next" data-next="1">${nextLabel()}</button>
  </main>
  <div class="next-bar"><button class="btn dark" data-next="1">${nextLabel()}</button></div>`;
}

/* ---------- 早晨结算 ---------- */
function renderMorning(){
  const fx = S.morningFx;
  app.innerHTML = `
  ${hud()}
  <main class="overlay" style="position:static;flex:1">
    <div class="sheet-card">
      <h1 class="sr-only">第 ${S.day} 天 · 清晨</h1>
      <div class="kicker">第 ${S.day} 天 · 清晨</div>
      <h2>${S.day === 1 ? "开张第一天" : "开门之前"}</h2>
      ${fx.length ? `
        <p>${fx.some(e => e.seasonEv) ? curSeason().name + "有动静——" : fx.some(e => e.regularEv) ? "街坊今天也来帮忙了——" : fx.some(e => e.inspectEv) ? "监管部门来了——" : "前几天埋下的账，今天找上门了："}</p>
        <div class="fx-list">${fx.map(e => `
          <div>${e.seasonEv
            ? `<span class="tag" style="background:${SEASON_COLOR[S.season] || '#D9AE4A'}20;color:${SEASON_COLOR[S.season] || '#D9AE4A'};border:1px solid ${SEASON_COLOR[S.season] || '#D9AE4A'}40">${SEASONS[S.season].name}事件</span>`
            : e.regularEv
              ? `<span class="tag" style="background:#E8F0EA;color:#2E6B4F;border:1px solid #2E6B4F40">熟客</span>`
              : e.inspectEv
                ? `<span class="tag" style="background:#FAE9E5;color:#C4482F;border:1px solid #C4482F40">监管</span>`
                : e.supplierEv
                  ? `<span class="tag" style="background:#FBF1DE;color:#B9822C;border:1px solid #B9822C40">今日供货商</span>`
                  : e.shareEv
                    ? `<span class="tag" style="background:#E8EFF5;color:#4A7BA6;border:1px solid #4A7BA640">分享</span>`
                  : e.priceEv
                    ? `<span class="tag" style="background:#E8EFF5;color:#4A7BA6;border:1px solid #4A7BA640">菜价</span>`
                    : `<span class="tag bad">${[
                      e.h ? `健康 ${e.h}` : "",
                      e.t ? `信任 ${e.t}` : "",
                      e.p ? `利润 ${e.p}` : ""
                    ].filter(Boolean).join(" · ")}</span>`}<span>${esc(e.text)}</span></div>`).join("")}
        </div>`
      : `<p>${["货已经在门口了。今天也是三份。","夜里没什么事。你开门、开灯，把菜摆上摊。","早市的老人已经等在门口了。","今天到货的时候，你多看了一眼来路。"][(S.day - 1) % 4]}</p>`}
      ${S.day in RULES_DAILY ? `<p style="background:var(--amber-soft);border-radius:12px;padding:11px 13px;font-size:13px">📖 手册新增一条：<b>${esc(RULES_DAILY[S.day])}</b></p>` : ``}
      <button class="btn" id="openShopBtn">开门迎客</button>
    </div>
  </main>`;
  bindGameHud();
  document.getElementById("openShopBtn").onclick = () => { sfxDoor(); S.phase = "day"; save(); route(); };
}

/* ---------- v4.28 今日账本 · 收摊复盘（替代原夜晚页） ---------- */
function verdictForRec(rec){
  if(!rec) return { cls:"warn", t:"已记录" };
  if(rec.guessedRight) return { cls:"warn", t:"蒙对" };
  if(rec.waste) return { cls:"warn", t:"好货被扔" };
  if(rec.correct && rec.basisCorrect !== false) return { cls:"good", t:"判断站得住" };
  if(rec.correct && rec.basisCorrect === false) return { cls:"warn", t:"蒙对" };
  if(!rec.correct && rec.basisCorrect) return { cls:"bad", t:"依据对 · 处置偏了" };
  return { cls:"bad", t:"判断偏了" };
}
function ledgerStamp(rec){
  if(rec.correct) return { cls:"green", label:"处置妥当" };
  if(rec.waste) return { cls:"red", label:"误判可悟" };
  if(rec.truth === "toxin" || rec.truth === "lethal" || rec.truth === "microbe") return { cls:"red warn", label:"别吃错" };
  return { cls:"red", label:"误判可悟" };
}
function itemForRec(rec){
  const key = Object.keys(ITEMS).find(k => ITEMS[k].name === rec.id) || rec.id;
  return { key, item:ITEMS[key] || { scene:"apple1", name:rec.id, agent:rec.agent || "", source:rec.source || "" } };
}
function flowDesc(rec){
  const { key, item } = itemForRec(rec);
  const dep = DEPTH[key] || {};
  if(dep.mech) return dep.mech;
  return TRUTH_DESC[rec.truth] || rec.note || "已记录这次处置。";
}
function flowRowHTML(rec, opts){
  const lesson = !!(opts && opts.lesson);
  const { key, item } = itemForRec(rec);
  const verdict = verdictForRec(rec);
  const stamp = ledgerStamp(rec);
  const pickLabel = lesson ? "" : (rec.basisLabel || "");
  const pickNote = typeof rec.basisCorrect === "boolean" ? (rec.basisCorrect ? "依据对得上" : "依据不对") : "";
  const d = rec.delta || {};
  const pTxt = typeof d.p === "number" ? d.p : 0;
  const deltaTxt = (rec.action === "discard" || rec.action === "ret")
    ? `记入损耗 ${pTxt} 元`
    : (rec.action === "sell" || rec.action === "process")
      ? `利润 ${pTxt >= 0 ? "+" : ""}${pTxt} 元`
      : "留到明天再判断";
  const actionTxt = {sell:"卖掉",process:"加工出售",discard:"扔掉",ret:"退货",keep:"先放着"}[rec.action] || actionLabel(rec.action);
  return `<article class="flow-row" data-flow-idx="${rec.idx || 1}">
    <div class="flow-top">
      <div class="flow-ic" aria-hidden="true">${itemSVG(key, { label:rec.id })}</div>
      <div class="flow-main">
        <h3>${esc(rec.id)}</h3>
        <div class="flow-act${rec.correct ? " ok" : ""}">你的处置：<b>${esc(actionTxt)}</b> · ${esc(deltaTxt)}</div>
      </div>
      <div class="row-stamp ${stamp.cls}">${stamp.label}</div>
    </div>
    <p class="flow-desc">${esc(flowDesc(rec))}</p>
    <div class="flow-meta flow-outcome outcome">
      <span class="oc-badge ${verdict.cls}">${verdict.t}</span>
      ${pickLabel ? `<span class="basis basis-pick chip ${rec.basisCorrect === false ? "bad" : rec.basisCorrect === true ? "good" : "warn"}"><b>判断依据</b>「${esc(pickLabel)}」${pickNote ? ` · ${pickNote}` : ""}${rec.guessedRight ? " · 蒙对" : rec.correct === false && rec.basisCorrect ? " · 依据对但处置不对" : ""}</span>` : ``}
      <p class="flow-result">${esc(rec.result || "")}</p>
    </div>
  </article>`;
}
function nextDayPreview(){
  if(S.day >= 7) return "第七天已经打烊，收好账本，去看看这七天的结局。";
  const nextIds = (S.days && S.days[S.day]) || [];
  const names = nextIds.slice(0, 3).map(id => (ITEMS[id] && ITEMS[id].name) || id).filter(Boolean);
  const carried = S.carried.length;
  return `${names.length ? "明天到货：" + names.join("、") : "明天还有新货到摊"}${carried ? `；后仓还有 ${carried} 份隔夜货` : ""}。明天见。`;
}

async function renderNight(){
  const n = S.night || { title:"", paras:[], fx:[] };
  const lesson = S.mode === "lesson";
  const dayImp = buildDayImpact(S.day, S.log, S.ledger);
  const quote = SIGNOFF[(Math.max(1, S.day) - 1) % SIGNOFF.length];
  const { aiDayReviewHTML, bindDayReview, hydrateDayReview } = await import("./manager.js");
  const { closePoster, makeResultCard, posterError } = await import("./posters.js");
  if(document.querySelector(".poster-panel")) closePoster();
  const logs = (S.log || []).filter(x => x && x.day === S.day);
  const total = logs.length;
  const good = logs.filter(x => x.correct).length;
  const reflect = total - good;
  const g = gallery();
  const gKeys = Object.keys(ENDINGS);
  const lit = gKeys.filter(k => g[k]).length;
  const pct = Math.round(lit / Math.max(1, gKeys.length) * 100);
  const delta = S.lastDelta || {};
  const deltaHTML = ["H","P","T"].map(k => {
    const v = delta[k];
    if(!v) return "";
    const label = k === "H" ? "健康" : k === "P" ? "利润" : "信任";
    return `<span class="ledger-delta-chip"><em>${label}</em><b class="float-delta ${v > 0 ? "up" : "down"}">${v > 0 ? "+" : ""}${v}</b></span>`;
  }).join("");
  const knowRows = logs.map((rec, i) => {
    const { key, item: it } = itemForRec(rec);
    const dep = DEPTH[key] || {};
    const agent = rec.agent || it.agent || "";
    const mech = dep.mech || TRUTH_DESC[rec.truth] || rec.result || "已记录这次处置。";
    const point = agent && agent !== "—" ? `${agent}：${mech}` : mech;
    return `<li data-src-idx="${i}">
      <b>${esc(rec.id)}</b>
      <div>
        <p>${esc(point)}</p>
        <small>出处：${esc(rec.source || it.source || "暂无专项权威来源")}</small>
      </div>
    </li>`;
  }).join("");
  const wasteCnt = logs.filter(x => x.waste).length;
  const wrongCnt = logs.filter(x => !x.correct && !x.waste).length;
  const briefTail = [wasteCnt ? `误扔好货 ${wasteCnt} 件` : "", wrongCnt ? `处置偏了 ${wrongCnt} 件` : ""].filter(Boolean).join("，");
  const briefHTML = logs.length ? `<div class="flow-brief">
    <span class="hand-kicker">一笔小结</span>
    <p>${total} 笔里 <b>${good} 笔妥当、${reflect} 笔要复盘</b>${briefTail ? `：${briefTail}` : ""}。为什么错、亏在哪、明天怎么改，都在中栏摊开了。</p>
  </div>` : "";
  const resultDockHTML = lesson ? "" : `<section class="ledger-block ledger-result-block" data-block="result" aria-label="结果卡">
    <div class="result-dock" id="resultDock">
      <button class="btn ghost result-card-btn" id="resultCardBtn" type="button">${icon("file")} 生成结果卡 · PNG</button>
      <span class="result-card-note">1080×1350 竖版 · 今天的判断准确率、判错清单与一条复盘建议，可直接保存</span>
      <div class="poster-panel" id="posterPreview" hidden></div>
    </div>
  </section>`;
  app.innerHTML = `
  <main class="ledger-page v428-ledger">
    <h1 class="sr-only">第 ${S.day} 天 · 日终结算 · 今日账本 · 收摊复盘</h1>
    <header class="topbar ledger-topbar">
      <div class="brand">校园食品安全公益课 · 七日菜店</div>
      <div class="top-right">
        <span class="ver">${esc(VERSION)}</span>
        <button class="paper-btn ledger-quit" id="quitBtn" type="button" aria-label="暂存并回到首页">回首页</button>
      </div>
    </header>
    <section class="ledger-bar" aria-label="今日账本 · 收摊复盘">
      <div class="bar-left">
        <span class="bar-kicker">第 ${S.day} 天 · 日终结算票</span>
        <h1>今日账本 <em>·</em> 收摊复盘</h1>
        <div class="bar-sub">${lesson ? "每一笔处置都记下了去向，错在哪一步，现在就拆明白" : "每一笔处置都记下了依据和去处，错在哪一步，现在就拆明白"}${deltaHTML ? `<span class="ledger-delta">${deltaHTML}</span>` : ""}</div>
      </div>
      <div class="bar-tickets" aria-label="今日处置 ${total} 件，处置妥当 ${good} 件，需要复盘 ${reflect} 件">
        <div class="bar-ticket"><small>今日处置</small><b>${total}<span>件</span></b></div>
        <div class="bar-ticket"><small>处置妥当</small><b>${good}<span>件</span></b></div>
        <div class="bar-ticket"><small>需要复盘</small><b>${reflect}<span>件</span></b></div>
      </div>
    </section>
    <div class="ledger-main v4310-ledger-main">
      <section class="sheet ledger-sheet ledger-flow-sheet" aria-label="今日 ${total} 笔处理流水">
        <div class="sheet-head">
          <div>
            <span class="hand-kicker">今日流水</span>
            <h2>今日 ${total} 笔处置流水</h2>
          </div>
          <span class="sheet-note">结论直接可见 · 知识点见中栏</span>
        </div>
        <div class="flow-list">
          ${logs.length ? logs.map(rec => flowRowHTML(rec, { lesson })).join("") : `<p class="flow-empty">今天没有处理记录。</p>`}
        </div>
        ${briefHTML}
        <div class="sheet-actions">
          <button class="paper-btn" id="printLedgerBtn" type="button">打印今日结账簿</button>
          <a class="paper-btn" id="daySourcesBtn" href="#dayKnowledge">查看 ${total} 条科普依据 ↓</a>
        </div>
      </section>
      <section class="sheet ledger-mid-sheet" aria-label="今晚复盘">
        <div class="sheet-head">
          <div>
            <span class="hand-kicker">日终复盘</span>
            <h2>今晚这一摊，拆明白</h2>
          </div>
          <span class="sheet-note">不用逐条点开 · 直接读完</span>
        </div>
        <div class="ledger-mid-scroll review-stack">
          <section class="ledger-block night-narrative rv-card night-card" data-block="narrative" aria-label="夜晚叙事">
            <div class="rv-label"><span class="k">夜晚叙事</span><span class="d">第 ${S.day} 天 · 夜</span></div>
            <h3>${esc(n.title)}</h3>
            ${n.paras.map((p, i) => `<p class="nline">${esc(p)}</p>`).join("")}
            ${n.fx.length ? `<div class="fx-list">${n.fx.map(f => `<div><span class="tag ${f.bad ? "bad" : "good"}">${esc(f.t)}</span><span>${f.bad ? "这件事，街坊会记很久。" : "有人替你说了一句好话。"}</span></div>`).join("")}</div>` : ``}
            <div class="night-ledger">
              <div><small>卖出</small><b>${S.ledger.sold}</b></div>
              <div><small>丢弃 / 退回</small><b>${S.ledger.dumped}</b></div>
              <div><small>情报支出</small><b>${S.ledger.intelSpent} 元</b></div>
            </div>
          </section>
          <div class="ledger-review">
            ${aiDayReviewHTML(buildDayReview(S.day, S.log, S.ledger, lesson ? { lesson:true } : null), null, lesson)}
            ${impactBillHTML(dayImp, "day")}
          </div>
          <section class="ledger-block ledger-knowledge rv-card know-card" id="dayKnowledge" data-block="knowledge" aria-label="今日知识点">
            <div class="rv-label"><span class="k">今日知识点</span><span class="d">${total} 条 · 都带出处</span></div>
            <ul class="know-list" id="daySourcesPanel">
              ${knowRows || `<li class="flow-empty">今天没有可列出的知识点。</li>`}
            </ul>
          </section>
          ${resultDockHTML}
        </div>
      </section>
      <section class="sheet atlas-sheet" aria-label="七日结局图鉴">
        <div class="sheet-head">
          <div>
            <span class="hand-kicker">结局收集</span>
            <h2>七日结局图鉴</h2>
          </div>
          <span class="sheet-note">多周目收集</span>
        </div>
        <div class="atlas-stat">
          <span class="pre">已点亮</span><b>${lit}</b><span class="of">/ ${gKeys.length} 种结局</span>
          <span class="hint">每一局选择都会改写结局</span>
        </div>
        <div class="atlas-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
        <div class="atlas-grid" aria-label="${gKeys.length} 个结局：${lit} 个已点亮，${gKeys.length - lit} 个未解锁">
          ${gKeys.map(k => g[k]
            ? `<div class="atlas-cell lit">${esc(ENDINGS[k].title)}</div>`
            : `<div class="atlas-cell locked"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><span>未解锁</span></div>`).join("")}
        </div>
        <div class="tomorrow">
          <span class="tomorrow-label">明日预告 · 第 ${Math.min(8, S.day + 1)} 天</span>
          <p>${esc(nextDayPreview())}</p>
        </div>
        <div class="atlas-actions">
          <button class="primary-btn" id="nightBtn" type="button">${S.day >= 7 ? "收好账本 · 看看这七天的结局 →" : `收好账本 · 进入第 ${S.day + 1} 天 →`}</button>
          <button class="secondary-btn" id="restTodayBtn" type="button">今天先玩到这里（本机已存档）</button>
        </div>
        <div class="night-quote"><span>今日一句</span><p>${esc(quote)}</p></div>
      </section>
    </div>
    <footer class="footer">本作品为科普演示，不构成食品安全或医疗建议。具体判断请以权威标准与专业机构意见为准。</footer>
  </main>`;
  sfxNight();
  bindImpactCopy(dayImp, "day");
  bindDayReview();
  /* 课堂模式只用本地规则复盘，不请求 /api/review、不请求 AI */
  if(!lesson) hydrateDayReview(S, buildDayReview(S.day, S.log, S.ledger));
  const rc = document.getElementById("resultCardBtn");
  if(rc) rc.onclick = () => {
    try{ if(makeResultCard("day") === false) posterError("result", "今天还没有判断记录，先做完一份货再生成结果卡。"); }
    catch(err){ posterError("result"); }
  };
  const printBtn = document.getElementById("printLedgerBtn");
  if(printBtn) printBtn.onclick = () => { sfxTap(); printPage(); };
  const srcBtn = document.getElementById("daySourcesBtn");
  if(srcBtn) srcBtn.onclick = e => {
    e.preventDefault();
    sfxTap();
    const target = document.getElementById("dayKnowledge");
    if(target) target.scrollIntoView({ behavior:"smooth", block:"start" });
  };
  const rest = document.getElementById("restTodayBtn");
  if(rest) rest.onclick = () => { sfxTap(); save(); setS(null); route(); };
  const quit = document.getElementById("quitBtn");
  if(quit) quit.onclick = () => { sfxTap(); save(); setS(null); route(); };
  document.getElementById("nightBtn").onclick = () => { sfxTap(); nextDay(); route(); };
}

/* ---------- 手册抽屉 ---------- */
function renderReplay(i){
  const st = REPLAY.steps[i];
  app.innerHTML = `
  <div class="overlay">
    <div class="sheet-card">
      <div class="kicker">${esc(REPLAY.title)}</div>
      <h2 style="font-size:18px">${esc(REPLAY.sub)}</h2>
      <div class="rep-art">${sceneSVG(st.art)}</div>
      <div class="rep-dots">${REPLAY.steps.map((_, j) => `<i class="${j <= i ? "on" : ""}"></i>`).join("")}</div>
      <p>${esc(st.text)}</p>
      <button class="btn ${i >= REPLAY.steps.length - 1 ? "dark" : ""}" id="repNext">
        ${i >= REPLAY.steps.length - 1 ? "看完了" : "然后 →"}</button>
    </div>
  </div>`;
  document.getElementById("repNext").onclick = async () => {
    sfxTap();
    if(i >= REPLAY.steps.length - 1){
      const { renderEnding } = await import("./ending.js");
      renderEnding();
    }else renderReplay(i + 1);
  };
}

/* ---------- 路由 ---------- */

export { renderGame, intelListHTML, renderOutcome, renderMorning, renderNight, renderReplay };
