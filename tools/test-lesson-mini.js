/* v4.28 极简课堂三选一 UI 冒烟（npm run test:lesson）
   覆盖：?lesson=1 前测三选一 → 七日经营仅卖/加工/扔（无情报/依据/五章）→
        后测三选一 → 反馈 → FC1 回执 → 教师结果页；并复核小店经营仍为原五依据五处置。
   用法：npm run build && node tools/test-lesson-mini.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createApp } from "../server/app.js";
import { MemoryStore } from "../server/store.js";
import { FC, MINI_ACTION_IDS } from "../src/data/foodclass.js";
import { ITEMS } from "../src/data/items.js";
import { parseReceipt, recordFromPayload, b64urlEncode } from "../src/game/foodclass.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function launch(profile){
  const port = 9950 + Math.floor(Math.random() * 90);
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

async function answerQuiz(page, waitFor, kind, checked){
  for(let i = 0; i < 5; i++){
    await waitFor(`!!document.querySelector(".fc-quiz-page .fc-action-opts .fc-opt")`);
    if(!checked[`${kind}${i}`]){
      const info = await page.evaluate(`(() => ({
        n: document.querySelectorAll(".fc-quiz-page .fc-action-opts .fc-opt").length,
        labels: [...document.querySelectorAll(".fc-quiz-page .fc-action-opts .fc-opt b")].map(b => b.textContent),
        basisBoxes: document.querySelectorAll(".fc-basis-opts, .fc-basis-opts .fc-opt").length,
        disabled: [...document.querySelectorAll(".fc-quiz-page .fc-action-opts .fc-opt")].filter(b => b.disabled).length,
        text: document.querySelector(".fc-quiz-page").innerText || ""
      }))()`);
      checked[`${kind}${i}`] = {
        n: info.n,
        labelsOk: info.labels.join("|") === "直接卖|加工出售|扔掉",
        basisBoxes: info.basisBoxes,
        disabled: info.disabled,
        noBasisPrompt: !/最直接的判断依据|先选依据，处置按钮/.test(info.text)
      };
    }
    await page.evaluate(`document.querySelector(".fc-quiz-page .fc-action-opts .fc-opt").click(); true`);
    await sleep(70);
    if(i < 4) await waitFor(`!!document.querySelector(".fc-quiz-page .fc-action-opts .fc-opt.on")`);
    await page.evaluate(`(() => { const b = document.getElementById("fcNext"); if(b) b.click(); return true; })()`);
    await sleep(110);
  }
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-lesson-mini-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);
  const waitFor = async (expr, timeout = 9000) => {
    const t0 = Date.now();
    while(Date.now() - t0 < timeout){
      try{ if(await page.evaluate(expr)) return true; }catch(_e){}
      await sleep(90);
    }
    return false;
  };
  const nav = async url => {
    await page.send("Page.navigate", { url });
    await sleep(450);
  };
  const quiz = {};

  try{
    /* 1. 前测三选一 */
    await nav(base + "?lesson=1");
    await waitFor(`!!document.getElementById("fcStartBtn")`);
    const landingText = await page.evaluate(`document.querySelector(".fc-landing").innerText`);
    check("课堂首页：文案已改为三选一 / 不查情报", /卖 \/ 加工 \/ 扔/.test(landingText) && /不查情报/.test(landingText));
    await page.evaluate(`document.getElementById("fcStartBtn").click(); true`);
    await waitFor(`!!document.getElementById("fcPreStart")`);
    const preIntroText = await page.evaluate(`document.querySelector(".fc-card").innerText`);
    check("前测说明：只提示三选一，不要求先选依据", /卖 \/ 加工 \/ 扔/.test(preIntroText) && !/先选.*依据/.test(preIntroText) && !/两问/.test(preIntroText));
    await page.evaluate(`document.getElementById("fcPreStart").click(); true`);
    await waitFor(`(() => { const i=document.querySelector(".fc-quiz-page .fc-scene img.item-art-img"); return !!(i && i.complete); })()`);
    const preArt = await page.evaluate(`(() => { const i=document.querySelector(".fc-quiz-page .fc-scene img.item-art-img"); return { ok:!!i && i.complete && i.naturalWidth>0, src:i ? i.getAttribute("src") : "", item:i ? i.dataset.item : "" }; })()`);
    check("前测题面显示对应货品插画", preArt.ok && /^\.\/art\/items\/[a-zA-Z0-9_-]+\.svg$/.test(preArt.src) && !!preArt.item, preArt.item);
    await answerQuiz(page, waitFor, "pre", quiz);
    const preChecks = ["pre0", "pre1", "pre2", "pre3", "pre4"].map(k => quiz[k]).filter(Boolean);
    check("前测 5 题：每题仅 3 个动作按钮（直接卖 / 加工出售 / 扔掉），无依据区、无禁用",
      preChecks.length === 5 && preChecks.every(x => x.n === 3 && x.labelsOk && x.basisBoxes === 0 && x.disabled === 0 && x.noBasisPrompt));
    await waitFor(`!!document.getElementById("fcStartGame")`);
    check("前测提交后进入开张准备页", await page.evaluate(`!!document.getElementById("fcStartGame")`));

    /* 2. 七日经营：极简三动作，无情报/依据/五章 */
    await page.evaluate(`document.getElementById("fcStartGame").click(); true`);
    await waitFor(`!!document.querySelector(".v428-board .act-grid")`);
    const day1 = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".v428-board .bay")];
      return {
        bays: bays.length,
        actsPerBay: bays.map(b => b.querySelectorAll(".act").length),
        actIds: [...new Set([...document.querySelectorAll(".v428-board .act")].map(a => a.dataset.a))].sort(),
        disabledActs: [...document.querySelectorAll(".v428-board .act")].filter(a => a.disabled).length,
        basisRows: document.querySelectorAll(".basis-row, .basis-chip").length,
        focusBtns: document.querySelectorAll(".focus-btn").length,
        intel: document.querySelectorAll(".intel-panel, .intel-btn, .decide, .ask-manager-btn").length,
        lessonHud: !!document.querySelector(".lesson-hud"),
        fullHudTools: !!document.getElementById("ruleBtn") || !!document.getElementById("achBtn")
          || !!document.getElementById("logHudBtn") || !!document.getElementById("marketBtn"),
        text: document.querySelector(".v428-board").innerText || ""
      };
    })()`);
    check("课堂经营页：3 张货卡，每卡只有卖 / 加工 / 扔 3 个动作且可直接点",
      day1.bays === 3 && day1.actsPerBay.every(n => n === 3) && day1.actIds.join(",") === "discard,process,sell"
      && day1.disabledActs === 0,
      `bays=${day1.bays} acts=${day1.actsPerBay.join("/")} ids=${day1.actIds.join(",")}`);
    check("课堂经营页：无依据区、无查情报/问店长、无小店专属情报栏",
      day1.basisRows === 0 && day1.focusBtns === 0 && day1.intel === 0
      && !/查这件|问店长|先选依据|五选一|五枚/.test(day1.text));
    const day1Art = await page.evaluate(`(() => {
      const imgs = [...document.querySelectorAll(".v428-board .bay .specimen-art img.item-art-img")];
      return { n:imgs.length, loaded:imgs.filter(i => i.complete && i.naturalWidth>0).length, dataUri:imgs.some(i => /^data:image/.test(i.getAttribute("src")||"")) };
    })()`);
    check("课堂经营页：每张货卡显示对应货品插画", day1Art.n === day1.bays && day1Art.loaded === day1Art.n && !day1Art.dataUri, `${day1Art.loaded}/${day1Art.n}`);
    check("课堂经营页：使用课堂 HUD（含计时），不显示手册/成就/日志/行情",
      day1.lessonHud && !day1.fullHudTools);

    let day1NightCheck = null;
    for(let day = 1; day <= 7; day++){
      if(day > 1){
        await waitFor(`!!document.querySelector(".v428-board .act-grid")`);
        const info = await page.evaluate(`(() => {
          const bays = [...document.querySelectorAll(".v428-board .bay")];
          return {
            dayText: (document.querySelector(".lesson-hud .day-chip") || {}).textContent || "",
            bays: bays.length,
            actsPerBay: bays.map(b => b.querySelectorAll(".act").length),
            badActs: [...document.querySelectorAll(".v428-board .act")].filter(a => !["sell","process","discard"].includes(a.dataset.a)).length
          };
        })()`);
        const expected = day === 6 ? 5 : 3;
        check(`第 ${day} 天：${expected} 张货卡，每卡仅三选一、无退货/先放着`,
          info.bays === expected && info.actsPerBay.every(n => n === 3) && info.badActs === 0,
          `bays=${info.bays} acts=${info.actsPerBay.join("/")}`);
      }
      /* 按货品名选一个不会提前终局的处置（安全→卖、微生物/临界→加工、毒素/致命→扔），把 7 天走完 */
      const bayNames = await page.evaluate(`[...document.querySelectorAll(".v428-board .bay")].map(b => (b.querySelector(".bay-name") || {}).textContent || "")`);
      const nameToId = {};
      Object.keys(ITEMS).forEach(id => { nameToId[ITEMS[id].name] = id; });
      for(let i = 0; i < bayNames.length; i++){
        const item = ITEMS[nameToId[bayNames[i]]];
        const truth = item ? item.truth : "safe";
        const action = truth === "safe" ? "sell" : (truth === "microbe" || truth === "borderline") ? "process" : "discard";
        await page.evaluate(`(() => { const b = document.querySelector('.bay[data-bay="${i}"] .act[data-a="${action}"]'); if(b) b.click(); return true; })()`);
        await sleep(60);
        await waitFor(`!!document.querySelector('.bay[data-bay="${i}"] .act.selected')`);
      }
      await waitFor(`!!document.getElementById("confirmBatchBtn") && !document.getElementById("confirmBatchBtn").disabled`);
      await page.evaluate(`document.getElementById("confirmBatchBtn").click(); true`);
      await waitFor(`!!document.querySelector(".ledger-page")`);
      if(day === 1){
        day1NightCheck = await page.evaluate(`(() => ({
          rows: document.querySelectorAll(".flow-row").length,
          basisDt: [...document.querySelectorAll(".flow-dl dt")].filter(d => /你的依据|依据对不对/.test(d.textContent || "")).length,
          review: (document.getElementById("dayBasisReview") || {}).textContent || ""
        }))()`);
        check("日终账本：流水不展示「你的依据 / 依据对不对」，逐条复盘按三选一处置显示",
          day1NightCheck.rows === 3 && day1NightCheck.basisDt === 0
          && !/本日没有记录判断依据/.test(day1NightCheck.review),
          day1NightCheck.review.slice(0, 60));
      }
      await page.evaluate(`document.getElementById("nightBtn").click(); true`);
      if(day < 7){
        const opened = await waitFor(`!!document.getElementById("openShopBtn")`);
        if(!opened){
          const debug = await page.evaluate(`document.body.innerText.slice(0, 500)`);
          throw new Error(`第 ${day} 天夜终后未出现开门按钮：${debug}`);
        }
        await page.evaluate(`document.getElementById("openShopBtn").click(); true`);
        await sleep(120);
      }else{
        await waitFor(`!!document.getElementById("lessonPostBtn")`);
      }
    }

    /* 3. 结局 → 后测三选一 → 反馈 → 回执 */
    const endingText = await page.evaluate(`document.querySelector(".fc-ending-card").innerText`);
    check("结局页：游戏统计按三选一处置正确展示，不显示 0/0 依据准确率",
      /处置正确（三选一）/.test(endingText) && !/判断准确率（依据与处置都对）/.test(endingText));
    await page.evaluate(`document.getElementById("lessonPostBtn").click(); true`);
    await waitFor(`!!document.getElementById("fcPostStart")`);
    const postIntroText = await page.evaluate(`document.querySelector(".fc-card").innerText`);
    check("后测说明：仍为卖 / 加工 / 扔三选一", /卖 \/ 加工 \/ 扔/.test(postIntroText));
    await page.evaluate(`document.getElementById("fcPostStart").click(); true`);
    await answerQuiz(page, waitFor, "post", quiz);
    const postChecks = ["post0", "post1", "post2", "post3", "post4"].map(k => quiz[k]).filter(Boolean);
    check("后测 5 题：同样仅 3 个动作按钮，无依据区、无禁用",
      postChecks.length === 5 && postChecks.every(x => x.n === 3 && x.labelsOk && x.basisBoxes === 0 && x.disabled === 0 && x.noBasisPrompt));
    await waitFor(`!!document.getElementById("fcFbSkip")`);
    await page.evaluate(`window.confirm = () => true; document.getElementById("fcFbSkip").click(); true`);
    await waitFor(`!!document.getElementById("fcReceiptCode")`);
    const summary = await page.evaluate(`(() => ({
      receipt: document.getElementById("fcReceiptCode").value,
      scoreBig: (document.querySelector(".fc-score-big") || {}).textContent || "",
      cardText: (document.querySelector(".fc-summary-card") || {}).textContent || "",
      explain: (document.querySelector(".fc-explain") || {}).textContent || "",
      note: (document.querySelector(".fc-receipt-note") || {}).textContent || ""
    }))()`);
    check("学生总结：按 5 分制展示，只计三选一处置，不出现依据得分/后测蒙对/两问都对",
      /前测\s*\d+\s*\/\s*5/.test(summary.scoreBig) && !/\/\s*10/.test(summary.scoreBig)
      && /极简版三选一/.test(summary.cardText) && !/两问都对/.test(summary.cardText)
      && !/后测「蒙对」/.test(summary.cardText) && !/依据得分/.test(summary.cardText));
    check("答案讲解：极简版不列「首选依据」，只列可接受三选一动作",
      !/首选依据/.test(summary.explain) && /可接受动作（三选一）/.test(summary.explain));
    check("学生回执：FC1- 前缀 + 说明依据字段固定 none",
      /^FC1-/.test(summary.receipt) && /依据字段固定记为 none/.test(summary.note));

    const parsed = parseReceipt(summary.receipt);
    const payload = parsed.ok ? parsed.payload : null;
    check("FC1- 回执内容：前后测均为 [none, 三选一动作]，游戏摘要 ba=0、23 次判断",
      parsed.ok && payload.pre.length === 5 && payload.post.length === 5
      && payload.pre.concat(payload.post).every(p => p[0] === "none" && MINI_ACTION_IDS.includes(p[1]))
      && payload.game && payload.game.ba === 0 && payload.game.j === 23 && payload.game.dc > 0,
      parsed.ok ? `j=${payload.game.j} ba=${payload.game.ba} dc=${payload.game.dc}` : parsed.reason);

    /* 4. 教师端结果页：5 份极简回执也能兼容统计并展示映射口径 */
    if(payload){
      const codes = ["K-AAAB", "K-AABC", "K-AABD", "K-AABE", "K-AABF"];
      const records = codes.map((code, i) => {
        const p = JSON.parse(JSON.stringify(payload));
        p.aid = `fcl_20261225_mini_${String(i).padStart(6, "0")}`;
        p.id = code;
        p.d = "2026-12-25";
        p.fb = [5, 2, 4, 4, 1];
        return recordFromPayload(JSON.parse(JSON.stringify(p)), Date.now());
      });
      const store = { v:1, updatedAt:Date.now(), settings:{ className:"极简测试班", testDate:"2026-12-25", presentCount:5, deviceCount:5 }, records };
      await nav(base);
      await page.evaluate(`localStorage.setItem(${JSON.stringify(FC.storeKey)}, ${JSON.stringify(JSON.stringify(store))}); true`);
      await nav(base + "?lesson=result");
      await waitFor(`!!document.getElementById("fcReport")`);
      const reportText = await page.evaluate(`document.getElementById("fcReport").innerText`);
      check("教师报告：自动识别极简口径，5 分制、依据标未测、写明 FC1 映射规则",
        /5 分制/.test(reportText) && /未测（极简版不选依据，FC1 记为 none）/.test(reportText)
        && /FC1- 编码与统计口径/.test(reportText) && /直接卖→sell/.test(reportText)
        && /扔掉→discard/.test(reportText) && /判断得分率（三选一处置，÷5）/.test(reportText)
        && /5 个计分点（三选一处置）/.test(reportText));
      await page.evaluate(`document.getElementById("fcTabDetail").click(); true`);
      await sleep(150);
      const detail = await page.evaluate(`(() => ({
        metrics: (document.querySelector("#fcPanelDetail .fc-metrics") || {}).textContent || "",
        perQ: (document.querySelector("#fcPanelDetail .fc-two-col") || {}).textContent || "",
        raw: (document.querySelector("#fcPanelDetail") || {}).textContent || ""
      }))()`);
      check("教师详情：核心指标不显示依据得分率，逐题按三选一处置，原始表 /5",
        /判断得分率（三选一）/.test(detail.metrics) && !/依据得分率/.test(detail.metrics)
        && /正确动作（三选一）/.test(detail.perQ) && !/依据命中/.test(detail.perQ)
        && /前测总分（\/5）/.test(detail.raw) && !/前测依据/.test(detail.raw));
    }

    /* 5. 小店经营不受影响：仍有五依据 + 五处置 + 情报栏 */
    await nav(base);
    await waitFor(`!!document.getElementById("startBtn")`);
    await page.evaluate(`document.getElementById("startBtn").click(); true`);
    await waitFor(`!!document.querySelector(".inspect-btn")`);
    await page.evaluate(`(() => {
      [...document.querySelectorAll(".inspect-btn")].forEach(b => b.click());
      const start = document.getElementById("startDisposeBtn");
      if(start && !start.disabled) start.click();
      return true;
    })()`);
    await waitFor(`!!document.querySelector(".v428-board .act-grid")`);
    const normal = await page.evaluate(`(() => {
      const bays = [...document.querySelectorAll(".v428-board .bay")];
      return {
        bays: bays.length,
        actsPerBay: bays.map(b => b.querySelectorAll(".act").length),
        actIds: [...new Set([...document.querySelectorAll(".v428-board .act")].map(a => a.dataset.a))].sort(),
        basisRows: document.querySelectorAll(".basis-row").length,
        intelPanel: document.querySelectorAll(".decide .intel-panel").length,
        lessonMini: !!document.querySelector(".lesson-mini"),
        lessonHud: !!document.querySelector(".lesson-hud")
      };
    })()`);
    check("小店经营：仍为五依据 + 五处置（含退货/先放着）+ 情报栏，未被极简版改动",
      normal.bays === 3 && normal.actsPerBay.every(n => n === 5)
      && normal.actIds.join(",") === "discard,keep,process,ret,sell"
      && normal.basisRows === 3 && normal.intelPanel === 1
      && !normal.lessonMini && !normal.lessonHud,
      `acts=${normal.actIds.join(",")} basisRows=${normal.basisRows} intel=${normal.intelPanel}`);

    /* 6. ?rescue=1 仍可正常加载 */
    await nav(base + "?rescue=1");
    await sleep(400);
    const rescueOk = await page.evaluate(`document.body.innerText.length > 80 && !document.body.innerText.includes("Cannot read")`);
    check("?rescue=1 复核台仍正常加载", rescueOk);
  }finally{
    try{ page.close(); }catch(_e){}
    try{ proc.kill("SIGKILL"); }catch(_e){}
    try{ await new Promise(r => server.close(r)); }catch(_e){}
    try{ fs.rmSync(profile, { recursive:true, force:true }); }catch(_e){}
  }
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
}

main().catch(err => { console.error(err); process.exit(1); });
