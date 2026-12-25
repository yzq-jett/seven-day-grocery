/* v4.22 社区/老年大字版（界面名：大字版，?elder=1 / ?elder=1&ledger=1）
   约束：
   - 独立壳层 .el-page，不显示普通版顶栏/菜单/经营数值/分数/排名/分享下载入口；
   - 复用试吃关固定教学货 apple1 与 judgeTrial 判定，五处置码值沿用玩法；
   - 只写既有 qcr_trial_done 完成标记，不新增存储键、不改正式存档、不调用 /api/AI；
   - 正文 ≥18px、点击区 ≥56px、高对比、默认关闭非必要动效、键盘可访问。 */
import { ELDER, ELDER_EXTRA_SCENES } from "../data/elder.js";
import { ITEMS } from "../data/items.js";
import { judgeElderExtra } from "../game/elder-scenes.js";
import { fmtNum, ledgerData } from "../game/ledger.js";
import { TRIAL_DONE_KEY, buildTrialDoneRecord, judgeTrial, trialBases, trialItem } from "../game/trial.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { setRaw } from "../services/storage.js";
import { app, esc } from "./dom.js";
import { itemSVG } from "./scenes.js";

/* v4.29：三样菜并排展示；每张卡各自记住依据 / 处置 / 揭晓结果 */
let E = { view: "E0", fontBig: false, cards: [] };

function setTitle(t){
  try{ document.title = t ? `${t} · 七日菜店` : "七日菜店"; }catch(e){}
}
function syncUrl(search){
  try{ history.replaceState({}, "", location.pathname + (search || "")); }catch(e){}
}
function markTrialDone(basis, action){
  try{ setRaw(TRIAL_DONE_KEY, buildTrialDoneRecord(basis, action) || "1"); }catch(e){}
}
function basisMeta(id){
  const b = trialBases().find(x => x.id === id);
  return {
    id,
    label: ELDER.basisLabels[id] || (b && b.label) || id,
    hint: ELDER.basisHints[id] || (b && b.hint) || ""
  };
}
function actionMeta(id){
  return ELDER.actions.find(x => x.id === id) || { id, label:id, hint:"", status:"", text:"" };
}
function itemReady(){
  return !!trialItem();
}
function cardDefs(){
  const apple = { key:"apple", itemId:ELDER.itemId || "apple1", copy:ELDER.apple1, extra:null, isApple:true };
  const extras = ELDER_EXTRA_SCENES
    .filter(s => s && ITEMS[s.itemId])
    .map(s => ({ key:s.id, itemId:s.itemId, copy:Object.assign({}, ELDER.apple1, s), extra:s, isApple:false }));
  return [apple, ...extras];
}
function resetCards(){
  E.cards = cardDefs().map(() => ({ basis:null, action:null, result:null, error:"" }));
}
function card1Ready(){
  return itemReady() && !!ITEMS[ELDER.itemId || "apple1"];
}

/* ================================================================
   通用壳层（E4 / 缺货 / 冰箱贴沿用）
================================================================ */
function paintPage(inner, live, view){
  E.view = view;
  app.innerHTML = `<div class="el-page" id="elderApp" data-view="${view}">
    <div class="el-col">
      ${inner}
      <p class="el-boundary">${esc(ELDER.boundaryShort)}</p>
    </div>
    <p class="el-live el-sr" id="elderLive" role="status" aria-live="polite">${esc(live || "")}</p>
  </div>`;
  try{ document.getElementById("elderTitle").focus({ preventScroll:true }); }catch(e){}
}

function renderMissingPractice(){
  setTitle(ELDER.docTitle);
  syncUrl("?elder=1");
  paintPage(`<main class="el-main">
    <h1 class="el-title" id="elderTitle" tabindex="-1">这项练习暂时打不开</h1>
    <div class="el-main-actions">
      <button class="el-btn el-secondary" id="elderBackBottom" type="button">返回</button>
    </div>
  </main>`, "这项练习暂时打不开", "E1");
  document.getElementById("elderBackBottom").onclick = () => { sfxTap(); renderE0(); };
}

