import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, overflowInfo } from "./audit_lib.mjs";

const VPS = [[320,568],[360,640],[390,844],[414,896],[768,1024],[1440,900]];
const R = { vps: [], entries: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await goto(page, BASE, 1800);
await clearStorage(page);

for(const [W,H] of VPS){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1600);
  await waitFor(page, `!!document.getElementById("taskCard") && !!document.querySelector(".home-primary")`, 8000);
  await sleep(500);
  const info = await page.evaluate(`(() => {
    const rect = s => { const e = document.querySelector(s); if(!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left*10)/10, r: Math.round(b.right*10)/10, t: Math.round(b.top*10)/10, b: Math.round(b.bottom*10)/10, w: Math.round(b.width*10)/10, h: Math.round(b.height*10)/10 }; };
    const home = document.querySelector(".home");
    const primary = document.querySelector(".home-primary");
    const link = document.querySelector(".home-link");
    const pcs = getComputedStyle(primary);
    const pr = primary.getBoundingClientRect();
    const hit = document.elementFromPoint(pr.left + pr.width/2, pr.top + pr.height/2);
    const stageInteractive = [...document.querySelectorAll(".hero-stage button, .hero-stage a[href]")].map(e => ({ id: e.id, cls: e.className, text: (e.innerText||"").trim().replace(/\\s+/g," ").slice(0,40), rect: (() => { const b=e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), l: Math.round(b.left), r: Math.round(b.right) }; })() }));
    const overflowers = [...document.querySelectorAll("body *")].filter(e => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && (b.right > innerWidth + 0.5 || b.left < -0.5); }).map(e => ({ tag: e.tagName, id: e.id, cls: String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).slice(0,40), l: Math.round(e.getBoundingClientRect().left), r: Math.round(e.getBoundingClientRect().right) })).slice(0, 12);
    const hcs = getComputedStyle(home);
    return {
      vp: [innerWidth, innerHeight],
      doc: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, bodySW: document.body.scrollWidth },
      home: { ...rect(".home"), clientH: home.clientHeight, scrollH: home.scrollHeight, scrollW: home.scrollWidth, clientW: home.clientWidth, scrollbarColor: hcs.scrollbarColor, scrollbarWidth: hcs.scrollbarWidth, overflowX: hcs.overflowX, overflowY: hcs.overflowY },
      hero: rect(".hero"), bar: rect(".hero-bar"), stage: rect(".hero-stage"), sheet: rect(".hero-sheet"), bag: rect(".today-bag"), actions: rect(".hero-actions"), primary: rect(".home-primary"), link: rect(".home-link"), strip: rect(".hero-strip"), stats: rect(".hs-stats"), lesson: rect("#lessonEntry"), more: rect(".home-more"), rail: rect(".home-rail"), footer: rect(".footer-note"),
      texts: { h1: document.querySelector(".hero-sheet h1")?.innerText.replace(/\\s+/g," ").trim(), bagKicker: document.querySelector(".td-kicker")?.innerText, bagLine: document.querySelector(".td-line")?.innerText, primary: primary.innerText.replace(/\\s+/g," ").trim(), link: link.innerText.trim(), stats: document.querySelector(".hs-stats")?.innerText.trim(), lesson: document.querySelector("#lessonEntry")?.innerText.trim(), footer: document.querySelector(".footer-note")?.innerText.trim(), railItems: [...document.querySelectorAll(".rail-item")].map(e => e.innerText.replace(/\\s+/g," ").trim()) },
      counts: { primary: document.querySelectorAll(".home-primary").length, link: document.querySelectorAll(".home-link").length, rail: document.querySelectorAll(".rail-item").length, stageInteractive: stageInteractive.length, solidPrimaryInStage: [...document.querySelectorAll(".hero-stage button")].filter(b => { const cs=getComputedStyle(b); return cs.backgroundImage !== "none" || (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent"); }).length },
      stageInteractive,
      primaryStyle: { display: pcs.display, visibility: pcs.visibility, opacity: pcs.opacity, pointerEvents: pcs.pointerEvents, bgImage: pcs.backgroundImage, bgColor: pcs.backgroundColor, color: pcs.color, fontSize: pcs.fontSize, disabled: primary.disabled, hitIsPrimary: hit === primary || primary.contains(hit), hitTag: hit ? hit.tagName + "#" + hit.id : null },
      primaryInViewport: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0 && pr.right <= innerWidth,
      stripInViewport: (() => { const b = document.querySelector(".hero-strip").getBoundingClientRect(); return b.top < innerHeight && b.bottom <= innerHeight + 0.5; })(),
      moreBelowFold: (() => { const b = document.querySelector(".home-more").getBoundingClientRect(); return b.top >= innerHeight - 1; })(),
      footerInMore: !!document.querySelector(".home-more .footer-note"),
      statsInHero: !!document.querySelector(".hero .hs-stats"),
      overflowers,
      hOverflowDoc: document.documentElement.scrollWidth > innerWidth + 1,
      hOverflowHome: home.scrollWidth > home.clientWidth + 1
    };
  })()`);
  await shot(page, `home-${tag}-first.png`);
  // second screen: scroll .home container by one viewport
  await page.evaluate(`(() => { const h = document.querySelector(".home"); h.scrollTop = h.clientHeight; })()`);
  await sleep(450);
  const second = await page.evaluate(`(() => {
    const home = document.querySelector(".home");
    const r = s => { const e = document.querySelector(s); if(!e) return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), visible: b.top < innerHeight && b.bottom > 0 }; };
    return { scrollTop: Math.round(home.scrollTop), more: r(".home-more"), rail: r(".home-rail"), footer: r(".footer-note"), stats: r(".hs-stats"), lesson: r("#lessonEntry"), railItems: [...document.querySelectorAll(".rail-item")].map(e => ({ text: e.innerText.replace(/\\s+/g," ").trim(), visible: (() => { const b=e.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; })() })) };
  })()`);
  await shot(page, `home-${tag}-second.png`);
  await page.evaluate(`document.querySelector(".home").scrollTop = 0`);
  await sleep(200);
  // primary click test
  resetRec(rec);
  await realClick(page, ".home-primary", { wait: 650 });
  const clickRes = await page.evaluate(`({ hasTrial: !!document.querySelector(".trial"), hasTrialHome: !!document.getElementById("trialHome"), url: location.href, hasStart: !!document.getElementById("startBtn") })`);
  info.click = { ...clickRes, err: { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length } };
  R.vps.push({ tag, info, second });
  await goto(page, BASE, 1000);
  await clearStorage(page);
}

