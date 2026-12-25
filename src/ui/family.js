/* 家庭带回家卡（?family=1 / ?family=print）+ 教师端家庭参与区块
   约束：
   - 全程本机运行：零 /api 请求、零 AI 调用、零第三方统计；
   - 只读写 qcr_familycard_run_v1 与 qcr_familycard_v1；
   - 不读写正式存档、成就、课堂记录等既有 qcr_* 键；
   - 不计分、不排名、不展示正确率；教师端只统计份数、不保存答案。 */
import {
  FAMILY, FAMILY_BASIS_OPTIONS, FAMILY_ACTION_OPTIONS, FAMILY_QUESTIONS, FAMILY_CARD
} from "../data/family.js";
import { ITEMS } from "../data/items.js";
import {
  answersComplete, parseReceipt, createReceipt,
  loadStore, saveStore, clearStore,
  loadRun, saveRun, clearRun, newDraftRun, submitRun,
  importReceipts, counts
} from "../game/family.js";
import { S, setS } from "../game/state.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { app, downloadData, esc } from "./dom.js";
import { copyText } from "./modules.js";
import { itemSVG } from "./scenes.js";

let familyRunSaved = true;
let teacherReport = null;
let teacherFlash = "";

/* ================================================================
   工具
================================================================ */
function setTitle(t){ try{ document.title = t ? `${t} · 七日菜店` : "七日菜店"; }catch(e){} }
function basisLabel(id){
  const x = FAMILY_BASIS_OPTIONS.find(o => o.id === id);
  return x ? x.label : "未选";
}
function actionLabel(id){
  const x = FAMILY_ACTION_OPTIONS.find(o => o.id === id);
  return x ? x.label : "未选";
}
function getPair(answers, itemId){
  const p = answers && answers[itemId];
  return Array.isArray(p) ? p : [null, null];
}
function pairComplete(p){ return Array.isArray(p) && p.length === 2
  && FAMILY_BASIS_OPTIONS.some(o => o.id === p[0]) && FAMILY_ACTION_OPTIONS.some(o => o.id === p[1]); }
function familyUrl(){ return location.pathname + "?family=1"; }
function printUrl(){ return location.pathname + "?family=print"; }
function homeUrl(){ return location.pathname; }

/* ================================================================
   入口（由 main.js 的 boot 调用）
================================================================ */
function bootFamily(){
  const q = new URLSearchParams(location.search);
  const v = q.get("family");
  const isPrint = v === "print" || q.get("print") === "1";
  if(v === "1" || isPrint){
    sfxPage();
    setS(null);
    if(isPrint){ openFamilyPrint(); return true; }
    setTitle("家庭带回家卡");
    const run = loadRun();
    familyRunSaved = true;
    if(run && run.stage === "submitted") renderFamilyResult(run);
    else renderFamilyLanding(run);
    return true;
  }
  return false;
}

