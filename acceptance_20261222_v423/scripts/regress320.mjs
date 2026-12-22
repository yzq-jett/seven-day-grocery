import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
function b64url(obj){ return Buffer.from(JSON.stringify(obj), "utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function decode(r){ const b=r.slice(4).replace(/-/g,"+").replace(/_/g,"/"); return JSON.parse(Buffer.from(b,"base64").toString("utf8")); }
const ALPH="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function code(i){ let s="",x=i; for(let k=0;k<4;k++){ s=ALPH[x%ALPH.length]+s; x=Math.floor(x/ALPH.length); } return "K-"+s; }
const baseOld = decode(OLD[0]);
const OLD10 = Array.from({length:10}, (_,i) => { const p=JSON.parse(JSON.stringify(baseOld)); p.aid=`fcl_20261222_v423r320_${String(i).padStart(2,"0")}`; p.id=code(400+i); delete p.game.m6s; delete p.game.m6w; return "FC1-"+b64url(p); });
const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page); const rec = makeRecorder(page);
const R = { overflow:{}, errors:{} };
try{
  await viewport(page, 320, 568);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1700); await waitFor(page, `!!document.getElementById("trialBtn")`, 8000); await sleep(500);
  R.overflow.home320 = await overflowInfo(page);
  await realClick(page, "#trialBtn", { wait: 550 });
  R.overflow.trialStep1_320 = await overflowInfo(page);
  await shot(page, "r320-trial-step1.png");
  await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(280);
  R.overflow.trialStep2_320 = await overflowInfo(page);
  await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(420);
  R.overflow.trialReveal_320 = await overflowInfo(page);
  R.trialDepth320 = await page.evaluate(`(() => { const p=document.querySelector(".depth-panel"); if(!p) return null; const b=p.getBoundingClientRect(); const clipped=[...p.querySelectorAll("*")].filter(e=>{const s=getComputedStyle(e);return (s.overflowX==="hidden"||s.overflowX==="clip")&&e.scrollWidth>e.clientWidth+1;}).length; return { rect:[Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)], right:Math.round(b.right), vw:innerWidth, clipped }; })()`);
  await shot(page, "r320-trial-reveal.png");
  await realClick(page, "#trialGo", { wait: 900 });
  await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);
  await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(350);
  R.overflow.gameItem_320 = await overflowInfo(page);
  await shot(page, "r320-game-item.png");
  await page.evaluate(`document.querySelector(".basis-chip")?.click()`); await sleep(150);
  await page.evaluate(`document.querySelector(".act:not([disabled])")?.click()`); await sleep(450);
  R.overflow.gameOutcome_320 = await overflowInfo(page);
  R.outcomeDepth320 = await page.evaluate(`(() => { const p=document.querySelector(".outcome .depth-panel"); if(!p) return null; const b=p.getBoundingClientRect(); const clipped=[...p.querySelectorAll("*")].filter(e=>{const s=getComputedStyle(e);return (s.overflowX==="hidden"||s.overflowX==="clip")&&e.scrollWidth>e.clientWidth+1;}).length; return { rect:[Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)], right:Math.round(b.right), vw:innerWidth, clipped, steps:p.querySelectorAll(".dp-step").length }; })()`);
  await shot(page, "r320-game-outcome.png");

  // lesson result at 320 & 390 with n=10 legacy
  await page.evaluate(`(() => { try{ localStorage.removeItem("qcr_save_v3"); }catch(e){} })()`);
  await goto(page, BASE + "?lesson=result", 1600); await sleep(500);
  await page.evaluate(`document.getElementById("fcClearData")?.click()`); await sleep(500);
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(OLD10.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("fcImportCheck").click(); })()`); await sleep(600);
  await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(800);
  R.teacher320 = await page.evaluate(`(() => { const t=document.getElementById("fcReport"); return { meta:document.getElementById("fcResultMeta")?.textContent, rows:document.querySelectorAll(".fc-mis-table tr[data-mis]").length, top3:document.querySelectorAll(".fc-mis-top li").length, acts:document.querySelectorAll(".fc-mis-activity").length, m6Note:(document.querySelector(".fc-mis-m6-note")?.innerText||"").replace(/\\s+/g," ").slice(0,80) }; })()`);
  R.overflow.teacherN10_320 = await overflowInfo(page);
  await shot(page, "teacher-n10-320x568.png");
  await viewport(page, 390, 844); await sleep(400);
  R.overflow.teacherN10_390 = await overflowInfo(page);
  await page.evaluate(`document.getElementById("fcMisconceptionMap")?.scrollIntoView({block:"start"})`); await sleep(350);
  await shot(page, "teacher-n10-map-390x844.png");
  await viewport(page, 320, 568); await sleep(300);

  // lesson landing & family landing at 320
  await goto(page, BASE + "?lesson=1", 1500); await sleep(500);
  R.overflow.lessonLanding_320 = await overflowInfo(page);
  await shot(page, "r320-lesson-landing.png");
  await goto(page, BASE + "?family=1", 1500); await sleep(500);
  R.overflow.familyLanding_320 = await overflowInfo(page);
  await shot(page, "r320-family-landing.png");
  R.errors = { consoleErrors:rec.consoleErrors, logErrors:rec.logErrors, exceptions:rec.exceptions, resp4xx:rec.responses, api:rec.apiRequests };
  fs.writeFileSync(path.join(OUT, "regress320.json"), JSON.stringify(R,null,2));
  for(const [k,v] of Object.entries(R.overflow)) console.log(k, "hOverflow", v.hOverflow, "docSW", v.docScrollW, "iw", v.iw, "offenders", v.offenderCount);
  console.log("trialDepth320", JSON.stringify(R.trialDepth320), "outcomeDepth320", JSON.stringify(R.outcomeDepth320));
  console.log("teacher320", JSON.stringify(R.teacher320));
  console.log("errors", JSON.stringify({cErr:rec.consoleErrors.length,logErr:rec.logErrors.length,exc:rec.exceptions.length,r4:rec.responses.length,api:rec.apiRequests.length}));
}catch(e){ console.error("FATAL", e.stack||e); fs.writeFileSync(path.join(OUT,"regress320.json"), JSON.stringify(R,null,2)); process.exitCode=1; }
finally{ page.close(); proc.kill(); }