/* ================================================================
   E0 · 大字版：三样菜并排（v4.29 按效果图）
================================================================ */
function cardHTML(def, i){
  const st = E.cards[i] || { basis:null, action:null, result:null, error:"" };
  const copy = def.copy;
  const art = itemSVG(def.itemId, { alt:copy.imageAlt || copy.shortName, label:copy.imageAlt || copy.shortName });
  const chips = (copy.basisChips || []).map(b => {
    const meta = basisMeta(b.id);
    const on = st.basis === b.id;
    return `<button class="el-btn el-option el-chip ${on ? "on" : ""}" type="button" data-i="${i}" data-b="${esc(b.id)}" aria-pressed="${on ? "true" : "false"}" title="${esc(meta.hint)}">${esc(b.label)}</button>`;
  }).join("");
  const acts = (copy.quickActions || []).map(a =>
    `<button class="el-btn el-option el-act ${a.tone === "ok" ? "el-primary" : "el-danger"} ${st.basis ? "" : "is-locked"}" type="button" data-i="${i}" data-a="${esc(a.id)}" ${st.basis ? "" : `aria-disabled="true"`}>${esc(a.label)}</button>`
  ).join("");
  let reveal = "";
  if(st.result){
    const bm = basisMeta(st.basis);
    const extra = def.extra;
    const am = def.isApple
      ? actionMeta(st.action)
      : ((extra.actionFb && extra.actionFb[st.action]) || { label:st.action, status:"", text:"" });
    const basisOk = !!st.result.basisOk;
    const basisFb = def.isApple
      ? (ELDER.basisFeedback[st.basis] || st.result.basisNote || "")
      : (st.result.basisText || "");
    const actionFb = def.isApple
      ? (am.text || (st.result.actionNote && st.result.actionNote.text) || "")
      : (st.result.actionText || "");
    const actionStatus = am.status || "";
    reveal = `<div class="el-reveal el-card-reveal" role="status">
      <p class="el-result-line">依据：${esc(bm.label)} · <b class="${basisOk ? "el-good" : "el-warn"}">${basisOk ? "站得住" : "不太准"}</b></p>
      <p class="el-feedback">${esc(basisFb)}</p>
      <p class="el-result-line">处理：${esc(am.label)} · <b class="${actionStatus === "合适" ? "el-good" : "el-warn"}">${esc(actionStatus)}</b></p>
      <p class="el-feedback">${esc(actionFb)}</p>
      <p class="el-memory-mini"><b>一句话记住：</b>${esc(copy.memory)}</p>
      <p class="el-limit-mini">${esc(copy.limit)}</p>
      <button class="el-btn el-btn-small el-secondary el-again" type="button" ${i === 0 ? `id="elderAgainBtn"` : ""} data-i="${i}">重练这一样</button>
    </div>`;
  }else{
    reveal = `<p class="el-card-tip">${st.error ? esc(st.error) : "先选一个判断依据，再决定扔不扔。"}</p>`;
  }
  return `<article class="el-card" data-i="${i}" aria-label="第 ${i + 1} 样：${esc(copy.shortName || copy.step1Title)}">
    <header class="el-card-top">
      <span class="el-card-num">第 ${i + 1} 样</span>
      ${i === 0 ? `<span class="el-card-flag">正在看</span>` : ``}
    </header>
    <div class="el-card-title"><span class="el-card-art">${art}</span><h2>${esc(copy.shortName || copy.step1Title)}</h2></div>
    <p class="el-card-text">${esc(copy.cardText || copy.step1Text)}</p>
    <p class="el-card-q">先选一个判断依据：</p>
    <div class="el-options el-basis-chips" role="group" aria-label="第 ${i + 1} 样判断依据（选一条）">${chips}</div>
    <div class="el-options el-act-btns" role="group" aria-label="第 ${i + 1} 样怎么处理">${acts}</div>
    ${reveal}
  </article>`;
}

function drawCards(){
  const box = document.getElementById("elderCards");
  if(!box) return;
  box.innerHTML = (E.cards.length ? cardDefs() : []).map((def, i) => cardHTML(def, i)).join("");
}

