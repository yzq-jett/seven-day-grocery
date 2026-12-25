/* v4.30 C 批换皮冒烟：教师端四 Tab / 每日一局 / 每日挑战 / 试吃关 / 账本 /
   旧抽屉供货商入口已移除。
   用法：npm run build && node tools/test-v430-skins.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createApp } from "../server/app.js";
import { MemoryStore } from "../server/store.js";
import { FC } from "../src/data/foodclass.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const PAPER = "rgb(239, 233, 218)";
const CARD = "rgb(252, 248, 238)";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function launch(profile){
  const port = 9970 + Math.floor(Math.random() * 60);
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--window-size=1440,1000",
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"
  ], { stdio:"ignore" });
  for(let i = 0; i < 60; i++){
    try{
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === "page");
      if(page) return { proc, wsUrl:page.webSocketDebuggerUrl };
    }catch(_e){ /* 等待 Chrome */ }
    await sleep(120);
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v430-skins-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);
  const waitFor = async (expr, timeout = 8000) => {
    const t0 = Date.now();
    while(Date.now() - t0 < timeout){
      try{ if(await page.evaluate(expr)) return true; }catch(_e){}
      await sleep(90);
    }
    return false;
  };
  const width = async (w, h) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
    await sleep(160);
  };
  const nav = async (url) => {
    await page.send("Page.navigate", { url });
    await sleep(700);
  };
  const noOverflow = async () => page.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`);
  const openMenu = async () => {
    await waitFor(`!!document.getElementById("homeMenuBtn")`);
    await page.evaluate(`document.getElementById("homeMenuBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ov-page")`);
  };

  try{
    await width(1440, 1000);
    await nav(base);
    await page.evaluate(`localStorage.clear(); true`);
    await nav(base);

    /* ================================================================
       1) 教师端四 Tab 换皮
    ================================================================ */
    await page.evaluate(`localStorage.setItem(${JSON.stringify(FC.storeKey)}, ${JSON.stringify(JSON.stringify({
      v:1, updatedAt:Date.now(), settings:{ className:"换皮测试班", testDate:"2026-12-25", presentCount:0, deviceCount:0 }, records:[]
    }))}); true`);
    await nav(base + "?lesson=result");
    await waitFor(`!!document.querySelector(".fc-result-page")`);
    const fc = await page.evaluate(`(() => {
      const p = document.querySelector(".fc-result-page");
      const tabs = [...p.querySelectorAll(".fc-tab")];
      const inactiveStyle = tabs[1] ? getComputedStyle(tabs[1]) : null;
      const activeStyle = tabs[0] ? getComputedStyle(tabs[0]) : null;
      const res = {
        bg:getComputedStyle(p).backgroundColor,
        tabs:tabs.map(t => t.textContent.trim()),
        inactiveBg:inactiveStyle ? inactiveStyle.backgroundColor : "",
        inactiveBorder:inactiveStyle ? inactiveStyle.borderTopWidth : "",
        inactiveBorderColor:inactiveStyle ? inactiveStyle.borderTopColor : "",
        activeBg:activeStyle ? activeStyle.backgroundColor : "",
        activeColor:activeStyle ? activeStyle.color : "",
        stamp:(p.querySelector(".fc-stamp") || {}).innerText || "",
        headBorder:p.querySelector(".fc-result-head") ? getComputedStyle(p.querySelector(".fc-result-head")).borderTopWidth : "",
        cardBg:(() => { const c = p.querySelector(".fc-card"); return c ? getComputedStyle(c).backgroundColor : ""; })(),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
      const out = [];
      for(const [i, id] of ["fcTabDetail", "fcTabImport", "fcTabFamily", "fcTabReport"].entries()){
        const b = document.getElementById(id);
        if(b) b.click();
        out.push({
          id, active:b ? b.classList.contains("is-active") : false,
          shown:["fcPanelDetail", "fcPanelImport", "fcPanelFamily", "fcPanelReport"].filter(pid => {
            const el = document.getElementById(pid);
            return el && !el.hidden && el.offsetParent !== null;
          })
        });
      }
      res.switchOk = out.every(o => o.active && o.shown.length === 1);
      res.switchLog = out.map(o => o.id + ":" + o.shown.join("|")).join(" ");
      return res;
    })()`);
    check("v4.30 教师端：纸感底 + 标题卡 + 四 Tab 齐全",
      fc.bg === PAPER && fc.tabs.length === 4 && fc.tabs.join("/") === "课堂报告/逐人与分题/导入与设置/家庭与原始数据"
      && /匿名不排名/.test(fc.stamp) && fc.headBorder === "2px" && !fc.hScroll,
      `bg=${fc.bg} tabs=${fc.tabs.join("/")} head=${fc.headBorder}`);
    check("v4.30 教师端：Tab 白底描边、激活深底浅字",
      fc.inactiveBg === CARD && parseFloat(fc.inactiveBorder) >= 1 && fc.inactiveBorderColor === "rgb(62, 49, 37)"
      && fc.activeBg === "rgb(46, 35, 25)" && fc.activeColor === CARD,
      `inactive=${fc.inactiveBg}/${fc.inactiveBorder}/${fc.inactiveBorderColor} active=${fc.activeBg}/${fc.activeColor}`);
    check("v4.30 教师端：四个 Tab 面板互斥显示", fc.switchOk, fc.switchLog);
    await width(390, 844);
    await nav(base + "?lesson=result");
    await waitFor(`!!document.querySelector(".fc-result-page")`);
    const fc390 = await page.evaluate(`(() => ({
      hScroll:document.documentElement.scrollWidth > innerWidth + 1,
      tabH:Math.min(...[...document.querySelectorAll(".fc-tab")].map(t => Math.round(t.getBoundingClientRect().height))),
      tabs:[...document.querySelectorAll(".fc-tab")].length
    }))()`);
    check("v4.30 教师端 390：无横向溢出、Tab 可点且四个都在", !fc390.hScroll && fc390.tabH >= 44 && fc390.tabs === 4, JSON.stringify(fc390));
    await width(1440, 1000);

    /* ================================================================
       2) 每日一局抽屉换皮
    ================================================================ */
    await nav(base);
    await openMenu();
    await page.evaluate(`document.getElementById("ovDaily").click(); true`);
    await waitFor(`!!document.querySelector(".daily-drawer")`);
    const daily = await page.evaluate(`(() => {
      const d = document.querySelector(".daily-drawer");
      const paper = d ? d.querySelector(".m-daily") : null;
      const st = d ? getComputedStyle(d) : null;
      return {
        open:!!d, bg:st ? st.backgroundColor : "", color:st ? st.color : "",
        border:st ? st.borderLeftWidth : "",
        cardBg:paper ? getComputedStyle(paper).backgroundColor : "",
        cardBorder:paper ? getComputedStyle(paper).borderTopWidth : "",
        start:!!document.getElementById("mStartDaily"), hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30 每日一局：纸底侧栏 + 2px 描边 + 暖纸卡 + 开始按钮",
      daily.open && daily.bg === PAPER && daily.border === "2px" && daily.cardBg === CARD && daily.cardBorder === "2px" && daily.start && !daily.hScroll,
      JSON.stringify(daily));
    await page.evaluate(`document.querySelector(".drawer-mask").click(); true`);
    await sleep(220);

    /* ================================================================
       3) 每日挑战抽屉换皮
    ================================================================ */
    await nav(base);
    await waitFor(`!!document.getElementById("railChallenge")`);
    await page.evaluate(`document.getElementById("railChallenge").click(); true`);
    await waitFor(`!!document.querySelector(".ch-drawer")`);
    const ch = await page.evaluate(`(() => {
      const d = document.querySelector(".ch-drawer");
      const st = d ? getComputedStyle(d) : null;
      const card = d ? d.querySelector(".ch-card") : null;
      return {
        open:!!d, bg:st ? st.backgroundColor : "", border:st ? st.borderLeftWidth : "",
        cardBg:card ? getComputedStyle(card).backgroundColor : "",
        cardBorder:card ? getComputedStyle(card).borderTopWidth : "",
        start:!!document.getElementById("chStart"), hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30 每日挑战：纸底侧栏 + 暖纸卡 + 开始按钮",
      ch.open && ch.bg === PAPER && ch.border === "2px" && ch.cardBg === CARD && ch.cardBorder === "2px" && ch.start && !ch.hScroll,
      JSON.stringify(ch));
    await page.evaluate(`document.getElementById("chStart").click(); true`);
    await waitFor(`!!document.querySelector(".ch-opt")`);
    const chQ = await page.evaluate(`(() => {
      const o = document.querySelector(".ch-opt");
      const s = o ? getComputedStyle(o) : null;
      return { bg:s ? s.backgroundColor : "", border:s ? s.borderTopWidth : "", borderColor:s ? s.borderTopColor : "", color:s ? s.color : "", hScroll:document.documentElement.scrollWidth > innerWidth + 1 };
    })()`);
    check("v4.30 每日挑战题目：白底深描边选项、无横向溢出",
      chQ.bg === CARD && parseFloat(chQ.border) >= 1 && chQ.borderColor === "rgb(62, 49, 37)" && !chQ.hScroll, JSON.stringify(chQ));
    await page.evaluate(`document.querySelector(".drawer-mask").click(); true`);
    await sleep(220);

    /* ================================================================
       4) 试吃关换皮
    ================================================================ */
    await nav(base);
    await waitFor(`!!document.getElementById("trialBtn")`);
    await page.evaluate(`document.getElementById("trialBtn").click(); true`);
    await waitFor(`!!document.querySelector(".trial")`);
    const trial = await page.evaluate(`(() => {
      const p = document.querySelector(".trial");
      const left = p.querySelector(".trial-left"), right = p.querySelector(".trial-right");
      const chip = p.querySelector(".trial-bchip");
      return {
        bg:getComputedStyle(p).backgroundColor,
        leftBg:left ? getComputedStyle(left).backgroundColor : "",
        leftBorder:left ? getComputedStyle(left).borderTopWidth : "",
        rightBg:right ? getComputedStyle(right).backgroundColor : "",
        rightBorder:right ? getComputedStyle(right).borderTopWidth : "",
        chipColor:chip ? getComputedStyle(chip).color : "",
        chipBg:chip ? getComputedStyle(chip).backgroundColor : "",
        badgeBg:(() => { const b = p.querySelector(".trial-badge"); return b ? getComputedStyle(b).backgroundColor : ""; })(),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30 试吃关：纸底整屏 + 两张暖纸卡 + 深色字",
      trial.bg === PAPER && trial.leftBg === CARD && trial.leftBorder === "2px" && trial.rightBg === CARD && trial.rightBorder === "2px"
      && trial.chipColor === "rgb(46, 35, 25)" && trial.chipBg === "rgb(251, 245, 230)" && !trial.hScroll,
      JSON.stringify(trial));
    await page.evaluate(`document.querySelector('.trial-bchip[data-b="touch"]').click(); true`);
    await waitFor(`!!document.querySelector('.trial-act[data-a="discard"]')`);
    await page.evaluate(`document.querySelector('.trial-act[data-a="discard"]').click(); true`);
    await waitFor(`!!document.getElementById("trialRecordNote")`);
    await width(390, 844);
    await nav(base);
    await page.evaluate(`document.getElementById("trialBtn").click(); true`);
    await waitFor(`!!document.querySelector(".trial")`);
    const trial390 = await page.evaluate(`(() => ({
      hScroll:document.documentElement.scrollWidth > innerWidth + 1,
      chips:[...document.querySelectorAll(".trial-bchip")].length,
      minH:Math.min(...[...document.querySelectorAll(".trial-bchip")].map(b => Math.round(b.getBoundingClientRect().height)))
    }))()`);
    check("v4.30 试吃关 390：无横向溢出、五个依据可点",
      !trial390.hScroll && trial390.chips === 5 && trial390.minH >= 44, JSON.stringify(trial390));
    await width(1440, 1000);

    /* ================================================================
       5) 账本换皮
    ================================================================ */
    await nav(base);
    await page.evaluate(`localStorage.setItem("qcr_history", ${JSON.stringify(JSON.stringify([
      { id:"v430", day:7, ending:"稳", grade:"A", ts:Date.now(), log:[{ action:"discard", waste:true, id:"磕碰苹果" }] }
    ]))}); true`);
    await nav(base + "?ledger=1");
    await waitFor(`!!document.getElementById("ledgerPage")`);
    const lg = await page.evaluate(`(() => {
      const p = document.getElementById("ledgerPage");
      const top = p.querySelector(".lg-top"), card = p.querySelector(".lg-card");
      return {
        bg:getComputedStyle(p).backgroundColor,
        topBorder:top ? getComputedStyle(top).borderTopWidth : "",
        topBg:top ? getComputedStyle(top).backgroundColor : "",
        cardBg:card ? getComputedStyle(card).backgroundColor : "",
        cardBorder:card ? getComputedStyle(card).borderTopWidth : "",
        h1:(p.querySelector(".lg-head h1") || {}).textContent || "",
        hasData:/扔掉了|没有误扔/.test(p.innerText),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30 账本：纸底 + 标题卡 + 暖纸卡 + 真实数据",
      lg.bg === PAPER && lg.topBg === CARD && lg.topBorder === "2px" && lg.cardBg === CARD && lg.cardBorder === "2px"
      && /家庭反浪费账本/.test(lg.h1) && lg.hasData && !lg.hScroll,
      JSON.stringify(lg));
    await width(390, 844);
    await nav(base + "?ledger=1");
    await waitFor(`!!document.getElementById("ledgerPage")`);
    check("v4.30 账本 390：无横向溢出", await noOverflow());
    await width(1440, 1000);

    /* ================================================================
       6) 旧抽屉里的供货商入口已移除
    ================================================================ */
    await nav(base);
    await openMenu();
    const sup = await page.evaluate(`(() => {
      const ov = document.querySelector(".ov-page");
      return {
        oldEntry:!!document.getElementById("hmSup"),
        text:ov ? ov.innerText : "",
        hasSupplier:/供货商档案|供货商入口/.test(ov ? ov.innerText : "")
      };
    })()`);
    check("v4.30 旧抽屉供货商入口已清掉（#hmSup 不存在、总览无供货商档案）",
      !sup.oldEntry && !sup.hasSupplier, `old=${sup.oldEntry} hasText=${sup.hasSupplier}`);
  }catch(e){
    console.log("冒烟测试异常：", e && e.stack || e);
    check("冒烟测试运行未抛异常", false, String(e && e.message || e));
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
