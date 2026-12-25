/* 校园食品安全课（?lesson=1 / ?lesson=result）
   约束：
   - 全程本机运行：不请求 /api、不调用 AI、不读写正式存档与成就；
   - 只使用 qcr_foodclass_v1 与 qcr_foodclass_run_v1；
   - 前测/后测 DOM 不出现真实状态、病害名、答案键、解释、出处或得分；
   - 复用正式对局的题面、判定、日终复盘与结局；课堂只在入口与收尾做隔离。 */
import { FC, BASIS_OPTIONS, ACTION_OPTIONS, NO_BASIS, MINI_ACTION_IDS, MINI_ACTION_OPTIONS, QUESTIONS, PRE_ORDER, POST_ORDER, LIKERT_LABELS, FEEDBACK_QUESTIONS, RULES_CARDS } from "../data/foodclass.js";
import { VERSION } from "../config.js";
import { ending } from "../game/ending.js";
import { buildRunImpact } from "../game/impact.js";
import { buildReview } from "../game/review.js";
import { newGame, resumeLesson, save } from "../game/session.js";
import { S, setS } from "../game/state.js";
import { dateKey } from "../game/seed.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { getRaw } from "../services/storage.js";
import { TRIAL_DONE_KEY, trialM6Observation } from "../game/trial.js";
import { app, downloadData, esc } from "./dom.js";
import { clockText } from "./hud.js";
import { icon } from "./icons.js";
import { bindImpactCopy, impactBillHTML } from "./impact.js";
import { copyText } from "./modules.js";
import { itemSVG, itemIdByName } from "./scenes.js";
import {
  newAnonCode, newAttemptId, validPairAnswer,
  scoreAnswers, buildGameSummary, buildReceipt, previewReceiptImport,
  loadStore, saveStore, loadRun, saveRun, clearRun, upsertRecord, buildLocalRecord,
  summarizeClassroom, buildCsv, buildJsonExport, buildSummaryText, buildTeacherReport,
  signedPp, defaultSettings
} from "../game/foodclass.js";
import { renderGame } from "./game.js";
import { familyTeacherInnerHTML, bindFamilyTeacher, familyCountsNow } from "./family.js";

let clockTimer = null;

/* ================================================================
   工具
================================================================ */
function stopClock(){
  if(clockTimer){ clearInterval(clockTimer); clockTimer = null; }
}
function showLessonToast(text, ms){
  const t = document.createElement("div");
  t.className = "fc-toast";
  t.setAttribute("role", "status");
  t.setAttribute("aria-live", "polite");
  t.textContent = text;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 260); }, ms || 5000);
}
function startClock(){
  stopClock();
  if(!S || S.mode !== "lesson" || S.screen === "ending") return;
  const tick = () => {
    if(!S || S.mode !== "lesson" || S.screen === "ending"){ stopClock(); return; }
    const el = document.getElementById("lessonClock");
    const elapsed = S.lessonStartedAt ? Math.max(0, Math.round((Date.now() - S.lessonStartedAt) / 1000)) : 0;
    if(el) el.textContent = "已用 " + clockText(elapsed);
    if(elapsed >= 26 * 60 && !S.lessonRem26){
      S.lessonRem26 = true;
      save();
      showLessonToast("还剩约 4 分钟，可跳过日终复盘，先把 7 天走完。");
    }
    if(elapsed >= 30 * 60 && !S.lessonRem30){
      S.lessonRem30 = true;
      save();
      showLessonToast("已到建议时长，可完成当前这一天，或由老师统一结束。");
    }
  };
  tick();
  clockTimer = setInterval(tick, 1000);
}
function pctText(v){ return v == null ? "—" : (Math.round(v * 10) / 10).toFixed(1) + "%"; }
function ppText(pre, post){
  if(pre == null || post == null) return "—";
  return signedPp(post - pre);
}
function durationText(sec){
  if(sec == null) return "—";
  return clockText(sec);
}
function fieldLabel(id){
  const b = BASIS_OPTIONS.find(x => x.id === id);
  return b ? b.label : "未选";
}
function actionLabel(id){
  const a = ACTION_OPTIONS.find(x => x.id === id);
  return a ? a.label : "未选";
}
function qByItem(itemId){ return QUESTIONS.find(q => q.itemId === itemId); }
function getPair(answers, itemId){
  const p = answers && answers[itemId];
  return Array.isArray(p) ? p : [null, null];
}
function pairComplete(p){ return validPairAnswer(p); }
function countUnanswered(answers){
  return QUESTIONS.filter(q => !pairComplete(getPair(answers, q.itemId))).length;
}
function setPageTitle(t){
  try{ document.title = t ? `${t} · 七日菜店` : "七日菜店"; }catch(e){}
}
function lessonLandingUrl(){ return location.pathname + "?lesson=1"; }
function lessonResultUrl(){ return location.pathname + "?lesson=result"; }
function goHome(){ setS(null); location.href = location.pathname; }

/* ================================================================
   入口
================================================================ */
function bootLesson(){
  const q = new URLSearchParams(location.search);
  const v = q.get("lesson");
  if(v === "1"){ setPageTitle("校园食品安全课（本机课堂版）"); openLessonLanding(); return true; }
  if(v === "result"){ setPageTitle("课堂结果"); openLessonResult(); return true; }
  return false;
}

function newRun(){
  const now = Date.now();
  const anonCode = newAnonCode();
  const attemptId = newAttemptId(anonCode);
  const run = {
    v: 1, attemptId, anonCode, dateKey: dateKey(),
    createdAt: now, updatedAt: now, stage: "preIntro",
    pre: { answers: {}, startedAt: null, submittedAt: null, durationMs: null, cursor: 0 },
    post: { answers: {}, startedAt: null, submittedAt: null, durationMs: null, cursor: 0 },
    feedback: { answers: {} },
    feedbackDone: false,
    gameSummary: null, activeGame: null, lessonStartedAt: null
  };
  saveRun(run);
  return run;
}

function continueRun(run){
  if(!run) return openLessonLanding();
  stopClock();
  if(run.stage === "preIntro") return renderPreIntro(run);
  if(run.stage === "pre") return renderQuiz("pre");
  if(run.stage === "preDone") return renderPreDone(run);
  if(run.stage === "postIntro") return renderPostIntro(run);
  if(run.stage === "post") return renderQuiz("post");
  if(run.stage === "feedback") return renderFeedback();
  if(run.stage === "game" || run.stage === "gameEnded"){
    if(run.activeGame && resumeLesson(run.activeGame)){
      if(S){
        S.attemptId = S.attemptId || run.attemptId;
        S.anonCode = S.anonCode || run.anonCode;
        S.lessonStartedAt = S.lessonStartedAt || run.lessonStartedAt || null;
        if(run.stage === "gameEnded" && S.screen !== "ending") S.screen = "ending";
      }
      return renderLessonGame();
    }
    if(run.stage === "gameEnded" && run.gameSummary) return renderLessonEndingFromSummary(run);
    return renderPreDone(run);
  }
  if(run.stage === "summary") return renderSummary(run);
  return openLessonLanding();
}

function openLessonLanding(){
  stopClock();
  setS(null);
  setPageTitle("校园食品安全课（本机课堂版）");
  const run = loadRun();
  const store = loadStore();
  const count = store.records.length;
  const active = !!(run && run.stage !== "summary");
  const lastSummary = !!(run && run.stage === "summary");
  const stageLabel = (() => {
    if(!run) return "";
    if(run.stage === "preIntro" || run.stage === "pre") return `前测第 ${Math.min(5, (run.pre && run.pre.cursor || 0) + 1)} 题`;
    if(run.stage === "preDone") return "前测已记录，等待开张";
    if(run.stage === "game") return "七日体验中";
    if(run.stage === "gameEnded") return "七日体验已结束，等待后测";
    if(run.stage === "postIntro" || run.stage === "post") return `后测第 ${Math.min(5, (run.post && run.post.cursor || 0) + 1)} 题`;
    if(run.stage === "feedback") return "匿名反馈";
    return "个人总结与回执";
  })();
  app.innerHTML = `<div class="fc-page fc-landing">
    <div class="fc-topbar">
      <span class="fc-kicker">校园食品安全课（本机课堂版）· 公益课堂</span>
      <button class="fc-linkbtn" id="fcBackHome" type="button">返回首页</button>
    </div>
    <main class="fc-card fc-landing-card">
      <div class="fc-landing-grid">
        <div class="fc-landing-main">
          <h1 class="fc-h1">先做 5 道题，再开 7 天店。</h1>
          <p class="fc-lede">约 45 分钟：5 题前测 → 30 分钟七日经营 → 5 题后测 → 课堂结果。不是考试，不排名；所有记录只留在这台设备。</p>
          <div class="fc-tags"><span>约 45 分钟</span><span>不需要登录</span><span>数据只留本机</span><span>不接后端</span></div>
          <div class="fc-steps">
            <div class="fc-step"><b>1</b><div><strong>前测 · 约 4 分钟</strong><p>5 个食品情境，每题只选卖 / 加工 / 扔；不公布答案。</p></div></div>
            <div class="fc-step"><b>2</b><div><strong>体验 · 约 30 分钟</strong><p>经营七天、做 23 次判断；每个样品只选卖 / 加工 / 扔，不查情报；固定货单，不调用 AI，不影响你的正式存档。</p></div></div>
            <div class="fc-step"><b>3</b><div><strong>后测与结果 · 约 8 分钟</strong><p>再做同一组三选一（顺序不同），填 5 题匿名反馈，查看本次课堂的真实变化。</p></div></div>
          </div>
          ${active ? `<p class="fc-resume">上次停在：${esc(stageLabel)}。继续会接着上次进度；重新开始会清除未完成进度，不影响已完成的课堂记录。</p>` : ""}
        </div>
        <div class="fc-landing-side">
          <div class="fc-actions fc-landing-actions">
            <button class="btn fc-primary" id="fcStartBtn" type="button">${active ? "继续上次的课堂" : (lastSummary ? "开始上课（新的一位）" : "开始上课")}</button>
            ${active ? `<button class="btn ghost" id="fcRestartBtn" type="button">重新开始（将清除上次未完成进度）</button>` : ""}
            ${lastSummary ? `<button class="btn ghost" id="fcLastReceiptBtn" type="button">查看上一次回执</button>` : ""}
            <button class="btn ghost" id="fcResultBtn" type="button">查看课堂结果</button>
            <button class="btn ghost" id="fcFamilyEntryBtn" type="button">家庭带回家卡（3 题，约 3 分钟）</button>
          </div>
          <p class="fc-meta-line">${count > 0 ? `本机已有 ${count} 份课堂记录 · 查看结果` : "本机已有 0 份课堂记录"}</p>
          <p class="fc-privacy">匿名课堂：不收集姓名、手机号、学校；不会向服务器发送任何内容。课堂编号只用于前后测配对和领取回执。</p>
          <p class="fc-disclaimer">本作品为科普演示，不构成食品安全或医疗建议。游戏内结论只对应题目给定条件，不替代专业机构、监管标准与检测。</p>
        </div>
      </div>
    </main>
  </div>`;
  document.getElementById("fcBackHome").onclick = () => { sfxTap(); goHome(); };
  document.getElementById("fcResultBtn").onclick = () => { sfxTap(); openLessonResult(); };
  const familyEntry = document.getElementById("fcFamilyEntryBtn");
  if(familyEntry) familyEntry.onclick = () => { sfxTap(); setS(null); location.href = location.pathname + "?family=1"; };
  document.getElementById("fcStartBtn").onclick = () => {
    sfxTap();
    if(active){ continueRun(run); return; }
    const nr = newRun();
    renderPreIntro(nr);
  };
  const rb = document.getElementById("fcRestartBtn");
  if(rb) rb.onclick = () => {
    sfxTap();
    let ok = true;
    try{ ok = window.confirm("重新开始会清除上次未完成进度，不影响已完成的课堂记录。继续吗？"); }catch(e){ ok = true; }
    if(!ok) return;
    clearRun();
    const nr = newRun();
    renderPreIntro(nr);
  };
  const lb = document.getElementById("fcLastReceiptBtn");
  if(lb) lb.onclick = () => { sfxTap(); renderSummary(run); };
}

