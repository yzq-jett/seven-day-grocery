/* v4.22 家庭反浪费账本（?ledger=1）
   约束：
   - 只读本机对局记录（S / qcr_save_v3 / qcr_history），不写存储、不清档、不新增 qcr_* 键；
   - 只算误扔好货 X，Y = round1(X × 0.5) kg，Z = round1(Y × 2.5) kg CO₂e（与 impact.js 同口径）；
   - 所有页面、分享卡、A5 打印、复制文字都标注「估算」、0.5 kg/份、2.5 kg CO₂e/kg 与 FAO；
   - 纯本地 Canvas / window.print / clipboard，不调用 /api、AI 或第三方脚本。 */
import { IMPACT_ASSUMPTIONS, fmtNum, ledgerData } from "../game/ledger.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { app, esc } from "./dom.js";
import { copyText } from "./modules.js";
import { openTrial } from "./trial.js";

let ledgerPushed = false;
let shareModalOpen = false;
let pngSeq = 0;
let currentData = null;

function setTitle(t){
  try{ document.title = t ? `${t} · 七日菜店` : "七日菜店"; }catch(e){}
}
function sourceWord(d){
  return d.state === "recent" ? "最近一局" : "本局";
}
function estimateLine(){
  const a = IMPACT_ASSUMPTIONS;
  return `估算口径：${a.weightKgPerPortion} kg/份（可食部估算）；${a.carbonKgPerKg} kg CO₂e/kg 食物浪费（FAO，2013）。重量来源为常见市售份量估算；这是估算，不是称重，也不是完整生命周期核算。`;
}
function shareCopyText(d){
  const w = sourceWord(d);
  return `七日菜店 · 家庭反浪费账本（估算）：${w}扔掉了 ${d.X} 份好货，约 ${fmtNum(d.Y)} kg，${fmtNum(d.Z)} kg CO₂e。按 ${IMPACT_ASSUMPTIONS.weightKgPerPortion} kg/份、${IMPACT_ASSUMPTIONS.carbonKgPerKg} kg CO₂e/kg 食物浪费估算（FAO，2013）；只算误扔好货，不含正常丢弃与退货。还能吃的菜，别急着扔。`;
}

/* ================================================================
   页面渲染
================================================================ */
function headerHTML(){
  return `<header class="lg-top no-print">
    <button class="lg-backbtn" id="lgBackBtn" type="button">← 返回</button>
    <div class="lg-head">
      <h1>家庭反浪费账本</h1>
      <span class="lg-est-tag">估算</span>
    </div>
    <p class="lg-sub">只读本机对局记录，不上传</p>
  </header>`;
}

function dataCardHTML(d){
  const w = sourceWord(d);
  const zero = d.X === 0;
  const main = zero
    ? `<p class="lg-main lg-main-zero">${w}没有误扔好货</p>
       <p class="lg-zero-nums">0 份 · 0 kg · 0 kg CO₂e</p>
       <p class="lg-zero-note">这一局，没有把还能吃的菜扔掉。</p>`
    : `<p class="lg-main">${w}：扔掉了 <b class="lg-num">${d.X}</b> 份好货，约 <b class="lg-num">${fmtNum(d.Y)}</b> kg，<b class="lg-num">${fmtNum(d.Z)}</b> kg CO₂e。</p>`;
  return `<section class="lg-card" id="ledgerCard">
      <div class="lg-status-line">
        <span class="lg-status-chip">${esc(d.statusLabel)}</span>
        ${d.recent && d.dayNote ? `<small>${esc(d.dayNote)}</small>` : ""}
      </div>
      ${main}
      <p class="lg-desc">只统计「还能吃的菜被扔掉」的份数，不含正常丢弃的变质菜与退货。</p>
      ${d.recent ? `<p class="lg-recent-note">这是你最近完成的一局，不是正在进行的对局。</p>` : ""}
      ${d.legacy ? `<p class="lg-legacy">旧记录缺少的字段按未记录处理，只按现有日志估算。</p>` : ""}
      <div class="lg-actions">
        <button class="btn lg-primary" id="lgShareBtn" type="button">生成屏幕分享卡</button>
        <button class="btn ghost" id="lgPrintBtn" type="button">打印 A5 账本</button>
      </div>
      <p class="lg-print-hint">打印预览里选 A5、纵向；如不需要页眉页脚，请在打印设置里关闭。</p>
      <p class="lg-warn" id="lgPrintWarn" hidden>当前浏览器不支持直接打印，请用浏览器菜单打印或保存为 PDF。</p>
      <div class="lg-actions lg-actions-sub">
        <button class="btn ghost" id="lgBackBtnBottom" type="button">返回</button>
      </div>
    </section>
    <p class="lg-estimate">${esc(estimateLine())}</p>
    <p class="lg-closing">还能吃的菜，别急着扔；先看依据，再决定扔不扔。</p>`;
}

