import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, errSummary, BASE, OUT, sleep, waitFor } from "./audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit3/items_map.json","utf8"));
const W = Number(process.argv[2]||390), H = Number(process.argv[3]||844), tag = `${W}x${H}`;
const dlDir = fs.mkdtempSync("/tmp/qcr420-dl-lesson-");
const { proc, port, wsUrl } = await launch([`--window-size=${W},${H}`]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
try{ await page.send("Browser.setDownloadBehavior", { behavior:"allow", downloadPath:dlDir, eventsEnabled:true }); }catch(e){}
const R = { tag, stages:{}, errors:{}, apiRequests:[] };
function errStage(n){ const e=errSummary(rec); R.errors[n]=e; if(e.apiRequests.length) R.apiRequests.push({stage:n,reqs:e.apiRequests}); console.log(`[lesson ${tag}] ${n}: cErr=${e.consoleErrors.length} logErr=${e.logErrors.length} exc=${e.exceptions.length} 4xx=${e.responses4xx5xx.length} api=${e.apiRequests.length}`); }
async function wheelTo(sel, maxSteps=14, step=380){
  const log=[];
  for(let i=0;i<=maxSteps;i++){
    const r = await page.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; const b=el.getBoundingClientRect(); return { top:Math.round(b.top), bottom:Math.round(b.bottom), inView:b.top>=4&&b.bottom<=innerHeight-4, winY:Math.round(window.scrollY) }; })()`);
    if(!r) return { found:false, log };
    log.push({ step:i, ...r });
    if(r.inView) return { found:true, steps:i, log };
    await page.send("Input.dispatchMouseEvent", { type:"mouseWheel", x:W/2, y:H*0.55, deltaX:0, deltaY:step }); await sleep(220);
  }
  return { found:false, steps:maxSteps, log };
}
async function resetScroll(){ await page.evaluate(`(() => { const p=document.querySelector(".fc-page"); if(p) p.scrollTop=0; window.scrollTo(0,0); })()`); await sleep(150); }
async function clickNoScroll(sel, wait=300){
  await sleep(100);
  const r = await page.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; const b=el.getBoundingClientRect(); const cx=b.x+b.width/2, cy=b.y+b.height/2; const hit=(cy>=0&&cy<innerHeight)?document.elementFromPoint(cx,cy):null; return { cx,cy, top:Math.round(b.top), bottom:Math.round(b.bottom), inView:b.top>=0&&b.bottom<=innerHeight, inside:!!(hit&&(hit===el||el.contains(hit)||hit.contains(el))) }; })()`);
  if(!r) return { clicked:false };
  if(!r.inView || !r.inside) return { ...r, clicked:false };
  await page.send("Input.dispatchMouseEvent", { type:"mouseMoved", x:r.cx, y:r.cy });
  await page.send("Input.dispatchMouseEvent", { type:"mousePressed", x:r.cx, y:r.cy, button:"left", clickCount:1 });
  await page.send("Input.dispatchMouseEvent", { type:"mouseReleased", x:r.cx, y:r.cy, button:"left", clickCount:1 });
  await sleep(wait);
  return { ...r, clicked:true };
}
async function state(){
  return await page.evaluate(`(() => { const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); const dc=document.querySelector(".day-chip"); return { name:ne?ne.textContent.replace(/^看货：/,"").trim():"", dayText:dc?dc.innerText.replace(/\\s+/g," ").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasLessonEnding:!!document.querySelector(".fc-ending-page"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
async function answerQuiz(kind, bBase=0, aBase=0){
  const out=[];
  for(let q=0;q<5;q++){
    const qi = await page.evaluate(`({ name:(document.querySelector(".fc-qname")||{}).textContent, next:(document.getElementById("fcNext")||{}).textContent })`);
    const bIdx = (bBase + (kind==="post"?1:0)) % 5;
    await page.evaluate(`document.querySelectorAll(".fc-basis-opts .fc-opt")[${bIdx}]?.click()`); await sleep(150);
    const aIdx = (aBase + (kind==="post"?2:0)) % 5;
    await page.evaluate(`(() => { const o=document.querySelectorAll(".fc-action-opts .fc-opt"); const a=o[${aIdx}%o.length]; if(a&&!a.disabled) a.click(); })()`); await sleep(150);
    if(q===0) await shot(page, `lesson-${kind}-q1-${tag}`);
    const sc = await wheelTo("#fcNext");
    const ck = await clickNoScroll("#fcNext", 260);
    if(!ck.clicked){ await page.evaluate(`document.getElementById("fcNext")?.scrollIntoView({block:"center"})`); await sleep(200); const c2=await clickNoScroll("#fcNext",260); if(!c2.clicked) await page.evaluate(`document.getElementById("fcNext")?.click()`); }
    out.push({ q:q+1, name:qi.name, next:qi.next, scrollFound:sc.found, scrollSteps:sc.steps, click:ck.clicked, last:sc.log[sc.log.length-1] });
    await sleep(200);
  }
  return out;
}
try{
  await viewport(page, W, H);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE+"?lesson=1", 1800); await waitFor(page, `!!document.getElementById("fcStartBtn")`, 8000); await sleep(400);
  R.stages.landing = await page.evaluate(`({ url:location.href, overflowX:document.documentElement.scrollWidth>innerWidth+1 })`);
  await shot(page, `lesson-landing-${tag}`);
  await realClick(page, "#fcStartBtn", { wait:450 });
  await realClick(page, "#fcPreStart", { wait:450 });
  await resetScroll();
  R.stages.preTop = await page.evaluate(`(() => { const p=document.querySelector(".fc-page"); const a=document.getElementById("app"); return { pageSH:p?p.scrollHeight:null, innerH:innerHeight, docH:document.documentElement.scrollHeight, appOY:a?getComputedStyle(a).overflowY:null, pageOY:p?getComputedStyle(p).overflowY:null, overflowX:document.documentElement.scrollWidth>innerWidth+1 }; })()`);
  const preSc = await wheelTo("#fcNext");
  R.stages.preScroll = { found:preSc.found, steps:preSc.steps, last:preSc.log[preSc.log.length-1] };
  await shot(page, `lesson-prequiz-scrolled-${tag}`);
  await resetScroll();
  errStage("pre-top");
  resetRec(rec);
  R.stages.preQuiz = await answerQuiz("pre");
  await sleep(400); await shot(page, `lesson-predone-${tag}`);
  errStage("pre-quiz");
  resetRec(rec);
  await realClick(page, "#fcStartGame", { wait:700 });
  R.stages.gameHud = await page.evaluate(`(() => ({ hasLessonHud:!!document.querySelector(".hud.lesson-hud"), intel:[...document.querySelectorAll(".intel-btn")].map(b=>b.dataset.k) }))()`);
  await shot(page, `lesson-game-day1-${tag}`);
  errStage("game-start");
  resetRec(rec);
  let steps=0, ending=false, judged=0, fallbacks=0; const nights=[];
  while(steps++<420){
    const st=await state();
    if(st.hasLessonEnding){ ending=true; break; }
    if(st.hasNight){ nights.push(await page.evaluate(`(document.querySelector(".day-chip")||{}).innerText?.replace(/\\s+/g," ")||""`)); if(nights.length===1){ await sleep(700); await shot(page, `lesson-night-day1-${tag}`); } await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(360); continue; }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(140); continue; }
    if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(110); continue; }
    if(st.hasBasis){
      const mapped=ITEMS[st.name]||null; const truth=mapped?mapped.truth:null; const basis=mapped&&mapped.bases?mapped.bases[0]:"mold";
      const action=truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      const ok=await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
      if(!ok){ fallbacks++; await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`); }
      judged++; await sleep(90); continue;
    }
    await sleep(160);
  }
  await sleep(650);
  R.stages.play = { ending, steps, judged, fallbacks, nights };
  R.stages.ending = await page.evaluate(`(() => { const p=document.querySelector(".fc-ending-page"); const t=document.getElementById("basisHintToast"); return { hasEnding:!!p, toastShow:!!(t&&t.classList.contains("show")), buttons:p?[...p.querySelectorAll("button")].map(b=>b.id):[], overflowX:document.documentElement.scrollWidth>innerWidth+1 }; })()`);
  await shot(page, `lesson-ending-${tag}`);
  errStage("lesson-game");
  resetRec(rec);
  await realClick(page, "#lessonPostBtn", { wait:450 });
  await realClick(page, "#fcPostStart", { wait:450 });
  await resetScroll();
  const postSc = await wheelTo("#fcNext");
  R.stages.postScroll = { found:postSc.found, steps:postSc.steps, last:postSc.log[postSc.log.length-1] };
  await resetScroll();
  R.stages.postQuiz = await answerQuiz("post", 2, 1);
  await sleep(450);
  await resetScroll();
  const fbSc = await wheelTo("#fcFbSubmit");
  await shot(page, `lesson-feedback-scrolled-${tag}`);
  const fbClick1 = await clickNoScroll("#fcFbSubmit", 250);
  R.stages.feedbackScroll = { found:fbSc.found, steps:fbSc.steps, last:fbSc.log[fbSc.log.length-1], click:fbClick1.clicked, emptyMsg: await page.evaluate(`(document.getElementById("fcFbMsg")||{}).textContent||""`) };
  await page.evaluate(`document.querySelectorAll(".fc-fb-q").forEach((fs,i)=>{ const o=fs.querySelectorAll(".fc-fb-opt"); o[i%o.length]?.click(); })`); await sleep(200);
  const fbSc2 = await wheelTo("#fcFbSubmit");
  const fbClick2 = await clickNoScroll("#fcFbSubmit", 700);
  if(!fbClick2.clicked){ await page.evaluate(`document.getElementById("fcFbSubmit")?.click()`); await sleep(600); }
  R.stages.feedbackScroll.second = { found:fbSc2.found, steps:fbSc2.steps, click:fbClick2.clicked };
  await sleep(400);
  await shot(page, `lesson-summary-${tag}`);
  R.stages.summary = await page.evaluate(`(() => ({ receipt:(document.getElementById("fcReceiptCode")||{}).value||"", hasViewResult:!!document.getElementById("fcViewResult") }))()`);
  await page.evaluate(`document.getElementById("fcCopyReceipt")?.click()`); await sleep(450);
  R.stages.summary.copyMsg = await page.evaluate(`(document.getElementById("fcCopyMsg")||{}).textContent||""`);
  try{
    const before=new Set(fs.readdirSync(dlDir));
    await page.evaluate(`document.getElementById("fcDownloadReceipt")?.click()`); await sleep(850);
    R.stages.summary.downloaded = fs.readdirSync(dlDir).filter(f=>!before.has(f)&&!f.endsWith(".crdownload")).map(f=>({name:f,bytes:fs.statSync(path.join(dlDir,f)).size}));
  }catch(e){ R.stages.summary.downloaded={error:String(e.message||e)}; }
  errStage("post-feedback-summary");
  resetRec(rec);
  await realClick(page, "#fcViewResult", { wait:900 }); await waitFor(page, `!!document.querySelector(".fc-result-page")`, 5000);
  await resetScroll();
  R.stages.resultTop = await page.evaluate(`(() => { const p=document.querySelector(".fc-page"); return { pageSH:p?p.scrollHeight:null, innerH:innerHeight, overflowX:document.documentElement.scrollWidth>innerWidth+1, meta:(document.getElementById("fcResultMeta")||{}).textContent||"" }; })()`);
  const clearHit = await realClick(page, "#fcClearData", { wait:550 });
  await resetScroll();
  const impSc = await wheelTo("#fcImportCheck");
  await shot(page, `lesson-result-scrolled-${tag}`);
  await page.evaluate(`(() => { const ta=document.getElementById("fcImportText"); if(ta){ ta.value=${JSON.stringify(R.stages.summary.receipt)}; ta.dispatchEvent(new Event("input",{bubbles:true})); } })()`); await sleep(120);
  const impClick = await clickNoScroll("#fcImportCheck", 550);
  if(!impClick.clicked){ await page.evaluate(`document.getElementById("fcImportCheck")?.click()`); await sleep(500); }
  R.stages.import = { scrollFound:impSc.found, scrollSteps:impSc.steps, last:impSc.log[impSc.log.length-1], click:impClick.clicked, previewMsg: await page.evaluate(`(document.getElementById("fcImportMsg")||{}).textContent||""`), metaBefore: R.stages.resultTop.meta };
  await shot(page, `lesson-import-preview-${tag}`);
  const confSc = await wheelTo("#fcImportConfirm", 8, 340);
  const confClick = await clickNoScroll("#fcImportConfirm", 650);
  if(!confClick.clicked){ await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(550); }
  R.stages.import.confirm = { found:confSc.found, steps:confSc.steps, click:confClick.clicked, meta: await page.evaluate(`(document.getElementById("fcResultMeta")||{}).textContent||""`), text: await page.evaluate(`document.body.innerText.replace(/\\s+/g," ").slice(0,260)`) };
  await shot(page, `lesson-import-done-${tag}`);
  errStage("lesson-result-import");
  fs.writeFileSync(path.join(OUT, `lesson-${tag}.json`), JSON.stringify(R,null,2));
  console.log("DONE lesson", tag, "ending", ending, "judged", judged, "preScroll", preSc.found, preSc.steps, "postScroll", postSc.found, postSc.steps, "fbScroll", fbSc.found, fbSc.steps, "impScroll", impSc.found, impSc.steps, "meta", R.stages.import.confirm.meta, "receiptLen", R.stages.summary.receipt.length);
}catch(e){
  console.error("FATAL", e&&e.stack||e); R.fatal=String(e&&e.stack||e);
  try{ await shot(page, `lesson-fatal-${tag}`); }catch(_e){}
  fs.writeFileSync(path.join(OUT, `lesson-${tag}.json`), JSON.stringify(R,null,2)); process.exitCode=1;
}finally{ page.close(); proc.kill(); }