/* ================================================================
   前测 / 后测
================================================================ */
function renderPreIntro(run){
  stopClock();
  setPageTitle("前测");
  app.innerHTML = `<div class="fc-page">
    <div class="fc-topbar">
      <span class="fc-kicker">前测 · 5 题 · 约 4 分钟</span>
      <span class="fc-code">你的课堂编号：<b>${esc(run.anonCode)}</b></span>
    </div>
    <main class="fc-card fc-narrow">
      <h1 class="fc-h1">先凭直觉，做 5 道情境题。</h1>
      <ul class="fc-list">
        <li>极简版：每题只选一个处理动作——<b>卖 / 加工 / 扔</b>；不选依据，也不用查情报。</li>
        <li>最佳动作 = 既不让有风险的货进入餐桌，也不白白浪费还能安全救回的货。</li>
        <li>前测不公布对错，也不会显示得分；请不要查资料或和同学讨论。</li>
        <li>不确定也可以选最接近的一项，不要空着。</li>
      </ul>
      <p class="fc-code-line">你的课堂编号：<b>${esc(run.anonCode)}</b><small>匿名随机码，不含个人信息；请记下它</small></p>
      <div class="fc-actions">
        <button class="btn fc-primary" id="fcPreStart" type="button">开始前测</button>
        <button class="fc-linkbtn" id="fcPreBack" type="button">返回课堂首页（进度自动保留）</button>
      </div>
    </main>
  </div>`;
  document.getElementById("fcPreStart").onclick = () => {
    sfxTap();
    run.pre = run.pre || { answers:{}, cursor:0 };
    run.pre.startedAt = run.pre.startedAt || Date.now();
    run.pre.cursor = 0;
    run.stage = "pre";
    saveRun(run);
    renderQuiz("pre");
  };
  document.getElementById("fcPreBack").onclick = () => { sfxTap(); openLessonLanding(); };
}

function renderPostIntro(run){
  stopClock();
  setPageTitle("后测");
  app.innerHTML = `<div class="fc-page">
    <div class="fc-topbar">
      <span class="fc-kicker">后测 · 5 题 · 约 4 分钟</span>
      <span class="fc-code">课堂编号 <b>${esc(run.anonCode)}</b></span>
    </div>
    <main class="fc-card fc-narrow">
      <h1 class="fc-h1">再做一次同样的 5 个情境题。</h1>
      <p class="fc-lede">题目和刚才相同，顺序不同；仍然每题只选卖 / 加工 / 扔。请独立作答，不翻看前测，不和同学讨论。提交后先填一份匿名反馈，再一起看讲解。</p>
      <div class="fc-actions">
        <button class="btn fc-primary" id="fcPostStart" type="button">开始后测</button>
        <button class="fc-linkbtn" id="fcPostBack" type="button">返回课堂首页（进度自动保留）</button>
      </div>
    </main>
  </div>`;
  document.getElementById("fcPostStart").onclick = () => {
    sfxTap();
    run.post = run.post || { answers:{}, cursor:0 };
    run.post.startedAt = Date.now();
    run.post.cursor = 0;
    run.stage = "post";
    saveRun(run);
    setS(null);
    renderQuiz("post");
  };
  document.getElementById("fcPostBack").onclick = () => { sfxTap(); openLessonLanding(); };
}

function renderQuiz(kind){
  stopClock();
  const run = loadRun();
  if(!run){ openLessonLanding(); return; }
  const isPre = kind === "pre";
  setPageTitle(isPre ? "前测" : "后测");
  const order = isPre ? PRE_ORDER : POST_ORDER;
  const state = run[kind] || { answers:{}, cursor:0 };
  run[kind] = state;
  if(!state.answers) state.answers = {};
  /* 兼容升级前留下的旧版五选一进行中答案：统一迁成极简版 [none, 三选一动作]；退货/先放着需重选 */
  Object.keys(state.answers).forEach(id => {
    const p = state.answers[id];
    if(!Array.isArray(p) || !p[1]) return;
    if(MINI_ACTION_IDS.includes(p[1])) state.answers[id] = [NO_BASIS, p[1]];
    else delete state.answers[id];
  });
  let cursor = Number.isInteger(state.cursor) ? state.cursor : 0;
  cursor = Math.max(0, Math.min(order.length - 1, cursor));
  state.cursor = cursor;
  const itemId = order[cursor];
  const q = qByItem(itemId);
  const pair = getPair(state.answers, itemId);
  const pickedAction = pair[1] && MINI_ACTION_OPTIONS.some(a => a.id === pair[1]) ? pair[1] : null;
  const pickedText = pickedAction
    ? `已选：${esc(actionLabel(pickedAction))}`
    : "还没选：请选卖 / 加工 / 扔中的一个";
  const isLast = cursor === order.length - 1;
  const dots = order.map((id, i) => {
    const p = getPair(state.answers, id);
    return `<i class="${i === cursor ? "cur" : pairComplete(p) ? "done" : ""}"></i>`;
  }).join("");

  app.innerHTML = `<div class="fc-page fc-quiz-page" data-kind="${kind}">
    <div class="fc-topbar">
      <span class="fc-kicker">${isPre ? "前测" : "后测"} · ${cursor + 1} / 5</span>
      <span class="fc-code">课堂编号 <b>${esc(run.anonCode)}</b></span>
      <button class="fc-linkbtn" id="fcQuizExit" type="button">保存并退出</button>
    </div>
    <div class="fc-progress" aria-hidden="true">${dots}</div>
    <main class="fc-quiz-grid">
      <h1 class="sr-only">${isPre ? "前测" : "后测"} · 第 ${cursor + 1} 题</h1>
      <section class="fc-card fc-qcard">
        <div class="fc-scene">${itemSVG(q.itemId || q.scene, { label:q.name })}</div>
        <span class="fc-tag">情境 ${cursor + 1} / 5</span>
        <h2 class="fc-qname">${esc(q.name)}</h2>
        <p class="fc-prompt">${esc(q.prompt)}</p>
        <div class="fc-info-chips">${q.info.map(x => `<span>${esc(x)}</span>`).join("")}</div>
      </section>
      <section class="fc-card fc-acard">
        <div class="fc-group" role="group" aria-label="处理动作（三选一：卖 / 加工 / 扔）">
          <h3>你会怎么处理这份样品？（三选一）</h3>
          <div class="fc-opts fc-action-opts fc-mini-opts">
            ${MINI_ACTION_OPTIONS.map(a => `<button class="fc-opt${pickedAction === a.id ? " on" : ""}" type="button" data-a="${a.id}" aria-pressed="${pickedAction === a.id ? "true" : "false"}">
              <b>${esc(a.label)}</b><small>${esc(a.hint)}</small>
            </button>`).join("")}
          </div>
        </div>
        <p class="fc-picked" id="fcPicked" aria-live="polite">${pickedText}</p>
        <p class="fc-quiz-note">${isPre ? "极简版只选动作，不选依据；前测不公布对错，也不会显示得分。" : "提交后先填反馈，再显示答案与讲解。"}</p>
        <div class="fc-quiz-nav">
          <button class="btn ghost" id="fcPrev" type="button" ${cursor === 0 ? "disabled" : ""}>← 上一题</button>
          <button class="btn fc-primary" id="fcNext" type="button">${isLast ? (isPre ? "提交前测" : "提交后测") : "下一题 →"}</button>
        </div>
      </section>
    </main>
  </div>`;

  document.getElementById("fcQuizExit").onclick = () => { sfxTap(); saveRun(run); openLessonLanding(); };
  app.querySelectorAll(".fc-action-opts .fc-opt").forEach(btn => {
    btn.onclick = () => {
      sfxTap();
      state.answers[itemId] = [NO_BASIS, btn.dataset.a];
      saveRun(run);
      renderQuiz(kind);
    };
  });
  document.getElementById("fcPrev").onclick = () => {
    sfxTap();
    if(cursor > 0){ state.cursor = cursor - 1; saveRun(run); renderQuiz(kind); }
  };
  document.getElementById("fcNext").onclick = () => {
    sfxTap();
    if(!isLast){ state.cursor = cursor + 1; saveRun(run); renderQuiz(kind); return; }
    submitQuiz(kind, run);
  };
}

function submitQuiz(kind, run){
  const isPre = kind === "pre";
  const state = run[kind];
  const missing = countUnanswered(state.answers);
  if(missing > 0){
    /* 5 题都要选一个动作，回执才能完整配对；未答完留在当前页并提示 */
    const picked = document.getElementById("fcPicked");
    if(picked){
      picked.textContent = `还有 ${missing} 题未作答：每题选卖 / 加工 / 扔中的一个，答完 5 题才能提交。`;
      picked.classList.add("err");
    }
    return;
  }
  const now = Date.now();
  state.submittedAt = now;
  state.durationMs = state.startedAt ? now - state.startedAt : null;
  if(isPre){
    run.stage = "preDone";
    saveRun(run);
    renderPreDone(run);
  }else{
    run.stage = "feedback";
    if(!run.feedback || typeof run.feedback !== "object") run.feedback = { answers:{} };
    if(!run.feedback.answers) run.feedback.answers = {};
    saveRun(run);
    renderFeedback();
  }
}

function renderPreDone(run){
  stopClock();
  setPageTitle("前测已记录");
  const answered = QUESTIONS.filter(q => pairComplete(getPair(run.pre && run.pre.answers, q.itemId))).length;
  app.innerHTML = `<div class="fc-page">
    <div class="fc-topbar">
      <span class="fc-kicker">前测已记录 · ${answered} / 5</span>
      <span class="fc-code">课堂编号 <b>${esc(run.anonCode)}</b></span>
    </div>
    <main class="fc-card fc-narrow">
      <h1 class="fc-h1">答案先不公布，现在去开店。</h1>
      <p class="fc-lede">接下来 30 分钟，你是小区净菜店的店主。每份货只选一个动作：卖 / 加工 / 扔——有些后果，要过两三天才找上门。</p>
      <div class="fc-rules">
        ${RULES_CARDS.map((r, i) => `<div class="fc-rule"><b>${i + 1}</b><p>${esc(r)}</p></div>`).join("")}
      </div>
      <div class="fc-actions">
        <button class="btn fc-primary" id="fcStartGame" type="button">开张 · 开始七日体验</button>
      </div>
      <p class="fc-meta-line">本局固定货单，所有同学一样；不影响你的正式存档、成就与图鉴。</p>
    </main>
  </div>`;
  document.getElementById("fcStartGame").onclick = () => {
    sfxTap();
    newGame(FC.season, { mode:"lesson", seed:FC.seed });
    if(S){
      S.attemptId = run.attemptId;
      S.anonCode = run.anonCode;
      S.lessonStartedAt = Date.now();
    }
    run.stage = "game";
    run.lessonStartedAt = S ? S.lessonStartedAt : Date.now();
    run.gameSummary = null;
    run.activeGame = S ? JSON.parse(JSON.stringify(S)) : null;
    saveRun(run);
    save();
    renderLessonGame();
  };
}

