/* v4.28 货品插画接入冒烟（npm run test:art）
   覆盖：59 张 SVG 资产/映射/SW；商店与课堂货卡；日终复盘/结局/日志/病害档案/训练/教练；
        试吃/家庭卡/大字版/复核台；缺图回退不出破图；1440 与 390 无横向溢出。
   用法：npm run build && node tools/test-item-art.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createApp } from "../server/app.js";
import { MemoryStore } from "../server/store.js";
import { ITEMS } from "../src/data/items.js";
import { ITEM_ART } from "../src/data/item-art.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function launch(profile){
  const port = 9930 + Math.floor(Math.random() * 50);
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

function assetChecks(){
  const ids = Object.keys(ITEMS);
  const missing = ids.filter(id => !ITEM_ART[id] || !fs.existsSync(path.join("public", "art", "items", id + ".svg")));
  check("59 张货品 SVG 与 items.json / item-art.js 一一对应", ids.length === 59 && missing.length === 0, missing.length ? missing.join(",") : `${ids.length} 张`);
  const badSvg = ids.filter(id => {
    const p = path.join("public", "art", "items", id + ".svg");
    if(!fs.existsSync(p)) return true;
    const t = fs.readFileSync(p, "utf8");
    return !/<svg[^>]*width="256"[^>]*height="256"/.test(t) || !/viewBox="0 0 256 256"/.test(t);
  });
  check("货品 SVG 均为 256×256 透明底矢量（按 id.svg 存放静态目录）", badSvg.length === 0, badSvg.slice(0, 5).join(","));
  const artFile = fs.readFileSync("src/data/item-art.js", "utf8");
  check("映射只存静态相对路径，不内联 data URI", !/data:image/.test(artFile) && ids.every(id => artFile.includes(`"./art/items/${id}.svg"`)));
  const sw = fs.readFileSync("public/sw.js", "utf8");
  const swMissing = ids.filter(id => !sw.includes(`./art/items/${id}.svg`));
  check("Service Worker 预缓存全部 59 张货品插画", swMissing.length === 0, swMissing.slice(0, 5).join(","));
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  assetChecks();

  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-item-art-"));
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
  const nav = async url => { await page.send("Page.navigate", { url }); await sleep(650); };
  const width = async (w, h) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:w < 700 ? 2 : 1, mobile:w < 700 });
  };
  const noOverflow = () => page.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`);
  const waitArt = async (containerSel, min = 1) => {
    await waitFor(`(() => { const a = [...document.querySelectorAll(${JSON.stringify(containerSel)} + " .item-art img.item-art-img")]; return a.length >= ${min} && a.every(i => i.complete); })()`);
    return page.evaluate(`(() => {
      const boxes = [...document.querySelectorAll(${JSON.stringify(containerSel)} + " .item-art")];
      const imgs = [...document.querySelectorAll(${JSON.stringify(containerSel)} + " .item-art img.item-art-img")];
      return {
        boxes: boxes.length,
        count: imgs.length,
        loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length,
        items: imgs.map(i => i.dataset.item || ""),
        srcs: imgs.map(i => i.getAttribute("src") || ""),
        dataUri: imgs.some(i => /^data:image/.test(i.getAttribute("src") || "")),
        complete: imgs.every(i => i.complete)
      };
    })()`);
  };
  const artOk = a => a.count > 0 && a.loaded === a.count && !a.dataUri && a.srcs.every(s => /^\.\/art\/items\/[a-zA-Z0-9_-]+\.svg$/.test(s));
  const openMenuPage = async id => {
    await nav(base);
    await waitFor(`!!document.getElementById("homeMenuBtn")`);
    await page.evaluate(`document.getElementById("homeMenuBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ov-page")`);
    await page.evaluate(`document.getElementById(${JSON.stringify(id)}).click(); true`);
    await sleep(450);
  };
  const batchResolve = async action => {
    await page.evaluate(`(() => {
      if(!document.querySelector(".act-grid")){
        [...document.querySelectorAll(".inspect-btn")].forEach(b => b.click());
        const start = document.getElementById("startDisposeBtn");
        if(start && !start.disabled) start.click();
      }
      return true;
    })()`);
    await sleep(420);
    await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")].filter(b => !b.classList.contains("skip"));
      bays.forEach(bay => {
        const chip = bay.querySelector(".basis-chip");
        if(chip) chip.click();
        const act = bay.querySelector('.act[data-a="${action}"]') || bay.querySelector(".act:not([disabled])");
        if(act && !act.disabled) act.click();
      });
      const btn = document.getElementById("confirmBatchBtn");
      if(btn && !btn.disabled) btn.click();
      return true;
    })()`);
    await sleep(650);
  };

  try{
    /* ---------- 1. 1440：商店货卡 + 日终复盘 + 390 商店 ---------- */
    await width(1440, 1000);
    await nav(base);
    await page.evaluate(`localStorage.clear(); true`);
    await nav(base);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`document.querySelectorAll(".bay").length >= 3`);
    const bay = await waitArt(".bay .specimen-art", 3);
    check("商店经营：每张货卡显示对应货品插画且加载成功（非 data URI）", artOk(bay) && bay.items.every(Boolean), `${bay.loaded}/${bay.count} · ${bay.items.slice(0, 3).join("/")}`);
    await sleep(380);
    const bayRendered = await page.evaluate(`(() => {
      return [...document.querySelectorAll(".bay:not(.skip)")].map(b => {
        const img = b.querySelector(".specimen-art img.item-art-img");
        const box = b.querySelector(".specimen-art");
        const r = img ? img.getBoundingClientRect() : null;
        const br = box ? box.getBoundingClientRect() : null;
        const cs = img ? getComputedStyle(img) : null;
        return {
          nw: img ? img.naturalWidth : 0,
          w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
          boxH: br ? Math.round(br.height) : 0,
          fit: cs ? cs.objectFit : "", display: cs ? cs.display : "", opacity: cs ? cs.opacity : "", visibility: cs ? cs.visibility : ""
        };
      });
    })()`);
    const sq = x => x.nw > 0 && x.w >= 30 && x.h >= 30 && x.boxH <= 60 && x.h / x.w >= 0.8 && x.h / x.w <= 1.25
      && x.fit === "contain" && x.display !== "none" && x.opacity === "1" && x.visibility === "visible";
    check("商店经营 1440：货品图真实渲染为方形可见（naturalWidth>0，非细长裁切）",
      bayRendered.length === 3 && bayRendered.every(sq), JSON.stringify(bayRendered));
    check("商店经营 1440 无横向溢出", await noOverflow());

    await width(390, 844);
    await page.evaluate(`window.scrollTo(0, 0); true`);
    await sleep(250);
    const store390 = await noOverflow();
    const bay390 = await page.evaluate(`(() => {
      const imgs = [...document.querySelectorAll(".bay .specimen-art img.item-art-img")];
      const visible = imgs.filter(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const info = visible.map(i => { const r = i.getBoundingClientRect(); const cs = getComputedStyle(i); return { nw:i.naturalWidth, w:Math.round(r.width), h:Math.round(r.height), fit:cs.objectFit }; });
      const hidden = imgs.filter(i => !visible.includes(i));
      return { n:imgs.length, visibleN:visible.length, info, hiddenOk:hidden.every(i => i.complete || i.naturalWidth > 0), overflow:document.documentElement.scrollWidth>innerWidth+1 };
    })()`);
    check("商店经营 390 无横向溢出且插画正常", store390 && !bay390.overflow && bay390.n >= 3 && bay390.visibleN >= 1
      && bay390.info.every(i => i.nw > 0 && i.w >= 30 && i.h >= 30 && i.h / i.w >= 0.8 && i.h / i.w <= 1.25 && i.fit === "contain"),
      `imgs=${bay390.n} visible=${bay390.visibleN} ${JSON.stringify(bay390.info)}`);

    await width(1440, 1000);
    await batchResolve("sell");
    await waitFor(`!!document.getElementById("dayReview")`);
    const flow = await waitArt(".flow-ic", 3);
    check("日终复盘：每条流水卡片显示对应货品插画", artOk(flow), `${flow.loaded}/${flow.count}`);
    const rvArt = await page.evaluate(`(() => {
      const imgs = [...document.querySelectorAll("#dayReview .ai-rv-art img.item-art-img")];
      return { n: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length };
    })()`);
    check("日终复盘：误判/损耗清单带插画（若当日有记录）", rvArt.n === 0 || rvArt.loaded === rvArt.n, `${rvArt.loaded}/${rvArt.n}`);

    /* ---------- 2. 课堂前测插画（1440 + 390） ---------- */
    await nav(base + "?lesson=1");
    await waitFor(`!!document.getElementById("fcStartBtn")`);
    await page.evaluate(`document.getElementById("fcStartBtn").click(); true`);
    await waitFor(`!!document.getElementById("fcPreStart")`);
    await page.evaluate(`document.getElementById("fcPreStart").click(); true`);
    await waitFor(`!!document.querySelector(".fc-quiz-page .fc-scene")`);
    const quizArt = await waitArt(".fc-quiz-page .fc-scene", 1);
    check("课堂前测：题面显示对应货品插画", artOk(quizArt) && quizArt.items.every(Boolean), `${quizArt.loaded}/${quizArt.count} · ${quizArt.items[0]}`);
    await width(390, 844);
    await sleep(250);
    check("课堂前测 390 无横向溢出", await noOverflow());

    /* ---------- 3. 试吃 / 家庭卡 / 大字版 / 复核台（1440 图 + 390 溢出） ---------- */
    await width(1440, 1000);
    await nav(base);
    await page.evaluate(`localStorage.removeItem("qcr_save_v3"); true`);
    await nav(base);
    await waitFor(`!!document.getElementById("trialBtn")`);
    await page.evaluate(`document.getElementById("trialBtn").click(); true`);
    await waitFor(`!!document.querySelector(".trial-scene")`);
    const trial = await waitArt(".trial-scene", 1);
    check("试吃关：货品插画已接入", artOk(trial), `${trial.loaded}/${trial.count}`);

    await nav(base + "?family=1");
    await waitFor(`!!document.getElementById("fmStartBtn")`);
    await page.evaluate(`document.getElementById("fmStartBtn").click(); true`);
    await waitFor(`!!document.querySelector(".fm-art")`);
    const family = await waitArt(".fm-art", 1);
    check("家庭带回家卡：答题卡插画已接入", artOk(family), `${family.loaded}/${family.count}`);

    await nav(base + "?elder=1");
    await waitFor(`document.querySelectorAll(".el-card-art .item-art").length === 3`);
    const elder = await waitArt(".el-card-art", 3);
    check("大字版：三卡并排插画已接入且保留替代文本", artOk(elder) && await page.evaluate(`(() => { const i=document.querySelector(".el-card-art img.item-art-img"); return !!(i && i.alt); })()`), `${elder.loaded}/${elder.count}`);

    await nav(base + "?rescue=1");
    await waitFor(`document.querySelectorAll(".rs-scene-art .item-art").length === 3`);
    const rescue = await waitArt(".rs-scene-art", 3);
    check("30 秒复核台：3 张场景卡改用货品插画", artOk(rescue) && rescue.items.join(",") === "chocolate,woodear,apple1", `${rescue.loaded}/${rescue.count} · ${rescue.items.join("/")}`);

    await width(390, 844);
    for(const [name, url, waitSel, prep] of [
      ["试吃关", base, "#trialBtn", `document.getElementById("trialBtn").click()`],
      ["家庭卡", base + "?family=1", "#fmStartBtn", `document.getElementById("fmStartBtn").click()`],
      ["大字版", base + "?elder=1", "#elderPickBtn", `document.getElementById("elderPickBtn").click()`],
      ["复核台", base + "?rescue=1", ".rs-scene", null]
    ]){
      await nav(url);
      const ready = await waitFor(`!!document.querySelector(${JSON.stringify(waitSel)})`, 10000);
      if(prep && ready){
        await page.evaluate(prep + "; true");
        await sleep(450);
      }
      check(`${name} 390 无横向溢出`, await noOverflow());
    }

    /* ---------- 4. 日志 / 病害档案 / 训练 / 教练（1440） ---------- */
    await width(1440, 1000);
    const sugar = ITEMS.sugarcane.name, wood = ITEMS.woodear.name;
    await nav(base);
    await page.evaluate(`(() => {
      localStorage.setItem("qcr_dossier", JSON.stringify({
        ${JSON.stringify(sugar)}: { agent:"节菱孢霉 / 3-硝基丙酸", source:"", ts:Date.now() },
        ${JSON.stringify(wood)}: { agent:"唐菖蒲伯克霍尔德菌 / 米酵菌酸", source:"", ts:Date.now() }
      }));
      localStorage.setItem("qcr_history", JSON.stringify([{
        id:"art", ending:"街坊都知道你", grade:"A", ts:Date.now(), H:64, P:31, T:66, day:7, season:"autumn",
        journal:["第1天 · 顺利开张"],
        mistakes:[{ day:2, name:${JSON.stringify(sugar)}, action:"sell", truth:"lethal" }],
        log:[
          { day:1, id:${JSON.stringify(sugar)}, truth:"lethal", action:"sell", correct:false, waste:false, note:"测试", intel:[], delta:{h:0,t:0,p:-6}, basisLabel:"日期", basisCorrect:false, guessedRight:false, agent:"节菱孢霉 / 3-硝基丙酸", source:"GB 2761" },
          { day:2, id:${JSON.stringify(wood)}, truth:"toxin", action:"discard", correct:true, waste:false, note:"测试", intel:[], delta:{h:0,t:0,p:0}, basisLabel:"气味", basisCorrect:true, guessedRight:false, agent:"米酵菌酸", source:"GB 2761" }
        ],
        stats:{ intel:0, wasteSafe:0, accidents:0, kept:0 },
        priceHistory:[{ day:1, mod:1 }]
      }]));
      return true;
    })()`);

    await openMenuPage("ovLog");
    await waitFor(`!!document.querySelector(".pg-log-row")`);
    const logArt = await waitArt(".pg-log-row .pg-log-art", 2);
    check("决策日志页：每条流水带对应货品插画", artOk(logArt), `${logArt.loaded}/${logArt.count}`);

    await openMenuPage("ovDossier");
    await waitFor(`document.querySelectorAll(".pg-dos-card").length > 0`);
    const dos = await page.evaluate(`(() => {
      const lit = [...document.querySelectorAll(".pg-dos-card.lit .pg-dos-art img.item-art-img")];
      const lock = [...document.querySelectorAll(".pg-dos-card.lock .pg-dos-art")];
      return { lit: lit.length, loaded: lit.filter(i => i.complete && i.naturalWidth > 0).length, lock: lock.length, lockFb: lock.filter(x => x.querySelector(".item-art-fb")).length };
    })()`);
    check("病害档案：已收录卡片显示货品插画，未收录显示占位不破图", dos.lit >= 2 && dos.loaded === dos.lit && dos.lock > 0 && dos.lockFb === dos.lock, `lit ${dos.loaded}/${dos.lit} · lock ${dos.lockFb}/${dos.lock}`);
    await page.evaluate(`document.querySelector(".pg-dos-card.lit").click(); true`);
    await waitFor(`!!document.querySelector(".pg-dos-detail-art")`);
    const dosDetail = await waitArt(".pg-dos-detail-art", 1);
    check("病害档案详情：显示对应货品插画", artOk(dosDetail), `${dosDetail.loaded}/${dosDetail.count}`);

    await openMenuPage("ovTrain");
    await waitFor(`!!document.querySelector(".pg-sample-art")`);
    const trainSample = await waitArt(".pg-sample-art", 1);
    await waitFor(`document.querySelectorAll(".pg-train-li-art").length >= 3`);
    const trainList = await waitArt(".pg-train-li-art", 3);
    check("专项训练：示例与分类示例货品带插画", artOk(trainSample) && artOk(trainList), `sample ${trainSample.loaded}/${trainSample.count} · list ${trainList.loaded}/${trainList.count}`);
    await page.evaluate(`document.querySelector("[data-start]").click(); true`);
    await waitFor(`!!document.querySelector(".pg-quiz-art")`);
    const trainQuiz = await waitArt(".pg-quiz-art", 1);
    check("专项训练答题：显示对应货品插画", artOk(trainQuiz), `${trainQuiz.loaded}/${trainQuiz.count}`);

    await openMenuPage("ovCoach");
    await waitFor(`!!document.querySelector(".pg-coach-art")`);
    const coach = await waitArt(".pg-coach-art", 1);
    check("诊断教练：场景卡显示货品插画", artOk(coach), `${coach.loaded}/${coach.count}`);

    /* ---------- 5. 结局复盘（1440 + 390）与缺图回退 ---------- */
    await nav(base);
    await page.evaluate(`localStorage.removeItem("qcr_save_v3"); true`);
    await nav(base);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`document.querySelectorAll(".bay").length >= 3`);
    await page.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      const base = (s.log && s.log[0]) || { day:1, id:"测试", truth:"safe", action:"sell", correct:true, note:"x", intel:[], delta:{h:0,t:0,p:0}, basisLabel:"日期", basisCorrect:true, guessedRight:false, agent:"x", source:"y" };
      const mk = (day, name, action, truth) => Object.assign({}, base, { day, id:name, action, truth, correct:false, waste:false, basisLabel:"日期", basisCorrect:true, guessedRight:false });
      s.log = [mk(1, ${JSON.stringify(sugar)}, "sell", "lethal"), mk(2, ${JSON.stringify(wood)}, "sell", "toxin")];
      s.day = 7; s.screen = "ending"; s.over = null; s.qi = 0; s.outcome = null; s.H = 55; s.P = 35; s.T = 60;
      localStorage.setItem("qcr_save_v3", JSON.stringify(s));
      return true;
    })()`);
    await nav(base);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ending-card")`);
    const endReveal = await page.evaluate(`(() => {
      const days = document.querySelectorAll(".p-ending-reveal .er-day").length;
      const stats = document.querySelectorAll(".p-ending-reveal .er-stats .er-stat").length;
      const tips = document.querySelectorAll(".p-ending-reveal .er-tips li").length;
      const cols = document.querySelector(".p-ending-reveal .ending-cols");
      return { days, stats, tips, display:cols ? getComputedStyle(cols).display : null, hScroll:document.documentElement.scrollWidth > innerWidth + 1 };
    })()`);
    check("结局揭晓新页：D1–D7 回顾 + 右栏三指标 + 3 句提醒 + 桌面两栏", endReveal.days === 7 && endReveal.stats === 3 && endReveal.tips === 3 && endReveal.display === "grid" && !endReveal.hScroll, JSON.stringify(endReveal));
    const endReview = await waitArt(".rv-row-art .rv-art", 1);
    check("结局复盘：误判卡片显示货品插画", artOk(endReview), `${endReview.loaded}/${endReview.count}`);
    const endLog = await page.evaluate(`(() => {
      const imgs = [...document.querySelectorAll(".ending-card .log-art img.item-art-img, .sheet-card .log-art img.item-art-img")];
      return { n: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length };
    })()`);
    check("结局页决策路径：日志行带插画（若渲染）", endLog.n === 0 || endLog.loaded === endLog.n, `${endLog.loaded}/${endLog.n}`);
    check("结局复盘 1440 无横向溢出", await noOverflow());

    /* 缺图回退：把第一张插画改成不存在的文件，应回退旧场景图或占位，不能出现可见破图 */
    const swapped = await page.evaluate(`(() => {
      const img = document.querySelector(".ending-card .rv-art img.item-art-img") || document.querySelector(".ending-card img.item-art-img");
      if(!img) return false;
      img.src = "./art/items/__missing_for_test__.svg";
      return true;
    })()`);
    await sleep(900);
    const fallback = await page.evaluate(`(() => {
      const root = document.querySelector(".ending-card") || document.querySelector(".sheet-card") || document;
      const box = root.querySelector(".item-art.is-fallback, .item-art.is-fallback-old");
      const triedOld = root.querySelector('img.item-art-img[data-fallback="1"]');
      const oldImgOk = !!(triedOld && /\\.\\/art\\/scenes\\//.test(triedOld.getAttribute("src") || "") && triedOld.complete && triedOld.naturalWidth > 0);
      const brokenVisible = [...document.querySelectorAll("img.item-art-img")].filter(i => {
        const cs = getComputedStyle(i), r = i.getBoundingClientRect();
        return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0 && (!i.complete || i.naturalWidth === 0);
      }).length;
      return {
        hasFallback: !!box || oldImgOk,
        oldScene: oldImgOk,
        fallbackText: box ? (box.querySelector(".item-art-fb") || {}).textContent || "" : "",
        brokenVisible,
        overflow: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("插画加载失败：自动回退旧场景图/占位，无可见破图", swapped && fallback.hasFallback && fallback.brokenVisible === 0 && !fallback.overflow,
      `oldScene=${fallback.oldScene} fb=${fallback.fallbackText.trim()} broken=${fallback.brokenVisible}`);

    /* 没有旧场景可回退时（缺 id / 映射缺失）：应显示首字占位，不得出现破图 */
    const placeholder = await page.evaluate(`(() => {
      const img = document.querySelector(".ending-card .log-art img.item-art-img:not([data-fallback])") || document.querySelector(".ending-card img.item-art-img:not([data-fallback])");
      if(!img){ return null; }
      img.removeAttribute("data-scene");
      img.setAttribute("data-fallback", "1");
      img.src = "./art/items/__missing_no_fallback__.svg";
      return true;
    })()`);
    await sleep(700);
    const placeholderOk = await page.evaluate(`(() => {
      const boxes = [...document.querySelectorAll(".item-art.is-fallback")];
      const box = boxes.find(b => b.querySelector(".item-art-fb") && getComputedStyle(b.querySelector(".item-art-fb")).display !== "none");
      const brokenVisible = [...document.querySelectorAll("img.item-art-img")].filter(i => {
        const cs = getComputedStyle(i), r = i.getBoundingClientRect();
        return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0 && (!i.complete || i.naturalWidth === 0);
      }).length;
      return { fb:!!box, text:box ? (box.querySelector(".item-art-fb")||{}).textContent||"" : "", brokenVisible, overflow:document.documentElement.scrollWidth>innerWidth+1 };
    })()`);
    check("插画缺失兜底：显示首字占位且无可见破图", !!placeholder && placeholderOk.fb && placeholderOk.text.trim().length > 0 && placeholderOk.brokenVisible === 0 && !placeholderOk.overflow,
      `fb=${placeholderOk.text.trim()} broken=${placeholderOk.brokenVisible}`);

    await width(390, 844);
    await sleep(250);
    check("结局复盘 390 无横向溢出", await noOverflow());
  } finally {
    try{ page.close(); }catch(_e){}
    try{ proc.kill(); }catch(_e){}
    server.close();
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  if(failed.length) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