// entries: lesson entry + family via menu at 390 and 1440
for(const [W,H] of [[390,844],[1440,900]]){
  const tag = `${W}x${H}`;
  await viewport(page, W, H);
  await goto(page, BASE, 1500);
  await clearStorage(page);
  await goto(page, BASE, 1600);
  await waitFor(page, `!!document.getElementById("lessonEntry")`, 8000);
  resetRec(rec);
  await realClick(page, "#lessonEntry", { wait: 900 });
  const lesson = await page.evaluate(`({ url: location.href, hasStart: !!document.getElementById("fcStartBtn"), title: document.querySelector(".fc-h1")?.innerText?.trim() || document.title })`);
  await shot(page, `home-entry-lesson-${tag}.png`);
  const lessonErr = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  // back home and open menu -> Class -> family
  await goto(page, BASE, 1400);
  await waitFor(page, `!!document.getElementById("homeMenuBtn")`, 8000);
  await realClick(page, "#homeMenuBtn", { wait: 500 });
  await realClick(page, "#hmGroupClass", { wait: 350 });
  await realClick(page, "#hmFamily", { wait: 900 });
  const family = await page.evaluate(`({ url: location.href, hasStart: !!document.getElementById("fmStartBtn"), title: document.querySelector(".fc-h1")?.innerText?.trim() || document.title })`);
  await shot(page, `home-entry-family-${tag}.png`);
  const familyErr = { cErr: rec.consoleErrors.length, logErr: rec.logErrors.length, exc: rec.exceptions.length, r4: rec.responses.length, api: rec.apiRequests.length };
  R.entries[tag] = { lesson: { ...lesson, err: lessonErr }, family: { ...family, err: familyErr } };
}

R.errSummary = { consoleErrors: rec.consoleErrors.length, logErrors: rec.logErrors.length, exceptions: rec.exceptions.length, resp4xx: rec.responses.length, api: rec.apiRequests.length };
R.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "home.json"), JSON.stringify(R, null, 2));
console.log("DONE home", JSON.stringify(R.vps.map(v => ({
  tag: v.tag,
  hOverflow: [v.info.hOverflowDoc, v.info.hOverflowHome],
  docSW: v.info.doc.sw, home: [v.info.home.clientW, v.info.home.scrollW, v.info.home.clientH, v.info.home.scrollH],
  hero: v.info.hero, stage: v.info.stage, primary: v.info.primary, link: v.info.link, strip: v.info.strip, stats: v.info.stats, lesson: v.info.lesson, more: v.info.more, footer: v.info.footer,
  counts: v.info.counts, primaryInViewport: v.info.primaryInViewport, stripInViewport: v.info.stripInViewport, moreBelowFold: v.info.moreBelowFold,
  hit: v.info.primaryStyle.hitIsPrimary, bg: v.info.primaryStyle.bgImage.slice(0, 30), click: v.info.click, second: v.second, overflowers: v.info.overflowers
})), null, 1));
console.log("ENTRIES", JSON.stringify(R.entries));
console.log("ERR", JSON.stringify(R.errSummary));
page.close(); proc.kill("SIGKILL"); process.exit(0);