function simpleStateHTML(kind, d){
  if(kind === "startedEmpty"){
    return `<section class="lg-card lg-state-card">
      <div class="lg-status-line"><span class="lg-status-chip">本局 · 进行中</span></div>
      <h2 class="lg-state-h">本局还没有判断记录</h2>
      <p class="lg-state-p">先完成一单，再回来看看这本账。</p>
      <div class="lg-actions"><button class="btn ghost" id="lgBackBtnBottom" type="button">返回</button></div>
    </section>`;
  }
  if(kind === "error"){
    return `<section class="lg-card lg-state-card">
      <h2 class="lg-state-h">暂时读不到账本</h2>
      <p class="lg-state-p">本机记录可能暂时不可用，不影响你的对局。可以稍后再看，或先看一袋菜。</p>
      <div class="lg-actions">
        <button class="btn lg-primary" id="lgTryBtn" type="button">看一袋菜</button>
        <button class="btn ghost" id="lgBackBtnBottom" type="button">返回</button>
      </div>
    </section>`;
  }
  return `<section class="lg-card lg-state-card">
    <h2 class="lg-state-h">还没有账本</h2>
    <p class="lg-state-p">先看一袋菜，或开一局七日经营；有对局记录后，这里会按本机日志估算。</p>
    <div class="lg-actions">
      <button class="btn lg-primary" id="lgTryBtn" type="button">看一袋菜</button>
      <button class="btn ghost" id="lgBackBtnBottom" type="button">返回</button>
    </div>
  </section>`;
}

function printSheetHTML(d){
  const a = IMPACT_ASSUMPTIONS;
  return `<section class="lg-print-sheet" id="ledgerPrintSheet" aria-label="家庭反浪费账本 A5 打印卡">
    <header class="lg-ps-head">
      <h1>家庭反浪费账本｜估算</h1>
      <p class="lg-ps-status">${esc(d.statusLabel)}</p>
    </header>
    <div class="lg-ps-main">
      <p>扔掉了 <b>${d.X}</b> 份好货，</p>
      <p>约 <b>${fmtNum(d.Y)}</b> kg，<b>${fmtNum(d.Z)}</b> kg CO₂e。</p>
      ${d.X === 0 ? `<p class="lg-ps-zero">这一局没有误扔好货。</p>` : ""}
    </div>
    <div class="lg-ps-how">
      <h2>怎么算的</h2>
      <ul>
        <li>${a.weightKgPerPortion} kg/份（可食部估算）；</li>
        <li>${a.carbonKgPerKg} kg CO₂e/kg 食物浪费（FAO，2013）；</li>
        <li>只统计还能吃的菜被扔掉，不含正常丢弃的变质菜与退货；</li>
        <li>这是估算，不是称重，也不是完整生命周期核算。</li>
      </ul>
    </div>
    <div class="lg-ps-end">
      <p>还能吃的菜，别急着扔。</p>
      <p>先看依据，再决定扔不扔。</p>
    </div>
    <footer class="lg-ps-foot">
      <p>七日菜店 · 先看依据，再决定扔不扔</p>
      <p>本作品为食品安全科普，不构成医疗建议。</p>
    </footer>
  </section>`;
}

function renderLedgerPage(){
  currentData = ledgerData();
  const d = currentData;
  const printable = d.state === "active" || d.state === "ended" || d.state === "recent";
  app.innerHTML = `<div class="lg-page ledger-page" id="ledgerPage" tabindex="-1">
    <main class="lg-wrap no-print">
      ${headerHTML()}
      ${printable ? dataCardHTML(d) : simpleStateHTML(d.state, d)}
      <p class="lg-disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
    </main>
    ${printable ? printSheetHTML(d) : ""}
  </div>`;
  bindLedger();
  try{ document.getElementById("ledgerPage").focus({ preventScroll:true }); }catch(e){}
}

