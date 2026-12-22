import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick } from "./audit_lib.mjs";

const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit5/items_map.json","utf8"));
const VPS = [[1024,768],[1024,1366],[1100,800],[1200,900],[1279,800],[1280,800],[1440,900]];
const R = { play:{}, vps:{}, footActions:{}, errSummary:{} };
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
if(!ending){ R.fatal="ending not reached"; fs.writeFileSync(path.join(OUT,"ending.json"), JSON.stringify(R,null,2)); page.close(); proc.kill("SIGKILL"); process.exit(1); }

for(const [W,H] of VPS){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await sleep(550);
  const base = await page.evaluate(`(() => {
    const q = s => document.querySelector(s);
    const rect = e => { if(!e) return null; const b=e.getBoundingClientRect(); return { l:Math.round(b.left*10)/10, r:Math.round(b.right*10)/10, t:Math.round(b.top*10)/10, b:Math.round(b.bottom*10)/10, w:Math.round(b.width*10)/10, h:Math.round(b.height*10)/10 }; };
    const cols = q(".ending-cols"), card = q(".ending-card"), overlay = q(".ending-overlay"), foot = q(".ending-foot"), main = q(".ending-main"), side = q(".ending-side");
    const cs = getComputedStyle(cols);
    const scrollables = [...overlay.querySelectorAll("*")].filter(e => { const s=getComputedStyle(e); const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1; }).map(e => ({ tag:e.tagName, cls:String(e.className).slice(0,40), scrollH:e.scrollHeight, clientH:e.clientHeight }));
    const hiddenClipped = [...overlay.querySelectorAll(".ending-col *")].filter(e => { const s=getComputedStyle(e); const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && /(hidden|clip)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2; }).map(e => ({ tag:e.tagName, cls:String(e.className).slice(0,40), scrollH:e.scrollHeight, clientH:e.clientHeight })).slice(0,10);
    // generic pairwise overlap between visible children of main and side
    const kids = col => [...col.children].filter(e => { const r=e.getBoundingClientRect(); return r.width>1 && r.height>1; }).map(e => ({ cls:String(e.className||e.tagName).slice(0,30), r:e.getBoundingClientRect() }));
    const mk = kids(main), sk = kids(side);
    const overlaps = [];
    for(const a of mk) for(const b of sk){
      const ow = Math.min(a.r.right,b.r.right) - Math.max(a.r.left,b.r.left);
      const oh = Math.min(a.r.bottom,b.r.bottom) - Math.max(a.r.top,b.r.top);
      if(ow > 1 && oh > 1) overlaps.push({ a:a.cls, b:b.cls, ow:Math.round(ow), oh:Math.round(oh), area:Math.round(ow*oh) });
    }
    const maxArea = overlaps.reduce((m,x) => Math.max(m,x.area), 0);
    const totalArea = overlaps.reduce((m,x) => m + x.area, 0);
    const mainR = main.getBoundingClientRect(), sideR = side.getBoundingClientRect();
    return {
      vp:[innerWidth,innerHeight], docSW:document.documentElement.scrollWidth,
      overlay:rect(overlay), card:rect(card), cols:rect(cols), foot:rect(foot), main:rect(main), side:rect(side),
      gap: cs.display === "flex" ? Math.round((sideR.top - mainR.bottom)*10)/10 : null,
      colsStyle: { display:cs.display, flexDir:cs.flexDirection, gap:cs.gap, overflowY:cs.overflowY, overflowX:cs.overflowX, gridCols:cs.gridTemplateColumns, gridRows:cs.gridTemplateRows, scrollbarColor:cs.scrollbarColor, scrollbarWidth:cs.scrollbarWidth, overscroll:cs.overscrollBehaviorY, scrollH:cols.scrollHeight, clientH:cols.clientHeight, scrollW:cols.scrollWidth, clientW:cols.clientWidth },
      colStyles: [main,side].map(c => { const s=getComputedStyle(c); const b=c.getBoundingClientRect(); return { cls:c.className, overflowY:s.overflowY, flex:s.flex, height:Math.round(b.height*10)/10, scrollH:c.scrollHeight, clientH:c.clientHeight }; }),
      pathList: (() => { const p=q(".ending-overlay .path-list"); if(!p) return null; const s=getComputedStyle(p); return { overflowY:s.overflowY, maxH:s.maxHeight, scrollH:p.scrollHeight, clientH:p.clientHeight }; })(),
      scrollables, hiddenClipped,
      overlap: { pairs: overlaps.length, maxArea, totalArea, sample: overlaps.slice(0,5) },
      footButtons: [...foot.querySelectorAll("button")].map(b => { const r=b.getBoundingClientRect(); const hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2); return { id:b.id||b.dataset.poster||b.className, text:b.innerText.trim().replace(/\\s+/g," ").slice(0,20), rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], visible:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth, hit: !!(hit && (hit===b||b.contains(hit)||hit.contains(b))) }; }),
      hOverflow: document.documentElement.scrollWidth > innerWidth + 1
    };
  })()`);
  await page.evaluate(`document.querySelector(".ending-cols").scrollTop = 0`);
  await sleep(300);
  await shot(page, `ending-${tag}-top.png`);
  await page.evaluate(`(() => { const c=document.querySelector(".ending-cols"); c.scrollTop = c.scrollHeight; })()`);
  await sleep(400);
  const bottom = await page.evaluate(`(() => {
    const c=document.querySelector(".ending-cols"); const cr=c.getBoundingClientRect(); const f=document.querySelector(".ending-foot").getBoundingClientRect();
    const cols=[...document.querySelectorAll(".ending-col")].map(col => { const ch=[...col.children]; const last=ch[ch.length-1]; const lr=last?last.getBoundingClientRect():null; return { cls:col.className, lastBottom: lr?Math.round(lr.bottom):null, lastVisible: lr ? (lr.bottom <= cr.bottom + 2 && lr.bottom > cr.top) : null }; });
    return { scrollTop: Math.round(c.scrollTop), maxScroll: Math.round(c.scrollHeight - c.clientHeight), cols:[Math.round(cr.top),Math.round(cr.bottom)], foot:[Math.round(f.top),Math.round(f.bottom)], colsLast: cols, footButtonsHit: [...document.querySelectorAll(".ending-foot button")].map(b => { const x=b.getBoundingClientRect(); const hit=document.elementFromPoint(x.left+x.width/2, x.top+x.height/2); return { id:b.id||b.dataset.poster, hit: !!(hit && (hit===b||b.contains(hit)||hit.contains(b))), visible: x.top>=0 && x.bottom<=innerHeight }; }) };
  })()`);
  await shot(page, `ending-${tag}-bottom.png`);
  if(W === 1024 && H === 768){
    await page.send("Page.captureScreenshot", { format:"png", clip: { x: 0, y: 300, width: 1024, height: 380, scale: 1 } }).then(r => fs.writeFileSync(path.join(SHOTS, "ending-1024x768-mid-crop.png"), Buffer.from(r.data,"base64")));
  }
  R.vps[tag] = { base, bottom };
  await page.evaluate(`document.querySelector(".ending-cols").scrollTop = 0`);
  await sleep(150);
}

