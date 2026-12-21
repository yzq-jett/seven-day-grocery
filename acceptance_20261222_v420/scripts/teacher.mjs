import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, errSummary, BASE, OUT, sleep, waitFor, printToPDF } from "./audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit3/items_map.json","utf8"));
const { proc, port, wsUrl } = await launch(["--window-size=1440,900"]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
const R = { receipts: [], runs: [], teacher: {} };
function errStage(n){ const e=errSummary(rec); R[n+"Err"]={consoleErrors:e.consoleErrors.length,logErrors:e.logErrors.length,exceptions:e.exceptions.length,resp4xx:e.responses4xx5xx.length,api:e.apiRequests.length}; console.log(`[teacher] ${n}: cErr=${e.consoleErrors.length} logErr=${e.logErrors.length} exc=${e.exceptions.length} 4xx=${e.responses4xx5xx.length} api=${e.apiRequests.length}`); }
async function state(){
  return await page.evaluate(`(() => { const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); const dc=document.querySelector(".day-chip"); return { name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasLessonEnding:!!document.querySelector(".fc-ending-page"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
async function runLessonOnce(){
  await goto(page, BASE+"?lesson=1", 1400);
  await waitFor(page, `!!document.querySelector(".fc-page")`, 6000); await sleep(250);
  const startExists = await page.evaluate(`!!document.getElementById("fcStartBtn")`);
  if(!startExists){
    const restart = await page.evaluate(`!!document.getElementById("fcRestartBtn")`);
    if(restart){ await page.evaluate(`document.getElementById("fcRestartBtn").click()`); await sleep(400); }
    else { await page.evaluate(`document.querySelector("#fcContinueBtn")?.click()`); await sleep(400); }
  }
  if(await page.evaluate(`!!document.getElementById("fcStartBtn")`)){ await page.evaluate(`document.getElementById("fcStartBtn").click()`); await sleep(280); }
  if(await page.evaluate(`!!document.getElementById("fcContinueBtn")`)){ await page.evaluate(`document.getElementById("fcContinueBtn").click()`); await sleep(300); }
  if(await page.evaluate(`!!document.getElementById("fcPreStart")`)){ await page.evaluate(`document.getElementById("fcPreStart").click()`); await sleep(280); }
  for(let q=0;q<5;q++){
    await page.evaluate(`document.querySelector(".fc-basis-opts .fc-opt")?.click()`); await sleep(70);
    await page.evaluate(`document.querySelector(".fc-action-opts .fc-opt:not([disabled])")?.click()`); await sleep(70);
    await page.evaluate(`document.getElementById("fcNext")?.click()`); await sleep(110);
  }
  if(await page.evaluate(`!!document.getElementById("fcStartGame")`)){ await page.evaluate(`document.getElementById("fcStartGame").click()`); await sleep(450); }
  let steps=0, ending=false, judged=0;
  while(steps++<360){
    const st=await state();
    if(st.hasLessonEnding){ ending=true; break; }
    if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(240); continue; }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(100); continue; }
    if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(80); continue; }
    if(st.hasBasis){
      const mapped=ITEMS[st.name]||null; const truth=mapped?mapped.truth:null; const basis=mapped&&mapped.bases?mapped.bases[0]:"mold";
      const action=truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      const ok=await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
      if(!ok) await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`);
      judged++; await sleep(70); continue;
    }
    await sleep(120);
  }
  await sleep(350);
  await page.evaluate(`document.getElementById("lessonPostBtn")?.click()`); await sleep(300);
  await page.evaluate(`document.getElementById("fcPostStart")?.click()`); await sleep(280);
  for(let q=0;q<5;q++){
    await page.evaluate(`document.querySelector(".fc-basis-opts .fc-opt")?.click()`); await sleep(70);
    await page.evaluate(`document.querySelector(".fc-action-opts .fc-opt:not([disabled])")?.click()`); await sleep(70);
    await page.evaluate(`document.getElementById("fcNext")?.click()`); await sleep(110);
  }
  await sleep(250);
  // feedback: answer all 5 and submit
  await page.evaluate(`document.querySelectorAll(".fc-fb-q").forEach((fs,i)=>{ const o=fs.querySelectorAll(".fc-fb-opt"); o[i%o.length]?.click(); })`); await sleep(120);
  await page.evaluate(`document.getElementById("fcFbSubmit")?.click()`); await sleep(450);
  const receipt = await page.evaluate(`(document.getElementById("fcReceiptCode")||{}).value||""`);
  const nrec = await page.evaluate(`(() => { try{ const d=JSON.parse(localStorage.getItem("qcr_foodclass_v1")||"null"); return d&&d.records?d.records.length:null; }catch(e){ return null; } })()`);
  return { ending, steps, judged, receipt, nrec };
}
try{
  await viewport(page, 1440, 900);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1800); await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
  // generate 6 receipts
  for(let i=0;i<6;i++){
    const t0=Date.now();
    const r = await runLessonOnce();
    R.runs.push({ i:i+1, ending:r.ending, judged:r.judged, nrec:r.nrec, receiptLen:r.receipt.length, head:r.receipt.slice(0,12), ms:Date.now()-t0 });
    if(r.receipt) R.receipts.push(r.receipt);
    console.log(`run ${i+1}: ending=${r.ending} judged=${r.judged} nrec=${r.nrec} len=${r.receipt.length} ms=${Date.now()-t0}`);
  }
  errStage("generate");
  // teacher result page
  resetRec(rec);
  await goto(page, BASE+"?lesson=result", 1600);
  await waitFor(page, `!!document.querySelector(".fc-result-page")`, 7000); await sleep(500);
  // n=0
  await realClick(page, "#fcClearData", { wait:600 });
  await sleep(300);
  await page.evaluate(`window.__printCalls=0; window.print=()=>{ window.__printCalls++; };`);
  R.teacher.n0 = await page.evaluate(`(() => { const r=document.getElementById("fcReport"); const m=document.getElementById("fcResultMeta"); return { meta:m?m.textContent:"", reportText:r?r.innerText.replace(/\\s+/g," ").slice(0,1400):"", hasEmpty:!!(r&&/暂无有效配对/.test(r.innerText)), hasSmallFlag:!!(r&&/小样本/.test(r.innerText)), printBtn:!!document.getElementById("fcPrintReport") }; })()`);
  await shot(page, "teacher-result-n0-1440x900");
  await realClick(page, "#fcPrintReport", { wait:250 });
  R.teacher.n0.printCalls = await page.evaluate(`window.__printCalls`);
  await printToPDF(page, path.join(OUT, "report-n0-A4.pdf"));
  R.teacher.n0.overflow = await overflowInfo(page);
  errStage("n0");
  // import 6 receipts
  resetRec(rec);
  const txt = R.receipts.join("\n");
  await page.evaluate(`(() => { const ta=document.getElementById("fcImportText"); ta.value=${JSON.stringify(txt)}; ta.dispatchEvent(new Event("input",{bubbles:true})); document.getElementById("fcImportCheck").click(); })()`);
  await sleep(500);
  R.teacher.n6 = { previewMsg: await page.evaluate(`(document.getElementById("fcImportMsg")||{}).textContent||""`), preview: await page.evaluate(`(document.getElementById("fcImportPreview")||{}).innerText?.replace(/\\s+/g," ").slice(0,300)||""`) };
  await shot(page, "teacher-import-preview-1440x900");
  await page.evaluate(`document.getElementById("fcImportConfirm").click()`); await sleep(700);
  await page.evaluate(`window.__printCalls=0; window.print=()=>{ window.__printCalls++; };`);
  R.teacher.n6 = { ...R.teacher.n6, ...(await page.evaluate(`(() => { const r=document.getElementById("fcReport"); const m=document.getElementById("fcResultMeta"); return { meta:m?m.textContent:"", reportText:r?r.innerText.replace(/\\s+/g," ").slice(0,4000):"", reportLen:r?r.innerText.length:0, hasSmallFlag:!!(r&&/小样本（5≤n≤9）/.test(r.innerText)), hasRawOnly:!!(r&&/n<5/.test(r.innerText)), hasMetrics:!!(r&&/前测均分/.test(r.innerText)), hasPerQuestion:!!(r&&/逐题正确率|正确率 =/.test(r.innerText)), hasClassInfo:!!(r&&/课堂信息/.test(r.innerText)), hasFamily:!!(r&&/家庭参与/.test(r.innerText)), printBtn:!!document.getElementById("fcPrintReport") }; })()`)) };
  await shot(page, "teacher-result-n6-1440x900");
  await page.evaluate(`document.getElementById("fcReport").scrollIntoView({block:"start"})`); await sleep(250);
  await shot(page, "teacher-report-n6-1440x900");
  await realClick(page, "#fcPrintReport", { wait:250 });
  R.teacher.n6.printCalls = await page.evaluate(`window.__printCalls`);
  await printToPDF(page, path.join(OUT, "report-n6-A4.pdf"));
  R.teacher.n6.overflow = await overflowInfo(page);
  errStage("n6");
  // 390 overflow quick check of result page with n=6
  await viewport(page, 390, 844); await sleep(400);
  R.teacher.n6.mobileOverflow = await overflowInfo(page);
  await shot(page, "teacher-result-n6-390x844");
  // back to 1440
  await viewport(page, 1440, 900); await sleep(200);
  R.finalKeys = await page.evaluate(`Object.keys(localStorage).sort()`);
  fs.writeFileSync(path.join(OUT, "teacher.json"), JSON.stringify(R,null,2));
  console.log("DONE teacher receipts", R.receipts.length, "n0 meta", R.teacher.n0.meta, "n6 meta", R.teacher.n6.meta, "smallFlag", R.teacher.n6.hasSmallFlag, "metrics", R.teacher.n6.hasMetrics, "printCalls", R.teacher.n0.printCalls, R.teacher.n6.printCalls);
}catch(e){
  console.error("FATAL", e&&e.stack||e); R.fatal=String(e&&e.stack||e);
  try{ await shot(page, "teacher-fatal-1440x900"); }catch(_e){}
  fs.writeFileSync(path.join(OUT, "teacher.json"), JSON.stringify(R,null,2)); process.exitCode=1;
}finally{ page.close(); proc.kill(); }
