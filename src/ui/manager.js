/* v4.5.2 AI 店长界面：首页入口 + 对局内「问店长」+ 日终复盘
   全程只用本地规则与本地检索：不调用 api.coach / aiStatus，不发起任何网络请求。 */
import { curItem, getIntel, readSave } from "../game/session.js";
import { itemFacts, managerBriefing, managerReply } from "../game/manager.js";
import { S } from "../game/state.js";
import { getRaw, removeKey, setRaw } from "../services/storage.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers, openSources, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";

const HIDE_KEY = "qcr_ai_entry_hidden";

function aiEntryHidden(){
  try{ return getRaw(HIDE_KEY) === "1"; }catch(e){ return false; }
}
function setAiEntryHidden(v){
  try{ if(v) setRaw(HIDE_KEY, "1"); else removeKey(HIDE_KEY); }catch(e){}
}

function citeHTML(c){
  return `<button class="coach-cite" data-src="${c.sourceIndex}" title="打开这条依据">
    <span class="coach-cite-id">${esc(c.id)}</span>
    <span class="coach-cite-tx"><b>${esc(c.title)}</b><em>“${esc(c.quote)}”</em></span>
    <span class="coach-cite-go">${icon("sources")}</span>
  </button>`;
}

function answerHTML(r){
  return `<div class="coach-ans ${r.refused ? "refuse" : ""}">
    <div class="coach-ans-top">
      <span class="m-tag">${r.refused ? "边界说明" : "店长回答"}</span>
      <em>本地规则 · 零联网</em>
    </div>
    <p class="coach-ans-text">${esc(r.answer)}</p>
    ${r.citations && r.citations.length
      ? `<div class="coach-cites">${r.citations.map(citeHTML).join("")}</div>`
      : ``}
    ${r.followUp ? `<p class="coach-follow"><span>可以接着问</span>${esc(r.followUp)}</p>` : ``}
  </div>`;
}

function shell(title, sub, body, cls){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer ${cls || ""}">
    <h2>${esc(title)}</h2>
    <p class="sub">${sub}</p>
    <div class="mod-body">${body}</div>
    <p class="disclaimer">AI 店长是内置的本地规则与检索助手：不联网、不调用模型；只说明局面、外观与已知信息、可核查依据，不替你选处置，也不判断能不能吃，不构成食品安全建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  return wrap;
}

function scrollToAns(){
  setTimeout(() => {
    const el = document.querySelector(".manager-drawer .coach-ans");
    if(el && el.scrollIntoView) el.scrollIntoView({ block:"nearest" });
  }, 40);
}

