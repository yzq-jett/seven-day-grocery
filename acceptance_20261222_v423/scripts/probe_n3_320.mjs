import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, setup, viewport, goto, clearStorage, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page); const rec = makeRecorder(page);
const R = {};
try{
  await viewport(page, 320, 568);
  await goto(page, BASE + "?lesson=result", 1600); await clearStorage(page); await goto(page, BASE + "?lesson=result", 1600);
  await waitFor(page, `!!document.getElementById("fcReport")`, 8000); await sleep(400);
  async function imp(list){ await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(list.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("fcImportCheck").click(); })()`); await sleep(600); await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(800); }
  await imp(OLD.slice(0,3));
  R.n3 = await page.evaluate(`({ innerW:innerWidth, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, hasTwoCol:!!document.querySelector(".fc-two-col"), hasRaw:!!document.querySelector(".fc-raw-table") })`);
  await page.evaluate(`document.getElementById("fcClearData")?.click()`); await sleep(500);
  await imp(OLD);
  R.n6 = await page.evaluate(`({ innerW:innerWidth, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, hasTwoCol:!!document.querySelector(".fc-two-col") })`);
  R.cols = await page.evaluate(`(() => { const two=document.querySelector(".fc-two-col"); const kids=[...two.children].map(d=>{ const r=d.getBoundingClientRect(); return { w:Math.round(r.width), right:Math.round(r.right), html:d.innerHTML.replace(/\\s+/g," ").slice(0,120), sw:d.scrollWidth, cw:d.clientWidth }; }); const bars=[...two.querySelectorAll(".fc-bars > div")].slice(0,3).map(d=>{ const r=d.getBoundingClientRect(); return { w:Math.round(r.width), sw:d.scrollWidth, cw:d.clientWidth, text:d.innerText.replace(/\\s+/g," ").slice(0,50), ws:[...d.children].map(c=>getComputedStyle(c).whiteSpace) }; }); return { gridCols:getComputedStyle(two).gridTemplateColumns, twoW:Math.round(two.getBoundingClientRect().width), kids, bars }; })()`);
  await viewport(page, 390, 844); await sleep(300);
  R.n6at390 = await page.evaluate(`({ innerW:innerWidth, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth })`);
  fs.writeFileSync(path.join(OUT,"probe-n3-320.json"), JSON.stringify(R,null,2));
  console.log(JSON.stringify(R,null,1));
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
