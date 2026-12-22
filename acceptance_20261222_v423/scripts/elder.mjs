import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, printToPDF } from "/tmp/audit7/audit_lib.mjs";

const saveData = JSON.parse(fs.readFileSync(path.join(OUT, "ledger-save.json"), "utf8"));
const R = { kb: {}, views390: {}, ledgerEmpty: {}, ledgerData: {}, magnet: {}, layouts: {}, errSummary: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, 390, 844);

const enter = async () => {
  await page.send("Input.dispatchKeyEvent", { type:"keyDown", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13, text:"\r", unmodifiedText:"\r" });
  await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13 });
  await sleep(300);
};
const tab = async (shift = false) => {
  const mods = shift ? 8 : 0;
  await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Tab", code:"Tab", windowsVirtualKeyCode:9, nativeVirtualKeyCode:9, modifiers:mods });
  await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Tab", code:"Tab", windowsVirtualKeyCode:9, nativeVirtualKeyCode:9, modifiers:mods });
  await sleep(130);
};
const active = async () => await page.evaluate(`(() => { const e=document.activeElement; return { tag:e?.tagName, id:e?.id||"", cls:String(e?.className||"").slice(0,40), b:e?.dataset?.b||"", a:e?.dataset?.a||"", text:(e?.innerText||"").trim().replace(/\\s+/g," ").slice(0,24), focusVisible: e?.matches ? e.matches(":focus-visible") : false }; })()`);

