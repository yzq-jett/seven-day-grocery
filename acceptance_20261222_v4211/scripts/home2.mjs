import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick } from "./audit_lib.mjs";

const VPS = [[320,568],[360,640],[390,844],[1440,900]];
const R = { vps: [], entries: {}, errSummary: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await goto(page, BASE, 1600); await clearStorage(page);

for(const [W,H] of VPS){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1600);
  await waitFor(page, `!!document.getElementById("taskCard") && !!document.querySelector(".home-primary")`, 8000);
  await sleep(500);
  const info = await page.evaluate(`(() => {
    const rect = s => { const e = document.querySelector(s); if(!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left*10)/10, r: Math.round(b.right*10)/10, t: Math.round(b.top*10)/10, b: Math.round(b.bottom*10)/10, w: Math.round(b.width*10)/10, h: Math.round(b.height*10)/10 }; };
    const home = document.querySelector(".home");
    const primary = document.querySelector(".home-primary"), link = document.querySelector(".home-link");
    const pr = primary.getBoundingClientRect();
    const hit = document.elementFromPoint(pr.left + pr.width/2, pr.top + pr.height/2);
    const ver = document.querySelector(".hero-bar .ver");
    const vcs = ver ? getComputedStyle(ver) : null;
    const vr = ver ? ver.getBoundingClientRect() : null;
    const bar = document.querySelector(".hero-bar");
    const barR = bar.getBoundingClientRect();
    const hero = document.querySelector(".hero");
    const heroText = hero.innerText;
    const firstScreenVisible = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); const cs=getComputedStyle(e); return cs.display !== "none" && b.width>0 && b.height>0 && b.top < innerHeight && b.bottom > 0; };
    const stageInteractive = [...document.querySelectorAll(".hero-stage button, .hero-stage a[href]")].map(e => ({ id:e.id, cls:e.className, text:e.innerText.replace(/\\s+/g," ").trim().slice(0,36) }));
    const barKids = [...document.querySelectorAll(".hero-bar button, .hero-bar .brand, .hero-bar .ver, .hero-bar .dot")].map(e => ({ id:e.id||e.className, disp:getComputedStyle(e).display, rect:(() => { const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.right),Math.round(b.top),Math.round(b.bottom)]; })() }));
    const overflowers = [...document.querySelectorAll(".hero-bar *")].filter(e => { const b=e.getBoundingClientRect(); const cs=getComputedStyle(e); return cs.display !== "none" && b.width>0 && b.height>0 && (b.right > innerWidth + 0.5 || b.left < -0.5); }).map(e => ({ id:e.id, cls:String(e.className), l:Math.round(e.getBoundingClientRect().left), r:Math.round(e.getBoundingClientRect().right) }));
    return {
      vp:[innerWidth,innerHeight], doc:{ sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth },
      home:{ clientW:home.clientWidth, scrollW:home.scrollWidth, clientH:home.clientHeight, scrollH:home.scrollHeight },
      hero:rect(".hero"), stage:rect(".hero-stage"), primary:rect(".home-primary"), link:rect(".home-link"), more:rect(".home-more"), strip:rect(".home-strip"), stats:rect(".hs-stats"), lesson:rect("#lessonEntry"), rail:rect(".home-rail"), footer:rect(".footer-note"),
      counts:{ primary:document.querySelectorAll(".home-primary").length, link:document.querySelectorAll(".home-link").length, heroStrip:document.querySelectorAll(".hero-strip").length, homeStrip:document.querySelectorAll(".home-strip").length, stageInteractive:stageInteractive.length, heroButtons:[...document.querySelectorAll(".hero button")].map(b => b.id||b.className) },
      stageInteractive,
      heroHasStatsText: heroText.includes("59 份货"), heroHasTeacherText: heroText.includes("教师入口"), heroHasLessonEl: !!hero.querySelector("#lessonEntry"), heroHasStatsEl: !!hero.querySelector(".hs-stats"),
      firstScreen:{ stats:firstScreenVisible(".hs-stats"), lesson:firstScreenVisible("#lessonEntry"), strip:firstScreenVisible(".home-strip"), more:firstScreenVisible(".home-more"), footer:firstScreenVisible(".footer-note") },
      moreBelowFold: (() => { const b=document.querySelector(".home-more").getBoundingClientRect(); return b.top >= innerHeight - 1; })(),
      stripInMore: !!document.querySelector(".home-more .home-strip"), statsInMore: !!document.querySelector(".home-more .hs-stats"), lessonInMore: !!document.querySelector(".home-more #lessonEntry"), footerInMore: !!document.querySelector(".home-more .footer-note"),
      ver:{ exists:!!ver, text:ver?ver.innerText.trim():null, display:vcs?vcs.display:null, visibility:vcs?vcs.visibility:null, rect:vr?{ l:Math.round(vr.left), r:Math.round(vr.right), w:Math.round(vr.width) }:null, clippedRight: vr ? Math.max(0, Math.round(vr.right - innerWidth)) : 0 },
      bar:{ sw:bar.scrollWidth, cw:bar.clientWidth, rect:[Math.round(barR.left),Math.round(barR.right)], kids:barKids, overflowers },
      primaryStyle:{ display:getComputedStyle(primary).display, visibility:getComputedStyle(primary).visibility, opacity:getComputedStyle(primary).opacity, pointerEvents:getComputedStyle(primary).pointerEvents, bgImage:getComputedStyle(primary).backgroundImage, disabled:primary.disabled, hitIsPrimary: hit === primary || primary.contains(hit) },
      primaryInViewport: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0 && pr.right <= innerWidth,
      hOverflowDoc: document.documentElement.scrollWidth > innerWidth + 1, hOverflowHome: home.scrollWidth > home.clientWidth + 1,
      texts:{ primary:primary.innerText.replace(/\\s+/g," ").trim(), link:link.innerText.trim(), h1:document.querySelector(".hero-sheet h1")?.innerText.replace(/\\s+/g," ").trim() }
    };
  })()`);
  await shot(page, `home-${tag}-first.png`);
  if(W === 320){
    await page.send("Page.captureScreenshot", { format:"png", clip:{ x:0, y:0, width:320, height:64, scale:2 } }).then(r => fs.writeFileSync(path.join(SHOTS, "home-320x568-topbar-crop.png"), Buffer.from(r.data,"base64")));
  }
  // second screen
  await page.evaluate(`(() => { const h=document.querySelector(".home"); h.scrollTop = h.scrollHeight; })()`);
  await sleep(450);
  const second = await page.evaluate(`(() => {
    const home=document.querySelector(".home");
    const r = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); const cs=getComputedStyle(e); return { t:Math.round(b.top), b:Math.round(b.bottom), visible: cs.display!=="none" && b.width>0 && b.height>0 && b.top < innerHeight && b.bottom > 0 }; };
    return { scrollTop:Math.round(home.scrollTop), maxScroll:Math.round(home.scrollHeight-home.clientHeight), strip:r(".home-strip"), stats:r(".hs-stats"), lesson:r("#lessonEntry"), rail:r(".home-rail"), footer:r(".footer-note"), texts:{ stats:document.querySelector(".hs-stats")?.innerText.trim(), lesson:document.querySelector("#lessonEntry")?.innerText.trim() } };
  })()`);
  await shot(page, `home-${tag}-second.png`);
  await page.evaluate(`document.querySelector(".home").scrollTop = 0`);
  await sleep(200);
  resetRec(rec);
  await realClick(page, ".home-primary", { wait: 650 });
  const click = await page.evaluate(`({ hasTrial: !!document.querySelector(".trial"), hasTrialHome: !!document.getElementById("trialHome") })`);
  click.err = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  R.vps.push({ tag, info, second, click });
  await goto(page, BASE, 900);
  await clearStorage(page);
}

