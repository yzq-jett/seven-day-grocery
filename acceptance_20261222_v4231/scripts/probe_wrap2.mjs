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
  const info = await page.evaluate(`(() => {
    const two=document.querySelector(".fc-two-col");
    return [...two.querySelectorAll(".fc-table-wrap")].map((w,i)=>{ const r=w.getBoundingClientRect(); const d=w.closest("details"); const tbl=w.querySelector("table"); const tr=tbl?tbl.getBoundingClientRect():null; return {i, sw:w.scrollWidth, cw:w.clientWidth, sl:w.scrollLeft, x:Math.round(r.x), right:Math.round(r.right), y:Math.round(r.y), h:Math.round(r.height), tblW:tr?Math.round(tr.width):null, inDetails:!!d, detailsOpen:d?d.open:null, cap:(tbl?.querySelector("caption")?.innerText||"").slice(0,20), prevText:(w.parentElement?.previousElementSibling?.innerText||"").slice(0,20)}; });
  })()`);
  console.log("wraps", JSON.stringify(info));
  const vis = info.find(w=>w.cw>0 && w.sw>w.cw && w.h>0 && !w.inDetails) || info.find(w=>w.cw>0 && w.sw>w.cw);
  await page.evaluate(`(() => { const w=[...document.querySelector(".fc-two-col").querySelectorAll(".fc-table-wrap")][${vis.i}]; w.scrollLeft=99999; })()`); await sleep(700);
  const st = await page.evaluate(`(() => { const two=document.querySelector(".fc-two-col"); const w=[...two.querySelectorAll(".fc-table-wrap")][${vis.i}]; const r=w.getBoundingClientRect(); const tr=w.querySelector("table").getBoundingClientRect(); return {sl:w.scrollLeft, max:w.scrollWidth-w.clientWidth, docSW:document.documentElement.scrollWidth, iw:innerWidth, dw:document.documentElement.clientWidth, wrap:[Math.round(r.left),Math.round(r.right)], tbl:[Math.round(tr.left),Math.round(tr.right)]}; })()`);
  console.log("scrolled", JSON.stringify(st));
  fs.writeFileSync(path.join(OUT,"probe-wrap.json"), JSON.stringify({wraps:info, scrolled:st}, null, 2));
  await shot(page, "g1-n10-320x568-table-scrolled.png");
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
