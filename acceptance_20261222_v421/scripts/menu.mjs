import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, overflowInfo } from "./audit_lib.mjs";

const R = { structure: {}, keyboard: {}, entries: {}, restart: {}, mobile: {}, errSummary: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, 1440, 900);

const enter = async () => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r", unmodifiedText: "\r" });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await sleep(180);
};
const tab = async (shift = false) => {
  const mods = shift ? 8 : 0;
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: mods });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: mods });
  await sleep(120);
};
const esc = async () => {
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await sleep(350);
};
const errDelta = () => ({ cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length });

async function freshHome(w = 1440, h = 900){
  await viewport(page, w, h);
  await goto(page, BASE, 900);
  await clearStorage(page);
  resetRec(rec);
  await goto(page, BASE, 1400);
  await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
  await sleep(250);
}
async function openMenu(){
  await realClick(page, "#homeMenuBtn", { wait: 500 });
  await waitFor(page, `!!document.querySelector(".home-drawer")`, 4000);
  await sleep(200);
}
async function groupSnapshot(){
  return await page.evaluate(`(() => [...document.querySelectorAll(".home-drawer .hm-group")].map(g => {
    const head = g.querySelector(".hm-group-head");
    const panel = g.querySelector(".hm-group-panel");
    const items = [...g.querySelectorAll(".hm-item")];
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    return {
      group: g.dataset.group, headId: head.id, headText: head.innerText.replace(/\\s+/g," ").trim(),
      expanded: head.getAttribute("aria-expanded"), controls: head.getAttribute("aria-controls"),
      panelId: panel.id, panelHidden: panel.hidden, panelVisible: vis(panel),
      items: items.map(it => ({
        id: it.id, text: it.querySelector("b")?.innerText?.trim(), sub: it.querySelector("small")?.innerText?.trim(),
        badge: it.querySelector(".hm-badge")?.innerText?.trim() || "", badgeCls: it.querySelector(".hm-badge")?.className || "",
        visible: vis(it)
      }))
    };
  }))()`);
}

// ---------- 1. structure at 1440 fresh ----------
await freshHome(1440, 900);
await openMenu();
const defaultSnap = await groupSnapshot();
const drawerBase = await page.evaluate(`(() => {
  const d = document.querySelector(".home-drawer"); const r = d.getBoundingClientRect();
  return { role: d.getAttribute("role"), ariaModal: d.getAttribute("aria-modal"), ariaLabel: d.getAttribute("aria-label"), w: Math.round(r.width), h: Math.round(r.height), title: d.querySelector("h2")?.innerText?.trim(), sub: d.querySelector(".sub")?.innerText?.trim(), activeId: document.activeElement?.id, visibleItems: [...d.querySelectorAll(".hm-item")].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; }).length, groupHeads: d.querySelectorAll(".hm-group-head").length, maskAria: document.querySelector(".drawer-mask")?.getAttribute("aria-hidden") };
})()`);
await shot(page, "menu-default-1440x900.png");
const expandSeq = [];
for(const g of ["Start","Mine","Learn","Class"]){
  await realClick(page, `#hmGroup${g}`, { wait: 350 });
  const snap = await groupSnapshot();
  expandSeq.push({ clicked: g, expanded: snap.filter(x => x.expanded === "true").map(x => x.group), visiblePanels: snap.filter(x => x.panelVisible).map(x => x.group), visibleItems: snap.reduce((a,x) => a + x.items.filter(i => i.visible).length, 0) });
  if(g === "Start" || g === "Class") await shot(page, `menu-group-${g}-1440x900.png`);
}
// click Start while Class open -> only Start
await realClick(page, "#hmGroupStart", { wait: 350 });
const afterStart = await groupSnapshot();
expandSeq.push({ clicked: "Start(while Class open)", expanded: afterStart.filter(x => x.expanded === "true").map(x => x.group), visiblePanels: afterStart.filter(x => x.panelVisible).map(x => x.group) });
// click Start again -> collapse all
await realClick(page, "#hmGroupStart", { wait: 350 });
const afterCollapse = await groupSnapshot();
expandSeq.push({ clicked: "Start(again)", expanded: afterCollapse.filter(x => x.expanded === "true").map(x => x.group), visiblePanels: afterCollapse.filter(x => x.panelVisible).map(x => x.group) });
R.structure = { drawerBase, defaultSnap, expandSeq, err: errDelta() };