function renderE0(){
  if(!card1Ready()){ renderMissingPractice(); return; }
  resetCards();
  E.view = "E0";
  setTitle(ELDER.docTitle);
  syncUrl("?elder=1");
  const defs = cardDefs();
  const names = defs.map(d => d.copy.shortName || d.copy.step1Title).join(" · ");
  app.innerHTML = `<div class="el-page el-three-page ${E.fontBig ? "el-big" : ""}" id="elderApp" data-view="E0">
    <main class="el-main el-main-wide" id="elderMain">
      <header class="el-three-top">
        <div class="el-three-brand"><b>七日菜店</b><span class="el-badge">大字版</span></div>
        <div class="el-three-tools">
          <button class="el-btn el-secondary" id="elderFontBtn" type="button" aria-pressed="${E.fontBig ? "true" : "false"}">字体再大一点</button>
          <button class="el-btn el-secondary" id="elderBackTop" type="button">← 返回</button>
        </div>
      </header>
      <section class="el-three-head">
        <div>
          <h1 class="el-title" id="elderTitle" tabindex="-1">慢慢看，不着急。</h1>
          <p class="el-three-sub">今天看三样：${esc(names)}</p>
        </div>
        <span class="el-stamp" aria-hidden="true">先看再决定</span>
      </section>
      <div class="el-cards" id="elderCards">${defs.map((def, i) => cardHTML(def, i)).join("")}</div>
      <footer class="el-three-foot">
        <div class="el-foot-copy">
          <p class="el-rule">先选依据，再决定扔不扔。</p>
          <p class="el-boundary-long">这里是食品安全科普，不代替医生判断。</p>
        </div>
        <div class="el-main-actions" role="group" aria-label="更多">
          <button class="el-btn el-secondary" id="elderPickBtn" type="button">再看一遍</button>
          <button class="el-btn el-secondary" id="elderLedgerBtn" type="button">${esc(ELDER.home.ledger)}</button>
          <a class="el-btn el-tertiary" id="elderMagnetBtn" href="?elder=1&amp;magnet=1">${esc(ELDER.home.magnet)}</a>
        </div>
      </footer>
    </main>
    <p class="el-live el-sr" id="elderLive" role="status" aria-live="polite">大字版：三样菜并排判断</p>
  </div>`;

  const live = document.getElementById("elderLive");
  const say = msg => { if(live) live.textContent = msg || ""; };
  const cardsEl = document.getElementById("elderCards");
  const redraw = () => { drawCards(); };
  cardsEl.addEventListener("click", ev => {
    const bBtn = ev.target.closest ? ev.target.closest(".el-option[data-b]") : null;
    if(bBtn){
      const i = Number(bBtn.dataset.i);
      const st = E.cards[i];
      if(!st) return;
      sfxTap();
      const same = st.basis === bBtn.dataset.b;
      st.basis = same ? null : bBtn.dataset.b;
      st.action = null; st.result = null; st.error = "";
      say(`第 ${i + 1} 样，依据：${basisMeta(st.basis || "").label || "未选"}`);
      redraw();
      return;
    }
    const aBtn = ev.target.closest ? ev.target.closest(".el-option[data-a]") : null;
    if(aBtn){
      const i = Number(aBtn.dataset.i);
      const st = E.cards[i];
      const def = cardDefs()[i];
      if(!st || !def) return;
      if(!st.basis){ st.error = "先选一个判断依据，再决定扔不扔。"; redraw(); return; }
      const actionId = aBtn.dataset.a;
      let r = null;
      if(def.isApple){
        r = judgeTrial(st.basis, actionId);
        if(!r){ renderMissingPractice(); return; }
        markTrialDone(st.basis, actionId);
      }else{
        r = judgeElderExtra(def.extra.id, st.basis, actionId);
      }
      st.action = actionId;
      st.result = r;
      st.error = "";
      sfxTap();
      say(`第 ${i + 1} 样：${actionId === "discard" ? "选择丢掉" : "选择能吃"}，已揭晓`);
      redraw();
      const again = cardsEl.querySelector(`.el-again[data-i="${i}"]`) || cardsEl.querySelector("#elderAgainBtn");
      if(again && again.scrollIntoView) try{ again.scrollIntoView({ block:"nearest" }); }catch(e){}
      return;
    }
    const againBtn = ev.target.closest ? ev.target.closest(".el-again") : null;
    if(againBtn){
      const i = Number(againBtn.dataset.i);
      const st = E.cards[i];
      if(!st) return;
      sfxTap();
      st.basis = null; st.action = null; st.result = null; st.error = "";
      say(`第 ${i + 1} 样已重置，重新选依据`);
      redraw();
    }
  });

  document.getElementById("elderFontBtn").onclick = ev => {
    sfxTap();
    E.fontBig = !E.fontBig;
    const page = document.getElementById("elderApp");
    if(page) page.classList.toggle("el-big", E.fontBig);
    const btn = ev.currentTarget;
    if(btn) btn.setAttribute("aria-pressed", E.fontBig ? "true" : "false");
    say(E.fontBig ? "字体已放大" : "字体已恢复");
  };
  document.getElementById("elderBackTop").onclick = () => {
    sfxTap();
    try{ history.replaceState({}, "", location.pathname); }catch(e){}
    location.href = location.pathname;
  };
  document.getElementById("elderPickBtn").onclick = () => {
    sfxTap();
    resetCards();
    redraw();
    say("已重置，重新选依据");
  };
  document.getElementById("elderLedgerBtn").onclick = () => { sfxTap(); renderE4(); };
  document.getElementById("elderMagnetBtn").onclick = (ev) => {
    if(ev && ev.preventDefault) ev.preventDefault();
    sfxTap();
    renderMagnet();
  };
}

