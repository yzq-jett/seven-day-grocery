import { TRUTH_LABEL } from "../data/items.js";
import { checkAchievements } from "../game/achievements.js";
import { dailyRecord, emojiRows, resultDetail, saveDailyResult, shareText } from "../game/daily.js";
import { ending } from "../game/ending.js";
import { buildRunImpact } from "../game/impact.js";
import { logLoss, logMeta, logPayload, logToText } from "../game/log.js";
import { filterSoldMistakes, saveHistory, unlockEnding } from "../game/progress.js";
import { buildReview } from "../game/review.js";
import { radar } from "../game/radar.js";
import { actionLabel } from "../game/rules.js";
import { newGame } from "../game/session.js";
import { S, setS } from "../game/state.js";
import { sfxGrade, sfxSettle, sfxTap, sfxTaunt } from "../services/sound.js";
import { save, wipe } from "../game/session.js";
import { app, downloadData, esc } from "./dom.js";
import { galleryHTML, showAchieveToast } from "./drawers.js";
import { renderReplay } from "./game.js";
import { renderHome } from "./home.js";
import { icon } from "./icons.js";
import { bindImpactCopy, impactBillHTML } from "./impact.js";
import { withLazy } from "./loading.js";
import { radarHTML } from "./radar.js";
import { judgmentSkillsHTML } from "./depth.js";
import { route } from "./router.js";
import { renderLethalPage } from "./v428-pages.js";
import { itemSVG, itemIdByName } from "./scenes.js";

let postersPromise = null;
function getPosters(){
  if(!postersPromise) postersPromise = withLazy("结果卡", () => import("./posters.js"));
  return postersPromise;
}
function closePosterIfLoaded(){
  if(postersPromise) postersPromise.then(m => m.closePoster()).catch(() => {});
}

