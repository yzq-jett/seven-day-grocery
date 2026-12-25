import { VERSION } from "../config.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { SEASONS, SEASON_COLOR } from "../data/copy.js";
import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { achCount } from "../game/achievements.js";
import { ending } from "../game/ending.js";
import { buildDayImpact, buildRunImpact } from "../game/impact.js";
import { dossier, threatTotal } from "../game/progress.js";
import { buildReview, basisStats } from "../game/review.js";
import { actionLabel } from "../game/rules.js";
import { radar, radarHighlights } from "../game/radar.js";
import { judgmentSkills } from "../game/depth.js";
import { S } from "../game/state.js";
import { shareUrl } from "../game/share.js";
import { sfxPage } from "../services/sound.js";
import { drawQR } from "./qr.js";
import { drawRadarCanvas } from "./radar.js";

/* ---------- v4.5.1 生成图互斥折叠：结局页只保留一个预览面板、一张 canvas ----------
   入口是分段按钮 [data-poster]；点开只生成当前这一张，切另一张先关掉上一张，
   关闭时把 canvas 宽高清零并清空面板、dataUrl 引用，避免旧图和 data URL 残留。 */
let activePoster = null; // { kind, canvas, dataUrl }
let posterTrigger = null; // v4.19：打开预览前的触发按钮，关闭后焦点归位

function posterKind(){ return activePoster ? activePoster.kind : null; }

