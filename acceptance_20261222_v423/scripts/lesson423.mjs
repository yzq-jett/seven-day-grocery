import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, errSummary, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit7/items_map.json", "utf8"));
const CORE = { apple1:"M6", banana1:"M1", flour1:"M5", chocolate:"M1", egg:"M2", lotus:"M3", woodear:"M4", ricebowl:"M4", honey:"M1", peanut1:"M5" };
const { proc, wsUrl } = await launch(["--window-size=1440,900"]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
const R = { stages:{}, depth:{ before:[], game:[] }, receipt:{}, errors:{} };
function errStage(n){ const e=errSummary(rec); R.errors[n]={consoleErrors:e.consoleErrors,logErrors:e.logErrors,exceptions:e.exceptions,resp4xx:e.responses4xx5xx,api:e.apiRequests}; console.log(`[lesson] ${n}: cErr=${e.consoleErrors.length} logErr=${e.logErrors.length} exc=${e.exceptions.length} 4xx=${e.responses4xx5xx.length} api=${e.apiRequests.length}`); }
async function state(){
  return await page.evaluate(`(() => { const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); const dc=document.querySelector(".day-chip"); return { name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasLessonEnding:!!document.querySelector(".fc-ending-page"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
try{
  await viewport(page, 1440, 900);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE + "?lesson=1", 1600);
  await waitFor(page, `!!document.querySelector(".fc-page")`, 8000); await sleep(400);
  R.stages.landing = await page.evaluate(`(() => ({ hasStart:!!document.getElementById("fcStartBtn"), hasContinue:!!document.getElementById("fcContinueBtn"), hasRestart:!!document.getElementById("fcRestartBtn"), text:document.body.innerText.replace(/\\s+/g," ").slice(0,300), overflow:document.documentElement.scrollWidth>innerWidth+1 }))()`);
  if(!(await page.evaluate(`!!document.getElementById("fcStartBtn")`))){
    if(await page.evaluate(`!!document.getElementById("fcRestartBtn")`)){ await page.evaluate(`document.getElementById("fcRestartBtn").click()`); await sleep(400); }
    else { await page.evaluate(`document.querySelector("#fcContinueBtn")?.click()`); await sleep(400); }
  }
  if(await page.evaluate(`!!document.getElementById("fcStartBtn")`)){ await page.evaluate(`document.getElementById("fcStartBtn").click()`); await sleep(300); }
  if(await page.evaluate(`!!document.getElementById("fcContinueBtn")`)){ await page.evaluate(`document.getElementById("fcContinueBtn").click()`); await sleep(320); }
  if(await page.evaluate(`!!document.getElementById("fcPreStart")`)){ await page.evaluate(`document.getElementById("fcPreStart").click()`); await sleep(300); }
  for(let q=0;q<5;q++){
    await page.evaluate(`document.querySelector(".fc-basis-opts .fc-opt")?.click()`); await sleep(70);
    await page.evaluate(`document.querySelector(".fc-action-opts .fc-opt:not([disabled])")?.click()`); await sleep(70);
    await page.evaluate(`document.getElementById("fcNext")?.click()`); await sleep(120);
  }
  if(await page.evaluate(`!!document.getElementById("fcStartGame")`)){ await page.evaluate(`document.getElementById("fcStartGame").click()`); await sleep(500); }
  let steps=0, ending=false, judged=0, fallbacks=0;
  while(steps++<420){
    const st=await state();
    if(st.hasLessonEnding){ ending=true; break; }
    if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(260); continue; }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(120); continue; }
    if(st.hasOutcome){
      const di = await page.evaluate(`(() => { const p=document.querySelector(".outcome .depth-panel")||document.querySelector(".depth-panel"); if(!p) return {hasDepth:false}; return { hasDepth:true, item:p.dataset.depthItem, mis:p.dataset.mis, n:p.querySelectorAll(".dp-step").length, steps:[...p.querySelectorAll(".dp-step")].map(li=>({s:li.dataset.step,k:li.querySelector(".dp-k")?.textContent})) }; })()`);
      if(!R.depth.game.some(x=>x.idx===judged)) R.depth.game.push({ idx:judged, item:di.hasDepth?di.item:null, mis:di.hasDepth?di.mis:null, di });
      await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(90); continue;
    }
    if(st.hasBasis){
      const leak = await page.evaluate(`(() => { const vis=document.body.innerText||""; return { hasDepth:!!document.querySelector(".depth-panel"), hasWuxi:vis.includes("五步解析"), hasTonglei:vis.includes("同类验证") }; })()`);
      const mapped=ITEMS[st.name]||null; const truth=mapped?mapped.truth:null; const basis=mapped&&mapped.bases?mapped.bases[0]:"mold";
      const action=truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      const cur = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} return S&&S.queue&&S.queue[S.qi]?S.queue[S.qi].id:null; })()`);
      const ok=await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
      if(!ok){ fallbacks++; await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`); }
      judged++;
      R.depth.before.push({ idx:judged, name:st.name, id: cur || (mapped?mapped.id:null), leak });
      if(judged===1){ await sleep(250); await shot(page, "lesson-first-outcome-1440x900.png"); }
      await sleep(80); continue;
    }
    await sleep(120);
  }
  await sleep(350);
  R.stages.play = { ending, steps, judged, fallbacks };
  await page.evaluate(`document.getElementById("lessonPostBtn")?.click()`); await sleep(320);
  await page.evaluate(`document.getElementById("fcPostStart")?.click()`); await sleep(300);
  for(let q=0;q<5;q++){
    await page.evaluate(`document.querySelector(".fc-basis-opts .fc-opt")?.click()`); await sleep(70);
    await page.evaluate(`document.querySelector(".fc-action-opts .fc-opt:not([disabled])")?.click()`); await sleep(70);
    await page.evaluate(`document.getElementById("fcNext")?.click()`); await sleep(120);
  }
  await sleep(300);
  await page.evaluate(`document.querySelectorAll(".fc-fb-q").forEach((fs,i)=>{ const o=fs.querySelectorAll(".fc-fb-opt"); o[i%o.length]?.click(); })`); await sleep(120);
  await page.evaluate(`document.getElementById("fcFbSubmit")?.click()`); await sleep(500);
  const receipt = await page.evaluate(`(document.getElementById("fcReceiptCode")||{}).value||""`);
  R.receipt.raw = receipt; R.receipt.len = receipt.length;
  if(receipt.startsWith("FC1-")){
    const p = JSON.parse(Buffer.from(receipt.slice(4).replace(/-/g,"+").replace(/_/g,"/"), "base64").toString("utf8"));
    R.receipt.payload = p;
    R.receipt.gameKeys = p.game ? Object.keys(p.game) : null;
    R.receipt.hasM6s = p.game ? Object.prototype.hasOwnProperty.call(p.game,"m6s") : null;
    R.receipt.hasM6w = p.game ? Object.prototype.hasOwnProperty.call(p.game,"m6w") : null;
    R.receipt.m6 = p.game ? { m6s:p.game.m6s, m6w:p.game.m6w } : null;
    R.receipt.pre = p.pre; R.receipt.post = p.post; R.receipt.fb = p.fb; R.receipt.aid = p.aid; R.receipt.id = p.id; R.receipt.d = p.d;
  }
  R.record = await page.evaluate(`(() => { try{ const d=JSON.parse(localStorage.getItem("qcr_foodclass_v1")||"null"); const recs=d&&d.records?d.records:[]; return { n:recs.length, last: recs.length?{ keys:Object.keys(recs[recs.length-1]), game:recs[recs.length-1].game, source:recs[recs.length-1].source, pre:recs[recs.length-1].pre&&recs[recs.length-1].pre.answers, post:recs[recs.length-1].post&&recs[recs.length-1].post.answers } : null, keys:Object.keys(localStorage).sort() }; }catch(e){ return { err:String(e) }; } })()`);
  R.stages.final = await page.evaluate(`(() => ({ text:document.body.innerText.replace(/\\s+/g," ").slice(0,400), overflow:document.documentElement.scrollWidth>innerWidth+1, hasReceipt:!!document.getElementById("fcReceiptCode") }))()`);
  await shot(page, "lesson-receipt-1440x900.png");
  errStage("lesson");
  R.coreSeen = [...new Set(R.depth.game.filter(x=>CORE[x.item]).map(x=>x.item))];
  R.depthViolations = { beforeLeak: R.depth.before.filter(x=>x.leak.hasDepth||x.leak.hasWuxi||x.leak.hasTonglei), coreBad: R.depth.game.filter(x=>x.item && CORE[x.item] && (x.mis!==CORE[x.item]||x.di.n!==5)), nonCoreWithDepth: R.depth.game.filter(x=>x.item && !CORE[x.item]) };
  fs.writeFileSync(path.join(OUT, "lesson.json"), JSON.stringify(R,null,2));
  console.log("DONE lesson ending", ending, "judged", judged, "coreSeen", JSON.stringify(R.coreSeen), "receiptLen", receipt.length, "hasM6s", R.receipt.hasM6s, "hasM6w", R.receipt.hasM6w, "m6", JSON.stringify(R.receipt.m6));
  console.log("gameKeys", JSON.stringify(R.receipt.gameKeys));
  console.log("violations", JSON.stringify({beforeLeak:R.depthViolations.beforeLeak.length, coreBad:R.depthViolations.coreBad.length, nonCoreWithDepth:R.depthViolations.nonCoreWithDepth.length}));
  console.log("recordLast", JSON.stringify(R.record).slice(0,800));
  fs.writeFileSync("/tmp/audit7/lesson_receipt.txt", receipt);
}catch(e){ console.error("FATAL", e.stack||e); try{ await shot(page, "lesson-fatal-1440x900.png"); }catch(_e){} }
finally{ page.close(); proc.kill(); }
