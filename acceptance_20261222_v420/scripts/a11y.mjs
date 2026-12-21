import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, makeRecorder, resetRec, setup, viewport, goto, clearStorage, shot, waitFor, realClick, keyPress, overflowInfo } from "./audit_lib.mjs";

const result = { steps: [], errors: {} };
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
const rec = makeRecorder(page);
await setup(page);
await viewport(page, 1440, 900);

const step = (name, data) => { result.steps.push({ name, ...data }); };
const activeInfo = async () => await page.evaluate(`(() => {
  const el = document.activeElement;
  if(!el) return null;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return {
    tag: el.tagName, id: el.id || "", cls: String(el.className || "").slice(0, 80),
    text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 40),
    focusVisible: el.matches(":focus-visible"),
    outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor, outlineOffset: cs.outlineOffset,
    boxShadow: cs.boxShadow === "none" ? "none" : cs.boxShadow.slice(0, 90),
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    inDrawer: !!el.closest(".drawer"),
    transform: cs.transform
  };
})()`);
const enter = async () => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r", unmodifiedText: "\r" });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await sleep(180);
};
const tab = async (shift = false) => {
  const mods = shift ? 8 : 0;
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: mods });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: mods });
  await sleep(140);
};

// ---------- 1. skip link ----------
await goto(page, BASE, 1200);
await clearStorage(page);
await goto(page, BASE, 1600);
await waitFor(page, `!!document.getElementById("startBtn")`, 8000);
await sleep(300);
const skipInit = await page.evaluate(`(() => {
  const a = document.querySelector(".skip-link");
  if(!a) return { exists: false };
  const cs = getComputedStyle(a), r = a.getBoundingClientRect();
  return { exists: true, href: a.getAttribute("href"), text: a.textContent.trim(), transform: cs.transform, top: Math.round(r.top), bottom: Math.round(r.bottom), appTabindex: document.getElementById("app")?.getAttribute("tabindex"), activeAtStart: document.activeElement?.tagName };
})()`);
await page.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
await tab();
const skipFocus = await activeInfo();
const skipFocusStyles = await page.evaluate(`(() => {
  const a = document.querySelector(".skip-link"); const cs = getComputedStyle(a); const r = a.getBoundingClientRect();
  return { transform: cs.transform, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor, top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), opacity: cs.opacity, visibleInViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight };
})()`);
await shot(page, "a11y-skip-link-focus-1440x900.png");
await enter();
await sleep(500);
const afterSkipEnter = await page.evaluate(`(() => {
  const el = document.activeElement; const a = document.querySelector(".skip-link"); const cs = getComputedStyle(a); const r = a.getBoundingClientRect();
  return { activeTag: el?.tagName, activeId: el?.id, hash: location.hash, scrollY: Math.round(scrollY), skipTransformAfter: cs.transform, skipTopAfter: Math.round(r.top) };
})()`);
await shot(page, "a11y-skip-link-target-1440x900.png");
step("skipLink", { skipInit, skipFocus, skipFocusStyles, afterSkipEnter });

// ---------- 2. focus ring / tab order ----------
await goto(page, BASE, 1400);
await waitFor(page, `!!document.getElementById("startBtn")`, 8000);
await sleep(300);
await page.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
const tabOrder = [];
for(let i = 0; i < 8; i++){
  await tab();
  const a = await activeInfo();
  const ringVisible = (a.outlineStyle !== "none" && parseFloat(a.outlineWidth) > 0) || a.boxShadow !== "none";
  tabOrder.push({ i: i + 1, tag: a.tag, id: a.id, cls: a.cls, text: a.text, focusVisible: a.focusVisible, outline: `${a.outlineWidth} ${a.outlineStyle} ${a.outlineColor}`, boxShadow: a.boxShadow, ringVisible, rect: a.rect });
  if(i === 2) await shot(page, "a11y-focus-ring-tab3-1440x900.png");
}
step("focusRing", { tabOrder, allRingVisible: tabOrder.every(x => x.ringVisible), allFocusVisible: tabOrder.every(x => x.focusVisible) });

