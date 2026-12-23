import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, setup, viewport, goto, clearStorage, shot, BASE, OUT, sleep, waitFor } from "/tmp/audit9/audit_lib.mjs";
const { proc, wsUrl } = await launch(["--window-size=412,915"]);
const page = await connect(wsUrl); await setup(page); const rec = makeRecorder(page);
const R = { widths: {} };
try{
  await viewport(page, 412, 915);
  await goto(page, BASE, 1600); await clearStorage(page); await goto(page, BASE, 1800);
  await waitFor(page, `!!document.getElementById("trialBtn")`, 8000); await sleep(500);
  for(const w of [320, 340, 360, 375, 390, 400, 412, 414, 430, 480, 600, 768, 1024, 1440]){
    await viewport(page, w, 900); await sleep(350);
    await page.evaluate(`window.scrollTo(0,0)`); await sleep(150);
    const m = await page.evaluate(`(() => {
      const R=el=>{ if(!el) return null; const r=el.getBoundingClientRect(); return {x:Math.round(r.x*10)/10,y:Math.round(r.y*10)/10,w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10,right:Math.round(r.right*10)/10,bottom:Math.round(r.bottom*10)/10}; };
      const a=document.getElementById("trialBtn")||document.getElementById("startBtn");
      const links=[...document.querySelectorAll(".hero-actions .home-link")];
      const b=links[0]||null;
      const weather=document.getElementById("homeWeather");
      const ra=R(a), rb=R(b), rw=R(weather);
      let overlap=null, hit=null;
      if(ra&&rb){ const ix=Math.max(0, Math.min(ra.right,rb.right)-Math.max(ra.x,rb.x)); const iy=Math.max(0, Math.min(ra.bottom,rb.bottom)-Math.max(ra.y,rb.y)); overlap={ix:Math.round(ix*10)/10, iy:Math.round(iy*10)/10, area:Math.round(ix*iy*10)/10}; const cx=rb.x+rb.w/2, cy=rb.y+rb.h/2; const el=document.elementFromPoint(cx,cy); hit=el?{tag:el.tagName,id:el.id,cls:String(el.className||"").slice(0,30),isLink: el===b||b.contains(el)}:null; }
      return { w:innerWidth, ih:innerHeight, a:{id:a?.id, ...ra}, b:b?{id:b.id, text:b.innerText.trim(), ...rb}:null, overlap, hit, weather:rw?{...rw, text:weather.innerText.replace(/\\s+/g," "), inViewport: rw.y>=0&&rw.bottom<=innerHeight}:null, docSW:document.documentElement.scrollWidth, docCW:document.documentElement.clientWidth, actions: (()=>{const h=document.querySelector(".hero-actions"); const s=getComputedStyle(h); return {display:s.display, flexWrap:s.flexWrap, w:Math.round(h.getBoundingClientRect().width), children:[...h.children].map(c=>c.tagName+"."+String(c.className).slice(0,20)+":"+Math.round(c.getBoundingClientRect().width))};})() };
    })()`);
    R.widths[w] = m;
    if(w===412) await shot(page, "home-412-overlap.png");
    console.log(w, 'a', JSON.stringify(m.a), 'b', JSON.stringify(m.b), 'overlap', JSON.stringify(m.overlap), 'hit', JSON.stringify(m.hit), 'actions', JSON.stringify(m.actions), 'weather', m.weather?m.weather.inViewport:null, 'docSW', m.docSW, m.docCW);
  }
  R.err = { cErr:rec.consoleErrors.length, logErr:rec.logErrors.length, exc:rec.exceptions.length, r4:rec.responses.length, api:rec.apiRequests.length };
  fs.writeFileSync(path.join(OUT, "home-probe.json"), JSON.stringify(R,null,2));
  console.log("err", JSON.stringify(R.err));
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
