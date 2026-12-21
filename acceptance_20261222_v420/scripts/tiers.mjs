import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, overflowInfo } from "./audit_lib.mjs";
const teacher = JSON.parse(fs.readFileSync(path.join(OUT, "teacher.json"), "utf8"));
const rec0 = teacher.receipts[0];
function b64url(obj){ return Buffer.from(JSON.stringify(obj), "utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
const payload = JSON.parse(Buffer.from(rec0.split("-")[1].replace(/-/g,"+").replace(/_/g,"/"), "base64").toString("utf8"));
const out = {};
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page); await viewport(page, 1440, 900);
await goto(page, BASE + "?lesson=result", 1600); await clearStorage(page); await goto(page, BASE + "?lesson=result", 1600);
await waitFor(page, `!!document.getElementById("fcReport")`, 8000); await sleep(400);

async function importReceipts(list){
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(list.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await page.evaluate(`document.getElementById("fcImportCheck")?.click()`); await sleep(700);
  const prev = await page.evaluate(`(document.getElementById("fcImportMsg")||{}).textContent||""`);
  const btn = await page.evaluate(`(() => { const b = document.getElementById("fcImportConfirm"); if(!b) return null; b.click(); return true; })()`);
  await sleep(900);
  return { prev, confirmBtn: !!btn };
}
// n=1
out.n1Import = await importReceipts([rec0]);
out.n1 = await page.evaluate(`(() => { const t = document.getElementById("fcReport").innerText; return { meta: document.getElementById("fcResultMeta")?.textContent?.trim(), len: t.length, hasRawOnly: /n<5：只列原始记录/.test(t), hasRawTable: /原始记录（匿名编号，原始得分）/.test(t), hasMeans: /前后测均分/.test(t), hasMeanValue: /前测均分\\s*\\n?\\s*\\d/.test(t), hasSmall: /小样本/.test(t), hasNoPair: /暂无有效配对/.test(t), excerpt: t.replace(/\\s+/g," ").slice(0, 700) }; })()`);
await shot(page, "teacher-result-n1-1440x900.png");
// clear then n=10 synthesized varied receipts
await page.evaluate(`document.getElementById("fcClearData")?.click()`); await sleep(500);
const bases = ["smell","mold","touch","date","cut"];
const acts = ["sell","process","discard","ret","keep"];
const list10 = [];
for(let i=0;i<10;i++){
  const p = JSON.parse(JSON.stringify(payload));
  p.aid = `fcl_20261222_${String(i).padStart(4,"0")}_abcd`;
  p.id = `K-T${String(i).padStart(3,"0")}`;
  p.pre = Array.from({length:5},(_,q)=>[bases[(q+i)%5], acts[(q+i)%5]]);
  p.post = Array.from({length:5},(_,q)=>[bases[(q+i+2)%5], acts[(q+i+2)%5]]);
  p.fb = [2,3,4,3,2];
  list10.push("FC1-" + b64url(p));
}
out.n10Import = await importReceipts(list10);
out.n10 = await page.evaluate(`(() => { const t = document.getElementById("fcReport").innerText; return { meta: document.getElementById("fcResultMeta")?.textContent?.trim(), len: t.length, hasRawOnly: /n<5：只列原始记录/.test(t), hasMeans: /前测均分/.test(t), hasPerQ: /逐题正确率/.test(t), hasTop3: /Top 3 错题/.test(t), hasSmall: /小样本/.test(t), hasNoPair: /暂无有效配对/.test(t), hasLimits: /不报告 p 值/.test(t), excerpt: t.replace(/\\s+/g," ").slice(0, 900) }; })()`);
await shot(page, "teacher-result-n10-1440x900.png");
out.overflow = await overflowInfo(page);
out.err = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
fs.writeFileSync(path.join(OUT, "teacher-tiers.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 4000));
page.close(); proc.kill("SIGKILL"); process.exit(0);
