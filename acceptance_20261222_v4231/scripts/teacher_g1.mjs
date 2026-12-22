import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, setup, viewport, goto, clearStorage, shot, waitFor, errSummary } from "/tmp/audit8/audit_lib.mjs";

const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
function b64uEncode(obj){ return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url"); }
function decodeReceipt(s){ return JSON.parse(Buffer.from(s.slice(4), "base64url").toString("utf8")); }
function make10(){
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const out = [];
  for(let i = 0; i < 10; i++){
    const p = decodeReceipt(OLD[i % OLD.length]);
    p.aid = `g1audit_${String(i).padStart(2, "0")}`;
    p.id = "K-" + alphabet[Math.floor(i / 30) % 30] + alphabet[(i * 7 + 3) % 30] + alphabet[(i * 11 + 5) % 30] + alphabet[(i * 13 + 7) % 30];
    p.d = "2026-12-22";
    out.push("FC1-" + b64uEncode(p));
  }
  // 去重校验
  const ids = new Set(out.map(s => decodeReceipt(s).id));
  if(ids.size !== 10) throw new Error("编号未去重: " + ids.size);
  return out;
}

const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
const R = { widths: {}, shots: [], errors: {}, verdict: {} };
try{
  await viewport(page, 320, 568);
  await goto(page, BASE + "?lesson=result", 1800); await clearStorage(page);
  await goto(page, BASE + "?lesson=result", 2000);
  await waitFor(page, `!!document.getElementById("fcReport")`, 9000); await sleep(400);
  const list = make10();
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(list.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await page.evaluate(`document.getElementById("fcImportCheck")?.click()`); await sleep(700);
  const prev = await page.evaluate(`(document.getElementById("fcImportMsg")||{}).textContent||""`);
  await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(900);
  R.import = { prev, meta: await page.evaluate(`(document.querySelector(".fc-report-meta, .fc-meta, .fc-summary-line")?.innerText||"").replace(/\\s+/g," ").trim()`), hasTwoCol: await page.evaluate(`!!document.querySelector(".fc-two-col")`), m6Note: await page.evaluate(`(document.querySelector(".fc-mis-m6-note")?.innerText||"").replace(/\\s+/g," ").trim()`) };

  for(const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [1440, 900]]){
    await viewport(page, w, h); await sleep(500);
    await page.evaluate(`window.scrollTo(0,0)`); await sleep(200);
    const m = await page.evaluate(`(() => {
      const de=document.documentElement, b=document.body;
      const R=el=>{const r=el.getBoundingClientRect(); return {x:Math.round(r.x*10)/10, y:Math.round(r.y*10)/10, w:Math.round(r.width*10)/10, h:Math.round(r.height*10)/10, right:Math.round(r.right*10)/10, bottom:Math.round(r.bottom*10)/10};};
      const iw=innerWidth, dw=de.clientWidth, sw=Math.max(de.scrollWidth, b.scrollWidth), bsw=b.scrollWidth;
      const vv=window.visualViewport?{w:Math.round(visualViewport.width*10)/10, h:Math.round(visualViewport.height*10)/10, scale:visualViewport.scale}:null;
      const two=document.querySelector(".fc-two-col");
      const twoR=two?R(two):null;
      const grid=two?getComputedStyle(two).gridTemplateColumns:null;
      const kids=two?[...two.children].map(c=>{const r=R(c); const cs=getComputedStyle(c); return {cls:(c.className||"").toString().slice(0,50), ...r, sw:c.scrollWidth, cw:c.clientWidth, minW:cs.minWidth};}):[];
      const tables=[...document.querySelectorAll("#fcReport table")].map(t=>{const wrap=t.closest(".fc-table-wrap"); const tr=R(t); const wr=wrap?R(wrap):null; const ws=wrap?getComputedStyle(wrap):null; return {cap:(t.querySelector("caption")?.innerText||"").replace(/\\s+/g," ").trim().slice(0,40), tableW:tr.w, tableRight:tr.right, wrap:wrap?{...wr, sw:wrap.scrollWidth, cw:wrap.clientWidth, ox:ws.overflowX, oy:ws.overflowY}:null};});
      const offenders=[];
      for(const el of document.querySelectorAll("#fcReport *")){
        const cs=getComputedStyle(el); if(cs.display==="none"||cs.visibility==="hidden") continue;
        const r=el.getBoundingClientRect(); if(r.width===0&&r.height===0) continue;
        if(r.right>dw+0.5){ let a=el.parentElement, inScroll=false, sc=null; while(a&&a!==document.body){ const acs=getComputedStyle(a); if((acs.overflowX==="auto"||acs.overflowX==="scroll")&&a.scrollWidth>a.clientWidth+1){ inScroll=true; sc=(a.className||"").toString(); break;} a=a.parentElement;} offenders.push({tag:el.tagName, cls:(el.className||"").toString().slice(0,40), right:Math.round(r.right*10)/10, inScroll, sc}); }
      }
      return { iw, dw, sw, bsw, vv, twoR, grid, kids, tables, offenders, pageOffenders:offenders.filter(o=>!o.inScroll), bodyOverflowX:getComputedStyle(b).overflowX, docOverflowX:getComputedStyle(de).overflowX };
    })()`);
    // 滚动到两栏区域并截图
    await page.evaluate(`(() => { const t=document.querySelector(".fc-two-col"); if(t) t.scrollIntoView({block:"start"}); window.scrollBy(0,-8); })()`); await sleep(300);
    const s1 = `g1-n10-${w}x${h}-twocol.png`; await shot(page, s1); R.shots.push(s1);
    // 宽表在 overflow-x:auto 容器内可横向滚动且不改变页面宽度
    let wrapScroll = null;
    if(m.twoR){
      wrapScroll = await page.evaluate(`(() => {
        const wraps=[...document.querySelectorAll(".fc-two-col .fc-table-wrap")].filter(w=>!w.closest("details") && w.clientWidth>0).map(w=>({w, r:w.getBoundingClientRect(), sw:w.scrollWidth, cw:w.clientWidth})).sort((a,b)=>b.sw-a.sw);
        const t=wraps[0]; if(!t) return null;
        const de=document.documentElement;
        const before={docSW:de.scrollWidth, docCW:de.clientWidth, iw:innerWidth, sl:t.w.scrollLeft, sw:t.sw, cw:t.cw, ox:getComputedStyle(t.w).overflowX};
        t.w.scrollLeft = 99999; const sl2=t.w.scrollLeft;
        const after={docSW:de.scrollWidth, docCW:de.clientWidth, iw:innerWidth};
        t.w.scrollLeft = 0;
        const tbl=t.w.querySelector("table"); const wr=t.r, tr=tbl?tbl.getBoundingClientRect():null;
        return { before, sl2, after, wrapRight:Math.round(wr.right*10)/10, tableW:tr?Math.round(tr.width*10)/10:null, tableInsideWrapLeft: tr? tr.left >= wr.left-1 : null, docSWAfterScroll:de.scrollWidth };
      })()`);
      if(w <= 390){ await page.evaluate(`(() => { const wraps=[...document.querySelectorAll(".fc-two-col .fc-table-wrap")].filter(w=>!w.closest("details") && w.clientWidth>0).sort((a,b)=>b.scrollWidth-a.scrollWidth); if(wraps[0]) wraps[0].scrollLeft = 99999; })()`); await sleep(500); const s2=`g1-n10-${w}x${h}-wrapscrolled.png`; await shot(page, s2); R.shots.push(s2); await page.evaluate(`(() => { const wraps=[...document.querySelectorAll(".fc-two-col .fc-table-wrap")].filter(w=>!w.closest("details") && w.clientWidth>0).sort((a,b)=>b.scrollWidth-a.scrollWidth); if(wraps[0]) wraps[0].scrollLeft = 0; })()`); }
    }
    let twoCol = null;
    if(w === 1440){
      twoCol = await page.evaluate(`(() => { const two=document.querySelector(".fc-two-col"); const kids=[...two.children].map(c=>c.getBoundingClientRect()); const a=kids[0], b=kids[1]; const ix=Math.max(0, Math.min(a.right,b.right)-Math.max(a.left,b.left)); const iy=Math.max(0, Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)); return { sideBySide: a.right <= b.left + 0.5, overlapArea: Math.round(ix*iy*10)/10, topDiff: Math.round(Math.abs(a.top-b.top)*10)/10, w0:Math.round(a.width*10)/10, w1:Math.round(b.width*10)/10, gap:Math.round((b.left-a.right)*10)/10, bothWithin: b.right <= document.documentElement.clientWidth + 0.5 }; })()`);
    }
    R.widths[w] = { m, wrapScroll, twoCol };
    console.log(`[${w}] iw=${m.iw} dw=${m.dw} sw=${m.sw} bsw=${m.bsw} grid=${m.grid} kids=${m.kids.map(k=>k.w+"@"+k.x+"-"+k.right).join("|")} pageOffenders=${m.pageOffenders.length} tables=${m.tables.map(t=>t.cap.slice(0,8)+":"+t.tableW+(t.wrap?"/"+t.wrap.cw+"/"+t.wrap.ox:"")).join(" ")}` + (wrapScroll?` wrapSL=${wrapScroll.before.sl}->${wrapScroll.sl2} docSW ${wrapScroll.before.docSW}->${wrapScroll.after.docSW}`:"") + (twoCol?` twoCol=${JSON.stringify(twoCol)}`:""));
  }
  R.errors = errSummary(rec);
  // 判定
  const W = R.widths;
  R.verdict.w320 = W[320].m.iw===320 && W[320].m.dw===320 && W[320].m.sw===320 && W[320].m.bsw===320 && W[320].m.pageOffenders.length===0 && W[320].m.kids.every(k=>k.right<=320.5) && W[320].m.tables.every(t=>t.wrap ? ((t.wrap.ox==='auto'||t.wrap.ox==='scroll') && t.wrap.right<=320.5 && t.wrap.sw>t.wrap.cw) : t.tableRight<=320.5) && !!W[320].wrapScroll && W[320].wrapScroll.sl2>0 && W[320].wrapScroll.after.docSW===320;
  R.verdict.w360 = W[360].m.iw===360 && W[360].m.dw===360 && W[360].m.sw===360 && W[360].m.pageOffenders.length===0 && W[360].m.kids.every(k=>k.right<=360.5) && !!W[360].wrapScroll && W[360].wrapScroll.sl2>0 && W[360].wrapScroll.after.docSW===360;
  R.verdict.w375 = W[375].m.iw===375 && W[375].m.dw===375 && W[375].m.sw===375 && W[375].m.pageOffenders.length===0 && W[375].m.kids.every(k=>k.right<=375.5) && !!W[375].wrapScroll && W[375].wrapScroll.sl2>0 && W[375].wrapScroll.after.docSW===375;
  R.verdict.w390 = W[390].m.iw===390 && W[390].m.sw===390 && W[390].m.pageOffenders.length===0;
  R.verdict.w1440 = W[1440].m.iw===1440 && W[1440].m.sw===1440 && W[1440].m.pageOffenders.length===0 && W[1440].twoCol && W[1440].twoCol.sideBySide && W[1440].twoCol.overlapArea===0 && W[1440].twoCol.topDiff<=1 && W[1440].twoCol.w0>400 && W[1440].twoCol.w1>400 && W[1440].twoCol.bothWithin;
  R.verdict.errors = R.errors.consoleErrors.length===0 && R.errors.logErrors.length===0 && R.errors.exceptions.length===0 && R.errors.responses4xx5xx.length===0 && R.errors.apiRequests.length===0;
  console.log("VERDICT", JSON.stringify(R.verdict));
}catch(e){ R.fatal = String(e && e.stack || e); console.error("FATAL", R.fatal); }
finally{
  fs.writeFileSync(path.join(OUT, "g1.json"), JSON.stringify(R, null, 2));
  page.close(); proc.kill();
}
