/* v4.31.0 日终复盘三栏回归（npm run test:v4310）
   - 桌面 1440：左今日流水 / 中「夜晚叙事 → AI 店长复盘 → 影响账单 → 今日知识点 → 结果卡」/
     右七日结局图鉴 + 明日预告，三栏并排、底部无逐条折叠区；
   - 手机 390：单列 中栏主体 → 左栏流水 → 右栏图鉴，关键信息首屏可见、无横向溢出；
   - 保留打印按钮、结果卡入口、流水点击回放与原有水合/对比度节点。
   用法：npm run build && node tools/test-v4310-review.js（需要本机 Chrome） */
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
  const port = 10210 + Math.floor(Math.random() * 120);
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--window-size=1440,1000",
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v4310-"));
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
  const resolveDay = async (w, h) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
    await page.send("Page.navigate", { url: base }); await sleep(450);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base }); await sleep(700);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`!!document.querySelector(".inspect-btn")`);
    await sleep(220);
    await page.evaluate(`(() => {
      [...document.querySelectorAll(".inspect-btn")].forEach(b => b.click());
      const start = document.getElementById("startDisposeBtn");
      if(start && !start.disabled) start.click();
      return true;
    })()`);
    await waitFor(`!!document.querySelector(".bay .basis-chip")`, 5000);
    await sleep(260);
    await page.evaluate(`(() => {
      document.querySelectorAll(".bay").forEach(bay => {
        const chip = bay.querySelector(".basis-chip"); if(chip) chip.click();
        const act = bay.querySelector('.act[data-a="sell"]') || bay.querySelector(".act:not([disabled])");
        if(act && !act.disabled) act.click();
      });
      const btn = document.getElementById("confirmBatchBtn");
      if(btn && !btn.disabled) btn.click();
      return true;
    })()`);
    await waitFor(`!!document.querySelector(".ledger-mid-sheet")`, 6000);
    await sleep(650);
  };

  try{
    /* ================================================================
       1) 1440 三栏与中栏直接展开顺序
    ================================================================ */
    await resolveDay(1440, 900);
    const desk = await page.evaluate(`(() => {
      const q = s => document.querySelector(s);
      const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), right:Math.round(r.right), bottom:Math.round(r.bottom) }; };
      const vis = el => { if(!el) return false; const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0; };
      const flow = q(".ledger-flow-sheet"), mid = q(".ledger-mid-sheet"), atlas = q(".atlas-sheet");
      const blocks = [q(".night-narrative"), q("#dayReview"), q("#dayImpact"), q("#dayKnowledge"), q("#resultDock")];
      const tops = blocks.map(b => b ? Math.round(b.getBoundingClientRect().top) : null);
      const scroll = q(".ledger-mid-scroll");
      const page = q(".ledger-page.v428-ledger");
      const h2 = q(".night-narrative h2");
      return {
        rects:{ flow:R(flow), mid:R(mid), atlas:R(atlas) },
        vis:{ flow:vis(flow), mid:vis(mid), atlas:vis(atlas), blocks:blocks.map(vis) },
        blockTops:tops,
        ordered:blocks.every(Boolean) && tops.every((t, i) => i === 0 || t > tops[i - 1]),
        folds:document.querySelectorAll(".ledger-fold, #nightNarrativeFold, #dayReviewFold").length,
        middleScroll:scroll ? getComputedStyle(scroll).overflowY : "",
        knowledgeRows:document.querySelectorAll("#dayKnowledge .ledger-src-row").length,
        flowRows:document.querySelectorAll(".ledger-flow-sheet .flow-row").length,
        atlasCells:document.querySelectorAll(".atlas-sheet .atlas-cell").length,
        hasResult:!!q("#resultCardBtn") && vis(q("#resultCardBtn")),
        hasPrint:!!q("#printLedgerBtn") && vis(q("#printLedgerBtn")),
        hasTomorrow:!!q(".tomorrow") && vis(q(".tomorrow")),
        h2Top:h2 ? Math.round(h2.getBoundingClientRect().top) : -1,
        innerH:innerHeight,
        hScroll:document.documentElement.scrollWidth > innerWidth + 1 || (page ? page.scrollWidth > page.clientWidth + 1 : true),
        midClip:mid ? mid.scrollWidth > mid.clientWidth + 1 : true
      };
    })()`);
    const sameRow = Math.abs(desk.rects.flow.y - desk.rects.mid.y) <= 2 && Math.abs(desk.rects.mid.y - desk.rects.atlas.y) <= 2;
    const colsOrder = desk.rects.flow.right <= desk.rects.mid.x + 1 && desk.rects.mid.right <= desk.rects.atlas.x + 1;
    check("v4.31.0 1440 三栏并排：左今日流水 / 中复盘主体 / 右结局图鉴，无横向溢出",
      sameRow && colsOrder && desk.vis.flow && desk.vis.mid && desk.vis.atlas && !desk.hScroll && !desk.midClip,
      `flow=${desk.rects.flow.w} mid=${desk.rects.mid.w} atlas=${desk.rects.atlas.w} sameRow=${sameRow} h=${desk.hScroll}`);
    check("v4.31.0 1440 中栏按顺序直接展开：夜晚叙事 → AI 店长复盘 → 影响账单 → 今日知识点 → 结果卡",
      desk.ordered && desk.vis.blocks.every(Boolean) && desk.middleScroll === "auto" && desk.h2Top >= 0 && desk.h2Top < desk.innerH,
      `tops=${desk.blockTops.join("/")} scroll=${desk.middleScroll}`);
    check("v4.31.0 1440 底部不再有逐条展开折叠区，知识/流水/图鉴/结果卡/打印/预告齐全",
      desk.folds === 0 && desk.knowledgeRows === 3 && desk.flowRows === 3 && desk.atlasCells === 13
      && desk.hasResult && desk.hasPrint && desk.hasTomorrow,
      `folds=${desk.folds} knowledge=${desk.knowledgeRows} flow=${desk.flowRows} atlas=${desk.atlasCells}`);

    /* 流水点击回放与打印入口保留 */
    await page.evaluate(`(() => { const r = document.querySelector(".ledger-flow-sheet .flow-row"); if(r) r.click(); return true; })()`);
    await sleep(200);
    const flowOpen = await page.evaluate(`(() => {
      const row = document.querySelector(".ledger-flow-sheet .flow-row");
      const detail = row ? row.querySelector(".flow-detail") : null;
      return { open:!!(row && row.classList.contains("open")), detail:!!(detail && !detail.hidden), text:detail ? detail.innerText : "" };
    })()`);
    check("v4.31.0 左栏流水点击仍可回放依据/处置/知识点",
      flowOpen.open && flowOpen.detail && /你的依据/.test(flowOpen.text) && /一句知识点/.test(flowOpen.text),
      flowOpen.text.replace(/\s+/g, " ").slice(0, 50));
    await page.evaluate(`window.__printCalls = 0; window.print = function(){ window.__printCalls += 1; }; true`);
    await page.evaluate(`document.getElementById("printLedgerBtn").click(); true`);
    await sleep(1100);
    check("v4.31.0 打印今日结账簿按钮仍只触发一次 window.print",
      await page.evaluate(`window.__printCalls === 1`), await page.evaluate(`String(window.__printCalls)`));

    /* ================================================================
       2) 390 单列：中栏主体 → 左栏流水 → 右栏图鉴，首屏可见、无横向溢出
    ================================================================ */
    await resolveDay(390, 844);
    const mob = await page.evaluate(`(() => {
      const q = s => document.querySelector(s);
      const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), right:Math.round(r.right), bottom:Math.round(r.bottom) }; };
      const vis = el => { if(!el) return false; const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0; };
      const mid = q(".ledger-mid-sheet"), flow = q(".ledger-flow-sheet"), atlas = q(".atlas-sheet");
      const blocks = [q(".night-narrative"), q("#dayReview"), q("#dayImpact"), q("#dayKnowledge"), q("#resultDock")];
      const tops = blocks.map(b => b ? Math.round(b.getBoundingClientRect().top) : null);
      const h2 = q(".night-narrative h2");
      const page = q(".ledger-page.v428-ledger");
      const order = [...document.querySelectorAll(".ledger-main > .sheet")].map(el => el.className);
      return {
        rects:{ mid:R(mid), flow:R(flow), atlas:R(atlas) },
        vis:{ mid:vis(mid), flow:vis(flow), atlas:vis(atlas), blocks:blocks.map(vis) },
        blockTops:tops,
        ordered:blocks.every(Boolean) && tops.every((t, i) => i === 0 || t > tops[i - 1]),
        order,
        folds:document.querySelectorAll(".ledger-fold, #nightNarrativeFold, #dayReviewFold").length,
        h2:R(h2),
        innerH:innerHeight,
        hScroll:document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1 || (page ? page.scrollWidth > page.clientWidth + 1 : true),
        scrollable:(page ? page.scrollHeight > page.clientHeight : false) || document.documentElement.scrollHeight > innerHeight,
        knowledgeRows:document.querySelectorAll("#dayKnowledge .ledger-src-row").length,
        flowRows:document.querySelectorAll(".ledger-flow-sheet .flow-row").length,
        atlasCells:document.querySelectorAll(".atlas-sheet .atlas-cell").length
      };
    })()`);
    const stacked = mob.rects.mid.bottom <= mob.rects.flow.y + 1 && mob.rects.flow.bottom <= mob.rects.atlas.y + 1
      && Math.abs(mob.rects.mid.x - mob.rects.flow.x) <= 1 && Math.abs(mob.rects.flow.x - mob.rects.atlas.x) <= 1;
    check("v4.31.0 390 单列顺序：中栏主体 → 左栏流水 → 右栏图鉴，无横向溢出",
      stacked && mob.order.length === 3 && /ledger-mid-sheet/.test(mob.order[0]) && /ledger-flow-sheet/.test(mob.order[1]) && /atlas-sheet/.test(mob.order[2])
      && mob.vis.mid && mob.vis.flow && mob.vis.atlas && !mob.hScroll && mob.scrollable,
      `order=${mob.order.map(s => s.split(" ").find(x => /mid|flow|atlas/.test(x))).join("→")} h=${mob.hScroll} scrollable=${mob.scrollable} vis=${JSON.stringify(mob.vis)} stacked=${stacked}`);
    check("v4.31.0 390 首屏先看到中栏主体（夜晚叙事标题在首屏内），中栏顺序与内容完整",
      mob.h2 && mob.h2.y >= 0 && mob.h2.y < mob.innerH && mob.ordered && mob.vis.blocks.every(Boolean)
      && mob.folds === 0 && mob.knowledgeRows === 3 && mob.flowRows === 3 && mob.atlasCells === 13,
      `h2Y=${mob.h2 ? mob.h2.y : -1}/${mob.innerH} tops=${mob.blockTops.join("/")}`);
  }catch(e){
    console.log("日终复盘三栏回归异常：", e && e.stack || e);
    check("日终复盘三栏回归运行未抛异常", false, String(e && e.message || e));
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
