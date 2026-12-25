/* 七日菜店 v3.1 · 冒烟测试（npm run test:smoke）
   不引入 puppeteer：用 Node 内置 http 起静态服务 + 内置 WebSocket 直连 Chrome DevTools Protocol。
   覆盖：
     1) 首页渲染（标题 / 开张按钮 / 版本角标）
     2) 开张后五个处置按钮全部渲染，且手机上都在首屏内、可点区域 ≥44px
     3) 菜单抽屉能开、关闭键 44×44、滚动时关闭键不被内容盖住（elementFromPoint 命中）
     4) 规则手册抽屉可开可关（Esc）
     5) 全流程控制台 0 错误
   用法：node tools/smoke.js [--keep]  （--keep 保留临时 profile，便于排查）
   退出码：0 全通过；1 有失败项。 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { QUESTIONS } from "../src/data/foodclass.js";
import { buildLocalRecord } from "../src/game/foodclass.js";

const ROOT = path.resolve("dist");
/* 注意：/usr/local/bin/google-chrome 在本环境是个只接收 URL 的包装脚本，
   必须走真实二进制 /opt/google/chrome/chrome，所以按下面的顺序找 */
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));

const MIME = { ".html": "text/html;charset=utf-8", ".js": "text/javascript;charset=utf-8", ".css": "text/css;charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon" };

function serve(){
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    let file = path.join(ROOT, url === "/" ? "index.html" : url);
    if(!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if(!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, "index.html");
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r({ server, port: server.address().port })));
}

function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

/* v4.28：经营页改成「三张卡各自选依据 + 处置，最后点今日确认一次结算」。
   测试用这个助手按卡片下标选择依据与处置，再点底部今日确认。
   basis / action 可以是字符串（全部同选）或按下标给的数组；skip 卡自动跳过。 */
/* v4.30.1：先逐件查货（点大按钮），再进入统一处置阶段；已处于处置或课堂极简模式时直接跳过。 */
async function enterDispose(page, wait = 420){
  const info = await page.evaluate(`(() => {
    if(document.querySelector(".act-grid")) return { skipped:true };
    const btns = [...document.querySelectorAll(".inspect-btn")];
    btns.forEach(b => b.click());
    const start = document.getElementById("startDisposeBtn");
    const started = !!(start && !start.disabled);
    if(started) start.click();
    return { skipped:false, inspected:btns.length, started };
  })()`);
  await sleep(wait);
  return info;
}
async function batchResolve(page, opts = {}){
  const basis = opts.basis ?? "date";
  const action = opts.action ?? "sell";
  const wait = opts.wait ?? 520;
  await enterDispose(page);
  const info = await page.evaluate(`(() => {
    const pick = (v, i) => Array.isArray(v) ? (v[i] ?? v[v.length - 1]) : v;
    const bays = [...document.querySelectorAll(".bay")].filter(b => !b.classList.contains("skip"));
    bays.forEach((bay, i) => {
      const b = pick(${JSON.stringify(basis)}, i), a = pick(${JSON.stringify(action)}, i);
      const chip = bay.querySelector('.basis-chip[data-b="' + b + '"]') || bay.querySelector(".basis-chip");
      if(chip) chip.click();
      const act = bay.querySelector('.act[data-a="' + a + '"]');
      if(act && !act.disabled) act.click();
    });
    const btn = document.getElementById("confirmBatchBtn");
    const before = { bays: bays.length, disabled: btn ? btn.disabled : null, label: btn ? btn.textContent : "" };
    if(btn && !btn.disabled) btn.click();
    return before;
  })()`);
  await sleep(wait);
  return info;
}
async function waitFor(page, sel, timeout = 2500){
  const t0 = Date.now();
  while(Date.now() - t0 < timeout){
    const ok = await page.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
    if(ok) return true;
    await sleep(100);
  }
  return false;
}
async function focusBay(page, i){
  await page.evaluate(`(() => {
    const b=document.querySelector('.focus-btn[data-focus="${i}"]');
    if(b){ b.click(); return true; }
    const dots=[...document.querySelectorAll(".shelf-progress .progress-wood i")];
    if(dots[i]){ dots[i].click(); return true; }
    return false;
  })()`);
  await sleep(360);
}

async function launch(profile){
  const port = 9500 + Math.floor(Math.random() * 400);
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"
  ], { stdio: "ignore" });
  for(let i = 0; i < 60; i++){
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === "page");
      if(page) return { proc, port, wsUrl: page.webSocketDebuggerUrl };
    } catch(_e) { /* 还没起来 */ }
    await sleep(120);
  }
  throw new Error("Chrome 未能启动");
}

