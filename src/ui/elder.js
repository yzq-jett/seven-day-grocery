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
import { TRIAL_DONE_KEY, buildTrialDoneRecord, judgeTrial, trialActions, trialBases, trialItem } from "../game/trial.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { setRaw } from "../services/storage.js";
import { app, esc } from "./dom.js";
import { sceneSVG } from "./scenes.js";

let E = { view: "E0", basis: null, action: null, result: null };
/* v4.25：第几样菜（0 苹果、1 米饭、2 花生）；renderE0 重置为 0 */
let elderIdx = 0;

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
function elderActions(){
  return trialActions().map(a => {
    const meta = ELDER.actions.find(x => x.id === a.id);
    return meta ? Object.assign({}, meta) : { id:a.id, label:a.label, hint:a.hint, status:"", text:"" };
  });
}
function actionMeta(id){
  return ELDER.actions.find(x => x.id === id) || { id, label:id, hint:"", status:"", text:"" };
}
function itemReady(){
  return !!trialItem();
}
function appleCopy(){
  return ELDER.apple1;
}
function sceneCount(){
  return 1 + ELDER_EXTRA_SCENES.length;
}
function currentExtra(){
  return elderIdx > 0 ? (ELDER_EXTRA_SCENES[elderIdx - 1] || null) : null;
}
function currentCopy(){
  if(elderIdx === 0) return appleCopy();
  /* 额外场景未重复写的通用问句/提示沿用苹果题的同一套措辞 */
  return Object.assign({}, ELDER.apple1, currentExtra());
}
function currentSceneReady(){
  if(elderIdx === 0) return itemReady();
  const s = currentExtra();
  return !!(s && ITEMS[s.itemId]);
}
function currentArtKey(){
  if(elderIdx === 0){
    const it = trialItem();
    return (it && it.scene) || "apple-bruise";
  }
  const s = currentExtra();
  return (ITEMS[s.itemId] && ITEMS[s.itemId].scene) || s.scene;
}

