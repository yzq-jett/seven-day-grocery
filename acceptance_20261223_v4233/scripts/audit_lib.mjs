import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export const CHROME = "/opt/google/chrome/chrome";
export const BASE = process.env.QCR_BASE || "https://37r3hb2iavj1n44uijd.traesite.cn/";
export const OUT = "/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261223_v4233";
export const SHOTS = path.join(OUT, "shots");
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch(extraArgs = []){
  const port = 9700 + Math.floor(Math.random() * 250);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr420-"));
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--disable-background-networking", "--disable-component-update", "--disable-sync",
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank",
    ...extraArgs
  ], { stdio: "ignore" });
  for(let i = 0; i < 100; i++){
    try{
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === "page");
      if(page) return { proc, port, wsUrl: page.webSocketDebuggerUrl, profile };
    }catch(e){}
    await sleep(120);
  }
  throw new Error("Chrome 未能启动");
}
export async function connect(wsUrl){
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if(m.id && pending.has(m.id)){
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }else if(m.method){
      const arr = listeners.get(m.method);
      if(arr) arr.forEach(fn => { try{ fn(m.params); }catch(e){} });
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const on = (method, fn) => { if(!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };
  const evaluate = async expr => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if(r.exceptionDetails) throw new Error("页面报错：" + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  return { send, on, evaluate, close: () => ws.close() };
}
export function makeRecorder(page){
  const rec = { consoleErrors: [], consoleWarnings: [], exceptions: [], logErrors: [], requests: [], responses: [], failures: [], dialogs: [], apiRequests: [], sceneResp: [] };
  page.on("Runtime.consoleAPICalled", p => {
    const text = (p.args || []).map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(" ");
    const item = { type: p.type, text, ts: Date.now() };
    if(p.type === "error") rec.consoleErrors.push(item);
    else if(p.type === "warning") rec.consoleWarnings.push(item);
  });
  page.on("Runtime.exceptionThrown", p => {
    const d = p.exceptionDetails || {};
    rec.exceptions.push({ text: d.exception?.description || d.text || "exception", url: d.url, line: d.lineNumber, ts: Date.now() });
  });
  page.on("Log.entryAdded", p => { const e = p.entry || {}; if(e.level === "error") rec.logErrors.push({ text: e.text, url: e.url, ts: Date.now() }); });
  page.on("Network.requestWillBeSent", p => {
    const u = p.request?.url || "";
    const item = { url: u, method: p.request?.method, type: p.type, ts: Date.now() };
    rec.requests.push(item);
    if(/\/api(\/|\?|$)/.test(u)) rec.apiRequests.push(item);
  });
  page.on("Network.responseReceived", p => {
    const r = p.response || {};
    if(r.status >= 400) rec.responses.push({ url: r.url, status: r.status, ts: Date.now() });
    if(/\/art\/scenes\//.test(r.url)) rec.sceneResp.push({ url: r.url.split("/").pop(), status: r.status });
  });
  page.on("Network.loadingFailed", p => { if(!p.canceled) rec.failures.push({ error: p.errorText, type: p.type, ts: Date.now() }); });
  page.on("Page.javascriptDialogOpening", async p => {
    rec.dialogs.push({ type: p.type, message: p.message });
    try{ await page.send("Page.handleJavaScriptDialog", { accept: true }); }catch(e){}
  });
  return rec;
}
export function resetRec(rec){ for(const k of ["consoleErrors","consoleWarnings","exceptions","logErrors","requests","responses","failures","dialogs","apiRequests","sceneResp"]) rec[k].length = 0; }
export function errSummary(rec){
  return { consoleErrors: rec.consoleErrors.slice(), exceptions: rec.exceptions.slice(), logErrors: rec.logErrors.slice(), responses4xx5xx: rec.responses.slice(), failures: rec.failures.slice(), apiRequests: rec.apiRequests.slice(), consoleWarnings: rec.consoleWarnings.slice() };
}
export async function setup(page){
  await page.send("Runtime.enable"); await page.send("Page.enable"); await page.send("Network.enable");
  await page.send("Log.enable"); await page.send("DOM.enable"); await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
}
export async function viewport(page, w, h){
  await page.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  await sleep(150);
}
export async function goto(page, url, wait = 1200){ await page.send("Page.navigate", { url }); await sleep(wait); }
export async function clearStorage(page, origin = BASE){
  try{ await page.send("Storage.clearDataForOrigin", { origin: origin.replace(/\/$/, ""), storageTypes: "all" }); }catch(e){}
  try{ await page.evaluate(`(() => { try{ localStorage.clear(); sessionStorage.clear(); }catch(e){} })()`); }catch(e){}
}
export async function shot(page, name){
  const r = await page.send("Page.captureScreenshot", { format: "png" });
  const file = path.join(SHOTS, name.endsWith(".png") ? name : name + ".png");
  fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  return file;
}
export async function waitFor(page, expr, timeout = 8000, interval = 120){
  const t0 = Date.now();
  while(Date.now() - t0 < timeout){ try{ if(await page.evaluate(expr)) return true; }catch(e){} await sleep(interval); }
  return false;
}
export async function realClick(page, sel, opts = {}){
  const ok = await page.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.scrollIntoView({block:"center",inline:"nearest"}); return true; })()`);
  if(!ok) throw new Error("找不到元素 " + sel);
  await sleep(90);
  const r = await page.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); const b=el.getBoundingClientRect(); const cx=b.x+b.width/2, cy=b.y+b.height/2; const hit=document.elementFromPoint(cx,cy); return { cx,cy, top:Math.round(b.top),bottom:Math.round(b.bottom), hitTag:hit?hit.tagName:null, hitId:hit?hit.id:null, inside:!!(hit&&(hit===el||el.contains(hit)||hit.contains(el))) }; })()`);
  await page.send("Input.dispatchMouseEvent", { type:"mouseMoved", x:r.cx, y:r.cy });
  await page.send("Input.dispatchMouseEvent", { type:"mousePressed", x:r.cx, y:r.cy, button:"left", clickCount:1 });
  await page.send("Input.dispatchMouseEvent", { type:"mouseReleased", x:r.cx, y:r.cy, button:"left", clickCount:1 });
  await sleep(opts.wait == null ? 300 : opts.wait);
  return r;
}
export async function keyPress(page, key, code, vk){
  await page.send("Input.dispatchKeyEvent", { type:"rawKeyDown", key, code, windowsVirtualKeyCode:vk, nativeVirtualKeyCode:vk });
  await page.send("Input.dispatchKeyEvent", { type:"keyUp", key, code, windowsVirtualKeyCode:vk, nativeVirtualKeyCode:vk });
  await sleep(120);
}
export async function printToPDF(page, file, opts = {}){
  const r = await page.send("Page.printToPDF", { printBackground:true, preferCSSPageSize:true, ...opts });
  fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  return file;
}
export async function overflowInfo(page){
  return await page.evaluate(`(() => {
    const iw = window.innerWidth, doc = document.documentElement; const off = [];
    document.querySelectorAll("body *").forEach(el => {
      const cs = getComputedStyle(el);
      if(cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed") return;
      const r = el.getBoundingClientRect();
      if(r.width < 1 || r.height < 1) return;
      if(r.right > iw + 1 || r.left < -1) off.push({ tag:el.tagName, id:el.id||"", cls:String(el.className||"").slice(0,50), left:Math.round(r.left), right:Math.round(r.right) });
    });
    return { iw, docScrollW:doc.scrollWidth, docClientW:doc.clientWidth, hOverflow:doc.scrollWidth > iw + 1, docH:doc.scrollHeight, offenderCount:off.length, offenders:off.slice(0,6) };
  })()`);
}
export function pngSize(file){
  const b = fs.readFileSync(file);
  if(b.length < 24 || b.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bytes: b.length };
}
