/* v4.30.1「先查完、再统一处置」经营交互回归：
   - 点整张货卡或大按钮原地查货，不跳页、不重载；
   - 已查结果留在原位并带已查标记，可连续查多件；
   - 查完所有货品后进入统一处置，处置前的查货结果一直可见；
   - 390 / 1440 均可顺手操作，点击区不缩水，处置仍走原批量结算。
   用法：npm run build && node tools/test-v431-flow.js（需要本机 Chrome） */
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
  const port = 9940 + Math.floor(Math.random() * 180);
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v431-"));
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
  const newGame = async (w, h) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
    await page.send("Page.navigate", { url: base }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base }); await sleep(750);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`!!document.querySelector(".inspect-btn")`);
    await sleep(260);
  };
  const clickInspect = async i => {
    await page.evaluate(`document.querySelector('.bay[data-bay="${i}"] .inspect-btn').click(); true`);
    await sleep(260);
  };

  try{
    /* ================================================================
       1) 1440 查货阶段：初始未查、点卡片原地查、连续查、情报进入结果
    ================================================================ */
    await newGame(1440, 900);
    const init = await page.evaluate(`(() => {
      const btns = [...document.querySelectorAll(".inspect-btn")];
      const bays = [...document.querySelectorAll(".bay")];
      const bar = document.getElementById("confirmBar");
      const start = document.getElementById("startDisposeBtn");
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-inspect"),
        bays: bays.length,
        visible: bays.filter(b => b.getBoundingClientRect().height > 0).length,
        btnCount: btns.length,
        btnH: Math.min(...btns.map(b => Math.round(b.getBoundingClientRect().height))),
        btnW: Math.min(...btns.map(b => Math.round(b.getBoundingClientRect().width))),
        wait: document.querySelectorAll(".inspect-wait").length,
        states: bays.map(b => (b.querySelector(".bay-state") || {}).textContent || ""),
        acts: document.querySelectorAll(".act").length,
        startDisabled: !!start && start.disabled,
        barText: bar ? bar.innerText.replace(/\\s+/g, " ") : "",
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 1440 初始为查货阶段：3 张货卡 + 大按钮 + 未查状态，尚未出现处置章",
      init.phase && init.bays === 3 && init.visible === 3 && init.btnCount === 3 && init.btnH >= 60 && init.btnW >= 150
      && init.wait === 3 && init.states.every(s => s === "未查") && init.acts === 0 && init.startDisabled
      && /先查完/.test(init.barText) && /已查 0\/3/.test(init.barText) && !init.hScroll,
      `btn=${init.btnW}x${init.btnH} bar=${init.barText.slice(0, 36)}`);

    await page.evaluate(`window.__qcrMarker = 431; true`);
    await page.evaluate(`document.querySelector('.bay[data-bay="0"] .bay-name').click(); true`);
    await sleep(320);
    const one = await page.evaluate(`(() => {
      const bay = document.querySelector('.bay[data-bay="0"]');
      const res = bay.querySelector(".inspect-result");
      const r = res ? res.getBoundingClientRect() : null;
      const br = bay.getBoundingClientRect();
      return {
        marker: window.__qcrMarker,
        href: location.href,
        checked: bay.classList.contains("checked"),
        state: (bay.querySelector(".bay-state") || {}).textContent || "",
        ribbon: !!bay.querySelector(".checked-ribbon"),
        result: !!res,
        resH: r ? Math.round(r.height) : 0,
        insideCard: !!(r && r.top >= br.top - 2 && r.bottom <= br.bottom + 2),
        resText: res ? res.innerText.replace(/\\s+/g, " ") : "",
        otherWait: document.querySelectorAll('.bay:not([data-bay="0"]) .inspect-wait').length,
        otherStates: [...document.querySelectorAll('.bay:not([data-bay="0"]) .bay-state')].map(e => e.textContent),
        startDisabled: document.getElementById("startDisposeBtn").disabled
      };
    })()`);
    check("v4.30.1 点卡片原地查货：已查标记 + 结果框在卡内展开，不跳页不重载，其他货仍为未查",
      one.marker === 431 && one.checked && one.state === "已查 ✓" && one.ribbon && one.result && one.resH > 0 && one.insideCard
      && /查货结果/.test(one.resText) && /看到/.test(one.resText) && one.otherWait === 2
      && one.otherStates.every(s => s === "未查") && one.startDisabled,
      `resH=${one.resH} href=${one.href.endsWith("/") ? "首页同路由" : one.href}`);

    /* 连续查第 2、3 件（用大按钮），第 1 件结果留在原位 */
    await clickInspect(1);
    const mid = await page.evaluate(`(() => {
      const b0 = document.querySelector('.bay[data-bay="0"]');
      const b1 = document.querySelector('.bay[data-bay="1"]');
      return { b0Checked:b0.classList.contains("checked"), b0Res:!!b0.querySelector(".inspect-result"),
        b1Checked:b1.classList.contains("checked"), b1Res:!!b1.querySelector(".inspect-result"),
        b2Wait:!!document.querySelector('.bay[data-bay="2"] .inspect-wait'),
        nextBtns:document.querySelectorAll(".next-bay-btn").length,
        startDisabled:document.getElementById("startDisposeBtn").disabled };
    })()`);
    await clickInspect(2);
    const all = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      const start = document.getElementById("startDisposeBtn");
      return {
        marker: window.__qcrMarker,
        checked: bays.every(b => b.classList.contains("checked")),
        results: document.querySelectorAll(".inspect-result").length,
        visibleResults: [...document.querySelectorAll(".inspect-result")].filter(r => r.getBoundingClientRect().height > 0 && r.getBoundingClientRect().width > 0).length,
        ribbons: document.querySelectorAll(".checked-ribbon").length,
        btnTexts: [...document.querySelectorAll(".inspect-btn")].map(b => b.innerText.replace(/\\s+/g, " ")),
        nextBtns: document.querySelectorAll(".next-bay-btn").length,
        startDisabled: start.disabled,
        startText: start.innerText.replace(/\\s+/g, " "),
        barText: document.getElementById("confirmBar").innerText.replace(/\\s+/g, " "),
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 连续查完 3 件：全部留在原位带已查标记，结果 3 份都在，无翻页按钮",
      mid.b0Checked && mid.b0Res && mid.b1Checked && mid.b1Res && mid.b2Wait && mid.nextBtns === 0 && mid.startDisabled
      && all.marker === 431 && all.checked && all.results === 3 && all.visibleResults === 3 && all.ribbons === 3
      && all.btnTexts.every(t => /已查/.test(t)) && all.nextBtns === 0 && !all.startDisabled
      && /进入统一处置/.test(all.startText) && /已查 3\/3/.test(all.barText) && !all.hScroll,
      `3 次点击查完，下一件按钮 ${all.nextBtns}`);

    /* 买情报后重绘：已查状态与结果不丢，情报原地出现在结果里 */
    await clickInspect(0); /* 先回到第 1 件，确保情报买给第 1 件 */
    await page.evaluate(`document.querySelector('.intel-btn[data-k="manual"]').click(); true`);
    await sleep(650);
    const intel = await page.evaluate(`(() => {
      const bay = document.querySelector('.bay[data-bay="0"]');
      const res = bay.querySelector(".inspect-result");
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-inspect"),
        checked: [...document.querySelectorAll(".bay")].map(b => b.classList.contains("checked")),
        resText: res ? res.innerText.replace(/\\s+/g, " ") : "",
        manualDone: !!document.querySelector('.intel-btn[data-k="manual"].done'),
        startDisabled: document.getElementById("startDisposeBtn").disabled
      };
    })()`);
    check("v4.30.1 情报结果原地进入查货结果：翻手册结果出现在卡片上，已查状态不因重绘丢失",
      intel.phase && intel.checked.every(Boolean) && /查货结果/.test(intel.resText) && /手册/.test(intel.resText)
      && intel.manualDone && !intel.startDisabled,
      intel.resText.slice(0, 92));

    await page.evaluate(`document.getElementById("startDisposeBtn").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board.phase-dispose .basis-chip")`);
    await sleep(320);
    const dispose = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      const acts = [...document.querySelectorAll(".act")];
      const chips = [...document.querySelectorAll(".basis-chip")];
      const res = [...document.querySelectorAll(".inspect-result.in-dispose")];
      const inCard = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-dispose"),
        checked: bays.every(b => b.classList.contains("checked")),
        results: res.length,
        resVisible: res.filter(inCard).length,
        resTexts: res.map(r => r.innerText.replace(/\\s+/g, " ")),
        acts: acts.length,
        actsVisible: acts.filter(inCard).length,
        minAct: Math.min(...acts.map(a => Math.round(a.getBoundingClientRect().height))),
        chips: chips.length,
        minChip: Math.min(...chips.map(c => Math.round(c.getBoundingClientRect().height))),
        startGone: !document.getElementById("startDisposeBtn"),
        confirmDisabled: document.getElementById("confirmBatchBtn").disabled,
        barText: document.getElementById("confirmBar").innerText.replace(/\\s+/g, " "),
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 进入统一处置：查货结果一直可见，15 个依据 + 15 个处置可点，底部待确认",
      dispose.phase && dispose.checked && dispose.results === 3 && dispose.resVisible === 3
      && dispose.resTexts.every(t => /查货结果/.test(t) && /已查/.test(t))
      && dispose.acts === 15 && dispose.actsVisible === 15 && dispose.minAct >= 44
      && dispose.chips === 15 && dispose.minChip >= 44 && dispose.startGone && dispose.confirmDisabled
      && /今日确认/.test(dispose.barText) && !dispose.hScroll,
      `res=${dispose.results} acts=${dispose.minAct}px chips=${dispose.minChip}px`);

    await page.evaluate(`(() => {
      document.querySelectorAll(".bay").forEach(bay => {
        const chip = bay.querySelector(".basis-chip"); if(chip) chip.click();
        const act = bay.querySelector('.act[data-a="sell"]'); if(act && !act.disabled) act.click();
      });
      return true;
    })()`);
    await sleep(360);
    const pick = await page.evaluate(`(() => ({
      disabled: document.getElementById("confirmBatchBtn").disabled,
      text: document.getElementById("confirmBatchBtn").innerText.replace(/\\s+/g, " "),
      bar: document.getElementById("confirmBar").innerText.replace(/\\s+/g, " ")
    }))()`);
    await page.evaluate(`document.getElementById("confirmBatchBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ledger-page, #dayReview, #nightBtn")`);
    await sleep(600);
    const settled = await page.evaluate(`(() => {
      const sv = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      return {
        logN: (sv.log || []).length,
        actions: (sv.log || []).map(x => x.action),
        night: !!document.querySelector(".ledger-page, #dayReview, #nightBtn"),
        phaseText: (document.querySelector(".ledger-page, #dayReview") || document.body).innerText.slice(0, 60)
      };
    })()`);
    check("v4.30.1 一次统一处置结算整批 3 件（沿用原 session 结算，进入日终复盘）",
      !pick.disabled && /今日确认（3\/3）/.test(pick.text) && /已选 3\/3/.test(pick.bar)
      && settled.logN === 3 && settled.night && settled.actions.every(a => a === "sell"),
      `log=${settled.logN} actions=${settled.actions.join(",")}`);

    /* ================================================================
       2) 390 手机：全部货卡纵向铺开、已查留在原位，处置阶段仍一手掌握
    ================================================================ */
    await newGame(390, 844);
    const m0 = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      const vis = bays.filter(b => b.getBoundingClientRect().height > 0);
      const btns = [...document.querySelectorAll(".inspect-btn")];
      const rects = vis.map(b => b.getBoundingClientRect());
      const bar = document.getElementById("confirmBar");
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-inspect"),
        bays: bays.length,
        visible: vis.length,
        stacked: rects.every((r, i) => i === 0 || r.top >= rects[i - 1].bottom - 1),
        btnH: Math.min(...btns.map(b => Math.round(b.getBoundingClientRect().height))),
        btnW: Math.min(...btns.map(b => Math.round(b.getBoundingClientRect().width))),
        wait: document.querySelectorAll(".inspect-wait").length,
        states: bays.map(b => (b.querySelector(".bay-state") || {}).textContent),
        startDisabled: document.getElementById("startDisposeBtn").disabled,
        barText: bar ? bar.innerText.replace(/\\s+/g, " ") : "",
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 390 查货阶段：3 张货卡纵向铺开、未查件不被隐藏，大按钮 ≥56px 且无横向滚动",
      m0.phase && m0.bays === 3 && m0.visible === 3 && m0.stacked && m0.btnH >= 56 && m0.btnW >= 280
      && m0.wait === 3 && m0.states.every(s => s === "未查") && m0.startDisabled
      && /先查完/.test(m0.barText) && /已查 0\/3/.test(m0.barText) && !m0.hScroll,
      `visible=${m0.visible} btn=${m0.btnW}x${m0.btnH} bar=${m0.barText.slice(0, 32)}`);

    await page.evaluate(`document.querySelector('.bay[data-bay="0"] .bay-name').click(); true`);
    await sleep(300);
    const m1 = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      const vis = bays.filter(b => b.getBoundingClientRect().height > 0);
      const b0 = document.querySelector('.bay[data-bay="0"]');
      const res = b0.querySelector(".inspect-result");
      return {
        visible: vis.length,
        checked: b0.classList.contains("checked"),
        othersWait: document.querySelectorAll('.bay:not([data-bay="0"]) .inspect-wait').length,
        othersStates: [...document.querySelectorAll('.bay:not([data-bay="0"]) .bay-state')].map(e => e.textContent),
        resH: res ? Math.round(res.getBoundingClientRect().height) : 0,
        ribbon: !!b0.querySelector(".checked-ribbon"),
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 390 点卡片查货：首件结果原地展开并带已查标记，另外两件仍在原位显示未查",
      m1.visible === 3 && m1.checked && m1.othersWait === 2 && m1.othersStates.every(s => s === "未查")
      && m1.resH > 0 && m1.ribbon && !m1.hScroll,
      `visible=${m1.visible} resH=${m1.resH}`);

    await clickInspect(1);
    const m2 = await page.evaluate(`(() => ({
      visible: [...document.querySelectorAll(".bay")].filter(b => b.getBoundingClientRect().height > 0).length,
      checked: [...document.querySelectorAll(".bay")].map(b => b.classList.contains("checked")),
      b0Res: !!document.querySelector('.bay[data-bay="0"] .inspect-result'),
      b2Wait: !!document.querySelector('.bay[data-bay="2"] .inspect-wait')
    }))()`);
    await clickInspect(2);
    const m3 = await page.evaluate(`(() => {
      const start = document.getElementById("startDisposeBtn");
      const bays = [...document.querySelectorAll(".bay")];
      const res = [...document.querySelectorAll(".inspect-result")];
      return {
        visible: bays.filter(b => b.getBoundingClientRect().height > 0).length,
        checked: bays.every(b => b.classList.contains("checked")),
        results: res.length,
        resVisible: res.filter(r => r.getBoundingClientRect().height > 0).length,
        nextBtns: document.querySelectorAll(".next-bay-btn").length,
        startDisabled: start.disabled,
        startText: start.innerText.replace(/\\s+/g, " "),
        startH: Math.round(start.getBoundingClientRect().height),
        barText: document.getElementById("confirmBar").innerText.replace(/\\s+/g, " "),
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 390 连续查完 3 件：不消失不翻页，3 份结果都在原位，进入处置按钮 ≥44px",
      m2.visible === 3 && m2.checked[0] && m2.checked[1] && !m2.checked[2] && m2.b0Res && m2.b2Wait
      && m3.visible === 3 && m3.checked && m3.results === 3 && m3.resVisible === 3 && m3.nextBtns === 0
      && !m3.startDisabled && /进入统一处置/.test(m3.startText) && m3.startH >= 44
      && /已查 3\/3/.test(m3.barText) && !m3.hScroll,
      `visible=${m3.visible} results=${m3.resVisible} startH=${m3.startH} nextBtns=${m3.nextBtns}`);

    await page.evaluate(`document.getElementById("startDisposeBtn").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board.phase-dispose .basis-chip")`);
    await sleep(360);
    const md = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      const cur = document.querySelector(".bay.cur") || bays[0];
      const res = cur ? cur.querySelector(".inspect-result.in-dispose") : null;
      const acts = [...(cur || document).querySelectorAll(".act")];
      const chips = [...(cur || document).querySelectorAll(".basis-chip")];
      const inV = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= -1 && r.bottom <= innerHeight + 1; };
      const bar = document.getElementById("confirmBar");
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-dispose"),
        visibleBays: bays.filter(b => b.getBoundingClientRect().height > 0).length,
        checked: cur ? cur.classList.contains("checked") : false,
        resH: res ? Math.round(res.getBoundingClientRect().height) : 0,
        resText: res ? res.innerText.replace(/\\s+/g, " ") : "",
        stamp: res ? ((res.querySelector(".checked-stamp") || {}).textContent || "") : "",
        acts: acts.length,
        actsIn: acts.filter(inV).length,
        minAct: Math.min(...acts.map(a => Math.round(a.getBoundingClientRect().height))),
        chips: chips.length,
        minChip: Math.min(...chips.map(c => Math.round(c.getBoundingClientRect().height))),
        barH: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
        confirmDisabled: document.getElementById("confirmBatchBtn").disabled,
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30.1 390 处置阶段：已查结果常驻卡片（紧凑一行），五处置全在首屏且 ≥44px，无横向滚动",
      md.phase && md.visibleBays === 1 && md.checked && md.resH > 0 && md.resH <= 34
      && /已查/.test(md.resText) && md.stamp === "已查 ✓"
      && md.acts === 5 && md.actsIn === 5 && md.minAct >= 44
      && md.chips === 5 && md.minChip >= 44 && md.barH <= 100 && md.confirmDisabled && !md.hScroll,
      `resH=${md.resH} acts=${md.minAct}px chips=${md.minChip}px barH=${md.barH}`);

    console.log(`\n${results.filter(r => r.ok).length}/${results.length} 通过`);
    const failed = results.filter(r => !r.ok);
    if(failed.length){
      console.log("失败项：" + failed.map(r => r.name).join("、"));
      process.exitCode = 1;
    }
  } finally {
    page.close();
    proc.kill();
    server.close();
  }
}
main().catch(e => { console.error(e); process.exit(1); });