function renderEnding(){
  const e = ending();
  const isNew = unlockEnding(e.id);
  if(!S.histSaved){ S.histSaved = true; saveHistory(e); }
  /* v4.1 每日一局：把这一局的结果记进 qcr_daily，用于战绩与分享 */
  if(S.mode === "daily" && !S.dailySaved){
    const rows = emojiRows(S.log);
    const detail = resultDetail(S.log);
    saveDailyResult({
      key:S.dateKey, seed:S.seed, season:S.season,
      grade:e.grade, title:e.title,
      rows, cells:rows.join(""),
      correct:(S.log || []).filter(x => x.correct).length,
      total:(S.log || []).length,
      wrong:detail.wrong, stuck:detail.stuck
    });
    S.dailySaved = true;
    save();
  }
  sfxSettle();
  sfxGrade(e.grade);
  if(S.lethalHit) setTimeout(sfxTaunt, 260);
  closePosterIfLoaded();
  /* v4.28 A 批：致命档走「那口没救回来的」公益警示特页（不改结算，只换呈现）。
     真实致命档健康会归零；旧测试夹具会把 H 改回 72，因此这里以 H<=0 兜底，避免误占普通结局版式。 */
  if(S.lethalHit && S.H <= 0){
    renderLethalPage({
      container: app,
      info: S.lethalInfo || null,
      season: S.season,
      from: "ending",
      back: () => { wipe(); setS(null); renderHome(); }
    });
    const newEnding = checkAchievements("endingUnlock", S);
    if(newEnding && newEnding.length) showAchieveToast(newEnding);
    const newGameEnd = checkAchievements("gameEnd", S);
    if(newGameEnd && newGameEnd.length) showAchieveToast(newGameEnd);
    return;
  }
  const runImp = buildRunImpact(S.log);
  app.innerHTML = `
  <main class="overlay ending-overlay">
    <h1 class="sr-only">结局：${esc(e.title)}</h1>
    <div class="sheet-card ending-card">
      <div class="ending-cols">
        <section class="ending-col ending-main">
          <div class="ending-top">
            <div class="kicker" style="color:${e.bad ? "var(--c-clay-ink-paper)" : "var(--c-amber-ink-paper)"}">七天 · 结算${e.secret ? " · 隐藏结局" : ""}</div>
            <button class="result-jump" id="endingResultJump" type="button">${icon("receipt")} 结果卡</button>
          </div>
          <div class="grade ${e.bad ? "fail" : ""}" ${!e.bad && e.grade.length > 1 ? 'style="color:var(--c-amber-ink-paper)"' : ""}>${e.grade}</div>
          <h2>${esc(e.title)}${isNew ? `<span class="new-badge">新解锁</span>` : ``}</h2>
          <p style="white-space:pre-line">${esc(e.text)}</p>
          <div class="end-stats">
            <div class="stat"><div class="n" style="color:var(--c-leaf-ink-paper)">${S.H}</div><div class="t">健康</div><div class="ebar"><i style="width:${S.H}%;background:var(--c-leaf-500)"></i></div></div>
            <div class="stat"><div class="n" style="color:var(--c-amber-ink-paper)">${S.P}</div><div class="t">利润</div><div class="ebar"><i style="width:${S.P}%;background:var(--c-lamp-500)"></i></div></div>
            <div class="stat"><div class="n" style="color:#1E4B6B">${S.T}</div><div class="t">信任</div><div class="ebar"><i style="width:${S.T}%;background:#4C7FA8"></i></div></div>
          </div>
          <p style="font-size:12px;color:var(--c-ink-muted-paper);margin-top:10px">本局：情报 ${S.stats.intel} 次 · 误扔好货 ${S.stats.wasteSafe} 次 · 健康事故 ${S.stats.accidents} 次 · 存货过夜 ${S.stats.kept} 次</p>
          ${impactBillHTML(runImp, "run")}
          <div class="ending-ledger-entry">
            <button class="btn ghost" id="endingLedgerBtn" type="button">把账本带回家</button>
            <small>只算误扔好货 · 可打印 A5 账本 / 保存屏幕分享卡</small>
          </div>
          ${S.late ? `<p style="font-size:12px;color:var(--c-clay-ink-paper);margin-top:6px">⚠ 关店之后，还有 ${S.late} 笔账才到期——已经一并算进上面的数字。</p>` : ``}
          ${(S.log && S.log.length) ? reviewHTML(S.log) : ((filterSoldMistakes(S.mistakes).length) ? `<div class="review">
            <div class="rv-h">复盘 · 你放出去的坏货 ${filterSoldMistakes(S.mistakes).length} 份</div>
            ${filterSoldMistakes(S.mistakes).map(m => `<div class="rv-row rv-row-art"><span class="rv-art">${itemSVG(itemIdByName(m.name), { label:m.name })}</span><div class="rv-text">第 ${m.day} 天 · ${esc(m.name)}：${m.action === "sell" ? "直接卖了" : "加工后卖了"} → ${m.truth === "lethal" ? "致命，无解药" : m.truth === "toxin" ? "毒素型，加热也去不掉" : "微生物型，加热本可灭活"}</div></div>`).join("")}
          </div>` : ``)}
          ${(S.log && S.log.length) ? judgmentSkillsHTML(S.log) : ``}
        </section>
        <section class="ending-col ending-side">
          ${(S.log && S.log.length) ? radarHTML(radar(S.log)) : ``}
          ${(S.identified && S.identified.length) ? `<div class="review">
            <div class="rv-h">你亲手验出的病原 ${S.identified.length} 种</div>
            ${S.identified.slice(0, 6).map(x => `<div class="rv-row"><b>${esc(x.name)}</b> · ${esc(x.agent)}</div>`).join("")}
          </div>` : ``}
          ${(S.log && S.log.length) ? pathHTML(S.log) : ``}
          ${galleryHTML()}
          ${e.replay ? `<button class="btn dark" id="replayBtn">看看那袋面粉从哪来（田间回放）</button>` : ``}
        </section>
      </div>
      <div class="ending-foot">
        <div class="poster-dock" id="posterDock">
          <div class="poster-seg" role="group" aria-label="生成图（一次只开一张）">
            <button class="seg-btn" type="button" data-poster="mine" aria-pressed="false">🖼 分享图 · 本局</button>
            <button class="seg-btn" type="button" data-poster="all" aria-pressed="false">🖼 分享图 · 档案</button>
            ${(S.log && S.log.length) ? `<button class="seg-btn" type="button" data-poster="review" aria-pressed="false">${icon("file")} 复盘图</button>` : ``}
            <button class="seg-btn" type="button" data-poster="week" aria-pressed="false">${icon("news")} 经营周报</button>
          </div>
          <button class="btn ghost ending-result-btn" id="resultCardBtn" type="button">${icon("receipt")} 生成结果卡 · 1080×1350 PNG</button>
          <div class="poster-panel" id="posterPreview" hidden></div>
        </div>
        <div class="end-actions">
          ${S.mode === "daily" ? `<button class="btn ghost" id="dailyShare">${icon("share")} 复制今日战绩</button>
          <button class="btn ghost" id="boardBtn">${icon("trophy")} 今日榜</button>` : ``}
          <button class="btn ghost" id="coachBtn">${icon("compass")} 诊断</button>
          <button class="btn" id="againBtn">再开一局</button>
          <button class="btn ghost" id="homeBtn">回到首页</button>
        </div>
      </div>
    </div>
  </main>`;
  if(e.replay) document.getElementById("replayBtn").onclick = () => { sfxTap(); renderReplay(0); };
  bindImpactCopy(runImp, "run");
  const endingLedgerBtn = document.getElementById("endingLedgerBtn");
  if(endingLedgerBtn) endingLedgerBtn.onclick = async () => {
    sfxTap();
    closePosterIfLoaded();
    const m = await withLazy("家庭反浪费账本", () => import("./ledger.js"));
    m.openLedger({ fromApp:true });
  };
  document.querySelectorAll("[data-poster]").forEach(btn => {
    btn.onclick = async () => {
      const kind = btn.dataset.poster;
      const pm = await getPosters();
      if(pm.posterKind() === kind){ pm.closePoster(); return; }
      sfxTap();
      try{
        let ok = true;
        if(kind === "mine") ok = pm.makePoster(e, "mine");
        else if(kind === "all") ok = pm.makePoster(e, "all");
        else if(kind === "review") ok = pm.makeReviewPoster();
        else if(kind === "week") ok = pm.makeWeekReport();
        if(ok === false) pm.posterError(kind);
      }catch(err){ pm.posterError(kind); }
    };
  });
  const ds = document.getElementById("dailyShare");
  if(ds) ds.onclick = async () => {
    sfxTap();
    const m = await withLazy("复制战绩", () => import("./modules.js"));
    m.copyText(shareText(dailyRecord(S.dateKey))).then(ok => {
      ds.innerHTML = ok ? `${icon("check")} 已复制` : `${icon("share")} 复制失败`;
    });
  };
  document.getElementById("coachBtn").onclick = async () => {
    sfxTap();
    const m = await withLazy("诊断教练", () => import("./coach.js"));
    m.openCoach();
  };
  const rcb = document.getElementById("resultCardBtn");
  if(rcb) rcb.onclick = async () => {
    const pm = await getPosters();
    try{ if(pm.makeResultCard("ending") === false) pm.posterError("result", "本局还没有判断记录，先经营一局再生成结果卡。"); }
    catch(err){ pm.posterError("result"); }
  };
  /* v4.13.1：结局页顶部也有一个结果卡入口，不必滚到页尾的分段按钮区 */
  const erj = document.getElementById("endingResultJump");
  if(erj) erj.onclick = () => { if(rcb) rcb.click(); };
  const bb = document.getElementById("boardBtn");
  if(bb) bb.onclick = async () => {
    sfxTap();
    const m = await withLazy("每日榜", () => import("./community.js"));
    m.openBoard();
  };
  const pj = document.getElementById("pathJson"), pt = document.getElementById("pathTxt");
  if(pj) pj.onclick = () => { sfxTap(); downloadData(JSON.stringify(logPayload(S.log, logMeta()), null, 2), `七日菜店_决策日志_${S.season}_${Date.now()}.json`, "application/json;charset=utf-8"); };
  if(pt) pt.onclick = () => { sfxTap(); downloadData(logToText(S.log, logMeta()), `七日菜店_决策日志_${S.season}_${Date.now()}.txt`, "text/plain;charset=utf-8"); };
  document.getElementById("againBtn").onclick = () => { closePosterIfLoaded(); wipe(); newGame(); save(); route(); };
  document.getElementById("homeBtn").onclick = () => { closePosterIfLoaded(); wipe(); setS(null); renderHome(); };

  // --- 成就触发：结局结算时（gameEnd + endingUnlock） ---
  const newEnding = checkAchievements("endingUnlock", S);
  if(newEnding && newEnding.length) showAchieveToast(newEnding);
  const newGameEnd = checkAchievements("gameEnd", S);
  if(newGameEnd && newGameEnd.length) showAchieveToast(newGameEnd);
}