/* ================================================================
   E4 · 今日账本（大字版，只读，同 §3.1 口径）
================================================================ */
function renderE4(){
  setTitle("今日账本 · 大字版");
  syncUrl("?elder=1&ledger=1");
  const d = ledgerData();
  let body = "";
  let live = "今日账本";
  if(d.state === "active" || d.state === "ended" || d.state === "recent"){
    const recent = d.state === "recent";
    const w = recent ? "最近一局" : "这局";
    if(d.X > 0){
      body = `<section class="el-ledger-card">
        <p class="el-status-chip">${esc(d.statusLabel)}</p>
        <h2 class="el-ledger-line">${esc(w)}，扔掉了 <b class="el-ledger-x">${d.X}</b> 份还能吃的菜。</h2>
        <div class="el-ledger-stats">
          <p class="el-ledger-big">约 <b>${fmtNum(d.Y)}</b> 公斤</p>
          <p class="el-ledger-big">约 <b>${fmtNum(d.Z)}</b> 公斤二氧化碳排放（CO₂e）</p>
        </div>
        <p class="el-ledger-note">${esc(ELDER.ledger.estNote)}</p>
        ${d.legacy ? `<p class="el-ledger-note">旧记录缺少的字段按未记录处理，只按现有日志估算。</p>` : ""}
      </section>`;
      live = `今日账本，${w}扔掉了 ${d.X} 份还能吃的菜`;
    }else{
      body = `<section class="el-ledger-card">
        <p class="el-status-chip">${esc(d.statusLabel)}</p>
        <h2 class="el-ledger-line">${esc(w)}没有扔掉还能吃的菜。</h2>
        <p class="el-ledger-zero"><span class="el-zero-num">0 份</span> · <span class="el-zero-num">0 公斤</span> · <span class="el-zero-num">0 公斤二氧化碳（CO₂e）</span></p>
        <p class="el-ledger-note">${esc(ELDER.ledger.estNote)}</p>
        ${d.legacy ? `<p class="el-ledger-note">旧记录缺少的字段按未记录处理，只按现有日志估算。</p>` : ""}
      </section>`;
      live = `今日账本，${w}没有扔掉还能吃的菜`;
    }
    body += `<div class="el-main-actions">
      <button class="el-btn el-secondary" id="elderBackBottom" type="button">返回</button>
    </div>`;
  }else if(d.state === "startedEmpty"){
    body = `<section class="el-ledger-card">
      <p class="el-status-chip">本局 · 进行中</p>
      <h2 class="el-ledger-line">${esc(ELDER.ledger.startedTitle)}</h2>
      <p class="el-text">${esc(ELDER.ledger.startedText)}</p>
      <div class="el-main-actions">
        <button class="el-btn el-secondary" id="elderBackBottom" type="button">返回</button>
      </div>
    </section>`;
    live = ELDER.ledger.startedTitle;
  }else if(d.state === "error"){
    body = `<section class="el-ledger-card">
      <h2 class="el-ledger-line">${esc(ELDER.ledger.errorTitle)}</h2>
      <p class="el-text">${esc(ELDER.ledger.errorText)}</p>
      <div class="el-main-actions">
        <button class="el-btn el-secondary" id="elderBackBottom" type="button">返回</button>
      </div>
    </section>`;
    live = ELDER.ledger.errorTitle;
  }else{
    body = `<section class="el-ledger-card">
      <h2 class="el-ledger-line">${esc(ELDER.ledger.emptyTitle)}</h2>
      <p class="el-text">${esc(ELDER.ledger.emptyText)}</p>
      <div class="el-main-actions">
        <button class="el-btn el-primary" id="elderTryBtn" type="button">${esc(ELDER.home.pick)}</button>
        <button class="el-btn el-secondary" id="elderBackBottom" type="button">${esc(ELDER.home.back)}</button>
      </div>
    </section>`;
    live = ELDER.ledger.emptyTitle;
  }
  paintPage(`<main class="el-main">
    <header class="el-header">
      <button class="el-btn el-btn-small el-back" id="elderBackTop" type="button">返回</button>
      <p class="el-kicker">大字版 · 只读本机记录</p>
    </header>
    <h1 class="el-title" id="elderTitle" tabindex="-1">${esc(ELDER.ledger.title)}${esc(ELDER.ledger.estTag)}</h1>
    ${body}
  </main>`, live, "E4");
  document.getElementById("elderBackTop").onclick = () => { sfxTap(); renderE0(); };
  const bottom = document.getElementById("elderBackBottom");
  if(bottom) bottom.onclick = () => { sfxTap(); renderE0(); };
  const tryBtn = document.getElementById("elderTryBtn");
  if(tryBtn) tryBtn.onclick = () => {
    sfxTap();
    renderE0();
  };
}

