import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, printToPDF, overflowInfo } from "/tmp/audit7/audit_lib.mjs";

const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
const NEW_REAL = fs.readFileSync("/tmp/audit7/lesson_receipt.txt", "utf8").trim();
function decode(r){ const b=r.split("-",1)[0]==="FC1"?r.slice(4):r.slice(4); const s=b.replace(/-/g,"+").replace(/_/g,"/"); return JSON.parse(Buffer.from(s,"base64").toString("utf8")); }
const ALPH="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function code(i){ let s=""; let x=i; for(let k=0;k<4;k++){ s=ALPH[x%ALPH.length]+s; x=Math.floor(x/ALPH.length); } return "K-"+s; }
function b64url(obj){ return Buffer.from(JSON.stringify(obj), "utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function mk(basePayload, {aid, id, pre, post, fb=[2,3,4,3,2], m6}={}){
  const p = JSON.parse(JSON.stringify(basePayload));
  p.aid = aid; p.id = id; p.d = "2026-12-22"; p.pre = pre; p.post = post; p.fb = fb;
  if(m6 === null){ delete p.game.m6s; delete p.game.m6w; }
  else if(m6){ p.game.m6s = m6.s; p.game.m6w = m6.w; }
  return "FC1-" + b64url(p);
}
const baseOld = decode(OLD[0]);
// independent expectation model
const Q = [
  { id:"Q1", item:"chocolate", basis:"mold", accepted:["sell"], m:"M1", mWrong:["discard"], itemLabel:"Q1 白霜巧克力", key:"外观霉斑 / 直接卖" },
  { id:"Q2", item:"egg", basis:"cut", accepted:["process"], m:"M2", mWrong:["sell","keep"], itemLabel:"Q2 溏心蛋", key:"切开看 / 加工出售（彻底加热）" },
  { id:"Q3", item:"lotus", basis:"smell", accepted:["discard"], m:"M3", mWrong:["sell","process","keep"], itemLabel:"Q3 颜色很白的莲藕", key:"气味 / 扔掉" },
  { id:"Q4", item:"woodear", basis:"date", accepted:["discard"], m:"M4", mWrong:["sell","process","keep"], itemLabel:"Q4 泡了一夜的黑木耳", key:"日期 / 扔掉（看时长）" },
  { id:"Q5", item:"flour1", basis:"touch", accepted:["ret","discard"], m:"M5", mWrong:["sell","process","keep"], itemLabel:"Q5 结块面粉", key:"触感 / 退货或扔掉均正确" }
];
function expect(receipts){
  const n = receipts.length;
  const m = {}; Q.forEach(q => m[q.m] = { preWrong:0, postWrong:0 });
  const pts = []; Q.forEach((q,qi) => { ["basis","action"].forEach((dim,di) => pts.push({ order:qi*2+di, questionId:q.id, itemLabel:q.itemLabel, dim, dimLabel:di===0?"依据":"处置", preWrong:0, postWrong:0, answerKey:q.key })); });
  let observed=0, wrong=0;
  receipts.forEach(r => {
    const p = decode(r);
    Q.forEach((q,qi) => {
      const pre = p.pre[qi], post = p.post[qi];
      if(q.mWrong.includes(pre[1])) m[q.m].preWrong++;
      if(q.mWrong.includes(post[1])) m[q.m].postWrong++;
      const pb = pts[qi*2], pa = pts[qi*2+1];
      if(pre[0] !== q.basis) pb.preWrong++; if(post[0] !== q.basis) pb.postWrong++;
      if(!q.accepted.includes(pre[1])) pa.preWrong++; if(!q.accepted.includes(post[1])) pa.postWrong++;
    });
    if(p.game && (p.game.m6s===0||p.game.m6s===1) && p.game.m6s===1){ observed++; if(p.game.m6w===1) wrong++; }
  });
  const top3 = n>=5 ? pts.slice().sort((a,b)=>b.postWrong-a.postWrong || b.preWrong-a.preWrong || a.order-b.order).slice(0,3) : [];
  const rows = ["M1","M2","M3","M4","M5"].map(k => ({ code:k, ...m[k] }));
  const m6 = { observed, wrong, available: observed>0 };
  const acts = { A:{targets:["M1","M6"]}, B:{targets:["M2","M4"]}, C:{targets:["M3","M5"]} };
  const matched = {}; for(const [k,a] of Object.entries(acts)){ matched[k] = n>=5 && a.targets.some(t => t==="M6" ? (observed>0 && wrong>0) : (m[t].postWrong>0)); }
  const pq = Q.map((q,qi) => { let preBoth=0, postBoth=0; receipts.forEach(r=>{ const p=decode(r); if(p.pre[qi][0]===q.basis && q.accepted.includes(p.pre[qi][1])) preBoth++; if(p.post[qi][0]===q.basis && q.accepted.includes(p.post[qi][1])) postBoth++; }); return { id:q.id, preBoth, postBoth }; });
  return { n, m, rows, pts, top3, m6, matched, pq };
}

// controlled datasets
const r = (arr) => arr; // readability
const MAIN = [
  { pre:[["smell","discard"],["smell","process"],["smell","sell"],["smell","sell"],["smell","sell"]], post:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["touch","ret"]], m6:{s:1,w:1} },
  { pre:[["mold","discard"],["cut","discard"],["smell","ret"],["date","ret"],["touch","ret"]], post:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["touch","discard"]], m6:{s:1,w:0} },
  { pre:[["mold","keep"],["mold","keep"],["smell","keep"],["date","keep"],["touch","keep"]], post:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["touch","discard"]], m6:{s:1,w:1} },
  { pre:[["smell","process"],["cut","sell"],["smell","process"],["date","process"],["touch","sell"]], post:[["smell","process"],["cut","sell"],["smell","process"],["date","process"],["touch","sell"]], m6:{s:1,w:0} },
  { pre:[["smell","discard"],["cut","sell"],["smell","sell"],["date","sell"],["touch","sell"]], post:[["mold","discard"],["cut","discard"],["smell","ret"],["date","ret"],["touch","ret"]], m6:{s:1,w:1} },
  { pre:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["touch","ret"]], post:[["smell","keep"],["cut","keep"],["smell","keep"],["date","keep"],["touch","keep"]], m6:null },
  { pre:[["mold","discard"],["cut","sell"],["smell","sell"],["date","sell"],["touch","sell"]], post:[["mold","discard"],["cut","sell"],["smell","sell"],["date","sell"],["touch","sell"]], m6:null },
  { pre:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["touch","ret"]], post:[["mold","ret"],["cut","ret"],["smell","ret"],["date","ret"],["touch","ret"]], m6:{s:0,w:0} },
  { pre:[["smell","sell"],["smell","process"],["smell","discard"],["smell","discard"],["smell","ret"]], post:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["touch","discard"]], m6:{s:1,w:1} },
  { pre:[["mold","discard"],["cut","keep"],["smell","process"],["date","keep"],["touch","process"]], post:[["mold","discard"],["cut","discard"],["smell","ret"],["date","sell"],["touch","discard"]], m6:null }
];
const mainReceipts = MAIN.map((x,i) => mk(baseOld, { aid:`fcl_20261222_v423main_${String(i).padStart(2,"0")}`, id:code(100+i), pre:x.pre, post:x.post, m6:x.m6 }));
const LEGACY10 = Array.from({length:10}, (_,i) => mk(baseOld, { aid:`fcl_20261222_v423old_${String(i).padStart(2,"0")}`, id:code(200+i), pre:baseOld.pre, post:baseOld.post, m6:null }));
const N10B = Array.from({length:10}, (_,i) => mk(baseOld, { aid:`fcl_20261222_v423q5_${String(i).padStart(2,"0")}`, id:code(300+i), pre:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["smell","sell"]], post:[["mold","sell"],["cut","process"],["smell","discard"],["date","discard"],["smell","sell"]], m6:null }));

