import { REPLAY, RULES_DAILY, SEASONS, SEASON_COLOR, SIGNOFF } from "../data/copy.js";
import { ITEMS, TRUTH_DESC, TRUTH_LABEL } from "../data/items.js";
import { DEPTH, SOURCES } from "../data/sources.js";
import { calcIntelCost, calcSellPrice } from "../game/pricing.js";
import { AI_INTEL_MAX_PER_RUN } from "../game/ai-intel.js";
import { aiIntelEnabled } from "../game/ai-intel-settings.js";
import { buildDayReview } from "../game/manager.js";
import { buildDayImpact } from "../game/impact.js";
import { pick } from "../game/random.js";
import { testMethod, actionLabel } from "../game/rules.js";
import { curSeason } from "../game/season.js";
import { V410 } from "../game/v410.js";
import { BASES } from "../game/v411.js";
import { buyInfo, cur, curItem, getIntel, nextDay, nextGoods, resolve } from "../game/session.js";
import { S } from "../game/state.js";
import { sfxDoor, sfxNight, sfxTap } from "../services/sound.js";
import { save } from "../game/session.js";
import { app, esc } from "./dom.js";
import { openAchievements, openDrawer } from "./drawers.js";
import { gameHud, hud, maybeGuide, playDelta } from "./hud.js";
import { icon } from "./icons.js";
import { bindImpactCopy, impactBillHTML } from "./impact.js";
import { aiEntryHidden } from "../services/ai-entry-settings.js";
import { bindDepthPanels, depthPanelHTML } from "./depth.js";
import { route } from "./router.js";
import { sceneSVG } from "./scenes.js";
import { sourceStrip } from "./source-meta.js";
import { withLazy } from "./loading.js";

const BAY_STAMPS = [["sell","直接卖"],["process","加工出售"],["discard","扔掉"],["ret","退货"],["keep","先放着"]];
function bayRec(i){
  if(!S || !Array.isArray(S.log)) return null;
  for(let k = S.log.length - 1; k >= 0; k--){
    const l = S.log[k];
    if(l && l.day === S.day && Number(l.idx) === i + 1) return l;
  }
  return null;
}
function actionCls(a){
  return a === "sell" ? "sell" : a === "process" ? "process" : a === "discard" ? "toss" : a === "ret" ? "ret" : "keep";
}
function baysHTML({ lesson, outcome }){
  const total = S.queue.length;
  return S.queue.map((q, i) => {
    const it = Object.assign({}, ITEMS[q.id] || {}, q);
    const isCur = i === S.qi;
    const rec = bayRec(i);
    const done = !!rec && (i < S.qi || (isCur && !!outcome));
    const skip = !done && !isCur && S.dailyLimit && i >= S.dailyLimit;
    const selected = isCur && !outcome;
    const price = calcSellPrice();
    const capText = `标本 No.${String(i + 1).padStart(2, "0")} · ${it.carried ? `过夜 · ${it.overnightDir || "已放一夜"}` : "今晨到货"}`;
    const cls = ["bay", isCur ? "cur" : "", done ? "done" : "", selected ? "selected" : "", skip ? "skip" : ""].filter(Boolean).join(" ");
    if(isCur){
      const stageText = `${it.carried ? `昨日存货 · ${it.overnightDir || "已经放了一夜"}` : "今日到货"}${S.dailyLimit ? ` · 今天只来得及处理 ${S.dailyLimit} 份` : ""}`;
      return `<article class="${cls}" data-bay="${i}">
        <div class="bay-top">
          <span class="kicker">货品 ${String(i + 1).padStart(2, "0")}</span>
          <span class="bay-top-right">
            ${!lesson && !aiEntryHidden() ? `<button class="ask-manager-btn" id="askManagerBtn" type="button" aria-label="问店长 · 问 AI 店长（未配置模型时为本地规则）" title="问店长（位于货品详情右上角）">${icon("spark")}<span>问店长</span></button>` : ""}
            ${done ? `<span class="bay-state">已盖章</span>` : `<span class="wood-tag">第 ${S.qi + 1} / ${total} 件</span>`}
          </span>
        </div>
        <div class="item-stage">
          <figure class="scene-card specimen">
            <div class="specimen-art">${sceneSVG(it.scene)}</div>
            <figcaption class="specimen-cap"><b>${esc(it.name)}</b><span>${capText}</span></figcaption>
          </figure>
          <span class="price-tag">${price} 元</span>
        </div>
        <div class="shelf-plank"></div>
        <div class="bay-info">
          <span class="stage-tag">${stageText}</span>
          <h3 class="bay-name">${esc(it.name)}</h3>
          <div class="look-label">题面</div>
          <h2 class="prompt">${esc(it.prompt)}</h2>
          <div class="infos">${it.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
        </div>
        ${done ? `<div class="done-foot"><span>已处理</span><b>${esc(actionLabel(rec.action))} · 盖章完成</b></div><div class="done-seal" aria-hidden="true">${esc(actionLabel(rec.action))}</div>` : ""}
      </article>`;
    }
    return `<article class="${cls}" data-bay="${i}">
      <div class="bay-top">
        <span class="kicker">货品 ${String(i + 1).padStart(2, "0")}</span>
        ${done ? `<span class="bay-state">已盖章</span>` : `<span class="bay-state">${skip ? "今日跳过" : "待处置"}</span>`}
      </div>
      <div class="item-stage">
        <div class="item-icon" aria-hidden="true">${sceneSVG(it.scene)}</div>
        <span class="price-tag">${price} 元</span>
      </div>
      <div class="shelf-plank"></div>
      <div class="bay-info">
        <h3 class="bay-name">${esc(it.name)}</h3>
        <div class="look-label">外观描述</div>
        <p class="bay-prompt">${esc(it.prompt)}</p>
      </div>
      ${done
        ? `<div class="done-foot"><span>已处理</span><b>${esc(actionLabel(rec.action))} · 盖章完成</b></div><div class="done-seal" aria-hidden="true">${esc(actionLabel(rec.action))}</div>`
        : `<div class="stamp-area ghost" aria-hidden="true">
            <div class="stamp-label">${skip ? "今日来不及，这格跳过" : "轮到这格再盖章："}</div>
            <div class="stamp-grid">${BAY_STAMPS.map(([a, t]) => `<span class="stamp-btn ${actionCls(a)}">${t}</span>`).join("")}</div>
          </div>`}
    </article>`;
  }).join("");
}