/* ================================================================
   P1 · 给长辈的 A5 冰箱贴 / 打印卡（独立附件，不占 E0 主行动）
================================================================ */
function renderMagnet(){
  const m = ELDER.magnet;
  setTitle("给长辈的冰箱贴 · 大字版");
  syncUrl("?elder=1&magnet=1");
  E.view = "magnet";
  app.innerHTML = `<main class="el-page el-magnet-page" id="elderApp" data-view="magnet">
    <div class="el-magnet-tool no-print">
      <button class="el-btn el-btn-small el-secondary" id="elderMagnetBack" type="button">返回</button>
      <button class="el-btn el-primary" id="elderMagnetPrint" type="button">打印 A5 冰箱贴</button>
    </div>
    <p class="el-magnet-hint no-print">打印预览里选 A5、纵向；A5 竖版 148 × 210 mm 单页，黑白可读。</p>
    <p class="el-warn" id="elMagnetWarn" role="status" hidden>当前浏览器不支持直接打印，请用浏览器菜单打印或保存为 PDF。</p>
    <section class="el-magnet-sheet" id="elderMagnetSheet" aria-label="给长辈的冰箱贴 A5 打印卡">
      <h1>${esc(m.title)}</h1>
      <p class="el-mg-intro">${esc(m.intro)}</p>
      <div class="el-mg-checks">${m.checks.map(x => `<p>${esc(x)}</p>`).join("")}</div>
      <p class="el-mg-unsure">${esc(m.unsure)}</p>
      <div class="el-mg-block">
        <p class="el-mg-head">${esc(m.throwHead)}</p>
        ${m.throwList.map(x => `<p>${esc(x)}</p>`).join("")}
      </div>
      <div class="el-mg-block">
        <p class="el-mg-head">${esc(m.keepHead)}</p>
        ${m.keepList.map(x => `<p>${esc(x)}</p>`).join("")}
      </div>
      <p class="el-mg-remember">${esc(m.remember)}</p>
      <p class="el-mg-boundary">${esc(m.boundary)}</p>
    </section>
    <p class="el-live el-sr" id="elderLive" role="status" aria-live="polite">给长辈的冰箱贴打印卡</p>
  </main>`;
  document.getElementById("elderMagnetBack").onclick = () => { sfxTap(); renderE0(); };
  document.getElementById("elderMagnetPrint").onclick = () => {
    sfxTap();
    if(typeof window.print !== "function"){
      const w = document.getElementById("elMagnetWarn");
      if(w) w.hidden = false;
      return;
    }
    try{ window.print(); }
    catch(e){
      const w = document.getElementById("elMagnetWarn");
      if(w) w.hidden = false;
    }
  };
  try{ document.getElementById("elderMagnetSheet").focus({ preventScroll:true }); }catch(e){}
}

/* ================================================================
   入口（由 main.js 的 boot 调用）
================================================================ */
function bootElder(){
  const q = new URLSearchParams(location.search);
  if(q.get("elder") !== "1") return false;
  sfxPage();
  setTitle(ELDER.docTitle);
  if(q.get("magnet") === "1"){ renderMagnet(); return true; }
  if(q.get("ledger") === "1"){ renderE4(); return true; }
  renderE0();
  return true;
}

export { bootElder };