async function metrics(){
  return await page.evaluate(`(() => {
    const root = document.getElementById("elderApp");
    if(!root) return null;
    const vis = e => { const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width>0 && r.height>0 && cs.display!=="none" && cs.visibility!=="hidden"; };
    const parse = c => { const m=(c||"").match(/rgba?\\(([^)]+)\\)/); if(!m) return null; const p=m[1].split(/[,\\s/]+/).filter(Boolean).map(Number); return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}; };
    const comp = (fg,bg) => { const a=fg.a; return { r: fg.r*a+bg.r*(1-a), g: fg.g*a+bg.g*(1-a), b: fg.b*a+bg.b*(1-a), a:1 }; };
    const lum = c => { const f=v => { v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); };
    const ratio = (a,b) => { const l1=lum(a), l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); };
    const bgOf = el => { const chain=[]; let n=el; while(n && n.nodeType===1){ chain.push(n); n=n.parentElement; } let bg={r:255,g:255,b:255,a:1}; for(const a of chain.reverse()){ const c=parse(getComputedStyle(a).backgroundColor); if(c && c.a>0) bg=comp(c,bg); } return bg; };
    const textEls = [...root.querySelectorAll("*")].filter(e => {
      if(!vis(e) || e.closest(".el-sr") || e.classList.contains("el-sr")) return false;
      return [...e.childNodes].some(n => n.nodeType===3 && n.textContent.trim().length>0);
    });
    const fonts = textEls.map(e => { const cs=getComputedStyle(e); return { tag:e.tagName, cls:String(e.className).slice(0,30), id:e.id, text:e.innerText.trim().replace(/\\s+/g," ").slice(0,24), size:parseFloat(cs.fontSize), weight:cs.fontWeight }; });
    const minFont = fonts.reduce((m,x)=>Math.min(m,x.size), 999);
    const smallFonts = fonts.filter(x => x.size < 18);
    const targs = [...root.querySelectorAll("button, a[href], [role=button], input, select, textarea, [tabindex='0']")].filter(vis).map(e => { const r=e.getBoundingClientRect(); return { tag:e.tagName, id:e.id, cls:String(e.className).slice(0,30), text:(e.innerText||e.getAttribute("aria-label")||"").trim().replace(/\\s+/g," ").slice(0,24), w:Math.round(r.width*10)/10, h:Math.round(r.height*10)/10 }; });
    const smallTargets = targs.filter(t => t.w < 56 || t.h < 56);
    const contrasts = textEls.map(e => { const cs=getComputedStyle(e); const fg0=parse(cs.color)||{r:0,g:0,b:0,a:1}; const bg=bgOf(e); const fg=comp(fg0,bg); const size=parseFloat(cs.fontSize); const weight=parseInt(cs.fontWeight)||400; const large = size>=24 || (size>=18.66 && weight>=700); const cr=ratio(fg,bg); return { tag:e.tagName, cls:String(e.className).slice(0,30), id:e.id, text:e.innerText.trim().replace(/\\s+/g," ").slice(0,24), size, weight, cr:Math.round(cr*100)/100, large, pass: cr >= (large?3:4.5), color:cs.color, bg:"rgb("+Math.round(bg.r)+","+Math.round(bg.g)+","+Math.round(bg.b)+")" }; });
    const minC = contrasts.reduce((m,x)=>x.cr<m.cr?x:m, contrasts[0]||{cr:99});
    const lowContrast = contrasts.filter(x => !x.pass);
    const anim = [];
    for(const e of [root, ...root.querySelectorAll("*")]){ const cs=getComputedStyle(e); const ad=cs.animationDuration.split(",").map(s=>parseFloat(s)*(s.includes("ms")?0.001:1)); const td=cs.transitionDuration.split(",").map(s=>parseFloat(s)*(s.includes("ms")?0.001:1)); const am=Math.max(0,...ad), tm=Math.max(0,...td); if((cs.animationName && cs.animationName!=="none" && am>0.001) || tm>0.001) anim.push({tag:e.tagName, cls:String(e.className).slice(0,30), an:cs.animationName, ad:cs.animationDuration, td:cs.transitionDuration}); }
    const wa = document.getAnimations ? document.getAnimations().length : null;
    const overflowers = [...root.querySelectorAll("*")].filter(e => { const cs=getComputedStyle(e); if(cs.display==="none" || cs.visibility==="hidden" || e.closest(".el-sr")) return false; const b=e.getBoundingClientRect(); return b.width>1 && b.height>1 && (b.right > innerWidth + 1 || b.left < -1); }).map(e => ({tag:e.tagName,id:e.id,cls:String(e.className).slice(0,30),l:Math.round(e.getBoundingClientRect().left),r:Math.round(e.getBoundingClientRect().right)})).slice(0,8);
    const rootCS=getComputedStyle(root);
    return {
      view: root.dataset.view, title: document.title, h1: root.querySelector(".el-title, h1")?.innerText.replace(/\\s+/g," ").trim(),
      bodyFont: rootCS.fontSize, bodyText: root.innerText.replace(/\\s+/g," ").trim().slice(0,900),
      fonts: { count: fonts.length, min: minFont, small: smallFonts.slice(0,8), smallCount: smallFonts.length },
      targets: { count: targs.length, minW: targs.length?Math.min(...targs.map(t=>t.w)):null, minH: targs.length?Math.min(...targs.map(t=>t.h)):null, list: targs, small: smallTargets },
      contrast: { count: contrasts.length, min: minC.cr, minEl: minC.text, minCls: minC.cls, minColor: minC.color, minBg: minC.bg, minSize: minC.size, low: lowContrast.slice(0,8), lowCount: lowContrast.length },
      anim: { offenders: anim.slice(0,6), count: anim.length, webAnimations: wa, rootAnim: rootCS.animationName, rootTrans: rootCS.transitionDuration, scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior },
      overflow: { iw: innerWidth, docSW: document.documentElement.scrollWidth, hOverflowDoc: document.documentElement.scrollWidth > innerWidth + 1, rootSW: root.scrollWidth, rootCW: root.clientWidth, rootSH: root.scrollHeight, rootCH: root.clientHeight, hOverflowRoot: root.scrollWidth > root.clientWidth + 1, overflowers },
      focus: document.activeElement?.id || document.activeElement?.tagName,
      buttons: targs.map(t => ({ id:t.id, cls:t.cls, text:t.text }))
    };
  })()`);
}

