import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, printToPDF, pngSize } from "/tmp/audit7/audit_lib.mjs";

const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit7/items_map.json","utf8"));
const R = { play:{}, logStats:{}, ending:{}, ledger:{}, print:{}, share:{}, copy:{}, copyFail:{}, layouts:{}, back:{}, errSummary:{} };
const dlDir = fs.mkdtempSync("/tmp/qcr422-dl-");
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, 390, 844);
await page.send("Browser.setDownloadBehavior", { behavior:"allow", downloadPath: dlDir, eventsEnabled:true });
try{ await page.send("Browser.grantPermissions", { origin: BASE.replace(/\/$/, ""), permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }); }catch(e){}

await goto(page, BASE, 1300); await clearStorage(page); resetRec(rec);
await goto(page, BASE, 1800);
await waitFor(page, `!!document.querySelector(".home-primary")`, 8000);
await sleep(350);
await realClick(page, ".home-primary", { wait: 550 });
await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(220);
await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(300);
await realClick(page, "#trialGo", { wait: 800 });
await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);

async function state(){
  return await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); return { raw: localStorage.getItem(\"qcr_save_v3\"), save:S?{day:S.day,phase:S.phase,screen:S.screen,P:S.P,T:S.T,H:S.H,cur:S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth,name:S.queue[S.qi].name}:null}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
let wasteDone=0, retDone=false, sellDone=0, processDone=0, normalDiscard=0, fallbacks=0, steps=0, judged=0, ending=false, lastSaveRaw=null;
const actionLog = [];
while(steps++ < 500){
  const st = await state();
  if(st.raw) lastSaveRaw = st.raw;
  if(st.hasEnding){ ending=true; break; }
  if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(430); continue; }
  if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(160); continue; }
  if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(140); continue; }
  if(st.hasBasis){
    const mapped = ITEMS[st.name] || null;
    const truth = (st.save&&st.save.cur?st.save.cur.truth:null) || (mapped?mapped.truth:null) || "safe";
    const day = st.save ? st.save.day : 1;
    const basis = mapped&&mapped.bases?mapped.bases[0]:"mold";
    let prefs;
    const P = st.save && typeof st.save.P === "number" ? st.save.P : 99;
    if(truth === "safe"){
      if(wasteDone < 3 && wasteDone <= sellDone && P >= 30) prefs = ["discard","sell","ret","keep","process"];
      else prefs = ["sell","discard","ret","keep","process"];
    }else{
      if(!retDone && day <= 4 && truth !== "lethal") prefs = ["ret","process","discard","keep","sell"];
      else if(truth === "microbe") prefs = ["process","discard","ret","keep","sell"];
      else prefs = ["discard","process","ret","keep","sell"];
    }
    const res = await page.evaluate(`(() => {
      const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(b) b.click();
      const acts=[...document.querySelectorAll(".act")].map(a => ({ a:a.dataset.a, disabled:!!a.disabled }));
      const prefs=${JSON.stringify(prefs)};
      let used=null;
      for(const p of prefs){ const el=document.querySelector('.act[data-a="'+p+'"]'); if(el && !el.disabled){ el.click(); used=p; break; } }
      if(!used){ const el=document.querySelector(".act:not([disabled])"); if(el){ el.click(); used=el.dataset.a||"?"; } }
      return { used, acts };
    })()`);
    if(!res.used) fallbacks++;
    const used = res.used;
    if(used === "discard"){ if(truth === "safe") wasteDone++; else normalDiscard++; }
    else if(used === "ret") retDone = true;
    else if(used === "sell") sellDone++;
    else if(used === "process") processDone++;
    actionLog.push({ day, name: st.name, truth, used, prefs: prefs[0], acts: res.acts });
    judged++; await sleep(130); continue;
  }
  await sleep(180);
}
R.play = { ending, steps, judged, fallbacks, wasteDone, retDone, sellDone, processDone, normalDiscard, actions: actionLog };
await sleep(4200);
if(!ending){ R.fatal = "ending not reached"; fs.writeFileSync(path.join(OUT,"ledger.json"), JSON.stringify(R,null,2)); page.close(); proc.kill("SIGKILL"); process.exit(1); }