function syncPosterButtons(){
  const kind = activePoster ? activePoster.kind : null;
  document.querySelectorAll("[data-poster]").forEach(b => {
    const on = !!kind && b.dataset.poster === kind;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const ov = document.querySelector(".ending-overlay");
  if(ov) ov.classList.toggle("has-poster", !!activePoster);
}

function closePoster(keepFocus){
  const wasOpen = !!(activePoster || (document.getElementById("posterPreview") && !document.getElementById("posterPreview").hidden));
  if(activePoster){
    const cv = activePoster.canvas;
    if(cv){
      try{ cv.width = 0; cv.height = 0; }catch(err){}
      if(cv.parentNode) cv.parentNode.removeChild(cv);
    }
    activePoster.dataUrl = null;
    activePoster = null;
  }
  const p = document.getElementById("posterPreview");
  if(p){ p.hidden = true; p.innerHTML = ""; p.removeAttribute("data-kind"); p.removeAttribute("role"); p.removeAttribute("aria-label"); p.removeAttribute("tabindex"); }
  syncPosterButtons();
  if(wasOpen && !keepFocus && posterTrigger){
    const t = posterTrigger;
    posterTrigger = null;
    if(t.isConnected && typeof t.focus === "function"){
      try{ t.focus({ preventScroll:true }); }catch(err){}
    }
  }
}

/* 生成失败：只在同一个面板里写一行错误，清掉旧图，不保留上一张 */
function posterError(kind, message){
  closePoster();
  const p = document.getElementById("posterPreview");
  if(!p) return;
  p.hidden = false;
  p.dataset.kind = kind;
  const box = document.createElement("div");
  box.className = "poster-err";
  box.setAttribute("role", "alert");
  box.textContent = message || "生成失败：这次没能画出图，请再点一次重试（上一张已清掉）。";
  p.appendChild(box);
  activePoster = { kind, canvas:null, dataUrl:null };
  syncPosterButtons();
}

function showPoster(kind, o){
  const ae = document.activeElement;
  if(ae && ae !== document.body && !(ae.closest && ae.closest("#posterPreview")) && typeof ae.focus === "function"){
    posterTrigger = ae;
  }
  closePoster(true);
  const p = document.getElementById("posterPreview");
  if(!p) throw new Error("poster panel missing");
  p.hidden = false;
  p.dataset.kind = kind;
  p.setAttribute("role", "region");
  p.setAttribute("aria-label", o.alt ? o.alt + "预览" : "生成图预览");
  p.tabIndex = -1;
  const wrap = document.createElement("div");
  wrap.className = "share-wrap poster-wrap";
  const stage = document.createElement("div");
  stage.className = "poster-stage";
  o.canvas.classList.add("poster-canvas");
  o.canvas.setAttribute("role", "img");
  o.canvas.setAttribute("aria-label", o.alt || "生成图");
  stage.appendChild(o.canvas);
  const actions = document.createElement("div");
  actions.className = "share-actions";
  const shareBtn = document.createElement("button");
  shareBtn.type = "button"; shareBtn.className = "btn poster-share-btn";
  shareBtn.textContent = o.canNativeShare ? "📤 系统分享" : "📤 分享";
  const saveBtn = document.createElement("button");
  saveBtn.type = "button"; saveBtn.className = "btn ghost poster-save-btn";
  saveBtn.textContent = "💾 保存图片";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button"; closeBtn.className = "btn ghost poster-close-btn";
  closeBtn.setAttribute("aria-label", "关闭预览");
  closeBtn.textContent = "✕ 收起";
  closeBtn.onclick = () => closePoster();
  actions.append(shareBtn, saveBtn, closeBtn);
  const hint = document.createElement("div");
  hint.className = "share-hint";
  hint.textContent = o.hint || "";
  wrap.append(stage, actions, hint);
  p.innerHTML = "";
  p.appendChild(wrap);
  activePoster = { kind, canvas:o.canvas, dataUrl:o.dataUrl };
  /* v4.19：打开后焦点进入预览区；Esc 或「收起」关闭后回到触发按钮 */
  try{ p.focus({ preventScroll:true }); }catch(err){}
  /* 结果卡入口在页面底部时，生成后把预览带回视野，避免「点了没反应」 */
  setTimeout(() => { try{ p.scrollIntoView({ block:"nearest" }); }catch(err){} }, 30);
  const save = () => {
    if(!activePoster || !activePoster.dataUrl) return;
    const a = document.createElement("a");
    a.href = activePoster.dataUrl; a.download = o.fname;
    document.body.appendChild(a); a.click(); a.remove();
  };
  saveBtn.onclick = save;
  shareBtn.onclick = () => {
    if(o.canNativeShare){
      navigator.share({ files:[o.file], title:o.shareTitle || "七日菜店", text:o.shareText || "" })
        .catch(err => { if(err && err.name !== "AbortError") save(); });
    }else{
      save();
      if(o.savedHint) hint.textContent = o.savedHint;
    }
  };
  syncPosterButtons();
}

function wrapCanvas(g, text, maxW){
  const lines = []; let line = "";
  String(text || "").split("").forEach(ch => {
    if(line && g.measureText(line + ch).width > maxW){ lines.push(line); line = ch; }
    else line += ch;
  });
  if(line) lines.push(line);
  return lines;
}
function makeReviewPoster(){
  if(!S || !Array.isArray(S.log) || !S.log.length) return false;
  sfxPage();
  const W = 1080, H = 1440;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const season = (SEASONS[S.season] && SEASONS[S.season].name) || "秋收";
  const accent = SEASON_COLOR[S.season] || "#D9AE4A";
  const r = buildReview(S.log);
  const e = ending();
  const frame = gradeColor(e);
  posterBg(g, W, H);
  posterFrame(g, W, H, accent);

  g.textAlign = "left"; g.fillStyle = PAL.sand; g.font = "600 30px system-ui,sans-serif";
  g.fillText("七日菜店 · 决策复盘", 76, 120);
  g.textAlign = "right"; g.fillStyle = accent; g.font = "700 30px system-ui,sans-serif";
  g.fillText(season, W - 76, 120);

  g.textAlign = "center";
  g.fillStyle = frame; g.font = "800 150px " + SERIF;
  g.fillText(e.grade, W / 2, 344);
  g.fillStyle = PAL.cream; g.font = "800 46px " + SERIF;
  g.fillText(e.title, W / 2, 418);
  g.fillStyle = "rgba(246,240,225,.72)"; g.font = "600 27px system-ui,sans-serif";
  g.fillText(`${r.total} 次判断 · 判对 ${r.correct} · 判错 ${r.errors.length} · 误扔 ${r.waste.length}`, W / 2, 476);

  /* 判错的货 + 下次策略：整块装进一张米白纸卡；先算高度，放不下就少列几条，
     保证卡片永远不压到底部落款 */
  const cardX = 96, cardW = W - 192, cardY = 536;
  const maxCardH = (H - 96 - 146) - cardY;
  const rowH = 100, tipRowH = 42;
  let showErrors = Math.min(5, r.errors.length);
  let showTips = Math.min(3, r.tips.length);
  const moreH = () => (r.errors.length > showErrors ? 34 : 0);
  const cardHeight = () => 96 + (r.errors.length ? showErrors * rowH + moreH() : 40) + 74 + showTips * tipRowH + 24;
  while(cardHeight() > maxCardH && showErrors > 2) showErrors--;
  while(cardHeight() > maxCardH && showTips > 1) showTips--;
  const cardH = Math.min(cardHeight(), maxCardH);
  posterCard(g, cardX, cardY, cardW, cardH, 28);

  g.textAlign = "left";
  let y = cardY + 60;
  g.fillStyle = PAL.ink; g.font = "800 30px " + SERIF;
  g.fillText("判错的货", cardX + 40, y);
  y += 30;
  if(r.errors.length){
    r.errors.slice(0, showErrors).forEach(x => {
      g.fillStyle = PAL.clay; g.font = "700 26px system-ui,sans-serif";
      g.fillText(`第 ${x.day} 天 · ${x.id}`, cardX + 40, y + 14);
      g.fillStyle = PAL.inkMid; g.font = "500 21px system-ui,sans-serif";
      g.fillText(`${actionLabel(x.action)} → ${TRUTH_LABEL[x.truth] || x.truth}`, cardX + 40, y + 44);
      g.fillStyle = PAL.inkSoft; g.font = "400 19px system-ui,sans-serif";
      const kp = wrapCanvas(g, "知识点：" + (x.agent || "—") + " · " + (x.note || ""), cardW - 120);
      kp.slice(0, 1).forEach(line => g.fillText(line, cardX + 40, y + 70));
      y += rowH;
    });
    if(r.errors.length > showErrors){
      g.fillStyle = PAL.inkSoft; g.font = "400 19px system-ui,sans-serif";
      g.fillText(`……另有 ${r.errors.length - showErrors} 件，完整记录见游戏内决策日志`, cardX + 40, y + 6);
      y += 34;
    }
  }else{
    g.fillStyle = PAL.inkSoft; g.font = "500 22px system-ui,sans-serif";
    g.fillText("没有安全判定错误。", cardX + 40, y + 8); y += 40;
  }

  y += 42;
  g.fillStyle = PAL.ink; g.font = "800 30px " + SERIF;
  g.fillText("下次策略", cardX + 40, y);
  y += 8;
  r.tips.slice(0, showTips).forEach(t => {
    g.fillStyle = PAL.inkSoft; g.font = "500 21px system-ui,sans-serif";
    wrapCanvas(g, "· " + t, cardW - 120).slice(0, 1).forEach(line => { g.fillText(line, cardX + 40, y + 22); });
    y += tipRowH;
  });

  posterFoot(g, W, H, accent);
  drawShareCode(g, W, H);

  const dataUrl = cv.toDataURL("image/png");
  const fname = "七日菜店_复盘_" + season + "_" + String(e.grade).replace(/[\\/:*?"<>|]/g, "") + ".png";
  const blob = dataURLtoBlob(dataUrl);
  const file = (typeof File !== "undefined") ? new File([blob], fname, { type:"image/png" }) : null;
  let canNativeShare = false;
  try{ canNativeShare = !!(file && navigator.canShare && navigator.canShare({ files:[file] })); }catch(err){}
  const shareText = `《七日菜店》复盘：${r.total} 次判断，判错 ${r.errors.length} 件，误扔 ${r.waste.length} 件。${r.tips[0] || ""}\n${shareUrl(shareKey())}`;
  showPoster("review", {
    canvas:cv, dataUrl, fname, alt:"复盘图", canNativeShare, file,
    shareTitle:"七日菜店 · 复盘", shareText,
    hint: canNativeShare ? "可直接唤起系统分享面板，也可先保存到相册。" : "当前浏览器不支持文件分享，点「分享」会直接保存图片。",
    savedHint: "图片已保存。"
  });
  return true;
}

/* ---------- v4.13 结果卡（P0-B）：日终复盘 / 结局页各生成一张 1080×1350 竖版 PNG ----------
   内容只取这两个页面已有的信息：标题、第几天或结局名、判断准确率（处置与依据都对）、
   三项数值、判断/误扔次数、判错清单与一条复盘建议。不引入新的数据来源。 */
function makeResultCard(scope){
  if(!S || !Array.isArray(S.log)) return false;
  const isDay = scope === "day";
  const day = S.day || 1;
  const log = isDay ? S.log.filter(x => x && x.day === day) : S.log.filter(Boolean);
  if(isDay && !log.length) return false;
  sfxPage();
  const W = 1080, H = 1350;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const season = (SEASONS[S.season] && SEASONS[S.season].name) || "秋收";
  const accent = SEASON_COLOR[S.season] || "#D9AE4A";
  const e = isDay ? null : ending();
  const r = buildReview(log);
  const bs = basisStats(log);
  const skills = judgmentSkills(log);
  const frame = e ? gradeColor(e) : PAL.leafLight;
  const acc = bs.judgeAccuracy;

  posterBg(g, W, H);
  posterFrame(g, W, H, accent);

  /* 抬头 */
  g.textAlign = "left"; g.fillStyle = PAL.sand; g.font = "600 30px system-ui,sans-serif";
  g.fillText("七日菜店 · 结果卡", 76, 112);
  g.textAlign = "right"; g.fillStyle = accent; g.font = "700 30px system-ui,sans-serif";
  g.fillText(`${season} · 第 ${day} 天`, W - 76, 112);

  /* 第几天 / 结局名 */
  g.textAlign = "center";
  if(isDay){
    g.fillStyle = PAL.cream; g.font = "800 104px " + SERIF;
    g.fillText(`第 ${day} 天`, W / 2, 310);
    g.fillStyle = "rgba(246,240,225,.72)"; g.font = "600 30px system-ui,sans-serif";
    g.fillText("日终复盘 · 今天这一摊，算清楚", W / 2, 366);
  }else{
    g.fillStyle = frame; g.font = "800 140px " + SERIF;
    g.fillText(e.grade, W / 2, 306);
    g.fillStyle = PAL.cream; g.font = "800 46px " + SERIF;
    g.fillText(e.title, W / 2, 372);
  }

  /* 判断准确率卡：大数字 + 依据/处置拆分 + 当日或本局次数 */
  const ax = 76, ay = 428, aw = W - 152, ah = 196;
  posterCard(g, ax, ay, aw, ah, 28);
  g.textAlign = "left"; g.fillStyle = PAL.inkSoft; g.font = "700 24px system-ui,sans-serif";
  g.fillText("判断准确率（处置与依据都对）", ax + 44, ay + 48);
  g.fillStyle = acc == null ? PAL.inkSoft : PAL.ink; g.font = "800 100px " + SERIF;
  g.fillText(acc == null ? "—" : acc + "%", ax + 40, ay + 146);
  g.fillStyle = PAL.inkSoft; g.font = "500 20px system-ui,sans-serif";
  g.fillText(`${r.total} 次判断 · 判对 ${r.correct} · 判错 ${r.errors.length} · 误扔 ${r.waste.length}`, ax + 44, ay + 180);
  /* v4.14：Canvas 不直接写 CO₂e 字符串，按「CO + 小号 2 下移 + e」分段绘制 */
  const imp = isDay ? buildDayImpact(day, S.log, S.ledger) : buildRunImpact(S.log);
  drawCarbonStat(g, ax + aw - 44, ay + 180, 20, imp.carbonKg);

  g.textAlign = "left";
  if(bs.answered){
    const lines = [
      `依据正确 ${bs.basisCorrect} / ${bs.answered}`,
      `处置正确 ${bs.disposalCorrect} / ${bs.total}`,
      bs.guessedRight ? `蒙对 ${bs.guessedRight} 件` : "蒙对 0 件"
    ];
    lines.forEach((t, i) => {
      g.fillStyle = i === 2 && bs.guessedRight ? PAL.clay : PAL.inkMid;
      g.font = "600 22px system-ui,sans-serif";
      g.fillText(t, ax + 620, ay + 68 + i * 44);
    });
  }else{
    g.fillStyle = PAL.inkSoft; g.font = "500 20px system-ui,sans-serif";
    wrapCanvas(g, "没有记录判断依据（旧存档从下一局开始记录）", W - 76 - (ax + 620)).slice(0, 3)
      .forEach((line, i) => g.fillText(line, ax + 620, ay + 68 + i * 30));
  }

  /* 三项数值 */
  const sx = 76, sy = 636, sw = W - 152, rowH = 56;
  posterCard(g, sx, sy, sw, rowH * 3 + 44, 28);
  const rows = [["健康", S.H, PAL.leaf], ["利润", S.P, PAL.lamp], ["信任", S.T, PAL.sky]];
  let y = sy + 50;
  rows.forEach(function(row){
    g.textAlign = "left"; g.fillStyle = PAL.inkSoft; g.font = "600 24px system-ui,sans-serif";
    g.fillText(row[0], sx + 44, y);
    g.textAlign = "right"; g.fillStyle = PAL.ink; g.font = "800 30px " + SERIF;
    g.fillText(String(row[1]), sx + sw - 44, y);
    g.fillStyle = "rgba(36,29,21,.12)"; roundRectPath(g, sx + 44, y + 11, sw - 88, 10, 5); g.fill();
    g.fillStyle = row[2]; roundRectPath(g, sx + 44, y + 11, (sw - 88) * Math.max(row[1], 2) / 100, 10, 5); g.fill();
    y += rowH;
  });

  /* v4.23 6 项判断力 A1–A6：strong / practice / not_seen；与结局页共用同一映射与文案 */
  const kx = 76, ky = 858, kw = W - 152, kh = 180;
  posterCard(g, kx, ky, kw, kh, 28);
  g.textAlign = "left"; g.fillStyle = PAL.ink; g.font = "800 24px " + SERIF;
  g.fillText("6 项判断力 · 本局", kx + 40, ky + 34);
  skills.forEach((s, i) => {
    const yy = ky + 64 + i * 21;
    g.textAlign = "left";
    g.fillStyle = s.status === "strong" ? PAL.leaf : (s.status === "practice" ? PAL.clay : PAL.inkSoft);
    g.font = "700 18px system-ui,sans-serif";
    g.fillText(`${s.statusShort}  ${s.name}`, kx + 40, yy, kw - 80);
  });

  /* 判错清单 + 一条复盘建议：宽度让出右下角二维码的位置 */
  const cx = 76, cy = 1050, cw = 770, ch = 174;
  posterCard(g, cx, cy, cw, ch, 28);
  g.textAlign = "left"; g.fillStyle = PAL.ink; g.font = "800 25px " + SERIF;
  g.fillText(isDay ? "今天判错的货" : "本局判错的货", cx + 40, cy + 34);
  let ly = cy + 58;
  const errs = r.errors.slice(0, 3);
  if(errs.length){
    errs.forEach(x => {
      g.fillStyle = PAL.clay; g.font = "700 18px system-ui,sans-serif";
      g.fillText(`第 ${x.day} 天 · ${x.id}`, cx + 40, ly + 12);
      g.textAlign = "right"; g.fillStyle = PAL.inkMid; g.font = "500 16px system-ui,sans-serif";
      g.fillText(`${actionLabel(x.action)} → ${TRUTH_LABEL[x.truth] || x.truth}`, cx + cw - 40, ly + 12);
      g.textAlign = "left";
      ly += 26;
    });
    if(r.errors.length > errs.length){
      g.fillStyle = PAL.inkSoft; g.font = "400 15px system-ui,sans-serif";
      g.fillText(`另有 ${r.errors.length - errs.length} 件，完整记录见游戏内决策日志`, cx + 40, ly + 4);
      ly += 18;
    }
  }else{
    g.fillStyle = PAL.leaf; g.font = "600 19px system-ui,sans-serif";
    g.fillText("没有安全判定错误。", cx + 40, ly + 10);
    ly += 24;
  }
  g.fillStyle = PAL.inkSoft; g.font = "500 16px system-ui,sans-serif";
  const tipLines = wrapCanvas(g, "· " + (r.tips[0] || "下一局继续先看外观与已知信息。"), cw - 80);
  g.fillText(tipLines[0] + (tipLines.length > 1 ? "…" : ""), cx + 40, ly + 12);

  posterFoot(g, W, H, accent, { stacked:true });
  drawShareCode(g, W, H, { labelBelow:true });

  const dataUrl = cv.toDataURL("image/png");
  const fname = `七日菜店_结果卡_${isDay ? "第" + day + "天" : String(e.grade).replace(/[\\/:*?"<>|]/g, "")}_${season}.png`;
  const blob = dataURLtoBlob(dataUrl);
  const file = (typeof File !== "undefined") ? new File([blob], fname, { type:"image/png" }) : null;
  let canNativeShare = false;
  try{ canNativeShare = !!(file && navigator.canShare && navigator.canShare({ files:[file] })); }catch(err){}
  const accText = acc == null ? "未记录判断依据" : `判断准确率 ${acc}%`;
  const shareText = `《七日菜店》${isDay ? `第 ${day} 天日终复盘` : `${e.grade}「${e.title}」`}：${accText}，${r.total} 次判断、判错 ${r.errors.length} 件。\n${shareUrl(shareKey())}`;
  showPoster("result", {
    canvas:cv, dataUrl, fname, alt:isDay ? "日终复盘结果卡" : "结局结果卡", canNativeShare, file,
    shareTitle:"七日菜店 · 结果卡", shareText,
    hint: canNativeShare ? "可唤起系统分享，也可先保存 PNG。" : "当前浏览器不支持文件分享，点「分享」会直接下载 PNG。",
    savedHint: "结果卡已保存。"
  });
  return true;
}

/* v4.14：Canvas 内 CO₂e 统一分段绘制——CO 正常字号，2 小号并下沉，e 回到正常字号 */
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
  const we = g.measureText("e").width;
  g.restore();
  return wCO + 1 + w2 + 1 + we;
}
function drawCarbonStat(g, rightX, y, size, carbonKg){
  g.save();
  g.textAlign = "left"; g.textBaseline = "alphabetic";
  g.font = `600 ${size}px system-ui,sans-serif`;
  const wCO = g.measureText("CO").width;
  const wSuffix = g.measureText(" kg ").width;
  g.font = `700 ${Math.round(size * 0.68)}px system-ui,sans-serif`;
  const w2 = g.measureText("2").width;
  g.font = `600 ${size}px system-ui,sans-serif`;
  const we = g.measureText("e").width;
  const unitW = wCO + 1 + w2 + 1 + we;
  const xUnit = rightX - unitW;
  drawCarbonUnit(g, xUnit, y, size, PAL.inkMid);
  g.textAlign = "right"; g.fillStyle = PAL.inkMid; g.font = `600 ${size}px system-ui,sans-serif`;
  g.fillText(" kg ", xUnit, y);
  g.fillStyle = PAL.inkSoft;
  g.fillText(`碳排 ${carbonKg}`, xUnit - wSuffix, y);
  g.restore();
}

function roundRectPath(g, x, y, w, h, r){
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/* ---------- v3.2 分享图调色板：与 tokens.css 的深夜 / 纸感 / 琥珀 / 科学绿一致 ---------- */
const PAL = {
  night1:"#171310", night2:"#0D0A07",
  paper:"#FFFDF7", paperDeep:"#EEE5D3", paperLine:"#D6C7AB",
  ink:"#241D15", inkMid:"#413528", inkSoft:"#6A5B48",
  sand:"#B3A48B", cream:"#F6F0E1",
  leaf:"#3F8B63", leafLight:"#68BD8D",
  lamp:"#CF9840", lampLight:"#E4B569",
  clay:"#B2553A", sky:"#4C7FA8"
};
const SERIF = '"Noto Serif SC","Noto Serif CJK SC","Songti SC",serif';
function posterBg(g, W, H){
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1C1712"); bg.addColorStop(.5, PAL.night1); bg.addColorStop(1, PAL.night2);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const lamp = g.createRadialGradient(W / 2, -H * .07, 40, W / 2, -H * .07, H * .6);
  lamp.addColorStop(0, "rgba(207,152,64,.24)"); lamp.addColorStop(1, "rgba(207,152,64,0)");
  g.fillStyle = lamp; g.fillRect(0, 0, W, H);
}
function posterFrame(g, W, H, accent){
  g.strokeStyle = "rgba(228,181,105,.26)"; g.lineWidth = 2;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.save(); g.strokeStyle = accent; g.globalAlpha = .6; g.lineWidth = 4;
  g.beginPath(); g.moveTo(22, 128); g.lineTo(22, 22); g.lineTo(W - 22, 22); g.lineTo(W - 22, 128); g.stroke();
  g.restore();
  g.fillStyle = accent; g.globalAlpha = .5; g.fillRect(22, H - 26, W - 44, 4); g.globalAlpha = 1;
}
function posterCard(g, x, y, w, h, r){
  g.save();
  const gd = g.createLinearGradient(0, y, 0, y + h);
  gd.addColorStop(0, PAL.paper); gd.addColorStop(1, PAL.paperDeep);
  g.fillStyle = gd; roundRectPath(g, x, y, w, h, r); g.fill();
  g.strokeStyle = PAL.paperLine; g.lineWidth = 2; roundRectPath(g, x, y, w, h, r); g.stroke();
  g.restore();
}
function gradeColor(e){
  if(e.bad) return PAL.clay;
  const c = String(e.grade || "").charAt(0);
  if(c === "S") return PAL.lampLight;
  if(c === "A") return "#CFC4AC";
  return PAL.leafLight;
}
/* 页脚免责声明与版本号。
   o.stacked：结果卡（日终 / 结局）用两行版——免责声明基线 H-70、版本号基线 H-36，
   与内容卡底边至少留 20px，两行互不重叠；两种写法都限制 maxWidth，版本号不会越出卡片。 */
function posterFoot(g, W, H, accent, o){
  const opt = o || {};
  const disc = "科普演示 · 不构成食品安全或医疗建议";
  const ver = VERSION + " · 7 天 · " + Object.keys(ITEMS).length + " 份货 · 5 档风险 · 13 结局";
  const maxW = W - 152;
  if(opt.stacked){
    g.textAlign = "left"; g.fillStyle = "rgba(246,240,225,.62)"; g.font = "400 22px system-ui,sans-serif";
    g.fillText(disc, 76, H - 70, maxW);
    g.textAlign = "right"; g.fillStyle = accent; g.font = "600 22px system-ui,sans-serif";
    g.fillText(ver, W - 76, H - 36, maxW);
    return;
  }
  g.textAlign = "left"; g.fillStyle = "rgba(246,240,225,.62)"; g.font = "400 22px system-ui,sans-serif";
  g.fillText(disc, 76, H - 96, maxW);
  g.textAlign = "right"; g.fillStyle = accent; g.font = "600 24px system-ui,sans-serif";
  g.fillText(ver, W - 76, H - 96, maxW);
}
/* v4.2：分享图右下角本地生成二维码（不调外部接口），指向同一天的每日一局 */
function shareKey(){
  return (S && S.mode === "daily" && S.dateKey) ? S.dateKey : null;
}
/* o.labelBelow：结果卡用——二维码说明改放在二维码下方。原先它在二维码上方、
   右对齐，左半段会压在浅色内容卡上，浅色字落在纸面上几乎看不见；
   挪到二维码下方后整段都在深底（内容卡底边 1238 以下）上，浅色卡与深底都清晰。 */
function drawShareCode(g, W, H, o){
  const opt = o || {};
  const size = 112;
  const x = W - 76 - size;
  const y = H - 96 - size - 16;
  g.textAlign = "right"; g.fillStyle = "rgba(246,240,225,.62)"; g.font = "400 18px system-ui,sans-serif";
  g.fillText("扫码 · 同一天的每日一局", W - 76, opt.labelBelow ? y + size + 34 : y - 10);
  if(!drawQR(g, shareUrl(shareKey()), x, y, size)){
    g.fillStyle = "rgba(246,240,225,.52)"; g.font = "400 16px system-ui,sans-serif";
    g.fillText("链接过长，请用分享文本", W - 76, y + size / 2);
  }
}

function dataURLtoBlob(u){
  const parts = String(u).split(",");
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/png";
  const bin = atob(parts[1] || "");
  const arr = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type:mime });
}
function drawSeasonCorner(g, x, y, season, accent){
  g.save(); g.translate(x, y); g.strokeStyle = accent; g.fillStyle = accent; g.globalAlpha = .55; g.lineWidth = 2;
  if(season === "spring"){
    for(let i = 0; i < 3; i++){ g.beginPath(); g.arc(i * 10 - 10, i === 1 ? 7 : 0, 2.4, 0, 7); g.fill(); }
  }else if(season === "summer"){
    for(let i = -1; i <= 1; i++){ g.beginPath(); g.moveTo(0, 0); g.lineTo(i * 15, -15); g.stroke(); }
    g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
  }else if(season === "winter"){
    for(let i = 0; i < 3; i++){
      const a = i * Math.PI / 3;
      g.beginPath(); g.moveTo(-11 * Math.cos(a), -11 * Math.sin(a)); g.lineTo(11 * Math.cos(a), 11 * Math.sin(a)); g.stroke();
    }
  }else{
    g.beginPath(); g.moveTo(0, -11); g.lineTo(9, 0); g.lineTo(0, 11); g.lineTo(-9, 0); g.closePath(); g.fill();
  }
  g.restore();
}
function makePoster(e, mode){
  const W = 1080, H = 1440;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const season = (SEASONS[S.season] && SEASONS[S.season].name) || "秋收";
  const accent = SEASON_COLOR[S.season] || "#D9AE4A";
  const frame = e.bad ? PAL.clay : (e.grade.charAt(0) === "S" ? PAL.lampLight : e.grade.charAt(0) === "A" ? "#CFC4AC" : PAL.leafLight);
  posterBg(g, W, H);
  posterFrame(g, W, H, accent);

  // 赛季限定模板：四季各自的角标纹样，颜色取该赛季代表色
  drawSeasonCorner(g, 84, 84, S.season, accent);
  drawSeasonCorner(g, W - 84, 84, S.season, accent);
  drawSeasonCorner(g, 84, H - 64, S.season, accent);
  drawSeasonCorner(g, W - 84, H - 64, S.season, accent);

  g.textAlign = "left"; g.fillStyle = PAL.sand; g.font = "600 30px system-ui,sans-serif";
  g.fillText("农学研究生 · 植物病理", 76, 120);
  g.textAlign = "right"; g.fillStyle = accent; g.font = "700 32px system-ui,sans-serif";
  g.fillText("七日菜店 · " + season, W - 76, 120);

  g.textAlign = "center"; g.fillStyle = frame; g.font = "800 196px " + SERIF;
  g.fillText(e.grade, W / 2, 444);
  g.fillStyle = PAL.cream; g.font = "800 52px " + SERIF;
  g.fillText(e.title, W / 2, 536);

  /* 三条数值装进米白纸卡 */
  const cardX = 96, cardW = W - 192, cardY = 604, rowH = 92;
  posterCard(g, cardX, cardY, cardW, rowH * 3 + 56, 28);
  const rows = [["健康", S.H, PAL.leaf], ["利润", S.P, PAL.lamp], ["信任", S.T, PAL.sky]];
  let y = cardY + 74;
  rows.forEach(function(r){
    g.textAlign = "left"; g.fillStyle = PAL.inkSoft; g.font = "600 30px system-ui,sans-serif";
    g.fillText(r[0], cardX + 44, y);
    g.textAlign = "right"; g.fillStyle = PAL.ink; g.font = "800 38px " + SERIF;
    g.fillText(String(r[1]), cardX + cardW - 44, y);
    g.fillStyle = "rgba(36,29,21,.12)"; roundRectPath(g, cardX + 44, y + 18, cardW - 88, 14, 7); g.fill();
    g.fillStyle = r[2]; roundRectPath(g, cardX + 44, y + 18, (cardW - 88) * Math.max(r[1], 2) / 100, 14, 7); g.fill();
    y += rowH;
  });

  y = cardY + rowH * 3 + 96;
  g.textAlign = "left"; g.fillStyle = "rgba(246,240,225,.66)"; g.font = "500 26px system-ui,sans-serif";
  g.fillText("情报 " + (S.stats.intel || 0) + " 次 · 误扔好货 " + (S.stats.wasteSafe || 0) + " 次 · 健康事故 " + (S.stats.accidents || 0) + " 次", 130, y);
  g.textAlign = "right";
  g.fillText("成就 " + achCount() + " / " + ACHIEVEMENTS.length, W - 130, y);

  y += 58;
  const mine = (S.identified || []).map(function(x){ return x.name + " · " + x.agent; });
  const d = dossier();
  const all = Object.values(ITEMS).filter(function(i){ return i.agent && i.agent !== "—" && d[i.name]; })
    .map(function(i){ return i.name + " · " + i.agent; });
  const list = mode === "mine" ? mine : all;

  g.textAlign = "left"; g.fillStyle = PAL.cream; g.font = "800 28px " + SERIF;
  g.fillText(mode === "mine" ? "本局亲手验出 " + mine.length + " 种病原" : "病害档案已收集 " + all.length + " / " + threatTotal(), 130, y);
  y += 46;
  g.font = "500 26px system-ui,sans-serif";
  if(list.length) list.slice(0, 6).forEach(function(t){
    g.fillStyle = "rgba(246,240,225,.78)";
    g.fillText("· " + t, 146, y); y += 40;
  });
  else { g.fillStyle = PAL.sand; g.fillText(mode === "mine" ? "· 这一局，你一次也没验" : "· 档案还是空的，送检后会收录", 146, y); y += 40; }
  /* 底部批注：一整条暖光纸签，避免大块空白 */
  const quoteY = 1150, quoteH = 112;
  g.save();
  g.fillStyle = "rgba(228,181,105,.10)";
  roundRectPath(g, 130, quoteY, W - 410, quoteH, 18); g.fill();
  g.fillStyle = "rgba(228,181,105,.55)";
  roundRectPath(g, 130, quoteY, 6, quoteH, 3); g.fill();
  g.restore();
  g.textAlign = "left"; g.fillStyle = PAL.lampLight; g.font = "700 34px " + SERIF;
  g.fillText("别让「看着」替你下判断。", 174, quoteY + 70);

  posterFoot(g, W, H, accent);
  drawShareCode(g, W, H);

  const dataUrl = cv.toDataURL("image/png");
  const safeGrade = String(e.grade).replace(/[\\/:*?"<>|]/g, "");
  const fname = "七日菜店_" + season + "_" + safeGrade + (mode === "mine" ? "_本局" : "_档案") + ".png";
  const blob = dataURLtoBlob(dataUrl);
  const file = (typeof File !== "undefined") ? new File([blob], fname, { type:"image/png" }) : null;
  let canNativeShare = false;
  try{ canNativeShare = !!(file && navigator.canShare && navigator.canShare({ files:[file] })); }catch(e){}
  const shareText = "我在《看着坏了，其实能吃 · 七日菜店》拿到了 " + e.grade + "「" + e.title + "」——7 天 23 次判断，" + Object.keys(ITEMS).length + " 份货。植物病理与食品安全科普小游戏。\n" + shareUrl(shareKey());

  showPoster(mode, {
    canvas:cv, dataUrl, fname, alt: mode === "mine" ? "结局分享图（本局）" : "结局分享图（档案）",
    canNativeShare, file, shareTitle:"七日菜店 · " + e.title, shareText,
    hint: canNativeShare ? "手机可直接唤起系统分享面板；也可以先保存到相册。" : "当前浏览器不支持文件分享，点「分享」会直接保存图片。",
    savedHint: "图片已保存。手机可在相册里分享，电脑可在下载文件夹里找到。"
  });
  return true;
}

/* ---------- v4.1 经营周报：一局结束导出一页长图 ---------- */
function deltaText(x){
  const d = x.delta || {};
  const parts = [];
  [["h","健康"],["p","利润"],["t","信任"]].forEach(([k, n]) => {
    const v = d[k];
    if(v) parts.push(`${n} ${v > 0 ? "+" : ""}${v}`);
  });
  return parts.join(" · ") || "无数值变化";
}
function makeWeekReport(){
  if(!S || !Array.isArray(S.log) || !S.log.length) return false;
  sfxPage();
  const W = 1080, H = 1920;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const season = (SEASONS[S.season] && SEASONS[S.season].name) || "秋收";
  const accent = SEASON_COLOR[S.season] || "#D9AE4A";
  const e = ending();
  const r = buildReview(S.log);
  const frame = gradeColor(e);

  posterBg(g, W, H);
  posterFrame(g, W, H, accent);

  /* 抬头 */
  g.textAlign = "left"; g.fillStyle = PAL.sand; g.font = "600 28px system-ui,sans-serif";
  g.fillText("七日菜店 · 经营周报", 76, 128);
  g.textAlign = "right"; g.fillStyle = accent; g.font = "700 28px system-ui,sans-serif";
  g.fillText(`${season} · 第 ${S.day} 天`, W - 76, 128);

  /* 评级 */
  g.textAlign = "center";
  g.fillStyle = frame; g.font = "800 128px " + SERIF;
  g.fillText(e.grade, W / 2, 316);
  g.fillStyle = PAL.cream; g.font = "800 42px " + SERIF;
  g.fillText(e.title, W / 2, 382);
  g.textAlign = "left"; g.fillStyle = "rgba(246,240,225,.72)"; g.font = "600 25px system-ui,sans-serif";
  g.fillText(`${S.log.length} 次判断 · 判对 ${r.correct} · 判错 ${r.errors.length} · 误扔 ${r.waste.length}`, 96, 432);

  /* v4.2 能力雷达：周报里也展示一次，和结局页同一组分数 */
  const rr = radar(S.log);
  const rx = W - 76 - 250, ry = 174, rw = 250;
  g.save();
  roundRectPath(g, rx, ry, rw, 254, 18);
  g.fillStyle = "rgba(255,253,247,.045)"; g.fill();
  g.strokeStyle = "rgba(228,181,105,.28)"; g.lineWidth = 1.5; g.stroke();
  g.textAlign = "left"; g.fillStyle = PAL.cream; g.font = "800 24px " + SERIF;
  g.fillText("能力雷达", rx + 22, ry + 34);
  g.textAlign = "right"; g.fillStyle = PAL.lampLight; g.font = "700 22px system-ui,sans-serif";
  g.fillText(rr.overall == null ? "样本不足" : "均分参考 " + rr.overall, rx + rw - 22, ry + 34);
  g.restore();
  drawRadarCanvas(g, rx + rw / 2 - 8, ry + 148, 56, rr);

  /* 三张纸卡：关键决策 / 错判 / 知识点 */
  const cardX = 96, cardW = W - 192;
  const keyScore = x => {
    const d = x.delta || {};
    return Math.abs(d.h || 0) * 2 + Math.abs(d.t || 0) * 2 + Math.abs(d.p || 0);
  };
  const keys = S.log.slice().sort((a, b) => keyScore(b) - keyScore(a)).slice(0, 4);

  /* 卡 1：关键决策 */
  const c1Y = 490, c1H = 96 + keys.length * 92;
  posterCard(g, cardX, c1Y, cardW, c1H, 28);
  g.textAlign = "left";
  let y = c1Y + 58;
  g.fillStyle = PAL.ink; g.font = "800 30px " + SERIF;
  g.fillText("关键决策", cardX + 40, y);
  y += 16;
  keys.forEach(x => {
    g.fillStyle = PAL.inkMid; g.font = "700 24px system-ui,sans-serif";
    g.fillText(`第 ${x.day} 天 · ${x.id}`, cardX + 40, y + 24);
    g.textAlign = "right"; g.fillStyle = PAL.inkSoft; g.font = "500 21px system-ui,sans-serif";
    g.fillText(`${actionLabel(x.action)} · ${deltaText(x)}`, cardX + cardW - 40, y + 24);
    g.textAlign = "left";
    g.fillStyle = PAL.inkSoft; g.font = "400 19px system-ui,sans-serif";
    wrapCanvas(g, `${TRUTH_LABEL[x.truth] || x.truth} · ${x.note || ""}`, cardW - 80).slice(0, 1)
      .forEach(line => g.fillText(line, cardX + 40, y + 54));
    y += 92;
  });

  /* 卡 2：错判 */
  const errs = r.errors.slice(0, 3);
  const c2Y = c1Y + c1H + 40, c2H = 96 + Math.max(errs.length, 1) * 78;
  posterCard(g, cardX, c2Y, cardW, c2H, 28);
  g.fillStyle = PAL.ink; g.font = "800 30px " + SERIF;
  g.fillText("错判", cardX + 40, c2Y + 58);
  y = c2Y + 74;
  if(errs.length){
    errs.forEach(x => {
      g.fillStyle = PAL.clay; g.font = "700 23px system-ui,sans-serif";
      g.fillText(`第 ${x.day} 天 · ${x.id} · ${actionLabel(x.action)}`, cardX + 40, y + 24);
      g.fillStyle = PAL.inkSoft; g.font = "400 20px system-ui,sans-serif";
      wrapCanvas(g, `${TRUTH_LABEL[x.truth] || x.truth} · ${x.agent || "—"}`, cardW - 80).slice(0, 1)
        .forEach(line => g.fillText(line, cardX + 40, y + 52));
      y += 78;
    });
  }else{
    g.fillStyle = PAL.leaf; g.font = "600 23px system-ui,sans-serif";
    g.fillText("没有安全判定错误。", cardX + 40, y + 30);
  }

  /* 卡 3：知识点 */
  const learn = [];
  S.log.forEach(x => { if(x.agent && x.agent !== "—" && learn.indexOf(x.agent) < 0) learn.push(x.agent); });
  const showLearn = learn.slice(0, 5);
  const c3Y = c2Y + c2H + 40, c3H = 96 + Math.max(showLearn.length, 1) * 40;
  posterCard(g, cardX, c3Y, cardW, c3H, 28);
  g.fillStyle = PAL.ink; g.font = "800 30px " + SERIF;
  g.fillText("这一局摸到的知识点", cardX + 40, c3Y + 58);
  y = c3Y + 72;
  showLearn.forEach(a => {
    g.fillStyle = PAL.inkSoft; g.font = "500 21px system-ui,sans-serif";
    wrapCanvas(g, "· " + a, cardW - 80).slice(0, 1).forEach(line => g.fillText(line, cardX + 40, y + 26));
    y += 40;
  });

  posterFoot(g, W, H, accent);
  drawShareCode(g, W, H);

  const dataUrl = cv.toDataURL("image/png");
  const fname = `七日菜店_周报_${season}_${String(e.grade).replace(/[\\/:*?"<>|]/g, "")}.png`;
  const blob = dataURLtoBlob(dataUrl);
  const file = (typeof File !== "undefined") ? new File([blob], fname, { type:"image/png" }) : null;
  let canNativeShare = false;
  try{ canNativeShare = !!(file && navigator.canShare && navigator.canShare({ files:[file] })); }catch(err){}
  const text = `《七日菜店》经营周报：${season}第 ${S.day} 天，评级 ${e.grade}「${e.title}」。${S.log.length} 次判断，判错 ${r.errors.length} 件。\n${shareUrl(shareKey())}`;
  showPoster("week", {
    canvas:cv, dataUrl, fname, alt:"经营周报", canNativeShare, file,
    shareTitle:"七日菜店 · 经营周报", shareText:text,
    hint:"一页长图：关键决策、错判、知识点与评级都在里面。",
    savedHint:"图片已保存。"
  });
  return true;
}

/* ---------- v4.29 结局分享卡：与结局揭晓页同一套纸感视觉（浅纸底 / 2px 深描边 / 印章） ----------
   只取结局页已有信息：结局名、评级、三项指标、关键数据与六维雷达。导出 PNG，可保存或系统分享。 */
function makeEndingShareCard(e){
  if(!S || !e) return false;
  sfxPage();
  const W = 1080, H = 1440;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const season = (SEASONS[S.season] && SEASONS[S.season].name) || "秋收";
  const r = buildReview(Array.isArray(S.log) ? S.log : []);
  const rr = radar(Array.isArray(S.log) ? S.log : []);
  const hi = radarHighlights(rr);
  const good = e.bad ? "#B2553A" : "#3F6B45";
  const gradeInk = e.bad ? "#9C3524" : (String(e.grade || "").charAt(0) === "S" ? "#8A5A12" : "#3F6B45");
  const dayN = S.day || 7;
  const logN = Array.isArray(S.log) ? S.log.length : 0;

  /* 纸底 + 20px 细网格，与 .p-ending-reveal / .p-page 一致 */
  g.fillStyle = "#EFE9DA"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(46,35,25,.055)"; g.lineWidth = 1;
  for(let x = 0; x <= W; x += 20){ g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke(); }
  for(let y = 0; y <= H; y += 20){ g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke(); }
  g.strokeStyle = "#2E2319"; g.lineWidth = 3; g.strokeRect(26, 26, W - 52, H - 52);
  g.strokeStyle = "rgba(46,35,25,.28)"; g.lineWidth = 1; g.setLineDash([7, 6]); g.strokeRect(40, 40, W - 80, H - 80); g.setLineDash([]);

  const lightCard = (x, y, w, h, rad) => {
    g.save();
    g.fillStyle = "#FCF8EE"; roundRectPath(g, x, y, w, h, rad || 14); g.fill();
    g.strokeStyle = "#2E2319"; g.lineWidth = 2.5; roundRectPath(g, x, y, w, h, rad || 14); g.stroke();
    g.restore();
  };

  /* 顶栏 */
  g.textAlign = "left"; g.fillStyle = "#2E2319"; g.font = "800 27px system-ui,sans-serif";
  g.fillText("七日菜店 · 结局揭晓", 72, 104);
  g.textAlign = "right"; g.fillStyle = "#6B4A1F"; g.font = "700 25px system-ui,sans-serif";
  g.fillText(`${season} · 第 ${dayN} 天结束`, W - 72, 104);
  g.strokeStyle = "rgba(46,35,25,.34)"; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(72, 126); g.lineTo(W - 72, 126); g.stroke();

  /* 评级印章 + 结局名 */
  const scx = 178, scy = 292, sr = 96;
  g.save();
  g.translate(scx, scy); g.rotate(-0.07);
  g.fillStyle = "#FCF8EE"; g.beginPath(); g.arc(0, 0, sr, 0, Math.PI * 2); g.fill();
  g.strokeStyle = gradeInk; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, sr, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = gradeInk; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, sr - 12, 0, Math.PI * 2); g.stroke();
  g.textAlign = "center"; g.fillStyle = gradeInk; g.font = "900 68px " + SERIF;
  g.fillText(String(e.grade || ""), 0, 12);
  g.font = "800 20px system-ui,sans-serif";
  g.fillText(e.bad ? "失败结局" : e.secret ? "隐藏结局" : "评级结局", 0, 52);
  g.restore();

  g.textAlign = "left";
  g.fillStyle = "#5E4A32"; g.font = "700 22px system-ui,sans-serif";
  g.fillText(`结局分享卡 · ${e.bad ? "失败结局" : e.secret ? "隐藏结局" : "评级结局"} · 第 ${dayN} 天`, 304, 210);
  g.fillStyle = "#2E2319"; g.font = "900 68px " + SERIF;
  g.fillText(String(e.title || ""), 300, 296, 700);
  g.fillStyle = "#6B5A46"; g.font = "600 24px system-ui,sans-serif";
  g.fillText(`${season} · 七天经营总结`, 302, 344);

  /* 结局引语纸卡 */
  lightCard(72, 420, W - 144, 148);
  g.textAlign = "left"; g.fillStyle = "#6B4A1F"; g.font = "800 22px system-ui,sans-serif";
  g.fillText("这局留下的那句话", 104, 462);
  g.fillStyle = "#2E2319"; g.font = "600 25px system-ui,sans-serif";
  const noteLines = wrapCanvas(g, `「${String(e.text || "").slice(0, 62)}」`, W - 208).slice(0, 2);
  noteLines.forEach((ln, i) => g.fillText(ln, 104, 504 + i * 34));

  /* 三项指标 */
  const stats = [["健康", S.H, "#4F7A45"], ["利润", S.P, "#B9822C"], ["信任", S.T, "#3E6B94"]];
  const sw = (W - 144 - 40) / 3, sy = 594, sh = 136;
  stats.forEach((r, i) => {
    const x = 72 + i * (sw + 20);
    lightCard(x, sy, sw, sh, 12);
    g.textAlign = "left"; g.fillStyle = "#4A3728"; g.font = "700 22px system-ui,sans-serif";
    g.fillText(r[0], x + 24, sy + 38);
    g.textAlign = "right"; g.fillStyle = "#2E2319"; g.font = "900 42px " + SERIF;
    g.fillText(String(r[1]), x + sw - 24, sy + 62);
    g.fillStyle = "rgba(46,35,25,.14)"; roundRectPath(g, x + 24, sy + 88, sw - 48, 14, 7); g.fill();
    g.fillStyle = r[2]; roundRectPath(g, x + 24, sy + 88, (sw - 48) * Math.max(0, Math.min(100, Number(r[1]) || 0)) / 100, 14, 7); g.fill();
    g.textAlign = "left"; g.fillStyle = "#6B5A46"; g.font = "500 18px system-ui,sans-serif";
    g.fillText(`第 ${dayN} 天结算`, x + 24, sy + 122);
  });

  /* 关键数据纸卡 */
  const kx = 72, ky = 758, kw = W - 144, kh = 392;
  lightCard(kx, ky, kw, kh);
  g.textAlign = "left"; g.fillStyle = "#2E2319"; g.font = "900 28px system-ui,sans-serif";
  g.fillText("本局关键数据", kx + 32, ky + 48);
  g.textAlign = "right"; g.fillStyle = "#6B5A46"; g.font = "600 20px system-ui,sans-serif";
  g.fillText("取本局真实记录", kx + kw - 32, ky + 48);
  const cells = [
    ["判断次数", `${logN} 次`],
    ["判对", `${r.correct} 次`],
    ["判错", `${r.errors.length} 次`],
    ["误扔好货", `${r.waste.length} 次`],
    ["情报使用", `${(S.stats && S.stats.intel) || 0} 次`],
    ["六维均分", rr.overall == null ? "样本不足" : `${rr.overall} 分`]
  ];
  const cw = (kw - 64) / 3, ch = 86;
  cells.forEach((c, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = kx + 32 + col * cw, y = ky + 72 + row * ch;
    if(col > 0){ g.strokeStyle = "rgba(46,35,25,.16)"; g.lineWidth = 1; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x, y + ch - 8); g.stroke(); g.setLineDash([]); }
    g.textAlign = "left"; g.fillStyle = "#6B5A46"; g.font = "600 20px system-ui,sans-serif";
    g.fillText(c[0], x + 18, y + 26);
    g.fillStyle = "#2E2319"; g.font = "800 34px " + SERIF;
    g.fillText(c[1], x + 18, y + 68, cw - 28);
  });
  g.strokeStyle = "rgba(46,35,25,.22)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(kx + 32, ky + 254); g.lineTo(kx + kw - 32, ky + 254); g.stroke();
  g.textAlign = "left"; g.fillStyle = "#4A3728"; g.font = "600 21px system-ui,sans-serif";
  if(hi.strong && hi.weak){
    g.fillText(`六维强项：${hi.strong.name} ${hi.strong.score} 分 · 待补强：${hi.weak.name} ${hi.weak.score} 分`, kx + 32, ky + 298);
  }else if(hi.strong){
    g.fillText(`六维强项：${hi.strong.name} ${hi.strong.score} 分 · 其余维度样本不足`, kx + 32, ky + 298);
  }else{
    g.fillText("六维能力雷达：当前样本不足，暂不给分（每项至少 5 条真实判断）", kx + 32, ky + 298);
  }
  const dimLine = rr.axes.map(a => `${a.short || a.name} ${a.score == null ? "—" : a.score}`).join(" · ");
  g.fillStyle = "#6B5A46"; g.font = "500 18px system-ui,sans-serif";
  g.fillText(dimLine, kx + 32, ky + 340, kw - 64);

  /* 页脚 */
  g.textAlign = "left"; g.fillStyle = "#5E4A32"; g.font = "500 19px system-ui,sans-serif";
  g.fillText("科普演示 · 不构成食品安全或医疗建议", 72, H - 80);
  g.textAlign = "right"; g.fillStyle = "#3E3125"; g.font = "700 19px system-ui,sans-serif";
  g.fillText(`${VERSION} · 七日菜店`, W - 72, H - 80);

  const dataUrl = cv.toDataURL("image/png");
  const safeGrade = String(e.grade || "").replace(/[\\/:*?"<>|]/g, "");
  const safeTitle = String(e.title || "结局").replace(/[\\/:*?"<>|]/g, "");
  const fname = `七日菜店_结局海报_${safeGrade}_${safeTitle}.png`;
  const blob = dataURLtoBlob(dataUrl);
  const file = (typeof File !== "undefined") ? new File([blob], fname, { type:"image/png" }) : null;
  let canNativeShare = false;
  try{ canNativeShare = !!(file && navigator.canShare && navigator.canShare({ files:[file] })); }catch(err){}
  const shareText = `《七日菜店》结局：${e.grade}「${e.title}」——健康 ${S.H} / 利润 ${S.P} / 信任 ${S.T}，${logN} 次判断、判错 ${r.errors.length} 件。\n${shareUrl(shareKey())}`;
  showPoster("ending", {
    canvas:cv, dataUrl, fname, alt:`结局分享卡 · ${e.grade} ${e.title}`,
    canNativeShare, file, shareTitle:`七日菜店 · ${e.title}`, shareText,
    hint: canNativeShare ? "手机可直接唤起系统分享面板；也可以先保存到相册。" : "当前浏览器不支持文件分享，点「分享」会直接保存 PNG。",
    savedHint: "结局海报已保存。"
  });
  return true;
}

/* v4.19：预览浮层支持 Esc 关闭；抽屉打开时优先由抽屉处理 Esc */
document.addEventListener("keydown", e => {
  if(e.key !== "Escape" || e.defaultPrevented) return;
  if(document.querySelector(".drawer")) return;
  if(posterKind() || (document.getElementById("posterPreview") && !document.getElementById("posterPreview").hidden)){
    e.preventDefault();
    closePoster();
  }
});

export { wrapCanvas, makeReviewPoster, roundRectPath, dataURLtoBlob, drawSeasonCorner, makePoster, posterBg, posterCard, makeWeekReport, makeResultCard, makeEndingShareCard, closePoster, posterError, posterKind };