/* ================================================================
   课堂七日体验的渲染入口（由 router 调用）
================================================================ */
function renderLessonGame(){
  if(!S || S.mode !== "lesson") return;
  if(S.screen === "ending") return renderLessonEnding();
  renderGame();
  startClock();
}

function renderLessonEnding(){
  stopClock();
  if(!S){ openLessonLanding(); return; }
  const run = loadRun();
  if(!run){ goHome(); return; }
  let e;
  try{ e = ending(); }catch(err){ e = { id:"unknown", title:"经营结束", grade:"—", text:"", bad:false }; }
  let summary = run.gameSummary;
  if(!summary){
    summary = buildGameSummary(S, e, {
      status: S.lessonStopped ? "stopped" : "ended",
      endedAt: Date.now()
    });
    run.gameSummary = summary;
  }
  run.stage = "gameEnded";
  run.activeGame = JSON.parse(JSON.stringify(S));
  saveRun(run);
  drawLessonEnding(run, e, summary, S);
}

function renderLessonEndingFromSummary(run){
  stopClock();
  const g = run.gameSummary || {};
  const e = { id:g.endingId || "unknown", title:g.endingTitle || "经营结束", grade:g.grade || "—", text:"", bad:false };
  drawLessonEnding(run, e, g, null);
}

function drawLessonEnding(run, e, summary, state){
  setS(null);
  const earlyText = "这次经营提前结束了——在游戏里试错，比在餐桌上犯错便宜。去做后测。";
  const review = state && Array.isArray(state.log) ? buildReview(state.log, { mini:true }) : null;
  const bs = review ? review.basis : null;
  const actionOnlyGame = summary && Number(summary.judgments) > 0 && Number(summary.basisAnswered) === 0;
  const gameDisposalPct = summary && summary.judgments
    ? Math.round(summary.disposalCorrect / summary.judgments * 100)
    : null;
  const runImp = state && Array.isArray(state.log) ? buildRunImpact(state.log) : null;
  app.innerHTML = `<div class="fc-page fc-ending-page">
    <div class="fc-topbar">
      <span class="fc-kicker">校园食品安全课（本机课堂版）· 七日体验结束</span>
      <span class="fc-code">课堂编号 <b>${esc(run.anonCode)}</b></span>
    </div>
    <main class="fc-card fc-ending-card">
      <div class="fc-ending-top">
        <div class="fc-grade">${esc((summary && summary.grade) || e.grade || "—")}</div>
        <div>
          <h1 class="fc-h1">${esc(e.title || "经营结束")}</h1>
          <p class="fc-ending-meta">第 ${summary.daysCompleted} / 7 天 · ${summary.judgments} 次判断 · 已用 ${durationText(summary.durationSec)}${summary.status === "stopped" ? " · 提前停止" : summary.endedEarly ? " · 提前结束" : ""}</p>
        </div>
      </div>
      ${e.text ? `<p class="fc-ending-text">${esc(e.text)}</p>` : ""}
      ${(summary.status === "stopped" || summary.endedEarly) ? `<p class="fc-early-note">${esc(earlyText)}</p>` : ""}
      <div class="fc-ending-stats">
        <div><b>${summary.H == null ? "—" : summary.H}</b><span>健康</span></div>
        <div><b>${summary.P == null ? "—" : summary.P}</b><span>利润</span></div>
        <div><b>${summary.T == null ? "—" : summary.T}</b><span>信任</span></div>
        <div><b>${actionOnlyGame ? `${summary.disposalCorrect}/${summary.judgments}` : `${summary.bothCorrect}/${summary.basisAnswered}`}</b><span>${actionOnlyGame ? "处置正确（三选一）" : "判断准确率（依据与处置都对）"}</span></div>
      </div>
      <div class="fc-actions">
        <button class="btn fc-primary" id="lessonPostBtn" type="button">去做后测</button>
        <button class="btn ghost" id="lessonReviewBtn" type="button">查看本局复盘</button>
      </div>
      <p class="fc-meta-line">本局只用于课堂，不影响你的正式存档与成就。</p>
      <section class="fc-ending-review" id="lessonReviewSec" hidden>
        ${bs && bs.answered
          ? `<p class="fc-review-line"><b>判断准确率（处置与依据都对）${bs.judgeAccuracy}%</b> · 依据正确 ${bs.basisCorrect}/${bs.answered} · 处置正确 ${bs.disposalCorrect}/${bs.total}${bs.guessedRight ? ` · 蒙对 ${bs.guessedRight} 件` : ""}</p>`
          : (actionOnlyGame
            ? `<p class="fc-review-line"><b>三选一处置正确 ${summary.disposalCorrect}/${summary.judgments}${gameDisposalPct == null ? "" : `（${gameDisposalPct}%）`}</b> · 极简版不选依据</p>`
            : `<p class="fc-review-line"><b>判断准确率</b>：本局没有记录判断依据。</p>`)}
        ${review ? `<p class="fc-review-line">${review.total} 次判断，判错 ${review.errors.length} 件${review.waste.length ? ` · 误扔 ${review.waste.length} 件` : ""}</p>` : ""}
        ${review && review.errors.length ? `<ul class="fc-review-list">${review.errors.slice(0, 8).map(x => `<li class="fc-review-item"><span class="fc-review-art" aria-hidden="true">${itemSVG(itemIdByName(x.id), { label:x.id })}</span><span><b>第 ${x.day} 天 · ${esc(x.id)}</b>：${esc(x.note || "")}</span></li>`).join("")}</ul>` : ""}
        ${review ? `<div class="fc-review-tips">${review.tips.map(t => `<p>· ${esc(t)}</p>`).join("")}</div>` : ""}
        ${runImp ? impactBillHTML(runImp, "run") : ""}
      </section>
    </main>
  </div>`;
  const rvBtn = document.getElementById("lessonReviewBtn");
  if(rvBtn) rvBtn.onclick = () => {
    sfxTap();
    const sec = document.getElementById("lessonReviewSec");
    if(!sec) return;
    sec.hidden = !sec.hidden;
    rvBtn.textContent = sec.hidden ? "查看本局复盘" : "收起本局复盘";
    if(!sec.hidden) sec.scrollIntoView({ behavior:"smooth", block:"start" });
  };
  if(runImp){
    try{ bindImpactCopy(runImp, "run"); }catch(err){}
  }
  document.getElementById("lessonPostBtn").onclick = () => {
    sfxTap();
    const r = loadRun() || run;
    r.stage = "postIntro";
    saveRun(r);
    renderPostIntro(r);
  };
}

