/* v4.31.2 跳过查货直接处置回归（npm run test:v4312）
   背景：v4.30.1 的「先查完、再统一处置」如果做成硬门槛，会让「不查货直接处置」的玩法路径消失，
        玩家担心依赖「不买情报 / 凭直觉 / 零误扔」的成就与结局再也拿不到。
   本测试锁住：
     1) 13 个结局与 13 条成就的触发条件都没有读取查货状态（BATCH.checked / inspected / skipped），不因新交互改口径；
     2) 全程不查货、不买情报、直接处置也能拿到 instinct 结局 + instinct_clear 成就；
     3) 全程不查货直接处置、处理全对也能拿到 no_waste 成就及 s / nowaste 结局；
     4) 1440：查货阶段有「不查了，直接处置」入口，点后直接进入处置，所有货保留「未查」标记，
        可按题面选依据与处置并一次结算；部分查货后跳过也保留已查结果；
     5) 正常查货流程不受影响：全部查完后入口仍是「进入统一处置」，「不查了」按钮不出现；
     6) 390：跳过入口可见可点、底部不溢出、处置阶段无横向滚动。
   用法：npm run build && node tools/test-v4312-skip.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ENDINGS } from "../src/data/endings.js";
import { ACHIEVEMENTS } from "../src/data/achievements.js";
import { ITEMS } from "../src/data/items.js";
import { createApp } from "../server/app.js";
import { MemoryStore } from "../server/store.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ================================================================
   一、逻辑层：条件审计 + 全程不查货直接处置的结局/成就
================================================================ */
if(typeof globalThis.window === "undefined") globalThis.window = { S:null };
const { newGame, resolveBatch, nextDay } = await import("../src/game/session.js");
const state = await import("../src/game/state.js");
const { ending } = await import("../src/game/ending.js");
const { ACH_COND, achState, checkAchievements, ACH_KEY, ACH_PER_KEY } = await import("../src/game/achievements.js");
const { removeKey } = await import("../src/services/storage.js");

const endingSrc = fs.readFileSync(path.join(ROOT_DIR, "src/game/ending.js"), "utf8");
const condSrc = Object.values(ACH_COND).map(fn => fn.toString()).join("\n");
check("v4.31.2 审计：13 个结局与 13 条成就条件均不读取查货状态（不改口径）",
  Object.keys(ENDINGS).length === 13 && ACHIEVEMENTS.length === 13
  && !/inspect|checked|BATCH|skipped/i.test(endingSrc)
  && !/inspect|checked|BATCH|skipped/i.test(condSrc),
  `endings=${Object.keys(ENDINGS).length} achievements=${ACHIEVEMENTS.length}`);

