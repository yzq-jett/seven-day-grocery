/* v4.6 AI 店长界面：首页入口 + 对局内「问店长」+ 日终复盘
   - 默认本地规则与本地检索（与 v4.5.2 完全一致）；
   - /api/ai/status 报告 chat / manager 可用时，问店长请求 /api/manager；
   - 模型不可用、超时、500、429 或越界时回退本地，并提示「AI 暂不可用，已回退本地检索。」；
   - 日终复盘在模型可用时请求 /api/review，按「当天 + 局面」缓存，同局面不重复请求。 */
import { VERSION } from "../config.js";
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

function closeManagerPage(){
  const el = document.getElementById("pageManager");
  if(el && el.parentNode) el.parentNode.removeChild(el);
}

/* v4.29：AI 店长独立页外壳（沿用 v4.28 独立页纸感壳层，不再用侧滑抽屉） */
function managerShell(body){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.className = "p-page mgr-page manager-page manager-drawer";
  wrap.id = "pageManager";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-label", "AI 店长");
  wrap.innerHTML = `
    <header class="p-top">
      <div class="p-top-left">
        <button class="p-back" id="pBack" type="button"><span aria-hidden="true">←</span> 返回</button>
        <span class="p-kicker-pill">AI 店长 · 本机模式</span>
      </div>
      <div class="p-top-right">
        <span class="p-ver">${esc(VERSION)}</span>
        <button class="p-top-btn" id="mgrRuleBtn" type="button">规则手册</button>
        <button class="p-top-btn" id="mgrMenuBtn" type="button">菜单</button>
      </div>
    </header>
    <section class="p-head">
      <div class="p-head-main">
        <h1>店里请了个不嫌烦的参谋</h1>
        <p class="p-sub">当前未配置云端大模型时，由本机规则引擎回答：不编造食安结论、不替代送检，只帮你梳理该问什么。</p>
      </div>
      <div class="p-stamp plain mgr-mode-stamp">本机模式<br><b>未调用大模型</b></div>
    </section>
    <main class="p-body">${body}</main>
    <footer class="p-foot">AI 店长是内置的本地规则与检索助手：只说明局面、外观与已知信息、可核查依据，不替你选处置，也不判断能不能吃，不构成食品安全建议。</footer>`;
  document.body.appendChild(wrap);
  const back = wrap.querySelector("#pBack");
  if(back) back.onclick = () => { sfxTap(); closeManagerPage(); };
  const rule = wrap.querySelector("#mgrRuleBtn");
  if(rule) rule.onclick = async () => {
    sfxTap(); closeManagerPage();
    const m = await import("./v428-pages.js");
    m.openRulebookPage();
  };
  const menu = wrap.querySelector("#mgrMenuBtn");
  if(menu) menu.onclick = async () => {
    sfxTap(); closeManagerPage();
    const m = await import("./home.js");
    if(m.openOverview) m.openOverview((S && S.season) || undefined);
  };
  return wrap;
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
  wrap.querySelectorAll(".mgr-badge").forEach(badge => {
    badge.className = "ai-badge on mgr-badge";
    badge.innerHTML = `<i></i>本地规则 + AI 增强${st.model ? " · " + esc(st.model) : ""}`;
  });
  const disc = wrap.querySelector("#mgrDisclaimer");
  if(disc){
    const cacheNote = st.cachePersistent === false
      ? "当前未配置外部 REST KV：AI 缓存只在本进程内存中，服务重启即失效。"
      : "AI 缓存按「当天 + 局面摘要 + 归一化问题」写入外部 REST KV，命中不重复调用模型。";
    disc.textContent = "AI 店长在服务端配置模型时，会把当前页面可见局面（天数、货品可见描述、三条情报状态、已做处置与流水、余额）交给模型；不发送隐藏状态、结局表或成就条件。店长不替你选处置，也不判断能不能吃，不构成食品安全建议。" + cacheNote;
  }
}