function reviewHTML(log){
  const r = buildReview(log);
  const bs = r.basis;
  const basisLine = bs && bs.answered
    ? `<div class="rv-row" id="endingBasisReview"><b>判断准确率（处置与依据都对）${bs.judgeAccuracy}%</b> · 依据正确 ${bs.basisCorrect}/${bs.answered} · 处置正确 ${bs.disposalCorrect}/${bs.total}${bs.guessedRight ? ` · 蒙对 ${bs.guessedRight} 件` : ""}</div>`
    : `<div class="rv-row" id="endingBasisReview"><b>判断准确率</b>：本局没有记录判断依据（旧存档从下一局开始记录）。</div>`;
  return `<div class="review log-review">
    <div class="rv-h">复盘 · ${r.total} 次判断，判错 ${r.errors.length} 件${r.waste.length ? ` · 误扔 ${r.waste.length} 件` : ""}</div>
    ${basisLine}
    ${r.errors.length ? r.errors.slice(0, 8).map(x => `<div class="rv-row rv-row-art"><span class="rv-art">${itemSVG(itemIdByName(x.id), { label:x.id })}</span><div class="rv-text"><b>第 ${x.day} 天 · ${esc(x.id)}</b>：${actionLabel(x.action)} → ${esc(TRUTH_LABEL[x.truth] || x.truth)}${x.overnightDir ? ` · 过夜：${esc(x.overnightDir)}` : ""}<br><span class="rv-why">${esc(x.note)} · 知识点：${esc(x.agent || "—")}</span></div></div>`).join("") : `<div class="rv-row">没有安全判定错误。${r.waste.length ? "只有一些好货被误扔。" : ""}</div>`}
    ${r.errors.length > 8 ? `<div class="rv-row">还有 ${r.errors.length - 8} 件判错，完整记录见「决策日志」。</div>` : ""}
    <div class="rv-h" style="margin-top:12px">下次策略</div>
    ${r.tips.map(t => `<div class="rv-row">· ${esc(t)}</div>`).join("")}
  </div>`;
}
/* v2.7：结局页的「判断路径」放进总结卡正常文档流；此前它挂在 body 上，DOM 位于结算屏之后、
   层级又低于结算屏，看起来像掉到页面最下面。 */
