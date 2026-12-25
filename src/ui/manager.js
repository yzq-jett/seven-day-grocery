/* v4.6 AI 店长界面：首页入口 + 对局内「问店长」+ 日终复盘
   - 默认本地规则与本地检索（与 v4.5.2 完全一致）；
   - /api/ai/status 报告 chat / manager 可用时，问店长请求 /api/manager；
   - 模型不可用、超时、500、429 或越界时回退本地，并提示「AI 暂不可用，已回退本地检索。」；
   - 日终复盘在模型可用时请求 /api/review，按「当天 + 局面」缓存，同局面不重复请求。 */
import { curItem, getIntel, readSave } from "../game/session.js";
import { itemFacts, managerBriefing, managerReply, managerContext, reviewContext } from "../game/manager.js";
import { S } from "../game/state.js";
import { api, aiStatus } from "../services/api.js";
import { aiUsageHTML, getAiStatus } from "../services/ai-usage.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { aiEntryHidden, setAiEntryHidden } from "../services/ai-entry-settings.js";
import { closeAllDrawers, openSources, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";
import { itemSVG, itemIdByName } from "./scenes.js";

const AI_FALLBACK_NOTE = "AI 暂不可用，已回退本地检索。";
const AI_REVIEW_FALLBACK_NOTE = "AI 暂不可用，已回退本地复盘。";

function citeHTML(c){
  return `<button class="coach-cite" data-src="${c.sourceIndex}" title="打开这条依据">
    <span class="coach-cite-id">${esc(c.id)}</span>
    <span class="coach-cite-tx"><b>${esc(c.title)}</b><em>“${esc(c.quote)}”</em></span>
    <span class="coach-cite-go">${icon("sources")}</span>
  </button>`;
}

function answerHTML(r, via, note){
  return `<div class="coach-ans ${r.refused ? "refuse" : ""}">
    <div class="coach-ans-top">
      <span class="m-tag">${r.refused ? "边界说明" : "店长回答"}</span>
      <em>${esc(via || "本地规则 · 零联网")}</em>
    </div>
    <p class="coach-ans-text">${esc(r.answer)}</p>
    ${r.citations && r.citations.length
      ? `<div class="coach-cites">${r.citations.map(citeHTML).join("")}</div>`
      : ``}
    ${r.followUp ? `<p class="coach-follow"><span>可以接着问</span>${esc(r.followUp)}</p>` : ``}
    ${note ? `<p class="coach-note">${esc(note)}</p>` : ``}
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
    <p class="disclaimer" id="mgrDisclaimer">AI 店长是内置的本地规则与检索助手：不联网、不调用模型；只说明局面、外观与已知信息、可核查依据，不替你选处置，也不判断能不能吃，不构成食品安全建议。</p>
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

function runIdOf(state){
  if(state && state.runId) return state.runId;
  if(state && state.mode === "daily") return "daily-" + (state.dateKey || "");
  return "home";
}

function refreshManagerUsage(wrap){
  if(!wrap) return;
  const slot = wrap.querySelector("#mgrUsage");
  if(slot) slot.innerHTML = aiUsageHTML(getAiStatus());
}

function markManagerAI(wrap, st){
  if(!wrap || !st || !st.chat) return;
  const badge = wrap.querySelector(".mgr-badge");
  if(badge){
    badge.className = "ai-badge on mgr-badge";
    badge.innerHTML = `<i></i>本地规则 + AI 增强${st.model ? " · " + esc(st.model) : ""}`;
  }
  const disc = wrap.querySelector("#mgrDisclaimer");
  if(disc){
    const cacheNote = st.cachePersistent === false
      ? "当前未配置外部 REST KV：AI 缓存只在本进程内存中，服务重启即失效。"
      : "AI 缓存按「当天 + 局面摘要 + 归一化问题」写入外部 REST KV，命中不重复调用模型。";
    disc.textContent = "AI 店长在服务端配置模型时，会把当前页面可见局面（天数、货品可见描述、三条情报状态、已做处置与流水、余额）交给模型；不发送隐藏状态、结局表或成就条件。店长不替你选处置，也不判断能不能吃，不构成食品安全建议。" + cacheNote;
  }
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
      <div class="coach-head-top"><span class="m-tag">当前这份货</span><b>${esc(facts.name)}</b><span class="ai-badge on mgr-badge"><i></i>本地规则 · 零联网</span></div>
      <p class="mgr-prompt">${esc(facts.prompt)}</p>
      <div class="mgr-chips">${facts.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
      <p class="mgr-note">已买情报：${facts.intel.length ? esc(facts.intel.join("、")) : "还没买"}。店长只复述页面可见信息，不揭晓隐藏状态，也不替你选处置。</p>
    </div>` : `
    <div class="coach-head manager-head">
      <div class="coach-head-top"><span class="m-tag">当前局面</span><b>${esc(b.headline)}</b><span class="ai-badge on mgr-badge"><i></i>本地规则 · 零联网</span></div>
      <p class="coach-sum">${esc(b.lines[0] || "")}</p>
      <ul class="mgr-lines">${b.lines.slice(1).map(l => `<li>${esc(l)}</li>`).join("")}</ul>
    </div>`;

  const presets = fromGame
    ? ["这件货有哪些可见信息？", "送检、问供货商、翻手册分别能确认什么？", "这几类风险有什么区别？", "当前局面怎么样？"]
    : ["现在局面怎么样？", "本局我错在哪类货上？", "送检和翻手册分别能确认什么？", "怎么开始一局？"];

  const body = `<div id="mgrBody">
    ${head}
    <div id="mgrUsage" class="ai-usage-slot">${aiUsageHTML(getAiStatus())}</div>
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
  let mode = null;
  let busy = false;

  bodyEl.addEventListener("click", e => {
    const c = e.target && e.target.closest ? e.target.closest(".coach-cite") : null;
    if(c){
      closeAllDrawers();
      openSources(parseInt(c.dataset.src, 10));
    }
  });

  async function ask(question){
    if(busy) return;
    const q = String(question == null ? (input || {}).value : question).trim();
    if(!q){ ans.innerHTML = `<p class="coach-note">先写一个问题，或点上面的示例。</p>`; return; }
    busy = true;
    sfxTap();
    const local = managerReply(q, { state, log, item, st });
    ans.innerHTML = answerHTML(local, "本地规则 · 零联网");
    scrollToAns();
    try{
      const ai = mode || await aiStatus();
      mode = ai;
      if(!ai || !ai.chat){ busy = false; return; }
      ans.innerHTML = answerHTML(local, "本地规则 · 零联网", "正在请求 AI 增强…");
      const context = managerContext(state, item, st);
      const res = await api.manager(q, context, { runId:runIdOf(state), day:context.day });
      if(res && res.mode === "ai"){
        const notes = [];
        if(res.cached) notes.push("缓存命中：本次未重复调用模型。");
        if(res.rejected) notes.push(`已丢弃 ${res.rejected} 条不可信引用。`);
        if(res.cachePersistent === false) notes.push("当前未配置 REST KV：缓存仅进程内存，服务重启即失效。");
        ans.innerHTML = answerHTML({
          answer:res.answer, citations:res.citations || [], followUp:res.followUp, refused:false
        }, res.cached ? "AI 增强 · 缓存命中" : "AI 增强", notes.join(" "));
      }else if(res && res.mode === "guard"){
        ans.innerHTML = answerHTML(res, "本地规则 · 安全护栏");
      }else{
        ans.innerHTML = answerHTML(local, "本地规则 · 零联网", "AI 没有给出可用依据，已回退本地规则。");
      }
    }catch(e){
      const note = e && e.code === "session_limit"
        ? "本次会话 AI 调用已达上限，" + AI_FALLBACK_NOTE
        : e && e.status === 429
          ? "本局或今天问店长次数已达上限，" + AI_FALLBACK_NOTE
          : AI_FALLBACK_NOTE;
      ans.innerHTML = answerHTML(local, "本地规则 · 零联网", note);
    }finally{
      busy = false;
      refreshManagerUsage(wrap);
      scrollToAns();
    }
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

  /* 只有服务端确实配置了模型时才切换徽标；未配置 / 不可达保持 v4.5.2 界面 */
  aiStatus().then(st => {
    mode = st;
    markManagerAI(wrap, st);
    refreshManagerUsage(wrap);
  }).catch(() => {});
}

/* ================================================================
   日终复盘（夜晚结算页）：按当日真实 log / ledger 生成，可跳过
   模型可用时请求 /api/review，按「当天 + 局面」缓存，不重复请求
================================================================ */
const reviewCache = new Map();
const reviewDayUsed = new Set();

function reviewKeyFor(state, day, ctx){
  return `${runIdOf(state)}|${day}|${JSON.stringify(ctx)}`;
}

function aiDayReviewHTML(rv, ai, lesson){
  if(!rv) return "";
  const isAI = !!(ai && ai.mode === "ai");
  const summary = isAI && ai.summary ? ai.summary : rv.summary;
  const tomorrow = isAI && ai.tomorrow ? ai.tomorrow : rv.tomorrow;
  const mistakes = rv.mistakes.length
    ? `<ul class="ai-rv-list">${rv.mistakes.map(m => `<li>
        <i class="ai-rv-art" aria-hidden="true">${itemSVG(itemIdByName(m.name), { label:m.name })}</i><b>${esc(m.name)}</b><span>${esc(m.actionLabel)} → ${esc(m.truthLabel)}${m.waste ? " · 误扔" : ""}${m.overnightDir ? ` · 过夜：${esc(m.overnightDir)}` : ""}</span><em>${esc(m.deltaText)}</em>
      </li>`).join("")}</ul>`
    : `<p class="ai-rv-empty">${rv.total ? "今天没有误判。" : "今天没有判断记录。"}</p>`;
  const loss = `${rv.lossItems.length ? `<ul class="ai-rv-list">${rv.lossItems.map(x => `<li>
      <i class="ai-rv-art" aria-hidden="true">${itemSVG(itemIdByName(x.name), { label:x.name })}</i><b>${esc(x.name)}</b><span>${esc(x.actionLabel)}${x.overnightDir ? ` · 过夜：${esc(x.overnightDir)}` : ""}</span><em>${esc(x.deltaText)}</em>
    </li>`).join("")}</ul>` : ""}
    <p class="ai-rv-ledger">${esc(rv.ledgerText)}</p>`;
  const overnight = (rv.overnight && rv.overnight.length)
    ? `<p class="ai-rv-carry" id="dayReviewOvernight">昨夜存货：${rv.overnight.map(x => `${esc(x.name)} ${esc(x.dir)}`).join("；")}</p>`
    : "";
  const cites = isAI && ai.citations && ai.citations.length
    ? `<div class="coach-cites">${ai.citations.map(citeHTML).join("")}</div>` : "";
  const note = ai && ai.note ? `<p class="ai-review-note">${esc(ai.note)}</p>` : "";
  const rejected = isAI && ai.rejected ? `<p class="ai-review-note">已丢弃 ${esc(ai.rejected)} 条不可信引用。</p>` : "";
  const bs = rv.basis || null;
  const basisLine = lesson && bs
    ? `<p class="ai-basis-review" id="dayBasisReview">三选一处置正确 <b>${bs.disposalCorrect}/${bs.total}</b>${bs.disposalAccuracy == null ? "" : `（${bs.disposalAccuracy}%）`} · 极简版不选依据</p>`
    : (bs && bs.answered
      ? `<p class="ai-basis-review" id="dayBasisReview">判断准确率（处置与依据都对）<b>${bs.judgeAccuracy}%</b> · 依据正确 ${bs.basisCorrect}/${bs.answered} · 处置正确 ${bs.disposalCorrect}/${bs.total}${bs.guessedRight ? ` · 蒙对 <b>${bs.guessedRight}</b> 件` : ""}</p>`
      : `<p class="ai-basis-review" id="dayBasisReview">判断准确率：本日没有记录判断依据（旧存档从下一份货开始记录）。</p>`);
  return `<section class="ai-review" id="dayReview" aria-label="AI 店长日终复盘" data-mode="${isAI ? "ai" : "local"}">
    <div class="ai-review-head">
      <span class="m-tag">${icon(lesson ? "book" : "spark")} ${lesson ? "日终复盘 · 本地规则" : "AI 店长 · 日终复盘"}</span>
      <em>${isAI ? (ai.cached ? "AI 增强 · 缓存命中" : "AI 增强") : "本地规则 · 不联网"}</em>
      <button class="ai-review-skip" id="skipDayReview" type="button">跳过复盘</button>
    </div>
    <div class="ai-review-body">
      <p class="ai-review-sum">${esc(summary)}</p>
      ${basisLine}
      ${overnight}
      ${rv.aiIntel && rv.aiIntel.count ? `<p class="ai-intel-review" id="aiIntelReview">AI 情报（本地规则 · 未调用模型）：当天买了 <b>${rv.aiIntel.count}</b> 次，花了 <b>${rv.aiIntel.spent}</b> 利润，事后看对 <b>${rv.aiIntel.correct}</b> 次${rv.aiIntel.wrong ? `（错 ${rv.aiIntel.wrong} 次）` : ""}。</p>` : ``}
      ${note}
      ${cites}
      ${rejected}
      <div class="ai-rv-grid">
        <div><b>误判哪些货</b>${mistakes}</div>
        <div><b>亏在哪</b>${loss}</div>
        <div><b>明天建议</b><p>${esc(tomorrow)}</p></div>
      </div>
    </div>
  </section>`;
}

function bindDayReview(){
  const card = document.getElementById("dayReview");
  if(!card) return;
  const btn = card.querySelector("#skipDayReview") || document.getElementById("skipDayReview");
  if(btn && !btn.disabled) btn.onclick = () => {
    sfxTap();
    const c = document.getElementById("dayReview");
    if(c){
      c.classList.add("skipped");
      const body = c.querySelector(".ai-review-body");
      if(body) body.hidden = true;
    }
    btn.textContent = "已跳过";
    btn.disabled = true;
  };
  card.querySelectorAll(".coach-cite").forEach(c => {
    c.onclick = () => {
      closeAllDrawers();
      openSources(parseInt(c.dataset.src, 10));
    };
  });
}

function applyDayReviewAI(rv, ai, key){
  const card = document.getElementById("dayReview");
  if(!card || card.dataset.reviewKey !== key) return;
  const wasSkipped = card.classList.contains("skipped");
  const tmp = document.createElement("div");
  tmp.innerHTML = aiDayReviewHTML(rv, ai);
  const next = tmp.firstElementChild;
  if(!next) return;
  next.dataset.reviewKey = key;
  card.replaceWith(next);
  bindDayReview();
  if(wasSkipped){
    next.classList.add("skipped");
    const body = next.querySelector(".ai-review-body");
    if(body) body.hidden = true;
    const btn = next.querySelector("#skipDayReview");
    if(btn){ btn.textContent = "已跳过"; btn.disabled = true; }
  }
}

function applyDayReviewNote(note, key){
  if(!note) return;
  const card = document.getElementById("dayReview");
  if(!card || card.dataset.reviewKey !== key) return;
  if(card.querySelector(".ai-review-note")) return;
  const body = card.querySelector(".ai-review-body");
  if(!body) return;
  const p = document.createElement("p");
  p.className = "ai-review-note";
  p.textContent = note;
  const sum = body.querySelector(".ai-review-sum");
  if(sum && sum.nextSibling) body.insertBefore(p, sum.nextSibling);
  else body.insertBefore(p, body.firstChild);
}

async function hydrateDayReview(state, rv){
  if(!rv) return;
  const card = document.getElementById("dayReview");
  if(!card) return;
  const ctx = reviewContext(rv.day, rv, state);
  const key = reviewKeyFor(state, rv.day, ctx);
  card.dataset.reviewKey = key;
  const cached = reviewCache.get(key);
  if(cached){
    if(cached.mode === "ai") applyDayReviewAI(rv, cached, key);
    return;
  }
  if(!rv.hasData) return;
  let st;
  try{ st = await aiStatus(); }catch(e){ return; }
  if(!st || (!st.review && !st.chat)) return;
  const dayKey = `${runIdOf(state)}|${rv.day}`;
  if(reviewDayUsed.has(dayKey)) return;
  reviewDayUsed.add(dayKey);
  try{
    const res = await api.review({ context:ctx, runId:runIdOf(state), day:rv.day });
    if(res && res.mode === "ai"){
      const ai = {
        mode:"ai",
        summary:res.summary || res.answer || "",
        tomorrow:res.tomorrow || res.followUp || "",
        citations:res.citations || [],
        rejected:res.rejected || 0,
        cached:!!res.cached,
        note:res.cachePersistent === false ? "未配置外部 REST KV：复盘缓存只在本进程内存，服务重启即失效。" : ""
      };
      reviewCache.set(key, ai);
      applyDayReviewAI(rv, ai, key);
    }else{
      reviewCache.set(key, { mode:"local-fallback" });
    }
  }catch(e){
    reviewCache.set(key, { mode:"local-fallback" });
    applyDayReviewNote(AI_REVIEW_FALLBACK_NOTE, key);
  }
}

export {
  aiEntryHidden, setAiEntryHidden, openManager, aiDayReviewHTML, bindDayReview, hydrateDayReview
};