// ---------- keyboard flow at 390 ----------
await goto(page, BASE, 1300); await clearStorage(page); resetRec(rec);
await goto(page, BASE + "?elder=1", 1800);
await waitFor(page, `!!document.getElementById("elderApp")`, 8000);
await sleep(400);
const e0 = await metrics();
await shot(page, "elder-E0-390x844.png");
const kb = { startFocus: await active(), steps: [] };
let a = await active();
kb.steps.push({ act: "E0 initial focus", ...a });
await tab();
a = await active(); kb.steps.push({ act: "Tab", ...a });
await enter();
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E1"`, 4000);
await sleep(350);
const e1 = await metrics();
await shot(page, "elder-E1-390x844.png");
kb.steps.push({ act: "Enter on E0", view: e1.view, focus: await active() });
// Tab to touch option
let tabSeq = [];
for(let i=0;i<12;i++){
  await tab(); a = await active(); tabSeq.push(`${a.id||a.cls}|${a.b||a.a||""}`);
  if(a.b === "touch") break;
}
kb.steps.push({ act: "Tab to touch", seq: tabSeq, active: await active() });
await enter();
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E2"`, 4000);
await sleep(350);
const e2 = await metrics();
await shot(page, "elder-E2-390x844.png");
kb.steps.push({ act: "Enter on touch", view: e2.view, focus: await active() });
// Tab to sell action
tabSeq = [];
for(let i=0;i<16;i++){
  await tab(); a = await active(); tabSeq.push(`${a.id||a.cls}|${a.b||a.a||""}`);
  if(a.a === "sell") break;
}
kb.steps.push({ act: "Tab to sell", seq: tabSeq, active: await active() });
await enter();
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E3"`, 4000);
await sleep(350);
const e3 = await metrics();
await shot(page, "elder-E3-390x844.png");
kb.steps.push({ act: "Enter on sell", view: e3.view, focus: await active() });
// Tab to again button
tabSeq = [];
for(let i=0;i<12;i++){
  await tab(); a = await active(); tabSeq.push(`${a.id||a.cls}|${a.b||a.a||""}`);
  if(a.id === "elderAgainBtn") break;
}
kb.steps.push({ act: "Tab to again", seq: tabSeq, active: await active() });
await enter();
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E1"`, 4000);
await sleep(300);
kb.again = await page.evaluate(`({ view: document.getElementById("elderApp")?.dataset.view, focus: document.activeElement?.id, h1: document.querySelector(".el-title")?.innerText })`);
// back to E0 via keyboard on back button
await page.evaluate(`document.getElementById("elderBackTop")?.focus()`);
await sleep(120);
await enter();
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E0"`, 4000);
await sleep(300);
kb.backToE0 = await page.evaluate(`({ view: document.getElementById("elderApp")?.dataset.view, focus: document.activeElement?.id })`);
// keyboard Tab from title to elderLedgerBtn then Enter -> E4 empty
await page.evaluate(`document.getElementById("elderTitle")?.focus()`);
await sleep(100);
tabSeq = [];
for(let i=0;i<8;i++){
  await tab(); a = await active(); tabSeq.push(`${a.id||a.cls}|${a.text}`);
  if(a.id === "elderLedgerBtn") break;
}
kb.steps.push({ act: "Tab to ledger", seq: tabSeq, active: await active() });
await enter();
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E4"`, 4000);
await sleep(350);
const e4empty = await metrics();
await shot(page, "elder-E4-empty-390x844.png");
kb.ledger = { view: e4empty.view, focus: await active(), title: e4empty.h1, body: e4empty.bodyText.slice(0,260) };
R.kb = kb; R.views390 = { E0: e0, E1: e1, E2: e2, E3: e3 };

// ---------- E4 with data (via qcr_history) ----------
await goto(page, BASE, 1200); await clearStorage(page);
await page.evaluate(`localStorage.setItem("qcr_history", ${JSON.stringify(saveData.histRaw)});`);
await goto(page, BASE + "?elder=1&ledger=1", 1800);
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E4"`, 6000);
await sleep(400);
const e4data = await metrics();
await shot(page, "elder-E4-data-390x844.png");
R.ledgerData = { metrics: e4data, check: { hasX: /3\s*份/.test(e4data.bodyText), hasY: /1\.5/.test(e4data.bodyText), hasZ: /3\.8/.test(e4data.bodyText), hasRecent: /最近一局/.test(e4data.bodyText) || /本局/.test(e4data.bodyText), body: e4data.bodyText.slice(0,500) } };

