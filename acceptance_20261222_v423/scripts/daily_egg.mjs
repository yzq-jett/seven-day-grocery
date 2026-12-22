import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit7/items_map.json", "utf8"));
const CORE = { apple1:"M6", banana1:"M1", flour1:"M5", chocolate:"M1", egg:"M2", lotus:"M3", woodear:"M4", ricebowl:"M4", honey:"M1", peanut1:"M5" };
const { proc, wsUrl } = await launch(["--window-size=390,844"]);
const page = await connect(wsUrl); await setup(page); const rec = makeRecorder(page); await viewport(page,390,844);
const R = { depth:[], leaks:0, egg:null };
try{
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1700); await waitFor(page, `!!document.getElementById("railDaily")`, 8000); await sleep(500);
  await page.evaluate(`document.getElementById("railDaily").click()`); await sleep(500);
  await page.evaluate(`document.getElementById("mStartDaily")?.click()`); await sleep(900);
  await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);
  R.start = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} return { mode:S?.mode, season:S?.season, day:S?.day, queue:S?.queue?.map(q=>q.id), hasEgg:(S?.queue||[]).some(q=>q.id==='egg') }; })()`);
  console.log('daily start', JSON.stringify(R.start));
  let steps=0, judged=0;
  while(steps++<420){
    const st = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); return { cur:S&&S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
    if(st.hasEnding) break;
    if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(180); continue; }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(90); continue; }
    if(st.hasOutcome){
      const di = await page.evaluate(`(() => { const p=document.querySelector(".outcome .depth-panel"); if(!p) return {hasDepth:false}; return { hasDepth:true, item:p.dataset.depthItem, mis:p.dataset.mis, n:p.querySelectorAll(".dp-step").length, labels:[...p.querySelectorAll(".dp-k")].map(k=>k.textContent.trim()), text:(p.innerText||"").replace(/\\s+/g," ") }; })()`);
      const cur = R._pending;
      if(cur && cur.id==='egg'){ R.egg = { cur, di }; await shot(page, "daily-egg-outcome-390x844.png"); }
      if(cur && CORE[cur.id]) R.depth.push({ id:cur.id, expectedMis:CORE[cur.id], item:di.item, mis:di.mis, n:di.n, ok: di.hasDepth && di.item===cur.id && di.mis===CORE[cur.id] && di.n===5 });
      await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(70); continue;
    }
    if(st.hasBasis){
      const leak = await page.evaluate(`(() => { const v=document.body.innerText||""; return { hasDepth:!!document.querySelector(".depth-panel"), hasWuxi:v.includes("五步解析"), hasTonglei:v.includes("同类验证")||v.includes("证据等级") }; })()`);
      if(leak.hasDepth||leak.hasWuxi||leak.hasTonglei) R.leaks++;
      const mapped=ITEMS[st.name]||null; const truth=(st.cur&&st.cur.truth)||(mapped?mapped.truth:null); const basis=mapped&&mapped.bases?mapped.bases[0]:"mold";
      const action=truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      R._pending = { id:(st.cur&&st.cur.id)||(mapped?mapped.id:null), name:st.name, truth };
      await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); b?.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(a && !a.disabled) a.click(); else document.querySelector(".act:not([disabled])")?.click(); })()`);
      judged++; await sleep(80); continue;
    }
    await sleep(100);
  }
  R.judged = judged; R.errors = { cErr:rec.consoleErrors.length, logErr:rec.logErrors.length, exc:rec.exceptions.length, r4:rec.responses.length, api:rec.apiRequests.length };
  fs.writeFileSync(path.join(OUT, "daily-egg.json"), JSON.stringify(R,null,2));
  console.log('DONE daily judged', judged, 'egg', R.egg?JSON.stringify({cur:R.egg.cur,item:R.egg.di.item,mis:R.egg.di.mis,n:R.egg.di.n,labels:R.egg.di.labels,textHead:(R.egg.di.text||"").slice(0,160)}):'NOT_SEEN', 'leaks', R.leaks, 'errors', JSON.stringify(R.errors));
}catch(e){ console.error("FATAL", e.stack||e); fs.writeFileSync(path.join(OUT,"daily-egg.json"), JSON.stringify(R,null,2)); process.exitCode=1; }
finally{ page.close(); proc.kill(); }