/* ================================================================
   落地页
================================================================ */
function renderFamilyLanding(run){
  setTitle("家庭带回家卡");
  const hasDraft = !!(run && run.stage === "answering");
  const previewScenes = FAMILY_QUESTIONS.map((q, i) => `<article class="fm-pv-scene">
    <div class="fm-pv-art">${ITEMS[q.itemId] ? itemSVG(q.itemId, { label:q.shortTitle }) : ""}</div>
    <div class="fm-pv-main">
      <div class="fm-pv-top"><span>场景 ${i + 1}</span><b>${esc(q.shortTitle)}</b></div>
      <p class="fm-pv-story">${esc(q.story)}</p>
      <p class="fm-pv-clues">${q.clues.map(c => `<span>${esc(c)}</span>`).join("")}</p>
      <div class="fm-pv-lines"><span>我选依据：________</span><span>我选处置：________</span></div>
    </div>
  </article>`).join("");
  const memories = FAMILY_QUESTIONS.map(q => `<p><b>${esc(q.shortTitle)}</b>：${esc(q.memory)}</p>`).join("");
  const howto = FAMILY_CARD.howto.map(h => `<li><i>${esc(h.n)}</i><div><b>${esc(h.title)}</b><span>${esc(h.text)}</span></div></li>`).join("");
  app.innerHTML = `<div class="fc-page fm-page fm-v429">
    <div class="fc-topbar fm-v429-top">
      <span class="fc-kicker">七日菜店 · 家庭版</span>
      <div class="fm-v429-top-btns">
        <button class="fc-linkbtn" id="fmPrintLink" type="button">打印 A5 家庭卡</button>
        <button class="fc-linkbtn" id="fmHomeLink" type="button">回首页</button>
      </div>
    </div>
    <header class="fm-v429-head">
      <div>
        <h1 class="fc-h1">带回家，一起判三样</h1>
        <p class="fm-subtitle">${esc(FAMILY_CARD.landingSub)}</p>
      </div>
      <span class="fm-stamp" aria-hidden="true">${esc(FAMILY_CARD.stampLanding)}</span>
    </header>
    <main class="fm-v429-grid">
      <section class="fm-v429-left" aria-label="家庭卡正面预览">
        <div class="fm-pv-card">
          <div class="fm-pv-head"><span>${esc(FAMILY_CARD.previewHeadLeft)}</span><span>${esc(FAMILY_CARD.previewHeadRight)}</span></div>
          <div class="fm-pv-title-row">
            <div>
              <h2>${esc(FAMILY_CARD.title)}</h2>
              <p>${esc(FAMILY_CARD.introLine)}</p>
            </div>
            <span class="fm-pv-stamp" aria-hidden="true">${esc(FAMILY_CARD.stampFront)}</span>
          </div>
          <div class="fm-pv-scenes">${previewScenes}</div>
          <section class="fm-pv-back">
            <b>${esc(FAMILY_CARD.memoryTitle)}</b>
            <div class="fm-pv-memories">${memories}</div>
          </section>
          <p class="fm-pv-foot">${esc(FAMILY_CARD.previewFoot)}</p>
        </div>
        ${hasDraft ? `<p class="fc-resume">本机有一份未完成的草稿，可以继续上次填写，或重新开始。</p>` : ""}
        <div class="fc-actions fm-v429-actions">
          ${hasDraft
            ? `<button class="btn fc-primary" id="fmContinueBtn" type="button">继续上次填写</button>
               <button class="btn ghost" id="fmRestartBtn" type="button">重新开始</button>`
            : `<button class="btn fc-primary" id="fmStartBtn" type="button">开始 3 题</button>`}
          <button class="btn ghost" id="fmPrintBtn" type="button">打印 A5 家庭卡（正反面）</button>
        </div>
        <p class="fc-privacy">全程在本机完成：不用登录、不写姓名、不上传任何内容，也不会影响你的游戏存档和课堂记录。</p>
        <p class="fc-disclaimer">${esc(FAMILY_CARD.landingFoot)}</p>
      </section>
      <aside class="fm-v429-side">
        <section class="fm-side-card fm-side-receipt">
          <h3>· ${esc(FAMILY_CARD.receiptTitle)}</h3>
          <p class="fm-side-kicker">${esc(FAMILY_CARD.receiptKicker)}</p>
          <div class="fm-code-box" aria-label="回执码版式图示">FM1- · · · ·</div>
          <p class="fm-side-hint">${esc(FAMILY_CARD.receiptHint)}</p>
          <button class="btn fc-primary fm-receipt-copy" disabled>${esc(FAMILY_CARD.receiptCopy)}</button>
        </section>
        <section class="fm-side-card">
          <h3>· ${esc(FAMILY_CARD.howtoTitle)}</h3>
          <ol class="fm-howto">${howto}</ol>
        </section>
        <button class="btn ghost fm-wechat-btn" id="fmStartSide" type="button">${esc(FAMILY_CARD.wechatBtn)}</button>
      </aside>
    </main>
  </div>`;
  document.getElementById("fmHomeLink").onclick = () => { sfxTap(); setS(null); location.href = homeUrl(); };
  document.getElementById("fmPrintLink").onclick = () => { sfxTap(); location.href = printUrl(); };
  document.getElementById("fmPrintBtn").onclick = () => { sfxTap(); location.href = printUrl(); };
  const startFresh = () => {
    clearRun();
    const nr = newDraftRun();
    familyRunSaved = saveRun(nr);
    renderQuestion(nr);
  };
  const sb = document.getElementById("fmStartBtn");
  if(sb) sb.onclick = () => { sfxTap(); startFresh(); };
  const ss = document.getElementById("fmStartSide");
  if(ss) ss.onclick = () => { sfxTap(); hasDraft ? renderQuestion(run) : startFresh(); };
  const cb = document.getElementById("fmContinueBtn");
  if(cb) cb.onclick = () => { sfxTap(); renderQuestion(run); };
  const rb = document.getElementById("fmRestartBtn");
  if(rb) rb.onclick = () => { sfxTap(); startFresh(); };
}