// ---------- magnet + A5 print ----------
resetRec(rec);
await goto(page, BASE + "?elder=1&magnet=1", 1800);
await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "magnet"`, 6000);
await sleep(400);
const mag = await metrics();
const magInfo = await page.evaluate(`(() => { const s=document.getElementById("elderMagnetSheet"); const r=s.getBoundingClientRect(); const cs=getComputedStyle(s); return { sheetRect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], sheetText:s.innerText.replace(/\\s+/g," ").trim(), sheetBg:cs.backgroundColor, display:cs.display, hint:document.querySelector(".el-magnet-hint")?.innerText.trim(), buttons:[...document.querySelectorAll("#elderApp button")].map(b=>({id:b.id,text:b.innerText.trim()})) }; })()`);
await shot(page, "elder-magnet-390x844.png");
await page.evaluate(`(() => { window.__printCalls = 0; window.print = () => { window.__printCalls++; }; })()`);
await realClick(page, "#elderMagnetPrint", { wait: 450 });
const printCalls = await page.evaluate(`window.__printCalls`);
await printToPDF(page, path.join(OUT, "elder-magnet-A5.pdf"));
await realClick(page, "#elderMagnetBack", { wait: 800 });
const magBack = await page.evaluate(`({ view: document.getElementById("elderApp")?.dataset.view, url: location.href })`);
R.magnet = { metrics: mag, info: magInfo, printCalls, back: magBack };

// ---------- layout loops at 320 and 1440 ----------
for(const [W,H] of [[320,568],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1100); await clearStorage(page);
  await goto(page, BASE + "?elder=1", 1600);
  await waitFor(page, `!!document.getElementById("elderApp")`, 6000);
  await sleep(350);
  const L = {};
  L.E0 = await metrics(); await shot(page, `elder-E0-${tag}.png`);
  await realClick(page, "#elderPickBtn", { wait: 550 });
  await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E1"`, 4000); await sleep(250);
  L.E1 = await metrics(); await shot(page, `elder-E1-${tag}.png`);
  await realClick(page, '.el-option[data-b="touch"]', { wait: 550 });
  await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E2"`, 4000); await sleep(250);
  L.E2 = await metrics(); await shot(page, `elder-E2-${tag}.png`);
  await realClick(page, '.el-option[data-a="sell"]', { wait: 550 });
  await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E3"`, 4000); await sleep(250);
  L.E3 = await metrics(); await shot(page, `elder-E3-${tag}.png`);
  // E4 empty
  await goto(page, BASE, 1000); await clearStorage(page);
  await goto(page, BASE + "?elder=1&ledger=1", 1600);
  await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E4"`, 6000); await sleep(300);
  L.E4empty = await metrics(); await shot(page, `elder-E4-empty-${tag}.png`);
  // E4 data
  await page.evaluate(`localStorage.setItem("qcr_history", ${JSON.stringify(saveData.histRaw)});`);
  await goto(page, BASE + "?elder=1&ledger=1", 1600);
  await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "E4"`, 6000); await sleep(300);
  L.E4data = await metrics(); await shot(page, `elder-E4-data-${tag}.png`);
  // magnet
  await goto(page, BASE + "?elder=1&magnet=1", 1600);
  await waitFor(page, `document.getElementById("elderApp")?.dataset.view === "magnet"`, 6000); await sleep(300);
  L.magnet = await metrics(); await shot(page, `elder-magnet-${tag}.png`);
  R.layouts[tag] = L;
}

R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length, failures: rec.failures.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "elder.json"), JSON.stringify(R, null, 2));
const brief = m => m ? { view:m.view, title:m.title, h1:m.h1, bodyFont:m.bodyFont, fonts:{min:m.fonts.min, smallCount:m.fonts.smallCount, small:m.fonts.small.slice(0,3)}, targets:{count:m.targets.count,minW:m.targets.minW,minH:m.targets.minH,small:m.targets.small.slice(0,4)}, contrast:{min:m.contrast.min,minEl:m.contrast.minEl,minCls:m.contrast.minCls,lowCount:m.contrast.lowCount,low:m.contrast.low.slice(0,3)}, anim:{count:m.anim.count,wa:m.anim.webAnimations,rootAnim:m.anim.rootAnim,rootTrans:m.anim.rootTrans,off:m.anim.offenders.slice(0,2)}, overflow:{iw:m.overflow.iw,docSW:m.overflow.docSW,rootSW:m.overflow.rootSW,rootCW:m.overflow.rootCW,hDoc:m.overflow.hOverflowDoc,hRoot:m.overflow.hOverflowRoot,off:m.overflow.overflowers}, focus:m.focus } : null;
console.log("KB", JSON.stringify({ startFocus:kb.startFocus, steps:kb.steps.map(s=>({act:s.act,id:s.id,cls:s.cls,b:s.b,a:s.a,seq:s.seq? s.seq.slice(0,8):undefined,view:s.view,focus:s.focus})), again:kb.again, backToE0:kb.backToE0, ledger:kb.ledger }));
console.log("390", JSON.stringify({ E0:brief(e0), E1:brief(e1), E2:brief(e2), E3:brief(e3), E4empty:brief(e4empty), E4data:brief(e4data), dataCheck:R.ledgerData.check, E4dataBody:e4data.bodyText.slice(0,320) }));
console.log("MAG", JSON.stringify({ brief:brief(mag), info:{...magInfo, sheetText:magInfo.sheetText.slice(0,400)}, printCalls, back:magBack }));
for(const [tag,L] of Object.entries(R.layouts)){
  console.log("LAYOUT", tag, JSON.stringify(Object.fromEntries(Object.entries(L).map(([k,v]) => [k, brief(v)]))));
}
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
