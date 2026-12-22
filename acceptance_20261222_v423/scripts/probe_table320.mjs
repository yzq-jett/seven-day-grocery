import fs from "node:fs";
import path from "node:path";
import { launch, connect, setup, viewport, goto, clearStorage, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
function b64url(obj){ return Buffer.from(JSON.stringify(obj), "utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function decode(r){ const b=r.slice(4).replace(/-/g,"+").replace(/_/g,"/"); return JSON.parse(Buffer.from(b,"base64").toString("utf8")); }
const ALPH="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function code(i){ let s="",x=i; for(let k=0;k<4;k++){ s=ALPH[x%ALPH.length]+s; x=Math.floor(x/ALPH.length); } return "K-"+s; }
const baseOld = decode(OLD[0]);
const OLD10 = Array.from({length:10}, (_,i) => { const p=JSON.parse(JSON.stringify(baseOld)); p.aid=`fcl_20261222_v423t320_${String(i).padStart(2,"0")}`; p.id=code(600+i); delete p.game.m6s; delete p.game.m6w; return "FC1-"+b64url(p); });
const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page);
try{
  await viewport(page, 320, 568);
  await goto(page, BASE + "?lesson=result", 1600); await clearStorage(page); await goto(page, BASE + "?lesson=result", 1600);
  await waitFor(page, `!!document.getElementById("fcReport")`, 8000); await sleep(400);
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(OLD10.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("fcImportCheck").click(); })()`); await sleep(600);
  await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(800);
  const info = await page.evaluate(`(() => {
    const vw=innerWidth;
    const secDetail=[...document.querySelectorAll("section.fc-section")].map(sec=>{ const sr=sec.getBoundingClientRect(); const kids=[...sec.querySelectorAll("*")].filter(e=>{const r=e.getBoundingClientRect(); const st=getComputedStyle(e); return st.display!=="none" && r.width>1 && r.right>sr.right+1;}).map(e=>{const r=e.getBoundingClientRect(); return {tag:e.tagName, cls:String(e.className).slice(0,40), left:Math.round(r.left), right:Math.round(r.right), w:Math.round(r.width), text:(e.childElementCount===0?(e.textContent||"").trim().slice(0,30):"")};}).slice(0,12); return { head:(sec.querySelector("h2,h3")?.innerText||"").replace(/\\s+/g," ").slice(0,40), sw:sec.scrollWidth, cw:sec.clientWidth, kids }; });
    const secs=[...document.querySelectorAll(".fc-result-page main > *, .fc-result-main > *, #fcReport > *")].map(e=>{ const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return { tag:e.tagName, id:e.id||"", cls:String(e.className).slice(0,50), w:Math.round(r.width), left:Math.round(r.left), right:Math.round(r.right), sw:e.scrollWidth, cw:e.clientWidth, ox:s.overflowX, minW:s.minWidth }; });
    const tables=[...document.querySelectorAll("#fcReport table")].map(t=>{ const r=t.getBoundingClientRect(); const par=t.parentElement; const ps=getComputedStyle(par); return { cls:String(t.className), w:Math.round(r.width), right:Math.round(r.right), parent:par.tagName+"."+String(par.className).slice(0,40), parentW:Math.round(par.getBoundingClientRect().width), parentOX:ps.overflowX, parentSW:par.scrollWidth, parentCW:par.clientWidth }; });
    const wide=[...document.querySelectorAll(".fc-result-page *")].filter(e=>{ const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return s.display!=="none" && r.width>1 && r.right>innerWidth-1 && !e.closest(".fc-table-wrap") && e.tagName!=="BODY" && e.tagName!=="HTML"; }).map(e=>{ const r=e.getBoundingClientRect(); return { tag:e.tagName, cls:String(e.className).slice(0,40), w:Math.round(r.width), left:Math.round(r.left), right:Math.round(r.right), text:(e.childElementCount===0?(e.textContent||"").trim().slice(0,24):"") }; }).slice(0,25);
    return { vw, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, secDetail, secs, tables, wide };
  })()`);
  fs.writeFileSync(path.join(OUT,"probe-table320.json"), JSON.stringify(info,null,2));
  console.log(JSON.stringify(info,null,1).slice(0,6500));
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