// focus ring on key controls explicitly (keyboard modality already set)
const ringSelectors = ["#startBtn", "#trialBtn", "#homeMenuBtn"];
const ringSamples = [];
for(const sel of ringSelectors){
  await page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.focus()`);
  await sleep(120);
  const a = await activeInfo();
  ringSamples.push({ sel, ...a, ringVisible: (a.outlineStyle !== "none" && parseFloat(a.outlineWidth) > 0) || a.boxShadow !== "none" });
}
await page.evaluate(`document.getElementById("startBtn")?.focus()`);
await sleep(120);
await shot(page, "a11y-focus-ring-startBtn-1440x900.png");
step("ringSamples", { ringSamples });

// ---------- 3. drawer Esc + focus return (home menu) ----------
await page.evaluate(`document.getElementById("homeMenuBtn")?.focus()`);
await sleep(150);
const beforeOpen = await activeInfo();
await enter();
await waitFor(page, `!!document.querySelector(".drawer") && !!document.getElementById("drawerClose")`, 4000);
await sleep(450);
const drawerOpen = await page.evaluate(`(() => {
  const d = document.querySelector(".drawer"); const c = document.getElementById("drawerClose"); const m = document.querySelector(".drawer-mask");
  const cs = c ? getComputedStyle(c) : null; const r = c ? c.getBoundingClientRect() : null;
  return {
    exists: !!d, role: d?.getAttribute("role"), ariaModal: d?.getAttribute("aria-modal"), ariaLabel: d?.getAttribute("aria-label"),
    bodyClass: document.body.className,
    closeBtn: !!c, closeAria: c?.getAttribute("aria-label"),
    maskAriaHidden: m?.getAttribute("aria-hidden"),
    activeTag: document.activeElement?.tagName, activeId: document.activeElement?.id,
    closeOutline: cs ? { w: cs.outlineWidth, s: cs.outlineStyle, c: cs.outlineColor, shadow: cs.boxShadow === "none" ? "none" : cs.boxShadow.slice(0, 80) } : null,
    closeRect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
    focusables: [...d.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])')].length
  };
})()`);
await shot(page, "a11y-drawer-open-focus-1440x900.png");
// focus trap: Shift+Tab wraps to last, Tab wraps to first
await tab(true);
const trapShiftTab = await activeInfo();
await tab();
const trapTabBack = await activeInfo();
const trapLoop = [];
for(let i = 0; i < 24; i++){
  await tab();
  const a = await activeInfo();
  trapLoop.push(a.inDrawer);
}
const trapStayed = trapLoop.every(Boolean);
const focusAfterLoop = await activeInfo();
// Escape closes and restores focus
await keyPress(page, "Escape", "Escape", 27);
await sleep(500);
const drawerClosed = await page.evaluate(`(() => ({
  drawerExists: !!document.querySelector(".drawer"), maskExists: !!document.querySelector(".drawer-mask"),
  bodyClass: document.body.className,
  activeTag: document.activeElement?.tagName, activeId: document.activeElement?.id,
  activeText: (document.activeElement?.innerText || "").trim().slice(0, 30)
}))()`);
const afterEscActive = await activeInfo();
await shot(page, "a11y-drawer-esc-focus-return-1440x900.png");
step("drawerHome", { beforeOpen: { id: beforeOpen.id, text: beforeOpen.text }, drawerOpen, trapShiftTab: { id: trapShiftTab.id, inDrawer: trapShiftTab.inDrawer, cls: trapShiftTab.cls }, trapTabBack: { id: trapTabBack.id, inDrawer: trapTabBack.inDrawer }, trapStayed, focusAfterLoop: { id: focusAfterLoop.id, inDrawer: focusAfterLoop.inDrawer }, drawerClosed, afterEscActive: { id: afterEscActive.id, tag: afterEscActive.tag, focusVisible: afterEscActive.focusVisible, ringVisible: (afterEscActive.outlineStyle !== "none" && parseFloat(afterEscActive.outlineWidth) > 0) || afterEscActive.boxShadow !== "none" } });

// second drawer: menu -> rules (nested switch), Esc returns to homeMenuBtn
await enter();
await waitFor(page, `!!document.getElementById("hmRule")`, 4000);
await sleep(350);
await page.evaluate(`document.getElementById("hmRule")?.focus()`);
await enter();
await sleep(500);
const ruleOpen = await page.evaluate(`(() => ({ drawerExists: !!document.querySelector(".drawer"), title: document.querySelector(".drawer h2")?.textContent?.trim(), activeId: document.activeElement?.id, activeInDrawer: !!document.activeElement?.closest(".drawer") }))()`);
await keyPress(page, "Escape", "Escape", 27);
await sleep(450);
const ruleClosed = await page.evaluate(`(() => ({ drawerExists: !!document.querySelector(".drawer"), activeId: document.activeElement?.id, activeTag: document.activeElement?.tagName, bodyClass: document.body.className }))()`);
step("drawerRule", { ruleOpen, ruleClosed });

// lesson guide drawer Esc/focus return
resetRec(rec);
await goto(page, BASE + "?lesson=1", 1200);
await clearStorage(page);
await goto(page, BASE + "?lesson=1", 1500);
await waitFor(page, `!!document.getElementById("fcStartBtn")`, 8000);
await realClick(page, "#fcStartBtn", { wait: 450 });
await realClick(page, "#fcPreStart", { wait: 450 });
for(let q = 0; q < 5; q++){
  await page.evaluate(`document.querySelectorAll(".fc-basis-opts .fc-opt")[${q % 5}]?.click()`);
  await sleep(150);
  await page.evaluate(`(() => { const o = document.querySelectorAll(".fc-action-opts .fc-opt"); const a = o[${q % 5}]; if(a && !a.disabled) a.click(); })()`);
  await sleep(150);
  await page.evaluate(`document.getElementById("fcNext")?.click()`);
  await sleep(260);
}
await realClick(page, "#fcStartGame", { wait: 900 });
await waitFor(page, `!!document.getElementById("lessonGuideBtn")`, 6000);
await sleep(300);
const guideBtnInfo = await page.evaluate(`(() => { const b = document.getElementById("lessonGuideBtn"); const r = b?.getBoundingClientRect(); return { exists: !!b, text: b?.innerText?.trim(), rect: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null }; })()`);
await page.evaluate(`document.getElementById("lessonGuideBtn")?.focus()`);
await enter();
await waitFor(page, `!!document.querySelector(".drawer") && !!document.getElementById("drawerClose")`, 4000);
await sleep(450);
const guideOpen = await page.evaluate(`(() => ({ drawerExists: !!document.querySelector(".drawer"), title: document.querySelector(".drawer h2")?.textContent?.trim(), activeId: document.activeElement?.id, activeInDrawer: !!document.activeElement?.closest(".drawer") }))()`);
await keyPress(page, "Escape", "Escape", 27);
await sleep(450);
const guideClosed = await page.evaluate(`(() => ({ drawerExists: !!document.querySelector(".drawer"), activeId: document.activeElement?.id, activeTag: document.activeElement?.tagName, activeText: (document.activeElement?.innerText || "").trim().slice(0, 24) }))()`);
step("drawerLessonGuide", { guideBtnInfo, guideOpen, guideClosed });

// ---------- 4. reduced motion ----------
resetRec(rec);
await goto(page, BASE, 1400);
await waitFor(page, `!!document.getElementById("startBtn")`, 8000);
await sleep(300);
await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await sleep(300);
const reducedBefore = await page.evaluate(`(() => {
  const mm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const probe = sel => { const el = document.querySelector(sel); if(!el) return null; const cs = getComputedStyle(el); return { sel, transitionDuration: cs.transitionDuration, transitionDelay: cs.transitionDelay, animationDuration: cs.animationDuration, animationName: cs.animationName, scrollBehavior: cs.scrollBehavior, transform: cs.transform }; };
  return { mm, html: probe("html"), body: probe("body"), skip: probe(".skip-link"), startBtn: probe("#startBtn"), heroSheet: probe(".hero-sheet"), aiBtn: probe("#aiManagerBtn") };
})()`);
const reducedProps = await page.evaluate(`(() => {
  const probe = sel => { const el = document.querySelector(sel); if(!el) return null; const cs = getComputedStyle(el); return { sel, transitionProperty: cs.transitionProperty, transitionDuration: cs.transitionDuration, animationName: cs.animationName, animationDuration: cs.animationDuration }; };
  return [probe("#startBtn"), probe("#trialBtn"), probe(".sp"), probe(".hero-sheet")];
})()`);
await shot(page, "a11y-reduced-motion-home-1440x900.png");
// open drawer under reduced motion
await page.evaluate(`document.getElementById("homeMenuBtn")?.focus()`);
await enter();
await waitFor(page, `!!document.querySelector(".drawer")`, 4000);
await sleep(250);
const reducedDrawer = await page.evaluate(`(() => {
  const probe = sel => { const el = document.querySelector(sel); if(!el) return null; const cs = getComputedStyle(el); return { sel, transitionProperty: cs.transitionProperty, transitionDuration: cs.transitionDuration, animationDuration: cs.animationDuration, animationName: cs.animationName, transform: cs.transform, opacity: cs.opacity }; };
  return { drawer: probe(".drawer"), mask: probe(".drawer-mask"), hmItem: probe(".hm-item"), skip: probe(".skip-link"), activeId: document.activeElement?.id };
})()`);
await keyPress(page, "Escape", "Escape", 27);
await sleep(300);
// try clicking startBtn -> transition/active scale should be none
await page.evaluate(`window.scrollTo(0, 0)`);
await sleep(150);
await page.evaluate(`document.getElementById("startBtn")?.focus()`);
const reducedAfter = await page.evaluate(`(() => {
  const all = [...document.querySelectorAll("body *")];
  let maxTrans = 0, maxAnim = 0, over = [];
  for(const el of all){
    const cs = getComputedStyle(el);
    const td = cs.transitionDuration.split(",").map(s => parseFloat(s) * (s.includes("ms") ? 0.001 : 1));
    const ad = cs.animationDuration.split(",").map(s => parseFloat(s) * (s.includes("ms") ? 0.001 : 1));
    const t = Math.max(0, ...td), a = Math.max(0, ...ad);
    if(t > maxTrans) maxTrans = t;
    if(a > maxAnim) maxAnim = a;
    if((t > 0.001 || a > 0.001) && over.length < 8) over.push({ tag: el.tagName, cls: String(el.className || "").slice(0, 40), t, a });
  }
  return { count: all.length, maxTransitionSec: maxTrans, maxAnimationSec: maxAnim, over };
})()`);
await page.send("Emulation.setEmulatedMedia", { features: [] });
await sleep(200);
const reducedOff = await page.evaluate(`matchMedia("(prefers-reduced-motion: reduce)").matches`);
step("reducedMotion", { reducedBefore, reducedProps, reducedDrawer, reducedAfter, reducedOff });

// ---------- 5. skip link at 390x844 ----------
await viewport(page, 390, 844);
await goto(page, BASE, 1500);
await waitFor(page, `!!document.getElementById("startBtn")`, 8000);
await sleep(300);
await page.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
await tab();
const skipMobile = await activeInfo();
const skipMobileStyles = await page.evaluate(`(() => { const a = document.querySelector(".skip-link"); const cs = getComputedStyle(a); const r = a.getBoundingClientRect(); return { transform: cs.transform, outline: cs.outlineWidth + " " + cs.outlineStyle, top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), visible: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; })()`);
await shot(page, "a11y-skip-link-focus-390x844.png");
await enter();
await sleep(400);
const skipMobileAfter = await page.evaluate(`({ activeId: document.activeElement?.id, hash: location.hash })`);
step("skipLinkMobile", { skipMobile: { id: skipMobile.id, cls: skipMobile.cls, text: skipMobile.text, focusVisible: skipMobile.focusVisible, outline: skipMobile.outline, ringVisible: (skipMobile.outlineStyle !== "none" && parseFloat(skipMobile.outlineWidth) > 0) || skipMobile.boxShadow !== "none" }, skipMobileStyles, skipMobileAfter });

result.errSummary = { consoleErrors: rec.consoleErrors.length, logErrors: rec.logErrors.length, exceptions: rec.exceptions.length, resp4xx: rec.responses.length, api: rec.apiRequests.length };
result.errors = { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), resp4xx: rec.responses.slice(), api: rec.apiRequests.slice() };
fs.writeFileSync(path.join(OUT, "a11y.json"), JSON.stringify(result, null, 2));
console.log("DONE", JSON.stringify({
  skipInit, skipFocus: { id: skipFocus.id, cls: skipFocus.cls, focusVisible: skipFocus.focusVisible, outline: skipFocus.outline, boxShadow: skipFocus.boxShadow }, skipFocusStyles, afterSkipEnter,
  tabOrder: tabOrder.map(t => [t.i, t.id || t.tag, t.cls.slice(0, 24), t.ringVisible, t.focusVisible]),
  ringSamples: ringSamples.map(r => [r.sel, r.focusVisible, r.outline, r.boxShadow.slice(0, 40), r.ringVisible]),
  drawerOpen: { ...drawerOpen, focusables: drawerOpen.focusables },
  trapShiftTab: { id: trapShiftTab.id, cls: trapShiftTab.cls, inDrawer: trapShiftTab.inDrawer }, trapTabBack: { id: trapTabBack.id, inDrawer: trapTabBack.inDrawer }, trapStayed, drawerClosed, afterEsc: result.steps.find(s => s.name === "drawerHome").afterEscActive,
  ruleOpen, ruleClosed, guideOpen, guideClosed,
  reducedBefore, reducedDrawer, reducedAfter, reducedOff, skipMobile: { id: skipMobile.id, focusVisible: skipMobile.focusVisible, outline: skipMobile.outline, boxShadow: skipMobile.boxShadow }, skipMobileStyles, skipMobileAfter,
  err: result.errSummary
}));
page.close();
proc.kill("SIGKILL");
process.exit(0);