// entries at 390 and 1440
for(const [W,H] of [[390,844],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1300); await clearStorage(page); resetRec(rec);
  await goto(page, BASE, 1600);
  await waitFor(page, `!!document.getElementById("lessonEntry")`, 8000);
  // scroll to second screen to click teacher entry
  await page.evaluate(`(() => { const h=document.querySelector(".home"); h.scrollTop = h.scrollHeight; })()`);
  await sleep(350);
  const lessonVisible = await page.evaluate(`(() => { const e=document.getElementById("lessonEntry"); const b=e.getBoundingClientRect(); return b.top>=0 && b.bottom<=innerHeight && b.width>0; })()`);
  await realClick(page, "#lessonEntry", { wait: 900 });
  const lesson = await page.evaluate(`({ url: location.href, hasStart: !!document.getElementById("fcStartBtn") })`);
  const lessonErr = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  await goto(page, BASE, 1400);
  await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
  await realClick(page, "#homeMenuBtn", { wait: 500 });
  await realClick(page, "#hmGroupClass", { wait: 350 });
  await realClick(page, "#hmFamily", { wait: 900 });
  const family = await page.evaluate(`({ url: location.href, hasStart: !!document.getElementById("fmStartBtn") })`);
  const familyErr = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  R.entries[tag] = { lessonVisible, lesson:{ ...lesson, err: lessonErr }, family:{ ...family, err: familyErr } };
}
R.errSummary = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "home.json"), JSON.stringify(R, null, 2));
for(const v of R.vps){
  const i=v.info;
  console.log("====", v.tag, JSON.stringify({ vp:i.vp, hOverflow:[i.hOverflowDoc,i.hOverflowHome], home:[i.home.clientW,i.home.scrollW,i.home.clientH,i.home.scrollH], primary:i.primary, link:i.link, more:i.more, strip:i.strip, stats:i.stats, lesson:i.lesson, counts:i.counts, heroHasStatsText:i.heroHasStatsText, heroHasTeacherText:i.heroHasTeacherText, heroHasLessonEl:i.heroHasLessonEl, firstScreen:i.firstScreen, moreBelowFold:i.moreBelowFold, stripInMore:i.stripInMore, statsInMore:i.statsInMore, lessonInMore:i.lessonInMore, ver:i.ver, bar:{sw:i.bar.sw,cw:i.bar.cw,overflowers:i.bar.overflowers}, primaryInVP:i.primaryInViewport, hit:i.primaryStyle.hitIsPrimary, bg:i.primaryStyle.bgImage.slice(0,30), click:v.click, second:v.second }));
}
console.log("ENTRIES", JSON.stringify(R.entries));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
