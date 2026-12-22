import fs from "node:fs";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const { proc, wsUrl } = await launch(["--window-size=390,844"]);
const page = await connect(wsUrl); await setup(page); await viewport(page,390,844);
const R = {};
try{
  await goto(page, BASE, 1200); await clearStorage(page);
  await goto(page, BASE, 1700); await waitFor(page, `!!document.getElementById("railDaily")`, 8000); await sleep(500);
  await page.evaluate(`document.getElementById("railDaily").click()`); await sleep(900);
  R.daily = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const dq=document.querySelector(".drawer,.sheet-card,.overlay,.daily-modal"); return { url:location.href, hasSave:!!S, save:{mode:S&&S.mode, season:S&&S.season, day:S&&S.day, qi:S&&S.qi, queue:S&&S.queue?S.queue.map(q=>({id:q.id,truth:q.truth})):null}, body:document.body.innerText.replace(/\\s+/g," ").slice(0,350), overlay: dq?dq.className:null, hasBasis:!!document.querySelector(".basis-chip"), hasOpen:!!document.getElementById("openShopBtn") }; })()`);
  await shot(page, "probe-daily.png");
  await goto(page, BASE, 1200); await clearStorage(page); await goto(page, BASE, 1500); await waitFor(page, `!!document.getElementById("railTrain")`, 8000); await sleep(400);
  await page.evaluate(`document.getElementById("railTrain").click()`); await sleep(800);
  R.train = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} return { url:location.href, hasSave:!!S, save:S?{mode:S.mode,season:S.season,day:S.day,queue:S.queue&&S.queue.map(q=>({id:q.id,truth:q.truth}))}:null, body:document.body.innerText.replace(/\\s+/g," ").slice(0,500), buttons:[...document.querySelectorAll("button")].map(b=>({id:b.id,cls:b.className,text:b.innerText.replace(/\\s+/g," ").slice(0,40)})).slice(0,30) }; })()`);
  await shot(page, "probe-train.png");
  fs.writeFileSync("/tmp/audit7/probe_daily.json", JSON.stringify(R,null,2));
  console.log(JSON.stringify(R,null,2).slice(0,4000));
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