/* ================================================================
   答题（3 屏，顺序固定）
================================================================ */
function renderQuestion(run){
  setTitle("家庭带回家卡");
  const order = FAMILY_QUESTIONS;
  let cursor = Number.isInteger(run.cursor) ? run.cursor : 0;
  cursor = Math.max(0, Math.min(order.length - 1, cursor));
  run.cursor = cursor;
  if(!run.answers || typeof run.answers !== "object") run.answers = {};
  const q = order[cursor];
  const pair = getPair(run.answers, q.itemId);
  const pickedBasis = FAMILY_BASIS_OPTIONS.some(o => o.id === pair[0]) ? pair[0] : null;
  const pickedAction = FAMILY_ACTION_OPTIONS.some(o => o.id === pair[1]) ? pair[1] : null;
  const both = !!(pickedBasis && pickedAction);
  const isLast = cursor === order.length - 1;
  const dots = order.map((qq, i) => {
    const p = getPair(run.answers, qq.itemId);
    return `<i class="${i === cursor ? "cur" : pairComplete(p) ? "done" : ""}"></i>`;
  }).join("");

  /* 注意：答题 DOM 不出现真实状态、答案键、解释、出处、得分 */
  const art = ITEMS[q.itemId] ? itemSVG(q.itemId) : "";
  app.innerHTML = `<div class="fc-page fm-page fm-quiz-page">
    <div class="fc-topbar">
      <span class="fc-kicker">家庭卡 · ${cursor + 1}/3</span>
      <span class="fc-code">匿名 · 不计分</span>
      <button class="fc-linkbtn" id="fmQuizExit" type="button">保存并退出</button>
    </div>
    <div class="fc-progress" aria-hidden="true">${dots}</div>
    <main class="fm-quiz-wrap">
      <h1 class="sr-only">家庭带回家卡 · 第 ${cursor + 1} 题</h1>
      <section class="fc-card fm-scene-card">
        <span class="fc-tag">${esc(q.num)}</span>
        ${art ? `<div class="fm-art" aria-hidden="true">${art}</div>` : ""}
        <h2 class="fc-qname">${esc(q.num)}｜${esc(q.title)}</h2>
        <p class="fm-story">${esc(q.story)}</p>
        <p class="fm-clues"><b>线索：</b></p>
        <div class="fc-info-chips">${q.clues.map(c => `<span>${esc(c)}</span>`).join("")}</div>
      </section>
      <section class="fc-card fm-answer-card">
        <div class="fc-group" role="group" aria-label="最直接的依据（五选一）">
          <h3>① 最直接的依据（单选）</h3>
          <div class="fm-opts fm-basis-opts">
            ${FAMILY_BASIS_OPTIONS.map(o => `<button class="fc-opt fm-opt${pickedBasis === o.id ? " on" : ""}" type="button" data-b="${o.id}" aria-pressed="${pickedBasis === o.id ? "true" : "false"}"><b>${esc(o.label)}</b></button>`).join("")}
          </div>
        </div>
        <div class="fc-group" role="group" aria-label="最合适的处置（五选一）">
          <h3>② 最合适的处置（单选，先选依据后可选）</h3>
          <div class="fm-opts fm-action-opts">
            ${FAMILY_ACTION_OPTIONS.map(o => `<button class="fc-opt fm-opt${pickedAction === o.id ? " on" : ""}" type="button" data-a="${o.id}" ${!pickedBasis ? "disabled" : ""} aria-pressed="${pickedAction === o.id ? "true" : "false"}"><b>${esc(o.label)}</b></button>`).join("")}
          </div>
        </div>
        <p class="fc-quiz-note">两问都选中后才可进入下一题；答题中不显示对错、解释或出处。可返回上一题修改。</p>
        <div class="fc-quiz-nav">
          <button class="btn ghost" id="fmPrev" type="button" ${cursor === 0 ? "disabled" : ""}>← 上一题</button>
          <button class="btn fc-primary" id="fmNext" type="button" ${!both ? "disabled" : ""}>${isLast ? "提交，看看背面答案" : "下一题 →"}</button>
        </div>
      </section>
    </main>
  </div>`;

  document.getElementById("fmQuizExit").onclick = () => { sfxTap(); saveRun(run); renderFamilyLanding(run); };
  app.querySelectorAll(".fm-basis-opts .fm-opt").forEach(btn => {
    btn.onclick = () => {
      sfxTap();
      const old = getPair(run.answers, q.itemId);
      const keepAction = FAMILY_ACTION_OPTIONS.some(o => o.id === old[1]) ? old[1] : null;
      run.answers[q.itemId] = [btn.dataset.b, keepAction];
      familyRunSaved = saveRun(run);
      renderQuestion(run);
    };
  });
  app.querySelectorAll(".fm-action-opts .fm-opt").forEach(btn => {
    btn.onclick = () => {
      if(btn.disabled || !pickedBasis) return;
      sfxTap();
      run.answers[q.itemId] = [pickedBasis, btn.dataset.a];
      familyRunSaved = saveRun(run);
      renderQuestion(run);
    };
  });
  document.getElementById("fmPrev").onclick = () => {
    sfxTap();
    if(cursor > 0){ run.cursor = cursor - 1; familyRunSaved = saveRun(run); renderQuestion(run); }
  };
  document.getElementById("fmNext").onclick = () => {
    if(!both) return;
    sfxTap();
    if(!isLast){
      run.cursor = cursor + 1;
      familyRunSaved = saveRun(run);
      renderQuestion(run);
      return;
    }
    if(!answersComplete(run.answers)) return;
    const submitted = submitRun(run);
    if(submitted.stage !== "submitted") return;
    familyRunSaved = saveRun(submitted);
    submitted.saved = familyRunSaved;
    renderFamilyResult(submitted);
  };
}

