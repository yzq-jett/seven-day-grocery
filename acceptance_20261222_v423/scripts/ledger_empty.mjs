import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, overflowInfo } from "/tmp/audit7/audit_lib.mjs";

const R = { empty: {}, states: {}, errSummary: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await goto(page, BASE, 1500);
await clearStorage(page);

for(const [W,H] of [[320,568],[390,844],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE + "?ledger=1", 1700);
  await waitFor(page, `!!document.getElementById("ledgerPage")`, 8000);
  await sleep(400);
  const info = await page.evaluate(`(() => {
    const q = s => document.querySelector(s);
    const lp = q(".lg-page"), card = q(".lg-state-card");
    const rect = e => { if(!e) return null; const b=e.getBoundingClientRect(); return { l:Math.round(b.left), r:Math.round(b.right), t:Math.round(b.top), b:Math.round(b.bottom), w:Math.round(b.width), h:Math.round(b.height) }; };
    return {
      vp:[innerWidth,innerHeight], title: document.title,
      hasPage: !!q("#ledgerPage"), pageRect: rect(lp), pageScroll: lp ? { sw:lp.scrollWidth, cw:lp.clientWidth, sh:lp.scrollHeight, ch:lp.clientHeight, overflowY:getComputedStyle(lp).overflowY } : null,
      doc: { sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, hOverflow:document.documentElement.scrollWidth > innerWidth + 1 },
      headTitle: q(".lg-head h1")?.innerText?.trim(), sub: q(".lg-sub")?.innerText?.trim(), estTag: q(".lg-est-tag")?.innerText?.trim(),
      stateH: q(".lg-state-h")?.innerText?.trim(), stateP: q(".lg-state-p")?.innerText?.trim(), chip: q(".lg-status-chip")?.innerText?.trim(),
      cardRect: rect(card),
      buttons: [...document.querySelectorAll(".lg-card button")].map(b => ({ id:b.id, text:b.innerText.trim(), rect:rect(b), visible: (() => { const r=b.getBoundingClientRect(); return r.width>0 && r.height>0 && r.top<innerHeight && r.bottom>0; })() })),
      hasLedgerCard: !!q("#ledgerCard"), hasPrintSheet: !!q("#ledgerPrintSheet"), hasShareBtn: !!q("#lgShareBtn"), hasPrintBtn: !!q("#lgPrintBtn"),
      disclaimer: q(".lg-disclaimer")?.innerText?.trim(),
      text: lp ? lp.innerText.replace(/\\s+/g," ").trim().slice(0,500) : ""
    };
  })()`);
  await shot(page, `ledger-empty-${tag}.png`);
  // button behaviors
  resetRec(rec);
  await realClick(page, "#lgBackBtnBottom", { wait: 800 });
  const afterBack = await page.evaluate(`({ url: location.href, hasHome: !!document.querySelector(".home"), hasTrial: !!document.querySelector(".trial"), hasHud: !!document.querySelector(".hud"), hasLedger: !!document.getElementById("ledgerPage") })`);
  await goto(page, BASE + "?ledger=1", 1500);
  await waitFor(page, `!!document.getElementById("lgTryBtn")`, 6000);
  resetRec(rec);
  await realClick(page, "#lgTryBtn", { wait: 900 });
  const afterTry = await page.evaluate(`({ url: location.href, hasHome: !!document.querySelector(".home"), hasTrial: !!document.querySelector(".trial"), hasHud: !!document.querySelector(".hud"), hasBasis: !!document.querySelector(".basis-chip"), hasOpen: !!document.getElementById("openShopBtn"), hasLedger: !!document.getElementById("ledgerPage"), bodyStart: document.body.innerText.replace(/\\s+/g," ").slice(0,120) })`);
  info.afterBack = afterBack; info.afterTry = afterTry;
  info.err = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  R.empty[tag] = info;
}

// startedEmpty at 390: start a game (skip trial) -> save exists with empty log
await viewport(page, 390, 844);
await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
await goto(page, BASE, 1600);
await waitFor(page, `!!document.querySelector(".home-primary")`, 8000);
await realClick(page, ".home-primary", { wait: 600 });
await waitFor(page, `!!document.getElementById("trialSkip") || !!document.querySelector(".trial-act")`, 5000);
if(await page.evaluate(`!!document.getElementById("trialSkip")`)) await realClick(page, "#trialSkip", { wait: 900 });
else {
  await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(200);
  await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(300);
  await realClick(page, "#trialGo", { wait: 900 });
}
await waitFor(page, `!!document.querySelector(".hud") || !!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);
const saveCreated = await page.evaluate(`(() => { try { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"null"); return s ? { day:s.day, logLen:Array.isArray(s.log)?s.log.length:null, phase:s.phase, screen:s.screen } : null; } catch(e){ return {err:String(e)}; } })()`);
await goto(page, BASE + "?ledger=1", 1600);
await waitFor(page, `!!document.getElementById("ledgerPage")`, 6000);
await sleep(300);
const startedEmpty = await page.evaluate(`(() => ({ stateH: document.querySelector(".lg-state-h")?.innerText?.trim(), stateP: document.querySelector(".lg-state-p")?.innerText?.trim(), chip: document.querySelector(".lg-status-chip")?.innerText?.trim(), buttons: [...document.querySelectorAll(".lg-card button")].map(b => b.id+":"+b.innerText.trim()), hasLedgerCard: !!document.getElementById("ledgerCard"), hasPrintSheet: !!document.getElementById("ledgerPrintSheet"), overflow: document.documentElement.scrollWidth > innerWidth + 1 }))()`);
await shot(page, "ledger-started-empty-390x844.png");

// error state at 390: corrupt save JSON
await page.evaluate(`localStorage.setItem("qcr_save_v3", "{bad json")`);
await goto(page, BASE + "?ledger=1", 1600);
await waitFor(page, `!!document.getElementById("ledgerPage")`, 6000);
await sleep(300);
const errState = await page.evaluate(`(() => ({ stateH: document.querySelector(".lg-state-h")?.innerText?.trim(), stateP: document.querySelector(".lg-state-p")?.innerText?.trim(), buttons: [...document.querySelectorAll(".lg-card button")].map(b => b.id+":"+b.innerText.trim()), hasLedgerCard: !!document.getElementById("ledgerCard"), hasPrintSheet: !!document.getElementById("ledgerPrintSheet"), overflow: document.documentElement.scrollWidth > innerWidth + 1 }))()`);
await shot(page, "ledger-error-390x844.png");
R.states = { saveCreated, startedEmpty, errState, err: { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length } };
R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "ledger-empty.json"), JSON.stringify(R, null, 2));
for(const [tag,v] of Object.entries(R.empty)){
  console.log("====", tag, JSON.stringify({ vp:v.vp, title:v.title, page:v.pageRect, pageScroll:v.pageScroll, doc:v.doc, headTitle:v.headTitle, sub:v.sub, stateH:v.stateH, stateP:v.stateP, buttons:v.buttons.map(b=>({id:b.id,text:b.text,visible:b.visible,w:b.rect.w,h:b.rect.h})), hasLedgerCard:v.hasLedgerCard, hasPrintSheet:v.hasPrintSheet, hasShareBtn:v.hasShareBtn, hasPrintBtn:v.hasPrintBtn, disclaimer:v.disclaimer, afterBack:v.afterBack, afterTry:v.afterTry, err:v.err }));
}
console.log("STATES", JSON.stringify(R.states));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