const R = { import:{}, cases:{}, pdfs:[], errors:{}, legacy:{ oldKeys:Object.keys(baseOld.game), oldHasM6s:Object.prototype.hasOwnProperty.call(baseOld.game,"m6s") } };
const { proc, wsUrl } = await launch(["--window-size=1440,900"]);
const page = await connect(wsUrl); const rec = makeRecorder(page); await setup(page); await viewport(page, 1440, 900);
async function importReceipts(list){
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(list.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await page.evaluate(`document.getElementById("fcImportCheck")?.click()`); await sleep(700);
  const prev = await page.evaluate(`(document.getElementById("fcImportMsg")||{}).textContent||""`);
  const preview = await page.evaluate(`(document.getElementById("fcImportPreview")||{}).innerText?.replace(/\\s+/g," ").slice(0,300)||""`);
  const btn = await page.evaluate(`(() => { const b = document.getElementById("fcImportConfirm"); if(!b) return null; b.click(); return true; })()`);
  await sleep(900);
  return { prev, preview, confirmBtn: !!btn };
}
async function clearData(){ await page.evaluate(`document.getElementById("fcClearData")?.click()`); await sleep(650); }
async function snapshot(label){
  return await page.evaluate(`(() => {
    const q = s => document.querySelector(s);
    const r = q("#fcReport");
    const rows = [...document.querySelectorAll(".fc-mis-table tr[data-mis]")].map(tr => ({ mis:tr.dataset.mis, cells:[...tr.children].map(td => td.innerText.replace(/\\s+/g," ").trim()) }));
    const banner = q(".fc-mis-banner");
    const top = q("ol.fc-mis-top");
    const acts = [...document.querySelectorAll(".fc-mis-activity")].map(d => ({ id:d.dataset.activity, matched:d.dataset.matched, summary:(d.querySelector("summary")?.innerText||"").replace(/\\s+/g," ").trim(), body:(d.querySelector(".fc-mis-act-body")?.textContent||"").replace(/\\s+/g," ").trim() }));
    const tables = [...document.querySelectorAll("#fcReport table")].map(t => ({ caption:(t.querySelector("caption")?.innerText||"").replace(/\\s+/g," ").trim(), rows:[...t.querySelectorAll("tbody tr")].map(tr => [...tr.children].map(td => td.innerText.replace(/\\s+/g," ").trim())) }));
    const txt = r ? r.innerText : "";
    return {
      label:${JSON.stringify(label)},
      meta: (q("#fcResultMeta")||{}).textContent||"",
      reportText: txt,
      banner: banner ? { tier:banner.dataset.tier, text:banner.innerText.replace(/\\s+/g," ").trim() } : null,
      rows,
      m6Note: (q(".fc-mis-m6-note")?.innerText||"").replace(/\\s+/g," ").trim(),
      footnote: (q("#fcMisconceptionMap > .fc-report-note:last-child")?.innerText||"").replace(/\\s+/g," ").trim(),
      hasTop3: !!top,
      top3: top ? [...top.querySelectorAll("li")].map(li => ({ rank:li.dataset.rank, text:li.innerText.replace(/\\s+/g," ").trim() })) : [],
      top3Title: (() => { const hs=[...document.querySelectorAll("#fcReport h4.fc-mis-sub")].map(h=>h.innerText.replace(/\\s+/g," ").trim()); return hs; })(),
      rawCounts: [...document.querySelectorAll(".fc-mis-counts li")].map(li => li.innerText.replace(/\\s+/g," ").trim()),
      activities: acts,
      activitiesNote: (q(".fc-mis-act-wrap > .fc-report-note")?.innerText||"").replace(/\\s+/g," ").trim(),
      limits: [...document.querySelectorAll(".fc-report-limits li")].map(li => li.innerText.replace(/\\s+/g," ").trim()),
      advice: [...document.querySelectorAll(".fc-report-advice li")].map(li => li.innerText.replace(/\\s+/g," ").trim()),
      tables,
      overflow: { iw:innerWidth, docSW:document.documentElement.scrollWidth, hOverflow:document.documentElement.scrollWidth>innerWidth+1 }
    };
  })()`);
}
function compare(label, snap, exp, tier){
  const out = { label, tier, issues: [] };
  const n = exp.n;
  if(snap.banner?.tier !== tier) out.issues.push(`banner tier ${snap.banner?.tier} != ${tier}`);
  if(!snap.meta.includes(`n=${n} 份有效配对`)) out.issues.push(`meta n mismatch: ${snap.meta}`);
  // M rows
  if(n===0){
    if(snap.rows.length!==0) out.issues.push(`n=0 should not render M table rows: ${snap.rows.length}`);
    if(snap.hasTop3) out.issues.push("n=0 Top3 shown");
    if(snap.rawCounts.length!==0) out.issues.push("n=0 rawCounts shown");
  }
  if(n>0) for(const er of exp.rows){
    const dr = snap.rows.find(x => x.mis === er.code);
    if(!dr){ out.issues.push(`missing row ${er.code}`); continue; }
    const preCell = dr.cells[1], postCell = dr.cells[2];
    const preOk = preCell.startsWith(`${er.preWrong}/${n}`), postOk = postCell.startsWith(`${er.postWrong}/${n}`);
    if(!preOk) out.issues.push(`${er.code} pre cell "${preCell}" != ${er.preWrong}/${n}`);
    if(!postOk) out.issues.push(`${er.code} post cell "${postCell}" != ${er.postWrong}/${n}`);
    const hasPct = preCell.includes("%");
    if(n>=5 && !hasPct) out.issues.push(`${er.code} n=${n} missing % in pre cell`);
    if(n<5 && hasPct) out.issues.push(`${er.code} n=${n} should not show %`);
  }
  const m6row = snap.rows.find(x => x.mis === "M6");
  if(n===0){
    if(snap.rows.length) out.issues.push("n=0 unexpected rows");
  }else if(!m6row) out.issues.push("missing M6 row");
  else {
    if(m6row.cells[1] !== "—" || m6row.cells[2] !== "—" || m6row.cells[3] !== "—") out.issues.push(`M6 row pre/post/change cells not —: ${JSON.stringify(m6row.cells)}`);
    const desc = m6row.cells[0];
    const trialTxt = "未记录";
    const gameTxt = exp.m6.observed>0 ? `${exp.m6.wrong}/${exp.m6.observed}` : "未记录";
    if(!desc.includes(`试吃关：${trialTxt}`)) out.issues.push(`M6 desc trial text unexpected: ${desc}`);
    if(!desc.includes(`游戏日志：${gameTxt}`)) out.issues.push(`M6 desc game text "${gameTxt}" not in: ${desc}`);
  }
  const m6Note = snap.m6Note;
  if(exp.m6.observed===0){
    if(!/未记录/.test(m6Note)) out.issues.push("M6 note missing 未记录");
    if(/\d+\/\d+/.test(m6Note)) out.issues.push(`M6 note has fabricated ratio: ${m6Note}`);
  }else{
    const expectFrag = `${exp.m6.wrong}/${exp.m6.observed}`;
    if(!m6Note.includes(expectFrag)) out.issues.push(`M6 note missing ${expectFrag}: ${m6Note}`);
    if(n<5 && m6Note.includes("%")) out.issues.push(`M6 note shows % at n<5: ${m6Note}`);
    if(exp.m6.observed>=5 && !m6Note.includes("%")) out.issues.push(`M6 note missing % at observed>=5: ${m6Note}`);
  }
  // top3
  if(n>=5){
    if(!snap.hasTop3) out.issues.push("Top3 missing at n>=5");
    else {
      if(snap.top3.length !== 3) out.issues.push(`Top3 length ${snap.top3.length}`);
      exp.top3.forEach((e,i) => {
        const got = snap.top3[i]?.text || "";
        const head = `${i+1}. ${e.itemLabel} · ${e.dimLabel}`;
        if(!got.startsWith(head)) out.issues.push(`Top3 #${i+1} head "${got.slice(0,40)}" != "${head}"`);
        if(!got.includes(`前 ${e.preWrong}/${n}`)) out.issues.push(`Top3 #${i+1} pre count missing ${e.preWrong}/${n}: ${got}`);
        if(!got.includes(`后 ${e.postWrong}/${n}`)) out.issues.push(`Top3 #${i+1} post count missing ${e.postWrong}/${n}: ${got}`);
        if(!got.includes(`参考答案：${e.answerKey}`)) out.issues.push(`Top3 #${i+1} answerKey missing "${e.answerKey}": ${got}`);
      });
    }
  }else if(n>0){
    if(snap.hasTop3) out.issues.push("Top3 shown at n<5");
    if(snap.rawCounts.length !== 10) out.issues.push(`rawCounts length ${snap.rawCounts.length} != 10`);
    else {
      const first = snap.rawCounts[0];
      if(!first.startsWith(`Q1 依据：前 ${exp.pts[0].preWrong}/${n} → 后 ${exp.pts[0].postWrong}/${n}`)) out.issues.push(`rawCounts[0] mismatch: ${first}`);
      exp.pts.forEach((e,i) => { const s = snap.rawCounts[i]; if(s !== `${e.questionId} ${e.dimLabel}：前 ${e.preWrong}/${n} → 后 ${e.postWrong}/${n}`) out.issues.push(`rawCounts[${i}] "${s}" != expected`); });
    }
  }
  // activities
  if(snap.activities.length !== 3) out.issues.push(`activities count ${snap.activities.length}`);
  ["A","B","C"].forEach(id => {
    const a = snap.activities.find(x => x.id === id);
    if(!a){ out.issues.push(`activity ${id} missing`); return; }
    if(!/10 分钟/.test(a.summary)) out.issues.push(`activity ${id} missing 10 分钟`);
    if(!/目标：|材料：|流程：|教师提示：|对应数据：/.test(a.body)) out.issues.push(`activity ${id} body missing sections`);
    const expM = exp.matched[id] ? "1" : "0";
    if(a.matched !== expM) out.issues.push(`activity ${id} matched ${a.matched} != ${expM}`);
  });
  if(n<5 && !/n<5 时仅作通用活动，不按本次数据排序/.test(snap.activitiesNote)) out.issues.push("activitiesNote n<5 text missing");
  // per-question table check
  const pqTable = snap.tables.find(t => /正确率 = 依据与处置都答对/.test(t.caption));
  if(n>=5){
    if(!pqTable) out.issues.push("per-question table missing");
    else exp.pq.forEach((e,i) => { const row = pqTable.rows[i]; if(!row || !row[1].startsWith(`${e.preBoth}/${n}`) || !row[2].startsWith(`${e.postBoth}/${n}`)) out.issues.push(`pq ${e.id} mismatch: ${JSON.stringify(row)} vs ${e.preBoth}/${n},${e.postBoth}/${n}`); });
  }
  // banned words
  const banned = ["证明有效","显著提升","p<","杜绝浪费","根治","100% 有效","治愈","保证安全","大规模","所有学生"];
  const hits = banned.filter(w => snap.reportText.includes(w));
  const cleaned = snap.reportText.split("不展示 p 值、显著性或因果结论").join("").split("不展示 p 值或显著性结论").join("").split("不展示 p 值、显著性或因果结论").join("");
  if(cleaned.includes("显著")) hits.push("显著(非否定语境)");
  if(hits.length) out.issues.push(`banned words: ${hits.join(",")}`);
  // M6 must not appear as M1-M5 row
  out.ok = out.issues.length === 0;
  out.snap = { meta:snap.meta, reportText:snap.reportText, banner:snap.banner, rows:snap.rows, m6Note:snap.m6Note, hasTop3:snap.hasTop3, top3:snap.top3, top3Title:snap.top3Title, rawCounts:snap.rawCounts, activities:snap.activities.map(a=>({id:a.id,matched:a.matched,summary:a.summary})), activitiesNote:snap.activitiesNote, limits:snap.limits, overflow:snap.overflow };
  return out;
}
async function runCase(label, receipts, tier, doPdf){
  await clearData();
  const imp = receipts.length ? await importReceipts(receipts) : null;
  const snap = await snapshot(label);
  const exp = expect(receipts);
  const cmp = compare(label, snap, exp, tier);
  cmp.imp = imp; cmp.exp = { rows:exp.rows, top3:exp.top3, m6:exp.m6, matched:exp.matched };
  R.cases[label] = cmp;
  await shot(page, `teacher-v423-${label}-1440x900.png`);
  if(doPdf){
    await page.evaluate(`window.__printCalls=0; window.print=()=>{ window.__printCalls++; };`);
    await realClick(page, "#fcPrintReport", { wait: 350 });
    cmp.printCalls = await page.evaluate(`window.__printCalls`);
    const file = path.join(OUT, `report-v423-${label}-A4.pdf`);
    await printToPDF(page, file);
    R.pdfs.push({ label, file });
  }
  console.log(`[${label}] n=${receipts.length} ok=${cmp.ok} issues=${cmp.issues.length}`, cmp.issues.slice(0,6).join(" | "));
  return cmp;
}
try{
  await viewport(page, 1440, 900);
  await goto(page, BASE + "?lesson=result", 1600); await clearStorage(page); resetRec(rec);
  await goto(page, BASE + "?lesson=result", 1700);
  await waitFor(page, `!!document.getElementById("fcReport")`, 9000); await sleep(500);
  R.stage0 = await snapshot("initial");
  await runCase("n0", [], "n0", true);
  // legacy n=3
  await runCase("n3-legacy", OLD.slice(0,3), "n1_4", true);
  // main n=3
  await runCase("n3", mainReceipts.slice(0,3), "n1_4", false);
  // n=5
  await runCase("n5", mainReceipts.slice(0,5), "n5_9", true);
  // n=10
  await runCase("n10", mainReceipts, "n10_plus", true);
  // n=10 legacy
  await runCase("n10-legacy", LEGACY10, "n10_plus", true);
  // n=10 Q5 focus
  await runCase("n10-q5", N10B, "n10_plus", false);
  // new real receipt from lesson flow (import compatibility + M6)
  await runCase("n1-real-new", [NEW_REAL], "n1_4", false);
  R.errors.teacher = { consoleErrors:rec.consoleErrors, logErrors:rec.logErrors, exceptions:rec.exceptions, resp4xx:rec.responses, api:rec.apiRequests };
  fs.writeFileSync(path.join(OUT, "teacher-v423.json"), JSON.stringify(R, null, 2));
  console.log("DONE teacher cases", Object.keys(R.cases).map(k=>`${k}:${R.cases[k].ok}`).join(" "));
  console.log("errors", JSON.stringify({cErr:rec.consoleErrors.length,logErr:rec.logErrors.length,exc:rec.exceptions.length,r4:rec.responses.length,api:rec.apiRequests.length}));
}catch(e){
  console.error("FATAL", e.stack||e);
  try{ await shot(page, "teacher-v423-fatal.png"); }catch(_e){}
  fs.writeFileSync(path.join(OUT, "teacher-v423.json"), JSON.stringify(R, null, 2)); process.exitCode=1;
}finally{ page.close(); proc.kill(); }