// ---------- 2. keyboard / aria / focus trap ----------
resetRec(rec);
await esc();
await page.evaluate(`document.getElementById("homeMenuBtn")?.focus()`);
await sleep(150);
await enter();
await waitFor(page, `!!document.querySelector(".home-drawer") && !!document.getElementById("drawerClose")`, 4000);
await sleep(300);
const kbOpen = await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); const c=document.getElementById("drawerClose"); const cs=getComputedStyle(c); return { role:d.getAttribute("role"), ariaModal:d.getAttribute("aria-modal"), ariaLabel:d.getAttribute("aria-label"), activeId:document.activeElement?.id, closeRect:(() => { const r=c.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height)]; })(), closeRing: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none" }; })()`);
// tab trap
const tabSeq = [];
let allInside = true;
for(let i=0;i<28;i++){ await tab(); const a = await page.evaluate(`({ id: document.activeElement?.id, tag: document.activeElement?.tagName, inside: !!document.activeElement?.closest(".home-drawer") })`); tabSeq.push(a); if(!a.inside) allInside = false; }
// shift-tab wrap
await page.evaluate(`document.getElementById("drawerClose")?.focus()`);
await sleep(100);
await tab(true);
const shiftWrap = await page.evaluate(`({ id: document.activeElement?.id, inside: !!document.activeElement?.closest(".home-drawer") })`);
// keyboard group expand + single-open
await page.evaluate(`document.getElementById("hmGroupStart")?.focus()`);
await sleep(100);
await enter();
const kbStart = await page.evaluate(`(() => { const h=document.getElementById("hmGroupStart"), p=document.getElementById("hmPanelStart"); return { expanded:h.getAttribute("aria-expanded"), hidden:p.hidden, controls:h.getAttribute("aria-controls"), panelId:p.id, focusOnHead:document.activeElement===h, visibleItems:[...p.querySelectorAll(".hm-item")].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; }).length }; })()`);
await page.evaluate(`document.getElementById("hmGroupMine")?.focus()`);
await sleep(100);
await enter();
const kbMine = await page.evaluate(`(() => { const s=document.getElementById("hmGroupStart"), m=document.getElementById("hmGroupMine"); return { startExpanded:s.getAttribute("aria-expanded"), mineExpanded:m.getAttribute("aria-expanded"), startHidden:document.getElementById("hmPanelStart").hidden, mineHidden:document.getElementById("hmPanelMine").hidden, focusOnMine:document.activeElement===m }; })()`);
// disclaimer aria toggle via keyboard
await page.evaluate(`document.getElementById("hmGroupClass")?.click()`);
await sleep(300);
await page.evaluate(`document.getElementById("hmDisclaimer")?.focus()`);
await sleep(100);
await enter();
const discOpen = await page.evaluate(`(() => { const b=document.getElementById("hmDisclaimer"), l=document.getElementById("hmLegal"); const r=l.getBoundingClientRect(); return { expanded:b.getAttribute("aria-expanded"), controls:b.getAttribute("aria-controls"), hidden:l.hidden, visible:!l.hidden && r.height>0, text:l.innerText.slice(0,80) }; })()`);
await enter();
const discClose = await page.evaluate(`(() => { const b=document.getElementById("hmDisclaimer"), l=document.getElementById("hmLegal"); return { expanded:b.getAttribute("aria-expanded"), hidden:l.hidden }; })()`);
await esc();
const kbClosed = await page.evaluate(`({ drawerExists: !!document.querySelector(".home-drawer"), activeId: document.activeElement?.id, activeTag: document.activeElement?.tagName, bodyClass: document.body.className })`);
R.keyboard = { kbOpen, tabAllInside: allInside, tabSeqSample: tabSeq.slice(0, 6).concat(tabSeq.slice(-3)), shiftWrap, kbStart, kbMine, discOpen, discClose, kbClosed, err: errDelta() };

// ---------- 3. all entries at 1440 ----------
const allItems = [];
for(const g of defaultSnap) for(const it of g.items) allItems.push({ group: g.group, ...it });
// add hmRestart separately; skip hmRestart in general loop
for(const it of allItems){
  if(it.id === "hmRestart") continue;
  await freshHome(1440, 900);
  await openMenu();
  await realClick(page, `#hmGroup${it.group}`, { wait: 280 });
  const clicked = await realClick(page, `#${it.id}`, { wait: 800 });
  await sleep(250);
  const res = await page.evaluate(`(() => {
    const vis = e => { if(!e) return false; const r=e.getBoundingClientRect(); return r.width>0 && r.height>0; };
    const drawers = [...document.querySelectorAll(".drawer")].filter(vis).map(d => ({ title: d.querySelector("h2")?.innerText?.trim() || "", cls: d.className }));
    const overlays = [...document.querySelectorAll(".overlay")].filter(vis).map(o => ({ cls: o.className, title: o.querySelector("h2")?.innerText?.trim() || "" }));
    const toasts = [...document.querySelectorAll(".toast, .hm-entry-toast, .fc-toast, .t-toast")].filter(vis).map(e => e.innerText.trim()).filter(Boolean);
    const legal = document.getElementById("hmLegal");
    return {
      url: location.href,
      drawers, overlays, toasts,
      home: vis(document.querySelector(".home")), hud: !!document.querySelector(".hud"), trial: !!document.querySelector(".trial"),
      lesson: !!document.getElementById("fcStartBtn"), family: !!document.getElementById("fmStartBtn"), teacher: !!document.getElementById("fcReport"),
      legalVisible: !!(legal && !legal.hidden && vis(legal)),
      activeId: document.activeElement?.id || "",
      bodyLen: document.body.innerText.length
    };
  })()`);
  const responded = res.drawers.length > 0 || res.overlays.length > 0 || res.toasts.length > 0 || res.hud || res.trial || res.lesson || res.family || res.teacher || res.legalVisible || res.url !== BASE;
  R.entries[it.id] = { group: it.group, label: it.text, sub: it.sub, badge: it.badge, badgeCls: it.badgeCls, hit: clicked.inside, ...res, responded, err: errDelta() };
  if(["hmStart","hmRule","hmFoodClass","hmFamily","hmTeacher","hmBoard","hmClass","hmClassBoard","hmInstall","hmAiIntelToggle"].includes(it.id)){
    await shot(page, `menu-entry-${it.id}-1440x900.png`);
  }
  // if page navigated or game, next iteration reloads anyway
}