// stats from actual save log
const saveInfo = await page.evaluate(`(() => {
  const raw = ${JSON.stringify(lastSaveRaw)} || localStorage.getItem("qcr_save_v3") || "";
  let s = null; try{ s = JSON.parse(raw); }catch(e){}
  const log = s && Array.isArray(s.log) ? s.log : [];
  const wastedSafe = log.filter(e => e && e.action === "discard" && e.waste === true).length;
  const discardAll = log.filter(e => e && e.action === "discard").length;
  const retAll = log.filter(e => e && e.action === "ret").length;
  const safeDiscard = log.filter(e => e && e.action === "discard" && e.truth === "safe").length;
  const safeRet = log.filter(e => e && e.action === "ret" && e.truth === "safe").length;
  const unsafeRet = log.filter(e => e && e.action === "ret" && e.truth !== "safe").length;
  const sell = log.filter(e => e && e.action === "sell").length;
  const process = log.filter(e => e && e.action === "process").length;
  const truthCounts = {}; for(const e of log) truthCounts[e.truth] = (truthCounts[e.truth]||0)+1;
  const actionCounts = {}; for(const e of log) actionCounts[e.action] = (actionCounts[e.action]||0)+1;
  const keys = Object.keys(localStorage).sort(); const histRaw = localStorage.getItem("qcr_history") || ""; return { raw, keys, histRaw, day:s?.day, over:!!s?.over, logLen:log.length, wastedSafe, discardAll, retAll, normalDiscard: discardAll - wastedSafe, safeDiscard, safeRet, unsafeRet, sell, process, truthCounts, actionCounts, sample: log.slice(0,3) };
})()`);
const X = saveInfo.wastedSafe;
const Y = Math.round(X * 0.5 * 10) / 10;
const Z = Math.round(Y * 2.5 * 10) / 10;
R.logStats = { X, Y, Z, ...saveInfo };
fs.writeFileSync(path.join(OUT, "ledger-save.json"), JSON.stringify({ saveStr: saveInfo.raw, histRaw: saveInfo.histRaw, stats: { X, Y, Z, wastedSafe: saveInfo.wastedSafe, discardAll: saveInfo.discardAll, retAll: saveInfo.retAll, normalDiscard: saveInfo.normalDiscard, logLen: saveInfo.logLen } }, null, 2));
delete R.logStats.raw; delete R.logStats.histRaw;

// ending page entry
const endingInfo = await page.evaluate(`(() => {
  const b = document.getElementById("endingLedgerBtn"); const card = document.querySelector(".ending-ledger");
  const r = b ? b.getBoundingClientRect() : null;
  return { hasEnding: !!document.querySelector(".ending-overlay"), hasLedgerCard: !!card, cardText: card ? card.innerText.replace(/\\s+/g," ").trim() : "", btnText: b ? b.innerText.replace(/\\s+/g," ").trim() : "", btnRect: r ? [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)] : null };
})()`);
await shot(page, "ending-ledger-entry-390x844.png");
await realClick(page, "#endingLedgerBtn", { wait: 900 });
await waitFor(page, `!!document.getElementById("ledgerPage") && !!document.getElementById("ledgerCard")`, 6000);
await sleep(450);
const ledgerInfo = await page.evaluate(`(() => {
  const q = s => document.querySelector(s);
  const lp = q(".lg-page");
  const r = e => { if(!e) return null; const b=e.getBoundingClientRect(); return { l:Math.round(b.left), r:Math.round(b.right), t:Math.round(b.top), b:Math.round(b.bottom), w:Math.round(b.width), h:Math.round(b.height) }; };
  const ps = q("#ledgerPrintSheet");
  return {
    url: location.href, title: document.title,
    chip: q(".lg-status-chip")?.innerText?.trim(), main: q(".lg-main")?.innerText?.replace(/\\s+/g," ").trim(), desc: q(".lg-desc")?.innerText?.trim(),
    cardText: q("#ledgerCard")?.innerText.replace(/\\s+/g," ").trim(), estimate: q(".lg-estimate")?.innerText?.replace(/\\s+/g," ").trim(), closing: q(".lg-closing")?.innerText?.trim(),
    nums: [...document.querySelectorAll(".lg-num")].map(e => e.innerText.trim()),
    printSheetText: ps ? ps.innerText.replace(/\\s+/g," ").trim() : null,
    printSheetDisplay: ps ? getComputedStyle(ps).display : null,
    buttons: [...document.querySelectorAll(".lg-page button")].map(b => ({ id:b.id, text:b.innerText.trim(), rect:r(b) })),
    hasShare: !!q("#lgShareBtn"), hasPrint: !!q("#lgPrintBtn"),
    overflow: { docSW:document.documentElement.scrollWidth, iw:innerWidth, hOverflow:document.documentElement.scrollWidth > innerWidth + 1, pageSW:lp?.scrollWidth, pageCW:lp?.clientWidth, pageSH:lp?.scrollHeight, pageCH:lp?.clientHeight }
  };
})()`);
await shot(page, "ledger-data-390x844.png");
R.ending = endingInfo; R.ledger = ledgerInfo;

