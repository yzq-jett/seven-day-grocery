import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, errSummary, BASE, OUT, sleep, pngSize, waitFor } from "./audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit6/items_map.json","utf8"));
const W = Number(process.argv[2]||390), H = Number(process.argv[3]||844), tag = `${W}x${H}`;
const dlDir = fs.mkdtempSync("/tmp/qcr420-dl-");
const { proc, port, wsUrl } = await launch([`--window-size=${W},${H}`]);
const page = await connect(wsUrl); await setup(page);
const rec = makeRecorder(page);
try{ await page.send("Browser.setDownloadBehavior", { behavior:"allow", downloadPath:dlDir, eventsEnabled:true }); }catch(e){}
const R = { tag, stages:{}, errors:{}, apiRequests:[] };
function errStage(n){ const e=errSummary(rec); R.errors[n]=e; if(e.apiRequests.length) R.apiRequests.push({stage:n,reqs:e.apiRequests}); console.log(`[${tag}] ${n}: cErr=${e.consoleErrors.length} logErr=${e.logErrors.length} exc=${e.exceptions.length} 4xx=${e.responses4xx5xx.length} api=${e.apiRequests.length}`); }
async function state(){
  return await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); const dc=document.querySelector(".day-chip"); return { save:S?{mode:S.mode,day:S.day,qi:S.qi,cur:S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth}:null}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", dayText:dc?dc.innerText.replace(/\\s+/g," ").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
}
async function card(tagName){
  const btn = await page.evaluate(`!!document.getElementById("resultCardBtn")`);
  if(btn) await realClick(page, "#resultCardBtn", { wait:700 }).catch(async()=>{ await page.evaluate(`document.getElementById("resultCardBtn")?.click()`); await sleep(700); });
  const info = await page.evaluate(`(() => { const p=document.getElementById("posterPreview"); const cv=p?p.querySelector("canvas"):null; return { panel:!!p, canvas:cv?{w:cv.width,h:cv.height}:null, hasSave:!!(p&&p.querySelector(".poster-save-btn")), err:(p&&p.querySelector(".poster-err")||{}).textContent||"" }; })()`);
  await shot(page, `resultcard-${tagName}`);
  let downloaded = null;
  try{
    const before = new Set(fs.readdirSync(dlDir));
    await page.evaluate(`(() => { const b=document.querySelector("#posterPreview .poster-save-btn"); if(b) b.scrollIntoView({block:"center"}); })()`); await sleep(200);
    await realClick(page, "#posterPreview .poster-save-btn", { wait:120 }).catch(async()=>{ await page.evaluate(`document.querySelector("#posterPreview .poster-save-btn")?.click()`); });
    for(let i=0;i<50;i++){ await sleep(150); const now=fs.readdirSync(dlDir).filter(f=>!before.has(f)&&!f.endsWith(".crdownload")); if(now.length){ const f=path.join(dlDir,now[0]); const sz=pngSize(f); if(sz){ const dest=path.join(OUT,"shots",`resultcard-${tagName}-saved.png`); fs.copyFileSync(f,dest); downloaded={ file:dest, name:now[0], ...sz }; } break; } }
  }catch(e){ downloaded={ error:String(e.message||e) }; }
  return { info, downloaded };
}
try{
  await viewport(page, W, H);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 2000); await waitFor(page, `!!document.getElementById("startBtn")`, 8000); await sleep(1000);
  R.stages.home = await page.evaluate(`(() => ({ title:document.title, hasSkip:!!document.querySelector(".skip-link"), hasStart:!!document.getElementById("startBtn"), hasTrial:!!document.getElementById("trialBtn"), hasLesson:!!document.getElementById("lessonEntry"), hasFamily:!!document.getElementById("familyEntry"), ver:(document.querySelector(".ver")||{}).textContent||"" }))()`);
  R.stages.home.overflow = await overflowInfo(page);
  await shot(page, `flow-home-${tag}`);
  errStage("home");

  resetRec(rec);
  await realClick(page, "#trialBtn", { wait:500 });
  await page.evaluate(`document.querySelector(".trial-bchip")?.click()`); await sleep(220);
  await page.evaluate(`document.querySelector(".trial-act")?.click()`); await sleep(320);
  R.stages.trial = await page.evaluate(`(() => ({ hasGo:!!document.getElementById("trialGo"), trialDone:localStorage.getItem("qcr_trial_done"), saved:!!localStorage.getItem("qcr_save_v3"), overflowX:document.documentElement.scrollWidth>innerWidth+1 }))()`);
  await shot(page, `flow-trial-3-${tag}`);
  errStage("trial");

  resetRec(rec);
  await realClick(page, "#trialGo", { wait:700 });
  await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 5000);
  R.stages.gameStart = await state();
  await shot(page, `flow-game-day1-${tag}`);
  errStage("game-start");

  resetRec(rec);
  let day1Card=null, endingCard=null; const nights=[]; let judged=0, steps=0, ending=false, fallbacks=0;
  while(steps++ < 420){
    const st = await state();
    if(st.hasEnding){ ending=true; break; }
    if(st.hasNight){
      const day = st.save ? st.save.day : nights.length+1;
      nights.push({ day, title: await page.evaluate(`(document.querySelector(".sheet-card h2")||{}).textContent||""`), hasResultBtn: await page.evaluate(`!!document.getElementById("resultCardBtn")`) });
      if(day===1){ await sleep(850); await shot(page, `flow-night-day1-${tag}`); day1Card = await card(`day1-${tag}`); }
      if(day===7){ await sleep(850); await shot(page, `flow-night-day7-${tag}`); }
      await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(420); continue;
    }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(160); continue; }
    if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(140); continue; }
    if(st.hasBasis){
      const mapped = ITEMS[st.name] || null;
      const truth = (st.save&&st.save.cur?st.save.cur.truth:null) || (mapped?mapped.truth:null);
      const basis = mapped&&mapped.bases?mapped.bases[0]:"mold";
      const action = truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      const ok = await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); if(!b) return false; b.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(!a||a.disabled) return false; a.click(); return true; })()`);
      if(!ok){ fallbacks++; await page.evaluate(`(() => { document.querySelector(".basis-chip")?.click(); document.querySelector(".act:not([disabled])")?.click(); })()`); }
      judged++; await sleep(120); continue;
    }
    await sleep(180);
  }
  await sleep(700);
  R.stages.play = { ending, steps, judged, fallbacks, nights };
  R.stages.ending = await page.evaluate(`(() => { const e=document.querySelector(".ending-overlay"); return { hasEnding:!!e, grade:e&&e.querySelector(".grade")?e.querySelector(".grade").textContent:null, hasResultBtn:!!document.getElementById("resultCardBtn"), overflowX:document.documentElement.scrollWidth>innerWidth+1, text:e?e.innerText.replace(/\\s+/g," ").slice(0,220):"" }; })()`);
  R.stages.ending.overflow = await overflowInfo(page);
  await shot(page, `flow-ending-${tag}`);
  errStage("game-7days");
  resetRec(rec);
  endingCard = await card(`ending-${tag}`);
  R.stages.day1Card = day1Card; R.stages.endingCard = endingCard;
  errStage("result-card");
  R.sceneSummary = rec.sceneResp.reduce((a,x)=>{a[x.status]=(a[x.status]||0)+1;return a;},{});
  fs.writeFileSync(path.join(OUT, `flow-${tag}.json`), JSON.stringify(R,null,2));
  console.log("DONE flow", tag, "ending", ending, "judged", judged, "day1", day1Card&&day1Card.info.canvas, day1Card&&day1Card.downloaded&&day1Card.downloaded.width+"x"+day1Card.downloaded.height, "ending", endingCard&&endingCard.info.canvas, endingCard&&endingCard.downloaded&&endingCard.downloaded.width+"x"+endingCard.downloaded.height);
}catch(e){
  console.error("FATAL", e&&e.stack||e); R.fatal=String(e&&e.stack||e);
  try{ await shot(page, `flow-fatal-${tag}`); }catch(_e){}
  fs.writeFileSync(path.join(OUT, `flow-${tag}.json`), JSON.stringify(R,null,2)); process.exitCode=1;
}finally{ page.close(); proc.kill(); }
