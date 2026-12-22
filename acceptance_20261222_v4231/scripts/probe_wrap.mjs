import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, setup, viewport, goto, clearStorage, shot, waitFor } from "/tmp/audit8/audit_lib.mjs";
const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
function enc(o){ return "FC1-" + Buffer.from(JSON.stringify(o),"utf8").toString("base64url"); }
function dec(s){ return JSON.parse(Buffer.from(s.slice(4),"base64url").toString("utf8")); }
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const list=[]; for(let i=0;i<10;i++){ const p=dec(OLD[i%OLD.length]); p.aid=`g1audit_${String(i).padStart(2,"0")}`; p.id="K-"+alphabet[Math.floor(i/30)%30]+alphabet[(i*7+3)%30]+alphabet[(i*11+5)%30]+alphabet[(i*13+7)%30]; p.d="2026-12-22"; list.push(enc(p)); }
const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page);
try{
  await viewport(page, 320, 568);
  await goto(page, BASE+"?lesson=result", 1600); await clearStorage(page); await goto(page, BASE+"?lesson=result", 2000);
  await waitFor(page, `!!document.getElementById("fcReport")`, 9000); await sleep(400);
  await page.evaluate(`(() => { const t=document.getElementById("fcImportText"); t.value=${JSON.stringify(list.join("\n"))}; t.dispatchEvent(new Event("input",{bubbles:true})); })()`);
  await page.evaluate(`document.getElementById("fcImportCheck")?.click()`); await sleep(600);
  await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(900);
  await page.evaluate(`document.querySelector(".fc-two-col").scrollIntoView({block:"start"})`); await sleep(400);
  const info1 = await page.evaluate(`(() => { const ws=[...document.querySelectorAll(".fc-two-col .fc-table-wrap")]; return ws.map((w,i)=>{const r=w.getBoundingClientRect(); return {i, cls:w.className, sw:w.scrollWidth, cw:w.clientWidth, ox:getComputedStyle(w).overflowX, sl:w.scrollLeft, x:Math.round(r.x), right:Math.round(r.right), y:Math.round(r.y), h:Math.round(r.height), hidden: w.offsetParent===null};}); })()`);
  console.log("wraps", JSON.stringify(info1));
  const idx = info1.findIndex(w=>!w.hidden && w.sw>w.cw);
  await page.evaluate(`(() => { const w=[...document.querySelectorAll(".fc-two-col .fc-table-wrap")][${idx}]; w.scrollLeft = 99999; })()`); await sleep(800);
  const info2 = await page.evaluate(`(() => { const w=[...document.querySelectorAll(".fc-two-col .fc-table-wrap")][${idx}]; const r=w.getBoundingClientRect(); const t=w.querySelector("table"); const tr=t?t.getBoundingClientRect():null; return {sl:w.scrollLeft, max:w.scrollWidth-w.clientWidth, docSW:document.documentElement.scrollWidth, iw:innerWidth, wrapRight:Math.round(r.right), tableRight:tr?Math.round(tr.right):null, tableLeft:tr?Math.round(tr.left):null}; })()`);
  console.log("after scroll", JSON.stringify(info2));
  await shot(page, "g1-n10-320x568-wrapscrolled.png");
  await page.evaluate(`window.scrollBy(0, 260)`); await sleep(300); await shot(page, "g1-n10-320x568-wrapscrolled-b.png");
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