/* ================================================================
   提交后：对照参考判断 + 回执
================================================================ */
function renderFamilyResult(run){
  const parsed = parseReceipt(run && run.receipt);
  if(!parsed.ok){ clearRun(); renderFamilyLanding(null); return; }
  setTitle("家庭带回家卡 · 回执");
  const answers = run.answers || {};
  const reviews = FAMILY_QUESTIONS.map((q, i) => {
    const p = getPair(answers, q.itemId);
    const selBasis = basisLabel(p[0]);
    const selAction = actionLabel(p[1]);
    const refBasis = q.refBasisLabel || basisLabel(q.basis);
    const refAction = actionLabel(q.action);
    let note = "";
    if(p[0] !== q.basis){
      if(q.altBases.includes(p[0])){
        note = `你选的「${selBasis}」也是可接受线索；本题参考的是最直接的「${refBasis}」。`;
      }else{
        note = `本题参考的是最直接的「${refBasis}」，可以一起看看下面的解释。`;
      }
    }
    return `<article class="fm-review" data-scene="${esc(q.id)}">
      <h3>${esc(q.num)}｜${esc(q.shortTitle)}</h3>
      <div class="fm-compare">
        <div class="fm-pick"><span>你家选</span><b>${esc(selBasis)} → ${esc(selAction)}</b></div>
        <div class="fm-ref"><span>参考判断</span><b>${esc(refBasis)} → ${esc(refAction)}</b></div>
      </div>
      ${note ? `<p class="fm-note">${esc(note)}</p>` : ""}
      <p class="fm-why"><b>为什么：</b>${esc(q.why)}</p>
      <p class="fm-source"><b>出处：</b>${esc(q.source)}｜${esc(q.level)}</p>
    </article>`;
  }).join("");

  app.innerHTML = `<div class="fc-page fm-page fm-result-page">
    <div class="fc-topbar">
      <span class="fc-kicker">填完了｜对一对背面答案</span>
      <span class="fc-code">匿名 · 不计分</span>
    </div>
    <main class="fc-card fc-narrow fm-result-card">
      <h1 class="fc-h1">填完了｜对一对背面答案</h1>
      <p class="fc-lede">这里不计分、不排名；选到其他可接受线索也不算错，只是本题参考的是最直接那一条。下面三组答案与卡面背面对应。</p>
      ${familyRunSaved === false ? `<p class="fc-warn">本机存储不可用：刷新后无法恢复本次回执，请提交后立即复制保存。</p>` : ""}
      <div class="fm-reviews">${reviews}</div>
      <section class="fm-receipt-box">
        <h3>你的家庭回执码</h3>
        <p class="fc-receipt-explain">把这串代码复制发给老师，老师粘贴后只会统计家庭参与了多少份，不会公开你家的选择。</p>
        <textarea id="fmReceiptCode" class="fc-receipt-code fm-receipt-code" readonly rows="4" aria-label="家庭回执码">${esc(run.receipt)}</textarea>
        <div class="fm-receipt-tools">
          <button class="btn fc-primary" id="fmCopyReceipt" type="button">复制回执码</button>
          <button class="btn ghost" id="fmDownloadReceipt" type="button">下载回执 .txt</button>
        </div>
        <p class="fc-receipt-note">只含 3 题选项与随机编号，不含姓名、学校、班级或设备信息；老师只统计份数，不排名、不公布分数。</p>
        <p class="fc-copy-msg" id="fmCopyMsg" role="status" aria-live="polite"></p>
      </section>
      <section class="fc-card fm-next-card">
        <h3>带回家接着做（二选一）</h3>
        <div class="fm-next-actions">
          <button class="btn fc-primary" id="fmElderBtn" type="button">和家人再练 3 样（大字版）→</button>
          <button class="btn ghost" id="fmMagnetBtn" type="button">打印厨房冰箱贴小卡</button>
        </div>
      </section>
      <div class="fc-actions">
        <button class="btn ghost" id="fmAgainBtn" type="button">再填一份</button>
        <button class="btn ghost" id="fmResultPrintBtn" type="button">打印 A5 家庭卡</button>
        <button class="fc-linkbtn" id="fmResultHome" type="button">回首页</button>
      </div>
      <p class="fc-disclaimer">只作科普练习，不替代专业判断；拿不准就不吃。</p>
    </main>
  </div>`;

  const copy = () => {
    copyText(run.receipt).then(ok => {
      const msg = document.getElementById("fmCopyMsg");
      if(ok){
        if(msg) msg.textContent = "已复制。把它交给老师，只用于统计家庭参与份数。";
      }else{
        const ta = document.getElementById("fmReceiptCode");
        if(ta){ try{ ta.focus(); ta.select(); }catch(e){} }
        if(msg) msg.textContent = "复制失败，已全选回执码，请手动复制。";
      }
    });
  };
  document.getElementById("fmCopyReceipt").onclick = () => { sfxTap(); copy(); };
  document.getElementById("fmDownloadReceipt").onclick = () => {
    sfxTap();
    downloadData(run.receipt + "\n", `family_receipt_${run.rid}.txt`, "text/plain;charset=utf-8");
  };
  document.getElementById("fmAgainBtn").onclick = () => {
    sfxTap();
    let ok = true;
    try{ ok = window.confirm("会生成新回执，同一家庭建议只交 1 份"); }catch(e){ ok = true; }
    if(!ok) return;
    clearRun();
    const nr = newDraftRun();
    familyRunSaved = saveRun(nr);
    renderQuestion(nr);
  };
  document.getElementById("fmResultPrintBtn").onclick = () => { sfxTap(); location.href = printUrl(); };
  document.getElementById("fmElderBtn").onclick = () => { sfxTap(); location.href = location.pathname + "?elder=1"; };
  document.getElementById("fmMagnetBtn").onclick = () => { sfxTap(); location.href = location.pathname + "?elder=1&magnet=1"; };
  document.getElementById("fmResultHome").onclick = () => {
    sfxTap();
    clearRun();
    setS(null);
    location.href = homeUrl();
  };
}

