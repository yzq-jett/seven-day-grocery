import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, realClick, overflowInfo, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const ITEMS = JSON.parse(fs.readFileSync("/tmp/audit7/items_map.json", "utf8"));
const { proc, wsUrl } = await launch(["--window-size=390,844"]);
const page = await connect(wsUrl); await setup(page); const rec = makeRecorder(page);
const R = { shots:{}, overflow:{} };
try{
  await viewport(page, 390, 844);
  await goto(page, BASE, 1200); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1700); await waitFor(page, `!!document.getElementById("trialBtn")`, 8000); await sleep(500);
  await realClick(page, "#trialBtn", { wait: 500 });
  await page.evaluate(`document.getElementById("trialSkip")?.click()`); await sleep(800);
  await waitFor(page, `!!document.querySelector(".basis-chip") || !!document.getElementById("openShopBtn")`, 6000);
  let steps=0, judged=0;
  while(steps++<420){
    const st = await page.evaluate(`(() => { let S=null; try{S=JSON.parse(localStorage.getItem("qcr_save_v3")||"null")}catch(e){} const ne=document.querySelector(".specimen-cap b")||document.querySelector(".scene-sum"); return { cur:S&&S.queue&&S.queue[S.qi]?{id:S.queue[S.qi].id,truth:S.queue[S.qi].truth}:null, name:ne?ne.textContent.replace(/^看货：/,"").trim():"", hasOpen:!!document.getElementById("openShopBtn"), hasNight:!!document.getElementById("nightBtn"), hasEnding:!!document.querySelector(".ending-overlay"), hasOutcome:!!document.querySelector(".outcome [data-next], .next-bar [data-next]"), hasBasis:!!document.querySelector(".basis-chip") }; })()`);
    if(st.hasEnding) break;
    if(st.hasNight){ await page.evaluate(`document.getElementById("nightBtn")?.click()`); await sleep(170); continue; }
    if(st.hasOpen){ await page.evaluate(`document.getElementById("openShopBtn")?.click()`); await sleep(90); continue; }
    if(st.hasOutcome){ await page.evaluate(`document.querySelector(".outcome [data-next], .next-bar [data-next]")?.click()`); await sleep(70); continue; }
    if(st.hasBasis){
      const mapped=ITEMS[st.name]||null; const truth=(st.cur&&st.cur.truth)||(mapped?mapped.truth:null); const basis=mapped&&mapped.bases?mapped.bases[0]:"mold";
      const action=truth==="safe"?"sell":truth==="microbe"?"process":"discard";
      await page.evaluate(`(() => { const b=document.querySelector('.basis-chip[data-b="${basis}"]')||document.querySelector(".basis-chip"); b?.click(); const a=document.querySelector('.act[data-a="${action}"]'); if(a && !a.disabled) a.click(); else document.querySelector(".act:not([disabled])")?.click(); })()`);
      judged++; await sleep(80); continue;
    }
    await sleep(90);
  }
  await sleep(4800);
  R.judged = judged;
  async function snapSkills(vpTag){
    const info = await page.evaluate(`(() => {
      const c=document.getElementById("judgmentSkills"); if(!c) return {exists:false};
      c.scrollIntoView({block:"center"});
      const b=c.getBoundingClientRect(); const rows=[...c.querySelectorAll(".js-row")].map(r=>({skill:r.dataset.skill,status:r.dataset.status,badge:(r.querySelector(".js-badge")?.textContent||"").trim(),name:(r.querySelector(".js-name")?.textContent||"").trim(),hint:(r.querySelector(".js-hint")?.textContent||"").trim(),rect:(()=>{const x=r.getBoundingClientRect();return [Math.round(x.left),Math.round(x.top),Math.round(x.width),Math.round(x.height)];})()}));
      const clipped=[...c.querySelectorAll("*")].filter(e=>{const s=getComputedStyle(e); const r=e.getBoundingClientRect(); return r.width>1&&r.height>1&&((s.overflowX==="hidden"||s.overflowX==="clip")&&e.scrollWidth>e.clientWidth+1 || (s.overflowY==="hidden"||s.overflowY==="clip")&&e.scrollHeight>e.clientHeight+1);}).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,40),sw:e.scrollWidth,cw:e.clientWidth,sh:e.scrollHeight,ch:e.clientHeight}));
      return { exists:true, rect:[Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)], head:(c.querySelector(".js-head")?.innerText||"").trim(), sub:(c.querySelector(".js-sub")?.innerText||"").trim(), note:(c.querySelector(".js-note")?.innerText||"").trim(), rows, clipped, text:c.innerText.replace(/\\s+/g," ").trim() };
    })()`);
    await sleep(350);
    await shot(page, `ending-skills-${vpTag}.png`);
    R.overflow[vpTag] = await overflowInfo(page);
    R.shots[vpTag] = info;
    return info;
  }
  R.s390 = await snapSkills("390x844");
  await viewport(page, 320, 568); await sleep(450);
  R.s320 = await snapSkills("320x568");
  await viewport(page, 1440, 900); await sleep(450);
  R.s1440 = await snapSkills("1440x900");
  R.err = { cErr:rec.consoleErrors.length, logErr:rec.logErrors.length, exc:rec.exceptions.length, r4:rec.responses.length, api:rec.apiRequests.length };
  fs.writeFileSync(path.join(OUT, "ending-skills.json"), JSON.stringify(R,null,2));
  for(const k of ["390x844","320x568","1440x900"]) console.log(k, "rows", R.shots[k].rows.map(r=>`${r.skill}:${r.status}:${r.badge}`).join(" | "), "clipped", R.shots[k].clipped.length, "hOverflow", R.overflow[k].hOverflow, "rect", R.shots[k].rect);
  console.log("err", JSON.stringify(R.err));
}catch(e){ console.error("FATAL", e.stack||e); fs.writeFileSync(path.join(OUT,"ending-skills.json"), JSON.stringify(R,null,2)); process.exitCode=1; }
finally{ page.close(); proc.kill(); }