// ---------- 4. restart with saved state ----------
await freshHome(1440, 900);
await openMenu();
await realClick(page, "#hmGroupStart", { wait: 280 });
await realClick(page, "#hmStart", { wait: 1000 });
await waitFor(page, `!!document.querySelector(".hud") || !!document.querySelector(".basis-chip")`, 6000);
const savedAfterStart = await page.evaluate(`!!localStorage.getItem("qcr_save_v3")`);
await goto(page, BASE, 1300);
await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
await sleep(300);
const homeSavedLabel = await page.evaluate(`document.querySelector(".home-primary")?.innerText.replace(/\\s+/g," ").trim()`);
await openMenu();
await realClick(page, "#hmGroupClass", { wait: 350 });
const classSnapSaved = (await groupSnapshot()).find(g => g.group === "Class");
const restartExists = classSnapSaved.items.some(i => i.id === "hmRestart");
let restartRes = null;
if(restartExists){
  await realClick(page, "#hmRestart", { wait: 900 });
  restartRes = await page.evaluate(`({ save: localStorage.getItem("qcr_save_v3"), home: !!document.querySelector(".home"), drawer: !!document.querySelector(".home-drawer"), primary: document.querySelector(".home-primary")?.innerText.replace(/\\s+/g," ").trim() })`);
}
R.restart = { savedAfterStart, homeSavedLabel, classCountSaved: classSnapSaved.items.length, classItemsSaved: classSnapSaved.items.map(i => i.id), restartExists, restartRes, err: errDelta() };

// ---------- 5. mobile 390 menu ----------
await freshHome(390, 844);
await openMenu();
const mobDefault = await groupSnapshot();
const mobBase = await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); const r=d.getBoundingClientRect(); const home=document.querySelector(".home"); return { vw:innerWidth, drawer:[Math.round(r.left),Math.round(r.right),Math.round(r.width),Math.round(r.height)], drawerSW:d.scrollWidth, drawerCW:d.clientWidth, drawerSH:d.scrollHeight, drawerCH:d.clientHeight, docSW:document.documentElement.scrollWidth, homeSW:home?.scrollWidth, visibleItems:[...d.querySelectorAll(".hm-item")].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; }).length }; })()`);
await shot(page, "menu-default-390x844.png");
for(const g of ["Start","Mine","Learn","Class"]){
  await realClick(page, `#hmGroup${g}`, { wait: 350 });
  await shot(page, `menu-group-${g}-390x844.png`);
}
const mobClass = await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); const r=d.getBoundingClientRect(); const clipped=[...d.querySelectorAll(".hm-group-head, .hm-item")].filter(e => { const b=e.getBoundingClientRect(); return b.right > innerWidth + 0.5 || b.left < -0.5; }).map(e => e.id); const overX=[...d.querySelectorAll(".hm-tx b, .hm-tx small, .hm-group-tx b, .hm-group-tx small")].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.innerText.trim().slice(0,24)); return { drawer:[Math.round(r.left),Math.round(r.right),Math.round(r.width)], drawerSW:d.scrollWidth, drawerCW:d.clientWidth, clipped, truncated: overX.slice(0,10), truncCount: overX.length }; })()`);
R.mobile = { mobDefault: mobDefault.map(g => ({ group: g.group, items: g.items.length })), mobBase, mobClass, err: errDelta() };

R.errSummary = errDelta();
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "menu.json"), JSON.stringify(R, null, 2));
console.log("STRUCT", JSON.stringify({ drawerBase, expandSeq, groups: defaultSnap.map(g => ({ group: g.group, head: g.headText, items: g.items.map(i => [i.id, i.text, i.badge, i.badgeCls.replace("hm-badge d-badge","").trim()]) })) }, null, 1));
console.log("KEYBOARD", JSON.stringify({ kbOpen, tabAllInside: allInside, shiftWrap, kbStart, kbMine, discOpen, discClose, kbClosed, err: R.keyboard.err }));
console.log("ENTRIES", JSON.stringify(Object.entries(R.entries).map(([id, e]) => ({ id, g: e.group, hit: e.hit, ok: e.responded, drawer: e.drawers.map(d => d.title), overlay: e.overlays.map(o => o.cls), toast: e.toasts, hud: e.hud, trial: e.trial, url: e.url.replace(BASE, "/"), legal: e.legalVisible, err: e.err })), null, 1));
console.log("RESTART", JSON.stringify(R.restart));
console.log("MOBILE", JSON.stringify({ base: mobBase, cls: mobClass, err: R.mobile.err }));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