/* 今天的三件待办：只读本机已有局面与流水，不编造数据 */
function managerTodos(state, log, fromGame, facts){
  const out = [];
  if(fromGame && facts){
    out.push(`当前这份「${facts.name}」：先把可见信息看完，再决定要不要买情报`);
    out.push(facts.intel.length ? `已买情报：${facts.intel.join("、")}` : "还没买情报：送检 / 问供货商 / 翻手册都还没用");
    out.push("处置权在你手里：店长只复述可见信息，不替你拍板");
    return out;
  }
  if(state){
    const day = state.day || 1;
    const logAll = Array.isArray(log) ? log : [];
    const dayLog = logAll.filter(x => (x.day || 1) === day);
    const qLen = Array.isArray(state.queue) ? state.queue.length : 0;
    const remain = Math.max(0, qLen - (state.qi || 0));
    out.push(remain > 0 ? `今天队列还剩 ${remain} 份待判断` : (qLen ? "今天的货已判完，记得看日终复盘" : "今天还没有进货，先开张"));
    const intelN = (state.stats && state.stats.intel) || 0;
    out.push(intelN > 0 ? `本局已用情报 ${intelN} 次` : "本局还没用过情报：拿不准就送检 / 问供货商 / 翻手册");
    const wrongN = dayLog.filter(x => x && !x.correct).length;
    if(dayLog.length) out.push(wrongN > 0 ? `今天已判错 ${wrongN} 份，去「决策日志」看错在哪` : `今天已判 ${dayLog.length} 份，暂时全对`);
    else out.push("今天还没有判断记录，先处理第一份货");
    return out.slice(0, 3);
  }
  return ["先开一局经营，或去试吃关熟悉规则", "拿不准的货，先看三条情报能确认什么", "点「查看 AI 使用情况」确认当前是本机模式"];
}

function managerGreeting(state){
  if(state && state.day){
    const p = typeof state.P === "number" ? `，账上还有 ¥${state.P}` : "";
    return `早上好，老板。今天第 ${state.day} 天${p}。你可以问我：「今天哪类货最容易误判？」「退货和扔哪个更划算？」「这件货有哪些可见信息？」`;
  }
  return "早上好，老板。还没开张也没关系：我按本机规则回答，不联网、不调用模型。你可以先问「怎么开始一局？」或「今天哪类货最容易误判？」";
}

