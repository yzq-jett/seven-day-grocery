import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, errSummary, BASE, OUT, SHOTS, sleep, pngSize, waitFor } from "/tmp/audit9/audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit9/items_map.json", "utf8"));
const W = Number(process.argv[2] || 390), H = Number(process.argv[3] || 844), tag = `${W}x${H}`;
const MODE = process.argv[4] || "correct"; // "wrongApple" for 390 run
const CORE = { apple1:"M6", banana1:"M1", flour1:"M5", chocolate:"M1", egg:"M2", lotus:"M3", woodear:"M4", ricebowl:"M4", honey:"M1", peanut1:"M5" };
const SKILLS = {
  A1:{ name:"看穿物理变化", items:["chocolate","honey","banana1"] },
  A2:{ name:"不把半熟当安全", items:["egg","soymilk","greenbean","rawmilk","egg2"] },
  A3:{ name:"警惕异常白净与刺鼻味", items:["lotus","chive","cowpea"] },
  A4:{ name:"守住时间与温度", items:["woodear","ricebowl","tremella1"] },
  A5:{ name:"不被“没霉味”骗过", items:["flour1","peanut1","rice1","farmoil","peanut2","sweetpotato"] },
  A6:{ name:"磕碰变褐≠腐烂", items:["apple1"] }
};
const BADGE = { strong:"✓ 稳", practice:"△ 待练", not_seen:"— 本局未遇到" };
const SHORT = { strong:"✓ 稳", practice:"△ 待练", not_seen:"— 未遇到" };
const dlDir = fs.mkdtempSync("/tmp/qcr423-dl-");
const { proc, port, wsUrl } = await launch([`--window-size=${W},${H}`]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
try{ await page.send("Browser.setDownloadBehavior", { behavior:"allow", downloadPath:dlDir, eventsEnabled:true }); }catch(e){}
const R = { tag, mode:MODE, stages:{}, errors:{}, apiRequests:[], depth:{ trial:null, game:[] }, skills:{} };
function errStage(n){ const e=errSummary(rec); R.errors[n]=e; if(e.apiRequests.length) R.apiRequests.push({stage:n,reqs:e.apiRequests}); console.log(`[${tag}] ${n}: cErr=${e.consoleErrors.length} logErr=${e.logErrors.length} exc=${e.exceptions.length} 4xx=${e.responses4xx5xx.length} api=${e.apiRequests.length}`); }
async function state(){
  return await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); const dc=document.querySelector(".day-chip"); return { save:S?{mode:S.mode,day:S.day,qi:S.qi,cur:S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth}:null}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", dayText:dc?dc.innerText.replace(/\\s+/g," ").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
async function leakCheck(){
  return await page.evaluate(`(() => { const vis = document.body.innerText || ""; return { hasDepth:!!document.querySelector(".depth-panel"), hasDpStep:!!document.querySelector(".dp-step"), textHasWuxi:vis.includes("五步解析"), textHasWuxiAlt:vis.includes("依据 / 真相 / 误区 / 同类验证 / 证据等级"), textHasDpLabel:vis.includes("同类验证")||vis.includes("证据等级") }; })()`);
}
async function depthInfo(scopeSel){
  return await page.evaluate(`(() => { const root = document.querySelector(${JSON.stringify(scopeSel)}) || document; const p = root.querySelector(".depth-panel"); if(!p) return { hasDepth:false }; const rows=[...p.querySelectorAll(".dp-step")].map(li=>({ step:li.dataset.step, k:(li.querySelector(".dp-k")?.textContent||"").trim(), v:(li.querySelector(".dp-v")?.textContent||"").trim() })); return { hasDepth:true, item:p.dataset.depthItem||"", mis:p.dataset.mis||"", head:(p.querySelector(".dp-head")?.innerText||"").replace(/\\s+/g," ").trim(), aria:p.getAttribute("aria-label"), n:rows.length, rows }; })()`);
}
async function card(tagName){
  await page.evaluate(`(() => { window.__ft=[]; if(!window.__ftHooked){ window.__ftHooked=true; const orig=CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...r){ try{ window.__ft.push({t:String(t),x:Math.round(x),y:Math.round(y),font:this.font,w:Math.round(this.measureText(t).width)}); }catch(e){} return orig.call(this,t,x,y,...r); }; } })()`);
  const btn = await page.evaluate(`!!document.getElementById("resultCardBtn")`);
  if(btn) await realClick(page, "#resultCardBtn", { wait:800 }).catch(async()=>{ await page.evaluate(`document.getElementById("resultCardBtn")?.click()`); await sleep(800); });
  await sleep(300);
  const info = await page.evaluate(`(() => { const p=document.getElementById("posterPreview"); const cv=p?p.querySelector("canvas"):null; return { panel:!!p, canvas:cv?{w:cv.width,h:cv.height}:null, hasSave:!!(p&&p.querySelector(".poster-save-btn")), err:(p&&p.querySelector(".poster-err")||{}).textContent||"", texts:(window.__ft||[]) }; })()`);
  const skillTexts = (info.texts||[]).filter(t => /✓ 稳|△ 待练|— 未遇到|6 项判断力/.test(t.t));
  const totalHits = (info.texts||[]).filter(t => /总分|合计|综合得分|判断力得分/.test(t.t));
  await shot(page, `resultcard-${tagName}`);
  let downloaded = null;
  try{
    const before = new Set(fs.readdirSync(dlDir));
    await page.evaluate(`(() => { const b=document.querySelector("#posterPreview .poster-save-btn"); if(b) b.scrollIntoView({block:"center"}); })()`); await sleep(200);
    await realClick(page, "#posterPreview .poster-save-btn", { wait:120 }).catch(async()=>{ await page.evaluate(`document.querySelector("#posterPreview .poster-save-btn")?.click()`); });
    for(let i=0;i<60;i++){ await sleep(150); const now=fs.readdirSync(dlDir).filter(f=>!before.has(f)&&!f.endsWith(".crdownload")); if(now.length){ const f=path.join(dlDir,now[0]); const sz=pngSize(f); if(sz){ const dest=path.join(OUT,"shots",`resultcard-${tagName}-saved.png`); fs.copyFileSync(f,dest); downloaded={ file:dest, name:now[0], ...sz }; } break; } }
  }catch(e){ downloaded={ error:String(e.message||e) }; }
  const skillObjs = skillTexts;
  delete info.texts;
  return { info, skillTexts: skillTexts.map(o=>o.t), skillObjs, totalHits: totalHits.map(o=>o.t), downloaded };
}
try{
  await viewport(page, W, H);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 2000); await waitFor(page, `!!document.getElementById("startBtn")`, 8000); await sleep(900);
  R.stages.home = await page.evaluate(`(() => ({ title:document.title, hasSkip:!!document.querySelector(".skip-link"), hasStart:!!document.getElementById("startBtn"), hasTrial:!!document.getElementById("trialBtn"), hasLesson:!!document.getElementById("lessonEntry"), hasFamily:!!document.getElementById("familyEntry"), ver:(document.querySelector(".ver")||{}).textContent||"" }))()`);
  R.stages.home.overflow = await overflowInfo(page);
  await shot(page, `flow-home-${tag}`);
  errStage("home");

  resetRec(rec);
  await realClick(page, "#trialBtn", { wait:600 });
  R.depth.trial = { before: await leakCheck(), step1Text: await page.evaluate(`document.querySelector(".trial")?.innerText.replace(/\\s+/g," ").slice(0,400)`) };
  await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(280);
  R.depth.trial.afterBasis = await leakCheck();
  R.depth.trial.step2Text = await page.evaluate(`document.querySelector(".trial")?.innerText.replace(/\\s+/g," ").slice(0,500)`);
  await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(420);
  R.depth.trial.afterAction = { leak: await leakCheck(), panel: await depthInfo(".trial") };
  await shot(page, `flow-trial-reveal-${tag}`);
  R.stages.trial = await page.evaluate(`(() => ({ hasGo:!!document.getElementById("trialGo"), trialDone:localStorage.getItem("qcr_trial_done"), saved:!!localStorage.getItem("qcr_save_v3"), overflowX:document.documentElement.scrollWidth>innerWidth+1 }))()`);
  errStage("trial");

  resetRec(rec);
  await realClick(page, "#trialGo", { wait:900 });
  await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);
  R.stages.gameStart = await state();
  await shot(page, `flow-game-day1-${tag}`);
  errStage("game-start");

  resetRec(rec);
  let day1Card=null, endingCard=null; const nights=[]; let judged=0, steps=0, ending=false, fallbacks=0, wrongPlanned=false;
  while(steps++ < 460){
    const st = await state();
    if(st.hasEnding){ ending=true; break; }
    if(st.hasNight){
      const day = st.save ? st.save.day : nights.length+1;
      nights.push({ day, title: await page.evaluate(`(document.querySelector(".sheet-card h2")||{}).textContent||""`), hasResultBtn: await page.evaluate(`!!document.getElementById("resultCardBtn")`) });
      if(day===1){ await sleep(900); await shot(page, `flow-night-day1-${tag}`); day1Card = await card(`day1-${tag}`); }
      if(day===7){ await sleep(900); await shot(page, `flow-night-day7-${tag}`); }
      await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(460); continue;
    }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(180); continue; }
    if(st.hasOutcome){
      const di = await depthInfo(".outcome");
      if(!R.depth.game.some(x => x.idx === judged)) R.depth.game.push({ idx:judged, item: di.hasDepth ? di.item : null, mis: di.hasDepth ? di.mis : null, depth: di });
      await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(160); continue;
    }
    if(st.hasBasis){
      const leak = await leakCheck();
      const mapped = ITEMS[st.name] || null;
      const truth = (st.save&&st.save.cur?st.save.cur.truth:null) || (mapped?mapped.truth:null);
      const curId = (st.save&&st.save.cur?st.save.cur.id:null) || (mapped?mapped.id:null);
      const basis = mapped&&mapped.bases?mapped.bases[0]:"mold";
      let action = truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      if(MODE==="wrongApple" && curId==="apple1" && !wrongPlanned){ action="discard"; wrongPlanned=true; }
      const ok = await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
      if(!ok){ fallbacks++; await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`); }
      judged++;
      const di = await depthInfo(".outcome");
      R.depth.game.push({ idx:judged, day: st.save?st.save.day:null, id: curId, name: st.name, truth, action, core: !!CORE[curId], expectedMis: CORE[curId]||null, leakBefore: leak, item: di.hasDepth?di.item:null, mis: di.hasDepth?di.mis:null, depth: di });
      if(judged===1){ await shot(page, `flow-first-outcome-${tag}`); }
      await sleep(140); continue;
    }
    await sleep(180);
  }
  await sleep(800);
  R.stages.play = { ending, steps, judged, fallbacks, nights, wrongPlanned };
  R.depth.game = R.depth.game.filter((x,i,a)=>a.findIndex(y=>y.idx===x.idx)===i);
  R.stages.ending = await page.evaluate(`(() => { const e=document.querySelector(".ending-overlay"); return { hasEnding:!!e, grade:e&&e.querySelector(".grade")?e.querySelector(".grade").textContent:null, hasResultBtn:!!document.getElementById("resultCardBtn"), overflowX:document.documentElement.scrollWidth>innerWidth+1, text:e?e.innerText.replace(/\\s+/g," ").slice(0,220):"" }; })()`);
  R.stages.ending.overflow = await overflowInfo(page);
  await shot(page, `flow-ending-${tag}`);
  errStage("game-7days");

  // ending judgment skills
  R.skills.displayed = await page.evaluate(`(() => { const c=document.getElementById("judgmentSkills"); if(!c) return { exists:false }; const rows=[...c.querySelectorAll(".js-row")].map(r=>({ skill:r.dataset.skill, status:r.dataset.status, badge:(r.querySelector(".js-badge")?.textContent||"").trim(), name:(r.querySelector(".js-name")?.textContent||"").trim(), hint:(r.querySelector(".js-hint")?.textContent||"").trim() })); return { exists:true, schema:c.dataset.schema, head:(c.querySelector(".js-head")?.innerText||"").trim(), sub:(c.querySelector(".js-sub")?.innerText||"").trim(), note:(c.querySelector(".js-note")?.innerText||"").trim(), cardText:c.innerText.replace(/\\s+/g," ").trim(), rows }; })()`);
  R.skills.saveRaw = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} let H=null; try{H=JSON.parse(localStorage.getItem("qcr_history")||"[]")}catch(e){} const keys=Object.keys(localStorage).sort(); return { hasSave:!!S, saveLogLen:S&&Array.isArray(S.log)?S.log.length:0, histLen:Array.isArray(H)?H.length:0, lastLogLen:Array.isArray(H)&&H.length&&Array.isArray(H[H.length-1].log)?H[H.length-1].log.length:0, lastLog:Array.isArray(H)&&H.length?H[H.length-1].log:null, keys }; })()`);
  // compute expected
  const nameToId = {}; for(const [nm,v] of Object.entries(ITEMS)) nameToId[nm] = v.id;
  const log = R.skills.saveRaw.lastLog || [];
  const expected = {};
  for(const [sid, sk] of Object.entries(SKILLS)){
    const set = new Set(sk.items);
    const entries = log.filter(e => { const id = e.itemId || nameToId[e.id] || null; return id && set.has(id); });
    const scored = entries.filter(e => typeof e.correct === "boolean");
    const status = scored.length ? (scored.every(e => e.correct === true) ? "strong" : "practice") : "not_seen";
    expected[sid] = { name: sk.name, status, badge: BADGE[status], short: SHORT[status], seen: entries.length, scored: scored.length, oldData: status==="not_seen" && entries.length>0, entries: entries.map(e=>({id:e.id, action:e.action, correct:e.correct, basisCorrect:e.basisCorrect})) };
  }
  R.skills.expected = expected;
  R.skills.logLen = log.length;
  R.skills.match = (R.skills.displayed.rows||[]).map(r => ({ skill:r.skill, okStatus: r.status === expected[r.skill]?.status, okBadge: r.badge === expected[r.skill]?.badge, okName: r.name === expected[r.skill]?.name, okHint: expected[r.skill]?.oldData ? r.hint === "旧记录不足，本局未统计" : true }));
  R.skills.noComposite = await page.evaluate(`(() => { const c=document.getElementById("judgmentSkills"); const t=c?c.innerText:""; return { hasTotal: /总分|合计|综合|得分|分数/.test(t), hasScorePattern: /\\d+\\s*\\/\\s*6|\\d+\\s*分/.test(t), text:t.replace(/\\s+/g," ").trim() }; })()`);
  errStage("ending-skills");
  resetRec(rec);
  endingCard = await card(`ending-${tag}`);
  R.stages.day1Card = day1Card; R.stages.endingCard = endingCard;
  errStage("result-card");
  R.sceneSummary = rec.sceneResp.reduce((a,x)=>{a[x.status]=(a[x.status]||0)+1;return a;},{});
  fs.writeFileSync(path.join(OUT, `flow-${tag}.json`), JSON.stringify(R,null,2));
  const coreSeen = R.depth.game.filter(x=>x.core).map(x=>x.id);
  console.log("DONE flow", tag, "ending", ending, "judged", judged, "coreSeen", JSON.stringify([...new Set(coreSeen)]), "skills", JSON.stringify(R.skills.match), "noComposite", R.skills.noComposite.hasTotal, "day1card", day1Card&&day1Card.info.canvas, day1Card&&day1Card.downloaded&&day1Card.downloaded.width+"x"+day1Card.downloaded.height, "endingcard", endingCard&&endingCard.info.canvas, endingCard&&endingCard.downloaded&&endingCard.downloaded.width+"x"+endingCard.downloaded.height);
  console.log("skillsDisplayed", JSON.stringify(R.skills.displayed.rows));
  console.log("skillsExpected", JSON.stringify(Object.fromEntries(Object.entries(expected).map(([k,v])=>[k,{status:v.status,seen:v.seen,scored:v.scored}]))));
  console.log("cardSkillTexts", JSON.stringify(endingCard&&endingCard.skillTexts), "totalHits", JSON.stringify(endingCard&&endingCard.totalHits)); console.log("cardSkillObjs", JSON.stringify(endingCard&&endingCard.skillObjs)); console.log("day1SkillObjs", JSON.stringify(day1Card&&day1Card.skillObjs));
}catch(e){
  console.error("FATAL", e&&e.stack||e); R.fatal=String(e&&e.stack||e);
  try{ await shot(page, `flow-fatal-${tag}`); }catch(_e){}
  fs.writeFileSync(path.join(OUT, `flow-${tag}.json`), JSON.stringify(R,null,2)); process.exitCode=1;
}finally{ page.close(); proc.kill(); }
