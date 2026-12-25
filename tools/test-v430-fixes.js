/* v4.30 发布后修复回归：首页版式 / 日终复盘对比度 / 打印与 PDF /
   真实浏览器货品图可见性（另见 test-item-art.js）。
   用法：npm run build && node tools/test-v430-fixes.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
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
  const port = 10030 + Math.floor(Math.random() * 60);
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

function pdfInfo(file){
  const buf = fs.readFileSync(file);
  const latin = buf.toString("latin1");
  const pages = (latin.match(/\/Type\s*\/Page\b/g) || []).length;
  const size = /MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/.exec(latin);
  const txt = spawnSync("pdftotext", ["-layout", file, "-"], { encoding:"utf8" });
  return {
    bytes: buf.length,
    pages,
    width: size ? Math.round(parseFloat(size[1])) : 0,
    height: size ? Math.round(parseFloat(size[2])) : 0,
    text: txt.status === 0 ? txt.stdout : null
  };
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v430-fixes-"));
  const pdfDir = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v430-pdf-"));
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
    await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:w < 700 ? 2 : 1, mobile:w < 700 });
    await sleep(200);
  };
  const nav = async url => { await page.send("Page.navigate", { url }); await sleep(700); };
  const printMedia = async on => { await page.send("Emulation.setEmulatedMedia", { media: on ? "print" : "" }); await sleep(220); };
  const makePdf = async (name, opts = {}) => {
    const r = await page.send("Page.printToPDF", Object.assign({ printBackground:false, preferCSSPageSize:true }, opts));
    const file = path.join(pdfDir, name + ".pdf");
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    return pdfInfo(file);
  };
  const noOverflow = () => page.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`);

  try{
    await width(1440, 1000);
    await nav(base);
    await page.evaluate(`localStorage.clear(); true`);
    await nav(base);
    await waitFor(`!!document.getElementById("startBtn")`);

    /* ================================================================
       1) 首页版式：三摊标题 / 六入口横铺 / 卡片高度
    ================================================================ */
    const home1440 = await page.evaluate(`(() => {
      const cards = [...document.querySelectorAll(".cards > .card")];
      const kick = cards.map(c => { const k=c.querySelector(".kicker"); return { txt:(k||{}).textContent||"", fs:k?parseFloat(getComputedStyle(k).fontSize):0 }; });
      const rail = [...document.querySelectorAll(".home-rail .rail-item")];
      const rects = rail.map(e => { const r=e.getBoundingClientRect(); return { x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height) }; });
      const head = document.querySelector(".home-more-fold .more-head");
      return {
        vw:innerWidth, cards:cards.map(c => { const r=c.getBoundingClientRect(); return { w:Math.round(r.width), h:Math.round(r.height) }; }),
        kick, railN:rail.length, rects,
        sameRow: rects.every(r => Math.abs(r.y - rects[0].y) <= 2),
        equalW: rects.every(r => Math.abs(r.w - rects[0].w) <= 2),
        minH: Math.min(...rects.map(r => r.h)),
        oldBar: !!document.querySelector(".more-bar"),
        headVisible: !!(head && getComputedStyle(head).display !== "none" && head.getBoundingClientRect().height > 0),
        allVisible: rects.every(r => r.w > 0 && r.h > 0),
        overflow: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("首页：三个铺子标题字号加大（≥18px）",
      home1440.kick.length === 3 && home1440.kick.every(k => k.fs >= 18) && /急诊摊/.test(home1440.kick[0].txt) && /主摊/.test(home1440.kick[1].txt) && /公益摊/.test(home1440.kick[2].txt),
      JSON.stringify(home1440.kick));
    check("首页：底部六个玩法入口直接一行横铺、等宽卡片、无旧折叠条",
      home1440.railN === 6 && home1440.allVisible && home1440.sameRow && home1440.equalW && home1440.minH >= 100
      && !home1440.oldBar && home1440.headVisible && !home1440.overflow,
      JSON.stringify({ n:home1440.railN, sameRow:home1440.sameRow, equalW:home1440.equalW, minH:home1440.minH, oldBar:home1440.oldBar, head:home1440.headVisible }));
    check("首页：三个主卡片仍为卡片比例（高度 ≥ 380px）",
      home1440.cards.length === 3 && home1440.cards.every(c => c.h >= 380 && c.h >= c.w * 0.75),
      JSON.stringify(home1440.cards));

    await width(390, 844);
    await nav(base);
    const home390 = await page.evaluate(`(() => {
      const rail = [...document.querySelectorAll(".home-rail .rail-item")];
      const rects = rail.map(e => { const r=e.getBoundingClientRect(); return { x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height) }; });
      return {
        n:rects.length, rects,
        equalW: rects.every(r => Math.abs(r.w - rects[0].w) <= 2),
        rows: new Set(rects.map(r => r.y)).size,
        minH: Math.min(...rects.map(r => r.h)),
        overflow: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("首页 390：六入口为等宽 2 列网格（3 行、无通栏细条、无横向溢出）",
      home390.n === 6 && home390.equalW && home390.rows === 3 && home390.minH >= 96 && !home390.overflow,
      JSON.stringify(home390));
    await width(1440, 1000);

    /* ================================================================
       2) 日终复盘：纸底高对比（尤其底部 AI 判断行）
    ================================================================ */
    await nav(base);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`document.querySelectorAll(".bay").length >= 3`);
    await sleep(450);
    await page.evaluate(`(() => {
      if(!document.querySelector(".act-grid")){
        [...document.querySelectorAll(".inspect-btn")].forEach(b => b.click());
        const start = document.getElementById("startDisposeBtn");
        if(start && !start.disabled) start.click();
      }
      return true;
    })()`);
    await sleep(450);
    await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      bays.forEach(bay => {
        const chip = bay.querySelector(".basis-chip"); if(chip) chip.click();
        const act = bay.querySelector('.act[data-a="sell"]') || bay.querySelector(".act:not([disabled])");
        if(act && !act.disabled) act.click();
      });
      const btn = document.getElementById("confirmBatchBtn");
      if(btn && !btn.disabled) btn.click();
      return true;
    })()`);
    await waitFor(`!!document.getElementById("dayReview")`);
    await sleep(900);
    await page.evaluate(`(() => { const f=document.getElementById("dayReviewFold"); if(f) f.open=true; return true; })()`);
    await sleep(350);
    const contrast = await page.evaluate(`(() => {
      const parse = s => {
        const m = String(s).match(/rgba?\\(([^)]+)\\)/);
        if(!m) return null;
        const p = m[1].split(/[,\\s/]+/).map(Number);
        return { r:p[0], g:p[1], b:p[2], a:p.length > 3 ? p[3] : 1 };
      };
      const lum = c => {
        const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
      };
      const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
      const bgOf = el => {
        const layers = [];
        let n = el;
        while(n && n.nodeType === 1){
          const p = parse(getComputedStyle(n).backgroundColor);
          if(p && p.a > 0) layers.push(p);
          if(p && p.a >= 1) break;
          n = n.parentElement;
        }
        let rgb = { r:255, g:255, b:255 };
        for(let i = layers.length - 1; i >= 0; i--){
          const l = layers[i];
          rgb = { r:l.r * l.a + rgb.r * (1 - l.a), g:l.g * l.a + rgb.g * (1 - l.a), b:l.b * l.a + rgb.b * (1 - l.a) };
        }
        return rgb;
      };
      const root = document.querySelector("#dayReviewFold .ledger-review");
      const leaves = [...root.querySelectorAll("*")].filter(el => {
        if(el.children.length) return false;
        const t = (el.textContent || "").trim();
        if(!t) return false;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
      });
      const rows = leaves.map(el => {
        const cs = getComputedStyle(el);
        const fg = parse(cs.color) || { r:0, g:0, b:0, a:1 };
        const bg = bgOf(el);
        const blended = { r:fg.r * fg.a + bg.r * (1 - fg.a), g:fg.g * fg.a + bg.g * (1 - fg.a), b:fg.b * fg.a + bg.b * (1 - fg.a) };
        return { cls:el.className || el.tagName, txt:(el.textContent || "").trim().slice(0, 30), color:cs.color, ratio:ratio(blended, bg) };
      });
      rows.sort((a, b) => a.ratio - b.ratio);
      return { n:rows.length, min:rows[0] ? rows[0].ratio : 0, worst:rows.slice(0, 5) };
    })()`);
    check("日终复盘：全部文字对比度 ≥ 4.5:1（含底部 AI 判断行与影响账单）",
      contrast.n >= 15 && contrast.min >= 4.5,
      `n=${contrast.n} min=${contrast.min.toFixed(2)} · ${JSON.stringify(contrast.worst.slice(0, 3))}`);

    /* ================================================================
       3) 打印：异步就绪、冰箱贴/大字版/家庭卡/教师报告/账本
    ================================================================ */
    await nav(base + "?elder=1&magnet=1");
    await waitFor(`!!document.getElementById("elderMagnetSheet")`);
    await page.evaluate(`window.__printCalls = 0; window.print = function(){ window.__printCalls += 1; }; true`);
    await page.evaluate(`document.getElementById("elderMagnetPrint").click(); true`);
    await sleep(1100);
    check("打印：冰箱贴按钮等待字体/下一帧后只触发一次 window.print", await page.evaluate(`window.__printCalls === 1`), await page.evaluate(`String(window.__printCalls)`));

    await printMedia(true);
    const magnetPrint = await page.evaluate(`(() => {
      const s = document.getElementById("elderMagnetSheet");
      const tool = document.querySelector(".el-magnet-tool");
      const r = s ? s.getBoundingClientRect() : null;
      return {
        sheet: !!s, toolHidden: tool ? getComputedStyle(tool).display === "none" : false,
        display: s ? getComputedStyle(s).display : "", overflow: s ? getComputedStyle(s).overflow : "",
        w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
        clipped: s ? s.scrollHeight > s.clientHeight + 2 : true,
        tail: /不是医疗建议/.test((s && s.textContent) || "")
      };
    })()`);
    check("打印预览：冰箱贴 A5 单页完整可见、工具条隐藏、无裁切",
      magnetPrint.sheet && magnetPrint.toolHidden && magnetPrint.display !== "none" && magnetPrint.overflow !== "hidden"
      && Math.abs(magnetPrint.w - 559) <= 6 && magnetPrint.h >= 785 && magnetPrint.h <= 805 && !magnetPrint.clipped && magnetPrint.tail,
      JSON.stringify(magnetPrint));
    const pdfMagnet = await makePdf("magnet");
    const magnetTextOk = !pdfMagnet.text || (/给长辈的冰箱贴/.test(pdfMagnet.text) && /发霉的花生/.test(pdfMagnet.text) && /不是医疗建议/.test(pdfMagnet.text));
    check("导出 PDF：冰箱贴 1 页 A5，全文完整",
      pdfMagnet.bytes > 20000 && pdfMagnet.pages === 1 && Math.abs(pdfMagnet.width - 420) <= 2 && Math.abs(pdfMagnet.height - 595) <= 2 && magnetTextOk,
      `bytes=${pdfMagnet.bytes} pages=${pdfMagnet.pages} size=${pdfMagnet.width}x${pdfMagnet.height} text=${pdfMagnet.text === null ? "skip" : magnetTextOk}`);
    await printMedia(false);

    await nav(base + "?elder=1");
    await waitFor(`!!document.querySelector(".el-title")`);
    await printMedia(true);
    const elderPrint = await page.evaluate(`(() => {
      const t = document.querySelector(".el-title");
      const main = document.querySelector(".el-main");
      const r = t ? t.getBoundingClientRect() : null;
      return { title:t ? t.textContent : "", visible:!!(t && r.width > 0 && r.height > 0 && getComputedStyle(t).display !== "none"), mainH: main ? Math.round(main.getBoundingClientRect().height) : 0 };
    })()`);
    check("打印预览：大字版不再整页空白（标题与主内容可见）",
      /慢慢看/.test(elderPrint.title) && elderPrint.visible && elderPrint.mainH > 100, JSON.stringify(elderPrint));
    await printMedia(false);

    await nav(base + "?family=print");
    await waitFor(`document.querySelectorAll(".a5-sheet").length === 2`);
    await printMedia(true);
    const familyPrint = await page.evaluate(`(() => {
      const sheets = [...document.querySelectorAll(".a5-sheet")];
      return {
        n: sheets.length,
        h: sheets.map(s => Math.round(s.getBoundingClientRect().height)),
        clipped: sheets.filter(s => s.scrollHeight > s.clientHeight + 2).length,
        toolHidden: (() => { const t=document.querySelector(".fm-print-toolbar"); return t ? getComputedStyle(t).display === "none" : false; })()
      };
    })()`);
    const pdfFamily = await makePdf("family");
    const familyTextOk = !pdfFamily.text || (/带回家，一起判三样/.test(pdfFamily.text) && /参考答案/.test(pdfFamily.text));
    check("导出 PDF：家庭卡 2 页 A5，正反面完整不裁切",
      familyPrint.n === 2 && familyPrint.h.every(h => Math.abs(h - 794) <= 6) && familyPrint.clipped === 0 && familyPrint.toolHidden
      && pdfFamily.bytes > 30000 && pdfFamily.pages === 2 && Math.abs(pdfFamily.width - 420) <= 2 && Math.abs(pdfFamily.height - 595) <= 2 && familyTextOk,
      `pages=${pdfFamily.pages} h=${familyPrint.h.join("/")} clipped=${familyPrint.clipped} text=${pdfFamily.text === null ? "skip" : familyTextOk}`);
    await printMedia(false);

    await nav(base + "?lesson=result");
    await waitFor(`!!document.getElementById("fcReport")`);
    await printMedia(true);
    const reportPrint = await page.evaluate(`(() => {
      const r = document.getElementById("fcReport");
      const box = r ? r.getBoundingClientRect() : null;
      return { visible:!!(r && box.width > 0 && box.height > 0 && getComputedStyle(r).display !== "none"), clipped: r ? r.scrollWidth > r.clientWidth + 2 : true };
    })()`);
    const pdfReport = await makePdf("report");
    const reportTextOk = !pdfReport.text || (/食品安全课前后测课堂报告/.test(pdfReport.text) && /课堂信息/.test(pdfReport.text));
    check("导出 PDF：教师报告 A4 纵向完整可见",
      reportPrint.visible && !reportPrint.clipped && pdfReport.bytes > 30000 && pdfReport.pages >= 1
      && Math.abs(pdfReport.width - 595) <= 2 && Math.abs(pdfReport.height - 842) <= 2 && reportTextOk,
      `pages=${pdfReport.pages} size=${pdfReport.width}x${pdfReport.height} bytes=${pdfReport.bytes} text=${pdfReport.text === null ? "skip" : reportTextOk}`);
    await printMedia(false);

    await nav(base);
    await page.evaluate(`localStorage.setItem("qcr_history", ${JSON.stringify(JSON.stringify([
      { id:"v430fix", day:7, ending:"稳", grade:"A", ts:Date.now(), log:[{ action:"discard", waste:true, id:"磕碰苹果" }] }
    ]))}); true`);
    await nav(base + "?ledger=1");
    await waitFor(`!!document.getElementById("ledgerPrintSheet")`);
    await printMedia(true);
    const ledgerPrint = await page.evaluate(`(() => {
      const s = document.getElementById("ledgerPrintSheet");
      const wrap = document.querySelector(".lg-wrap");
      const r = s ? s.getBoundingClientRect() : null;
      return { sheet:!!s, wrapHidden: wrap ? getComputedStyle(wrap).display === "none" : false, h: r ? Math.round(r.height) : 0, clipped: s ? s.scrollHeight > s.clientHeight + 2 : true };
    })()`);
    const pdfLedger = await makePdf("ledger");
    const ledgerTextOk = !pdfLedger.text || (/家庭反浪费账本/.test(pdfLedger.text) && /还能吃的菜，别急着扔/.test(pdfLedger.text));
    check("导出 PDF：账本 A5 单页完整可见",
      ledgerPrint.sheet && ledgerPrint.wrapHidden && Math.abs(ledgerPrint.h - 794) <= 6 && !ledgerPrint.clipped
      && pdfLedger.bytes > 20000 && pdfLedger.pages === 1 && Math.abs(pdfLedger.width - 420) <= 2 && Math.abs(pdfLedger.height - 595) <= 2 && ledgerTextOk,
      `pages=${pdfLedger.pages} h=${ledgerPrint.h} bytes=${pdfLedger.bytes} text=${pdfLedger.text === null ? "skip" : ledgerTextOk}`);
    await printMedia(false);
  }catch(e){
    console.log("修复回归异常：", e && e.stack || e);
    check("修复回归运行未抛异常", false, String(e && e.message || e));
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