/* ================================================================
   首页 / 对局内 打开店长（v4.29 独立页）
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
  const todos = managerTodos(state, log, fromGame, facts);

  const contextBlock = facts ? `
    <div class="mgr-context">
      <div class="mgr-context-top"><span class="m-tag">当前这份货</span><b>${esc(facts.name)}</b><span class="ai-badge on mgr-badge"><i></i>本地规则 · 零联网</span></div>
      <p class="mgr-prompt">${esc(facts.prompt)}</p>
      <div class="mgr-chips">${facts.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
      <p class="mgr-note">已买情报：${facts.intel.length ? esc(facts.intel.join("、")) : "还没买"}。店长只复述页面可见信息，不揭晓隐藏状态，也不替你选处置。</p>
    </div>` : `
    <div class="mgr-context">
      <div class="mgr-context-top"><span class="m-tag">当前局面</span><b>${esc(b.headline)}</b><span class="ai-badge on mgr-badge"><i></i>本地规则 · 零联网</span></div>
      <p class="coach-sum">${esc(b.lines[0] || "")}</p>
      <ul class="mgr-lines">${b.lines.slice(1).map(l => `<li>${esc(l)}</li>`).join("")}</ul>
    </div>`;

  const presets = fromGame
    ? ["这件货有哪些可见信息？", "送检、问供货商、翻手册分别能确认什么？", "当前局面怎么样？"]
    : ["今天哪类货最容易误判？", "退货和扔哪个更划算？", "什么是米酵菌酸？", "怎么开始一局？"];

  const body = `<div class="mgr-grid" id="managerBody">
    <section class="pg-paper-card mgr-chat">
      <div class="pg-card-head"><b>店长对话窗</b><span>会话仅保留在当前页面</span></div>
      ${contextBlock}
      <div class="mgr-chat-log" id="mgrChat" aria-live="polite">
        <div class="mgr-msg bot"><b>店长</b><p>${esc(managerGreeting(state))}</p></div>
        <div id="mgrHistory"></div>
        <div id="mgrAns"></div>
      </div>
      <div class="coach-presets mgr-presets">${presets.map(p => `<button class="cm-chip mgr-preset" type="button" data-q="${esc(p)}">${esc(p)}</button>`).join("")}</div>
      <div class="coach-ask mgr-ask">
        <input id="mgrQ" maxlength="200" placeholder="输入你想问店长的问题…" aria-label="向 AI 店长提问">
        <button class="btn coach-send" id="mgrAsk" type="button">${icon("spark")} 发送</button>
      </div>
      <p class="disclaimer" id="mgrDisclaimer">AI 店长是内置的本地规则与检索助手：不联网、不调用模型；只说明局面、外观与已知信息、可核查依据，不替你选处置，也不判断能不能吃，不构成食品安全建议。</p>
    </section>
    <aside class="mgr-side">
      <section class="pg-paper-card mgr-can">
        <div class="pg-card-head"><b>店长能做什么 / 不能做什么</b><span>本机规则</span></div>
        <div class="mgr-can-list">
          <div class="can-ok"><b>✓ 能做</b><ul><li>结合本机局面与流水，帮你梳理先查什么</li><li>解释规则与可核查依据（带来源编号）</li><li>提醒还没买的情报与风险边界</li></ul></div>
          <div class="can-no"><b>✕ 不做</b><ul><li>不替你选处置，也不判断能不能吃</li><li>不揭晓隐藏状态、结局与成就条件</li><li>不编造来源；没有依据就说「现有依据不足」</li></ul></div>
        </div>
      </section>
      <section class="pg-paper-card mgr-todo">
        <div class="pg-card-head"><b>今天的三件待办</b><span>按本机局面生成</span></div>
        <ol class="mgr-todo-list">${todos.map(t => `<li>${esc(t)}</li>`).join("")}</ol>
      </section>
      <section class="pg-paper-card mgr-aiup">
        <div class="pg-card-head"><b>接入真实模型后有什么变化？</b><span>当前未配置</span></div>
        <p>配置服务端模型后，店长会多一层 AI 增强，但规则判定与安全边界仍由本地规则引擎守着；模型不可用、超时或越界时会回退本地，并如实提示。</p>
        <button class="pg-btn ghost mgr-ai-usage-btn" id="mgrAiUsageBtn" type="button">查看「AI 使用情况」配置</button>
      </section>
      <div id="mgrUsage" class="ai-usage-slot">${aiUsageHTML(getAiStatus())}</div>
      <div class="mgr-hide-row">
        <button class="btn ghost mgr-hide-btn" id="mgrHideBtn" type="button">${aiEntryHidden() ? "恢复 AI 店长入口" : "隐藏 AI 店长入口"}</button>
        <span class="mgr-hide-tip">可随时在「菜单 → 设置 → AI 店长入口」恢复；隐藏不影响游戏主流程与日终复盘。</span>
      </div>
    </aside>
  </div>`;

  const wrap = managerShell(body);
  const ans = wrap.querySelector("#mgrAns");
  const history = wrap.querySelector("#mgrHistory");
  const bodyEl = wrap.querySelector("#managerBody");
  const input = wrap.querySelector("#mgrQ");
  const chatLog = wrap.querySelector("#mgrChat");
  let mode = null;
  let busy = false;

  function scrollToChat(){
    const el = chatLog || document.querySelector("#mgrChat");
    if(el) el.scrollTop = el.scrollHeight;
  }
  function pushUser(q){
    const d = document.createElement("div");
    d.className = "mgr-msg user";
    d.innerHTML = `<b>你</b><p>${esc(q)}</p>`;
    history.appendChild(d);
  }
  function archiveAnswer(){
    const cur = ans.querySelector(".coach-ans");
    if(cur){
      /* 只保留最新一条 .coach-ans：归档气泡去掉该类，避免旧回答被当成当前回答 */
      cur.classList.remove("coach-ans");
      cur.classList.add("coach-archived");
      const d = document.createElement("div");
      d.className = "mgr-msg bot";
      d.innerHTML = `<b>店长</b>`;
      d.appendChild(cur);
      history.appendChild(d);
    }
    ans.innerHTML = "";
  }

  bodyEl.addEventListener("click", e => {
    const c = e.target && e.target.closest ? e.target.closest(".coach-cite") : null;
    if(c){
      const idx = parseInt(c.dataset.src, 10);
      closeManagerPage();
      openSources(idx);
    }
  });

  async function ask(question){
    if(busy) return;
    const q = String(question == null ? (input || {}).value : question).trim();
    if(!q){ ans.innerHTML = `<p class="coach-note">先写一个问题，或点上面的示例。</p>`; return; }
    busy = true;
    sfxTap();
    archiveAnswer();
    pushUser(q);
    const local = managerReply(q, { state, log, item, st });
    ans.innerHTML = answerHTML(local, "本地规则 · 零联网");
    scrollToChat();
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
      scrollToChat();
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
    closeManagerPage();
    document.dispatchEvent(new CustomEvent("qcr:ai-visibility"));
  };
  const aiUsageBtn = wrap.querySelector("#mgrAiUsageBtn");
  if(aiUsageBtn) aiUsageBtn.onclick = async () => {
    sfxTap();
    closeManagerPage();
    const m = await import("./ai-usage-ui.js");
    m.openAiUsage();
  };

  /* 只有服务端确实配置了模型时才切换徽标；未配置 / 不可达保持本地界面 */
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
  return `<section class="ai-review rv-card ai-card" id="dayReview" aria-label="AI 店长日终复盘" data-mode="${isAI ? "ai" : "local"}">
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
