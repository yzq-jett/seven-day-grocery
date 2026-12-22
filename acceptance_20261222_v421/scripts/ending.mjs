import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, overflowInfo } from "./audit_lib.mjs";

const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit4/items_map.json","utf8"));
const R = { vps: {}, errors: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, 1024, 768);
await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
await goto(page, BASE, 1800);
await waitFor(page, `!!document.querySelector(".home-primary")`, 8000);
await sleep(400);
await realClick(page, ".home-primary", { wait: 500 });
await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(220);
await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(300);
await realClick(page, "#trialGo", { wait: 700 });
await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 5000);

async function state(){
  return await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); return { save:S?{day:S.day,cur:S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth}:null}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
let steps=0, judged=0, ending=false, fallbacks=0;
while(steps++ < 420){
  const st = await state();
  if(st.hasEnding){ ending=true; break; }
  if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(420); continue; }
  if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(160); continue; }
  if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(140); continue; }
  if(st.hasBasis){
    const mapped = ITEMS[st.name] || null;
    const truth = (st.save&&st.save.cur?st.save.cur.truth:null) || (mapped?mapped.truth:null);
    const basis = mapped&&mapped.bases?mapped.bases[0]:"mold";
    const action = truth==="safe"?"sell":truth==="microbe"?"process":"discard";
    const ok = await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
    if(!ok){ fallbacks++; await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`); }
    judged++; await sleep(120); continue;
  }
  await sleep(180);
}
R.play = { ending, steps, judged, fallbacks };
await sleep(5600);
if(!ending){ R.fatal = "ending not reached"; fs.writeFileSync(path.join(OUT,"ending.json"), JSON.stringify(R,null,2)); page.close(); proc.kill("SIGKILL"); process.exit(1); }

for(const [W,H] of [[1024,768],[1024,1366],[1280,800],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await sleep(600);
  const base = await page.evaluate(`(() => {
    const q = s => document.querySelector(s);
    const rect = e => { if(!e) return null; const b=e.getBoundingClientRect(); return { l:Math.round(b.left*10)/10, r:Math.round(b.right*10)/10, t:Math.round(b.top*10)/10, b:Math.round(b.bottom*10)/10, w:Math.round(b.width*10)/10, h:Math.round(b.height*10)/10 }; };
    const cols = q(".ending-cols"), card = q(".ending-card"), overlay = q(".ending-overlay"), foot = q(".ending-foot");
    const cs = getComputedStyle(cols), ccs = getComputedStyle(card);
    const scrollables = [...overlay.querySelectorAll("*")].filter(e => { const s=getComputedStyle(e); const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1; }).map(e => ({ tag:e.tagName, cls:String(e.className).slice(0,40), id:e.id, scrollH:e.scrollHeight, clientH:e.clientHeight }));
    const hiddenClipped = [...overlay.querySelectorAll(".ending-col *")].filter(e => { const s=getComputedStyle(e); const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && /(hidden|clip)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2; }).map(e => ({ tag:e.tagName, cls:String(e.className).slice(0,40), id:e.id, scrollH:e.scrollHeight, clientH:e.clientHeight })).slice(0,10);
    return {
      vp:[innerWidth,innerHeight], docSW:document.documentElement.scrollWidth,
      overlay: rect(overlay), card: rect(card), cols: rect(cols), foot: rect(foot),
      colsStyle: { display:cs.display, overflowY:cs.overflowY, overflowX:cs.overflowX, gridCols:cs.gridTemplateColumns, gridRows:cs.gridTemplateRows, scrollbarColor:cs.scrollbarColor, scrollbarWidth:cs.scrollbarWidth, overscroll:cs.overscrollBehaviorY, paddingRight:cs.paddingRight, scrollH:cols.scrollHeight, clientH:cols.clientHeight, scrollW:cols.scrollWidth, clientW:cols.clientWidth, scrollTop:cols.scrollTop },
      cardStyle: { overflow:ccs.overflow, display:ccs.display, flexDir:ccs.flexDirection },
      footStyle: { position:getComputedStyle(foot).position, flex:getComputedStyle(foot).flex },
      colRects: [...overlay.querySelectorAll(".ending-col")].map(c => { const s=getComputedStyle(c); return { cls:c.className, rect:rect(c), overflowY:s.overflowY, height:s.height, scrollH:c.scrollHeight, clientH:c.clientHeight, lastChildBottom: (() => { const ch=[...c.children]; const last=ch[ch.length-1]; return last?Math.round(last.getBoundingClientRect().bottom):null; })(), childCount:c.children.length }; }),
      pathList: (() => { const p=q(".ending-overlay .path-list"); if(!p) return null; const s=getComputedStyle(p); return { overflowY:s.overflowY, maxH:s.maxHeight, scrollH:p.scrollHeight, clientH:p.clientHeight }; })(),
      scrollables, hiddenClipped,
      footButtons: [...foot.querySelectorAll("button")].map(b => { const r=b.getBoundingClientRect(); const hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2); return { id:b.id||b.dataset.poster||b.className, text:b.innerText.trim().replace(/\\s+/g," ").slice(0,24), rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], visible:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth, hit: !!(hit && (hit===b||b.contains(hit)||hit.contains(b))) }; }),
      hOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      textLen: overlay.innerText.length,
      overlap: (() => {
        const main = q(".ending-main"), side = q(".ending-side"); if(!main || !side) return null;
        const mKids = [...main.children].map(e => e.getBoundingClientRect()).filter(r => r.height > 0);
        const sKids = [...side.children].map(e => e.getBoundingClientRect()).filter(r => r.height > 0);
        const maxMainChildBottom = mKids.length ? Math.max(...mKids.map(r => r.bottom)) : 0;
        const minSideChildTop = sKids.length ? Math.min(...sKids.map(r => r.top)) : 0;
        return { colsDisplay: getComputedStyle(cols).display, maxMainChildBottom: Math.round(maxMainChildBottom), minSideChildTop: Math.round(minSideChildTop), childOverlapPx: Math.round(Math.max(0, maxMainChildBottom - minSideChildTop)), mainScrollOverflow: main.scrollHeight - main.clientHeight, sideScrollOverflow: side.scrollHeight - side.clientHeight };
      })()
    };
  })()`);
  await page.evaluate(`document.querySelector(".ending-cols").scrollTop = 0`);
  await sleep(350);
  await shot(page, `ending-${tag}-top.png`);
  // scrollbar crop at mid scroll
  await page.evaluate(`(() => { const c=document.querySelector(".ending-cols"); c.scrollTop = Math.min(c.scrollHeight - c.clientHeight, 160); })()`);
  await sleep(350);
  const mid = await page.evaluate(`(() => { const c=document.querySelector(".ending-cols"); const r=c.getBoundingClientRect(); const f=document.querySelector(".ending-foot").getBoundingClientRect(); return { scrollTop: Math.round(c.scrollTop), cols: [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], foot: [Math.round(f.top),Math.round(f.bottom)], footButtons: [...document.querySelectorAll(".ending-foot button")].map(b => { const x=b.getBoundingClientRect(); return [b.id||b.dataset.poster, Math.round(x.top), Math.round(x.bottom)]; }) }; })()`);
  await page.send("Page.captureScreenshot", { format:"png", clip: { x: base.cols.r - 18, y: base.cols.t, width: 18, height: Math.min(base.cols.h, 300), scale: 3 } }).then(r => fs.writeFileSync(path.join(SHOTS, `ending-${tag}-scrollbar-crop.png`), Buffer.from(r.data,"base64")));
  // scroll to bottom
  await page.evaluate(`(() => { const c=document.querySelector(".ending-cols"); c.scrollTop = c.scrollHeight; })()`);
  await sleep(450);
  const bottom = await page.evaluate(`(() => {
    const c=document.querySelector(".ending-cols"); const cr=c.getBoundingClientRect(); const f=document.querySelector(".ending-foot").getBoundingClientRect();
    const cols=[...document.querySelectorAll(".ending-col")].map(col => { const ch=[...col.children]; const last=ch[ch.length-1]; const lr=last?last.getBoundingClientRect():null; return { cls:col.className, lastBottom: lr?Math.round(lr.bottom):null, lastVisible: lr ? (lr.bottom <= cr.bottom + 2 && lr.bottom > cr.top) : null, colBottom: Math.round(col.getBoundingClientRect().bottom), colTop: Math.round(col.getBoundingClientRect().top) }; });
    return { scrollTop: Math.round(c.scrollTop), maxScroll: Math.round(c.scrollHeight - c.clientHeight), cols:[Math.round(cr.top),Math.round(cr.bottom)], foot:[Math.round(f.top),Math.round(f.bottom)], cols, footButtonsHit: [...document.querySelectorAll(".ending-foot button")].map(b => { const x=b.getBoundingClientRect(); const hit=document.elementFromPoint(x.left+x.width/2, x.top+x.height/2); return { id:b.id||b.dataset.poster, hit: !!(hit && (hit===b||b.contains(hit)||hit.contains(b))), visible: x.top>=0 && x.bottom<=innerHeight }; }) };
  })()`);
  await shot(page, `ending-${tag}-bottom.png`);
  R.vps[tag] = { base, mid, bottom };
  // reset scroll for next viewport
  await page.evaluate(`document.querySelector(".ending-cols").scrollTop = 0`);
  await sleep(200);
}

// foot button functional: coach drawer then home
await viewport(page, 1440, 900); await sleep(400);
resetRec(rec);
await realClick(page, "#coachBtn", { wait: 700 });
const coach = await page.evaluate(`({ drawer: [...document.querySelectorAll(".drawer")].map(d => d.querySelector("h2")?.innerText), hasCoach: !!document.getElementById("coachBody") })`);
await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await sleep(450);
const afterEsc = await page.evaluate(`({ drawer: !!document.querySelector(".drawer"), ending: !!document.querySelector(".ending-overlay"), activeId: document.activeElement?.id })`);
await realClick(page, "#homeBtn", { wait: 900 });
const homeAfter = await page.evaluate(`({ home: !!document.querySelector(".home"), ending: !!document.querySelector(".ending-overlay"), url: location.href })`);
R.footActions = { coach, afterEsc, homeAfter, err: { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length } };
R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "ending.json"), JSON.stringify(R, null, 2));
for(const [tag,v] of Object.entries(R.vps)){
  const b=v.base;
  console.log("====", tag, JSON.stringify({ vp:b.vp, cols:b.cols, colsStyle:{display:b.colsStyle.display,overflowY:b.colsStyle.overflowY,scrollH:b.colsStyle.scrollH,clientH:b.colsStyle.clientH}, foot:b.foot, colRects:b.colRects, scrollables:b.scrollables, hiddenClipped:b.hiddenClipped, overlap:b.overlap, hOverflow:b.hOverflow, bottom:{scrollTop:v.bottom.scrollTop,maxScroll:v.bottom.maxScroll,cols:v.bottom.cols,foot:v.bottom.foot,footButtonsHit:v.bottom.footButtonsHit.map(x=>[x.id,x.hit,x.visible])} }));
}
console.log("FOOT", JSON.stringify(R.footActions));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
