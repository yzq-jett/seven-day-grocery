import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick } from "./audit_lib.mjs";

const R = { default:null, groups:{}, keyboard:{}, errSummary:{} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, 320, 568);
await goto(page, BASE, 1400); await clearStorage(page); resetRec(rec);
await goto(page, BASE, 1700);
await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
await sleep(350);
await realClick(page, "#homeMenuBtn", { wait: 600 });
await waitFor(page, `!!document.querySelector(".home-drawer")`, 4000);
await sleep(300);

const snap = async () => await page.evaluate(`(() => {
  const d = document.querySelector(".home-drawer"); const dr = d.getBoundingClientRect();
  const vis = e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; };
  const subs = [...d.querySelectorAll(".hm-group-tx small")].map(e => { const cs=getComputedStyle(e); const r=e.getBoundingClientRect(); return { group:e.closest(".hm-group")?.dataset.group, text:e.innerText.trim(), lines:Math.round(r.height/parseFloat(cs.lineHeight)), clientH:e.clientHeight, scrollH:e.scrollHeight, clientW:e.clientWidth, scrollW:e.scrollWidth, whiteSpace:cs.whiteSpace, lineClamp:cs.webkitLineClamp, display:cs.display, clippedV:e.scrollHeight > e.clientHeight + 1, clippedH:e.scrollWidth > e.clientWidth + 1 }; });
  const items = [...d.querySelectorAll(".hm-group-panel:not([hidden]) .hm-item")].map(e => { const sub=e.querySelector("small"); const b=e.querySelector("b"); return { id:e.id, title:b?.innerText.trim(), sub:sub?.innerText.trim(), subClientW:sub?.clientWidth, subScrollW:sub?.scrollWidth, subClipped: sub ? sub.scrollWidth > sub.clientWidth + 1 : false, visible:vis(e) }; });
  const heads = [...d.querySelectorAll(".hm-group-head")].map(h => { const r=h.getBoundingClientRect(); return { group:h.closest(".hm-group")?.dataset.group, expanded:h.getAttribute("aria-expanded"), h:Math.round(r.height), visible:vis(h), clipped: h.scrollWidth > h.clientWidth + 1 }; });
  return {
    vw:innerWidth, vh:innerHeight, drawer:[Math.round(dr.left),Math.round(dr.right),Math.round(dr.width),Math.round(dr.height)], drawerSW:d.scrollWidth, drawerCW:d.clientWidth, drawerSH:d.scrollHeight, drawerCH:d.clientHeight,
    docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, homeSW:document.querySelector(".home")?.scrollWidth, homeCW:document.querySelector(".home")?.clientWidth,
    subs, items, heads,
    visibleItems: [...d.querySelectorAll(".hm-item")].filter(vis).length
  };
})()`);

R.default = await snap();
await shot(page, "menu-default-320x568.png");
for(const g of ["Start","Mine","Learn","Class"]){
  await realClick(page, `#hmGroup${g}`, { wait: 400 });
  await sleep(200);
  R.groups[g] = await snap();
  await shot(page, `menu-group-${g}-320x568.png`);
  if(g === "Class"){
    // scroll drawer to bottom to inspect remaining items
    await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); d.scrollTop = d.scrollHeight; })()`);
    await sleep(350);
    await shot(page, "menu-group-Class-320x568-bottom.png");
    R.groups.ClassBottom = await snap();
    await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); d.scrollTop = 0; })()`);
    await sleep(200);
  }
}

// keyboard Esc focus return at 320
await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await sleep(450);
const afterEsc = await page.evaluate(`({ drawer: !!document.querySelector(".home-drawer"), activeId: document.activeElement?.id })`);
await page.evaluate(`document.getElementById("homeMenuBtn")?.focus()`);
await page.send("Input.dispatchKeyEvent", { type:"keyDown", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13, text:"\r", unmodifiedText:"\r" });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13 });
await sleep(550);
const kbOpen = await page.evaluate(`({ drawer: !!document.querySelector(".home-drawer"), activeId: document.activeElement?.id })`);
let insideAll = true;
for(let i=0;i<10;i++){
  await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Tab", code:"Tab", windowsVirtualKeyCode:9, nativeVirtualKeyCode:9 });
  await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Tab", code:"Tab", windowsVirtualKeyCode:9, nativeVirtualKeyCode:9 });
  await sleep(110);
  const ok = await page.evaluate(`!!document.activeElement?.closest(".home-drawer")`);
  if(!ok) insideAll = false;
}
await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await sleep(450);
const kbClosed = await page.evaluate(`({ drawer: !!document.querySelector(".home-drawer"), activeId: document.activeElement?.id })`);
R.keyboard = { afterEsc, kbOpen, tabInsideAll: insideAll, kbClosed };
R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "menu-320.json"), JSON.stringify(R, null, 2));
console.log("DEFAULT", JSON.stringify({ drawer:R.default.drawer, drawerSW:R.default.drawerSW, drawerCW:R.default.drawerCW, drawerSH:R.default.drawerSH, docSW:R.default.docSW, homeSW:R.default.homeSW, heads:R.default.heads, subs:R.default.subs, visibleItems:R.default.visibleItems }));
for(const g of ["Start","Mine","Learn","Class"]){
  const s=R.groups[g];
  console.log("GROUP", g, JSON.stringify({ subs:s.subs.map(x=>({g:x.group, clippedV:x.clippedV, clippedH:x.clippedH, lines:x.lines, text:x.text, clientH:x.clientH, scrollH:x.scrollH})), items:s.items.map(x=>({id:x.id, sub:x.sub, clipped:x.subClipped, cw:x.subClientW, sw:x.subScrollW})), heads:s.heads, drawerSW:s.drawerSW, drawerCW:s.drawerCW }));
}
console.log("KEYBOARD", JSON.stringify(R.keyboard));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