/* ================================================================
   A5 家庭卡打印页（?family=print）
================================================================ */
function printSheetFront(){
  const qs = FAMILY_QUESTIONS.map((q, i) => `<article class="a5-scene">
    <div class="a5-scene-head">
      <span class="a5-num">${i + 1}</span>
      <h2>${esc(q.num)}｜${esc(q.title)}</h2>
      <span class="a5-art" aria-hidden="true">${ITEMS[q.itemId] ? itemSVG(q.itemId, { label:q.shortTitle }) : ""}</span>
    </div>
    <p class="a5-story">${esc(q.story)}</p>
    <p class="a5-clues"><b>线索：</b>${esc(q.clues.join(" · "))}</p>
    <p class="a5-ask">① 最直接的依据（单选）</p>
    <div class="a5-opts">${FAMILY_BASIS_OPTIONS.map(o => `<span>□${esc(o.label)}</span>`).join("")}</div>
    <p class="a5-ask">② 最合适的处置（单选）</p>
    <div class="a5-opts">${FAMILY_ACTION_OPTIONS.map(o => `<span>□${esc(o.label)}</span>`).join("")}</div>
  </article>`).join("");
  const memories = FAMILY_QUESTIONS.map(q => `<p><b>${esc(q.shortTitle)}</b>：${esc(q.memory)}</p>`).join("");
  return `<section class="a5-sheet a5-front" id="a5Front" aria-label="家庭带回家卡 正面">
    <header class="a5-head"><span>${esc(FAMILY_CARD.previewHeadLeft)}</span><span>${esc(FAMILY_CARD.previewHeadRight)}</span></header>
    <div class="a5-title-row">
      <div>
        <h1 class="a5-title">${esc(FAMILY_CARD.title)}</h1>
        <p class="a5-intro-line">${esc(FAMILY_CARD.introLine)}</p>
      </div>
      <span class="a5-stamp" aria-hidden="true">${esc(FAMILY_CARD.stampFront)}</span>
    </div>
    <p class="a5-intro">${esc(FAMILY_CARD.intro)}</p>
    <p class="a5-tip">${esc(FAMILY_CARD.tip)}</p>
    <div class="a5-scenes">${qs}</div>
    <section class="a5-memory">
      <b>${esc(FAMILY_CARD.memoryTitle)}</b>
      <div class="a5-memory-grid">${memories}</div>
    </section>
    <footer class="a5-foot">
      <div>
        <p>${esc(FAMILY_CARD.frontFoot)}</p>
        <p class="a5-preview-foot">${esc(FAMILY_CARD.previewFoot)}</p>
        <p class="a5-turn">${esc(FAMILY_CARD.turn)}</p>
      </div>
      <div class="a5-qr" role="img" aria-label="二维码预留位 18×18 毫米"><span>二维码位</span><span>18×18 mm</span></div>
    </footer>
  </section>`;
}
function printSheetBack(){
  const as = FAMILY_QUESTIONS.map((q, i) => `<article class="a5-answer">
    <div class="a5-scene-head">
      <span class="a5-num">${i + 1}</span>
      <h2>${esc(q.num)}｜${esc(q.shortTitle)}</h2>
      <span class="a5-art" aria-hidden="true">${ITEMS[q.itemId] ? itemSVG(q.itemId, { label:q.shortTitle }) : ""}</span>
    </div>
    <p class="a5-ans"><b>答案：</b>${esc(q.refBasisLabel)} → ${esc(actionLabel(q.action))}</p>
    <p class="a5-why"><b>为什么：</b>${esc(q.why)}</p>
    <p class="a5-memory-line"><b>一句话记住：</b>${esc(q.memory)}</p>
    <p class="a5-src"><b>出处：</b>${esc(q.source)}｜${esc(q.level)}</p>
  </article>`).join("");
  return `<section class="a5-sheet a5-back" id="a5Back" aria-label="家庭带回家卡 背面">
    <header class="a5-head"><span>${esc(FAMILY_CARD.backTitle)}</span><span>${esc(FAMILY_CARD.headerRight)}</span></header>
    <div class="a5-back-title-row"><h2 class="a5-back-h">和家人一起看：三题参考答案</h2><span class="a5-stamp" aria-hidden="true">先揭晓</span></div>
    <div class="a5-answers">${as}</div>
    <footer class="a5-back-foot">
      <p class="a5-return">${esc(FAMILY_CARD.backFoot)}</p>
      <p class="a5-boundary">${esc(FAMILY_CARD.boundary)}</p>
    </footer>
  </section>`;
}
function openFamilyPrint(){
  setTitle("家庭带回家卡 · A5 打印");
  app.innerHTML = `<div class="fm-print-page">
    <div class="fm-print-toolbar no-print">
      <div>
        <h1>家庭带回家卡 · A5 打印页</h1>
        <p>正面 3 个场景（学生带回家填写），背面参考答案与出处；A5 竖版 148 × 210 mm，双面黑白可辨，不设姓名栏。</p>
        <p class="fm-print-hint">打印时选择 A5、双面长边翻页；在打印对话框把目标打印机改为「另存为 PDF」即可直接导出 PDF，无需安装插件。</p>
      </div>
      <div class="fm-print-actions">
        <button class="btn fc-primary" id="fmPrintNow" type="button">打印 / 另存为 PDF</button>
        <button class="btn ghost" id="fmPrintBackFamily" type="button">返回家庭版</button>
        <button class="btn ghost" id="fmPrintBackLesson" type="button">返回课堂结果</button>
      </div>
    </div>
    <main class="fm-print-stage">
      ${printSheetFront()}
      ${printSheetBack()}
    </main>
  </div>`;
  document.getElementById("fmPrintNow").onclick = () => { sfxTap(); try{ window.print(); }catch(e){} };
  document.getElementById("fmPrintBackFamily").onclick = () => { sfxTap(); location.href = familyUrl(); };
  document.getElementById("fmPrintBackLesson").onclick = () => { sfxTap(); location.href = location.pathname + "?lesson=result"; };
}

