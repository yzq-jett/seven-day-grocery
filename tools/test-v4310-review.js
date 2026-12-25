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
       1) 1440 三栏（原型 A：372px / 1fr / 384px，gap 14）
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
      const flowRows = [...document.querySelectorAll(".ledger-flow-sheet .flow-row")];
      const resultRect = R(q("#resultCardBtn"));
      const atlasActions = q(".atlas-sheet .atlas-actions"), atlasRect = R(q(".atlas-sheet"));
      const impact = q("#dayImpact"), impactHead = impact ? impact.querySelector(".ib-head") : null;
      return {
        rects:{ flow:R(flow), mid:R(mid), atlas:R(atlas) },
        vis:{ flow:vis(flow), mid:vis(mid), atlas:vis(atlas), blocks:blocks.map(vis) },
        blockTops:tops,
        ordered:blocks.every(Boolean) && tops.every((t, i) => i === 0 || t > tops[i - 1]),
        folds:document.querySelectorAll(".ledger-fold, #nightNarrativeFold, #dayReviewFold").length,
        middleScroll:scroll ? getComputedStyle(scroll).overflowY : "",
        midGap:scroll ? getComputedStyle(scroll).rowGap : "",
        knowRows:document.querySelectorAll("#dayKnowledge .know-list li").length,
        knowCard:!!q("#dayKnowledge.rv-card.know-card"),
        rvCards:document.querySelectorAll(".ledger-mid-sheet .rv-card").length,
        flowRows:flowRows.length,
        flowFixed:flowRows.every(r => {
          const d = r.querySelector(".flow-desc"), m = r.querySelector(".flow-meta");
          return vis(d) && vis(m) && !!r.querySelector(".oc-badge");
        }),
        oldFlowFold:document.querySelectorAll(".ledger-flow-sheet .flow-detail, .ledger-flow-sheet .flow-caret").length,
        flowBrief:!!q(".ledger-flow-sheet .flow-brief") && vis(q(".ledger-flow-sheet .flow-brief")),
        flowNote:!!q(".ledger-flow-sheet .sheet-note") && /结论直接可见/.test(q(".ledger-flow-sheet .sheet-note").textContent || ""),
        srcLink:!!q("#daySourcesBtn") && q("#daySourcesBtn").getAttribute("href") === "#dayKnowledge",
        midHead:!!q(".ledger-mid-sheet > .sheet-head") && /今晚这一摊/.test((q(".ledger-mid-sheet > .sheet-head") || {}).textContent || ""),
        impactTag:!!(impactHead && impactHead.querySelector(".m-tag") && /影响账单/.test(impactHead.querySelector(".m-tag").textContent || "")),
        impactNoteVisible:!!q("#dayImpact .ib-note") && vis(q("#dayImpact .ib-note")) && !q("#dayImpact .ib-more"),
        atlasCells:document.querySelectorAll(".atlas-sheet .atlas-cell").length,
        atlasLocked:document.querySelectorAll(".atlas-sheet .atlas-cell.locked").length,
        atlasLockSvg:document.querySelectorAll(".atlas-sheet .atlas-cell.locked svg").length,
        resultBtn:!!q("#resultCardBtn") && resultRect && resultRect.w > 0 && resultRect.w < 240,
        hasPrint:!!q("#printLedgerBtn") && vis(q("#printLedgerBtn")),
        hasTomorrow:!!q(".tomorrow") && vis(q(".tomorrow")),
        actionsBottomGap:atlasActions && atlasRect ? Math.round(atlasRect.bottom - R(atlasActions).bottom) : 999,
        quoteAfterActions:!!(q(".atlas-sheet .night-quote") && atlasActions && R(q(".atlas-sheet .night-quote")).y >= R(atlasActions).bottom - 2),
        resultRect, quoteRect:R(q(".atlas-sheet .night-quote")), actionsRect:atlasActions ? R(atlasActions) : null,
        hScroll:document.documentElement.scrollWidth > innerWidth + 1 || (page ? page.scrollWidth > page.clientWidth + 1 : true),
        midClip:mid ? mid.scrollWidth > mid.clientWidth + 1 : true
      };
    })()`);
    const sameRow = Math.abs(desk.rects.flow.y - desk.rects.mid.y) <= 2 && Math.abs(desk.rects.mid.y - desk.rects.atlas.y) <= 2;
    const colsOrder = desk.rects.flow.right <= desk.rects.mid.x + 1 && desk.rects.mid.right <= desk.rects.atlas.x + 1;
    const gapL = desk.rects.mid.x - desk.rects.flow.right, gapR = desk.rects.atlas.x - desk.rects.mid.right;
    check("v4.31.1 1440 三栏按原型比例：372px / 1fr / 384px，gap 14，左流水 / 中复盘 / 右图鉴",
      sameRow && colsOrder && Math.abs(desk.rects.flow.w - 372) <= 2 && Math.abs(desk.rects.atlas.w - 384) <= 2
      && Math.abs(gapL - 14) <= 1 && Math.abs(gapR - 14) <= 1 && desk.vis.flow && desk.vis.mid && desk.vis.atlas && !desk.hScroll && !desk.midClip,
      `flow=${desk.rects.flow.w} mid=${desk.rects.mid.w} atlas=${desk.rects.atlas.w} gap=${gapL}/${gapR}`);
    check("v4.31.1 1440 中栏标题与直接展开顺序：夜晚叙事 → AI 店长复盘 → 影响账单 → 今日知识点 → 结果卡",
      desk.midHead && desk.ordered && desk.vis.blocks.every(Boolean) && desk.middleScroll === "auto"
      && desk.midGap === "7px" && desk.rvCards === 4 && desk.knowCard && desk.knowRows === 3,
      `tops=${desk.blockTops.join("/")} gap=${desk.midGap} rvCards=${desk.rvCards} know=${desk.knowRows}`);
    check("v4.31.1 1440 左栏流水直接显示结论与依据芯片、一笔小结、查看依据锚点与打印；无旧折叠",
      desk.flowRows === 3 && desk.flowFixed && desk.oldFlowFold === 0 && desk.flowBrief && desk.flowNote
      && desk.srcLink && desk.hasPrint && desk.folds === 0,
      `rows=${desk.flowRows} fixed=${desk.flowFixed} oldFold=${desk.oldFlowFold} brief=${desk.flowBrief}`);
    check("v4.31.1 1440 影响账单常显估算口径并带「影响账单」标签；右栏图鉴锁标/明日预告/底部主按钮完整",
      desk.impactTag && desk.impactNoteVisible && desk.atlasCells === 13 && desk.atlasLockSvg === desk.atlasLocked
      && desk.hasTomorrow && desk.resultBtn && desk.quoteAfterActions && desk.actionsBottomGap <= 110,
      `cells=${desk.atlasCells} lock=${desk.atlasLockSvg}/${desk.atlasLocked} bottomGap=${desk.actionsBottomGap} tag=${desk.impactTag} note=${desk.impactNoteVisible} resultW=${desk.resultRect ? desk.resultRect.w : 0} tomorrow=${desk.hasTomorrow} quote=${desk.quoteAfterActions}`);

    await page.evaluate(`window.__printCalls = 0; window.print = function(){ window.__printCalls += 1; }; true`);
    await page.evaluate(`document.getElementById("printLedgerBtn").click(); true`);
    await sleep(1100);
    check("v4.31.1 打印今日结账簿按钮仍只触发一次 window.print",
      await page.evaluate(`window.__printCalls === 1`), await page.evaluate(`String(window.__printCalls)`));

    /* ================================================================
       2) 390 单列（原型 A 顺序）：流水 → 复盘主体 → 图鉴
    ================================================================ */
    await resolveDay(390, 844);
    const mob = await page.evaluate(`(() => {
      const q = s => document.querySelector(s);
      const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), right:Math.round(r.right), bottom:Math.round(r.bottom) }; };
      const vis = el => { if(!el) return false; const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0; };
      const mid = q(".ledger-mid-sheet"), flow = q(".ledger-flow-sheet"), atlas = q(".atlas-sheet");
      const blocks = [q(".night-narrative"), q("#dayReview"), q("#dayImpact"), q("#dayKnowledge"), q("#resultDock")];
      const tops = blocks.map(b => b ? Math.round(b.getBoundingClientRect().top) : null);
      const firstRow = q(".ledger-flow-sheet .flow-row");
      const firstDesc = firstRow ? firstRow.querySelector(".flow-desc") : null;
      const firstStamp = firstRow ? firstRow.querySelector(".row-stamp") : null;
      const page = q(".ledger-page.v428-ledger");
      const order = [...document.querySelectorAll(".ledger-main > .sheet")].map(el => el.className);
      return {
        rects:{ mid:R(mid), flow:R(flow), atlas:R(atlas) },
        vis:{ mid:vis(mid), flow:vis(flow), atlas:vis(atlas), blocks:blocks.map(vis) },
        blockTops:tops,
        ordered:blocks.every(Boolean) && tops.every((t, i) => i === 0 || t > tops[i - 1]),
        order,
        folds:document.querySelectorAll(".ledger-fold, #nightNarrativeFold, #dayReviewFold").length,
        flowHead:R(q(".ledger-flow-sheet .sheet-head")),
        firstRow:R(firstRow),
        firstDesc:R(firstDesc),
        firstStamp:R(firstStamp),
        innerH:innerHeight,
        hScroll:document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1 || (page ? page.scrollWidth > page.clientWidth + 1 : true),
        scrollable:(page ? page.scrollHeight > page.clientHeight : false) || document.documentElement.scrollHeight > innerHeight,
        knowRows:document.querySelectorAll("#dayKnowledge .know-list li").length,
        flowRows:document.querySelectorAll(".ledger-flow-sheet .flow-row").length,
        atlasCells:document.querySelectorAll(".atlas-sheet .atlas-cell").length
      };
    })()`);
    const stacked = mob.rects.flow.bottom <= mob.rects.mid.y + 1 && mob.rects.mid.bottom <= mob.rects.atlas.y + 1
      && Math.abs(mob.rects.flow.x - mob.rects.mid.x) <= 1 && Math.abs(mob.rects.mid.x - mob.rects.atlas.x) <= 1;
    check("v4.31.1 390 单列顺序按原型：左栏流水 → 中栏复盘主体 → 右栏图鉴，无横向溢出",
      stacked && mob.order.length === 3 && /ledger-flow-sheet/.test(mob.order[0]) && /ledger-mid-sheet/.test(mob.order[1]) && /atlas-sheet/.test(mob.order[2])
      && mob.vis.mid && mob.vis.flow && mob.vis.atlas && !mob.hScroll && mob.scrollable,
      `order=${mob.order.map(s => s.split(" ").find(x => /mid|flow|atlas/.test(x))).join("→")} h=${mob.hScroll} stacked=${stacked}`);
    check("v4.31.1 390 首屏先看到流水与印章/结论，复盘顺序与内容完整",
      mob.firstRow && mob.firstRow.y >= 0 && mob.firstRow.y < mob.innerH
      && mob.firstDesc && mob.firstDesc.y >= 0 && mob.firstDesc.y < mob.innerH
      && mob.firstStamp && mob.firstStamp.h > 0 && mob.ordered && mob.vis.blocks.every(Boolean)
      && mob.folds === 0 && mob.knowRows === 3 && mob.flowRows === 3 && mob.atlasCells === 13,
      `rowY=${mob.firstRow ? mob.firstRow.y : -1} descY=${mob.firstDesc ? mob.firstDesc.y : -1}/${mob.innerH} tops=${mob.blockTops.join("/")}`);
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