/* ================================================================
   首页 / 对局内 打开店长
================================================================ */
function openManager(ctx){
  sfxPage();
  const fromGame = !!(ctx && ctx.from === "game" && S && S.screen === "game");
  const state = fromGame ? S : readSave();
  const log = (state && Array.isArray(state.log)) ? state.log : [];
  const item = fromGame ? curItem() : null;
  const st = fromGame ? getIntel() : null;
  const facts = fromGame ? itemFacts(item, st) : null;
  const b = managerBriefing(state);

  const head = facts ? `
    <div class="coach-head manager-head">
      <div class="coach-head-top"><span class="m-tag">当前这份货</span><b>${esc(facts.name)}</b><span class="ai-badge on"><i></i>本地规则 · 零联网</span></div>
      <p class="mgr-prompt">${esc(facts.prompt)}</p>
      <div class="mgr-chips">${facts.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
      <p class="mgr-note">已买情报：${facts.intel.length ? esc(facts.intel.join("、")) : "还没买"}。店长只复述页面可见信息，不揭晓隐藏状态，也不替你选处置。</p>
    </div>` : `
    <div class="coach-head manager-head">
      <div class="coach-head-top"><span class="m-tag">当前局面</span><b>${esc(b.headline)}</b><span class="ai-badge on"><i></i>本地规则 · 零联网</span></div>
      <p class="coach-sum">${esc(b.lines[0] || "")}</p>
      <ul class="mgr-lines">${b.lines.slice(1).map(l => `<li>${esc(l)}</li>`).join("")}</ul>
    </div>`;

  const presets = fromGame
    ? ["这件货有哪些可见信息？", "送检、问供货商、翻手册分别能确认什么？", "这几类风险有什么区别？", "当前局面怎么样？"]
    : ["现在局面怎么样？", "本局我错在哪类货上？", "送检和翻手册分别能确认什么？", "怎么开始一局？"];

  const body = `<div id="mgrBody">
    ${head}
    <h3 class="m-h">${icon("search")} 问店长</h3>
    <div class="coach-ask">
      <input id="mgrQ" maxlength="200" placeholder="只说明局面与依据，不替你选处置…" aria-label="向 AI 店长提问">
      <button class="btn coach-send" id="mgrAsk" type="button">${icon("spark")} 问店长</button>
    </div>
    <div class="coach-presets">${presets.map(p => `<button class="cm-chip mgr-preset" type="button" data-q="${esc(p)}">${esc(p)}</button>`).join("")}</div>
    <div id="mgrAns"></div>
    <div class="mgr-hide-row">
      <button class="btn ghost mgr-hide-btn" id="mgrHideBtn" type="button">${aiEntryHidden() ? "恢复 AI 店长入口" : "隐藏 AI 店长入口"}</button>
      <span class="mgr-hide-tip">可随时在「菜单 → 设置 → AI 店长入口」恢复；隐藏不影响游戏主流程与日终复盘。</span>
    </div>
  </div>`;

  const wrap = shell("AI 店长",
    "只说明当前局面、外观与已知信息、可核查依据；不下「能不能吃」的结论，不暗示最优处置。",
    body, "mod-drawer coach-drawer manager-drawer");
  const ans = wrap.querySelector("#mgrAns");
  const bodyEl = wrap.querySelector("#mgrBody");
  const input = wrap.querySelector("#mgrQ");

  bodyEl.addEventListener("click", e => {
    const c = e.target && e.target.closest ? e.target.closest(".coach-cite") : null;
    if(c){
      closeAllDrawers();
      openSources(parseInt(c.dataset.src, 10));
    }
  });

  function ask(question){
    const q = String(question == null ? (input || {}).value : question).trim();
    if(!q){ ans.innerHTML = `<p class="coach-note">先写一个问题，或点上面的示例。</p>`; return; }
    sfxTap();
    const r = managerReply(q, { state, log, item, st });
    ans.innerHTML = answerHTML(r);
    scrollToAns();
  }

  wrap.querySelector("#mgrAsk").onclick = () => ask();
  if(input) input.addEventListener("keydown", e => {
    if(e.key === "Enter"){ e.preventDefault(); ask(); }
  });
  wrap.querySelectorAll(".mgr-preset").forEach(btn => {
    btn.onclick = () => {
      if(input) input.value = btn.dataset.q;
      ask(btn.dataset.q);
    };
  });
  const hideBtn = wrap.querySelector("#mgrHideBtn");
  if(hideBtn) hideBtn.onclick = () => {
    sfxTap();
    setAiEntryHidden(!aiEntryHidden());
    closeAllDrawers();
    document.dispatchEvent(new CustomEvent("qcr:ai-visibility"));
  };
}

/* ================================================================
   日终复盘（夜晚结算页）：按当日真实 log / ledger 生成，可跳过
================================================================ */
function aiDayReviewHTML(rv){
  if(!rv) return "";
  const mistakes = rv.mistakes.length
    ? `<ul class="ai-rv-list">${rv.mistakes.map(m => `<li>
        <b>${esc(m.name)}</b><span>${esc(m.actionLabel)} → ${esc(m.truthLabel)}${m.waste ? " · 误扔" : ""}</span><em>${esc(m.deltaText)}</em>
      </li>`).join("")}</ul>`
    : `<p class="ai-rv-empty">${rv.total ? "今天没有误判。" : "今天没有判断记录。"}</p>`;
  const loss = `${rv.lossItems.length ? `<ul class="ai-rv-list">${rv.lossItems.map(x => `<li>
      <b>${esc(x.name)}</b><span>${esc(x.actionLabel)}</span><em>${esc(x.deltaText)}</em>
    </li>`).join("")}</ul>` : ""}
    <p class="ai-rv-ledger">${esc(rv.ledgerText)}</p>`;
  return `<section class="ai-review" id="dayReview" aria-label="AI 店长日终复盘">
    <div class="ai-review-head">
      <span class="m-tag">${icon("spark")} AI 店长 · 日终复盘</span>
      <em>本地规则 · 不联网</em>
      <button class="ai-review-skip" id="skipDayReview" type="button">跳过复盘</button>
    </div>
    <div class="ai-review-body">
      <p class="ai-review-sum">${esc(rv.summary)}</p>
      <div class="ai-rv-grid">
        <div><b>误判哪些货</b>${mistakes}</div>
        <div><b>亏在哪</b>${loss}</div>
        <div><b>明天建议</b><p>${esc(rv.tomorrow)}</p></div>
      </div>
    </div>
  </section>`;
}

function bindDayReview(){
  const btn = document.getElementById("skipDayReview");
  if(!btn) return;
  btn.onclick = () => {
    sfxTap();
    const card = document.getElementById("dayReview");
    if(card){
      card.classList.add("skipped");
      const body = card.querySelector(".ai-review-body");
      if(body) body.hidden = true;
    }
    btn.textContent = "已跳过";
    btn.disabled = true;
  };
}

export { aiEntryHidden, setAiEntryHidden, openManager, aiDayReviewHTML, bindDayReview };