/* ================================================================
   教师端课堂结果页：家庭参与（只计份数）
================================================================ */
function familyTeacherInnerHTML(){
  const store = loadStore();
  const c = counts(store);
  const paper = c.paper;
  const totalLine = paper == null
    ? `<p class="fc-family-total" id="fcFamilyTotal">线上 ${c.online} 份 ｜ 纸质卡未记录</p>`
    : `<p class="fc-family-total" id="fcFamilyTotal">家庭参与份数：${c.total} 份</p>
       <p class="fc-family-eq" id="fcFamilyEq">合计 ${c.total} 份（线上 ${c.online} + 纸质 ${paper}）</p>`;
  const rep = teacherReport;
  let reportHTML = "";
  if(rep){
    const inv = rep.invalid || [];
    const errs = inv.slice(0, 5).map(e => `<li>第 ${e.index} 条：${esc(e.reason)}</li>`).join("");
    reportHTML = `<div class="fc-family-report" role="status" aria-live="polite">
      <p>新增 <b>${rep.added}</b> · 重复 <b>${rep.duplicate}</b> · 无效 <b>${inv.length}</b>${rep.conflict ? `（重复中含冲突 <b>${rep.conflict}</b> 条：同 rid 不同内容，保留首条）` : ""}</p>
      ${inv.length > 5 ? `<p class="fc-flow-note">仅列出前 5 条无效原因（共 ${inv.length} 条）。</p>` : ""}
      ${errs ? `<ul class="fc-import-errors">${errs}</ul>` : ""}
      ${rep.saved === false ? `<p class="fc-warn">本机存储不可用：本次计数刷新后会丢失。</p>` : ""}
    </div>`;
  }
  const flash = teacherFlash ? `<p class="fc-copy-msg" role="status">${esc(teacherFlash)}</p>` : "";
  return `<div class="fc-family-head">
      <div>
        <h2 class="fc-family-h2">家庭参与（只计份数）</h2>
      </div>
      <button class="fc-linkbtn" id="fcFamilyPrintLink" type="button">打开 A5 家庭卡打印页</button>
    </div>
    ${totalLine}
    <p class="fc-family-sub" id="fcFamilySub">线上有效回执 ${c.online} 份 ｜ 纸质卡回收 ${paper == null ? "未记录" : paper + " 份"}</p>
    <label class="fc-family-paper">纸质卡回收份数（教师清点，0–999）
      <input id="fcFamilyPaper" type="number" min="0" max="999" step="1" inputmode="numeric" value="${paper == null ? "" : paper}" placeholder="未记录">
    </label>
    <p class="fc-flow-note">单位口径：1 份 = 1 次完整的线上提交（去重后）或 1 张交回的纸质卡；不使用「家庭数」「人数」，不计算参与率。</p>
    <div class="fc-family-import">
      <h3>线上回执计数</h3>
      <p class="fc-flow-note">批量粘贴 <code>FM1-</code> 回执码（每行一条，单次最多 200 条）；按 rid 去重；只保存随机编号与计数，不保存 3 题答案，不展示单条明细。课堂 <code>FC1-</code> 回执不在此处计数。</p>
      <textarea id="fcFamilyImportText" class="fc-import-text" rows="3" aria-label="粘贴 FM1- 家庭回执码（每行一条）" placeholder="粘贴 FM1- 开头的回执码，可一次粘贴多条"></textarea>
      <div class="fc-import-actions">
        <button class="btn fc-primary" id="fcFamilyImportBtn" type="button">校验并计数</button>
        <span class="fc-copy-msg" id="fcFamilyImportMsg" role="status" aria-live="polite">${teacherFlash ? esc(teacherFlash) : ""}</span>
      </div>
      <div id="fcFamilyImportResult">${reportHTML}</div>
    </div>
    <div class="fc-family-actions">
      <button class="btn ghost fc-danger-btn" id="fcFamilyClear" type="button">清空家庭参与计数</button>
    </div>
    <p class="fc-family-note">以上为回收份数，不是参与率或效果指标；匿名自报，未核验真实性；同一家庭重复提交或线上线下并用可能重复计。</p>`;
}

