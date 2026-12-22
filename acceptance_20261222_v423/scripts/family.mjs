import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, errSummary, setup, viewport, goto, clearStorage, shot, waitFor, realClick, printToPDF, overflowInfo, keyPress } from "/tmp/audit7/audit_lib.mjs";

const tag = process.argv[2] || "390x844";
const [W, H] = tag.split("x").map(Number);
const result = { tag, steps: [], errors: {} };

const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, W, H);

const dlDir = fs.mkdtempSync("/tmp/qcr420-dl-");
await page.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir, eventsEnabled: true });
try{ await page.send("Browser.grantPermissions", { origin: BASE.replace(/\/$/, ""), permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }); }catch(e){}

const step = (name, data) => { result.steps.push({ name, ...data }); };

// ---------- landing ----------
await goto(page, BASE + "?family=1", 1200);
await clearStorage(page);
await goto(page, BASE + "?family=1", 1400);
await waitFor(page, `!!document.getElementById("fmStartBtn")`);
const landing = await page.evaluate(`(() => ({
  title: document.querySelector(".fc-h1")?.textContent?.trim(),
  subtitle: document.querySelector(".fm-subtitle")?.textContent?.trim(),
  hasStart: !!document.getElementById("fmStartBtn"),
  hasPrintBtn: !!document.getElementById("fmPrintBtn"),
  hasPrintLink: !!document.getElementById("fmPrintLink"),
  text: document.querySelector(".fm-landing-card")?.innerText?.slice(0, 900),
  overflow: (() => { const iw = innerWidth, d = document.documentElement; return { iw, scrollW: d.scrollWidth, hOverflow: d.scrollWidth > iw + 1 }; })()
}))()`);
await shot(page, `family-landing-${tag}.png`);
step("landing", landing);

// ---------- 3 questions ----------
await realClick(page, "#fmStartBtn");
await waitFor(page, `!!document.querySelector(".fm-basis-opts .fm-opt")`);
const questions = [];
for(let q = 0; q < 3; q++){
  const info = await page.evaluate(`(() => ({
    kicker: document.querySelector(".fc-topbar .fc-kicker")?.textContent?.trim(),
    name: document.querySelector(".fc-qname")?.textContent?.trim(),
    story: document.querySelector(".fm-story")?.textContent?.trim(),
    clues: [...document.querySelectorAll(".fc-info-chips span")].map(e => e.textContent.trim()),
    basisCount: document.querySelectorAll(".fm-basis-opts .fm-opt").length,
    actionCount: document.querySelectorAll(".fm-action-opts .fm-opt").length,
    actionDisabledBefore: [...document.querySelectorAll(".fm-action-opts .fm-opt")].filter(b => b.disabled).length,
    nextDisabledBefore: !!document.getElementById("fmNext")?.disabled,
    nextText: document.getElementById("fmNext")?.textContent?.trim(),
    prevDisabled: !!document.getElementById("fmPrev")?.disabled
  }))()`);
  await shot(page, `family-q${q+1}-before-${tag}.png`);
  // pick basis (rotate), then action
  const bIdx = q % 5, aIdx = (q + 1) % 5;
  await realClick(page, `.fm-basis-opts .fm-opt[data-b]:nth-child(${bIdx+1})`);
  await sleep(250);
  const afterBasis = await page.evaluate(`(() => ({
    actionDisabledAfterBasis: [...document.querySelectorAll(".fm-action-opts .fm-opt")].filter(b => b.disabled).length,
    nextDisabled: !!document.getElementById("fmNext")?.disabled,
    basisOn: document.querySelectorAll(".fm-basis-opts .fm-opt.on").length
  }))()`);
  await realClick(page, `.fm-action-opts .fm-opt[data-a]:nth-child(${aIdx+1})`);
  await sleep(250);
  const afterAction = await page.evaluate(`(() => ({
    actionOn: document.querySelectorAll(".fm-action-opts .fm-opt.on").length,
    nextDisabled: !!document.getElementById("fmNext")?.disabled,
    nextText: document.getElementById("fmNext")?.textContent?.trim()
  }))()`);
  if(q === 2) await shot(page, `family-q${q+1}-filled-${tag}.png`);
  info.afterBasis = afterBasis;
  info.afterAction = afterAction;
  questions.push(info);
  await realClick(page, "#fmNext");
  await sleep(450);
}
result.questions = questions;

// ---------- result / receipt ----------
const gotResult = await waitFor(page, `!!document.getElementById("fmReceiptCode")`, 6000);
const res = await page.evaluate(`(() => {
  const ta = document.getElementById("fmReceiptCode");
  return {
    gotResult: !!ta,
    receipt: ta ? ta.value : "",
    reviews: [...document.querySelectorAll(".fm-review")].map(a => ({
      title: a.querySelector("h3")?.textContent?.trim(),
      pick: a.querySelector(".fm-pick b")?.textContent?.trim(),
      ref: a.querySelector(".fm-ref b")?.textContent?.trim(),
      note: a.querySelector(".fm-note")?.textContent?.trim() || "",
      why: a.querySelector(".fm-why")?.textContent?.trim()?.slice(0, 120),
      source: a.querySelector(".fm-source")?.textContent?.trim()
    })),
    inputCount: document.querySelectorAll("input, select").length,
    textareaCount: document.querySelectorAll("textarea").length,
    localStorageKeys: Object.keys(localStorage).sort(),
    storageDump: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)?.slice(0, 300)])),
    overflow: (() => { const iw = innerWidth, d = document.documentElement; return { iw, scrollW: d.scrollWidth, hOverflow: d.scrollWidth > iw + 1, docH: d.scrollHeight }; })()
  };
})()`);
await shot(page, `family-result-${tag}.png`);

