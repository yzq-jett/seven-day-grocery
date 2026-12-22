import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick } from "/tmp/audit7/audit_lib.mjs";

const R = { home: {}, menu: {}, entries: {}, menu320: {}, errSummary: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await goto(page, BASE, 1400); await clearStorage(page);

// ---------- home regression 320/390/1440 ----------
for(const [W,H] of [[320,568],[390,844],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1700);
  await waitFor(page, `!!document.querySelector(".home-primary")`, 8000);
  await sleep(450);
  const info = await page.evaluate(`(() => {
    const q = s => document.querySelector(s); const home=q(".home"); const primary=q(".home-primary"); const pr=primary.getBoundingClientRect(); const hit=document.elementFromPoint(pr.left+pr.width/2, pr.top+pr.height/2);
    const ver=q(".hero-bar .ver"); const vcs=ver?getComputedStyle(ver):null; const vr=ver?ver.getBoundingClientRect():null;
    const r = s => { const e=q(s); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.top),Math.round(b.bottom),Math.round(b.left),Math.round(b.right)]; };
    const hcs=getComputedStyle(home);
    return { vp:[innerWidth,innerHeight], docSW:document.documentElement.scrollWidth, home:[home.clientWidth,home.scrollWidth,home.clientHeight,home.scrollHeight], scrollbarColor:hcs.scrollbarColor, scrollbarWidth:hcs.scrollbarWidth,
      ver:{ display:vcs?vcs.display:null, w:vr?Math.round(vr.width):null, right:vr?Math.round(vr.right):null, clipped:vr?Math.max(0,Math.round(vr.right-innerWidth)):0 },
      bar:{ sw:q(".hero-bar").scrollWidth, cw:q(".hero-bar").clientWidth },
      heroStrip:document.querySelectorAll(".hero-strip").length, stripInMore:!!q(".home-more .home-strip"), statsInHero:!!q(".hero .hs-stats"), lessonInHero:!!q(".hero #lessonEntry"),
      firstScreen:{ stats:(() => { const e=q(".hs-stats"); if(!e) return false; const b=e.getBoundingClientRect(); return b.width>0 && b.top<innerHeight && b.bottom>0; })(), lesson:(() => { const e=q("#lessonEntry"); if(!e) return false; const b=e.getBoundingClientRect(); return b.width>0 && b.top<innerHeight && b.bottom>0; })(), more:(() => { const b=q(".home-more").getBoundingClientRect(); return b.top < innerHeight-1; })() },
      moreTop: r(".home-more")[0],
      primary:{ rect:[Math.round(pr.left),Math.round(pr.top),Math.round(pr.width),Math.round(pr.height)], visible: pr.top>=0&&pr.bottom<=innerHeight, hit: hit===primary||primary.contains(hit), bg:getComputedStyle(primary).backgroundImage.slice(0,30) },
      linkCount:document.querySelectorAll(".home-link").length, primaryCount:document.querySelectorAll(".home-primary").length,
      hOverflow:document.documentElement.scrollWidth > innerWidth + 1 || home.scrollWidth > home.clientWidth + 1
    };
  })()`);
  await shot(page, `reg-home-${tag}.png`);
  resetRec(rec);
  await realClick(page, ".home-primary", { wait: 650 });
  info.click = await page.evaluate(`({ trial: !!document.querySelector(".trial"), trialHome: !!document.getElementById("trialHome") })`);
  info.err = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  R.home[tag] = info;
  await goto(page, BASE, 900); await clearStorage(page);
}

// ---------- menu entries + structure at 390 & 1440 ----------
for(const [W,H] of [[390,844],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1100); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1600);
  await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
  await sleep(300);
  await realClick(page, "#homeMenuBtn", { wait: 550 });
  await waitFor(page, `!!document.querySelector(".home-drawer")`, 4000);
  await sleep(250);
  const def = await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); return { groups:[...d.querySelectorAll(".hm-group")].map(g => ({ group:g.dataset.group, expanded:g.querySelector(".hm-group-head").getAttribute("aria-expanded"), hidden:g.querySelector(".hm-group-panel").hidden, items:g.querySelectorAll(".hm-item").length })), visibleItems:[...d.querySelectorAll(".hm-item")].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; }).length }; })()`);
  // expand Class
  await realClick(page, "#hmGroupClass", { wait: 400 });
  const cls = await page.evaluate(`(() => { const g=[...document.querySelectorAll(".hm-group")].find(x => x.dataset.group === "Class"); const items=[...g.querySelectorAll(".hm-item")].map(it => ({ id:it.id, text:it.querySelector("b")?.innerText.trim(), sub:it.querySelector("small")?.innerText.trim(), badge:it.querySelector(".hm-badge")?.innerText.trim()||"", badgeCls:it.querySelector(".hm-badge")?.className||"" })); return { count:items.length, items }; })()`);
  await shot(page, `menu-class-${tag}.png`);
  const two = cls.items.filter(i => ["hmFamilyLedger","hmElder"].includes(i.id));
  // click hmFamilyLedger
  resetRec(rec);
  await realClick(page, "#hmFamilyLedger", { wait: 900 });
  const ledger = await page.evaluate(`({ url: location.href, hasPage: !!document.getElementById("ledgerPage"), stateH: document.querySelector(".lg-state-h")?.innerText?.trim(), hasLedgerCard: !!document.getElementById("ledgerCard") })`);
  await shot(page, `menu-entry-ledger-${tag}.png`);
  const ledgerErr = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  await realClick(page, "#lgBackBtnBottom", { wait: 850 });
  const backHome1 = await page.evaluate(`!!document.querySelector(".home")`);
  // reopen menu -> Class -> hmElder
  await realClick(page, "#homeMenuBtn", { wait: 500 });
  await realClick(page, "#hmGroupClass", { wait: 350 });
  resetRec(rec);
  await realClick(page, "#hmElder", { wait: 900 });
  const elder = await page.evaluate(`({ url: location.href, view: document.getElementById("elderApp")?.dataset.view, h1: document.querySelector(".el-title")?.innerText.trim(), hasMagnet: !!document.getElementById("elderMagnetBtn") })`);
  await shot(page, `menu-entry-elder-${tag}.png`);
  const elderErr = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  await realClick(page, "#elderBackBtn", { wait: 850 });
  const backHome2 = await page.evaluate(`!!document.querySelector(".home")`);
  R.entries[tag] = { def, classCount: cls.count, newItems: two, ledger:{ ...ledger, err: ledgerErr }, backHome1, elder:{ ...elder, err: elderErr }, backHome2, err: { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length } };
}

// ---------- menu 320 subtitle + Esc focus ----------
await viewport(page, 320, 568);
await goto(page, BASE, 1100); await clearStorage(page); resetRec(rec);
await goto(page, BASE, 1600);
await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
await page.evaluate(`document.getElementById("homeMenuBtn")?.focus()`);
await page.send("Input.dispatchKeyEvent", { type:"keyDown", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13, text:"\r", unmodifiedText:"\r" });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13 });
await waitFor(page, `!!document.querySelector(".home-drawer")`, 4000); await sleep(350);
const m320 = await page.evaluate(`(() => { const d=document.querySelector(".home-drawer"); const subs=[...d.querySelectorAll(".hm-group-tx small")].map(e => ({ group:e.closest(".hm-group")?.dataset.group, text:e.innerText.trim(), clientH:e.clientHeight, scrollH:e.scrollHeight, clientW:e.clientWidth, scrollW:e.scrollWidth, clipped:e.scrollHeight>e.clientHeight+1 || e.scrollWidth>e.clientWidth+1 })); const dr=d.getBoundingClientRect(); return { drawer:[Math.round(dr.left),Math.round(dr.right),Math.round(dr.width)], drawerSW:d.scrollWidth, drawerCW:d.clientWidth, subs, docSW:document.documentElement.scrollWidth, activeId:document.activeElement?.id }; })()`);
await shot(page, "menu-default-320x568.png");
await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await sleep(450);
const escRes = await page.evaluate(`({ drawer: !!document.querySelector(".home-drawer"), activeId: document.activeElement?.id })`);
R.menu320 = { m320, escRes, err: { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length } };

R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "menu-reg.json"), JSON.stringify(R, null, 2));
console.log("HOME", JSON.stringify(R.home));
console.log("ENTRIES", JSON.stringify(R.entries));
console.log("MENU320", JSON.stringify(R.menu320));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