function renderTeacherBlock(){
  const el = document.getElementById("fcFamilyBlock");
  if(!el) return;
  el.innerHTML = familyTeacherInnerHTML();
  bindFamilyTeacher();
  /* v4.18：通知结果页刷新教师报告里的家庭参与份数 */
  try{ el.dispatchEvent(new CustomEvent("qcr:family-updated", { bubbles:true })); }catch(e){}
}
function familyCountsNow(){
  return counts(loadStore());
}

function bindFamilyTeacher(){
  const root = document.getElementById("fcFamilyBlock");
  if(!root) return;
  const printLink = document.getElementById("fcFamilyPrintLink");
  if(printLink) printLink.onclick = () => { sfxTap(); location.href = printUrl(); };
  const paperInput = document.getElementById("fcFamilyPaper");
  if(paperInput){
    const commitPaper = () => {
      const raw = String(paperInput.value == null ? "" : paperInput.value).trim();
      let val = null;
      if(raw !== ""){
        const n = parseInt(raw, 10);
        val = Number.isFinite(n) ? Math.max(0, Math.min(FAMILY.paperMax, n)) : null;
      }
      const s = loadStore();
      s.paperCount = val;
      const ok = saveStore(s);
      teacherReport = null;
      teacherFlash = ok ? "" : "本机存储不可用，纸质卡份数刷新后会丢失。";
      renderTeacherBlock();
    };
    paperInput.addEventListener("change", commitPaper);
  }
  const importBtn = document.getElementById("fcFamilyImportBtn");
  if(importBtn) importBtn.onclick = () => {
    sfxTap();
    const ta = document.getElementById("fcFamilyImportText");
    const msg = document.getElementById("fcFamilyImportMsg");
    const text = ta ? ta.value : "";
    if(!String(text).trim()){
      if(msg) msg.textContent = "请先粘贴 FM1- 回执码。";
      return;
    }
    const res = importReceipts(text, loadStore());
    const ok = saveStore(res.store);
    teacherReport = {
      added: res.added, duplicate: res.duplicate, conflict: res.conflict,
      invalid: res.invalid, total: res.total, saved: ok
    };
    teacherFlash = "";
    renderTeacherBlock();
  };
  const clearBtn = document.getElementById("fcFamilyClear");
  if(clearBtn) clearBtn.onclick = () => {
    sfxTap();
    let ok = true;
    try{ ok = window.confirm("清空家庭参与计数？只清除 qcr_familycard_v1 中的线上随机编号与纸质卡份数，不影响课堂记录。"); }catch(e){ ok = true; }
    if(!ok) return;
    clearStore();
    teacherReport = null;
    teacherFlash = "";
    renderTeacherBlock();
  };
}

export {
  bootFamily, openFamilyPrint, familyTeacherInnerHTML, bindFamilyTeacher, familyCountsNow
};