/* 关键「不买情报 / 零误扔 / 直接处置」条件口径保持原样 */
const condCases = [
  ["instinct_clear", { H:40, P:25, T:50, lethalHit:false, stats:{ intel:0, wasteSafe:1, accidents:1 } }, {}],
  ["no_waste", { H:50, P:30, T:55, lethalHit:false, stats:{ intel:1, wasteSafe:0, accidents:0 } }, {}],
  ["lethal_saved", { H:50, P:30, T:55, lethalHit:false, stats:{ intel:0, wasteSafe:0, accidents:0 } }, { lethalDiscarded:["断面发红的甘蔗"] }],
  ["lethal_warned", { H:50, P:30, T:55, lethalHit:false, stats:{ intel:0, wasteSafe:0, accidents:0 }, lethalManualSeen:true, lethalDiscardedThisRun:true }, {}]
];
let condBad = "";
for(const [id, S, PER] of condCases){
  if(!ACH_COND[id] || !ACH_COND[id](S, PER)) condBad = id;
}
const endingCases = [
  ["instinct", { lethalHit:false, over:null, H:40, P:25, T:50, stats:{ accidents:1, wasteSafe:1, intel:0 }, flourIdentified:false }],
  ["nowaste", { lethalHit:false, over:null, H:50, P:35, T:50, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["master", { lethalHit:false, over:null, H:65, P:45, T:75, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }]
];
for(const [want, S] of endingCases){
  state.setS(S);
  const e = ending();
  if(!e || e.id !== want) condBad += ` ${want}→${e && e.id}`;
}
state.setS(null);
check("v4.31.2 审计：instinct / nowaste / master 结局与 instinct_clear / no_waste / lethal_saved / lethal_warned 旧口径不变",
  condBad === "", condBad);

function noInspectRun(mode){
  removeKey(ACH_KEY); removeKey(ACH_PER_KEY); removeKey("qcr_endings");
  newGame("autumn");
  let guard = 0;
  while(!(state.S.screen === "ending" || state.S.over) && guard++ < 20){
    if(state.S.phase === "morning") state.S.phase = "day";
    if(state.S.phase === "day"){
      const picks = state.S.queue.map(q => {
        const t = q.truth;
        let a;
        if(t === "safe") a = "sell";
        else if(t === "borderline" || t === "microbe") a = "process";
        else if(t === "toxin") a = (q.id === "flour1" && mode === "instinct") ? "sell" : (state.S.day <= 4 ? "ret" : "discard");
        else a = "discard";
        return { basis:"date", action:a };
      });
      resolveBatch(picks);
    }
    if(state.S.screen === "ending" || state.S.over) break;
    nextDay();
  }
  const S = state.S;
  checkAchievements("gameEnd", state.S);
  return { ending:ending(), S:state.S, ach:achState() };
}

const runA = noInspectRun("instinct");
const A = runA.S;
const noIntelBought = S => S.stats.intel === 0 && S.ledger.intelSpent === 0
  && Object.values(S.intel || {}).every(st => !st || (!st.test && !st.ask && !st.manual && !st.ai));

check("v4.31.2 全程不查货、不买情报、直接处置：达成 instinct 结局 + instinct_clear 成就",
  runA.ending.id === "instinct" && !!runA.ach.instinct_clear && !!runA.ach.instinct_clear.unlocked
  && noIntelBought(A) && A.log.length === 23 && !A.lethalHit,
  `ending=${runA.ending.id} ach=${Object.keys(runA.ach).join(",")} log=${A.log.length} intel=${A.stats.intel} spent=${A.ledger.intelSpent}`);

const runB = noInspectRun("nowaste");
const B = runB.S;
check("v4.31.2 全程不查货直接处置且处理全对：达成 no_waste 成就与 master / s / nowaste 结局",
  ["master", "s", "nowaste"].includes(runB.ending.id) && !!runB.ach.no_waste && !!runB.ach.no_waste.unlocked
  && !!runB.ach.instinct_clear && B.stats.wasteSafe === 0 && B.stats.accidents === 0
  && noIntelBought(B) && B.log.length === 23,
  `ending=${runB.ending.id} ach=${Object.keys(runB.ach).join(",")} waste=${B.stats.wasteSafe} acc=${B.stats.accidents} spent=${B.ledger.intelSpent}`);

/* ================================================================
   二、浏览器层：跳过入口 / 未查标记 / 直接处置 / 正常查货不受影响
================================================================ */
async function launch(profile){
  const port = 10160 + Math.floor(Math.random() * 180);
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
  if(!fs.existsSync(path.join(DIST, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const server = http.createServer(createApp({ distDir:DIST, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v4312-"));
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

  try{
    /* 1) 1440 全程不查货直接处置 */
    await newGame(1440, 900);
    const init = await page.evaluate(`(() => {
      const skip = document.getElementById("skipInspectBtn");
      const start = document.getElementById("startDisposeBtn");
      const r = skip ? skip.getBoundingClientRect() : null;
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-inspect"),
        skip: !!skip, skipText: skip ? skip.innerText.replace(/\\s+/g, " ") : "",
        skipDisabled: skip ? skip.disabled : true,
        skipVisible: !!(r && r.width > 0 && r.height > 0 && r.bottom <= innerHeight + 1),
        startDisabled: !!start && start.disabled,
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.31.2 1440 查货阶段默认仍是先查完，同时提供可点的「不查了，直接处置」入口",
      init.phase && init.skip && /不查了，直接处置/.test(init.skipText) && !init.skipDisabled
      && init.skipVisible && init.startDisabled && !init.hScroll,
      `skip=${init.skipText} visible=${init.skipVisible} startDisabled=${init.startDisabled}`);

    await page.evaluate(`document.getElementById("skipInspectBtn").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board.phase-dispose .basis-chip")`);
    await sleep(320);
    const skipState = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      const start = document.getElementById("startDisposeBtn");
      const skip = document.getElementById("skipInspectBtn");
      const bar = document.getElementById("confirmBar");
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-dispose"),
        bays: bays.length,
        checked: bays.filter(b => b.classList.contains("checked")).length,
        ribbons: document.querySelectorAll(".checked-ribbon").length,
        results: document.querySelectorAll(".inspect-result").length,
        skipNotes: document.querySelectorAll(".inspect-skip").length,
        states: bays.map(b => (b.querySelector(".bay-state") || {}).textContent || ""),
        acts: document.querySelectorAll(".act").length,
        chips: document.querySelectorAll(".basis-chip").length,
        confirmDisabled: document.getElementById("confirmBatchBtn").disabled,
        startGone: !start, skipGone: !skip,
        shelfSub: (document.querySelector(".shelf-sub") || {}).textContent || "",
        barText: bar ? bar.innerText.replace(/\\s+/g, " ") : "",
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.31.2 1440 点「不查了，直接处置」进入统一处置：未查货保留未查标记与提示，不出现处置硬锁",
      skipState.phase && skipState.bays === 3 && skipState.checked === 0 && skipState.ribbons === 0 && skipState.results === 0
      && skipState.skipNotes === 3 && skipState.states.every(s => s === "未查")
      && skipState.acts === 15 && skipState.chips === 15 && skipState.confirmDisabled
      && skipState.startGone && skipState.skipGone && /已跳过查货/.test(skipState.shelfSub)
      && /未查 3 件/.test(skipState.barText) && !skipState.hScroll,
      `notes=${skipState.skipNotes} states=${skipState.states.join("/")} bar=${skipState.barText.slice(0, 48)}`);

    await page.evaluate(`(() => {
      document.querySelectorAll(".bay").forEach(bay => {
        const chip = bay.querySelector(".basis-chip"); if(chip) chip.click();
        const act = bay.querySelector('.act[data-a="sell"]'); if(act && !act.disabled) act.click();
      });
      return true;
    })()`);
    await sleep(300);
    const picked = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      return {
        states: bays.map(b => (b.querySelector(".bay-state") || {}).textContent || ""),
        disabled: document.getElementById("confirmBatchBtn").disabled,
        text: document.getElementById("confirmBatchBtn").innerText.replace(/\\s+/g, " ")
      };
    })()`);
    check("v4.31.2 跳过查货的货可直接选依据与处置：状态保留「未查」前缀，选满后可今日确认",
      picked.states.every(s => /^未查/.test(s) && /已选好/.test(s)) && !picked.disabled && /今日确认（3\/3）/.test(picked.text),
      `states=${picked.states.join("/")} btn=${picked.text}`);

    await page.evaluate(`document.getElementById("confirmBatchBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ledger-page, #dayReview, #nightBtn")`);
    await sleep(500);
    const settled = await page.evaluate(`(() => {
      const sv = JSON.parse(localStorage.getItem("qcr_save_v3") || "{}");
      return { logN:(sv.log || []).length, actions:(sv.log || []).map(x => x.action), night:!!document.querySelector(".ledger-page, #dayReview, #nightBtn") };
    })()`);
    check("v4.31.2 全程不查货直接处置可一次统一结算整批 3 件并进入日终复盘",
      settled.logN === 3 && settled.actions.every(a => a === "sell") && settled.night,
      `log=${settled.logN} actions=${settled.actions.join(",")}`);

    /* 2) 1440 部分查货后跳过：已查结果保留，未查件保留未查标记 */
    await newGame(1440, 900);
    await page.evaluate(`document.querySelector('.bay[data-bay="0"] .inspect-btn').click(); true`);
    await sleep(250);
    const partialBefore = await page.evaluate(`(() => {
      const skip = document.getElementById("skipInspectBtn");
      return { skipText: skip ? skip.innerText.replace(/\\s+/g, " ") : "", skipDisabled: skip ? skip.disabled : true };
    })()`);
    await page.evaluate(`document.getElementById("skipInspectBtn").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board.phase-dispose .basis-chip")`);
    await sleep(300);
    const partial = await page.evaluate(`(() => {
      const b0 = document.querySelector('.bay[data-bay="0"]');
      const b1 = document.querySelector('.bay[data-bay="1"]');
      return {
        skipBefore: ${JSON.stringify(partialBefore)},
        b0Checked: b0.classList.contains("checked"), b0Res: !!b0.querySelector(".inspect-result.in-dispose"),
        b0Skip: !!b0.querySelector(".inspect-skip"),
        b1Checked: b1.classList.contains("checked"), b1Skip: !!b1.querySelector(".inspect-skip"),
        b1State: (b1.querySelector(".bay-state") || {}).textContent || "",
        notes: document.querySelectorAll(".inspect-skip").length,
        hScroll: document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.31.2 1440 查了 1 件再跳过：已查结果保留，未查的 2 件保留未查标记",
      /不查了，直接处置/.test(partial.skipBefore.skipText) && !partial.skipBefore.skipDisabled
      && partial.b0Checked && partial.b0Res && !partial.b0Skip
      && !partial.b1Checked && partial.b1Skip && partial.b1State === "未查" && partial.notes === 2 && !partial.hScroll,
      `b0Checked=${partial.b0Checked} notes=${partial.notes}`);

    /* 3) 正常查货流程不受影响：全部查完后无「不查了」按钮，仍进入统一处置 */
    await newGame(1440, 900);
    await page.evaluate(`(() => { document.querySelectorAll(".inspect-btn").forEach(b => b.click()); return true; })()`);
    await sleep(320);
    const normal = await page.evaluate(`(() => {
      const start = document.getElementById("startDisposeBtn");
      return {
        skipGone: !document.getElementById("skipInspectBtn"),
        startDisabled: start ? start.disabled : true,
        startText: start ? start.innerText.replace(/\\s+/g, " ") : "",
        checked: [...document.querySelectorAll(".bay")].filter(b => b.classList.contains("checked")).length,
        skipNotes: document.querySelectorAll(".inspect-skip").length
      };
    })()`);
    await page.evaluate(`document.getElementById("startDisposeBtn").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board.phase-dispose .basis-chip")`);
    await sleep(280);
    const normalDispose = await page.evaluate(`(() => ({
      phase: document.querySelector(".v428-board").classList.contains("phase-dispose"),
      results: document.querySelectorAll(".inspect-result.in-dispose").length,
      skipNotes: document.querySelectorAll(".inspect-skip").length,
      checked: [...document.querySelectorAll(".bay")].filter(b => b.classList.contains("checked")).length
    }))()`);
    check("v4.31.2 正常查货流程不受影响：查完 3 件后仍走「进入统一处置」，无跳过按钮与未查提示",
      normal.skipGone && !normal.startDisabled && /进入统一处置/.test(normal.startText)
      && normal.checked === 3 && normal.skipNotes === 0
      && normalDispose.phase && normalDispose.results === 3 && normalDispose.skipNotes === 0 && normalDispose.checked === 3,
      `start=${normal.startText} results=${normalDispose.results}`);

    /* 4) 390：跳过入口可见可点、底部按钮不溢出，跳过后的未查卡无横向滚动 */
    await newGame(390, 844);
    const mob0 = await page.evaluate(`(() => {
      const skip = document.getElementById("skipInspectBtn");
      const start = document.getElementById("startDisposeBtn");
      const bar = document.getElementById("confirmBar");
      const R = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), right:Math.round(r.right), bottom:Math.round(r.bottom) }; };
      return {
        skip:R(skip), skipText: skip ? skip.innerText.replace(/\\s+/g, " ") : "",
        startDisabled: start ? start.disabled : null,
        bar:R(bar), innerH:innerHeight,
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    await page.evaluate(`document.getElementById("skipInspectBtn").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board.phase-dispose .basis-chip")`);
    await sleep(320);
    const mob1 = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".bay")];
      return {
        phase: document.querySelector(".v428-board").classList.contains("phase-dispose"),
        states: bays.map(b => (b.querySelector(".bay-state") || {}).textContent || ""),
        notes: document.querySelectorAll(".inspect-skip").length,
        notesVisible: [...document.querySelectorAll(".inspect-skip")].filter(n => n.getBoundingClientRect().height > 0).length,
        hScroll: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.31.2 390 跳过入口可见可点、底部按钮不溢出；跳过后的未查标记可见且无横向滚动",
      mob0.skip && /不查了，直接处置/.test(mob0.skipText) && mob0.skip.w >= 120 && mob0.skip.h >= 44
      && mob0.skip.bottom <= mob0.innerH + 1 && mob0.bar && mob0.bar.h >= 80
      && mob0.startDisabled && mob0.bar.x >= -1 && mob0.bar.right <= 391 && mob0.bar.bottom <= mob0.innerH + 1
      && !mob0.hScroll && mob1.phase && mob1.states.every(s => /^未查/.test(s))
      && mob1.notes === 3 && mob1.notesVisible >= 1 && !mob1.hScroll,
      `skip=${mob0.skip ? mob0.skip.w + "x" + mob0.skip.h : "-"} bar=${mob0.bar ? mob0.bar.x + "→" + mob0.bar.right : "-"} notes=${mob1.notesVisible}/${mob1.notes}`);
  }catch(e){
    console.log("跳过查货回归异常：", e && e.stack || e);
    check("跳过查货回归运行未抛异常", false, String(e && e.message || e));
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