/* ================================================================
   匿名反馈
================================================================ */
function renderFeedback(){
  stopClock();
  const run = loadRun();
  if(!run){ openLessonLanding(); return; }
  setPageTitle("课堂反馈");
  const answers = (run.feedback && run.feedback.answers) || {};
  const rows = FEEDBACK_QUESTIONS.map(fq => {
    const opts = fq.type === "single" ? fq.options : LIKERT_LABELS;
    return `<fieldset class="fc-fb-q" data-q="${fq.id}">
      <legend><b>${fq.num}</b> ${esc(fq.title)}${fq.reverse ? `<em class="fc-rev">反向指标</em>` : ""}</legend>
      <div class="fc-fb-opts">
        ${opts.map(o => `<button class="fc-fb-opt${answers[fq.id] === o.v ? " on" : ""}" type="button" data-q="${fq.id}" data-v="${o.v}" aria-pressed="${answers[fq.id] === o.v ? "true" : "false"}">
          <span class="fc-fb-dot" aria-hidden="true"></span>${esc(o.label)}
        </button>`).join("")}
      </div>
    </fieldset>`;
  }).join("");
  app.innerHTML = `<div class="fc-page">
    <div class="fc-topbar">
      <span class="fc-kicker">课堂反馈 · 匿名 · 5 题</span>
      <span class="fc-code">课堂编号 <b>${esc(run.anonCode)}</b></span>
    </div>
    <main class="fc-card fc-feedback-card">
      <h1 class="fc-h1">最后 5 个小问题。</h1>
      <p class="fc-lede">这不是考试，也没有标准答案。请按你的真实想法选；不想答可以点「跳过反馈」。不要写姓名。结果只用于改进课程。</p>
      <div class="fc-fb-list">${rows}</div>
      <p class="fc-fb-msg" id="fcFbMsg" role="status" aria-live="polite"></p>
      <div class="fc-actions">
        <button class="btn fc-primary" id="fcFbSubmit" type="button">提交反馈</button>
        <button class="fc-linkbtn" id="fcFbSkip" type="button">跳过反馈</button>
      </div>
    </main>
  </div>`;
  app.querySelectorAll(".fc-fb-opt").forEach(btn => {
    btn.onclick = () => {
      sfxTap();
      if(!run.feedback) run.feedback = { answers:{} };
      if(!run.feedback.answers) run.feedback.answers = {};
      run.feedback.answers[btn.dataset.q] = Number(btn.dataset.v);
      saveRun(run);
      app.querySelectorAll(`.fc-fb-opt[data-q="${btn.dataset.q}"]`).forEach(x => {
        const on = x === btn;
        x.classList.toggle("on", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
    };
  });
  document.getElementById("fcFbSubmit").onclick = () => {
    sfxTap();
    const a = (run.feedback && run.feedback.answers) || {};
    const missing = FEEDBACK_QUESTIONS.filter(q => !(Number.isInteger(a[q.id]) && a[q.id] >= 1 && a[q.id] <= 5)).length;
    const msg = document.getElementById("fcFbMsg");
    if(missing > 0){
      if(msg) msg.textContent = `还有 ${missing} 题未作答；不想答可以点「跳过反馈」。`;
      return;
    }
    run.feedback = {
      q1: a.q1, q2: a.q2, q3: a.q3, q4: a.q4, q5: a.q5,
      submittedAt: Date.now()
    };
    run.feedbackDone = true;
    finalizeRun(run);
  };
  document.getElementById("fcFbSkip").onclick = () => {
    sfxTap();
    let ok = true;
    try{ ok = window.confirm("跳过不会影响你的课堂记录和回执。"); }catch(e){ ok = true; }
    if(!ok) return;
    run.feedback = null;
    run.feedbackDone = true;
    finalizeRun(run);
  };
}

function localTrialM6(){
  try{ return trialM6Observation(getRaw(TRIAL_DONE_KEY)); }catch(e){ return null; }
}

function finalizeRun(run){
  const record = buildLocalRecord(run, Date.now(), localTrialM6());
  const store = loadStore();
  upsertRecord(store, record);
  const saved = saveStore(store);
  run.stage = "summary";
  run.activeGame = null;
  saveRun(run);
  setS(null);
  renderSummary(run, { saved });
}

/* ================================================================
   个人总结与回执
================================================================ */
function renderSummary(run, opts){
  stopClock();
  setPageTitle("你的课堂记录");
  const o = opts || {};
  const store = loadStore();
  const record = store.records.find(r => r && r.attemptId === run.attemptId) || buildLocalRecord(run, Date.now(), localTrialM6());
  const pre = scoreAnswers(record.pre && record.pre.answers);
  const post = scoreAnswers(record.post && record.post.answers);
  const receipt = buildReceipt(record);
  const stored = !!store.records.find(r => r && r.attemptId === run.attemptId);
  const mini = pre.actionOnly && post.actionOnly;
  const preMax = pre.maxPoints || 10, postMax = post.maxPoints || 10;
  const delta = post.total - pre.total;
  let changeText = "";
  if(delta > 0) changeText = `后测比前测多对了 ${delta} 个计分点。`;
  else if(delta < 0) changeText = `这次后测比前测少对了 ${-delta} 个计分点，可以看看是哪一题的线索没对上。`;
  else changeText = "前后测得分相同。";
  const q1Pre = pre.q1Waste === 1 ? "是" : "否";
  const q1Post = post.q1Waste === 1 ? "是" : "否";
  const explain = QUESTIONS.map(q => {
    const miniActions = q.actions.filter(a => MINI_ACTION_IDS.includes(a));
    const acceptable = (mini ? miniActions : q.actions).map(a => actionLabel(a)).join(" / ");
    const actionLine = mini
      ? `<p><b>可接受动作（三选一）：</b>${esc(acceptable)}${q.actions.length > 1 ? "（极简版只给扔掉，计正确）" : ""}</p>`
      : `<p><b>首选依据：</b>${esc(fieldLabel(q.basis))}　<b>可接受处置：</b>${esc(acceptable)}${q.actions.length > 1 ? "（退货为首选，扔掉亦计正确）" : ""}</p>`;
    return `<div class="fc-explain-item">
      <h4>${q.id} · ${esc(q.name)} <span class="fc-truth-tag">${esc(q.truthLabel)}</span></h4>
      ${actionLine}
      <p><b>为什么：</b>${esc(q.why)}</p>
      <p><b>常见误区：</b>${esc(q.misconception)}</p>
      <p><b>出处 / 证据等级：</b>${esc(q.source)} · ${esc(q.level)}${q.sourceNote ? `（${esc(q.sourceNote)}）` : ""}</p>
    </div>`;
  }).join("");
  app.innerHTML = `<div class="fc-page fc-summary-page">
    <div class="fc-topbar">
      <span class="fc-kicker">你的课堂记录</span>
      <span class="fc-code">课堂编号 <b>${esc(record.anonCode)}</b></span>
    </div>
    <main class="fc-card fc-summary-card">
      ${(!stored || o.saved === false) ? `<p class="fc-warn">本机存储不可用：请不要刷新页面；完成后立即复制回执。</p>` : ""}
      <div class="fc-score-big">
        <span>前测 <b>${pre.total}</b> / ${preMax}</span>
        <span class="fc-arrow" aria-hidden="true">→</span>
        <span>后测 <b>${post.total}</b> / ${postMax}</span>
      </div>
      ${mini
        ? `<p class="fc-score-sub">极简版三选一：处置 ${pre.action}/5 → ${post.action}/5 · 依据未测（不选依据、不记蒙对）</p>`
        : `<p class="fc-score-sub">依据 ${pre.basis}/5 → ${post.basis}/5 · 处置 ${pre.action}/5 → ${post.action}/5 · 两问都对 ${pre.both}/5 → ${post.both}/5</p>
      <p class="fc-score-sub">后测「蒙对」：${post.guessed} 题（处置对，依据没选对）</p>`}
      <p class="fc-change-line">${esc(changeText)}</p>
      <div class="fc-q1-box">
        <b>情境题误扔</b>
        <p>「白霜巧克力」选「扔掉」：前测 ${q1Pre} → 后测 ${q1Post}</p>
      </div>
      <details class="fc-explain" id="fcExplain">
        <summary>答案与讲解（5 题）</summary>
        <div class="fc-explain-body">${explain}</div>
      </details>
      <section class="fc-receipt-box">
        <h3>课堂回执</h3>
        <textarea id="fcReceiptCode" class="fc-receipt-code" readonly rows="4" aria-label="课堂回执码">${esc(receipt)}</textarea>
        <div class="fc-receipt-tools">
          <button class="btn ghost" id="fcCopyReceipt" type="button">${icon("copy")} 复制回执</button>
          <button class="btn ghost" id="fcDownloadReceipt" type="button">下载回执 .txt</button>
        </div>
        <p class="fc-receipt-note">只含匿名编号、选项、游戏汇总与 5 题反馈，不含姓名。${mini ? "极简版选项只含卖 / 加工 / 扔，依据字段固定记为 none。" : ""}</p>
        <p class="fc-copy-msg" id="fcCopyMsg" role="status" aria-live="polite"></p>
      </section>
      <div class="fc-actions">
        <button class="btn fc-primary" id="fcCopyPrimary" type="button">${icon("copy")} 复制回执，交给老师</button>
        <button class="btn ghost" id="fcViewResult" type="button">查看课堂结果（本机）</button>
      </div>
      <button class="fc-linkbtn" id="fcNextStudent" type="button">再帮下一位同学 →</button>
    </main>
  </div>`;
  const copy = () => {
    if(!receipt){ if(document.getElementById("fcCopyMsg")) document.getElementById("fcCopyMsg").textContent = "回执生成失败，请检查本页数据。"; return; }
    copyText(receipt).then(ok => {
      const msg = document.getElementById("fcCopyMsg");
      if(msg) msg.textContent = ok ? "已复制。把它发给老师，用于汇总课堂结果。" : "复制失败，请长按/手动选择上面的回执码复制。";
    });
  };
  document.getElementById("fcCopyReceipt").onclick = () => { sfxTap(); copy(); };
  document.getElementById("fcCopyPrimary").onclick = () => { sfxTap(); copy(); };
  document.getElementById("fcDownloadReceipt").onclick = () => {
    sfxTap();
    if(!receipt) return;
    downloadData(`校园食品安全课回执 ${record.anonCode}\n${receipt}\n`, `foodclass_receipt_${record.anonCode}.txt`, "text/plain;charset=utf-8");
  };
  document.getElementById("fcViewResult").onclick = () => { sfxTap(); location.href = lessonResultUrl(); };
  document.getElementById("fcNextStudent").onclick = () => {
    sfxTap();
    let ok = true;
    try{ ok = window.confirm("归档当前记录并换下一位同学？会生成新的匿名编号，不清除已完成记录。"); }catch(e){ ok = true; }
    if(!ok) return;
    const nr = newRun();
    renderPreIntro(nr);
  };
}

/* ================================================================
   教师端课堂结果页
================================================================ */
let resultFlash = "";
let pendingImport = null;
let activeResultTab = "report";

function openLessonResult(){
  stopClock();
  setS(null);
  setPageTitle("课堂结果");
  pendingImport = null;
  renderResultPage();
}

function flowHTML(summary, settings){
  const st = settings || {};
  const steps = [
    ["实到（教师填写）", st.presentCount == null ? "未记录" : `${st.presentCount} 人`],
    ["提交前测", summary.flow.preSubmitted],
    ["开始体验", summary.flow.gameStarted],
    ["完整 7 天", summary.flow.gameComplete7],
    ["提交后测", summary.flow.postSubmitted],
    ["有效配对", summary.flow.validPairs],
    ["反馈完整", summary.flow.feedbackComplete]
  ];
  return `<div class="fc-flow" role="group" aria-label="样本流程">
    ${steps.map(([k, v], i) => `<div class="fc-flow-step"><span>${esc(k)}</span><b>${esc(String(v))}</b></div>${i < steps.length - 1 ? `<i aria-hidden="true">→</i>` : ""}`).join("")}
  </div>
  <p class="fc-flow-note">收到记录 ${summary.flow.records} 份 · 有效配对要求前测 5 题 + 后测 5 题 + 有体验记录；不插补、不代填。</p>`;
}

function metricCard(label, key, summary, opts){
  const m = summary.metrics;
  const pre = m[key].pre, post = m[key].post;
  const n = summary.n;
  const o = opts || {};
  return `<div class="fc-metric" role="img" aria-label="${esc(label)}：前测 ${pctText(pre)}，后测 ${pctText(post)}，变化 ${ppText(pre, post)}，n=${n}">
    <h3>${esc(label)}</h3>
    <div class="fc-metric-num"><span>${pctText(pre)}</span><i aria-hidden="true">→</i><b>${pctText(post)}</b></div>
    <p class="fc-metric-delta">${ppText(pre, post)} · n=${n}</p>
    <div class="fc-bars">
      <div><span>前测</span><i style="width:${Math.max(0, Math.min(100, pre == null ? 0 : pre)).toFixed(1)}%"></i><em>${pctText(pre)}</em></div>
      <div><span>后测</span><i style="width:${Math.max(0, Math.min(100, post == null ? 0 : post)).toFixed(1)}%"></i><em>${pctText(post)}</em></div>
    </div>
    <p class="fc-metric-raw">${esc(o.raw || "")}</p>
  </div>`;
}

function q1WasteCard(summary){
  const m = summary.metrics;
  const n = summary.n;
  const preRate = m.q1Waste.preRate, postRate = m.q1Waste.postRate;
  const trend = m.q1Waste.postCount < m.q1Waste.preCount
    ? "较前测下降"
    : m.q1Waste.postCount > m.q1Waste.preCount ? "较前测上升，值得课堂讨论" : "前后测相同";
  return `<div class="fc-metric fc-metric-waste" role="img" aria-label="Q1 误扔选择：前测 ${m.q1Waste.preCount}/${n}，后测 ${m.q1Waste.postCount}/${n}">
    <h3>Q1 误扔选择率</h3>
    <div class="fc-metric-num"><span>${pctText(preRate)}</span><i aria-hidden="true">→</i><b>${pctText(postRate)}</b></div>
    <p class="fc-metric-delta">扔掉 ${m.q1Waste.preCount}/${n} → ${m.q1Waste.postCount}/${n} · ${trend}</p>
    <p class="fc-metric-raw">情境题 · 白霜巧克力（安全货）</p>
  </div>`;
}

function rawTableHTML(summary){
  if(!summary.rows.length) return `<p class="fc-empty-line">暂无可列出的原始记录。</p>`;
  const mini = summary.mode === "actionOnly";
  if(mini){
    return `<div class="fc-table-wrap"><table class="fc-table fc-raw-table">
      <caption>逐人原始记录（匿名编号，极简版三选一）</caption>
      <thead><tr>
        <th>编号</th><th>前测处置</th><th>前测总分（/5）</th>
        <th>后测处置</th><th>后测总分（/5）</th>
        <th>Q1 误扔（前/后）</th><th>体验</th>
      </tr></thead>
      <tbody>${summary.rows.map(r => {
        const rec = r.record, g = rec.game || {};
        const statusTxt = g.status === "stopped" ? "提前停止" : (g.status === "ended" && Number(g.daysCompleted) >= 7 ? "完整 7 天" : "提前结束");
        return `<tr>
          <td>${esc(rec.anonCode || "—")}</td>
          <td>${r.pre.action}/5</td><td>${r.pre.total}/5</td>
          <td>${r.post.action}/5</td><td>${r.post.total}/5</td>
          <td>${r.pre.q1Waste ? "是" : "否"} / ${r.post.q1Waste ? "是" : "否"}</td>
          <td>${esc(statusTxt)}</td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>`;
  }
  return `<div class="fc-table-wrap"><table class="fc-table fc-raw-table">
    <caption>逐人原始记录（匿名编号，原始计数）</caption>
    <thead><tr>
      <th>编号</th><th>前测依据</th><th>前测处置</th><th>前测总分</th><th>前测两问都对</th>
      <th>后测依据</th><th>后测处置</th><th>后测总分</th><th>后测两问都对</th><th>后测蒙对</th>
      <th>Q1 误扔（前/后）</th><th>体验</th>
    </tr></thead>
    <tbody>${summary.rows.map(r => {
      const rec = r.record, g = rec.game || {};
      const statusTxt = g.status === "stopped" ? "提前停止" : (g.status === "ended" && Number(g.daysCompleted) >= 7 ? "完整 7 天" : "提前结束");
      return `<tr>
        <td>${esc(rec.anonCode || "—")}</td>
        <td>${r.pre.basis}/5</td><td>${r.pre.action}/5</td><td>${r.pre.total}/10</td><td>${r.pre.both}/5</td>
        <td>${r.post.basis}/5</td><td>${r.post.action}/5</td><td>${r.post.total}/10</td><td>${r.post.both}/5</td><td>${r.post.guessed}</td>
        <td>${r.pre.q1Waste ? "是" : "否"} / ${r.post.q1Waste ? "是" : "否"}</td>
        <td>${esc(statusTxt)}</td>
      </tr>`;
    }).join("")}</tbody>
  </table></div>`;
}

function dumbbellHTML(summary){
  const rows = summary.n <= 20 ? summary.rows : summary.rows.slice(0, 20);
  const maxPoints = summary.mode === "actionOnly" ? 5 : 10;
  const rowHTML = r => {
    const preMax = r.pre.actionOnly ? 5 : 10, postMax = r.post.actionOnly ? 5 : 10;
    const prePct = r.pre.total / preMax * 100, postPct = r.post.total / postMax * 100;
    const g = r.record.game || {};
    const tag = g.status === "stopped" ? `<em class="fc-mini-tag">提前停止</em>` : (g.endedEarly ? `<em class="fc-mini-tag">提前结束</em>` : "");
    return `<div class="fc-dumb-row">
      <span class="fc-dumb-name">${esc(r.record.anonCode || "—")}${tag}</span>
      <div class="fc-dumb-track" aria-hidden="true">
        <i class="fc-dumb-line" style="left:${Math.min(prePct, postPct).toFixed(1)}%;width:${Math.abs(postPct - prePct).toFixed(1)}%"></i>
        <i class="fc-dumb-pre" style="left:${prePct.toFixed(1)}%"></i>
        <i class="fc-dumb-post" style="left:${postPct.toFixed(1)}%"></i>
      </div>
      <span class="fc-dumb-val">${r.pre.total}/${preMax} → ${r.post.total}/${postMax}</span>
    </div>`;
  };
  return `<div class="fc-dumb" role="img" aria-label="逐人前后测变化（0–100%，极简版按 ${maxPoints} 分制）">
    <div class="fc-legend"><span><i class="fc-lg-pre"></i>前测</span><span><i class="fc-lg-post"></i>后测</span><span class="fc-legend-note">0%</span><span class="fc-legend-note">100%</span></div>
    ${rows.map(rowHTML).join("")}
    ${summary.rows.length > 20 ? `<p class="fc-more-note">其余 ${summary.rows.length - 20} 人已折叠，完整明细见下方表格。</p>` : ""}
  </div>`;
}

function perQuestionHTML(summary){
  if(summary.mode === "actionOnly"){
    return `<div class="fc-table-wrap"><table class="fc-table">
      <caption>分题前后对比（三选一处置命中人数 / 样本数，百分比见括号）</caption>
      <thead><tr><th>题目</th><th>处置命中 · 前 → 后</th><th>正确动作（三选一）</th></tr></thead>
      <tbody>${summary.perQuestion.map(q => `<tr>
        <td><b>${q.id}</b> ${esc(q.name)}</td>
        <td>${q.preAction}/${summary.n}（${pctText(q.preActionRate)}）→ ${q.postAction}/${summary.n}（${pctText(q.postActionRate)}）</td>
        <td>${esc(q.actionLabel)}</td>
      </tr>`).join("")}</tbody>
    </table></div>`;
  }
  return `<div class="fc-table-wrap"><table class="fc-table">
    <caption>分题前后对比（命中人数 / 样本数，百分比见括号）</caption>
    <thead><tr><th>题目</th><th>依据命中 · 前 → 后</th><th>处置命中 · 前 → 后</th><th>正确键</th></tr></thead>
    <tbody>${summary.perQuestion.map(q => `<tr>
      <td><b>${q.id}</b> ${esc(q.name)}</td>
      <td>${q.preBasis}/${summary.n}（${pctText(q.preBasisRate)}）→ ${q.postBasis}/${summary.n}（${pctText(q.postBasisRate)}）</td>
      <td>${q.preAction}/${summary.n}（${pctText(q.preActionRate)}）→ ${q.postAction}/${summary.n}（${pctText(q.postActionRate)}）</td>
      <td>依据：${esc(q.basisLabel)}；处置：${esc(q.actionLabel)}</td>
    </tr>`).join("")}</tbody>
  </table></div>`;
}

function feedbackHTML(summary){
  const fb = summary.feedback;
  if(!fb || !fb.n) return `<p class="fc-empty-line">未收到反馈（0 人提交 5 题反馈）。</p>`;
  const q2 = fb.q.q2;
  const q1 = fb.q.q1, q3 = fb.q.q3, q4 = fb.q.q4, q5 = fb.q.q5;
  const small = fb.n < 5 ? `<p class="fc-mini-warn">反馈 n<5：只列计数，不给结论。</p>` : "";
  const likertRow = (num, key, item, note) => `<div class="fc-fb-dist">
    <h4>${num} · ${esc(item.title)}${item.reverse ? `<em class="fc-rev">反向指标：同意比例越低越好</em>` : ""}</h4>
    <div class="fc-fb-bars">${item.dist.map((c, i) => `<div><span>${LIKERT_LABELS[i].label}</span><i style="width:${item.n ? (c / item.n * 100).toFixed(1) : 0}%"></i><b>${c} 人${item.n ? `（${pctText(c / item.n * 100)}）` : ""}</b></div>`).join("")}</div>
    <p class="fc-fb-line">同意（4–5）：${item.agree}/${item.n}（${pctText(item.agreeRate)}） · 不同意（1–2）：${item.disagree}/${item.n}（${pctText(item.disagreeRate)}）${note || ""}</p>
  </div>`;
  const q2Rows = q2.dist.map((c, i) => `<div><span>${esc(FEEDBACK_QUESTIONS[1].options[i].label)}</span><i style="width:${q2.n ? (c / q2.n * 100).toFixed(1) : 0}%"></i><b>${c} 人${q2.n ? `（${pctText(c / q2.n * 100)}）` : ""}</b></div>`).join("");
  return `${small}
    <div class="fc-fb-dist">
      <h4>Q2 · 下次遇到拿不准的食物（单选，n=${fb.n}）</h4>
      <div class="fc-fb-bars">${q2Rows}</div>
      <p class="fc-fb-line">重点看「先核对依据」与「直接扔掉」两项；其余选项不合并。</p>
    </div>
    ${likertRow("Q1", "q1", q1)}
    ${likertRow("Q3", "q3", q3)}
    ${likertRow("Q4", "q4", q4)}
    ${likertRow("Q5", "q5", q5)}`;
}

function gameHTML(summary){
  const g = summary.game;
  if(!g || !g.n) return `<p class="fc-empty-line">没有体验记录。</p>`;
  const wrongLabels = { safe:"安全货被误扔", borderline:"临界货被卖/留", microbe:"微生物型被卖/留", toxin:"毒素型被卖/加工/留", lethal:"致命货非丢弃" };
  return `<div class="fc-game-grid">
    <div class="fc-game-stat"><span>有体验记录</span><b>${g.n} 人</b></div>
    <div class="fc-game-stat"><span>完整走完 7 天</span><b>${g.completed7} 人</b></div>
    <div class="fc-game-stat"><span>提前结束 / 提前停止</span><b>${g.earlyEnded} / ${g.stopped} 人</b></div>
    <div class="fc-game-stat"><span>平均 / 中位用时</span><b>${durationText(g.avgDurationSec)} / ${durationText(g.medianDurationSec)}</b></div>
    <div class="fc-game-stat"><span>${g.actionOnly ? "游戏内处置准确率（三选一）" : "游戏内判断准确率"}</span><b>${pctText(g.judgeAccuracy)}</b></div>
    <div class="fc-game-stat"><span>误扔好货率 / 人均份数</span><b>${pctText(g.wasteRate)} / ${g.perCapitaWaste.toFixed(1)} 份</b></div>
    ${g.actionOnly
      ? `<div class="fc-game-stat"><span>求证（情报）使用</span><b>极简版不提供（0 次）</b></div>`
      : `<div class="fc-game-stat"><span>求证（情报）使用</span><b>${g.intelUsers}/${g.n} 人 · 人均 ${g.avgIntel.toFixed(1)} 次</b></div>`}
    <div class="fc-game-stat"><span>发生事故 / 致命失误</span><b>${g.accidentPeople} / ${g.lethalPeople} 人</b></div>
  </div>
  <div class="fc-game-lists">
    <div>
      <h4>结局分布</h4>
      <ul class="fc-plain-list">${g.endings.map(e => `<li><span>${esc(e.title)}${e.id === "lethal" || e.id === "inspect_close" ? `<em class="fc-mini-tag">失败/致命</em>` : ""}</span><b>${e.count} 人</b></li>`).join("")}</ul>
    </div>
    <div>
      <h4>常见误区（错误次数 / 涉及人数）</h4>
      <ul class="fc-plain-list">${Object.keys(wrongLabels).map(k => `<li><span>${esc(wrongLabels[k])}</span><b>${g.wrongTotals[k]} 次 / ${g.wrongPeople[k]} 人</b></li>`).join("")}</ul>
      <p class="fc-flow-note">分母为有游戏记录者；游戏内表现仅体验后记录，无前测基线。</p>
    </div>
  </div>`;
}

/* v4.23 教师报告：班级误区地图（M1–M6 × 前后测错误人数、变化、Top 3 错题、3 条 10 分钟再教学活动）
   数据来自 buildTeacherReport(r).misconceptionMap；严格沿用 n 分档（n=0 / 1–4 / 5–9 / ≥10），不报 p 值。 */
function deltaCountText(d){
  if(d == null) return "—";
  if(d === 0) return "0 人";
  return d < 0 ? `−${-d} 人` : `+${d} 人`;
}
function deltaCellText(row, mm){
  const ppl = deltaCountText(row.deltaCount);
  if(mm.showPpChanges && row.deltaPp != null){
    const pp = row.deltaPp === 0 ? "0.0 pp" : `${row.deltaPp < 0 ? "−" : "+"}${Math.abs(row.deltaPp).toFixed(1)} pp`;
    return `${ppl}（${pp}）`;
  }
  return ppl;
}
function misRateText(wrong, n, showRates, rate){
  const base = `${wrong}/${n}`;
  return showRates && rate != null ? `${base}（${rate.toFixed(1)}%）` : base;
}
function misActivitiesHTML(mm, notices){
  const general = mm.tier === "n0" ? "通用活动，不基于本次数据"
    : (mm.tier === "n1_4" ? "通用活动，不按本次结果排序" : "");
  const cards = (mm.activities || []).map(a => `<details class="fc-mis-activity" data-activity="${esc(a.id)}" data-matched="${a.matched ? "1" : "0"}"${mm.tier === "n0" ? " open" : ""}>
      <summary><b>活动 ${esc(a.id)}｜${esc(a.title)}</b><span class="fc-mis-meta">（${esc((a.targets || []).join(" + "))} · ${a.minutes} 分钟）</span>${mm.showTop3 && a.matched ? ` <em class="fc-mis-match">相关</em>` : ""}${general && !mm.showTop3 ? ` <em class="fc-mis-general">${esc(general)}</em>` : ""}</summary>
      <div class="fc-mis-act-body">
        <p><b>目标：</b>${esc(a.goal)}</p>
        <p><b>材料：</b>${esc(a.materials)}</p>
        <p><b>流程：</b>${esc(a.flow)}</p>
        <p><b>教师提示：</b>「${esc(a.teacherTip)}」</p>
        <p><b>对应数据：</b>${esc(a.dataNote)}</p>
      </div>
    </details>`).join("");
  return `<div class="fc-mis-act-wrap">
    <h4 class="fc-mis-sub">10 分钟再教学活动（3 条）</h4>
    <p class="fc-report-note">${esc(notices.activitiesNote)}</p>
    ${cards}
  </div>`;
}
function misMapHTML(r){
  const mm = r.misconceptionMap;
  if(!mm) return `<p class="fc-report-note">暂无有效配对，暂不计算班级误区地图。</p>`;
  const notices = mm.notices || {};
  const n = mm.n;
  const banner = `<p class="fc-mis-banner ${mm.tier === "n0" ? "empty" : (mm.tier === "n1_4" ? "tiny" : (mm.tier === "n5_9" ? "warn" : "note"))}" data-tier="${esc(mm.tier)}">${esc(notices.tierBanner || "")}</p>`;
  if(mm.tier === "n0"){
    return `${banner}
      <p class="fc-report-note fc-mis-m6-note"><b>M6 体验观察：</b>未记录。${esc(notices.m6RowNote || "")}</p>
      ${misActivitiesHTML(mm, notices)}`;
  }
  const rowsHTML = mm.rows.map(row => `<tr data-mis="${esc(row.code)}">
      <td data-label="误区"><b>${esc(row.code)}</b> ${esc(row.name)}<small class="fc-mis-desc">${esc(row.itemLabel)} · 口径：${esc(row.errorRule)}</small></td>
      <td data-label="前测错误人数">${misRateText(row.preWrong, n, mm.showRates, row.preRate)}</td>
      <td data-label="后测错误人数">${misRateText(row.postWrong, n, mm.showRates, row.postRate)}</td>
      <td data-label="变化">${deltaCellText(row, mm)}</td>
    </tr>`).join("");
  const m6 = mm.m6;
  const src = m6.sources || {};
  const trialText = src.trialObserved > 0 ? `${src.trialWrong}/${src.trialObserved}` : "未记录";
  const gameText = src.gameObserved > 0 ? `${src.gameWrong}/${src.gameObserved}` : "未记录";
  const m6Obs = !m6.available
    ? "未记录"
    : (m6.observedN >= 5 && m6.wrongRate != null
      ? `${m6.wrongCount}/${m6.observedN}（${m6.wrongRate.toFixed(1)}%${m6.observedN < 10 ? "，仅体验后小样本" : ""}）`
      : `${m6.wrongCount}/${m6.observedN}`);
  const m6Row = `<tr data-mis="M6" class="fc-mis-m6">
      <td data-label="误区"><b>M6</b> 磕碰=坏<small class="fc-mis-desc">体验后观察，无前测/后测基线；试吃关：${esc(trialText)}；游戏日志：${esc(gameText)}</small></td>
      <td data-label="前测错误人数">—</td><td data-label="后测错误人数">—</td><td data-label="变化">—</td>
    </tr>`;
  const table = `<table class="fc-report-table fc-mis-table">
      <caption>6 类误区 × 前/后测错误人数（n=${n} 份有效配对）</caption>
      <thead><tr><th>误区</th><th>前测错误人数</th><th>后测错误人数</th><th>变化</th></tr></thead>
      <tbody>${rowsHTML}${m6Row}</tbody>
    </table>
    <p class="fc-report-note">${esc(notices.tableFootnote || "")}</p>
    <p class="fc-report-note fc-mis-m6-note"><b>M6 体验观察（无前测/后测基线）：</b>${m6.available ? `遇到磕碰苹果的学生中 ${m6.wrongCount}/${m6.observedN} 选了扔掉（${esc(m6Obs)}）` : "未记录"}；来源：试吃关 ${esc(trialText)}；游戏日志 ${esc(gameText)}。${esc(notices.m6RowNote || "")}</p>`;

  let topBlock;
  if(mm.showTop3){
    const top = (mm.topErrors || []).map(e => `<li data-rank="${e.rank}">
        <b>${e.rank}. ${esc(e.itemLabel)} · ${esc(e.dimensionLabel)}</b>｜前 ${misRateText(e.preWrong, n, true, null)} → 后 ${misRateText(e.postWrong, n, true, e.postRate)}｜变化 ${deltaCountText(e.deltaCount)}｜参考答案：${esc(e.answerKey)}
      </li>`).join("");
    const pointLabel = `${mm.pointCount || 10} 个计分点${mm.mode === "actionOnly" ? "（三选一处置）" : ""}`;
    topBlock = `<h4 class="fc-mis-sub">Top 3 错题（按后测错误人数；${esc(pointLabel)}）</h4>
      ${top ? `<ol class="fc-report-top fc-mis-top">${top}</ol>` : `<p class="fc-report-note">${esc(notices.top3Empty || "")}</p>`}`;
  }else{
    const counts = (mm.allItemCounts || []).map(p => `<li>${esc(p.questionId)} ${esc(p.dimensionLabel)}：前 ${p.preWrong}/${n} → 后 ${p.postWrong}/${n}</li>`).join("");
    topBlock = `<h4 class="fc-mis-sub">Top 3 错题</h4>
      <p class="fc-report-note">${esc(notices.top3Empty || "")}</p>
      <h4 class="fc-mis-sub">${mm.pointCount || 10} 个计分点原始错误人数（不排序${mm.mode === "actionOnly" ? "；极简版仅处置" : ""}）</h4>
      <ul class="fc-mis-counts">${counts}</ul>`;
  }
  const bottomLimit = mm.tier === "n10_plus" && notices.fixedLimitations
    ? `<p class="fc-report-note fc-mis-limits">${esc(notices.fixedLimitations)}</p>` : "";
  return `${banner}
    ${table}
    ${topBlock}
    ${misActivitiesHTML(mm, notices)}
    ${bottomLimit}`;
}

/* v4.18 教师报告包：A4 可打印报告区（数据来自 buildTeacherReport） */
function teacherReportHTML(r){
  const meta = r.meta;
  const mini = r.mode === "actionOnly";
  const maxPoints = mini ? 5 : 10;
  const meansHTML = r.means
    ? `<div class="fc-report-hero">
        <div class="fc-report-stat"><span>前测均分</span><b>${pctText(r.means.judgePre)}</b><small>${maxPoints} 分制 ${(r.means.judgePre / 10 * maxPoints).toFixed(1)} 分</small></div>
        <div class="fc-report-arrow" aria-hidden="true">→</div>
        <div class="fc-report-stat"><span>后测均分</span><b>${pctText(r.means.judgePost)}</b><small>${maxPoints} 分制 ${(r.means.judgePost / 10 * maxPoints).toFixed(1)} 分</small></div>
        <div class="fc-report-stat fc-report-gain"><span>提升</span><b>${signedPp(r.means.judgeDelta)}</b><small>提高 ${r.means.improved} 人 · 不变 ${r.means.same} 人 · 下降 ${r.means.worse} 人</small></div>
      </div>
      ${r.smallSample ? `<p class="fc-report-flag">小样本（5≤n≤9）：数字波动大，仅作本次课堂观察，不作推广依据。</p>` : ""}
      <table class="fc-report-table">
        <caption>分项得分率（%）</caption>
        <thead><tr><th>指标</th><th>前测</th><th>后测</th><th>变化</th></tr></thead>
        <tbody>
          <tr><td>${mini ? "判断得分率（三选一处置，÷5）" : "判断得分率（依据 + 处置，÷10）"}</td><td>${pctText(r.means.judgePre)}</td><td>${pctText(r.means.judgePost)}</td><td>${signedPp(r.means.judgeDelta)}</td></tr>
          ${mini
            ? `<tr><td>依据得分率</td><td colspan="3">未测（极简版不选依据，FC1 记为 none）</td></tr>`
            : `<tr><td>依据得分率（÷5）</td><td>${pctText(r.means.basisPre)}</td><td>${pctText(r.means.basisPost)}</td><td>${signedPp(r.means.basisDelta)}</td></tr>`}
          <tr><td>处置得分率（÷5）</td><td>${pctText(r.means.actionPre)}</td><td>${pctText(r.means.actionPost)}</td><td>${signedPp(r.means.actionDelta)}</td></tr>
          <tr><td>${mini ? "判断正确率（三选一答对，÷5）" : "完整判断率（两问都对，÷5）"}</td><td>${pctText(r.means.bothPre)}</td><td>${pctText(r.means.bothPost)}</td><td>${signedPp(r.means.bothDelta)}</td></tr>
        </tbody>
      </table>`
    : r.empty
      ? `<p class="fc-report-empty"><b>暂无有效配对</b></p>
         <p class="fc-report-note">有效配对需要：前测 5 题 + 七日体验 + 后测 5 题。请先导入学生 FC1- 回执，或让学生在本机完成课堂。</p>`
      : `<p class="fc-report-note"><b>n<5：只列原始记录</b>，不计算均分、提升与逐题正确率。</p>
         <p class="fc-report-note">当前有效配对 n=${meta.n} 份。先补足到至少 5 份再计算均分与提升；以下为原始记录（匿名编号）。</p>
         <table class="fc-report-table fc-report-raw">
           <caption>原始记录（匿名编号，原始得分）</caption>
           <thead><tr><th>编号</th><th>前测总分（/${maxPoints}）</th><th>后测总分（/${maxPoints}）</th><th>变化</th></tr></thead>
           <tbody>${r.rawRows.map(x => `<tr><td>${esc(x.code)}</td><td>${x.pre}</td><td>${x.post}</td><td>${x.delta > 0 ? "+" : ""}${x.delta}</td></tr>`).join("")}</tbody>
         </table>`;

  const perQHTML = r.enough
    ? `<table class="fc-report-table">
        <caption>${mini ? "正确率 = 三选一处置答对人数 ÷ n" : "正确率 = 依据与处置都答对的人数 ÷ n"}（n=${meta.n}）</caption>
        <thead><tr><th>题目</th><th>前测正确率</th><th>后测正确率</th><th>变化</th></tr></thead>
        <tbody>${r.perQuestion.map(q => `<tr>
          <td><b>${q.id}</b> ${esc(q.name)}</td>
          <td>${q.preBoth}/${meta.n}（${pctText(q.preRate)}）</td>
          <td>${q.postBoth}/${meta.n}（${pctText(q.postRate)}）</td>
          <td>${signedPp(q.delta)}</td>
        </tr>`).join("")}</tbody>
      </table>`
    : `<p class="fc-report-note">${r.empty ? "暂无有效配对" : "n<5：只列原始记录"}，暂不计算逐题正确率。</p>`;

  const topHTML = r.enough
    ? `<ol class="fc-report-top">${r.topWrong.map(q => `<li>
        <b>${q.id} ${esc(q.name)}</b>：后测错 ${q.errorCount}/${meta.n} 人（正确率 ${pctText(q.postRate)}）；前测 ${pctText(q.preRate)} → 后测 ${pctText(q.postRate)}（${signedPp(q.delta)}）。
        <span class="fc-report-key">${mini ? `正确动作（三选一）：${esc(q.actionLabel)}。` : `正确依据：${esc(q.basisLabel)}；正确处置：${esc(q.actionLabel)}。`}</span>
      </li>`).join("")}</ol>`
    : `<p class="fc-report-note">${r.empty ? "暂无有效配对" : "n<5：只列原始记录"}，暂不列出 Top 3 错题。</p>`;

  /* v4.23.2：≥1024px 两栏（左：前后测变化 / 右：误区或建议）；≤1023px 单栏，
     逐题与 Top 3、家庭参与与局限等次要说明默认折叠（details 由 syncResultFolds 按宽度控制）。
     保留原始章节顺序与 #fcMisconceptionMap / #fcReportTitle，打印时恢复单栏。 */
  return `<header class="fc-report-head">
    <div>
      <p class="fc-report-kicker">校园食品安全课（本机课堂版）· 教师报告</p>
      <h2 id="fcReportTitle">食品安全课前后测课堂报告</h2>
    </div>
    <p class="fc-report-stamp">A4 纵向 · 仅打印本报告</p>
  </header>
  <p class="fc-report-declare"><b>数据声明：</b>数据只存本机、匿名、不排名。记录只保存在本机浏览器（localStorage），学生以匿名编号出现，不收集真实姓名，不上传服务器，不做个人或班级排名。</p>
  <p class="fc-report-declare fc-report-mapping"><b>FC1- 编码与统计口径：</b>${esc(r.mappingNote || "")}</p>
  <section class="fc-report-block fc-rb-info">
    <h3>课堂信息</h3>
    <dl class="fc-report-meta">
      <div><dt>课堂</dt><dd>${esc(meta.className)}</dd></div>
      <div><dt>日期</dt><dd>${esc(meta.testDate)}</dd></div>
      <div><dt>样本量</dt><dd>n = ${meta.n} 份有效配对</dd></div>
      <div><dt>有效配对</dt><dd>${meta.validPairs} 份（收到记录 ${meta.records} 条）</dd></div>
      <div><dt>实到人数</dt><dd>${esc(meta.presentText)}</dd></div>
      <div><dt>设备数</dt><dd>${esc(meta.deviceText)}</dd></div>
    </dl>
  </section>
  <div class="fc-report-cols">
    <section class="fc-report-block fc-rb-means">
      <h3>前后测均分与提升</h3>
      ${meansHTML}
    </section>
    <section class="fc-report-block fc-mis-map" id="fcMisconceptionMap">
      <h3>班级误区地图</h3>
      <p class="fc-report-note fc-mis-subtitle">6 类误区 × 前后测错误人数；M6 仅体验后观察，无前测基线。</p>
      ${misMapHTML(r)}
    </section>
    <details class="fc-report-block fc-rb-perq fc-rfold" id="fcPerqFold">
      <summary><h3>逐题正确率与 Top 3 错题</h3><span class="fc-rfold-hint">点开查看</span></summary>
      <div class="fc-rfold-body">
        <h4 class="fc-mis-sub">逐题正确率</h4>
        ${perQHTML}
        <h4 class="fc-mis-sub">Top 3 错题（按后测错误人数排序）</h4>
        ${topHTML}
      </div>
    </details>
    <details class="fc-report-block fc-rb-extra fc-rfold" id="fcExtraFold">
      <summary><h3>家庭参与与局限说明</h3><span class="fc-rfold-hint">点开查看</span></summary>
      <div class="fc-rfold-body">
        <div class="fc-rb-subblock">
          <h4 class="fc-mis-sub">家庭参与份数</h4>
          <p class="fc-report-family">${esc(meta.familyLine)}</p>
          <p class="fc-report-note">只计回收份数，不是参与率或效果指标；匿名自报，未核验；与课堂前后测分开统计。</p>
        </div>
        <div class="fc-rb-subblock fc-report-limits">
          <h4 class="fc-mis-sub">局限声明</h4>
          <ul>${r.limits.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
        </div>
      </div>
    </details>
    <section class="fc-report-block fc-rb-advice">
      <h3>下一步教学建议（3 条）</h3>
      <ol class="fc-report-advice">${r.advice.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
    </section>
  </div>
  <p class="fc-report-foot">数据只存本机 · 匿名 · 不排名 ｜ 不报告 p 值 · 不称因果 ｜ 校园食品安全课（本机课堂版）</p>`;
}

const LIMITS_HTML = `<section class="fc-limits" aria-label="数据说明与局限">
  <h3>数据说明与局限（必读）</h3>
  <ul>
    <li>本页为<b>本机汇总</b>：只统计这台设备上完成/导入的匿名回执，未交回执或中途退出者可能不在其中；实到人数以教师记录为准。</li>
    <li>设计为<b>单组前后测</b>：同一组 5 题，后测仅换序；没有对照组、没有随机分配，不能把变化全部归因于课程或游戏。</li>
    <li>前后测各 5 题。旧版为 10 个计分点（依据 + 处置，判断得分率 = 合计命中 ÷ 10，完整判断率 = 两问都对 ÷ 5）；极简版为 5 个计分点（每题只选卖 / 加工 / 扔，依据不选不计、记为 none，判断得分率 = 处置命中 ÷ 5）。小样本下 1 人即可改变 10–20 个百分点，请同时看人数与原始计数。</li>
    <li>情境题「误扔」只指 Q1 白霜巧克力选「扔掉」；游戏内误扔与反馈意愿是另外两层证据，不能等同于现实浪费行为减少。</li>
    <li>反馈为匿名自报，可跳过；行为意愿不等于真实行为；后测紧接体验，未追踪长期保持。</li>
    <li>Q5 结块面粉在游戏第 1 天固定出现，其余 4 题不在本局货单中；Q5 可能受直接接触影响。</li>
    <li>本作品为科普演示，不构成食品安全或医疗建议；游戏结论只对应题面条件，不替代专业机构、监管标准与检测。</li>
  </ul>
</section>`;

/* v4.23.2：结果页次要说明默认折叠仅作用于 ≤1023px；桌面 ≥1024px 默认展开（两栏完整视图） */
function syncResultFolds(){
  const wide = typeof window !== "undefined" && window.innerWidth >= 1024;
  document.querySelectorAll("#fcReport details.fc-rfold").forEach(d => { d.open = wide; });
}

function renderResultPage(){
  const store = loadStore();
  const summary = summarizeClassroom(store.records);
  const settings = store.settings || defaultSettings();
  const n = summary.n;
  const flash = resultFlash;
  resultFlash = "";
  const meta = `本机汇总 · n=${n} 份有效配对 · ${settings.testDate || dateKey()}`;
  const report = buildTeacherReport(summary, settings, familyCountsNow(), dateKey());
  let body = "";
  if(n === 0){
    body = `<div class="fc-empty">
      <p>本机还没有有效配对（n=0）。有效配对需要：前测 5 题 + 七日体验 + 后测 5 题。</p>
      <p>请学生完成课程后把 <code>FC1-</code> 回执码交给老师，在上方「导入学生回执」中批量粘贴；或让全班在同一台设备上轮流完成。</p>
    </div>`;
  }else if(n < FC.smallSample){
    body = `<p class="fc-warn">有效配对不足 5 份：只列出原始记录，不计算平均变化。</p>
      ${rawTableHTML(summary)}`;
  }else{
    const m = summary.metrics;
    const mini = summary.mode === "actionOnly";
    body = `${summary.medium ? `<p class="fc-warn">小样本（n<10）：数字跳动大，仅作本次课堂观察。</p>` : ""}
      <section class="fc-section">
        <h2>核心指标</h2>
        <div class="fc-metrics">
          ${metricCard(mini ? "判断得分率（三选一）" : "判断得分率", "judge", summary, { raw:`合计命中 ${m.preCounts.total}/${n * m.maxPoints} → ${m.postCounts.total}/${n * m.maxPoints}` })}
          ${mini ? "" : metricCard("依据得分率", "basis", summary, { raw:`合计命中 ${m.preCounts.basis}/${n * 5} → ${m.postCounts.basis}/${n * 5}` })}
          ${metricCard("处置得分率", "action", summary, { raw:`合计命中 ${m.preCounts.action}/${n * 5} → ${m.postCounts.action}/${n * 5}` })}
          ${mini ? "" : metricCard("完整判断率", "both", summary, { raw:`两问都对 ${m.preCounts.both}/${n * 5} → ${m.postCounts.both}/${n * 5}` })}
          ${q1WasteCard(summary)}
        </div>
        <p class="fc-summary-line">提高 <b>${m.improved}</b> 人 · 不变 <b>${m.same}</b> 人 · 下降 <b>${m.worse}</b> 人（按 ${m.maxPoints} 个计分点${mini ? "，三选一处置" : ""}）</p>
      </section>
      <section class="fc-section">
        <h2>前后对比</h2>
        <div class="fc-two-col">
          <div>
            <h3>逐人变化（匿名编号）</h3>
            ${dumbbellHTML(summary)}
            <details class="fc-data-details"><summary>逐人数据表（文字替代）</summary>${rawTableHTML(summary)}</details>
          </div>
          <div>
            <h3>分题对比</h3>
            ${perQuestionHTML(summary)}
          </div>
        </div>
      </section>
      <section class="fc-section">
        <h2>后测后自报（匿名反馈，n=${summary.feedback.n}/${n}）</h2>
        ${feedbackHTML(summary)}
      </section>
      <section class="fc-section">
        <h2>游戏内表现（仅体验后，无前测基线）</h2>
        ${gameHTML(summary)}
      </section>`;
  }
  const tabIds = ["report", "detail", "import", "family"];
  if(!tabIds.includes(activeResultTab)) activeResultTab = "report";
  const activeTab = activeResultTab;
  const tabBtn = (key, id, label) => {
    const on = activeTab === key;
    return `<button class="fc-tab${on ? " is-active" : ""}" id="${id}" type="button" role="tab" aria-selected="${on ? "true" : "false"}" aria-controls="fcPanel${key.charAt(0).toUpperCase()}${key.slice(1)}" tabindex="${on ? 0 : -1}" data-fc-tab="${key}">${label}</button>`;
  };
  const panelAttrs = (key, id, tabId) => `id="${id}" role="tabpanel" aria-labelledby="${tabId}" tabindex="0"${activeTab === key ? "" : " hidden"}`;
  app.innerHTML = `<div class="fc-page fc-result-page fc-paper-page">
    <div class="fc-topbar">
      <span class="fc-kicker">校园食品安全课（本机课堂版）· 课堂结果</span>
      <button class="fc-linkbtn" id="fcResultLanding" type="button">返回课堂首页</button>
    </div>
    <main class="fc-result-main">
      <div class="fc-result-head pp-head">
        <div class="pp-head-main">
          <h1 class="fc-h1">这堂课，发生了什么变化？</h1>
          <p class="fc-result-meta" id="fcResultMeta">${esc(meta)}</p>
        </div>
        <div class="p-stamp plain dark fc-stamp" aria-hidden="true">本机汇总<br><b>匿名不排名</b></div>
      </div>
      ${flash ? `<p class="fc-flash" role="status">${esc(flash)}</p>` : ""}
      <div class="fc-toolbar no-print">
        <button class="btn ghost" id="fcCopySummary" type="button">复制课堂摘要</button>
        <button class="btn ghost" id="fcExportCsv" type="button">导出 CSV</button>
        <button class="btn ghost" id="fcExportJson" type="button">导出 JSON</button>
        <button class="btn fc-primary fc-print-report-btn" id="fcPrintReport" type="button">打印报告</button>
      </div>
      <div class="fc-tabs no-print" role="tablist" aria-label="课堂结果视图">
        ${tabBtn("report", "fcTabReport", "课堂报告")}
        ${tabBtn("detail", "fcTabDetail", "逐人与分题")}
        ${tabBtn("import", "fcTabImport", "导入与设置")}
        ${tabBtn("family", "fcTabFamily", "家庭与原始数据")}
      </div>
      <div class="fc-tab-panel" ${panelAttrs("report", "fcPanelReport", "fcTabReport")}>
        <section class="fc-card fc-report" id="fcReport" aria-labelledby="fcReportTitle">${teacherReportHTML(report)}</section>
        <section class="fc-card fc-flow-card no-print">
          <h2>样本流程</h2>
          ${flowHTML(summary, settings)}
        </section>
      </div>
      <div class="fc-tab-panel" ${panelAttrs("detail", "fcPanelDetail", "fcTabDetail")}>
        ${body}
      </div>
      <div class="fc-tab-panel" ${panelAttrs("import", "fcPanelImport", "fcTabImport")}>
        <h2 class="sr-only">导入与设置</h2>
        <section class="fc-card fc-settings-card">
          <h3>课堂信息（选填，仅存本机）</h3>
          <div class="fc-settings">
            <label>课堂名称<input id="fcSetName" type="text" maxlength="80" value="${esc(settings.className || "")}" placeholder="例如：初二（3）班食品安全课"></label>
            <label>日期<input id="fcSetDate" type="date" value="${esc(settings.testDate || dateKey())}"></label>
            <label>实到人数<input id="fcSetPresent" type="number" min="0" max="999" inputmode="numeric" value="${settings.presentCount == null ? "" : esc(String(settings.presentCount))}" placeholder="未记录"></label>
            <label>设备数（选填）<input id="fcSetDevices" type="number" min="0" max="999" inputmode="numeric" value="${settings.deviceCount == null ? "" : esc(String(settings.deviceCount))}" placeholder="例如：20"></label>
          </div>
          <p class="fc-flow-note">未填时摘要显示「课堂名称未填 / 实到人数未记录 / 设备数未记录」，不编造。</p>
        </section>
        <section class="fc-card fc-import no-print">
          <h3>导入学生回执</h3>
          <p class="fc-flow-note">批量粘贴 <code>FC1-</code> 回执码（每行一条，单次最多 200 条）；按 aid 去重，不覆盖已完整的旧记录。</p>
          <textarea id="fcImportText" class="fc-import-text" rows="4" aria-label="粘贴 FC1- 学生回执码（每行一条）" placeholder="粘贴 FC1- 开头的回执码，可一次粘贴多条"></textarea>
          <div class="fc-import-actions">
            <button class="btn fc-primary" id="fcImportCheck" type="button">校验并预览</button>
            <span class="fc-copy-msg" id="fcImportMsg" role="status" aria-live="polite"></span>
          </div>
          <div id="fcImportPreview" class="fc-import-preview"></div>
        </section>
        <section class="fc-card fc-danger-zone no-print">
          <h3>危险操作</h3>
          <p class="fc-flow-note">清空本机课堂记录与汇总，无法恢复；已导出的文件不受影响，正式存档不受影响。</p>
          <button class="btn ghost fc-danger-btn" id="fcClearData" type="button">清空课堂数据</button>
        </section>
      </div>
      <div class="fc-tab-panel" ${panelAttrs("family", "fcPanelFamily", "fcTabFamily")}>
        <section class="fc-card fc-family-card" id="fcFamilyBlock">${familyTeacherInnerHTML()}</section>
        <section class="fc-card fc-data-card">
          ${LIMITS_HTML}
        </section>
      </div>
      <p class="fc-disclaimer">本作品为科普演示，不构成食品安全或医疗建议。游戏内结论只对应题目给定条件，不替代专业机构、监管标准与检测。</p>
    </main>
  </div>`;

  const tabDefs = [
    { key:"report", btn:"fcTabReport", panel:"fcPanelReport" },
    { key:"detail", btn:"fcTabDetail", panel:"fcPanelDetail" },
    { key:"import", btn:"fcTabImport", panel:"fcPanelImport" },
    { key:"family", btn:"fcTabFamily", panel:"fcPanelFamily" }
  ];
  const activateTab = (key, focus) => {
    const next = tabDefs.some(t => t.key === key) ? key : "report";
    activeResultTab = next;
    tabDefs.forEach(t => {
      const btn = document.getElementById(t.btn);
      const panel = document.getElementById(t.panel);
      const on = t.key === next;
      if(btn){
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-selected", on ? "true" : "false");
        btn.tabIndex = on ? 0 : -1;
      }
      if(panel) panel.hidden = !on;
    });
    if(focus){
      const nb = document.getElementById(tabDefs.find(t => t.key === next).btn);
      if(nb) nb.focus();
    }
  };
  tabDefs.forEach(t => {
    const btn = document.getElementById(t.btn);
    if(!btn) return;
    btn.onclick = () => { sfxTap(); activateTab(t.key); };
    btn.onkeydown = e => {
      const idx = tabDefs.findIndex(x => x.key === t.key);
      let ni = idx;
      if(e.key === "ArrowLeft") ni = (idx - 1 + tabDefs.length) % tabDefs.length;
      else if(e.key === "ArrowRight") ni = (idx + 1) % tabDefs.length;
      else if(e.key === "Home") ni = 0;
      else if(e.key === "End") ni = tabDefs.length - 1;
      else return;
      e.preventDefault();
      activateTab(tabDefs[ni].key, true);
    };
  });

  syncResultFolds();
  document.getElementById("fcResultLanding").onclick = () => { sfxTap(); location.href = lessonLandingUrl(); };

  const refreshReport = () => {
    const el = document.getElementById("fcReport");
    if(!el) return;
    const s = loadStore();
    const sm = summarizeClassroom(s.records);
    el.innerHTML = teacherReportHTML(buildTeacherReport(sm, s.settings, familyCountsNow(), dateKey()));
    syncResultFolds();
  };
  const famBlock = document.getElementById("fcFamilyBlock");
  if(famBlock) famBlock.addEventListener("qcr:family-updated", refreshReport);

  /* 设置：即时保存到 qcr_foodclass_v1.settings，不读写其他键 */
  const saveSettingsFromUI = () => {
    const s = loadStore();
    const name = (document.getElementById("fcSetName") || {}).value || "";
    const date = (document.getElementById("fcSetDate") || {}).value || "";
    const pvRaw = (document.getElementById("fcSetPresent") || {}).value || "";
    const pv = pvRaw === "" ? null : Math.max(0, Math.min(999, parseInt(pvRaw, 10) || 0));
    const devRaw = (document.getElementById("fcSetDevices") || {}).value || "";
    const dev = devRaw === "" ? null : Math.max(0, Math.min(999, parseInt(devRaw, 10) || 0));
    s.settings = {
      className: String(name).trim().slice(0, 80),
      testDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : dateKey(),
      presentCount: pv,
      deviceCount: dev
    };
    saveStore(s);
    const metaEl = document.getElementById("fcResultMeta");
    if(metaEl) metaEl.textContent = `本机汇总 · n=${n} 份有效配对 · ${s.settings.testDate}`;
    refreshReport();
  };
  ["fcSetName", "fcSetDate", "fcSetPresent", "fcSetDevices"].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.addEventListener("change", saveSettingsFromUI);
  });

  document.getElementById("fcCopySummary").onclick = () => {
    sfxTap();
    const txt = buildSummaryText(summary, loadStore().settings, dateKey());
    copyText(txt).then(ok => {
      const msg = document.getElementById("fcImportMsg");
      resultFlash = ok ? "课堂摘要已复制（不含匿名编号与单人明细）。" : "复制失败，请手动选择摘要内容复制。";
      renderResultPage();
    });
  };
  document.getElementById("fcExportCsv").onclick = () => {
    sfxTap();
    const s = loadStore();
    downloadData(buildCsv(s.records), `校园食品安全课_课堂数据_${s.settings.testDate || dateKey()}.csv`, "text/csv;charset=utf-8");
    resultFlash = `已导出 CSV（${s.records.length} 条记录，UTF-8 带 BOM）。`;
    renderResultPage();
  };
  document.getElementById("fcExportJson").onclick = () => {
    sfxTap();
    const s = loadStore();
    downloadData(JSON.stringify(buildJsonExport(s, VERSION), null, 2), `校园食品安全课_课堂数据_${s.settings.testDate || dateKey()}.json`, "application/json;charset=utf-8");
    resultFlash = `已导出 JSON（${s.records.length} 条记录，schema qcr_foodclass_v1）。`;
    renderResultPage();
  };
  document.getElementById("fcPrintReport").onclick = () => {
    sfxTap();
    refreshReport();
    /* A4 打印前展开报告内折叠的再教学活动，保证 3 条活动随报告一起打印 */
    document.querySelectorAll("#fcReport details").forEach(d => { d.open = true; });
    try{ window.print(); }catch(e){}
  };
  document.getElementById("fcClearData").onclick = () => {
    sfxTap();
    const s = loadStore();
    let ok = true;
    try{ ok = window.confirm(`将删除本机 ${s.records.length} 份课堂记录与汇总，无法恢复。已导出的文件不受影响。`); }catch(e){ ok = true; }
    if(!ok) return;
    saveStore({ settings: defaultSettings(), records: [] });
    clearRun();
    resultFlash = "已清空本机课堂记录与汇总；正式存档未受影响。";
    renderResultPage();
  };

  document.getElementById("fcImportCheck").onclick = () => {
    sfxTap();
    const text = (document.getElementById("fcImportText") || {}).value || "";
    const msg = document.getElementById("fcImportMsg");
    const box = document.getElementById("fcImportPreview");
    if(!text.trim()){
      if(msg) msg.textContent = "请先粘贴 FC1- 回执码。";
      if(box) box.innerHTML = "";
      pendingImport = null;
      return;
    }
    const st = loadStore();
    const preview = previewReceiptImport(text, st.records, Date.now());
    pendingImport = preview;
    if(msg) msg.textContent = `识别 ${preview.total} 条：有效 ${preview.valid} 条（新增 ${preview.added}、更新 ${preview.updated}、重复 ${preview.duplicate}）、无效 ${preview.invalid.length} 条`;
    const errs = preview.invalid.slice(0, 5).map(e => `<li>第 ${e.index} 条：${esc(e.reason)}</li>`).join("");
    if(box){
      box.innerHTML = `<div class="fc-import-result">
        <p>新增 <b>${preview.added}</b> · 更新 <b>${preview.updated}</b> · 重复 <b>${preview.duplicate}</b> · 无效 <b>${preview.invalid.length}</b></p>
        ${preview.invalid.length > 5 ? `<p class="fc-flow-note">仅列出前 5 条无效原因（共 ${preview.invalid.length} 条）。</p>` : ""}
        ${errs ? `<ul class="fc-import-errors">${errs}</ul>` : ""}
        ${preview.valid > 0 ? `<button class="btn fc-primary" id="fcImportConfirm" type="button">确认导入（${preview.valid} 条有效）</button>` : `<p class="fc-flow-note">没有可导入的有效回执。</p>`}
      </div>`;
    }
    const confirmBtn = document.getElementById("fcImportConfirm");
    if(confirmBtn) confirmBtn.onclick = () => {
      sfxTap();
      const cur = loadStore();
      const fresh = pendingImport;
      if(!fresh){ return; }
      /* 以当前 settings 为准，落盘预览合并后的记录 */
      const saved = saveStore({ settings: cur.settings, records: fresh.records });
      resultFlash = `已导入：新增 ${fresh.added}、更新 ${fresh.updated}、重复 ${fresh.duplicate}、无效 ${fresh.invalid.length}${saved ? "" : "（本机存储不可用，刷新后会丢失）"}。`;
      pendingImport = null;
      activeResultTab = "report";
      renderResultPage();
    };
  };

  bindFamilyTeacher();
}

export { bootLesson, openLessonLanding, openLessonResult, renderLessonGame };
