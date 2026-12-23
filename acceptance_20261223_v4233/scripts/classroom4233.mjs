import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, errSummary, BASE, OUT, sleep, waitFor } from "/tmp/audit9/audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit9/items_map.json", "utf8"));
const W = Number(process.argv[2] || 390), H = Number(process.argv[3] || 844);
const tag = `${W}x${H}`;
const prefix = process.env.QCR_TAG ? process.env.QCR_TAG + "-" : "";
const { proc, wsUrl } = await launch([`--window-size=${W},${H}`]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
const R = { tag, base: BASE, home: null, pre: [], nights: [], post: [], receipt: {}, resultPage: {}, errors: {}, verdict: {} };
function errStage(n){ const e = errSummary(rec); R.errors[n] = { consoleErrors:e.consoleErrors.length, logErrors:e.logErrors.length, exceptions:e.exceptions.length, resp4xx:e.responses4xx5xx.length, api:e.apiRequests.length }; console.log(`[${tag}] ${n}: cErr=${e.consoleErrors.length} logErr=${e.logErrors.length} exc=${e.exceptions.length} 4xx=${e.responses4xx5xx.length} api=${e.apiRequests.length}`); }

async function measure(sel, extra = "") {
  return await page.evaluate(`(() => {
    ${extra}
    const el = document.querySelector(${JSON.stringify(sel)});
    if(!el) return { exists:false };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const cx = r.left + r.width/2, cy = r.top + r.height/2;
    const hit = document.elementFromPoint(cx, cy);
    const hitChain = []; let a = hit; for(let i=0;i<4 && a;i++){ hitChain.push(a.tagName + (a.id?("#"+a.id):"") + "." + String(a.className||"").split(" ").slice(0,2).join(".")); a = a.parentElement; }
    return {
      exists:true, sel:${JSON.stringify(sel)}, text:(el.innerText||el.textContent||"").replace(/\\s+/g," ").trim(),
      rect:{ x:Math.round(r.x*10)/10, y:Math.round(r.y*10)/10, w:Math.round(r.width*10)/10, h:Math.round(r.height*10)/10, right:Math.round(r.right*10)/10, bottom:Math.round(r.bottom*10)/10 },
      display:cs.display, visibility:cs.visibility, opacity:cs.opacity, position:cs.position, fontSize:cs.fontSize, pointerEvents:cs.pointerEvents,
      disabled:!!el.disabled,
      inViewport: r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight+0.5 && r.left>=0 && r.right<=innerWidth+0.5,
      hitSelf: !!hit && (hit===el || el.contains(hit)),
      hitInfo: hit ? { tag:hit.tagName, id:hit.id||"", cls:String(hit.className||"").slice(0,50), text:(hit.innerText||"").replace(/\\s+/g," ").slice(0,30), chain:hitChain } : null,
      scrollY: Math.round(window.scrollY*10)/10, iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, docCW: document.documentElement.clientWidth,
      nav: (() => { const n = el.closest(".fc-quiz-nav, .night-cta"); if(!n) return null; const nr = n.getBoundingClientRect(); const ns = getComputedStyle(n); return { cls:n.className, position:ns.position, bottom:ns.bottom, rect:{ top:Math.round(nr.top*10)/10, bottom:Math.round(nr.bottom*10)/10, h:Math.round(nr.height*10)/10 }, inViewport: nr.top>=0 && nr.bottom<=innerHeight+0.5 }; })()
    };
  })()`);
}
const top0 = `window.scrollTo(0,0); document.documentElement.scrollTop=0; document.body.scrollTop=0;`;
const overlayTop0 = `(() => { const ov=document.querySelector(".night-overlay"); if(ov) ov.scrollTop=0; window.scrollTo(0,0); document.documentElement.scrollTop=0; document.body.scrollTop=0; })()`;

try {
  await viewport(page, W, H);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 2000); await waitFor(page, `!!document.getElementById("trialBtn") || !!document.getElementById("startBtn")`, 8000); await sleep(700);
  await page.evaluate(`window.scrollTo(0,0)`); await sleep(250);
  R.home = await measure("#homeWeather", "");
  R.home.homeOverflow = await page.evaluate(`({ iw:innerWidth, ih:innerHeight, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, scrollY:window.scrollY })`);
  R.home.homePrimary = await measure("#trialBtn, #startBtn", "");
  await shot(page, `${prefix}home-weather-${tag}.png`);
  errStage("home");

  // 课堂入口
  resetRec(rec);
  await goto(page, BASE + "?lesson=1", 1800);
  await waitFor(page, `!!document.querySelector(".fc-page")`, 8000); await sleep(400);
  if(!(await page.evaluate(`!!document.getElementById("fcStartBtn")`))){
    if(await page.evaluate(`!!document.getElementById("fcRestartBtn")`)){ await page.evaluate(`document.getElementById("fcRestartBtn").click()`); await sleep(400); }
    else { await page.evaluate(`document.querySelector("#fcContinueBtn")?.click()`); await sleep(400); }
  }
  if(await page.evaluate(`!!document.getElementById("fcStartBtn")`)){ await page.evaluate(`document.getElementById("fcStartBtn").click()`); await sleep(350); }
  if(await page.evaluate(`!!document.getElementById("fcContinueBtn")`)){ await page.evaluate(`document.getElementById("fcContinueBtn").click()`); await sleep(350); }
  if(await page.evaluate(`!!document.getElementById("fcPreStart")`)){ await page.evaluate(`document.getElementById("fcPreStart").click()`); await sleep(400); }
  await waitFor(page, `!!document.getElementById("fcNext")`, 6000); await sleep(250);

  // 前测 5 题（前 2 题测量 scrollY=0 首屏）
  for(let q = 0; q < 5; q++){
    await page.evaluate(top0); await sleep(180);
    if(q < 2){
      const m = await measure("#fcNext", "");
      m.q = q + 1;
      m.kicker = await page.evaluate(`(document.querySelector(".fc-kicker")?.innerText||"").replace(/\\s+/g," ").trim()`);
      R.pre.push(m);
      if(q === 0) await shot(page, `${prefix}pre-next-${tag}.png`);
    }
    await page.evaluate(`document.querySelector(".fc-basis-opts .fc-opt")?.click()`); await sleep(70);
    await page.evaluate(`document.querySelector(".fc-action-opts .fc-opt:not([disabled])")?.click()`); await sleep(70);
    await page.evaluate(`document.getElementById("fcNext")?.click()`); await sleep(160);
  }
  errStage("pre");
  if(await page.evaluate(`!!document.getElementById("fcStartGame")`)){ await page.evaluate(`document.getElementById("fcStartGame").click()`); await sleep(550); }

  // 对局 7 天
  let steps = 0, judged = 0, ending = false, fallbacks = 0;
  while(steps++ < 460){
    const st = await page.evaluate(`(() => { const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); return { name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".fc-ending-page"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
    if(st.hasEnding){ ending = true; break; }
    if(st.hasNight){
      await page.evaluate(overlayTop0); await sleep(220);
      const dayKicker = await page.evaluate(`(document.querySelector(".night-top .kicker")?.innerText||document.querySelector(".night-overlay .kicker")?.innerText||"").replace(/\\s+/g," ").trim()`);
      const m = await measure("#nightBtn", "");
      m.dayKicker = dayKicker;
      m.overlay = await page.evaluate(`(() => { const ov=document.querySelector(".night-overlay"); if(!ov) return null; const cs=getComputedStyle(ov); return { scrollTop:ov.scrollTop, scrollHeight:ov.scrollHeight, clientHeight:ov.clientHeight, overflowY:cs.overflowY, position:cs.position }; })()`);
      R.nights.push(m);
      if(R.nights.length === 1) await shot(page, `${prefix}night-continue-${tag}-day1.png`);
      await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(300); continue;
    }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(120); continue; }
    if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(90); continue; }
    if(st.hasBasis){
      const mapped = ITEMS[st.name] || null;
      const truth = mapped ? mapped.truth : "safe";
      const basis = mapped && mapped.bases ? mapped.bases[0] : "mold";
      const action = truth === "safe" ? "sell" : truth === "microbe" ? "process" : "discard";
      const ok = await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
      if(!ok){ fallbacks++; await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`); }
      judged++; await sleep(90); continue;
    }
    await sleep(100);
  }
  R.play = { ending, judged, fallbacks };
  errStage("game");
  await sleep(500);
  await shot(page, `${prefix}lesson-ending-${tag}.png`);

  // 后测
  await page.evaluate(`document.getElementById("lessonPostBtn")?.click()`); await sleep(400);
  await page.evaluate(`document.getElementById("fcPostStart")?.click()`); await sleep(400);
  await waitFor(page, `!!document.getElementById("fcNext")`, 6000); await sleep(250);
  for(let q = 0; q < 5; q++){
    await page.evaluate(top0); await sleep(180);
    if(q < 2){
      const m = await measure("#fcNext", "");
      m.q = q + 1;
      m.kicker = await page.evaluate(`(document.querySelector(".fc-kicker")?.innerText||"").replace(/\\s+/g," ").trim()`);
      R.post.push(m);
      if(q === 0) await shot(page, `${prefix}post-next-${tag}.png`);
    }
    await page.evaluate(`document.querySelector(".fc-basis-opts .fc-opt")?.click()`); await sleep(70);
    await page.evaluate(`document.querySelector(".fc-action-opts .fc-opt:not([disabled])")?.click()`); await sleep(70);
    await page.evaluate(`document.getElementById("fcNext")?.click()`); await sleep(160);
  }
  await sleep(350);
  await page.evaluate(`document.querySelectorAll(".fc-fb-q").forEach((fs,i)=>{ const o=fs.querySelectorAll(".fc-fb-opt"); o[i%o.length]?.click(); })`); await sleep(140);
  await page.evaluate(`document.getElementById("fcFbSubmit")?.click()`); await sleep(600);
  const receipt = await page.evaluate(`(document.getElementById("fcReceiptCode")||{}).value||""`);
  R.receipt = { len: receipt.length, prefix: receipt.slice(0,4), valid: receipt.startsWith("FC1-"), hasReceipt: !!receipt };
  if(receipt.startsWith("FC1-")){
    try{ const p = JSON.parse(Buffer.from(receipt.slice(4).replace(/-/g,"+").replace(/_/g,"/"), "base64").toString("utf8")); R.receipt.gameKeys = p.game ? Object.keys(p.game) : null; R.receipt.m6 = p.game ? { m6s:p.game.m6s, m6w:p.game.m6w } : null; R.receipt.pre = p.pre; R.receipt.post = p.post; }catch(e){ R.receipt.decodeErr = String(e); }
  }
  await shot(page, `${prefix}lesson-receipt-${tag}.png`);
  errStage("post-receipt");
  // 查看课堂结果
  await page.evaluate(`document.getElementById("fcViewResult")?.click()`); await sleep(900);
  await waitFor(page, `!!document.getElementById("fcReport")`, 8000); await sleep(400);
  R.resultPage = await page.evaluate(`({ url:location.href, hasReport:!!document.getElementById("fcReport"), meta:(document.querySelector(".fc-summary-line, .fc-report-meta, #fcResultMeta")?.innerText||"").replace(/\\s+/g," ").slice(0,80), n:document.querySelectorAll(".fc-mis-table tr[data-mis]").length, docSW:document.documentElement.scrollWidth, iw:innerWidth })`);
  await shot(page, `${prefix}lesson-result-${tag}.png`);
  errStage("result-page");

  // 判定
  const h = R.home;
  R.verdict.weatherVisible = !!(h && h.exists && h.inViewport && h.display !== "none" && h.visibility !== "hidden" && parseFloat(h.opacity) > 0.5 && h.rect.w > 0 && h.rect.h > 0 && h.text.length > 0 && h.scrollY === 0 && h.docSW <= h.iw);
  const btnOk = m => !!(m && m.exists && m.scrollY === 0 && m.inViewport && m.hitSelf && m.rect.h >= 44);
  R.verdict.preNext = R.pre.length === 2 && R.pre.every(btnOk);
  R.verdict.postNext = R.post.length === 2 && R.post.every(btnOk);
  const continueNights = R.nights.filter(n => n.text.includes("继续下一天"));
  R.verdict.nightContinue = continueNights.length >= 6 && continueNights.every(n => btnOk(n) && n.overlay && n.overlay.scrollTop === 0);
  R.verdict.flow = R.play.ending && R.play.judged === 23 && R.receipt.valid && R.resultPage.hasReport;
  R.verdict.errors = Object.values(R.errors).every(e => e.consoleErrors === 0 && e.logErrors === 0 && e.exceptions === 0 && e.resp4xx === 0 && e.api === 0);
  console.log("VERDICT", tag, JSON.stringify(R.verdict));
  console.log("HOME", JSON.stringify({ text:h.text, rect:h.rect, inViewport:h.inViewport, hitSelf:h.hitSelf, hitInfo:h.hitInfo, scrollY:h.scrollY, iw:h.iw, ih:h.ih, docSW:h.docSW }));
  console.log("PRE", JSON.stringify(R.pre.map(m => ({ q:m.q, text:m.text, top:m.rect.top, bottom:m.rect.bottom, h:m.rect.h, inViewport:m.inViewport, hitSelf:m.hitSelf, hit:(m.hitInfo&&m.hitInfo.tag+"#"+m.hitInfo.id), nav:m.nav&&m.nav.position, scrollY:m.scrollY, disabled:m.disabled }))));
  console.log("NIGHTS", JSON.stringify(R.nights.map(m => ({ day:m.dayKicker, text:m.text, top:m.rect.top, bottom:m.rect.bottom, h:m.rect.h, inViewport:m.inViewport, hitSelf:m.hitSelf, hit:(m.hitInfo&&m.hitInfo.tag+"#"+m.hitInfo.id), nav:m.nav&&m.nav.position, ovTop:m.overlay&&m.overlay.scrollTop }))));
  console.log("POST", JSON.stringify(R.post.map(m => ({ q:m.q, text:m.text, top:m.rect.top, bottom:m.rect.bottom, h:m.rect.h, inViewport:m.inViewport, hitSelf:m.hitSelf, hit:(m.hitInfo&&m.hitInfo.tag+"#"+m.hitInfo.id), nav:m.nav&&m.nav.position, scrollY:m.scrollY, disabled:m.disabled }))));
  console.log("RECEIPT", JSON.stringify({ len:R.receipt.len, valid:R.receipt.valid, m6:R.receipt.m6 }), "RESULT", JSON.stringify(R.resultPage));
} catch(e){
  R.fatal = String(e && e.stack || e); console.error("FATAL", R.fatal);
  try{ await shot(page, `${prefix}fatal-${tag}.png`); }catch(_e){}
} finally {
  fs.writeFileSync(path.join(OUT, `${prefix}classroom-${tag}.json`), JSON.stringify(R, null, 2));
  page.close(); proc.kill();
}