// A5 print (from main ledger page)
await page.evaluate(`(() => { window.__printCalls = 0; window.print = () => { window.__printCalls++; }; })()`);
await realClick(page, "#lgPrintBtn", { wait: 450 });
R.print.printCalls = await page.evaluate(`window.__printCalls`);
await printToPDF(page, path.join(OUT, "ledger-A5-390.pdf"));
R.print.file = "ledger-A5-390.pdf";

// share modal
await realClick(page, "#lgShareBtn", { wait: 900 });
await waitFor(page, `!!document.getElementById("lgShareModal")`, 6000);
await sleep(400);
const modal = await page.evaluate(`(() => {
  const m = document.getElementById("lgShareModal"); const c = m?.querySelector("canvas"); const ta = document.getElementById("lgShareText");
  return {
    exists: !!m, title: m?.querySelector("h2")?.innerText?.trim(), canvas: c ? { w:c.width, h:c.height, cssW:Math.round(c.getBoundingClientRect().width), cssH:Math.round(c.getBoundingClientRect().height), role:c.getAttribute("role"), aria:c.getAttribute("aria-label") } : null,
    text: ta ? ta.value : "", textReadOnly: ta ? ta.readOnly : null, msg: document.getElementById("lgShareMsg")?.innerText?.trim(),
    buttons: [...m.querySelectorAll("button")].map(b => ({ id:b.id, text:b.innerText.trim() })),
    err: m.querySelector(".lg-share-err")?.innerText?.trim() || null,
    activeCls: document.activeElement?.className || document.activeElement?.tagName
  };
})()`);
R.share.modal = modal;
await shot(page, "ledger-share-modal-390x844.png");

// save PNG
await realClick(page, "#lgSavePng", { wait: 500 });
let dlFile = null;
for(let i=0;i<60;i++){
  const files = fs.readdirSync(dlDir).filter(f => !f.endsWith(".crdownload"));
  if(files.length){ dlFile = files[0]; break; }
  await sleep(150);
}
R.share.download = { file: dlFile, msgAfterSave: await page.evaluate(`document.getElementById("lgShareMsg")?.innerText?.trim()`) };
if(dlFile){
  const src = path.join(dlDir, dlFile);
  const size = pngSize(src);
  R.share.download.size = size;
  fs.copyFileSync(src, path.join(SHOTS, "ledger-share-1080x1350.png"));
}

// copy success
await realClick(page, "#lgCopyText", { wait: 600 });
let clip = null;
try{ clip = await page.evaluate(`navigator.clipboard.readText()`); }catch(e){ clip = "ERR:" + String(e).slice(0,120); }
R.copy = { msg: await page.evaluate(`document.getElementById("lgShareMsg")?.innerText?.trim()`), clipboard: clip, matches: typeof clip === "string" && clip.trim() === modal.text.trim() };

// copy failure fallback: force clipboard reject + execCommand false
await page.evaluate(`(() => {
  window.__origClipWrite = navigator.clipboard.writeText;
  window.__origExec = document.execCommand;
  try { navigator.clipboard.writeText = () => Promise.reject(new Error("denied")); } catch(e) { Object.defineProperty(navigator.clipboard, "writeText", { value: () => Promise.reject(new Error("denied")), configurable: true }); }
  document.execCommand = () => false;
})()`);
await realClick(page, "#lgCopyText", { wait: 700 });
const copyFail = await page.evaluate(`(() => {
  const ta = document.getElementById("lgShareText"); const msg = document.getElementById("lgShareMsg");
  let sel = null; try{ ta.focus(); ta.select(); sel = [ta.selectionStart, ta.selectionEnd, ta.value.length]; }catch(e){ sel = String(e); }
  return { msg: msg?.innerText?.trim(), textareaReadOnly: ta?.readOnly, textLen: ta?.value.length, selection: sel, modalStillOpen: !!document.getElementById("lgShareModal") };
})()`);
R.copyFail = copyFail;
await shot(page, "ledger-copy-fail-390x844.png");
await page.evaluate(`(() => { try{ navigator.clipboard.writeText = window.__origClipWrite; }catch(e){} document.execCommand = window.__origExec; })()`);

