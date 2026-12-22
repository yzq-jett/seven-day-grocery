import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, setup, viewport, goto, clearStorage, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
function b64url(obj){ return Buffer.from(JSON.stringify(obj), "utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function decode(r){ const b=r.slice(4).replace(/-/g,"+").replace(/_/g,"/"); return JSON.parse(Buffer.from(b,"base64").toString("utf8")); }
const ALPH="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function code(i){ let s="",x=i; for(let k=0;k<4;k++){ s=ALPH[x%ALPH.length]+s; x=Math.floor(x/ALPH.length); } return "K-"+s; }
const baseOld = decode(OLD[0]);
const OLD10 = Array.from({length:10}, (_,i) => { const p=JSON.parse(JSON.stringify(baseOld)); p.aid=`fcl_20261222_v423p320_${String(i).padStart(2,"0")}`; p.id=code(500+i); delete p.game.m6s; delete p.game.m6w; return "FC1-"+b64url(p); });
const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page); const rec = makeRecorder(page);
const R = { widths:{}, culprit:{} };
async function measure(){
  return await page.evaluate(`(() => {
    const vw = innerWidth;
    function inScrollX(el){ let p=el.parentElement; while(p){ const s=getComputedStyle(p); if(/(auto|scroll|hidden|clip)/.test(s.overflowX) && p!==document.body && p!==document.documentElement) return p.tagName+"."+String(p.className).slice(0,30); p=p.parentElement; } return null; }
    const els=[...document.querySelectorAll("body *")].filter(e=>{ const s=getComputedStyle(e); if(s.display==="none"||s.visibility==="hidden") return false; const r=e.getBoundingClientRect(); return r.width>1&&r.height>1; });
    const wide=els.filter(e=>e.getBoundingClientRect().right>vw+1).map(e=>{ const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return { tag:e.tagName, id:e.id||"", cls:String(e.className||"").slice(0,44), left:Math.round(r.left), right:Math.round(r.right), w:Math.round(r.width), scrollAncestor:inScrollX(e), ws:s.whiteSpace, pos:s.position, minW:s.minWidth, text:(e.childElementCount===0?(e.textContent||"").trim().slice(0,30):"") }; });
    const top=wide.filter(x=>!x.scrollAncestor).sort((a,b)=>b.right-a.right).slice(0,20);
    return { vw, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, bodySW:document.body.scrollWidth, wideCount:wide.length, top, scrollWrappers: els.filter(e=>{const s=getComputedStyle(e);return /(auto|scroll)/.test(s.overflowX)&&e.scrollWidth>e.clientWidth+1;}).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,40),sw:e.scrollWidth,cw:e.clientWidth})) };
  })()`);
}
try{
  await viewport(page, 320, 568);
  await goto(page, BASE + "?lesson=result", 1600); await clearStorage(page); await goto(page, BASE + "?lesson=result", 1600);
  await waitFor(page, `!!document.getElementById("fcReport")`, 8000); await sleep(500);
  R.widths.n0 = await measure();
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(OLD10.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("fcImportCheck").click(); })()`); await sleep(600);
  await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(800);
  R.widths.n10 = await measure();
  for(const w of [320,340,360,375,390]){
    await viewport(page, w, 700); await sleep(400);
    R.widths["w"+w] = await page.evaluate(`({ innerW:innerWidth, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, bodySW:document.body.scrollWidth })`);
  }
  R.err = { cErr:rec.consoleErrors.length, logErr:rec.logErrors.length, exc:rec.exceptions.length, r4:rec.responses.length, api:rec.apiRequests.length };
  fs.writeFileSync(path.join(OUT, "probe-teacher320.json"), JSON.stringify(R,null,2));
  console.log(JSON.stringify(R,null,1).slice(0,7000));
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