async function renderGame(){
  if(S.phase === "morning") return renderMorning();
  if(S.phase === "night") return renderNight();

  const c = cur(), it = curItem(), st = getIntel();
  const lesson = S.mode === "lesson";
  const foldOpen = !(window.matchMedia && window.matchMedia("(max-width:1023px)").matches);
  const outcome = S.outcome;
  const aiOn = !lesson && aiIntelEnabled();
  const aiCost = calcIntelCost();
  const aiUsed = S.aiIntelUsed || 0;

  app.innerHTML = `
  ${gameHud()}
  <main class="board v427-board">
    <h1 class="sr-only">七日经营 · 第 ${S.day} 天 · 判断这份货</h1>
    <div class="game-left${outcome ? " has-out" : ""}">
      <section class="evidence shelf ${outcome ? "has-out" : ""}" aria-label="今日货架">
        <div class="shelf-head">
          <b>今日货架 · ${S.queue.length} 格</b>
          <span class="shelf-progress">
            <span class="progress-wood" aria-label="今日已处理 ${outcome ? Math.min(S.qi + 1, S.queue.length) : S.qi} 件，共 ${S.queue.length} 件">${S.queue.map((_, i) => `<i class="${i < (outcome ? S.qi + 1 : S.qi) ? "done" : (i === S.qi && !outcome ? "half" : "")}"></i>`).join("")}</span>
            <span class="progress-note">已处理 ${outcome ? Math.min(S.qi + 1, S.queue.length) : S.qi} / ${S.queue.length}</span>
          </span>
          <span class="shelf-sub">第 ${Math.min(S.qi + 1, S.queue.length)} 件正在处置 · 已处理 ${outcome ? Math.min(S.qi + 1, S.queue.length) : S.qi} 件</span>
        </div>
        <div class="bays">
          ${baysHTML({ lesson, outcome })}
        </div>
        ${S.carried.length ? `<div class="carry-note">仓库里还有 <b>${S.carried.length}</b> 份留到明天的货。放得越久，越说不准。</div>` : ``}
      </section>
      ${outcome ? "" : `      <div class="panel act-panel">
        <h3>处置这份货</h3>
        <div class="act-bar">
          <div class="basis-row" id="basisRow" role="group" aria-label="选择判断依据（五选一）">
            <span class="basis-label" id="basisLabel">${S.basisPick ? "已选依据" : "先选依据"}</span>
            ${BASES.map(b => `<button class="basis-chip${S.basisPick === b.id ? " on" : ""}" type="button" data-b="${b.id}" aria-pressed="${S.basisPick === b.id ? "true" : "false"}" aria-label="判断依据：${b.label}">${b.label}</button>`).join("")}
          </div>
          <div class="act-grid${st.testing ? " is-testing" : ""}" ${st.testing ? 'style="pointer-events:none"' : ""}>
            <button class="act sell" data-a="sell" ${!S.basisPick ? "disabled" : ""}>直接卖<small>利润 +${calcSellPrice()}${S.priceMod > 1.05 ? " · 今日高价" : S.priceMod < 0.95 ? " · 今日低价" : ""}</small></button>
            <button class="act" data-a="process" ${!S.basisPick ? "disabled" : ""}>加工出售<small>利润 +6 · 能灭微生物</small></button>
            <button class="act danger" data-a="discard" ${!S.basisPick ? "disabled" : ""}>扔掉<small>利润 −8</small></button>
            <button class="act" data-a="ret" ${S.day > V410.RETURN_LAST_DAY || !S.basisPick ? "disabled" : ""}>退货<small>利润 −${V410.RETURN_COST} · 供货商信誉 −${V410.RETURN_TRUST_PENALTY}${S.day > V410.RETURN_LAST_DAY ? " · 已不可退" : " · 仅前四天"}</small></button>
            <button class="act" data-a="keep" ${S.day >= 7 || !S.basisPick ? "disabled" : ""}>先放着<small>${S.day >= 7 ? "今晚就结算了，留不到明天" : "留到明天 · 状态会变化"}</small></button>
          </div>
        </div>
      </div>
`}
    </div>
    <aside class="decide ${outcome ? "has-out" : "has-act"}">
      ${outcome ? renderOutcome(outcome) : `      <div class="panel intel-panel">
        <h3>买情报 · 想查几个查几个</h3>
        <div class="intel-btns${aiOn ? " has-ai" : ""}">
          <button class="intel-btn ${st.test ? "done" : ""}" data-k="test" ${(S.P < 10 && !st.test) || st.testing || (S.testedToday >= 1 && !st.test) ? "disabled" : ""}>
            <span class="ic">${icon("flask")}</span><span>送检<small>${st.test ? "已拿到结论 · 点一下回看" : st.testing ? "检测中…" : S.testedToday >= 1 ? "今天已送检过 · 一天只有一趟" : S.P < 10 ? "利润不够（需要 10）" : "利润 −10 · 拿到真相"}</small></span>
          </button>
          <button class="intel-btn ${st.ask ? "done" : ""}" data-k="ask">
            <span class="ic">${icon("phone")}</span><span>问供货商<small>${st.ask ? "已问过 · 点一下回看" : S.day >= 7 ? "供货商电话停机了" : "免费 · " + (S.supplier ? S.supplier.name + "今日" + (S.supplier.trust >= 7 ? "基本实诚" : S.supplier.trust >= 4 ? "有时说不清楚" : "十句里三句假") : "")}</small></span>
          </button>
          <button class="intel-btn ${st.manual ? "done" : ""}" data-k="manual">
            <span class="ic">${icon("book")}</span><span>翻手册<small>${st.manual ? "已查过 · 点一下回看" : "免费 · 只能排除到两种"}</small></span>
          </button>
          ${aiOn ? `<button class="intel-btn ai ${st.ai ? "done" : ""}" data-k="ai" ${(!st.ai && (aiUsed >= AI_INTEL_MAX_PER_RUN || S.P < aiCost)) ? "disabled" : ""} aria-label="AI 情报（本地规则 · 未调用模型）">
            <span class="ic">${icon("spark")}</span><span>AI 情报<em class="ai-local-tag">本地规则 · 未调用模型</em><small>${st.ai ? "已拿到判断 · 点一下回看" : aiUsed >= AI_INTEL_MAX_PER_RUN ? "本局已买 " + AI_INTEL_MAX_PER_RUN + " 次 · 已达上限" : S.P < aiCost ? "利润不够（需要 " + aiCost + "）" : "利润 −" + aiCost + " · 本局 " + aiUsed + "/" + AI_INTEL_MAX_PER_RUN + " · 带可信度判断"}</small></span>
          </button>` : ``}
        </div>
        ${intelListHTML(st)}
      </div>
      <div class="panel ledger-panel">
        <h3>今日流水</h3>
        <div class="ledger">
          <div>今日卖出<b>${S.ledger.sold}</b></div>
          <div>丢弃/退回<b>${S.ledger.dumped}</b></div>
          <div>情报支出<b>${S.ledger.intelSpent}</b></div>
        </div>
      </div>`}
      ${S.notice ? `<details class="notice-fold" id="noticeFold">
        <summary><span class="nl-k">今日便条</span></summary>
        <button class="notice-line" id="noticeBtn">
          <span class="nl-t">${esc(S.notice.text)}</span>
          ${S.notice.who ? `<span class="nl-sig">—— ${esc(S.notice.who)}</span>` : ``}
        </button>
      </details>` : ``}
      <details class="decide-more" id="decideMore">
        <summary>这几天的账 · 店签<span>长记录默认收起</span></summary>
        <div class="panel journal">
          <h3>这几天的账</h3>
          ${S.journal.slice(-4).map(j => `<div>${esc(j)}</div>`).join("") || "<div>还没有记录。</div>"}
        </div>
        <div class="signoff">${pick(SIGNOFF)}</div>
      </details>
    </aside>
  </div>`;

  bindGameHud();
  const askBtn = document.getElementById("askManagerBtn");
  if(askBtn) askBtn.onclick = async () => {
    const m = await withLazy("问店长", () => import("./manager.js"));
    m.openManager({ from:"game" });
  };
  if(outcome){
    app.querySelectorAll("[data-next]").forEach(b => b.onclick = () => {
      if(app.classList.contains("fading")) return;
      sfxTap();
      if(S.qi + 1 >= S.queue.length){
        app.classList.add("fading");
        setTimeout(() => { if(!S) return; nextGoods(); route(); }, 260);
      } else { nextGoods(); route(); }
    });
  }else{
    app.querySelectorAll(".intel-btn").forEach(b => b.onclick = () => {
      buyInfo(b.dataset.k); route();
    });
    /* v4.11 证据链：先点一行里的五选一依据，再点处置；选择依据不重绘页面 */
    app.querySelectorAll(".basis-chip").forEach(chip => chip.onclick = () => {
      if(S.phase !== "day" || S.outcome) return;
      sfxTap();
      S.basisPick = chip.dataset.b;
      save();
      app.querySelectorAll(".basis-chip").forEach(c => {
        const on = c.dataset.b === S.basisPick;
        c.classList.toggle("on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const label = document.getElementById("basisLabel");
      if(label) label.textContent = "已选依据";
      hideBasisHint();
      app.querySelectorAll(".act").forEach(btn => {
        const a = btn.dataset.a;
        if(a === "ret" && S.day > V410.RETURN_LAST_DAY) return;
        if(a === "keep" && S.day >= 7) return;
        btn.disabled = false;
      });
    });
    /* v4.13 交互反馈：按钮保持原生 disabled；禁用态收不到 click，用 pointerdown/touchstart/click 兜底提示 */
    const actBar = app.querySelector(".act-bar");
    if(actBar){
      const hintIfLocked = e => {
        /* v4.17：成功处置后 S.basisPick 已清空、S.outcome 已生成，冒泡到 .act-bar 时不再误提示 */
        if(S.basisPick || S.outcome || S.phase !== "day") return;
        const btn = e.target && e.target.closest ? e.target.closest(".act") : null;
        if(btn && !btn.disabled) return;
        if(btn) showBasisHint();
      };
      actBar.addEventListener("pointerdown", hintIfLocked, { passive: true });
      actBar.addEventListener("touchstart", hintIfLocked, { passive: true });
      actBar.addEventListener("click", hintIfLocked);
    }
    app.querySelectorAll(".act").forEach(b => b.onclick = e => {
      if(e && e.stopPropagation) e.stopPropagation();
      if(b.disabled) return;
      if(!S.basisPick){ showBasisHint(); return; }
      hideBasisHint();
      resolve(b.dataset.a); route();
    });
  }
  bindDepthPanels(app);
  if(outcome) playDelta(); else maybeGuide();
}

/* ---------- v4.13 交互反馈：未选依据点禁用的处置按钮 ---------- */
let basisHintTimer = null;
function hideBasisHint(){
  if(basisHintTimer){ clearTimeout(basisHintTimer); basisHintTimer = null; }
  const t = document.getElementById("basisHintToast");
  if(t) t.classList.remove("show");
  const row = document.getElementById("basisRow");
  if(row) row.classList.remove("need-basis");
}
function showBasisHint(){
  const row = document.getElementById("basisRow");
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
    rows.push(`<div class="intel-item ${st.last === "test" ? "flash" : ""}">
    <div class="ih">${icon("flask")} 送检回执 <span class="truth ${st.test.truth}" style="margin:0">${TRUTH_LABEL[st.test.truth]}</span></div>
    <div style="color:var(--c-ink-muted-paper);font-size:12px;margin-bottom:4px">${TRUTH_DESC[st.test.truth]}</div>
    ${esc(st.test.text)}
    <div class="dep"><b>检测方法</b>${esc(testMethod(itd))}</div>
    ${dep.mech ? `<div class="dep"><b>为什么</b>${esc(dep.mech)}</div>` : ``}
    ${sourceStrip(itd)}
    ${dep.trace ? `<details class="trace"><summary>它怎么变成这样的</summary><div>${esc(dep.trace)}</div></details>` : ``}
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
      : `<p>${["货已经在门口了。今天也是三份。","夜里没什么事。你开门、开灯、把菜摆上摊。","早市的老人已经等在门口了。","今天到货的时候，你多看了一眼来路。"][(S.day - 1) % 4]}</p>`}
      ${S.day in RULES_DAILY ? `<p style="background:var(--amber-soft);border-radius:12px;padding:11px 13px;font-size:13px">📖 手册新增一条：<b>${esc(RULES_DAILY[S.day])}</b></p>` : ``}
      <button class="btn" id="openShopBtn">开门迎客</button>
    </div>
  </main>`;
  bindGameHud();
  document.getElementById("openShopBtn").onclick = () => { sfxDoor(); S.phase = "day"; save(); route(); };
}

/* ---------- 夜晚 ---------- */
async function renderNight(){
  const n = S.night;
  const lesson = S.mode === "lesson";
  const dayImp = buildDayImpact(S.day, S.log, S.ledger);
  const quote = SIGNOFF[(Math.max(1, S.day) - 1) % SIGNOFF.length];
  const { aiDayReviewHTML, bindDayReview, hydrateDayReview } = await import("./manager.js");
  const { closePoster, makeResultCard, posterError } = await import("./posters.js");
  if(document.querySelector(".poster-panel")) closePoster();
  app.innerHTML = `
  <main class="overlay night-overlay">
    <h1 class="sr-only">第 ${S.day} 天 · 夜晚结算</h1>
    <div class="sheet-card dark night-sheet">
      <div class="night-cols">
        <section class="night-main">
          <div class="night-top">
            <div class="kicker">第 ${S.day} 天 · 夜</div>
            ${lesson ? "" : `<button class="result-jump" id="resultJump" type="button">${icon("file")} 结果卡</button>`}
          </div>
          <div class="moon"></div>
          <h2>${esc(n.title)}</h2>
          ${n.paras.map((p, i) => `<p class="nline" style="animation-delay:${0.12 + i * 0.2}s">${esc(p)}</p>`).join("")}
          ${n.fx.length ? `<div class="fx-list">${n.fx.map(f =>
            `<div><span class="tag ${f.bad ? "bad" : "good"}">${esc(f.t)}</span><span style="opacity:.85">${f.bad ? "这件事，街坊会记很久。" : "有人替你说了一句好话。"}</span></div>`).join("")}</div>` : ``}
          <div class="ledger" style="background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.15);color:#B9C7BE">
            <div>卖出<b style="color:#F3EFE4">${S.ledger.sold}</b></div>
            <div>丢弃/退回<b style="color:#F3EFE4">${S.ledger.dumped}</b></div>
            <div>情报支出<b style="color:#F3EFE4">${S.ledger.intelSpent}</b></div>
          </div>
          ${aiDayReviewHTML(buildDayReview(S.day, S.log, S.ledger), null, lesson)}
        </section>
        <aside class="night-side">
          ${impactBillHTML(dayImp, "day")}
          ${lesson ? "" : `<div class="result-dock" id="resultDock">
            <button class="btn ghost result-card-btn" id="resultCardBtn" type="button">${icon("file")} 生成结果卡 · PNG</button>
            <span class="result-card-note">1080×1350 竖版 · 今天的判断准确率、判错清单与一条复盘建议，可直接保存</span>
            <div class="poster-panel" id="posterPreview" hidden></div>
          </div>`}
          <div class="night-quote"><span>今日一句</span><p>${esc(quote)}</p></div>
          <div class="night-cta">
            <button class="btn" id="nightBtn">${lesson ? (S.day >= 7 ? "看看这七天的结局" : "继续下一天") : (S.day >= 7 ? "看看这七天的结局" : "睡到明天")}</button>
          </div>
        </aside>
      </div>
    </div>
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
  /* v4.13.1：首屏顶部就有一个结果卡入口，不用滚到页尾找 */
  const rj = document.getElementById("resultJump");
  if(rj) rj.onclick = () => { if(rc) rc.click(); };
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