function bindLedger(){
  const goBack = () => {
    sfxTap();
    if(ledgerPushed){
      ledgerPushed = false;
      try{ history.back(); return; }catch(e){}
    }
    location.href = location.pathname;
  };
  const top = document.getElementById("lgBackBtn");
  if(top) top.onclick = goBack;
  const bottom = document.getElementById("lgBackBtnBottom");
  if(bottom) bottom.onclick = goBack;
  const tryBtn = document.getElementById("lgTryBtn");
  if(tryBtn) tryBtn.onclick = () => {
    sfxTap();
    try{ history.replaceState({}, "", location.pathname); }catch(e){}
    ledgerPushed = false;
    openTrial({ season:"autumn" });
  };
  const shareBtn = document.getElementById("lgShareBtn");
  if(shareBtn) shareBtn.onclick = () => { sfxTap(); openShareModal(currentData); };
  const printBtn = document.getElementById("lgPrintBtn");
  if(printBtn) printBtn.onclick = doPrint;
}

function doPrint(){
  sfxTap();
  if(typeof window.print !== "function"){
    const warn = document.getElementById("lgPrintWarn");
    if(warn) warn.hidden = false;
    return;
  }
  try{ window.print(); }
  catch(e){
    const warn = document.getElementById("lgPrintWarn");
    if(warn) warn.hidden = false;
  }
}