// print from modal
const printBefore = await page.evaluate(`window.__printCalls`);
await realClick(page, "#lgPrintFromModal", { wait: 450 });
R.print.printCallsAfterModal = await page.evaluate(`window.__printCalls`);
R.print.modalDelta = R.print.printCallsAfterModal - printBefore;

// Esc closes modal, focus returns to lgShareBtn
await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await page.send("Input.dispatchKeyEvent", { type:"keyUp", key:"Escape", code:"Escape", windowsVirtualKeyCode:27, nativeVirtualKeyCode:27 });
await sleep(450);
R.share.esc = await page.evaluate(`({ modal: !!document.getElementById("lgShareModal"), activeId: document.activeElement?.id, ledger: !!document.getElementById("ledgerPage") })`);

// layouts 320 / 1440
for(const [W,H] of [[320,568],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H); await sleep(550);
  const l = await page.evaluate(`(() => {
    const q = s => document.querySelector(s); const lp = q(".lg-page"), card = q("#ledgerCard");
    const rect = e => { if(!e) return null; const b=e.getBoundingClientRect(); return { l:Math.round(b.left), r:Math.round(b.right), t:Math.round(b.top), b:Math.round(b.bottom), w:Math.round(b.width), h:Math.round(b.height) }; };
    const overflowers = [...document.querySelectorAll(".lg-page *")].filter(e => { const cs=getComputedStyle(e); if(cs.display==="none" || cs.position==="fixed") return false; const b=e.getBoundingClientRect(); return b.width>1 && b.height>1 && (b.right > innerWidth + 1 || b.left < -1); }).map(e => ({tag:e.tagName,id:e.id,cls:String(e.className).slice(0,30),l:Math.round(e.getBoundingClientRect().left),r:Math.round(e.getBoundingClientRect().right)})).slice(0,6);
    return { vp:[innerWidth,innerHeight], docSW:document.documentElement.scrollWidth, hOverflow:document.documentElement.scrollWidth > innerWidth + 1, page:rect(lp), pageSW:lp?.scrollWidth, pageCW:lp?.clientWidth, pageSH:lp?.scrollHeight, pageCH:lp?.clientHeight, card:rect(card), overflowers, main: q(".lg-main")?.innerText.replace(/\\s+/g," ").trim() };
  })()`);
  await shot(page, `ledger-data-${tag}.png`);
  R.layouts[tag] = l;
}

// back to ending (history back)
await viewport(page, 390, 844); await sleep(300);
await realClick(page, "#lgBackBtn", { wait: 900 });
R.back = await page.evaluate(`({ url: location.href, ending: !!document.querySelector(".ending-overlay"), ledger: !!document.getElementById("ledgerPage"), home: !!document.querySelector(".home") })`);

R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length, failures: rec.failures.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "ledger.json"), JSON.stringify(R, null, 2));
console.log("PLAY", JSON.stringify({ ending, steps, judged, fallbacks, wasteDone, retDone, sellDone, processDone, normalDiscard, actionCounts: saveInfo.actionCounts, truthCounts: saveInfo.truthCounts, logLen: saveInfo.logLen }));
console.log("KEYS", JSON.stringify(saveInfo.keys));
console.log("STATS", JSON.stringify({ X, Y, Z, wastedSafe: saveInfo.wastedSafe, discardAll: saveInfo.discardAll, retAll: saveInfo.retAll, normalDiscard: saveInfo.normalDiscard, safeDiscard: saveInfo.safeDiscard, safeRet: saveInfo.safeRet, unsafeRet: saveInfo.unsafeRet, sell: saveInfo.sell, process: saveInfo.process }));
console.log("ENDING", JSON.stringify(endingInfo));
console.log("LEDGER", JSON.stringify({ chip:ledgerInfo.chip, main:ledgerInfo.main, desc:ledgerInfo.desc, estimate:ledgerInfo.estimate, nums:ledgerInfo.nums, printSheetText:ledgerInfo.printSheetText, printSheetDisplay:ledgerInfo.printSheetDisplay, buttons:ledgerInfo.buttons, overflow:ledgerInfo.overflow }));
console.log("PRINT", JSON.stringify(R.print));
console.log("SHARE", JSON.stringify({ modal:{...modal, text: modal.text.slice(0,220)+"..."}, download:R.share.download, esc:R.share.esc }));
console.log("COPY", JSON.stringify(R.copy));
console.log("COPYFAIL", JSON.stringify(R.copyFail));
console.log("LAYOUTS", JSON.stringify(R.layouts));
console.log("BACK", JSON.stringify(R.back));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
