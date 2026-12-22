import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, errSummary, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit7/items_map.json", "utf8"));
const CORE = { apple1:"M6", banana1:"M1", flour1:"M5", chocolate:"M1", egg:"M2", lotus:"M3", woodear:"M4", ricebowl:"M4", honey:"M1", peanut1:"M5" };
const { proc, wsUrl } = await launch(["--window-size=390,844"]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
const R = { runs:[], coreSeen:{}, leaks:0, coreBad:[], nonCoreDepth:[], errors:{} };
const seen = new Set();
try{
  await viewport(page, 390, 844);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  for(let run=1; run<=10 && seen.size<10; run++){
    R.runs.push({ run, core:[] });
    await goto(page, BASE, 1500); await waitFor(page, `!!document.getElementById("trialBtn")`, 8000); await sleep(400);
    await realClick(page, "#trialBtn", { wait: 500 });
    const skip = await page.evaluate(`(() => { const b=document.getElementById("trialSkip"); if(b){ b.click(); return true; } return false; })()`);
    if(!skip){ await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(120); await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(200); await page.evaluate(`document.getElementById("trialGo")?.click()`); }
    await sleep(700);
    await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);
    const runCore = new Set(); let steps=0, judged=0, ending=false, bad=0;
    while(steps++<420){
      const st = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); return { day:S?S.day:null, cur:S&&S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
      if(st.hasEnding){ ending=true; break; }
      if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(180); continue; }
      if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(90); continue; }
      if(st.hasOutcome){
        const di = await page.evaluate(`(() => { const p=document.querySelector(".outcome .depth-panel"); if(!p) return {hasDepth:false}; return { hasDepth:true, item:p.dataset.depthItem, mis:p.dataset.mis, n:p.querySelectorAll(".dp-step").length, steps:[...p.querySelectorAll(".dp-step")].map(li=>li.dataset.step), labels:[...p.querySelectorAll(".dp-k")].map(k=>k.textContent.trim()), text:(p.innerText||"").replace(/\\s+/g," ") }; })()`);
        const cur = R.runs[R.runs.length-1]._pending;
        if(cur && CORE[cur.id]){
          runCore.add(cur.id);
          if(!di.hasDepth || di.item!==cur.id || di.mis!==CORE[cur.id] || di.n!==5 || di.steps.join(",")!=='basis,truth,misconception,verify,evidence'){ R.coreBad.push({run, cur, di}); bad++; }
          if(!R.coreSeen[cur.id]){ R.coreSeen[cur.id] = { run, item:di.item, mis:di.mis, n:di.n, labels:di.labels, textHead:di.text.slice(0,160) }; seen.add(cur.id); }
        } else if(cur && !CORE[cur.id] && di.hasDepth){ R.nonCoreDepth.push({run, cur, di}); bad++; }
        await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(70); continue;
      }
      if(st.hasBasis){
        const leak = await page.evaluate(`(() => { const v=document.body.innerText||""; return { hasDepth:!!document.querySelector(".depth-panel"), hasWuxi:v.includes("五步解析"), hasTonglei:v.includes("同类验证")||v.includes("证据等级") }; })()`);
        if(leak.hasDepth || leak.hasWuxi || leak.hasTonglei) R.leaks++;
        const mapped=ITEMS[st.name]||null; const truth=(st.cur&&st.cur.truth)||(mapped?mapped.truth:null); const basis=mapped&&mapped.bases?mapped.bases[0]:"mold";
        const action=truth==="safe"?"sell":truth==="microbe"?"process":"discard";
        R.runs[R.runs.length-1]._pending = { id: (st.cur&&st.cur.id)||(mapped?mapped.id:null), name:st.name, truth };
        await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); b?.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(a && !a.disabled) a.click(); else document.querySelector(".act:not([disabled])")?.click(); })()`);
        judged++; await sleep(80); continue;
      }
      await sleep(90);
    }
    await sleep(500);
    const last = R.runs[R.runs.length-1]; delete last._pending; last.judged=judged; last.ending=ending; last.core=[...runCore]; last.bad=bad;
    console.log(`run ${run}: judged=${judged} ending=${ending} core=${JSON.stringify([...runCore])} seen=${seen.size}/10 bad=${bad}`);
    if(ending){ await goto(page, BASE, 900); await page.evaluate(`(() => { try{ localStorage.removeItem("qcr_save_v3"); }catch(e){} })()`); }
  }
  R.covered = [...seen].sort();
  R.missing = Object.keys(CORE).filter(k=>!seen.has(k));
  R.errors = { consoleErrors:rec.consoleErrors, logErrors:rec.logErrors, exceptions:rec.exceptions, resp4xx:rec.responses, api:rec.apiRequests };
  fs.writeFileSync(path.join(OUT, "depth-cover.json"), JSON.stringify(R,null,2));
  console.log("COVERED", JSON.stringify(R.covered), "MISSING", JSON.stringify(R.missing), "leaks", R.leaks, "coreBad", R.coreBad.length, "nonCoreDepth", R.nonCoreDepth.length);
  console.log("errors", JSON.stringify({cErr:rec.consoleErrors.length, logErr:rec.logErrors.length, exc:rec.exceptions.length, r4:rec.responses.length, api:rec.apiRequests.length}));
}catch(e){ console.error("FATAL", e.stack||e); fs.writeFileSync(path.join(OUT, "depth-cover.json"), JSON.stringify(R,null,2)); process.exitCode=1; }
finally{ page.close(); proc.kill(); }