async function cdp(wsUrl){
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if(m.id && pending.has(m.id)){
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    } else if(m.method) events.push(m);
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send("Runtime.enable");
  await send("Page.enable");
  const evaluate = async expr => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if(r.exceptionDetails) throw new Error("页面报错：" + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  return { send, evaluate, events, close: () => ws.close() };
}

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome，无法跑冒烟测试");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");

  const { server, port } = await serve();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-smoke-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);
  const base = `http://127.0.0.1:${port}/`;

  try {
    for(const [w, h] of [[390, 844], [1440, 900]]){
      await page.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
      await page.send("Page.navigate", { url: base });
      await sleep(900);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base });
      await sleep(1000);
      const tag = `${w}x${h}`;

      const home = await page.evaluate(`(() => ({
        title: (document.querySelector(".home h1") || {}).textContent || "",
        start: !!document.getElementById("startBtn"),
        menu: !!document.getElementById("homeMenuBtn"),
        ver: document.querySelector(".ver") ? document.querySelector(".ver").textContent : "",
        hOverflow: document.documentElement.scrollWidth > innerWidth + 1
      }))()`);
      check(`${tag} 首页渲染`, home.start && home.menu && home.title.includes("看着坏了"), `版本 ${home.ver}`);
      check(`${tag} 无横向滚动`, !home.hOverflow);

      await page.evaluate(`document.getElementById("startBtn").click()`);
      await sleep(800);
      await enterDispose(page, 360);
      const game = await page.evaluate(`(() => {
        const bays = [...document.querySelectorAll(".bay")];
        const shown = bays.filter(b => getComputedStyle(b).display !== "none");
        const acts = [...(shown[0] || bays[0]).querySelectorAll(".act")];
        const vh = innerHeight, vw = innerWidth;
        return {
          n: acts.length,
          cards: bays.length,
          eachFive: bays.every(b => b.querySelectorAll(".act").length === 5),
          allVisible: acts.every(a => { const r = a.getBoundingClientRect(); return r.top >= -1 && r.bottom <= vh + 1 && r.left >= -1 && r.right <= vw + 1; }),
          minH: Math.min(...acts.map(a => Math.round(a.getBoundingClientRect().height))),
          labels: acts.map(a => (a.textContent || "").trim().slice(0, 4)),
          hasBar: !!document.querySelector(".confirm-bar"),
          prompt: !!document.querySelector(".prompt")
        };
      })()`);
      check(`${tag} 五个处置按钮`, game.n === 5 && game.cards >= 3 && game.eachFive && game.allVisible, `高 ${game.minH}px · ${game.labels.join("/")}`);
      check(`${tag} 处置按钮 ≥44px`, game.minH >= 44, `${game.minH}px`);
      check(`${tag} 货品题面在首屏`, game.prompt && game.hasBar);

      /* v4.13 交互反馈：未选依据时点禁用的处置按钮，出现明确提示；
         按钮保持禁用、不写存档、提示不遮挡处置按钮且不拦截点击 */
      const beforeHint = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { logN:(s.log||[]).length, out:!!document.querySelector(".outcome") }; })()`);
      const hintPt = await page.evaluate(`(() => { const b=document.querySelector('.act[data-a="sell"]'); if(!b) return null; const r=b.getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2 }; })()`);
      if(hintPt){
        await page.send("Input.dispatchMouseEvent", { type:"mousePressed", x:hintPt.x, y:hintPt.y, button:"left", clickCount:1 });
        await page.send("Input.dispatchMouseEvent", { type:"mouseReleased", x:hintPt.x, y:hintPt.y, button:"left", clickCount:1 });
      }
      await sleep(260);
      const hint = await page.evaluate(`(() => {
        const t=document.getElementById("basisHintToast"), row=document.getElementById("basisRow");
        const acts=[...document.querySelectorAll(".bay .act")].slice(0,5), vh=innerHeight, vw=innerWidth;
        const tr=t?t.getBoundingClientRect():null, cs=t?getComputedStyle(t):null;
        const overlaps=tr?acts.some(a=>{const r=a.getBoundingClientRect(); return !(tr.right<=r.left||tr.left>=r.right||tr.bottom<=r.top||tr.top>=r.bottom);}):true;
        const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}");
        return {
          shown:!!t && t.classList.contains("show") && /先选一个判断依据/.test(t.textContent||""),
          readable:!!t && parseFloat(cs.fontSize)>=12 && parseFloat(cs.opacity)>=0.9 && tr.left>=-1 && tr.right<=vw+1 && tr.top>=-1 && tr.bottom<=vh+1,
          noCover:!!t && !overlaps && cs.pointerEvents==="none",
          rowHot:!!row && row.classList.contains("need-basis"),
          stillDisabled:acts.length===5 && acts.every(a=>a.disabled),
          untouched:!!s && (s.log||[]).length===${beforeHint.logN} && !${beforeHint.out} && !document.querySelector(".outcome") && !!document.querySelector(".act-grid")
        };
      })()`);
      check(`${tag} 未选依据点处置按钮出现明确提示且不遮挡/不改状态`,
        hint.shown && hint.readable && hint.noCover && hint.rowHot && hint.stillDisabled && hint.untouched,
        `shown=${hint.shown} readable=${hint.readable} noCover=${hint.noCover} rowHot=${hint.rowHot} disabled=${hint.stillDisabled} untouched=${hint.untouched}`);

      /* 菜单抽屉 + 关闭键 + 滚动遮挡 */
      await page.evaluate(`document.getElementById("ruleBtn").click()`);
      await sleep(450);
      const dr = await page.evaluate(`(() => {
        const d = document.querySelector(".drawer"), c = document.getElementById("drawerClose"), b = document.querySelector(".drawer-body");
        if(!d || !c) return { ok:false };
        b.scrollTop = 320;
        const r = c.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { ok:true, w: Math.round(r.width), h: Math.round(r.height), scrolled: Math.round(b.scrollTop),
          scrollable: b.scrollHeight > b.clientHeight + 2,
          onTop: !!(hit && (hit.id === "drawerClose" || hit.closest && hit.closest("#drawerClose"))),
          modal: d.getAttribute("aria-modal"), role: d.getAttribute("role"),
          overflow: getComputedStyle(document.documentElement).scrollWidth > innerWidth + 1 };
      })()`);
      check(`${tag} 规则手册抽屉可开`, dr.ok);
      check(`${tag} 关闭键 44×44`, dr.w === 44 && dr.h === 44, `${dr.w}×${dr.h}`);
      check(`${tag} 滚动后关闭键仍在最上层`, dr.onTop, `scrollTop=${dr.scrolled}${dr.scrollable ? "" : "（内容不足一屏，无需滚动）"}`);
      check(`${tag} 抽屉标注 dialog/aria-modal`, dr.role === "dialog" && dr.modal === "true");

      await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await sleep(300);
      const closed = await page.evaluate(`!document.querySelector(".drawer") && !document.body.classList.contains("drawer-open")`);
      check(`${tag} Esc 关闭抽屉`, closed);

      await page.evaluate(`document.getElementById("quitBtn").click()`);
      await sleep(400);
      const backHome = await page.evaluate(`!!document.getElementById("homeMenuBtn")`);
      check(`${tag} 暂存回首页`, backHome);
    }

    /* v4.5 桌面首页布局：1920×1080 / 1440×900 / 1280×720
       首屏必须同时看到纸签、开张木牌与「今天的店」任务卡，且互不遮挡；主视觉黑板不能被裁出顶栏。 */
    for(const [w, h] of [[1920, 1080], [1440, 900], [1280, 720]]){
      const tag = `${w}x${h}`;
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:false });
      await page.send("Page.navigate", { url: base });
      await sleep(800);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base });
      await sleep(1000);
      const lay = await page.evaluate(`(() => {
        const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom }; };
        const q = s => document.querySelector(s);
        const vw = innerWidth, vh = innerHeight;
        const sheet = R(q(".hero-sign")), start = R(q("#startBtn")), task = R(q("#taskCard")), bar = R(q(".topbar")), menu = R(q("#homeMenuBtn"));
        const cards = [...document.querySelectorAll(".cards > .card")].map(R);
        const inter = (a, b) => !!(a && b && a.x < b.right - 1 && a.right > b.x + 1 && a.y < b.bottom - 1 && a.bottom > b.y + 1);
        const inView = r => !!r && r.y >= -1 && r.bottom <= vh + 1 && r.x >= -1 && r.right <= vw + 1;
        const board = R(q(".hero-sign"));
        const hitIn = (r, sel) => { if(!r) return false; const el = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2); return !!(el && el.closest && el.closest(sel)); };
        const cardsClear = cards.length === 3 && cards.every(c => c && !inter(c, sheet) && !inter(c, bar) && !inter(c, menu)) && cards.every((c, i) => cards.every((d, j) => i === j || !inter(c, d)));
        return {
          vw, vh,
          hOverflow: document.documentElement.scrollWidth > vw + 1,
          sheetRatio: sheet ? sheet.w / vw : 0,
          h1: parseFloat(getComputedStyle(q(".hero h1")).fontSize),
          sheetIn: inView(sheet), signIn: inView(start), taskIn: inView(task), menuIn: inView(menu),
          noOverlap: cardsClear && !inter(sheet, bar) && !inter(task, bar),
          startClickable: hitIn(start, "#startBtn"),
          menuClickable: hitIn(menu, "#homeMenuBtn"),
          boardClear: !!board && !!bar && board.y >= bar.bottom - 1 && !inter(board, menu)
        };
      })()`);
      check(`${tag} 无横向滚动`, !lay.hOverflow);
      check(`${tag} 纸签宽度 clamp ≥ 26% 视口`, lay.sheetRatio >= 0.26, `${(lay.sheetRatio * 100).toFixed(1)}% · h1 ${lay.h1}px`);
      check(`${tag} 纸签 / 木牌 / 任务卡都在首屏`, lay.sheetIn && lay.signIn && lay.taskIn && lay.menuIn);
      check(`${tag} 纸签、木牌、任务卡、顶栏互不重叠`, lay.noOverlap);
      check(`${tag} 开张按钮与菜单键可点（未被遮挡）`, lay.startClickable && lay.menuClickable);
      check(`${tag} 主视觉黑板未被裁切、未被菜单键压住`, lay.boardClear);
    }

    /* v4.5.1 桌面对局一屏：1536×864 / 1366×768 / 1024×768
       首页与对局页文档高度 ≤ 视口高、无横向滚动；HUD、货品图、提示与标签、三条情报、五个处置按钮同时可见；
       图片高度优先（≤56% 视口高），关键块互不重叠，按钮 ≥44px，两栏都不需要内部滚动。 */
    for(const [w, h] of [[1536, 864], [1366, 768], [1024, 768]]){
      const tag = `${w}x${h}`;
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:false });
      await page.send("Page.navigate", { url: base });
      await sleep(700);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base });
      await sleep(900);
      const homeLay = await page.evaluate(`(() => {
        const de = document.documentElement;
        const t = document.getElementById("taskCard"), s = document.getElementById("startBtn");
        const inV = el => { if(!el) return false; const r = el.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; };
        return { vhOk: de.scrollHeight <= innerHeight + 1, hScroll: de.scrollWidth > innerWidth + 1, task: inV(t), start: inV(s) };
      })()`);
      check(`${tag} 首页一屏（无整页纵向滚动）`, homeLay.vhOk && !homeLay.hScroll, "scrollHeight ≤ innerHeight");
      check(`${tag} 首页任务卡与开张按钮首屏可见`, homeLay.task && homeLay.start);

      await page.evaluate(`document.getElementById("startBtn").click()`);
      await sleep(900);
      await enterDispose(page, 360);
      const gl = await page.evaluate(`(() => {
        const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom }; };
        const q = s => document.querySelector(s), Q = s => [...document.querySelectorAll(s)];
        const de = document.documentElement, vw = innerWidth, vh = innerHeight;
        const inV = r => !!r && r.y >= -1 && r.bottom <= vh + 1 && r.x >= -1 && r.right <= vw + 1;
        const inter = (a,b) => !!(a && b && a.x < b.right - 1 && a.right > b.x + 1 && a.y < b.bottom - 1 && a.bottom > b.y + 1);
        const hudEl = q(".hud");
        const hud = R(hudEl), card = R(q(".scene-card")), art = R(q(".specimen-art")), cap = R(q(".specimen-cap"));
        const prompt = R(q(".prompt")), infos = R(q(".infos"));
        const intel = Q(".intel-btn").map(R), acts = Q(".act").map(R);
        const intelWrap = R(q(".intel-btns")), actGrid = R(q(".act-grid"));
        const ev = q(".evidence"), dec = q(".decide");
        const blocks = [hud, card, prompt, infos, intelWrap, actGrid];
        let overlap = false;
        for(let i = 0; i < blocks.length; i++) for(let j = i + 1; j < blocks.length; j++) if(inter(blocks[i], blocks[j])) overlap = true;
        const hudText = (hudEl || {}).textContent || "";
        return {
          docH: de.scrollHeight, vhOk: de.scrollHeight <= vh + 1, hScroll: de.scrollWidth > vw + 1,
          evOvf: ev ? ev.scrollHeight > ev.clientHeight + 1 : true,
          decOvf: dec ? dec.scrollHeight > dec.clientHeight + 1 : true,
          hud: inV(hud) && /健康/.test(hudText) && /利润/.test(hudText) && /信任/.test(hudText) && /第\\s*\\d+\\s*\\/\\s*7\\s*天/.test(hudText),
          artIn: inV(art) && !!art && art.h > 0 && inV(cap),
          artShare: art ? art.h / vh : 1,
          textIn: inV(prompt) && inV(infos) && inV(cap),
          intelOk: intel.length === 3 && intel.every(inV),
          actsOk: acts.length === 15 && acts.every(a => inV(a) && a.h >= 44) && inV(actGrid),
          overlap
        };
      })()`);
      check(`${tag} 对局页一屏（无整页 / 无横向滚动）`, gl.vhOk && !gl.hScroll && !gl.evOvf && !gl.decOvf, `docH ${gl.docH} / vh ${h}`);
      check(`${tag} HUD 天数/健康/利润/信任在首屏`, gl.hud);
      check(`${tag} 货品图高度优先且在首屏（≤56% 视口高）`, gl.artIn && gl.artShare <= 0.56, `${(gl.artShare * 100).toFixed(1)}% 视口高`);
      check(`${tag} 提示与货品名/信息标签在首屏`, gl.textIn);
      check(`${tag} 三条情报在首屏`, gl.intelOk);
      check(`${tag} 五个处置按钮首屏可见且 ≥44px`, gl.actsOk);
      check(`${tag} 对局页关键块互不重叠`, !gl.overlap);
    }

    /* v4.5.1 结局页：桌面两栏 + 生成图互斥折叠 */
    const END_SAVE = `(() => {
      const raw = localStorage.getItem("qcr_save_v3");
      if(!raw) return "no-save";
      const s = JSON.parse(raw);
      if(!Array.isArray(s.log) || !s.log.length) return "no-log";
      const base = s.log[s.log.length - 1];
      const log = [];
      for(let i = 0; i < 8; i++){ const x = JSON.parse(JSON.stringify(base)); x.day = (i % 7) + 1; x.id = (base.id || "item") + "-" + i; x.correct = i % 3 !== 0; log.push(x); }
      s.log = log; s.day = 7; s.screen = "ending"; s.over = null; s.H = 72; s.P = 58; s.T = 66; s.qi = 0; s.outcome = null;
      localStorage.setItem("qcr_save_v3", JSON.stringify(s));
      return "ok";
    })()`;
    const MEASURE_END = `(() => {
      const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom }; };
      const q = s => document.querySelector(s), Q = s => [...document.querySelectorAll(s)];
      const de = document.documentElement, vw = innerWidth, vh = innerHeight;
      const inV = r => !!r && r.y >= -1 && r.bottom <= vh + 1 && r.x >= -1 && r.right <= vw + 1;
      const ov = q(".overlay"), card = R(q(".sheet-card")), cols = q(".ending-cols");
      const main = R(q(".ending-main")), side = R(q(".ending-side"));
      const inter = (a,b) => !!(a && b && a.x < b.right - 1 && a.right > b.x + 1 && a.y < b.bottom - 1 && a.bottom > b.y + 1);
      const segs = Q("[data-poster]");
      const panel = q("#posterPreview");
      const actions = Q(".ending-foot .end-actions .btn").map(R);
      const singleRow = actions.length > 0 && Math.max(...actions.map(r => r.y)) - Math.min(...actions.map(r => r.y)) < 4;
      return {
        docH: de.scrollHeight, vhOk: de.scrollHeight <= vh + 1, hScroll: de.scrollWidth > vw + 1,
        overlayOvf: ov ? ov.scrollHeight > ov.clientHeight + 1 : true,
        cardIn: inV(card), cardFixed: !!card && card.h <= vh,
        colsDisplay: cols ? getComputedStyle(cols).display : null,
        mainIn: inV(main), sideIn: inV(side), colsOverlap: inter(main, side),
        actionsCount: actions.length, actionsSingleRow: singleRow, actionsInView: actions.every(inV),
        segCount: segs.length, segPressed: segs.filter(b => b.getAttribute("aria-pressed") === "true").length,
        panelHidden: panel ? panel.hidden : false, canvasCount: Q(".poster-panel canvas").length
      };
    })()`;
    const enterEnding = async (w, h, mobile) => {
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile });
      await page.send("Page.navigate", { url: base }); await sleep(650);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base }); await sleep(800);
      await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(650);
      await batchResolve(page, { basis:"date", action:"sell", wait:650 });
      const r = await page.evaluate(END_SAVE);
      if(r !== "ok") throw new Error("进入结局失败：" + r);
      await page.send("Page.navigate", { url: base }); await sleep(800);
      await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(1000);
    };
    for(const [w, h] of [[1536, 864], [1440, 900], [1366, 768], [1024, 768]]){
      const tag = `${w}x${h}`;
      await enterEnding(w, h, false);
      const m = await page.evaluate(MEASURE_END);
      if(w >= 1280){
        check(`${tag} 结局页无整页滚动`, m.vhOk && !m.hScroll && !m.overlayOvf && m.cardIn, `docH ${m.docH} / vh ${h}`);
        check(`${tag} 结局页两栏不重叠`, m.colsDisplay === "grid" && !m.colsOverlap && m.mainIn && m.sideIn, `${m.colsDisplay}`);
      }else{
        check(`${tag} 结局页退回单栏且不整页滚动`, m.vhOk && !m.hScroll && !m.overlayOvf && m.cardIn && m.colsDisplay !== "grid", `cols ${m.colsDisplay}`);
      }
      if(w >= 1280) check(`${tag} 结局页操作按钮单独一行且在首屏`, m.actionsCount >= 3 && m.actionsSingleRow && m.actionsInView, `${m.actionsCount} 个`);
      check(`${tag} 结局页生成图默认全收起（一行入口）`, m.segCount === 4 && m.segPressed === 0 && m.panelHidden && m.canvasCount === 0);
    }

    /* 生成图互斥折叠：分享图 → 复盘图 → 周报 → 分享图；任意时刻只有 1 个面板 / 1 张 canvas */
    await enterEnding(1536, 864, false);
    const posterState = () => page.evaluate(`(() => {
      const q = s => document.querySelector(s), Q = s => [...document.querySelectorAll(s)];
      const panels = Q(".poster-panel").filter(p => !p.hidden && getComputedStyle(p).display !== "none");
      const canvases = Q(".poster-panel canvas");
      const cv = canvases[0] || null;
      const ov = q(".ending-overlay");
      const card = q(".ending-card"), panel = q("#posterPreview"), main = q(".ending-main"), side = q(".ending-side");
      const cr = card ? card.getBoundingClientRect() : null, pr = panel ? panel.getBoundingClientRect() : null;
      const mr = main ? main.getBoundingClientRect() : null, sr = side ? side.getBoundingClientRect() : null;
      return {
        panels: panels.length,
        canvases: canvases.length,
        totalCanvas: Q("canvas").length,
        imgs: Q(".poster-panel img").length,
        w: cv ? cv.width : 0, h: cv ? cv.height : 0,
        kind: (q("#posterPreview") || { dataset:{} }).dataset.kind || null,
        pressed: Q("[data-poster]").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.dataset.poster).join(","),
        hasPoster: !!(ov && ov.classList.contains("has-poster")),
        panelHidden: !!(q("#posterPreview") && q("#posterPreview").hidden),
        err: (q(".poster-err") || {}).textContent || "",
        drawerClear: !!(cr && pr && pr.width > 0 && pr.left >= cr.right - 1 && pr.right <= innerWidth + 1),
        colsNoOverlap: !!(mr && sr && !(mr.left < sr.right - 1 && mr.right > sr.left + 1 && mr.top < sr.bottom - 1 && mr.bottom > sr.top + 1)),
        docH: document.documentElement.scrollHeight, vh: innerHeight
      };
    })()`);
    const clickPoster = async k => { await page.evaluate(`document.querySelector('[data-poster="${k}"]').click()`); await sleep(420); };

    await clickPoster("mine");
    let ps = await posterState();
    check("生成图：点分享图只开这一张（1 面板 / 1 canvas / 1080×1440）", ps.panels === 1 && ps.canvases === 1 && ps.totalCanvas === 1 && ps.kind === "mine" && ps.pressed === "mine" && ps.w === 1080 && ps.h === 1440 && ps.docH <= ps.vh + 1, `${ps.kind} ${ps.w}×${ps.h}`);
    check("生成图：桌面抽屉不压两栏与底部按钮、两栏不重叠", ps.drawerClear && ps.colsNoOverlap && ps.hasPoster);
    await clickPoster("review");
    ps = await posterState();
    check("生成图：切到复盘图，分享图已收起且只剩 1 张 canvas", ps.panels === 1 && ps.canvases === 1 && ps.totalCanvas === 1 && ps.kind === "review" && ps.pressed === "review" && ps.imgs === 0 && ps.w === 1080 && ps.h === 1440, `${ps.kind} ${ps.w}×${ps.h}`);
    await clickPoster("week");
    ps = await posterState();
    check("生成图：切到周报只保留 1 张 1080×1920 canvas", ps.panels === 1 && ps.canvases === 1 && ps.kind === "week" && ps.pressed === "week" && ps.w === 1080 && ps.h === 1920, `${ps.kind} ${ps.w}×${ps.h}`);
    await clickPoster("mine");
    ps = await posterState();
    check("生成图：再切回分享图，前一张已清掉", ps.panels === 1 && ps.canvases === 1 && ps.kind === "mine" && ps.pressed === "mine" && ps.w === 1080 && ps.h === 1440, `${ps.kind} ${ps.w}×${ps.h}`);
    await clickPoster("mine");
    ps = await posterState();
    check("生成图：再点同一个收起（0 面板 / 0 canvas / 高亮清空）", ps.panels === 0 && ps.canvases === 0 && ps.totalCanvas === 0 && ps.panelHidden && ps.pressed === "" && !ps.hasPoster, `hidden=${ps.panelHidden}`);

    /* v4.29 结局分享卡：独立入口生成 1080×1440 海报，含结局名与评级 */
    await page.evaluate(`document.getElementById("endingShareBtn").click()`); await sleep(520);
    const shareCard = await page.evaluate(`(() => {
      const p = document.getElementById("posterPreview"), cv = p ? p.querySelector("canvas") : null;
      return { kind:p ? p.dataset.kind : "", w:cv ? cv.width : 0, h:cv ? cv.height : 0,
        label:cv ? (cv.getAttribute("aria-label") || "") : "", n:(p ? p.querySelectorAll("canvas").length : 0),
        title:(document.querySelector(".er-main-title h2") || {}).textContent || "",
        grade:(document.querySelector(".er-grade-seal") || {}).textContent || "",
        dataLen:cv ? cv.toDataURL("image/png").length : 0 };
    })()`);
    check("v4.29 结局分享卡：生成 1080×1440 海报，含结局名与评级",
      shareCard.kind === "ending" && shareCard.n === 1 && shareCard.w === 1080 && shareCard.h === 1440
      && shareCard.dataLen > 20000 && shareCard.title && shareCard.label.includes(shareCard.title) && shareCard.label.includes(shareCard.grade.trim()),
      `${shareCard.kind} ${shareCard.w}×${shareCard.h} · ${shareCard.label} · ${shareCard.dataLen}B`);
    await page.evaluate(`document.getElementById("endingShareBtn").click()`); await sleep(260);
    const shareClosed = await page.evaluate(`({ hidden:document.getElementById("posterPreview").hidden, canvases:document.querySelectorAll(".poster-panel canvas").length })`);
    check("v4.29 结局分享卡：再点同一入口收起且清空 canvas", shareClosed.hidden && shareClosed.canvases === 0);

    /* 生成失败只在该面板内报错，不保留旧图 */
    await clickPoster("mine");
    await page.evaluate(`window.__origToDataURL = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function(){ throw new Error("boom"); }; true`);
    await clickPoster("review");
    ps = await posterState();
    await page.evaluate(`HTMLCanvasElement.prototype.toDataURL = window.__origToDataURL; true`);
    check("生成图：生成失败只在面板内报错、不保留旧图", ps.panels === 1 && ps.canvases === 0 && ps.totalCanvas === 0 && ps.imgs === 0 && ps.kind === "review" && ps.pressed === "review" && !!ps.err, (ps.err || "").slice(0, 30));

    /* 退出结局页再进：默认仍是全部收起，不残留上一张 */
    await clickPoster("mine");
    const savedEnd = await page.evaluate(`localStorage.getItem("qcr_save_v3")`);
    await page.evaluate(`document.getElementById("homeBtn").click()`);
    await sleep(500);
    const atHome = await page.evaluate(`!!document.getElementById("homeMenuBtn")`);
    await page.evaluate(`localStorage.setItem("qcr_save_v3", ${JSON.stringify(savedEnd)})`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(1000);
    ps = await posterState();
    check("生成图：退出结局页再进，默认全部收起无残留", atHome && ps.panels === 0 && ps.canvases === 0 && ps.totalCanvas === 0 && ps.panelHidden && ps.pressed === "" && !ps.hasPoster);

    /* 手机端同样一次只开一张 */
    await enterEnding(390, 844, true);
    await clickPoster("mine");
    let pm = await posterState();
    const m1 = pm.panels === 1 && pm.canvases === 1 && pm.kind === "mine";
    await clickPoster("review");
    pm = await posterState();
    const m2 = pm.panels === 1 && pm.canvases === 1 && pm.totalCanvas === 1 && pm.kind === "review" && pm.pressed === "review";
    await clickPoster("review");
    pm = await posterState();
    check("手机结局页生成图同样互斥（切换清旧 / 再点收起）", m1 && m2 && pm.panels === 0 && pm.canvases === 0 && pm.panelHidden);

    /* v4.5.2 AI 店长（首页/对局/隐藏开关/零外网）+ 日终复盘 */
    await page.send("Network.enable");
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await page.send("Page.navigate", { url: base }); await sleep(800);
    await page.evaluate(`localStorage.clear()`); await page.send("Page.navigate", { url: base }); await sleep(900);
    const aiEntry = await page.evaluate(`(() => {
      const b = document.getElementById("aiManagerBtn"); if(!b) return { ok:false };
      const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
      return { ok:true, inV:r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
        clickable:!!(hit && (hit === b || b.contains(hit))), overflow:document.documentElement.scrollWidth > innerWidth + 1 };
    })()`);
    check("v4.5.2 首页 AI 店长入口首屏可见且不挤占", aiEntry.ok && aiEntry.inV && aiEntry.clickable && !aiEntry.overflow);
    const reqsOf = () => page.events.filter(e => e.method === "Network.requestWillBeSent");
    const modelReqN = () => reqsOf().filter(e => /\/api\/(manager|review)(\?|$)/.test(e.params.request.url)).length;
    const extReqN = () => reqsOf().filter(e => !e.params.request.url.startsWith(base)).length;
    const netStart = { model:modelReqN(), ext:extReqN() };
    await page.evaluate(`document.getElementById("aiManagerBtn").click()`); await sleep(300);
    await page.evaluate(`document.getElementById("mgrQ").value = "豆浆怎么处理？"; document.getElementById("mgrAsk").click()`); await sleep(180);
    const aiBoundary = await page.evaluate(`(() => {
      const a = document.querySelector(".manager-drawer .coach-ans");
      return { refused:!!(a && a.classList.contains("refuse")), txt:a ? a.innerText : "", ev:!!document.querySelector(".manager-drawer .coach-ev"), badge:(document.querySelector(".manager-drawer .mgr-badge")||{}).textContent||"" };
    })()`);
    await page.evaluate(`document.getElementById("mgrQ").value = "花生发霉后黄曲霉毒素耐热吗？"; document.getElementById("mgrAsk").click()`); await sleep(220);
    const aiKnow = await page.evaluate(`({ cites:document.querySelectorAll(".manager-drawer .coach-cite").length, ev:!!document.querySelector(".manager-drawer .coach-ev") })`);
    const netAfter = { model:modelReqN(), ext:extReqN() };
    check("v4.5.2 店长拒答处置/能不能吃且不泄露档案结论", aiBoundary.refused && !aiBoundary.ev && /不替你选处置/.test(aiBoundary.txt) && !/建议加工|适合加工|最好卖|明显不能吃|放心吃|变质 · 毒素型/.test(aiBoundary.txt));
    check("v4.5.2 店长本地检索可答来源问题且不展示结论", aiKnow.cites >= 1 && !aiKnow.ev);
    check("v4.6 无 Key 时店长不请求 /api/manager 或 /api/review、无外网请求，界面保持本地", netAfter.model === netStart.model && netAfter.ext === netStart.ext && /本地规则 · 零联网/.test(aiBoundary.badge), `model=${netAfter.model - netStart.model} ext=${netAfter.ext - netStart.ext} badge=${aiBoundary.badge.trim()}`);
    await page.evaluate(`document.getElementById("mgrHideBtn").click()`); await sleep(350);
    const aiHidden = await page.evaluate(`({ btn:!document.getElementById("aiManagerBtn"), ls:localStorage.getItem("qcr_ai_entry_hidden") })`);
    await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(250);
    await page.evaluate(`document.getElementById("hmAiToggle").click()`); await sleep(350);
    const aiRestored = await page.evaluate(`({ btn:!!document.getElementById("aiManagerBtn"), ls:localStorage.getItem("qcr_ai_entry_hidden") })`);
    check("v4.5.2 AI 店长入口可单独隐藏并恢复", aiHidden.btn && aiHidden.ls === "1" && aiRestored.btn && aiRestored.ls === null);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(800);
    const askBtnLayout = await page.evaluate(`(() => {
      const b = document.getElementById("askManagerBtn"); if(!b) return { ok:false };
      const r = b.getBoundingClientRect();
      return { ok:true, inV:r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, h:Math.round(r.height) };
    })()`);
    await page.evaluate(`document.getElementById("askManagerBtn").click()`); await sleep(300);
    const askNetStart = { model:modelReqN(), ext:extReqN() };
    await page.evaluate(`document.getElementById("mgrQ").value = "这份货该卖吗？"; document.getElementById("mgrAsk").click()`); await sleep(200);
    const askBoundary = await page.evaluate(`(() => {
      const a = document.querySelector(".manager-drawer .coach-ans"), save = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const cur = save.queue && save.queue[save.qi], lab = ({ safe:"安全", borderline:"临界", microbe:"变质 · 微生物型", toxin:"变质 · 毒素型", lethal:"致命 · 无解药" })[cur && cur.truth] || "";
      const txt = a ? a.innerText : "";
      return { refused:!!(a && a.classList.contains("refuse")), leaked:!!lab && txt.indexOf(lab) >= 0, ev:!!document.querySelector(".manager-drawer .coach-ev"), txt };
    })()`);
    const askNetAfter = { model:modelReqN(), ext:extReqN() };
    check("v4.5.2 对局内问店长入口首屏可见、不挤占", askBtnLayout.ok && askBtnLayout.inV && askBtnLayout.h <= 40, askBtnLayout.ok ? `${askBtnLayout.h}px` : "missing");
    check("v4.5.2 问店长不给处置答案/不泄露隐藏状态", askBoundary.refused && !askBoundary.leaked && !askBoundary.ev && /不替你选处置/.test(askBoundary.txt));
    check("v4.6 无 Key 时对局问店长不请求模型接口、无外网请求", askNetAfter.model === askNetStart.model && askNetAfter.ext === askNetStart.ext, `model=${askNetAfter.model - askNetStart.model} ext=${askNetAfter.ext - askNetStart.ext}`);
    await page.evaluate(`document.querySelector(".manager-page #pBack").click()`); await sleep(250);
    await batchResolve(page, { basis:"date", action:"sell", wait:600 });
    const rv = await page.evaluate(`(() => {
      const save = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}"), logs = (save.log || []).filter(x => x && x.day === 1);
      const wrong = logs.filter(x => !x.correct), correct = logs.filter(x => x.correct).length;
      const sum = (document.querySelector(".ai-review-sum") || {}).textContent || "";
      const items = [...document.querySelectorAll("#dayReview .ai-rv-grid > div")].map(d => d.textContent);
      return { has:!!document.getElementById("dayReview"), sum, items,
        totalOk:sum.includes("共判断 " + logs.length + " 次"), correctOk:sum.includes("对 " + correct + " 次"), wrongOk:sum.includes("错 " + (logs.length - correct) + " 次"),
        namesOk:wrong.every(x => items[0] && items[0].includes(x.id)), all4:items.length === 3 && /明天：/.test(items[2] || "") };
    })()`);
    check("v4.5.2 日终复盘逐项对应当日真实记录（对错/误判/亏在哪/明天建议）", rv.has && rv.totalOk && rv.correctOk && rv.wrongOk && rv.namesOk && rv.all4, rv.sum.slice(0, 28));
    await page.evaluate(`document.getElementById("skipDayReview").click()`); await sleep(180);
    const rvSkip = await page.evaluate(`({ hidden:document.querySelector(".ai-review-body").hidden, disabled:document.getElementById("skipDayReview").disabled })`);
    await page.evaluate(`document.getElementById("nightBtn").click()`);
    let rvNext = { day:0, phase:"", morning:false };
    for(let i = 0; i < 30; i++){
      rvNext = await page.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}"); return { day:s.day, phase:s.phase, morning:!!document.getElementById("openShopBtn") }; })()`);
      if(rvNext.day === 2 && rvNext.phase === "morning" && rvNext.morning) break;
      await sleep(120);
    }
    check("v4.5.2 日终复盘可跳过且不阻断进入下一天", rvSkip.hidden && rvSkip.disabled && rvNext.day === 2 && rvNext.phase === "morning" && rvNext.morning, `day ${rvNext.day} / ${rvNext.phase}`);
    await page.send("Emulation.setDeviceMetricsOverride", { width:390, height:844, deviceScaleFactor:1, mobile:true });
    await page.send("Page.navigate", { url: base }); await sleep(700);
    await page.evaluate(`localStorage.clear()`); await page.send("Page.navigate", { url: base }); await sleep(900);
    const mobAI = await page.evaluate(`(() => {
      const b = document.getElementById("aiManagerBtn"); if(!b) return { ok:false };
      const r = b.getBoundingClientRect();
      return { ok:true, inV:r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, overflow:document.documentElement.scrollWidth > innerWidth + 1 };
    })()`);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(800);
    await enterDispose(page, 360);
    const mobGame = await page.evaluate(`(() => {
      const b = document.getElementById("askManagerBtn"); if(!b) return { ok:false };
      const q = s => document.querySelector(s), inV = el => { const x = el.getBoundingClientRect(); return x.top >= -1 && x.bottom <= innerHeight + 1 && x.left >= -1 && x.right <= innerWidth + 1; };
      return { ok:true, ask:inV(b), prompt:inV(q(".prompt")), infos:inV(q(".infos")), intel:[...document.querySelectorAll(".intel-btn")].every(inV), acts:[...document.querySelectorAll(".act")].every(inV) };
    })()`);
    check("v4.5.2 手机 390×844 AI 入口不挤占首屏", mobAI.ok && mobAI.inV && !mobAI.overflow && mobGame.ok && mobGame.ask && mobGame.prompt && mobGame.infos && mobGame.intel && mobGame.acts);

    /* ================================================================
       v4.7 AI 情报第 4 渠道：默认关闭 / 开关 / 成本 / 上限 / 复盘联动 / 四尺寸
    ================================================================ */
    const freshAi = async (w, h, on = true) => {
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
      await page.send("Page.navigate", { url: base }); await sleep(550);
      await page.evaluate(`localStorage.clear();${on ? 'localStorage.setItem("qcr_ai_intel_on","1");' : ""}true`);
      await page.send("Page.navigate", { url: base }); await sleep(800);
      await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(700);
      await enterDispose(page, 360);
    };

    /* 1) 默认关闭：入口隐藏、零扣费、零请求 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await page.send("Page.navigate", { url: base }); await sleep(550);
    await page.evaluate(`localStorage.clear()`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(300);
    const aiIntelMenuOff = await page.evaluate(`(() => { const b=document.getElementById("hmAiIntelToggle"); return { has:!!b, txt:b?b.innerText:"" }; })()`);
    await page.evaluate(`document.querySelector(".drawer-mask").click()`); await sleep(250);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(700);
    const reqOff0 = reqsOf().length;
    const aiOff = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      return {
        btns: document.querySelectorAll(".intel-btn").length,
        hasAi: !!document.querySelector('[data-k="ai"]'),
        P: s.P, spent: s.ledger && s.ledger.intelSpent, used: s.aiIntelUsed || 0,
        ls: localStorage.getItem("qcr_ai_intel_on")
      };
    })()`);
    await sleep(250);
    check("v4.7 默认关闭：设置项存在且标注默认关闭", aiIntelMenuOff.has && /默认关闭/.test(aiIntelMenuOff.txt));
    check("v4.7 默认关闭：情报入口隐藏（仍为 3 条）", aiOff.btns === 3 && !aiOff.hasAi && aiOff.ls === null);
    check("v4.7 默认关闭：不扣钱、不发起任何请求", aiOff.P === 50 && aiOff.spent === 0 && aiOff.used === 0 && reqsOf().length === reqOff0, `P=${aiOff.P} spent=${aiOff.spent} req=+${reqsOf().length - reqOff0}`);

    /* 2) 设置开关：打开后对当前这一局立即生效（不重开、不清档） */
    const runBefore = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { day:s.day, qi:s.qi, P:s.P }; })()`);
    await page.evaluate(`document.getElementById("quitBtn").click()`); await sleep(500);
    await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(300);
    await page.evaluate(`document.getElementById("hmAiIntelToggle").click()`); await sleep(450);
    const lsOn = await page.evaluate(`localStorage.getItem("qcr_ai_intel_on")`);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(700);
    const runAfter = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const b = document.querySelector('[data-k="ai"]');
      return { day:s.day, qi:s.qi, P:s.P, btns:document.querySelectorAll(".intel-btn").length, hasAi:!!b, aiText:b?b.innerText:"" };
    })()`);
    check("v4.7 设置开关：打开后本局生效、不清档", lsOn === "1" && runAfter.btns === 4 && runAfter.hasAi && runAfter.day === runBefore.day && runAfter.qi === runBefore.qi && runAfter.P === runBefore.P);

    /* 3) 成本 = 当日货品均价（随实际价格变化，不写死）；每份一次 */
    await freshAi(1440, 900, true);
    await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3"));
      s.priceMod = 1.15; s.P = 50; s.aiIntelUsed = 0; s.ledger = { sold:0, dumped:0, intelSpent:0 };
      localStorage.setItem("qcr_save_v3", JSON.stringify(s)); return true;
    })()`);
    await page.send("Page.navigate", { url: base }); await sleep(700);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(700);
    const aiCostExpected = Math.round(12 * 1.15);
    await page.evaluate(`document.querySelector('[data-k="ai"]').click()`); await sleep(350);
    const aiBought = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const it = document.querySelector(".intel-item.ai-intel");
      const ai = s.intel && s.intel[s.day + "_" + s.qi] && s.intel[s.day + "_" + s.qi].ai;
      return {
        P: s.P, spent: s.ledger && s.ledger.intelSpent, statsIntel: s.stats && s.stats.intel, used: s.aiIntelUsed,
        ai, txt: it ? it.innerText : "", html: it ? it.innerHTML : ""
      };
    })()`);
    check("v4.7 成本与当日货品均价一致（随 priceMod 变化）", aiBought.P === 50 - aiCostExpected && aiBought.spent === aiCostExpected && aiBought.statsIntel === 1 && aiBought.used === 1 && aiBought.ai && aiBought.ai.cost === aiCostExpected, `cost=${aiCostExpected} P=${aiBought.P}`);
    check("v4.7 情报只给区间/风险/可信度，不显示百分比与对错", /状态区间/.test(aiBought.txt) && /风险提示/.test(aiBought.txt) && /可信度/.test(aiBought.txt) && /～/.test(aiBought.txt) && /(高|中|低)/.test(aiBought.txt) && !/%/.test(aiBought.txt) && !/看对|误判|正确|错误|买了|花了/.test(aiBought.txt) && !/建议|最好|应该|扔掉|卖掉|加工|退货|能吃|不能吃/.test(aiBought.txt));
    await page.evaluate(`document.querySelector('[data-k="ai"]').click()`); await sleep(250);
    const aiAgain = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P, spent:s.ledger&&s.ledger.intelSpent, used:s.aiIntelUsed }; })()`);
    check("v4.7 每份货只收一次情报费（回看不重复扣）", aiAgain.P === aiBought.P && aiAgain.spent === aiBought.spent && aiAgain.used === 1);

    /* 4) 每局 2 次上限 + 钱不够不能买 */
    await focusBay(page, 1);
    const aiBeforeTwo = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P }; })()`);
    await page.evaluate(`document.querySelector('[data-k="ai"]').click()`); await sleep(350);
    const aiTwo = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P, spent:s.ledger&&s.ledger.intelSpent, used:s.aiIntelUsed }; })()`);
    check("v4.7 第二次购买按同样成本扣费", aiTwo.used === 2 && aiTwo.P === aiBeforeTwo.P - aiCostExpected && aiTwo.spent === aiCostExpected * 2, `P ${aiBeforeTwo.P}→${aiTwo.P} used=${aiTwo.used}`);
    await focusBay(page, 2);
    const aiCap = await page.evaluate(`(() => {
      const b = document.querySelector('[data-k="ai"]');
      return { disabled: !!b && b.disabled, txt: b ? b.innerText : "" };
    })()`);
    const aiCapBefore = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P, used:s.aiIntelUsed }; })()`);
    await page.evaluate(`(() => { const b=document.querySelector('[data-k="ai"]'); if(b) b.click(); return true; })()`); await sleep(250);
    const aiCapAfter = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P, used:s.aiIntelUsed }; })()`);
    check("v4.7 每局最多 2 次（第三次禁用且不扣费）", aiCap.disabled && /上限/.test(aiCap.txt) && aiCapBefore.P === aiCapAfter.P && aiCapAfter.used === 2);

    await freshAi(1440, 900, true);
    await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")); s.P=5; s.aiIntelUsed=0; localStorage.setItem("qcr_save_v3", JSON.stringify(s)); return true; })()`);
    await page.send("Page.navigate", { url: base }); await sleep(700);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(700);
    const aiPoor = await page.evaluate(`(() => { const b=document.querySelector('[data-k="ai"]'); return { disabled:!!b&&b.disabled, txt:b?b.innerText:"", P:JSON.parse(localStorage.getItem("qcr_save_v3")||"{}").P }; })()`);
    await page.evaluate(`(() => { const b=document.querySelector('[data-k="ai"]'); if(b) b.click(); return true; })()`); await sleep(250);
    const aiPoorAfter = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P, used:s.aiIntelUsed, spent:s.ledger&&s.ledger.intelSpent }; })()`);
    check("v4.7 钱不够不能买（禁用且不扣费）", aiPoor.disabled && /利润不够/.test(aiPoor.txt) && aiPoorAfter.P === 5 && aiPoorAfter.used === 0 && aiPoorAfter.spent === 0);

    /* 5) 四尺寸：新增入口不破坏一屏，五个处置仍在首屏 */
    for(const [w, h] of [[1536, 864], [1366, 768], [1440, 900], [390, 844]]){
      const tag = `${w}x${h}`;
      await freshAi(w, h, true);
      const lay = await page.evaluate(`(() => {
        const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom }; };
        const inV = r => !!r && r.y >= -1 && r.bottom <= innerHeight + 1 && r.x >= -1 && r.right <= innerWidth + 1;
        const intels = [...document.querySelectorAll(".intel-btn")].map(R);
        const bays = [...document.querySelectorAll(".bay")];
        const acts = bays.flatMap(b => getComputedStyle(b).display === "none" ? [] : [...b.querySelectorAll(".act")]).map(R);
        const ev = document.querySelector(".evidence"), dec = document.querySelector(".decide");
        const aiBtn = document.querySelector('[data-k="ai"]');
        const ar = aiBtn ? aiBtn.getBoundingClientRect() : null;
        const hit = ar ? document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2) : null;
        return {
          nIntel: intels.length, intelIn: intels.every(inV), aiClickable: !!(hit && aiBtn && (hit === aiBtn || aiBtn.contains(hit))),
          nActs: acts.length, actsIn: acts.every(inV), minAct: Math.min(...acts.map(a => a.h)),
          eachFive: bays.every(b => b.querySelectorAll(".act").length === 5),
          hScroll: document.documentElement.scrollWidth > innerWidth + 1,
          docH: document.documentElement.scrollHeight, vh: innerHeight,
          evOvf: ev ? ev.scrollHeight > ev.clientHeight + 1 : true,
          decOvf: dec ? dec.scrollHeight > dec.clientHeight + 1 : true
        };
      })()`);
      check(`${tag} v4.7 四情报入口首屏可见且可点`, lay.nIntel === 4 && lay.intelIn && lay.aiClickable && !lay.hScroll);
      check(`${tag} v4.7 五个处置仍在首屏且 ≥44px`, lay.eachFive && lay.nActs >= 5 && lay.actsIn && lay.minAct >= 44, `${lay.minAct}px`);
      check(`${tag} v4.7 新增入口后仍一屏`, lay.docH <= lay.vh + 1 && !lay.hScroll && (w < 1024 || (!lay.evOvf && !lay.decOvf)), `docH ${lay.docH}/${lay.vh}`);
    }

    /* 6) 日终复盘联动：只算当天、只在结算后揭示 */
    await freshAi(1440, 900, true);
    await page.evaluate(`document.querySelector('[data-k="ai"]').click()`); await sleep(350);
    const aiPreNight = await page.evaluate(`(() => { const it=document.querySelector(".intel-item.ai-intel"); return it ? it.innerText : ""; })()`);
    check("v4.7 白天情报结果不提前揭示对错", /状态区间/.test(aiPreNight) && !/看对|买了|花了|误判|正确|错误/.test(aiPreNight));
    await batchResolve(page, { basis:"date", action:"sell", wait:600 });
    const rv1 = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const logs = (s.log || []).filter(x => x.day === 1);
      const aiLogs = logs.filter(x => x.aiIntel);
      const wrong = aiLogs.filter(x => x.aiIntel.wrong).length;
      const el = document.getElementById("aiIntelReview");
      return { has:!!el, txt:el ? el.textContent : "", count:aiLogs.length, spent:aiLogs.reduce((a, x) => a + (x.aiIntel.cost || 0), 0), correct:aiLogs.length - wrong };
    })()`);
    check("v4.7 日终复盘显示当天买了几次/花了多少/看对几次", rv1.has && rv1.count === 1 && rv1.txt.includes("买了 1 次") && rv1.txt.includes("花了 " + rv1.spent) && rv1.txt.includes("看对 " + rv1.correct + " 次"), rv1.txt);
    await page.evaluate(`document.getElementById("nightBtn").click()`);
    await waitFor(page, "#openShopBtn"); await sleep(150);
    await page.evaluate(`document.getElementById("openShopBtn").click()`);
    await waitFor(page, '[data-k="ai"]'); await sleep(200);
    await page.evaluate(`document.querySelector('[data-k="ai"]').click()`); await sleep(350);
    await batchResolve(page, { basis:"date", action:"sell", wait:600 });
    const rv2 = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const logs = (s.log || []).filter(x => x.day === 2);
      const aiLogs = logs.filter(x => x.aiIntel);
      const wrong = aiLogs.filter(x => x.aiIntel.wrong).length;
      const allAi = (s.log || []).filter(x => x.aiIntel);
      const el = document.getElementById("aiIntelReview");
      return { has:!!el, txt:el ? el.textContent : "", count:aiLogs.length, spent:aiLogs.reduce((a, x) => a + (x.aiIntel.cost || 0), 0), correct:aiLogs.length - wrong, allAi:allAi.length };
    })()`);
    check("v4.7 复盘只统计当天（第 2 天不累计第 1 天）", rv2.has && rv2.count === 1 && rv2.allAi === 2 && rv2.txt.includes("买了 1 次") && rv2.txt.includes("花了 " + rv2.spent) && rv2.txt.includes("看对 " + rv2.correct + " 次") && !/买了 2 次/.test(rv2.txt), rv2.txt);

    /* ================================================================
       v4.8 每日挑战：首页入口 / 同日同题 / 离线可玩 / 不写正式存档 / 四尺寸
    ================================================================ */
    for(const [w, h] of [[1536, 864], [1366, 768], [1440, 900], [390, 844]]){
      const tag = `${w}x${h}`;
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
      await page.send("Page.navigate", { url: base }); await sleep(550);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base }); await sleep(800);
      const homeCh = await page.evaluate(`(() => {
        const b = document.getElementById("railChallenge");
        const de = document.documentElement;
        return {
          rail: !!b,
          hScroll: de.scrollWidth > innerWidth + 1,
          oneScreen: de.scrollHeight <= innerHeight + 1,
          railText: b ? b.innerText : ""
        };
      })()`);
      check(`${tag} 首页每日挑战入口存在`, homeCh.rail && /每日挑战/.test(homeCh.railText));
      check(`${tag} 新增入口无横向滚动${w >= 1024 ? "且首页一屏" : ""}`, !homeCh.hScroll && (w < 1024 || homeCh.oneScreen));
      await page.evaluate(`document.getElementById("railChallenge").click()`); await sleep(420);
      const chPanel = await page.evaluate(`(() => {
        const d = document.querySelector(".ch-drawer"), de = document.documentElement;
        return { open:!!d, text:d ? d.innerText : "", hScroll:de.scrollWidth > innerWidth + 1, start:!!document.getElementById("chStart"), docH:de.scrollHeight, vh:innerHeight };
      })()`);
      check(`${tag} 每日挑战面板可打开且同题说明可见`, chPanel.open && chPanel.start && /同一题面/.test(chPanel.text) && /不写正式存档|不写入 7 天正式存档/.test(chPanel.text) && !chPanel.hScroll, `docH ${chPanel.docH}/${chPanel.vh}`);
      await page.evaluate(`document.querySelector(".drawer-mask").click()`); await sleep(250);
    }

    /* 同一天两次进入题面一致；离线完整游玩 5 题；不写 qcr_save_v3 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await page.send("Page.navigate", { url: base }); await sleep(550);
    await page.evaluate(`localStorage.clear()`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    const beforeSave = await page.evaluate(`localStorage.getItem("qcr_save_v3")`);
    await page.evaluate(`document.getElementById("railChallenge").click()`); await sleep(350);
    const q1a = await page.evaluate(`(() => { const d=document.querySelector(".ch-drawer"); document.getElementById("chStart").click(); return true; })()`);
    await sleep(300);
    const firstQ1 = await page.evaluate(`(() => { const n=document.querySelector(".ch-name"), p=document.querySelector(".ch-prompt"); return (n?n.textContent:"") + "|" + (p?p.textContent:""); })()`);
    await page.evaluate(`document.querySelector(".drawer-mask").click()`); await sleep(220);
    await page.evaluate(`document.getElementById("railChallenge").click()`); await sleep(320);
    await page.evaluate(`document.getElementById("chStart").click()`); await sleep(300);
    const firstQ2 = await page.evaluate(`(() => { const n=document.querySelector(".ch-name"), p=document.querySelector(".ch-prompt"); return (n?n.textContent:"") + "|" + (p?p.textContent:""); })()`);
    check("v4.8 同一天两次进入每日挑战题面一致", !!firstQ1 && firstQ1 === firstQ2, firstQ1.slice(0, 24));
    for(let i = 0; i < 5; i++){
      await page.evaluate(`(() => { const o=document.querySelector(".ch-opt"); if(o) o.click(); return true; })()`);
      await sleep(160);
      await page.evaluate(`(() => { const n=document.getElementById("chNext"); if(n) n.click(); return true; })()`);
      await sleep(220);
    }
    const chEnd = await page.evaluate(`(() => {
      const score = document.querySelector(".ch-score b");
      const ch = JSON.parse(localStorage.getItem("qcr_challenge_v48") || "{}");
      const keys = Object.keys(ch);
      const submitBox = document.getElementById("chSubmitBox");
      return {
        score: score ? score.textContent : "",
        save: localStorage.getItem("qcr_save_v3"),
        challengeRec: keys.length ? ch[keys[0]] : null,
        submitText: submitBox ? submitBox.innerText : "",
        hasSubmitBtn: !!document.getElementById("chSubmit"),
        hasBoardBtn: !!document.getElementById("chBoard")
      };
    })()`);
    check("v4.8 离线也能完整玩完每日挑战并记本机", /\/5/.test(chEnd.score) && !!chEnd.challengeRec && chEnd.challengeRec.done === true && chEnd.challengeRec.total === 5);
    check("v4.8 每日挑战不写入正式存档键 qcr_save_v3", beforeSave === null && chEnd.save === null);
    check("v4.8 离线时不提交不假装保存（明确提示榜单不可用）", /数据不持久 · 榜单不可用/.test(chEnd.submitText) && !chEnd.hasSubmitBtn && chEnd.hasBoardBtn);
    await page.evaluate(`document.getElementById("chBoard").click()`); await sleep(420);
    const chBoardOff = await page.evaluate(`(() => { const d=document.querySelector(".cb-drawer"); return { text:d?d.innerText:"", join:!!document.getElementById("cbJoin"), create:!!document.getElementById("cbCreate"), submit:!!document.getElementById("cbSubmit") }; })()`);
    check("v4.8 离线班级榜明确不可用且禁用入口", /数据不持久 · 榜单不可用/.test(chBoardOff.text) && !chBoardOff.join && !chBoardOff.create && !chBoardOff.submit);
    await page.evaluate(`document.querySelector(".drawer-mask").click()`); await sleep(200);

    /* ================================================================
       v4.9 AI 使用可见 / 拍照提示：四尺寸一屏与无横向滚动、不出现 Key/URL
    ================================================================ */
    for(const [w, h] of [[1536, 864], [1366, 768], [1440, 900], [390, 844]]){
      const tag = `${w}x${h}`;
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
      await page.send("Page.navigate", { url: base }); await sleep(520);
      await page.evaluate(`localStorage.clear(); sessionStorage.clear(); true`);
      await page.send("Page.navigate", { url: base }); await sleep(850);
      const homeLay = await page.evaluate(`(() => {
        const de = document.documentElement;
        return { oneScreen:de.scrollHeight <= innerHeight + 1, hScroll:de.scrollWidth > innerWidth + 1 };
      })()`);
      await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(260);
      const hasUsageEntry = await page.evaluate(`!!document.getElementById("hmAiUsage")`);
      await page.evaluate(`document.getElementById("hmAiUsage").click()`); await sleep(700);
      const usage = await page.evaluate(`(() => {
        const d = document.querySelector(".ai-usage-drawer"), de = document.documentElement;
        return { open:!!d, text:d?d.innerText:"", html:document.body.innerHTML, hScroll:de.scrollWidth > innerWidth + 1 };
      })()`);
      check(`${tag} 无服务端「AI 使用情况」显示本地模式与已用/上限`, hasUsageEntry && usage.open && /本地模式/.test(usage.text)
        && /本次会话已用 0 \/ 40 次/.test(usage.text) && /缓存命中/.test(usage.text), usage.text.replace(/\n/g, " ").slice(0, 60));
      check(`${tag} AI 使用提示不破坏一屏且无横向滚动`, !usage.hScroll && !homeLay.hScroll && (w < 1024 || homeLay.oneScreen), `docHScroll=${usage.hScroll}`);
      check(`${tag} 界面不出现 Key / URL 标识`, !/QCR_AI|Bearer|api_key|mock-key/i.test(usage.text + usage.html));
      await page.evaluate(`document.querySelector(".drawer-mask").click()`); await sleep(220);
      if(w === 390){
        await page.evaluate(`document.getElementById("aiManagerBtn").click()`); await sleep(650);
        const mgr390 = await page.evaluate(`(() => {
          const d = document.querySelector(".manager-page"), u = document.getElementById("mgrUsage"), de = document.documentElement;
          return { usage:u?u.innerText:"", hScroll:de.scrollWidth > innerWidth + 1, pageOvf:d ? d.scrollWidth > d.clientWidth + 1 : true };
        })()`);
        check("390x844 店长 AI 使用提示无横向滚动", /本地模式/.test(mgr390.usage) && /本次会话已用 0 \/ 40 次/.test(mgr390.usage)
          && !mgr390.hScroll && !mgr390.pageOvf);
        await page.evaluate(`document.querySelector(".manager-page #pBack").click()`); await sleep(220);
      }
    }

    /* ================================================================
       v4.10 退货成本与文案 / 过夜揭示 / 四尺寸一屏
    ================================================================ */
    const freshV410 = async (w, h) => {
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
      await page.send("Page.navigate", { url: base }); await sleep(550);
      await page.evaluate(`localStorage.clear(); true`);
      await page.send("Page.navigate", { url: base }); await sleep(800);
      await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(700);
      await enterDispose(page, 360);
    };

    /* 1) 退货：利润 −6、供货商信誉 −1、H/T 与 wasteSafe 不变、文案一致 */
    await freshV410(1440, 900);
    const retPre = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const b = document.querySelector('.act[data-a="ret"]');
      return { P:s.P, H:s.H, T:s.T, waste:s.stats && s.stats.wasteSafe, dumped:s.ledger && s.ledger.dumped,
        supId:s.supplier && s.supplier.id, supTrust:s.supplier && s.supplier.trust,
        label:b ? b.innerText : "", day:s.day };
    })()`);
    check("v4.10 退货按钮文案：利润 −6、供货商信誉 −1、仅前四天",
      /利润 −6/.test(retPre.label) && /供货商信誉 −1/.test(retPre.label) && /仅前四天/.test(retPre.label), retPre.label.replace(/\n/g, " "));
    await batchResolve(page, { basis:"date", action:["ret","keep","keep"], wait:560 });
    await page.evaluate(`(() => { const r=document.querySelector(".flow-row"); if(r) r.click(); return true; })()`); await sleep(180);
    const retPost = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const log = (s.log || []).find(x => x && x.action === "ret") || {};
      const sup = JSON.parse(localStorage.getItem("qcr_suppliers") || "{}");
      const st = sup[${JSON.stringify(retPre.supId)}] || {};
      const out = document.querySelector(".outcome");
      return { P:s.P, H:s.H, T:s.T, waste:s.stats && s.stats.wasteSafe, dumped:s.ledger && s.ledger.dumped,
        supTrust:s.supplier && s.supplier.trust, log, out:out ? out.innerText : "", supStat:st };
    })()`);
    check("v4.10 退货扣 6：P 减 6，H/T 与 wasteSafe 不变，计入 dumped",
      retPost.P === retPre.P - 6 && retPost.H === retPre.H && retPost.T === retPre.T
      && retPost.waste === retPre.waste && retPost.dumped === retPre.dumped + 1
      && retPost.log.delta && retPost.log.delta.p === -6,
      `P ${retPre.P}→${retPost.P} H=${retPost.H} T=${retPost.T} waste=${retPost.waste}`);
    check("v4.10 退货供货商信誉 −1 且落盘",
      retPost.supTrust === retPre.supTrust - 1 && retPost.supStat.returns === 1 && retPost.supStat.trustPenalty === 1,
      `trust ${retPre.supTrust}→${retPost.supTrust} returns=${retPost.supStat.returns} penalty=${retPost.supStat.trustPenalty}`);
    check("v4.10 退货回执文案含 −6 与供货商信誉变化",
      /利润 −6/.test(retPost.out) && /供货商信誉/.test(retPost.out) && /供货商信誉 −1/.test(retPost.log.result || ""),
      retPost.out.replace(/\n/g, " ").slice(0, 70));
    await page.evaluate(`document.getElementById("quitBtn").click()`); await sleep(450);
    await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(300);
    const supLegacy = await page.evaluate(`(() => {
      const ov = document.querySelector(".ov-page");
      return {
        oldEntry:!!document.getElementById("hmSup"),
        text:ov ? ov.innerText : "",
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.30 旧抽屉供货商入口已清掉（#hmSup 不存在、总览不再出现供货商档案）",
      !supLegacy.oldEntry && !/供货商档案/.test(supLegacy.text) && !supLegacy.hScroll);
    await page.evaluate(`document.querySelector("#ovClose") && document.querySelector("#ovClose").click()`); await sleep(250);

    /* 2) 留夜：次日只显示两种方向、不含精确状态/档位；售价不变；复盘含方向 */
    await freshV410(1440, 900);
    const preTruths = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return (s.queue||[]).map(c => c.truth); })()`);
    await batchResolve(page, { basis:"date", action:"keep", wait:560 });
    await page.evaluate(`document.getElementById("nightBtn").click()`); await sleep(650);
    await page.evaluate(`document.getElementById("openShopBtn").click()`); await sleep(650);
    await enterDispose(page, 360);
    const nightNext = await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const carried = (s.queue || []).filter(x => x.carried);
      const tag = (document.querySelector(".stage-tag") || {}).textContent || "";
      const cap = (document.querySelector(".specimen-cap") || {}).textContent || "";
      const prompt = (document.querySelector(".prompt") || {}).textContent || "";
      const sellSmall = (document.querySelector('.act[data-a="sell"] small') || {}).textContent || "";
      const labels = ["安全","临界","变质 · 微生物型","变质 · 毒素型","致命 · 无解药"];
      return {
        carried: carried.map(x => ({ id:x.id, truth:x.truth, dir:x.overnightDir })),
        tag, cap, prompt, sellSmall, priceMod:s.priceMod, season:s.season,
        leakInTag: labels.some(l => tag.includes(l) || cap.includes(l)),
        hasTruthLabel: labels.some(l => prompt.includes(l))
      };
    })()`);
    const DIRS = ["比昨天更差", "和昨天一样"];
    const expectedDirs = preTruths.map(t => (t === "safe" || t === "borderline") ? "比昨天更差" : "和昨天一样");
    check("v4.10 留夜次日：每份货只带两种方向之一，且与降级前状态一致",
      nightNext.carried.length === 3
      && nightNext.carried.every((x, i) => DIRS.includes(x.dir) && x.dir === expectedDirs[i])
      && nightNext.carried.every(x => (x.truth === "borderline" || x.truth === "microbe" || x.truth === "toxin" || x.truth === "lethal")),
      nightNext.carried.map(x => `${x.dir}`).join(" / "));
    check("v4.10 留夜次日：界面显示方向、不显示精确状态/档位、不改售价",
      DIRS.some(d => nightNext.tag.includes(d)) && DIRS.some(d => nightNext.cap.includes(d))
      && !nightNext.leakInTag
      && nightNext.sellSmall.includes("利润 +" + Math.round(12 * nightNext.priceMod))
      && nightNext.priceMod >= 0.85 && nightNext.priceMod <= 1.15,
      `tag=${nightNext.tag} price ×${Math.round(nightNext.priceMod * 100)}%`);
    await batchResolve(page, { basis:"date", action:"sell", wait:700 });
    const carryReview = await page.evaluate(`(() => {
      const rv = document.getElementById("dayReview");
      const ov = document.getElementById("dayReviewOvernight");
      const txt = rv ? rv.textContent : "";
      const labels = ["安全","临界","变质 · 微生物型","变质 · 毒素型","致命 · 无解药"];
      return { has:!!rv, ov: ov ? ov.textContent : "", txt,
        hasDir: (txt.includes("比昨天更差") || txt.includes("和昨天一样")),
        dirsOnlyInOv: ov ? /^(昨夜存货：.*(比昨天更差|和昨天一样).*)$/.test(ov.textContent.trim()) : false,
        leaked: labels.some(l => (ov ? ov.textContent : "").includes(l)) };
    })()`);
    check("v4.10 日终复盘包含留夜方向且方向段不泄露精确状态/档位",
      carryReview.has && carryReview.hasDir && carryReview.ov.includes("昨夜存货")
      && DIRS.some(d => carryReview.ov.includes(d)) && !carryReview.leaked,
      carryReview.ov.slice(0, 50));

    /* 3) 四尺寸：新退货文案与留夜方向不破坏一屏、无横向滚动 */
    for(const [w, h] of [[1536, 864], [1366, 768], [1440, 900], [390, 844]]){
      const tag = `${w}x${h}`;
      await freshV410(w, h);
      const lay = await page.evaluate(`(() => {
        const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom }; };
        const inV = r => !!r && r.y >= -1 && r.bottom <= innerHeight + 1 && r.x >= -1 && r.right <= innerWidth + 1;
        const bays = [...document.querySelectorAll(".bay")];
        const shownActs = bays.flatMap(b => getComputedStyle(b).display === "none" ? [] : [...b.querySelectorAll(".act")]);
        const acts = shownActs.map(R);
        const de = document.documentElement;
        const ev = document.querySelector(".evidence"), dec = document.querySelector(".decide");
        return {
          n:acts.length, eachFive:bays.every(b => b.querySelectorAll(".act").length === 5), allIn:acts.every(inV), minH:Math.min(...acts.map(a => a.h)),
          hScroll:de.scrollWidth > innerWidth + 1,
          docH:de.scrollHeight, vh:innerHeight,
          evOvf:ev ? ev.scrollHeight > ev.clientHeight + 1 : true,
          decOvf:dec ? dec.scrollHeight > dec.clientHeight + 1 : true,
          retLabel:(document.querySelector('.act[data-a="ret"]') || {}).innerText || ""
        };
      })()`);
      check(`${tag} v4.10 五个处置首屏可见且 ≥44px（含新退货文案）`,
        lay.eachFive && lay.n >= 5 && lay.allIn && lay.minH >= 44 && /利润 −6/.test(lay.retLabel), `${lay.minH}px`);
      check(`${tag} v4.10 新文案不破坏一屏且无横向滚动`,
        lay.docH <= lay.vh + 1 && !lay.hScroll && (w < 1024 || (!lay.evOvf && !lay.decOvf)),
        `docH ${lay.docH}/${lay.vh}`);
    }

    /* ================================================================
       v4.11 证据链 + 社会影响账单：四尺寸一行依据 / 独立计分与蒙对 /
       复盘准确率 / 账单逐项一致 / 结局账单 / 旧存档可读 / 无 Key 无 KV 照常显示
    ================================================================ */
    const BASIS_LABELS = ["气味", "外观霉斑", "触感", "日期", "切开看"];
    const TRUTH_WORDS = ["安全", "临界", "变质 · 微生物型", "变质 · 毒素型", "致命 · 无解药"];
    for(const [w, h] of [[1536, 864], [1366, 768], [1440, 900], [390, 844]]){
      const tag = `${w}x${h}`;
      await freshV410(w, h);
      const lay = await page.evaluate(`(() => {
        const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom }; };
        const inV = r => !!r && r.y >= -1 && r.bottom <= innerHeight + 1 && r.x >= -1 && r.right <= innerWidth + 1;
        const bay = document.querySelector(".bay");
        const row = bay.querySelector(".basis-row"), chips = [...bay.querySelectorAll(".basis-chip")], acts = [...bay.querySelectorAll(".act")];
        const allBays = [...document.querySelectorAll(".bay")];
        const shownActs = allBays.flatMap(b => getComputedStyle(b).display === "none" ? [] : [...b.querySelectorAll(".act")]);
        const cr = chips.map(R), ar = acts.map(R), sar = shownActs.map(R);
        const hit = cr.map((r, i) => { const el = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2); return !!(el && (el === chips[i] || chips[i].contains(el))); });
        const de = document.documentElement, ev = document.querySelector(".evidence"), dec = document.querySelector(".decide");
        const rowYs = [...new Set(cr.map(r => Math.round(r.y / 8)))];
        return {
          row: !!row, n: chips.length, labels: chips.map(c => c.textContent.trim()),
          chipsIn: cr.every(inV), sameRow: cr.length > 0 && Math.max(...cr.map(r => r.y)) - Math.min(...cr.map(r => r.y)) < 4,
          rowCount: rowYs.length,
          hit: hit.every(Boolean), rowOvf: row ? row.scrollWidth > row.clientWidth + 1 : true,
          nActs: acts.length, actsIn: ar.every(inV) && sar.every(inV), minAct: Math.min(...sar.map(r => r.h)),
          disabledBefore: shownActs.every(a => a.disabled),
          hScroll: de.scrollWidth > innerWidth + 1, docH: de.scrollHeight, vh: innerHeight,
          evOvf: ev ? ev.scrollHeight > ev.clientHeight + 1 : true,
          decOvf: dec ? dec.scrollHeight > dec.clientHeight + 1 : true,
          leak: chips.some(c => ${JSON.stringify(TRUTH_WORDS)}.some(t => (c.textContent || "").includes(t))),
          htmlLeak: /ACCEPTABLE_BASES|acceptableBases/.test(document.body.innerHTML)
        };
      })()`);
      check(`${tag} v4.11 五个依据可点、不溢出（桌面一行 / 手机两行）`,
        lay.row && lay.n === 5 && lay.labels.join("/") === BASIS_LABELS.join("/")
        && lay.chipsIn && (w > 820 ? lay.sameRow : lay.rowCount === 2) && lay.hit && !lay.rowOvf && !lay.hScroll,
        `${lay.labels.join("/")} in=${lay.chipsIn} rows=${lay.rowCount} hit=${lay.hit} rowOvf=${lay.rowOvf} hScroll=${lay.hScroll}`);
      check(`${tag} v4.11 依据行不挤走五个处置（首屏 ≥44px）`,
        lay.nActs === 5 && lay.actsIn && lay.minAct >= 44 && lay.docH <= lay.vh + 1
        && (w < 1024 || (!lay.evOvf && !lay.decOvf)),
        `minAct=${lay.minAct} docH=${lay.docH}/${lay.vh}`);
      check(`${tag} v4.11 未选依据时处置禁用；依据名不泄露精确状态/映射表`,
        lay.disabledBefore && !lay.leak && !lay.htmlLeak);
      const picked = await page.evaluate(`(() => {
        const c = document.querySelectorAll(".bay .basis-chip")[1]; c.click();
        const bay = c.closest(".bay");
        return { on: c.getAttribute("aria-pressed"), cls: c.classList.contains("on"),
          actsEnabled: [...bay.querySelectorAll(".act")].filter(a => a.dataset.a !== "ret" && a.dataset.a !== "keep").every(a => !a.disabled) };
      })()`);
      check(`${tag} v4.11 点选依据后处置可用`, picked.on === "true" && picked.cls && picked.actsEnabled);
    }

    /* 1) 处置对 + 依据错 → 蒙对；依据不改变 P/H/T */
    await freshV410(1440, 900);
    const preBasis = await page.evaluate(`(() => { const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"); return { P:s.P, H:s.H, T:s.T, price:Math.round(12*s.priceMod), id:s.queue[0].id, truth:s.queue[0].truth }; })()`);
    await batchResolve(page, { basis:["date","smell","smell"], action:["sell","keep","keep"], wait:560 });
    await page.evaluate(`(() => { const r=document.querySelector(".flow-row"); if(r) r.click(); return true; })()`); await sleep(180);
    const lucky = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"), l=(s.log||[]).find(x => x && x.action === "sell")||{};
      const out=document.querySelector(".outcome");
      return { P:s.P, H:s.H, T:s.T, log:l, out:out?out.innerText:"", badge:(document.querySelector(".oc-badge")||{}).textContent||"" };
    })()`);
    check("v4.11 处置对但依据错：界面与日志标记「蒙对」",
      lucky.badge.includes("蒙对") && /判断依据/.test(lucky.out) && /日期/.test(lucky.out) && /依据不对/.test(lucky.out) && /蒙对/.test(lucky.out)
      && lucky.log.correct === true && lucky.log.basis === "date" && lucky.log.basisLabel === "日期"
      && lucky.log.basisCorrect === false && lucky.log.guessedRight === true,
      `badge=${lucky.badge} note=${lucky.log.note}`);
    check("v4.11 依据不改变 P/H/T：处置仍按原数值结算",
      lucky.P === preBasis.P + preBasis.price && lucky.T === Math.min(100, preBasis.T + 3) && lucky.H === preBasis.H,
      `P ${preBasis.P}→${lucky.P} T ${preBasis.T}→${lucky.T}`);

    /* 2) 处置对 + 依据对 → 不标蒙对 */
    await freshV410(1440, 900);
    await batchResolve(page, { basis:["smell","smell","smell"], action:["sell","keep","keep"], wait:560 });
    await page.evaluate(`(() => { const r=document.querySelector(".flow-row"); if(r) r.click(); return true; })()`); await sleep(180);
    const right = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"), l=(s.log||[]).find(x => x && x.action === "sell")||{};
      return { badge:(document.querySelector(".oc-badge")||{}).textContent||"", out:(document.querySelector(".outcome")||{}).innerText||"", log:l };
    })()`);
    check("v4.11 处置对 + 依据对：不标蒙对且显示依据对得上",
      right.log.correct === true && right.log.basisCorrect === true && right.log.guessedRight === false
      && right.badge.includes("判断站得住") && !right.badge.includes("蒙对") && /依据对得上/.test(right.out),
      `badge=${right.badge}`);

    /* 3) 日终复盘：判断准确率 + 本日影响账单与日志逐项一致；无 Key 无 KV 不发起请求 */
    await freshV410(1440, 900);
    const reqBeforeV411 = reqsOf().length;
    await batchResolve(page, { basis:"date", action:["discard","ret","sell"], wait:650 });
    const rvV411 = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}");
      const logs=(s.log||[]).filter(x=>x.day===1);
      const wasted=logs.filter(x=>x.action==="discard").length;
      const wastedSafe=logs.filter(x=>x.action==="discard"&&x.waste).length;
      const returned=logs.filter(x=>x.action==="ret").length;
      const incidents=logs.filter(x=>Number(x.delayed)>0).length;
      const r1=v=>Math.round((Number(v)||0)*10)/10;
      const weight=r1((wasted+returned)*0.5), carbon=r1(weight*2.5);
      const answered=logs.filter(x=>typeof x.basisCorrect==="boolean");
      const bc=answered.filter(x=>x.basisCorrect).length;
      const both=answered.filter(x=>x.basisCorrect&&x.correct).length;
      const guessed=logs.filter(x=>x.guessedRight).length;
      const judge=answered.length?Math.round(both/answered.length*100):null;
      const imp=document.getElementById("dayImpact");
      const cells=imp?[...imp.querySelectorAll(".ib-grid > div b")].map(b=>b.textContent.trim()):[];
      const basisEl=document.getElementById("dayBasisReview");
      const share=document.getElementById("dayImpactShare");
      const copy=document.getElementById("dayImpactCopy");
      return {
        logs:logs.length, wasted, wastedSafe, returned, incidents, weight, carbon,
        ledgerDumped:s.ledger&&s.ledger.dumped, judge, bc, answered:answered.length, guessed,
        disposalCorrect:logs.filter(x=>x.correct).length,
        hasBill:!!imp, cells, share:share?share.textContent:"", copy:!!copy,
        note:imp?imp.querySelector(".ib-note").textContent:"",
        basisTxt:basisEl?basisEl.textContent:"",
        hScroll:document.documentElement.scrollWidth>innerWidth+1
      };
    })()`);
    const cellsOk = rvV411.cells.length === 5
      && Number(rvV411.cells[0]) === rvV411.wasted
      && Number(rvV411.cells[1]) === rvV411.returned
      && Number(rvV411.cells[2]) === rvV411.incidents
      && Number(rvV411.cells[3]) === rvV411.weight
      && Number(rvV411.cells[4]) === rvV411.carbon;
    check("v4.11 日终复盘「本日影响」数字与当日日志逐项一致",
      rvV411.hasBill && rvV411.logs === 3 && cellsOk && rvV411.wasted + rvV411.returned === rvV411.ledgerDumped
      && rvV411.weight === Math.round((rvV411.wasted + rvV411.returned) * 0.5 * 10) / 10
      && rvV411.carbon === Math.round(rvV411.weight * 2.5 * 10) / 10,
      `cells=${rvV411.cells.join("/")} expect=${[rvV411.wasted, rvV411.returned, rvV411.incidents, rvV411.weight, rvV411.carbon].join("/")}`);
    check("v4.11 本日账单写明估算假设与来源名，附可复制分享文案",
      /估算/.test(rvV411.share)
      && rvV411.share.includes("浪费 " + rvV411.wasted + " 份")
      && rvV411.share.includes("退货 " + rvV411.returned + " 份")
      && rvV411.share.includes("事故 " + rvV411.incidents + " 次")
      && rvV411.note.includes("中国食物成分表") && rvV411.note.includes("FAO") && /估算/.test(rvV411.note)
      && rvV411.copy && !rvV411.hScroll,
      `share=${/估算/.test(rvV411.share)} w=${rvV411.share.includes("浪费 " + rvV411.wasted + " 份")} r=${rvV411.share.includes("退货 " + rvV411.returned + " 份")} i=${rvV411.share.includes("事故 " + rvV411.incidents + " 次")} note=${rvV411.note.includes("中国食物成分表")}/${rvV411.note.includes("FAO")}/${/估算/.test(rvV411.note)} copy=${rvV411.copy} h=${rvV411.hScroll}`);
    check("v4.11 日终复盘显示判断准确率（处置与依据都对）、依据正确数与蒙对数",
      rvV411.basisTxt.includes(`判断准确率（处置与依据都对）${rvV411.judge}%`)
      && rvV411.basisTxt.includes(`依据正确 ${rvV411.bc}/${rvV411.answered}`)
      && rvV411.basisTxt.includes(`处置正确 ${rvV411.disposalCorrect}/${rvV411.logs}`)
      && (rvV411.guessed === 0 || rvV411.basisTxt.includes(`蒙对 ${rvV411.guessed} 件`))
      && !/NaN|undefined/.test(rvV411.basisTxt),
      rvV411.basisTxt);
    await page.evaluate(`document.getElementById("dayImpactCopy").click()`);
    await sleep(220);
    const copyState = await page.evaluate(`(() => { const b=document.getElementById("dayImpactCopy"); return b?b.textContent:""; })()`);
    check("v4.11 分享文案复制按钮可点并有反馈", /已复制|复制失败/.test(copyState), copyState);
    const netV411 = reqsOf().slice(reqBeforeV411).filter(e => {
      const u = e.params.request.url;
      if(/\/api\/ai\/status$/.test(u)) return false; /* v4.6 既有的能力探测，不依赖 Key/KV */
      return /\/api(\/|$)/.test(u) || !u.startsWith(base);
    });
    check("v4.11 无 KV 无 Key 时复盘与账单照常显示且不发任何请求", netV411.length === 0,
      `新增请求 ${netV411.length}${netV411.length ? " · " + netV411.map(e => e.params.request.url).join(" | ") : ""}`);

    /* 4) 结局：本局影响账单与日志逐项一致 + 结局复盘准确率 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}");
      const base=(s.log&&s.log[0])||{ id:"磕碰苹果", truth:"safe", intel:[], delta:{h:0,t:0,p:0}, delayed:0, agent:"x", source:"y", result:"z" };
      const mk=(day, action, waste, delayed, basisCorrect, guessedRight, correct) => Object.assign({}, base, {
        day, idx:1, action, waste, delayed, basisCorrect, guessedRight, correct,
        basis:basisCorrect?"smell":"date", basisLabel:basisCorrect?"气味":"日期", note:"测试", overnightDir:null
      });
      s.log = [
        mk(1, "discard", true, 0, false, false, false),
        mk(2, "discard", false, 0, true, false, true),
        mk(3, "ret", false, 0, true, false, true),
        mk(4, "sell", false, 1, false, true, true)
      ];
      s.day=7; s.screen="ending"; s.over=null; s.qi=0; s.outcome=null;
      localStorage.setItem("qcr_save_v3", JSON.stringify(s));
      return true;
    })()`);
    await page.send("Page.navigate", { url: base }); await sleep(750);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(900);
    const endV411 = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}");
      const logs=s.log||[];
      const wasted=logs.filter(x=>x.action==="discard").length;
      const returned=logs.filter(x=>x.action==="ret").length;
      const incidents=logs.filter(x=>Number(x.delayed)>0).length;
      const weight=Math.round((wasted+returned)*0.5*10)/10, carbon=Math.round(weight*2.5*10)/10;
      const imp=document.getElementById("runImpact");
      const cells=imp?[...imp.querySelectorAll(".ib-grid > div b")].map(b=>b.textContent.trim()):[];
      const basisEl=document.getElementById("endingBasisReview");
      const share=document.getElementById("runImpactShare");
      return { wasted, returned, incidents, weight, carbon, cells,
        hasBill:!!imp, share:share?share.textContent:"", copy:!!document.getElementById("runImpactCopy"),
        note:imp?imp.querySelector(".ib-note").textContent:"",
        basisTxt:basisEl?basisEl.textContent:"",
        hScroll:document.documentElement.scrollWidth>innerWidth+1 };
    })()`);
    check("v4.11 结局「本局影响」账单与日志逐项一致（浪费/退货/事故/重量/碳排）",
      endV411.hasBill && endV411.cells.length === 5
      && Number(endV411.cells[0]) === endV411.wasted && Number(endV411.cells[1]) === endV411.returned
      && Number(endV411.cells[2]) === endV411.incidents && Number(endV411.cells[3]) === endV411.weight
      && Number(endV411.cells[4]) === endV411.carbon
      && endV411.wasted === 2 && endV411.returned === 1 && endV411.incidents === 1
      && endV411.weight === 1.5 && endV411.carbon === 3.8,
      `cells=${endV411.cells.join("/")}`);
    check("v4.11 结局账单标注估算与来源、含分享文案，复盘显示判断准确率",
      /估算/.test(endV411.share) && endV411.share.includes("本局社会影响账单")
      && endV411.note.includes("中国食物成分表") && endV411.note.includes("FAO")
      && endV411.copy && !endV411.hScroll
      && /判断准确率（处置与依据都对）50%/.test(endV411.basisTxt)
      && endV411.basisTxt.includes("依据正确 2/4") && endV411.basisTxt.includes("蒙对 1 件"),
      endV411.basisTxt.slice(0, 70));

    /* 5) 旧存档可读：无 basisPick / 无 basis 字段的 v4.10 存档 */
    await freshV410(1440, 900);
    const oldLoaded = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}");
      delete s.basisPick;
      s.log = [{
        day:1, idx:1, id:"磕碰苹果", truth:"safe", intel:[], action:"sell", correct:true, waste:false,
        delta:{h:0,t:3,p:12}, delayed:0, note:"安全货正常流通", agent:"多酚氧化酶 · 酶促褐变",
        source:"食品化学常识", result:"卖掉了", carried:false, overnightDir:null
      }];
      localStorage.setItem("qcr_save_v3", JSON.stringify(s));
      return true;
    })()`);
    await page.send("Page.navigate", { url: base }); await sleep(750);
    await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(850);
    await enterDispose(page, 360);
    const oldGame = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}");
      return { chips:document.querySelector(".bay").querySelectorAll(".basis-chip").length, hasRow:!!document.querySelector(".basis-row"),
        basisPick:s.basisPick === null || s.basisPick === undefined, prompt:!!document.querySelector(".prompt") };
    })()`);
    await batchResolve(page, { basis:"date", action:"sell", wait:600 });
    const oldAfter = await page.evaluate(`(() => {
      const s=JSON.parse(localStorage.getItem("qcr_save_v3")||"{}"), l=(s.log||[]).filter(x => x && x.day === 1 && x.action === "sell" && x.basis).slice(-1)[0]||{};
      return { logN:(s.log||[]).length, basis:l.basis, basisCorrect:l.basisCorrect, guessedRight:l.guessedRight, out:!!document.querySelector(".outcome") };
    })()`);
    check("v4.11 旧存档可读取继续游玩，新决策正常写入依据字段",
      oldLoaded && oldGame.hasRow && oldGame.chips === 5 && oldGame.basisPick && oldGame.prompt
      && oldAfter.out && oldAfter.logN === 4 && !!oldAfter.basis && typeof oldAfter.basisCorrect === "boolean",
      `logN=${oldAfter.logN} basis=${oldAfter.basis}`);

    /* ================================================================
       v4.12 移动端排版专项：设备矩阵（无横向滚动 / ≥44px / 抽屉无溢出 / 账单可读）
    ================================================================ */
    for(const [w, h] of [[360, 640], [412, 915], [768, 1024], [844, 390]]){
      const tag = `${w}x${h}`;

      /* 首页 */
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:true });
      await page.send("Page.navigate", { url: base }); await sleep(550);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base }); await sleep(820);
      const homeV412 = await page.evaluate(`({ hScroll:document.documentElement.scrollWidth > innerWidth + 1, sw:document.documentElement.scrollWidth, iw:innerWidth })`);
      check(`${tag} v4.12 首页无横向滚动`, !homeV412.hScroll, `scrollWidth ${homeV412.sw}/${homeV412.iw}`);

      /* 对局：五处置与依据 chips 始终在视口内、≥44px、可点、不裁字 */
      await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(760);
      await enterDispose(page, 360);
      const gameV412 = await page.evaluate(`(() => {
        const R = el => { const r = el.getBoundingClientRect(); return { x:r.left, y:r.top, right:r.right, bottom:r.bottom, h:r.height }; };
        const inV = r => r.x >= -1 && r.right <= innerWidth + 1 && r.y >= -1 && r.bottom <= innerHeight + 1;
        const hit = el => { const r = el.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && (e === el || el.contains(e))); };
        const bays = [...document.querySelectorAll(".bay")].filter(b => getComputedStyle(b).display !== "none");
        const cur = bays[0] || document.querySelector(".bay");
        const acts = [...cur.querySelectorAll(".act")], chips = [...cur.querySelectorAll(".basis-chip")];
        const ar = acts.map(R), cr = chips.map(R);
        return {
          hScroll: document.documentElement.scrollWidth > innerWidth + 1,
          nActs: acts.length, actsIn: ar.every(inV), actsHit: acts.every(hit), minActH: Math.min(...ar.map(r => r.h)),
          nChips: chips.length, chipsIn: cr.every(inV), chipsHit: chips.every(hit), minChipH: Math.min(...cr.map(r => r.h)),
          chipClip: chips.some(c => c.scrollWidth > c.clientWidth + 1)
        };
      })()`);
      check(`${tag} v4.12 对局页无横向滚动且五处置 ≥44px 可点`,
        !gameV412.hScroll && gameV412.nActs === 5 && gameV412.actsIn && gameV412.actsHit && gameV412.minActH >= 44,
        `acts=${gameV412.nActs} in=${gameV412.actsIn} hit=${gameV412.actsHit} minH=${gameV412.minActH}`);
      check(`${tag} v4.12 依据 chips ≥44px 可点且不裁字`,
        gameV412.nChips === 5 && gameV412.chipsIn && gameV412.chipsHit && gameV412.minChipH >= 44 && !gameV412.chipClip,
        `chips=${gameV412.nChips} in=${gameV412.chipsIn} hit=${gameV412.chipsHit} minH=${gameV412.minChipH} clip=${gameV412.chipClip}`);

      /* AI 店长抽屉无溢出且点击区 ≥44px */
      await page.send("Page.navigate", { url: base }); await sleep(500);
      await page.evaluate(`localStorage.clear()`);
      await page.send("Page.navigate", { url: base }); await sleep(780);
      await page.evaluate(`document.getElementById("aiManagerBtn").click()`); await sleep(450);
      const drawerV412 = await page.evaluate(`(() => {
        const d = document.querySelector(".manager-page");
        const body = d ? d.querySelector(".p-body") : null;
        const small = [...(body ? body.querySelectorAll("button, input, a") : [])].filter(el => {
          const r = el.getBoundingClientRect();
          if(el.closest(".p-top") || el.closest(".p-head")) return false;
          return r.width > 0 && r.height > 0 && r.height < 44;
        }).map(el => (el.id || el.className || el.tagName) + ":" + Math.round(el.getBoundingClientRect().height));
        const overflow = d ? [...d.querySelectorAll("*")].filter(el => {
          const r = el.getBoundingClientRect();
          return el.offsetParent !== null && r.width > 0 && (r.right > innerWidth + 1 || r.left < -1);
        }).length : 1;
        return { ok:!!d, hScroll:document.documentElement.scrollWidth > innerWidth + 1,
          drawOver:d ? d.scrollWidth > d.clientWidth + 1 : true,
          bodyOver:body ? body.scrollWidth > body.clientWidth + 1 : true,
          overflow, small:small.slice(0, 3) };
      })()`);
      check(`${tag} v4.12 AI 店长抽屉无溢出且点击区 ≥44px`,
        drawerV412.ok && !drawerV412.hScroll && !drawerV412.drawOver && !drawerV412.bodyOver && drawerV412.overflow === 0 && drawerV412.small.length === 0,
        `drawOver=${drawerV412.drawOver} bodyOver=${drawerV412.bodyOver} overflow=${drawerV412.overflow} small=${drawerV412.small.join(",")}`);

      /* 设置抽屉同样不横向溢出 */
      await page.evaluate(`document.querySelector(".manager-page #pBack").click()`); await sleep(220);
      await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(380);
      const setV412 = await page.evaluate(`(() => {
        const d = document.querySelector(".ov-page");
        return { ok:!!d, hScroll:document.documentElement.scrollWidth > innerWidth + 1,
          drawOver:d ? d.scrollWidth > d.clientWidth + 1 : true,
          bodyOver:false };
      })()`);
      check(`${tag} v4.12 设置总览无溢出`,
        setV412.ok && !setV412.hScroll && !setV412.drawOver && !setV412.bodyOver,
        `drawOver=${setV412.drawOver} bodyOver=${setV412.bodyOver}`);

      /* 结局账单可读：无横向溢出、单元格不裁切、字号 ≥12、操作按钮 ≥44 */
      await enterEnding(w, h, true);
      await page.evaluate(`(() => { const el=document.getElementById("runImpact"); if(el) el.scrollIntoView({ block:"start" }); return !!el; })()`); await sleep(250);
      const billV412 = await page.evaluate(`(() => {
        const bill = document.getElementById("runImpact");
        const grid = bill ? bill.querySelector(".ib-grid") : null;
        const cells = bill ? [...bill.querySelectorAll(".ib-grid > div")] : [];
        const billR = bill ? bill.getBoundingClientRect() : null;
        const cellRects = cells.map(c => c.getBoundingClientRect());
        const gridCols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0;
        const tiny = bill ? [...bill.querySelectorAll("*")].filter(el => el.children.length === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12).length : 1;
        const copy = document.getElementById("runImpactCopy");
        const segs = [...document.querySelectorAll(".poster-seg .seg-btn")];
        return {
          hScroll: document.documentElement.scrollWidth > innerWidth + 1,
          ok: !!bill && cells.length === 5 && gridCols >= 2,
          cellClip: cells.some(c => c.scrollWidth > c.clientWidth + 1),
          cellInside: !!billR && cellRects.every(r => r.left >= billR.left - 1 && r.right <= billR.right + 1),
          billOver: bill ? bill.scrollWidth > bill.clientWidth + 1 : true,
          gridCols, tiny,
          copyH: copy ? Math.round(copy.getBoundingClientRect().height) : 0,
          segMinH: segs.length ? Math.min(...segs.map(s => s.getBoundingClientRect().height)) : 0
        };
      })()`);
      check(`${tag} v4.12 结局账单可读且无横向溢出`,
        !billV412.hScroll && billV412.ok && !billV412.cellClip && billV412.cellInside && !billV412.billOver
        && billV412.tiny === 0 && billV412.copyH >= 44 && billV412.segMinH >= 44,
        `cols=${billV412.gridCols} clip=${billV412.cellClip} inside=${billV412.cellInside} over=${billV412.billOver} tiny=${billV412.tiny} copyH=${billV412.copyH} segH=${billV412.segMinH}`);
    }

    /* v4.12 长昵称在榜单抽屉里换行，不撑破容器 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:360, height:640, deviceScaleFactor:1, mobile:true });
    await page.send("Page.navigate", { url: base }); await sleep(500);
    await page.evaluate(`(() => {
      localStorage.clear();
      const t = new Date(Date.now() + 8 * 3600 * 1000), p = v => v < 10 ? "0" + v : String(v);
      const k = t.getUTCFullYear() + "-" + p(t.getUTCMonth() + 1) + "-" + p(t.getUTCDate());
      localStorage.setItem("qcr_nick", JSON.stringify("超长昵称测试一二三四五六七八九十ABCDEFGHIJK"));
      localStorage.setItem("qcr_daily", JSON.stringify({ [k]: { key:k, correct:6, total:7, grade:"A", title:"稳", rows:["🟩🟩🟩"] } }));
      return true;
    })()`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    await page.evaluate(`document.getElementById("homeMenuBtn").click()`); await sleep(320);
    await page.evaluate(`document.getElementById("hmBoard").click()`); await sleep(900);
    const longNick = await page.evaluate(`(() => {
      const d = document.querySelector(".cm-drawer"), body = d ? d.querySelector(".mod-body") : null, name = d ? d.querySelector(".cm-name") : null;
      const rows = d ? [...d.querySelectorAll(".cm-row")] : [];
      return { ok:!!d && !!name, hScroll:document.documentElement.scrollWidth > innerWidth + 1,
        drawOver:d ? d.scrollWidth > d.clientWidth + 1 : true,
        bodyOver:body ? body.scrollWidth > body.clientWidth + 1 : true,
        nameClip:name ? name.scrollWidth > name.clientWidth + 1 : true,
        rowOver:rows.some(r => r.scrollWidth > r.clientWidth + 1),
        nameH:name ? Math.round(name.getBoundingClientRect().height) : 0 };
    })()`);
    check("360x640 v4.12 长昵称在每日榜抽屉换行且不撑破",
      longNick.ok && !longNick.hScroll && !longNick.drawOver && !longNick.bodyOver && !longNick.nameClip && !longNick.rowOver,
      `drawOver=${longNick.drawOver} bodyOver=${longNick.bodyOver} nameClip=${longNick.nameClip} rowOver=${longNick.rowOver} nameH=${longNick.nameH}`);

    /* ================================================================
       v4.12.1 对比度热修 + 桌面右栏收纳：
       三档桌面尺寸断言右栏无溢出、chips 与五处置首屏可点、无横向滚动；
       情报回执带标题可滚动，今日便条默认折叠。
    ================================================================ */
    const RIGHT_MEASURE = `(() => {
      const R = el => el.getBoundingClientRect();
      const inV = el => { const r = R(el); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; };
      const hit = el => { const r = R(el); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && (e === el || el.contains(e))); };
      const dec = document.querySelector(".decide"), ev = document.querySelector(".evidence");
      const bay = document.querySelector(".bay");
      const chips = [...bay.querySelectorAll(".basis-chip")], acts = [...bay.querySelectorAll(".act")];
      const allChips = [...document.querySelectorAll(".bay .basis-chip")], allActs = [...document.querySelectorAll(".bay .act")];
      const de = document.documentElement;
      return {
        decOvf: dec ? dec.scrollHeight > dec.clientHeight + 1 : true,
        evOvf: ev ? ev.scrollHeight > ev.clientHeight + 1 : true,
        hScroll: de.scrollWidth > innerWidth + 1,
        docOvf: de.scrollHeight > innerHeight + 1,
        nChips: chips.length, chipsIn: chips.every(inV), chipsHit: chips.every(hit),
        nActs: acts.length, actsIn: acts.every(inV), actsHit: acts.every(hit),
        allChipsIn: allChips.every(inV) && allChips.every(hit),
        allActsIn: allActs.every(inV) && allActs.every(hit),
        noticeOpen: (() => { const n = document.querySelector(".notice-fold"); return n ? n.open : null; })(),
        intelHead: !!document.querySelector(".intel-head"),
        intelList: (() => { const l = document.querySelector(".intel-list"); return l ? { ovfY: getComputedStyle(l).overflowY, maxH: getComputedStyle(l).maxHeight } : null; })()
      };
    })()`;
    for(const [w, h] of [[1536, 864], [1440, 900], [1366, 768]]){
      const tag = `${w}x${h}`;
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:false });
      await page.send("Page.navigate", { url: base }); await sleep(500);
      await page.evaluate(`localStorage.clear(); true`);
      await page.send("Page.navigate", { url: base }); await sleep(750);
      await page.evaluate(`document.getElementById("startBtn").click()`); await sleep(650);
      await enterDispose(page, 360);
      const baseM = await page.evaluate(RIGHT_MEASURE);
      await page.evaluate(`document.querySelectorAll(".basis-chip")[0].click()`); await sleep(120);
      await page.evaluate(`document.querySelector('.intel-btn[data-k="ask"]').click()`); await sleep(450);
      const intelM = await page.evaluate(RIGHT_MEASURE);
      const okLay = m => !m.decOvf && !m.evOvf && !m.hScroll && !m.docOvf
        && m.nChips === 5 && m.chipsIn && m.chipsHit && m.allChipsIn
        && m.nActs === 5 && m.actsIn && m.actsHit && m.allActsIn;
      check(`${tag} v4.12.1 右栏无溢出且 chips/五处置首屏可点（默认+情报回执）`,
        okLay(baseM) && okLay(intelM),
        `base(dec=${baseM.decOvf},chips=${baseM.chipsIn}/${baseM.chipsHit},acts=${baseM.actsIn}/${baseM.actsHit}) intel(dec=${intelM.decOvf},chips=${intelM.chipsIn}/${intelM.chipsHit},acts=${intelM.actsIn}/${intelM.actsHit})`);
      check(`${tag} v4.12.1 右栏次要信息收纳（情报回执带标题可滚动、今日便条默认折叠）`,
        baseM.noticeOpen === false && intelM.noticeOpen === false && intelM.intelHead
        && !!intelM.intelList && intelM.intelList.ovfY === "auto",
        `noticeOpen=${baseM.noticeOpen} intelHead=${intelM.intelHead} ovfY=${intelM.intelList && intelM.intelList.ovfY} maxH=${intelM.intelList && intelM.intelList.maxH}`);
    }

    /* ================================================================
       v4.23–v4.23.3 深度版 / 课堂 / 家庭 / 账本 / 大字版 / 试吃关 M6：
       最小关键 UI 路径（移动 390 与桌面 1440），不扩成全量回归矩阵。
    ================================================================ */
    const fcAnswers = {};
    QUESTIONS.forEach(q => { fcAnswers[q.itemId] = [q.basis, q.actions[0]]; });
    const seedRecord = buildLocalRecord({
      attemptId: "fcl_20261223_smoke_000001",
      anonCode: "K-SMOKE1",
      createdAt: Date.now(),
      dateKey: "2026-12-23",
      pre: { answers: fcAnswers },
      post: { answers: fcAnswers },
      feedback: { q1:5, q2:2, q3:4, q4:4, q5:1, submittedAt: Date.now() },
      gameSummary: {
        status:"ended", daysCompleted:7, judgments:23, basisAnswered:23, basisCorrect:20,
        disposalCorrect:21, bothCorrect:19, guessedRight:2, safeSeen:3, wasteSafe:1, accidents:1,
        H:10, P:20, T:30, intelUsed:2, endingId:"steady", endingTitle:"稳", grade:"A",
        endedEarly:false, durationSec:1500, wrongByType:{ safe:1, borderline:0, microbe:1, toxin:0, lethal:0 }
      }
    }, Date.now(), { m6TrialSeen:1, m6TrialWrong:1 });

    /* 1) 课堂：?lesson=1 落地 + ?lesson=result 误区地图（含 390 四列折叠） */
    await page.send("Emulation.setDeviceMetricsOverride", { width:390, height:844, deviceScaleFactor:1, mobile:true });
    await page.send("Page.navigate", { url: base + "?lesson=1" }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base + "?lesson=1" }); await sleep(850);
    const lessonLanding = await page.evaluate(`(() => ({
      ok: !!document.getElementById("fcStartBtn"),
      entry: !!document.getElementById("fcResultBtn") && !!document.getElementById("fcFamilyEntryBtn"),
      hScroll: document.documentElement.scrollWidth > innerWidth + 1
    }))()`);
    check("390x844 v4.23.3 课堂入口与家庭卡入口", lessonLanding.ok && lessonLanding.entry && !lessonLanding.hScroll, JSON.stringify(lessonLanding));
    await page.evaluate(`(() => {
      localStorage.setItem("qcr_foodclass_v1", JSON.stringify({ v:1, settings:{ className:"冒烟班", presentCount:1, deviceCount:1, testDate:"2026-12-23" }, records: ${JSON.stringify([seedRecord])} }));
      return true;
    })()`);
    await page.send("Page.navigate", { url: base + "?lesson=result" }); await sleep(950);
    const lessonResult390 = await page.evaluate(`(() => {
      const map = document.getElementById("fcMisconceptionMap");
      const table = map ? map.querySelector(".fc-mis-table") : null;
      const thead = table ? table.querySelector("thead") : null;
      const rows = table ? [...table.querySelectorAll("tbody tr")] : [];
      const cells = table ? [...table.querySelectorAll("tbody td")] : [];
      const m6 = table ? table.querySelector('tr[data-mis="M6"]') : null;
      return {
        ok: !!map && !!table && rows.length === 6,
        hScroll: document.documentElement.scrollWidth > innerWidth + 1,
        tableDisplay: table ? getComputedStyle(table).display : "",
        theadDisplay: thead ? getComputedStyle(thead).display : "",
        labeled: cells.length > 0 && cells.every(td => !!td.getAttribute("data-label")),
        m6Trial: m6 ? /试吃关/.test(m6.textContent) && /1/.test(m6.textContent) : false,
        allText: map ? map.textContent : ""
      };
    })()`);
    check("390x844 v4.23.3 课堂误区地图", lessonResult390.ok && !lessonResult390.hScroll && lessonResult390.m6Trial,
      `rows=${lessonResult390.ok} hScroll=${lessonResult390.hScroll} m6=${lessonResult390.m6Trial}`);
    check("390x844 v4.23.3 教师报告四列折叠",
      lessonResult390.tableDisplay === "block" && lessonResult390.theadDisplay === "none" && lessonResult390.labeled,
      `table=${lessonResult390.tableDisplay} thead=${lessonResult390.theadDisplay} labeled=${lessonResult390.labeled}`);
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await page.send("Page.navigate", { url: base + "?lesson=result" }); await sleep(900);
    const lessonResult1440 = await page.evaluate(`(() => {
      const map = document.getElementById("fcMisconceptionMap");
      const table = map ? map.querySelector(".fc-mis-table") : null;
      const thead = table ? table.querySelector("thead") : null;
      const side = map ? map.closest(".fc-report-cols") : null;
      const cols = side ? getComputedStyle(side).gridTemplateColumns.split(" ").filter(Boolean).length : 0;
      return {
        ok: !!map && !!table && document.documentElement.scrollWidth <= innerWidth + 1,
        tableDisplay: table ? getComputedStyle(table).display : "",
        theadDisplay: thead ? getComputedStyle(thead).display : "none",
        cols
      };
    })()`);
    check("1440x900 v4.23.3 教师报告两栏与常规表格",
      lessonResult1440.ok && lessonResult1440.tableDisplay === "table" && lessonResult1440.theadDisplay !== "none" && lessonResult1440.cols === 2,
      `table=${lessonResult1440.tableDisplay} cols=${lessonResult1440.cols}`);

    /* 2) 家庭卡：落地 → 开始 → 选依据/处置 → 下一题可点 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:390, height:844, deviceScaleFactor:1, mobile:true });
    await page.send("Page.navigate", { url: base + "?family=1" }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base + "?family=1" }); await sleep(850);
    const famLanding = await page.evaluate(`(() => ({
      ok: !!document.getElementById("fmStartBtn") && !!document.getElementById("fmPrintBtn"),
      hScroll: document.documentElement.scrollWidth > innerWidth + 1,
      text: document.body.textContent
    }))()`);
    await page.evaluate(`document.getElementById("fmStartBtn").click()`); await sleep(350);
    await page.evaluate(`(() => { const b=document.querySelector(".fm-basis-opts .fm-opt"); if(b) b.click(); return true; })()`); await sleep(120);
    await page.evaluate(`(() => { const a=document.querySelector(".fm-action-opts .fm-opt"); if(a) a.click(); return true; })()`); await sleep(150);
    const famQuiz = await page.evaluate(`(() => ({
      nBasis: document.querySelectorAll(".fm-basis-opts .fm-opt").length,
      nAction: document.querySelectorAll(".fm-action-opts .fm-opt").length,
      nextOn: !document.getElementById("fmNext").disabled,
      hScroll: document.documentElement.scrollWidth > innerWidth + 1
    }))()`);
    check("390x844 v4.23.3 家庭卡关键路径",
      famLanding.ok && /家庭版/.test(famLanding.text) && !famLanding.hScroll
      && famQuiz.nBasis === 5 && famQuiz.nAction === 5 && famQuiz.nextOn && !famQuiz.hScroll,
      `basis=${famQuiz.nBasis} action=${famQuiz.nAction} next=${famQuiz.nextOn}`);

    /* 3) 账本：空态 + 注入历史后显示 X/Y/Z */
    await page.send("Page.navigate", { url: base + "?ledger=1" }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base + "?ledger=1" }); await sleep(800);
    const ledgerEmpty = await page.evaluate(`(() => ({
      ok: !!document.getElementById("ledgerPage") && /还没有账本/.test(document.body.textContent),
      hScroll: document.documentElement.scrollWidth > innerWidth + 1
    }))()`);
    await page.evaluate(`localStorage.setItem("qcr_history", JSON.stringify([{ day:7, log:[{ id:"apple1", action:"discard", waste:true }, { id:"apple2", action:"discard", waste:true }] }])); true`);
    await page.send("Page.navigate", { url: base + "?ledger=1" }); await sleep(850);
    const ledgerData = await page.evaluate(`(() => {
      const card = document.getElementById("ledgerCard");
      return { ok: !!card, hScroll: document.documentElement.scrollWidth > innerWidth + 1,
        text: card ? card.textContent : "", hasShare: !!document.getElementById("lgShareBtn"), hasPrint: !!document.getElementById("lgPrintBtn") };
    })()`);
    check("390x844 v4.23.3 账本关键路径",
      ledgerEmpty.ok && !ledgerEmpty.hScroll && ledgerData.ok && !ledgerData.hScroll
      && ledgerData.hasShare && ledgerData.hasPrint && /2/.test(ledgerData.text) && /kg/.test(ledgerData.text),
      `empty=${ledgerEmpty.ok} has=${ledgerData.ok} share=${ledgerData.hasShare}`);

    /* 4) 大字版：首屏三主行动 → 看一袋菜 → 选择 → 揭晓；E4 账本入口 */
    await page.send("Page.navigate", { url: base + "?elder=1" }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base + "?elder=1" }); await sleep(850);
    const elderHome = await page.evaluate(`(() => {
      const btns = [...document.querySelectorAll(".el-main-actions .el-btn")];
      return { ok: !!document.getElementById("elderApp"), n: btns.length,
        minH: Math.min(...btns.map(b => b.getBoundingClientRect().height)),
        magnet: !!document.getElementById("elderMagnetBtn"),
        hScroll: document.documentElement.scrollWidth > innerWidth + 1 };
    })()`);
    await page.evaluate(`document.getElementById("elderPickBtn").click()`); await sleep(320);
    await page.evaluate(`(() => { const b=document.querySelector('.el-options .el-option[data-b="touch"]'); if(b) b.click(); return true; })()`); await sleep(250);
    await page.evaluate(`(() => { const a=document.querySelector('.el-options .el-option[data-a="discard"]'); if(a) a.click(); return true; })()`); await sleep(320);
    const elderReveal = await page.evaluate(`(() => ({
      ok: !!document.getElementById("elderAgainBtn"),
      text: document.getElementById("elderApp") ? document.getElementById("elderApp").textContent : "",
      hScroll: document.documentElement.scrollWidth > innerWidth + 1,
      trialDone: localStorage.getItem("qcr_trial_done") || ""
    }))()`);
    const elderTrial = (() => { try { return JSON.parse(elderReveal.trialDone); } catch(e){ return null; } })();
    check("390x844 v4.23.3 大字版关键路径",
      elderHome.ok && elderHome.n === 3 && elderHome.minH >= 56 && elderHome.magnet && !elderHome.hScroll
      && elderReveal.ok && !elderReveal.hScroll && /站得住|不太准/.test(elderReveal.text)
      && !!elderTrial && elderTrial.action === "discard" && elderTrial.wrong === 1,
      `n=${elderHome.n} minH=${elderHome.minH} reveal=${elderReveal.ok} record=${elderReveal.trialDone}`);

    /* 5) 试吃关：记录当次选择并显示已记录提示（旧档 "1" 仍可读） */
    await page.send("Page.navigate", { url: base }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    await page.evaluate(`document.getElementById("trialBtn").click()`); await sleep(350);
    await page.evaluate(`(() => { const b=document.querySelector('.trial-bchip[data-b="touch"]'); if(b) b.click(); return true; })()`); await sleep(220);
    await page.evaluate(`(() => { const a=document.querySelector('.trial-act[data-a="discard"]'); if(a) a.click(); return true; })()`); await sleep(320);
    const trialReveal = await page.evaluate(`(() => {
      const note = document.getElementById("trialRecordNote");
      const done = localStorage.getItem("qcr_trial_done") || "";
      return { ok: !!note && /已记录本次判断/.test(note.textContent) && /误扔/.test(note.textContent),
        done, hScroll: document.documentElement.scrollWidth > innerWidth + 1,
        depth: !!document.querySelector(".depth-panel") };
    })()`);
    const trialRec = (() => { try { return JSON.parse(trialReveal.done); } catch(e){ return null; } })();
    check("390x844 v4.23.3 试吃关 M6 记录",
      trialReveal.ok && !trialReveal.hScroll && trialReveal.depth
      && !!trialRec && trialRec.done === true && trialRec.basis === "touch"
      && trialRec.action === "discard" && trialRec.wrong === 1,
      `record=${trialReveal.done}`);
    await page.evaluate(`localStorage.setItem("qcr_trial_done", "1"); true`);
    await page.send("Page.navigate", { url: base }); await sleep(800);
    const legacyTrial = await page.evaluate(`(() => ({ trialBtn: !!document.getElementById("trialBtn"), text: document.body.textContent }))()`);
    check("390x844 v4.23.3 试吃关旧档 \"1\" 可读",
      legacyTrial.trialBtn && /试吃/.test(legacyTrial.text));

    /* ================================================================
       v4.24 30 秒复核台：首页入口 / 三场景 / 气味不确定 / 打印根 / 375 / 隔离
    ================================================================ */
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await page.send("Page.navigate", { url: base }); await sleep(500);
    await page.evaluate(`localStorage.clear(); true`);
    await page.send("Page.navigate", { url: base }); await sleep(900);
    const rescueHome = await page.evaluate(`(() => {
      const b = document.getElementById("railRescue");
      const menu = !!document.getElementById("homeMenuBtn");
      return { ok: !!b, text: b ? b.textContent : "", tag: b ? b.tagName : "", hScroll: document.documentElement.scrollWidth > innerWidth + 1, menu };
    })()`);
    check("1440x900 v4.24 首页复核入口", rescueHome.ok && rescueHome.tag === "BUTTON" && /30 秒复核/.test(rescueHome.text) && /别扔错别吃错/.test(rescueHome.text) && /AI 只做观察，规则来判定/.test(rescueHome.text) && !rescueHome.hScroll, rescueHome.text.trim().slice(0, 40));
    await page.evaluate(`(() => { localStorage.setItem("qcr_foodclass_v1", JSON.stringify({ v:1, records:[] })); localStorage.setItem("qcr_save_v3", JSON.stringify({ sentinel:true })); document.getElementById("railRescue").click(); return true; })()`);
    await sleep(900);
    const rescuePage = await page.evaluate(`(() => {
      const page = document.querySelector(".rs-page");
      const scenes = [...document.querySelectorAll("[data-rs-scenario]")];
      const badge = document.querySelector(".rs-badge");
      const source = document.getElementById("rescueSource");
      const card = document.querySelector("#rescueResult .rs-card");
      const printRoot = document.getElementById("rescuePrintSheet");
      const live = document.getElementById("rescueLive");
      return {
        url: location.search, page: !!page, nScenes: scenes.length, badge: badge ? badge.textContent : "",
        source: source ? source.textContent : "", card: card ? card.textContent : "",
        printRoot: !!printRoot, printClass: printRoot ? printRoot.className : "",
        printCards: printRoot ? printRoot.querySelectorAll(".rs-card").length : 0,
        live: !!live && live.getAttribute("aria-live") === "polite",
        obs: (document.getElementById("rescueObservation") || {}).textContent || "",
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("1440x900 v4.24 复核台三场景", rescuePage.page && rescuePage.url.includes("rescue=1") && rescuePage.nScenes === 3 && rescuePage.badge === "本地演示 · 预置 AI 观察文本，未调用大模型" && /表面覆盖一层均匀白色粉末/.test(rescuePage.obs) && /可以吃/.test(rescuePage.card) && /R-05/.test(rescuePage.card), `scenes=${rescuePage.nScenes}`);
    check("1440x900 v4.24 打印根", rescuePage.printRoot && rescuePage.printClass.includes("rescue-print-sheet") && rescuePage.printCards === 1 && rescuePage.live, `printCards=${rescuePage.printCards}`);

    /* 木耳久泡 → discard / R-02；巧克力 smell 不确定 → unknown */
    await page.evaluate(`document.querySelector('[data-rs-scenario="woodear"]').click()`); await sleep(450);
    const woodCard = await page.evaluate(`(() => ({
      card: (document.querySelector("#rescueResult .rs-card") || {}).textContent || "",
      note: document.body.textContent.includes("闻着没异味不代表安全")
    }))()`);
    check("1440x900 v4.24 木耳久泡 → discard / R-02", /直接丢弃/.test(woodCard.card) && /R-02/.test(woodCard.card) && /米酵菌酸/.test(woodCard.card) && woodCard.note);
    await page.evaluate(`document.querySelector('[data-rs-scenario="white_chocolate"]').click()`); await sleep(400);
    const chocNone = await page.evaluate(`(() => ({
      card: (document.querySelector("#rescueResult .rs-card") || {}).textContent || ""
    }))()`);
    await page.evaluate(`(() => { const r=document.querySelector('input[name="rsSmell"][value="不确定"]'); r.click(); document.getElementById("rescueRejudge").click(); return true; })()`); await sleep(300);
    const chocUnknown = await page.evaluate(`(() => ({
      card: (document.querySelector("#rescueResult .rs-card") || {}).textContent || "",
      live: (document.getElementById("rescueLive") || {}).textContent || "",
      stored: localStorage.getItem("qcr_rescue_v1") || "",
      keys: Object.keys(localStorage).sort(),
      fc: localStorage.getItem("qcr_foodclass_v1"),
      save: localStorage.getItem("qcr_save_v3")
    }))()`);
    check("1440x900 v4.24 复核台气味不确定", /可以吃/.test(chocNone.card) && /先别下结论/.test(chocUnknown.card) && /R-03/.test(chocUnknown.card), `none=${/可以吃/.test(chocNone.card)} unknown=${/先别下结论/.test(chocUnknown.card)}`);
    check("1440x900 v4.24 存储隔离",
      chocUnknown.keys.includes("qcr_rescue_v1") && chocUnknown.keys.includes("qcr_foodclass_v1") && chocUnknown.keys.includes("qcr_save_v3")
      && chocUnknown.fc === JSON.stringify({ v:1, records:[] })
      && chocUnknown.save === JSON.stringify({ sentinel:true })
      && !/apiKey|data:image|photoDataUrl/.test(chocUnknown.stored),
      `keys=${chocUnknown.keys.join(",")}`);

    /* 打印媒体下只显示打印根一张卡 */
    await page.send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(180);
    const printView = await page.evaluate(`(() => {
      const sheet = document.getElementById("rescuePrintSheet");
      const top = document.querySelector(".rs-top");
      const wrap = document.querySelector(".rs-wrap");
      const btns = sheet ? sheet.querySelector(".rs-card-btns") : null;
      return {
        sheetDisplay: sheet ? getComputedStyle(sheet).display : "",
        topDisplay: top ? getComputedStyle(top).display : "",
        wrapDisplay: wrap ? getComputedStyle(wrap).display : "",
        btnDisplay: btns ? getComputedStyle(btns).display : "none",
        sheetCards: sheet ? sheet.querySelectorAll(".rs-card").length : 0
      };
    })()`);
    check("1440x900 v4.24 打印只输出一张卡", printView.sheetDisplay !== "none" && printView.topDisplay === "none" && printView.wrapDisplay === "none" && printView.btnDisplay === "none" && printView.sheetCards === 1, JSON.stringify(printView));
    await page.send("Emulation.setEmulatedMedia", { media: "" }); await sleep(120);

    /* 复制不含 Key；自定义图默认不确定 */
    await page.evaluate(`(() => {
      const d = document.querySelector(".rs-byok-details"); if(d) d.open = true;
      const k = document.getElementById("rsKey"); k.value = "sk-test-secret-key"; k.dispatchEvent(new Event("input", { bubbles:true }));
      document.getElementById("rescueCopy").click(); return true;
    })()`); await sleep(250);
    const copyInfo = await page.evaluate(`(() => ({ text: window.__lastRescueCopy || "", live: (document.getElementById("rescueLive") || {}).textContent || "" }))()`);
    check("1440x900 v4.24 复制不含 Key", copyInfo.text.length > 30 && !copyInfo.text.includes("sk-test-secret-key") && /来源：/.test(copyInfo.text) && /已复制/.test(copyInfo.live));
    await page.evaluate(`(() => {
      const f = new File([new Uint8Array([137,80,78,71,13,10,26,10])], "custom.png", { type:"image/png" });
      const dt = new DataTransfer(); dt.items.add(f);
      const input = document.getElementById("rsPhoto"); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles:true }));
      return true;
    })()`); await sleep(500);
    const customState = await page.evaluate(`(() => {
      const smell = document.querySelector('input[name="rsSmell"]:checked');
      const soak = document.querySelector('input[name="rsSoak"]:checked');
      return {
        smell: smell ? smell.value : "", soak: soak ? soak.value : "",
        card: (document.querySelector("#rescueResult .rs-card") || {}).textContent || "",
        source: (document.getElementById("rescueSource") || {}).textContent || "",
        hasPreview: !!document.querySelector(".rs-photo-preview"),
        stored: localStorage.getItem("qcr_rescue_v1") || ""
      };
    })()`);
    check("1440x900 v4.24 自定义图默认不确定", customState.smell === "不确定" && customState.soak === "不确定" && /先别下结论/.test(customState.card) && /R-03/.test(customState.card) && customState.hasPreview && !/data:image/.test(customState.stored), `smell=${customState.smell} soak=${customState.soak}`);
    check("1440x900 v4.24 键盘可达与 aria-live", await page.evaluate(`(() => {
      const home = document.getElementById("rescueHome"), re = document.getElementById("rescueRejudge");
      return !!home && home.tabIndex >= 0 && !!re && re.tabIndex >= 0
        && !!document.querySelector('[aria-live="polite"]')
        && !!document.querySelector(".rs-checks input[type=checkbox]")
        && !!document.querySelector('input[name="rsSmell"]');
    })()`));

    /* 375px 无横向滚动 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:375, height:812, deviceScaleFactor:1, mobile:true });
    await page.send("Page.navigate", { url: base }); await sleep(850);
    const mHome = await page.evaluate(`(() => ({ ok: !!document.getElementById("railRescue"), h: document.documentElement.scrollWidth > innerWidth + 1 }))()`);
    await page.send("Page.navigate", { url: base + "?rescue=1" }); await sleep(850);
    const mRescue = await page.evaluate(`(() => ({ ok: !!document.querySelector(".rs-page"), h: document.documentElement.scrollWidth > innerWidth + 1, card: !!document.querySelector(".rs-card") }))()`);
    check("375x812 v4.24 375 无横向滚动", mHome.ok && !mHome.h && mRescue.ok && !mRescue.h && mRescue.card, `homeH=${mHome.h} rescueH=${mRescue.h}`);

    const errors = page.events.filter(e =>
      e.method === "Runtime.exceptionThrown" ||
      (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")
    );
    check("控制台 0 错误", errors.length === 0, errors.length ? JSON.stringify(errors[0]).slice(0, 200) : "");
  } finally {
    page.close();
    proc.kill("SIGKILL");
    server.close();
    if(!process.argv.includes("--keep")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }); } catch(_e) { /* 临时目录清不掉不影响结果 */ } }
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
}

main().catch(e => { console.error("冒烟测试异常：", e.message); process.exit(1); });