// ending coach drawer Esc focus return (mouse + keyboard)
await viewport(page, 1280, 800); await sleep(400);
resetRec(rec);
await realClick(page, "#coachBtn", { wait: 750 });
const coachOpen = await page.evaluate(`({ drawer: [...document.querySelectorAll(".drawer")].map(d => d.querySelector("h2")?.innerText), hasCoach: !!document.getElementById("coachBody"), activeId: document.activeElement?.id })`);
const esc = async () => {
  await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
  await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
  await sleep(450);
};
await esc();
const afterEscMouse = await page.evaluate(`({ drawer: !!document.querySelector(".drawer"), ending: !!document.querySelector(".ending-overlay"), activeId: document.activeElement?.id, activeText: (document.activeElement?.innerText||"").trim().slice(0,20) })`);
// keyboard Enter on coachBtn now that it should be focused
await page.send("Input.dispatchKeyEvent", { type:"keyDown", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13, text:"\r", unmodifiedText:"\r" });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13 });
await sleep(700);
const coachOpenKb = await page.evaluate(`({ drawer: !!document.querySelector(".drawer"), title: document.querySelector(".drawer h2")?.innerText, activeId: document.activeElement?.id })`);
await esc();
const afterEscKb = await page.evaluate(`({ drawer: !!document.querySelector(".drawer"), ending: !!document.querySelector(".ending-overlay"), activeId: document.activeElement?.id, activeText: (document.activeElement?.innerText||"").trim().slice(0,20) })`);
await realClick(page, "#homeBtn", { wait: 900 });
const homeAfter = await page.evaluate(`({ home: !!document.querySelector(".home"), ending: !!document.querySelector(".ending-overlay"), url: location.href })`);
R.footActions = { coachOpen, afterEscMouse, coachOpenKb, afterEscKb, homeAfter, err: { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length } };
R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "ending.json"), JSON.stringify(R, null, 2));
for(const [tag,v] of Object.entries(R.vps)){
  const b=v.base;
  console.log("====", tag, JSON.stringify({ vp:b.vp, cols:b.cols, gap:b.gap, colsStyle:{display:b.colsStyle.display,flexDir:b.colsStyle.flexDir,gap:b.colsStyle.gap,overflowY:b.colsStyle.overflowY,scrollH:b.colsStyle.scrollH,clientH:b.colsStyle.clientH,scrollbarColor:b.colsStyle.scrollbarColor,scrollbarWidth:b.colsStyle.scrollbarWidth}, colStyles:b.colStyles, scrollables:b.scrollables, hiddenClipped:b.hiddenClipped, overlap:b.overlap, foot:b.foot, footButtons:{allVisible:b.footButtons.every(x=>x.visible), allHit:b.footButtons.every(x=>x.hit), n:b.footButtons.length}, hOverflow:b.hOverflow, bottom:{scrollTop:v.bottom.scrollTop,maxScroll:v.bottom.maxScroll,foot:v.bottom.foot,colsLast:v.bottom.colsLast,allHit:v.bottom.footButtonsHit.every(x=>x.hit&&x.visible)} }));
}
console.log("FOOT", JSON.stringify(R.footActions));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