/* ================================================================
   屏幕分享卡（1080 × 1350 PNG）
================================================================ */
function measureCarbonUnit(g, size){
  g.save();
  g.font = `600 ${size}px system-ui,sans-serif`;
  const wCO = g.measureText("CO").width;
  g.font = `700 ${Math.round(size * 0.68)}px system-ui,sans-serif`;
  const w2 = g.measureText("2").width;
  g.font = `600 ${size}px system-ui,sans-serif`;
  const we = g.measureText("e").width;
  g.restore();
  return wCO + 1 + w2 + 1 + we;
}
function drawCarbonUnit(g, x, y, size, color){
  g.save();
  g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = color;
  g.font = `600 ${size}px system-ui,sans-serif`;
  const wCO = g.measureText("CO").width;
  g.fillText("CO", x, y);
  g.font = `700 ${Math.round(size * 0.68)}px system-ui,sans-serif`;
  g.fillText("2", x + wCO + 1, y + Math.round(size * 0.2));
  const w2 = g.measureText("2").width;
  g.font = `600 ${size}px system-ui,sans-serif`;
  g.fillText("e", x + wCO + 1 + w2 + 1, y);
  g.restore();
}
function measureMixed(g, text, size){
  const parts = String(text).split("CO₂e");
  g.save();
  g.font = `600 ${size}px system-ui,sans-serif`;
  let w = 0;
  parts.forEach((p, i) => {
    w += g.measureText(p).width;
    if(i < parts.length - 1) w += measureCarbonUnit(g, size);
  });
  g.restore();
  return w;
}
function drawMixed(g, text, x, y, size, color, align){
  const total = measureMixed(g, text, size);
  let cx = x;
  if(align === "center") cx = x - total / 2;
  else if(align === "right") cx = x - total;
  const parts = String(text).split("CO₂e");
  g.save();
  g.fillStyle = color; g.textAlign = "left"; g.textBaseline = "alphabetic";
  g.font = `600 ${size}px system-ui,sans-serif`;
  parts.forEach((p, i) => {
    if(p){
      g.font = `600 ${size}px system-ui,sans-serif`;
      g.fillText(p, cx, y);
      cx += g.measureText(p).width;
    }
    if(i < parts.length - 1){
      drawCarbonUnit(g, cx, y, size, color);
      cx += measureCarbonUnit(g, size);
    }
  });
  g.restore();
  return total;
}
function rounded(g, x, y, w, h, r){
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function nextPngFilename(){
  pngSeq++;
  return pngSeq <= 1 ? "七日菜店-反浪费账本-估算.png" : `七日菜店-反浪费账本-估算-${pngSeq}.png`;
}
function makeShareCanvas(d){
  const W = 1080, H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  if(!g) throw new Error("canvas unavailable");
  const ink = "#1B140D", soft = "#3C3024", line = "#D6C7AB", paper = "#FFFDF7", green = "#1F4D33";
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#C9B99E"; g.lineWidth = 3; g.strokeRect(28, 28, W - 56, H - 56);
  g.fillStyle = green; g.fillRect(28, 28, W - 56, 12);

  g.textAlign = "left"; g.textBaseline = "alphabetic";
  g.fillStyle = ink; g.font = '800 54px "Noto Serif SC","Songti SC",serif';
  g.fillText("家庭反浪费账本", 84, 150);
  const tag = "估算";
  g.font = '700 28px system-ui,sans-serif';
  const tw = g.measureText(tag).width;
  rounded(g, W - 84 - tw - 44, 104, tw + 44, 52, 26);
  g.fillStyle = "#EFE3CE"; g.fill();
  g.strokeStyle = "#6B5C49"; g.lineWidth = 2; g.stroke();
  g.fillStyle = ink; g.fillText(tag, W - 84 - tw - 22, 140);

  /* 状态标签 */
  g.font = '700 30px system-ui,sans-serif';
  const sw = g.measureText(d.statusLabel).width;
  rounded(g, 84, 196, sw + 48, 56, 14);
  g.fillStyle = "#E7F0E9"; g.fill();
  g.strokeStyle = green; g.lineWidth = 2; g.stroke();
  g.fillStyle = green; g.fillText(d.statusLabel, 108, 234);

  const recent = d.state === "recent";
  if(d.X > 0){
    g.textAlign = "center"; g.fillStyle = ink;
    g.font = '800 92px "Noto Serif SC","Songti SC",serif';
    g.fillText(`扔掉了 ${d.X} 份好货`, W / 2, 468);
    drawMixed(g, `约 ${fmtNum(d.Y)} kg · ${fmtNum(d.Z)} kg CO₂e`, W / 2, 604, 60, soft, "center");
  }else{
    g.textAlign = "center"; g.fillStyle = ink;
    g.font = '800 78px "Noto Serif SC","Songti SC",serif';
    g.fillText(recent ? "最近一局没有误扔好货" : "这一局没有误扔好货", W / 2, 468);
    drawMixed(g, "0 份 · 0 kg · 0 kg CO₂e", W / 2, 604, 54, soft, "center");
  }

  g.strokeStyle = line; g.lineWidth = 2;
  g.beginPath(); g.moveTo(84, 742); g.lineTo(W - 84, 742); g.stroke();

  drawMixed(g, `${IMPACT_ASSUMPTIONS.weightKgPerPortion} kg/份 · ${IMPACT_ASSUMPTIONS.carbonKgPerKg} kg CO₂e/kg 食物浪费（FAO，2013）。`, W / 2, 840, 28, soft, "center");
  g.textAlign = "center"; g.fillStyle = soft; g.font = '500 27px system-ui,sans-serif';
  g.fillText("只算误扔的好货，不含正常丢弃的变质菜与退货；是估算，不是称重。", W / 2, 900, W - 168);

  g.fillStyle = ink; g.font = '800 44px "Noto Serif SC","Songti SC",serif';
  g.fillText("还能吃的菜，别急着扔。", W / 2, 1040);
  g.fillStyle = green; g.font = '700 30px system-ui,sans-serif';
  g.fillText("七日菜店 · 先看依据，再决定扔不扔", W / 2, 1140);
  g.fillStyle = soft; g.font = '500 28px system-ui,sans-serif';
  g.fillText("食品安全科普，不构成医疗建议。", W / 2, 1210);

  const dataUrl = cv.toDataURL("image/png");
  if(!dataUrl || dataUrl.indexOf("data:image/png") !== 0) throw new Error("export failed");
  return { canvas:cv, dataUrl };
}

function closeShareModal(){
  const m = document.getElementById("lgShareModal");
  if(m) m.remove();
  shareModalOpen = false;
  const btn = document.getElementById("lgShareBtn");
  if(btn){ try{ btn.focus({ preventScroll:true }); }catch(e){} }
}
function openShareModal(d){
  if(!d || !(d.state === "active" || d.state === "ended" || d.state === "recent")) return;
  closeShareModal();
  const copy = shareCopyText(d);
  let result = null, err = null;
  try{ result = makeShareCanvas(d); }
  catch(e){ err = e; }
  const modal = document.createElement("div");
  modal.id = "lgShareModal";
  modal.className = "lg-modal";
  modal.innerHTML = `<div class="lg-modal-mask"></div>
    <div class="lg-modal-card" role="dialog" aria-modal="true" aria-label="屏幕分享卡预览" tabindex="-1">
      <h2>屏幕分享卡 · 1080×1350</h2>
      <div class="lg-share-stage" id="lgShareStage"></div>
      ${err ? `<p class="lg-share-err" role="alert">分享卡生成失败，可直接复制文字或打印 A5 账本。</p>` : ""}
      <label class="lg-share-textlabel" for="lgShareText">分享文字（可长按或全选复制）</label>
      <textarea id="lgShareText" class="lg-share-text" readonly rows="3">${esc(copy)}</textarea>
      <p class="lg-share-msg" id="lgShareMsg" role="status" aria-live="polite"></p>
      <div class="lg-share-actions">
        ${result ? `<button class="btn lg-primary" id="lgSavePng" type="button">保存 PNG</button>` : ""}
        <button class="btn ghost" id="lgCopyText" type="button">复制文字</button>
        <button class="btn ghost" id="lgPrintFromModal" type="button">打印 A5 账本</button>
        <button class="btn ghost" id="lgCloseShare" type="button">关闭</button>
      </div>
    </div>`;
  (document.getElementById("ledgerPage") || document.body).appendChild(modal);
  shareModalOpen = true;
  const stage = modal.querySelector("#lgShareStage");
  if(result){
    result.canvas.className = "lg-share-canvas";
    result.canvas.setAttribute("role", "img");
    result.canvas.setAttribute("aria-label", "家庭反浪费账本屏幕分享卡预览");
    stage.appendChild(result.canvas);
  }
  modal.querySelector(".lg-modal-mask").onclick = closeShareModal;
  const closeBtn = modal.querySelector("#lgCloseShare");
  if(closeBtn) closeBtn.onclick = () => { sfxTap(); closeShareModal(); };
  const printBtn = modal.querySelector("#lgPrintFromModal");
  if(printBtn) printBtn.onclick = doPrint;
  const saveBtn = modal.querySelector("#lgSavePng");
  if(saveBtn && result) saveBtn.onclick = () => {
    sfxTap();
    try{
      const a = document.createElement("a");
      a.href = result.dataUrl; a.download = nextPngFilename();
      document.body.appendChild(a); a.click(); a.remove();
      const msg = document.getElementById("lgShareMsg");
      if(msg) msg.textContent = "已保存 PNG。";
    }catch(e){
      const msg = document.getElementById("lgShareMsg");
      if(msg) msg.textContent = "保存失败，可直接复制文字或打印 A5 账本。";
    }
  };
  const copyBtn = modal.querySelector("#lgCopyText");
  if(copyBtn) copyBtn.onclick = () => {
    sfxTap();
    const msg = document.getElementById("lgShareMsg");
    copyText(copy).then(ok => {
      if(msg) msg.textContent = ok ? "已复制分享文字。" : "复制失败，请长按或全选文字复制";
    }).catch(() => {
      if(msg) msg.textContent = "复制失败，请长按或全选文字复制";
    });
  };
  try{ modal.querySelector(".lg-modal-card").focus({ preventScroll:true }); }catch(e){}
}

/* 弹窗内 Esc 关闭（只在分享预览打开时生效） */
document.addEventListener("keydown", e => {
  if(e.key === "Escape" && shareModalOpen){
    e.preventDefault();
    closeShareModal();
  }
});

/* ================================================================
   入口（由 main.js 的 boot 调用）
================================================================ */
function bootLedger(){
  sfxPage();
  setTitle("家庭反浪费账本");
  ledgerPushed = !!(history.state && history.state.qcrLedger);
  renderLedgerPage();
  return true;
}
function openLedger(opts){
  const o = opts || {};
  sfxPage();
  setTitle("家庭反浪费账本");
  if(o.fromApp){
    ledgerPushed = true;
    try{ history.pushState({ qcrLedger:true }, "", location.pathname + "?ledger=1"); }catch(e){}
  }else{
    ledgerPushed = false;
  }
  renderLedgerPage();
}

export { bootLedger, openLedger, ledgerData };