function pathHTML(log){
  return `<details class="path-fold" id="pathFold">
    <summary><b>🧾 判断路径</b><span>${log.length} 次判断 · 每一单怎么走的</span></summary>
    <div class="path-list">${log.map((x, i) => `<div class="log-row ${x.correct ? "ok" : "bad"}">
      <div class="log-top"><i class="log-art" aria-hidden="true">${itemSVG(itemIdByName(x.id), { label:x.id })}</i><b>#${String(i + 1).padStart(2, "0")} 第${x.day}天 · ${esc(x.id)}</b><span>${actionLabel(x.action)}</span></div>
      <div class="log-tags">${(x.intel || []).map(t => `<em>${esc(t)}</em>`).join("")}${x.overnightDir ? `<em class="carry">过夜：${esc(x.overnightDir)}</em>` : ""}<em class="truth">${esc(TRUTH_LABEL[x.truth] || x.truth)}</em><em class="${x.correct ? "good" : "bad"}">${x.correct ? "✓ 正确" : "✗ 错误"}${x.waste ? " · 误扔" : ""}</em>${x.basisLabel ? `<em class="basis-tag">依据：${esc(x.basisLabel)}${x.basisCorrect === true ? " ✓" : x.basisCorrect === false ? " ✗" : ""}</em>` : ""}${x.guessedRight ? `<em class="luck-tag">蒙对</em>` : ""}</div>
      <div class="log-res">${esc(x.note)}${logLoss(x) !== "无直接数值损失" ? " · " + esc(logLoss(x)) : ""}</div>
      <div class="log-know">知识点：${esc(x.agent || "—")}</div>
    </div>`).join("")}</div>
    <div class="path-actions">
      <button class="btn ghost" id="pathJson">⬇ 导出 JSON</button>
      <button class="btn ghost" id="pathTxt">⬇ 导出文本</button>
    </div>
  </details>`;
}

export { renderEnding, reviewHTML, pathHTML };