// decode payload
try{
  const body = res.receipt.replace(/^FM1-/, "");
  const dec = Buffer.from(body.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  res.decoded = dec;
}catch(e){ res.decodeErr = String(e); }

// copy
await realClick(page, "#fmCopyReceipt");
await sleep(700);
res.copyMsg = await page.evaluate(`document.getElementById("fmCopyMsg")?.textContent?.trim()`);
let clip = null;
try{ clip = await page.evaluate(`navigator.clipboard.readText()`); }catch(e){ clip = "ERR:" + String(e).slice(0, 120); }
res.clipboard = clip;
res.clipboardMatches = typeof clip === "string" && clip.trim() === res.receipt.trim();

// download txt
await realClick(page, "#fmDownloadReceipt");
let dlFile = null;
for(let i = 0; i < 40; i++){
  const files = fs.readdirSync(dlDir).filter(f => !f.endsWith(".crdownload"));
  if(files.length){ dlFile = files[0]; break; }
  await sleep(150);
}
res.downloadFile = dlFile;
if(dlFile){
  const content = fs.readFileSync(path.join(dlDir, dlFile), "utf8");
  res.downloadContentLen = content.length;
  res.downloadMatches = content.trim() === res.receipt.trim();
  fs.copyFileSync(path.join(dlDir, dlFile), path.join(SHOTS, `family-receipt-${tag}.txt`));
}
step("result", { gotResult, res });

// ---------- print page ----------
await realClick(page, "#fmResultPrintBtn");
await waitFor(page, `!!document.getElementById("fmPrintNow")`, 6000);
await sleep(500);
const printPage = await page.evaluate(`(() => {
  const sheets = [...document.querySelectorAll(".a5-sheet")].map(s => {
    const r = s.getBoundingClientRect();
    return { id: s.id, cls: s.className, wPx: Math.round(r.width*10)/10, hPx: Math.round(r.height*10)/10, wMm: Math.round(r.width/96*25.4*10)/10, hMm: Math.round(r.height/96*25.4*10)/10, top: Math.round(r.top), bottom: Math.round(r.bottom) };
  });
  return {
    url: location.href,
    toolbarTitle: document.querySelector(".fm-print-toolbar h1")?.textContent?.trim(),
    hint: document.querySelector(".fm-print-hint")?.textContent?.trim(),
    sheets,
    inputs: document.querySelectorAll(".fm-print-stage input, .fm-print-stage textarea, .fm-print-stage select").length,
    frontText: document.getElementById("a5Front")?.innerText,
    backText: document.getElementById("a5Back")?.innerText,
    printNowBtn: !!document.getElementById("fmPrintNow"),
    overflow: (() => { const iw = innerWidth, d = document.documentElement; return { iw, scrollW: d.scrollWidth, hOverflow: d.scrollWidth > iw + 1, docH: d.scrollHeight }; })()
  };
})()`);
await shot(page, `family-print-top-${tag}.png`);
await page.evaluate(`document.getElementById("a5Back")?.scrollIntoView({block:"start"})`);
await sleep(350);
await shot(page, `family-print-back-${tag}.png`);
await page.evaluate(`window.scrollTo(0,0)`);
await sleep(200);

// stub print & click
await page.evaluate(`(() => { window.__printCalls = 0; window.print = () => { window.__printCalls++; }; })()`);
await realClick(page, "#fmPrintNow");
printPage.printCalls = await page.evaluate(`window.__printCalls`);

const pdfFile = path.join(OUT, `family-A5-${tag}.pdf`);
await printToPDF(page, pdfFile);
printPage.pdfFile = pdfFile;
step("printPage", printPage);

// back to family
await realClick(page, "#fmPrintBackFamily");
await sleep(800);
const backUrl = await page.evaluate(`location.href`);
const backLanded = await waitFor(page, `!!document.getElementById("fmStartBtn") || !!document.getElementById("fmContinueBtn") || !!document.getElementById("fmReceiptCode")`, 5000);
result.backToFamily = { backUrl, backLanded };

// ---------- teacher family import (only 1440 run to save time, or both) ----------
if(tag === "1440x900"){
  resetRec(rec);
  await goto(page, BASE + "?lesson=result", 1200);
  await clearStorage(page);
  await goto(page, BASE + "?lesson=result", 1400);
  await waitFor(page, `!!document.getElementById("fcFamilyImportText")`, 6000);
  const teacherFam = {};
  teacherFam.before = await page.evaluate(`(() => ({
    total: document.getElementById("fcFamilyTotal")?.textContent?.trim(),
    sub: document.getElementById("fcFamilySub")?.textContent?.trim(),
    reportHasFamily: /家庭参与份数/.test(document.getElementById("fcReport")?.innerText || "")
  }))()`);
  // paste FM1 receipt
  await page.evaluate(`(() => { const t = document.getElementById("fcFamilyImportText"); t.value = ${JSON.stringify(res.receipt)}; t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await realClick(page, "#fcFamilyImportBtn");
  await sleep(600);
  teacherFam.afterImport = await page.evaluate(`(() => ({
    msg: document.getElementById("fcFamilyImportMsg")?.textContent?.trim(),
    result: document.getElementById("fcFamilyImportResult")?.innerText?.trim(),
    total: document.getElementById("fcFamilyTotal")?.textContent?.trim(),
    sub: document.getElementById("fcFamilySub")?.textContent?.trim(),
    eq: document.getElementById("fcFamilyEq")?.textContent?.trim(),
    storage: localStorage.getItem("qcr_familycard_v1"),
    reportFamilyText: (document.getElementById("fcReport")?.innerText || "").match(/家庭参与份数[\\s\\S]{0,160}/)?.[0]
  }))()`);
  await shot(page, `teacher-family-import-${tag}.png`);
  // duplicate
  await realClick(page, "#fcFamilyImportBtn");
  await sleep(500);
  teacherFam.afterDuplicate = await page.evaluate(`(() => ({
    msg: document.getElementById("fcFamilyImportMsg")?.textContent?.trim(),
    result: document.getElementById("fcFamilyImportResult")?.innerText?.trim(),
    total: document.getElementById("fcFamilyTotal")?.textContent?.trim()
  }))()`);
  // FC1 receipt rejected in family import
  await page.evaluate(`(() => { const t = document.getElementById("fcFamilyImportText"); t.value = "FC1-eyJ2IjoxfQ"; t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await realClick(page, "#fcFamilyImportBtn");
  await sleep(500);
  teacherFam.afterFC1 = await page.evaluate(`(() => ({
    msg: document.getElementById("fcFamilyImportMsg")?.textContent?.trim(),
    result: document.getElementById("fcFamilyImportResult")?.innerText?.trim(),
    total: document.getElementById("fcFamilyTotal")?.textContent?.trim()
  }))()`);
  // paper count
  await page.evaluate(`(() => { const p = document.getElementById("fcFamilyPaper"); p.value = "5"; p.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await sleep(600);
  teacherFam.afterPaper = await page.evaluate(`(() => ({
    total: document.getElementById("fcFamilyTotal")?.textContent?.trim(),
    sub: document.getElementById("fcFamilySub")?.textContent?.trim(),
    eq: document.getElementById("fcFamilyEq")?.textContent?.trim(),
    storage: localStorage.getItem("qcr_familycard_v1"),
    reportFamilyText: (document.getElementById("fcReport")?.innerText || "").match(/家庭参与份数[\\s\\S]{0,160}/)?.[0]
  }))()`);
  await viewport(page, 390, 844);
  await sleep(400);
  teacherFam.mobileOverflow = await overflowInfo(page);
  await page.evaluate(`document.getElementById("fcFamilyImportText")?.scrollIntoView({block:"center"})`);
  await sleep(300);
  await shot(page, `teacher-family-390x844.png`);
  teacherFam.err = { consoleErrors: rec.consoleErrors.length, logErrors: rec.logErrors.length, exceptions: rec.exceptions.length, resp4xx: rec.responses.length, api: rec.apiRequests.length };
  result.teacherFamily = teacherFam;
}

result.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice(), dialogs: rec.dialogs.slice() };
result.errSummary = { consoleErrors: rec.consoleErrors.length, logErrors: rec.logErrors.length, exceptions: rec.exceptions.length, resp4xx: rec.responses.length, api: rec.apiRequests.length };
fs.writeFileSync(path.join(OUT, `family-${tag}.json`), JSON.stringify(result, null, 2));
console.log("DONE", tag, JSON.stringify({
  receiptHead: res.receipt.slice(0, 16), receiptLen: res.receipt.length, copyMsg: res.copyMsg, clipMatch: res.clipboardMatches,
  dl: res.downloadFile, dlMatch: res.downloadMatches, sheets: printPage.sheets.map(s => [s.id, s.wMm, s.hMm]), printCalls: printPage.printCalls,
  overflowLanding: landing.overflow.hOverflow, overflowResult: res.overflow.hOverflow, overflowPrint: printPage.overflow.hOverflow,
  keys: res.localStorageKeys, back: result.backToFamily,
  teacherFam: result.teacherFamily ? { afterImport: result.teacherFamily.afterImport, dup: result.teacherFamily.afterDuplicate, fc1: result.teacherFamily.afterFC1, paper: result.teacherFamily.afterPaper, mob: result.teacherFamily.mobileOverflow?.hOverflow, err: result.teacherFamily.err } : null,
  err: result.errSummary
}));
page.close();
proc.kill("SIGKILL");
process.exit(0);