/* ================================================================
   通用壳层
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

/* ================================================================
   E0 · 大字版首页
================================================================ */
function renderE0(){
  elderIdx = 0;
  E = { view:"E0", basis:null, action:null, result:null };
  setTitle(ELDER.docTitle);
  syncUrl("?elder=1");
  paintPage(`<main class="el-main" id="elderMain">
    <h1 class="el-title" id="elderTitle" tabindex="-1">${esc(ELDER.title)}</h1>
    <p class="el-lead">${esc(ELDER.lead[0])}<br>${esc(ELDER.lead[1])}</p>
    <div class="el-main-actions" role="group" aria-label="主行动">
      <button class="el-btn el-primary" id="elderPickBtn" type="button">${esc(ELDER.home.pick)}</button>
      <button class="el-btn el-secondary" id="elderLedgerBtn" type="button">${esc(ELDER.home.ledger)}</button>
      <button class="el-btn el-tertiary" id="elderBackBtn" type="button" aria-label="返回普通版首页">${esc(ELDER.home.back)}</button>
    </div>
    <p class="el-hint">今天看三样：磕碰苹果 · 隔夜米饭 · 变色花生</p>
    <p class="el-rule">先看依据，再决定扔不扔。</p>
    <p class="el-boundary-long">这是食品安全科普，不是医疗建议，也不能代替医生或专业机构的判断。</p>
    <a class="el-magnet-link" id="elderMagnetBtn" href="?elder=1&amp;magnet=1">${esc(ELDER.home.magnet)}</a>
  </main>`, "大字版首页", "E0");
  document.getElementById("elderPickBtn").onclick = () => {
    sfxTap();
    elderIdx = 0;
    if(!itemReady()){ renderMissingPractice(); return; }
    E.basis = null; E.action = null; E.result = null;
    renderE1();
  };
  document.getElementById("elderLedgerBtn").onclick = () => { sfxTap(); renderE4(); };
  document.getElementById("elderBackBtn").onclick = () => {
    sfxTap();
    try{ history.replaceState({}, "", location.pathname); }catch(e){}
    location.href = location.pathname;
  };
  document.getElementById("elderMagnetBtn").onclick = (ev) => {
    if(ev && ev.preventDefault) ev.preventDefault();
    sfxTap();
    renderMagnet();
  };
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
   E1 · 第 1 步：选依据
================================================================ */
function renderE1(){
  if(!currentSceneReady()){ renderMissingPractice(); return; }
  syncUrl("?elder=1");
  const copy = currentCopy();
  let art = sceneSVG(currentArtKey());
  art = art.replace('alt="货品插画"', `alt="${esc(copy.imageAlt)}"`);
  const bases = trialBases().map(b => basisMeta(b.id));
  const kicker = `第 ${elderIdx + 1} 样 / 共 ${sceneCount()} 样 · 第 1 步，共 3 步`;
  paintPage(`<main class="el-main">
    <header class="el-header">
      <button class="el-btn el-btn-small el-back" id="elderBackTop" type="button">返回</button>
      <p class="el-kicker">${esc(kicker)}</p>
    </header>
    <h1 class="el-title" id="elderTitle" tabindex="-1">${esc(copy.step1Title)}</h1>
    <p class="el-text">${esc(copy.step1Text)}</p>
    <figure class="el-figure">${art}</figure>
    <p class="el-clues">${esc(copy.clues)}</p>
    <p class="el-question">${esc(copy.askBasis)}</p>
    <div class="el-options" role="group" aria-label="判断依据（选一条）">
      ${bases.map(b => `<button class="el-btn el-option" type="button" data-b="${esc(b.id)}">
        <b>${esc(b.label)}</b><small>${esc(b.hint)}</small>
      </button>`).join("")}
    </div>
    <p class="el-tip">${esc(copy.basisTip)}</p>
  </main>`, "第 1 步，共 3 步", "E1");
  document.getElementById("elderBackTop").onclick = () => { sfxTap(); renderE0(); };
  app.querySelectorAll(".el-option[data-b]").forEach(btn => {
    btn.onclick = () => {
      sfxTap();
      E.basis = btn.dataset.b;
      E.action = null; E.result = null;
      renderE2();
    };
  });
}

/* ================================================================
   E2 · 第 2 步：选处置
================================================================ */
function renderE2(){
  if(!currentSceneReady()){ renderMissingPractice(); return; }
  syncUrl("?elder=1");
  const copy = currentCopy();
  const picked = E.basis ? basisMeta(E.basis) : { label:"—" };
  const acts = elderActions();
  const kicker = `第 ${elderIdx + 1} 样 / 共 ${sceneCount()} 样 · 第 2 步，共 3 步`;
  paintPage(`<main class="el-main">
    <header class="el-header">
      <button class="el-btn el-btn-small el-back" id="elderBackTop" type="button">返回</button>
      <p class="el-kicker">${esc(kicker)}</p>
    </header>
    <h1 class="el-title" id="elderTitle" tabindex="-1">${esc(copy.step2Title || ELDER.apple1.step2Title)}</h1>
    <p class="el-text">你刚才选的依据：<b>${esc(picked.label)}</b>。还可以回上一步改。</p>
    <div class="el-options" role="group" aria-label="处置（选一条）">
      ${acts.map(a => `<button class="el-btn el-option" type="button" data-a="${esc(a.id)}">
        <b>${esc(a.label)}</b><small>${esc(a.hint)}</small>
      </button>`).join("")}
    </div>
    <div class="el-nav">
      <button class="el-btn el-secondary" id="elderPrevBtn" type="button">上一步</button>
      <button class="el-btn el-tertiary" id="elderBackBottom" type="button">返回</button>
    </div>
  </main>`, "第 2 步，共 3 步", "E2");
  document.getElementById("elderBackTop").onclick = () => { sfxTap(); renderE0(); };
  document.getElementById("elderBackBottom").onclick = () => { sfxTap(); renderE0(); };
  document.getElementById("elderPrevBtn").onclick = () => { sfxTap(); renderE1(); };
  app.querySelectorAll(".el-option[data-a]").forEach(btn => {
    btn.onclick = () => {
      sfxTap();
      const actionId = btn.dataset.a;
      if(elderIdx === 0){
        const r = judgeTrial(E.basis, actionId);
        if(!r){ renderMissingPractice(); return; }
        E.action = actionId;
        E.result = r;
        markTrialDone(E.basis, actionId);
        renderE3();
        return;
      }
      const scene = currentExtra();
      const r = judgeElderExtra(scene.id, E.basis, actionId);
      E.action = actionId;
      E.result = r;
      renderE3();
    };
  });
}

/* ================================================================
   E3 · 第 3 步：揭晓与一句解释
================================================================ */
function renderE3(){
  if(!currentSceneReady() || !E.result || !E.action){ renderE1(); return; }
  syncUrl("?elder=1");
  const copy = currentCopy();
  const r = E.result;
  const bm = basisMeta(E.basis);
  const isApple = elderIdx === 0;
  const extra = isApple ? null : currentExtra();
  const am = isApple ? actionMeta(E.action) : ((extra.actionFb && extra.actionFb[E.action]) || { label:E.action, status:"", text:"" });
  const basisOk = !!r.basisOk;
  const basisFb = isApple
    ? (ELDER.basisFeedback[E.basis] || r.basisNote || "")
    : (r.basisText || "");
  const actionFb = isApple
    ? (am.text || (r.actionNote && r.actionNote.text) || "")
    : (r.actionText || "");
  const actionStatus = am.status || "";
  const isLast = elderIdx >= sceneCount() - 1;
  const kicker = `第 ${elderIdx + 1} 样 / 共 ${sceneCount()} 样 · 第 3 步，共 3 步`;
  const nextLabel = isLast ? "三样看完了，回首页" : "再看下一袋 →";
  const extraNote = isApple ? "" : `<p class="el-note">第 1 袋的练习标记已记录，后两袋只在这次浏览里练习，不另存记录。</p>`;
  paintPage(`<main class="el-main">
    <header class="el-header">
      <button class="el-btn el-btn-small el-back" id="elderBackTop" type="button">返回</button>
      <p class="el-kicker">${esc(kicker)}</p>
    </header>
    <h1 class="el-title" id="elderTitle" tabindex="-1">${esc(copy.step3Title)}</h1>
    <p class="el-text"><b>为什么：</b>${esc(copy.why)}</p>
    <div class="el-reveal">
      <div class="el-reveal-block">
        <p class="el-result-line">你选的依据：${esc(bm.label)} · <b class="${basisOk ? "el-good" : "el-warn"}">${basisOk ? "站得住" : "不太准"}</b></p>
        <p class="el-feedback">${esc(basisFb)}</p>
      </div>
      <div class="el-reveal-block">
        <p class="el-result-line">你选的处理：${esc(am.label)} · <b class="${actionStatus === "合适" ? "el-good" : "el-warn"}">${esc(actionStatus)}</b></p>
        <p class="el-feedback">${esc(actionFb)}</p>
      </div>
    </div>
    <p class="el-memory"><b>一句话记住：</b>${esc(copy.memory)}</p>
    <p class="el-limit">${esc(copy.limit)}</p>
    <div class="el-main-actions">
      <button class="el-btn el-primary" id="elderNextBtn" type="button">${esc(nextLabel)}</button>
      <button class="el-btn el-secondary" id="elderAgainBtn" type="button">重练这一袋</button>
      <button class="el-btn el-tertiary" id="elderBackBottom" type="button">返回</button>
    </div>
    ${extraNote}
  </main>`, "第 3 步，共 3 步", "E3");
  document.getElementById("elderBackTop").onclick = () => { sfxTap(); renderE0(); };
  document.getElementById("elderBackBottom").onclick = () => { sfxTap(); renderE0(); };
  document.getElementById("elderNextBtn").onclick = () => {
    sfxTap();
    if(elderIdx >= sceneCount() - 1){ renderE0(); return; }
    E.basis = null; E.action = null; E.result = null;
    elderIdx += 1;
    renderE1();
  };
  document.getElementById("elderAgainBtn").onclick = () => {
    sfxTap();
    E.basis = null; E.action = null; E.result = null;
    renderE1();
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
    elderIdx = 0;
    if(!itemReady()){ renderMissingPractice(); return; }
    E.basis = null; E.action = null; E.result = null;
    renderE1();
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
