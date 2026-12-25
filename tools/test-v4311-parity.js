/* v4.31.1 首页「更多玩法」整块居中回归（npm run test:v4311）
   - 1440：1200 宽块在页面内容区内左右留白相等，标题行、六个入口与块同中心，不偏左；
   - 390：块与三摊卡片同宽居中，六入口 2 列排布、无横向溢出；
   - 同时确认首页三摊与六入口数量未回退。
   用法：npm run build && node tools/test-v4311-parity.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createApp } from "../server/app.js";
import { MemoryStore } from "../server/store.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}
async function launch(profile){
  const port = 10610 + Math.floor(Math.random() * 120);
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--window-size=1440,1000", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"
  ], { stdio:"ignore" });
  for(let i = 0; i < 80; i++){
    try{
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === "page");
      if(page) return { proc, wsUrl:page.webSocketDebuggerUrl };
    }catch(_e){ /* 等待 Chrome */ }
    await sleep(100);
  }
  throw new Error("Chrome 未能启动");
}
async function cdp(wsUrl){
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if(m.id && pending.has(m.id)){
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id:mid, method, params }));
  });
  await send("Runtime.enable");
  await send("Page.enable");
  const evaluate = async expr => {
    const r = await send("Runtime.evaluate", { expression:expr, awaitPromise:true, returnByValue:true });
    if(r.exceptionDetails) throw new Error("页面报错：" + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  return { send, evaluate, close:() => ws.close() };
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v4311-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);
  const waitFor = async (expr, timeout = 8000) => {
    const t0 = Date.now();
    while(Date.now() - t0 < timeout){
      try{ if(await page.evaluate(expr)) return true; }catch(_e){}
      await sleep(80);
    }
    return false;
  };
  const openHome = async (w, h) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
    await page.send("Page.navigate", { url: base }); await sleep(450);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    await waitFor(`!!document.querySelector(".v427-home .home-more-fold")`);
    await sleep(250);
  };
  const observe = () => page.evaluate(`(() => {
    const q = s => document.querySelector(s);
    const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), right:Math.round(r.right), bottom:Math.round(r.bottom) }; };
    const more = q(".v427-home .home-more-fold"), cards = q(".v427-home .cards");
    const head = q(".v427-home .more-head"), rail = q(".v427-home .home-rail");
    const items = [...document.querySelectorAll(".v427-home .home-rail .rail-item")];
    const page = q(".v427-home"), pageEl = q(".v427-home .page");
    return {
      more:R(more), cards:R(cards), head:R(head), rail:R(rail),
      headText:head ? head.textContent : "",
      items:items.map(R), itemCount:items.length,
      itemTexts:items.map(x => (x.querySelector("b") || {}).textContent || ""),
      innerW:innerWidth, innerH:innerHeight,
      hScroll:document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1
        || (page ? page.scrollWidth > page.clientWidth + 1 : true)
        || (pageEl ? pageEl.scrollWidth > pageEl.clientWidth + 1 : true)
    };
  })()`);

  try{
    await openHome(1440, 900);
    const d = await observe();
    const center = d.more ? (d.more.x + d.more.right) / 2 : -1;
    const leftSpace = d.more && d.cards ? d.more.x - d.cards.x : -1;
    const rightSpace = d.more && d.cards ? d.cards.right - d.more.right : -1;
    const headCenter = d.head ? (d.head.x + d.head.right) / 2 : -1;
    const railCenter = d.rail ? (d.rail.x + d.rail.right) / 2 : -1;
    const allInside = d.items.every(it => d.more && it.x >= d.more.x - 1 && it.right <= d.more.right + 1 && it.y >= d.more.y - 1 && it.bottom <= d.more.bottom + 1);
    check("v4.31.1 1440 更多玩法 1200 宽块居中，左右留白相等，不再偏左",
      d.more && Math.abs(d.more.w - 1200) <= 2 && Math.abs(center - d.innerW / 2) <= 2
      && Math.abs(leftSpace - rightSpace) <= 2 && leftSpace > 20 && !d.hScroll,
      `more=${d.more ? d.more.x + "→" + d.more.right + " w" + d.more.w : "-"} center=${center} 留白=${leftSpace}/${rightSpace}`);
    check("v4.31.1 1440 标题行、六个入口与留白同中心，六项全部落在块内",
      d.itemCount === 6 && /更多玩法/.test(d.headText) && Math.abs(headCenter - center) <= 2 && Math.abs(railCenter - center) <= 2
      && allInside,
      `items=${d.itemCount} headCenter=${headCenter} railCenter=${railCenter} inside=${allInside}`);
    check("v4.31.1 1440 首页三摊与六个玩法入口未回退",
      d.cards && d.cards.w >= 1200 && d.itemTexts.join("/") === "每日一局/每日挑战/今日小报/市场行情/训练模式/AI 店长"
      && !!await page.evaluate(`!!document.getElementById("railRescue") && !!document.getElementById("lessonEntry") && !!document.getElementById("railAll")`),
      `cards=${d.cards ? d.cards.w : "-"} items=${d.itemTexts.join("/")}`);

    await openHome(390, 844);
    const m = await observe();
    const mCenter = m.more ? (m.more.x + m.more.right) / 2 : -1;
    const mLeft = m.more && m.cards ? m.more.x - m.cards.x : -1;
    const mRight = m.more && m.cards ? m.cards.right - m.more.right : -1;
    const twoCols = m.items.length === 6 && m.items[0] && m.items[1] && Math.abs(m.items[0].y - m.items[1].y) <= 2 && m.items[2].y > m.items[0].y + 10;
    const mInside = m.items.every(it => m.more && it.x >= m.more.x - 1 && it.right <= m.more.right + 1);
    check("v4.31.1 390 更多玩法与三摊同宽居中、六入口 2 列、无横向溢出",
      m.more && m.cards && Math.abs(m.more.w - m.cards.w) <= 2 && Math.abs(mCenter - m.innerW / 2) <= 2
      && Math.abs(mLeft - mRight) <= 2 && m.itemCount === 6 && twoCols && mInside && !m.hScroll
      && (m.more.y > m.cards.bottom),
      `more=${m.more ? m.more.x + "→" + m.more.right + " w" + m.more.w : "-"} cards=${m.cards ? m.cards.w : "-"} h=${m.hScroll}`);
  }catch(e){
    console.log("首页更多玩法居中回归异常：", e && e.stack || e);
    check("首页更多玩法居中回归运行未抛异常", false, String(e && e.message || e));
  }finally{
    try{ page.close(); }catch(_e){}
    try{ proc.kill("SIGKILL"); }catch(_e){}
    server.close();
  }

  const ok = results.filter(r => r.ok).length;
  console.log(`\n${ok}/${results.length} 通过`);
  if(ok !== results.length){
    console.log("失败项：" + results.filter(r => !r.ok).map(r => r.name).join("、"));
    process.exit(1);
  }
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
