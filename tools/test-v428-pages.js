/* v4.28 A 批独立页冒烟：成就墙 / 结局图鉴 / 致命结局 / 规则手册 / 专项训练 /
   诊断教练 / 科普依据 / 病害档案（含详情）/ 决策日志 / 市场行情
   用法：npm run build && node tools/test-v428-pages.js（需要本机 Chrome） */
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
  const port = 9900 + Math.floor(Math.random() * 180);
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

function seedData(){
  const mkLog = i => ({
    day:1 + Math.floor((i - 1) / 3), id:`货品#${i}`, truth:i % 5 === 0 ? "toxin" : i % 4 === 0 ? "borderline" : "safe",
    action:i % 5 === 0 ? "process" : i % 4 === 0 ? "keep" : "sell", correct:i % 5 !== 0 && i % 4 !== 0,
    note:i % 5 === 0 ? "加工出售后，收摊复盘时才发现毒素型" : "按当下线索处置",
    intel:i % 3 === 0 ? ["送检"] : [], delta:{ h:0, t:0, p:i % 5 === 0 ? -6 : 3 },
    basisLabel:i % 2 ? "闻着没坏" : "送检确认", basisCorrect:i % 2 === 1, guessedRight:i === 7, waste:i === 9,
    agent:i % 5 === 0 ? "黄曲霉 / 黄曲霉毒素 B1" : "采后生理 · 失水", source:"GB 2761"
  });
  return {
    qcr_ach: JSON.stringify({
      first_test:{ unlocked:true, ts:Date.now() },
      lethal_saved:{ unlocked:true, ts:Date.now() },
      no_waste:{ unlocked:true, ts:Date.now() },
      season_runner:{ unlocked:true, ts:Date.now() }
    }),
    qcr_ach_per: JSON.stringify({ lethalDiscarded:["x"], seasonsCleared:["autumn"], lethalMetUnique:["a","b"] }),
    qcr_endings: JSON.stringify({ health:true, a:true, s:true, lethal:true }),
    qcr_dossier: JSON.stringify({
      "断面发红的甘蔗":{ agent:"节菱孢霉 / 3-硝基丙酸", source:"", ts:Date.now() },
      "泡了一夜的黑木耳":{ agent:"唐菖蒲伯克霍尔德菌 / 米酵菌酸", source:"", ts:Date.now() },
      "蓝斑韭菜":{ agent:"农药残留（腐霉利等）", source:"", ts:Date.now() },
      "发芽花生":{ agent:"黄曲霉 / 黄曲霉毒素 B1", source:"", ts:Date.now() }
    }),
    qcr_history: JSON.stringify([{
      id:"a", ending:"街坊都知道你", grade:"A", ts:Date.now(), H:64, P:31, T:66, day:7, season:"autumn",
      journal:["第1天 · 顺利开张","第7天 · 收摊"],
      mistakes:[{ day:2, name:"断面发红的甘蔗", action:"sell", truth:"lethal" }],
      log:Array.from({ length:12 }, (_, i) => mkLog(i + 1)),
      stats:{ intel:3, wasteSafe:1, accidents:0, kept:2 },
      priceHistory:[{ day:1, mod:1 },{ day:2, mod:1.02 },{ day:3, mod:1.05 },{ day:4, mod:0.98 }]
    }]),
    qcr_train: JSON.stringify({ fungus:{ right:3, total:4 }, toxin:{ right:1, total:2 }, residue:{ right:2, total:5 } })
  };
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v428-pages-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);
  const waitFor = async (expr, timeout = 7000) => {
    const t0 = Date.now();
    while(Date.now() - t0 < timeout){
      try{ if(await page.evaluate(expr)) return true; }catch(_e){}
      await sleep(90);
    }
    return false;
  };
  const reloadWithSeed = async () => {
    await page.send("Page.navigate", { url:base });
    await sleep(500);
    const seed = seedData();
    const js = Object.entries(seed).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("");
    await page.evaluate(js + "true");
    await page.send("Page.navigate", { url:base });
    await sleep(800);
  };
  const openMenu = async () => {
    await waitFor(`!!document.getElementById("homeMenuBtn")`);
    await page.evaluate(`document.getElementById("homeMenuBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ov-page")`);
  };
  const openFromMenu = async id => {
    if(!await page.evaluate(`!!document.querySelector(".ov-page")`)) await openMenu();
    await page.evaluate(`document.getElementById(${JSON.stringify(id)}).click(); true`);
  };
  const backHome = async () => {
    await page.evaluate(`document.querySelector(".p-page #pBack") && document.querySelector(".p-page #pBack").click(); true`);
    await sleep(200);
  };

  try{
    await reloadWithSeed();

    /* 0) 纸底令牌 */
    const home = await page.evaluate(`(() => ({
      scenes:document.querySelectorAll(".rescue-scene").length,
      feats:document.querySelectorAll(".main-feat").length,
      steps:document.querySelectorAll(".class-step").length,
      topics:document.querySelectorAll(".class-topics span").length,
      rail:document.querySelectorAll(".home-rail .rail-item").length,
      all:!!document.getElementById("railAll"),
      foldOpen:document.getElementById("homeMoreFold")?.classList.contains("open"),
      railH:document.querySelector(".home-rail-wrap")?.getBoundingClientRect().height || 0,
      hScroll:document.documentElement.scrollWidth > innerWidth + 1
    }))()`);
    check("首页新版：3 场景 + 3 卖点 + 3 课堂步骤 + 4 主题 + 6 玩法常驻",
      home.scenes === 3 && home.feats === 3 && home.steps === 3 && home.topics === 4 && home.rail === 6 && home.all && home.foldOpen && home.railH > 30 && !home.hScroll, JSON.stringify(home));
    await openMenu();
    const tokens = await page.evaluate(`(() => {
      const el = document.querySelector(".ov-page");
      const cs = getComputedStyle(el);
      return { paper:cs.getPropertyValue("--p-paper").trim(), card:cs.getPropertyValue("--p-card").trim(), card2:cs.getPropertyValue("--p-card-2").trim() };
    })()`);
    check("纸底令牌已落到 #EFE9DA / #FBF5E6 / #FCF8EE", tokens.paper.toUpperCase() === "#EFE9DA" && tokens.card.toUpperCase() === "#FBF5E6" && tokens.card2.toUpperCase() === "#FCF8EE", JSON.stringify(tokens));

    /* 1) 总览：9 个施工中入口全部转正 */
    const ov = await page.evaluate(`(() => {
      const ids = ["ovAch","ovGal","ovDossier","ovLog","ovTrain","ovCoach","ovSrc","ovMarket","ovRule","ovPhoto","ovAiManager"];
      return {
        missing:ids.filter(id => !document.getElementById(id)),
        wip:[...document.querySelectorAll(".ov-item[data-wip]")].map(x => x.id),
        pending:[...document.querySelectorAll(".ov-groups .ov-badge")].filter(x => /待上线/.test(x.textContent)).map(x => x.textContent),
        sub:document.querySelector(".ov-sub")?.textContent || ""
      };
    })()`);
    check("总览 11 个 A 批相关入口齐全", ov.missing.length === 0, ov.missing.join(","));
    check("总览不再有「施工中 / 待上线」入口", ov.wip.length === 0 && ov.pending.length === 0, `${ov.wip.join(",")} ${ov.pending.join(",")}`);

    /* 2) 成就墙 */
    await openFromMenu("ovAch");
    await waitFor(`!!document.getElementById("pageAchievements")`);
    const ach = await page.evaluate(`(() => ({
      cards:document.querySelectorAll("#achGrid .pg-ach-card").length,
      tabs:[...document.querySelectorAll("#pageAchievements .pg-tab")].map(x => x.textContent.trim()),
      lit:document.querySelectorAll("#achGrid .pg-ach-card.lit").length,
      stamp:document.querySelector("#pageAchievements .p-stamp")?.innerText || "",
      banner:document.getElementById("achBanner")?.innerText || "",
      hasLethalCard:!!document.querySelector('#achGrid .pg-ach-card[data-ach="lethal_warned"]'),
      hasBars:!!document.querySelector("#achGrid .pg-ach-prog")
    }))()`);
    check("成就墙全部视图 12 张卡 + 4 个分类（lethal_warned 收进横条）", ach.cards === 12 && ach.tabs.length === 4 && !ach.hasLethalCard && !ach.hasBars, JSON.stringify(ach.tabs));
    check("成就墙按存档显示已点亮 4/13", ach.lit === 4 && /4 \/ 13/.test(ach.stamp), ach.stamp.replace(/\n/g, " "));
    check("成就墙隐藏成就横条提示规则手册", /规则手册/.test(ach.banner), ach.banner);
    await page.evaluate(`document.querySelector('#pageAchievements .pg-tab[data-tier="隐藏"]').click(); true`);
    await sleep(120);
    const hiddenInfo = await page.evaluate(`(() => {
      const cards = [...document.querySelectorAll("#achGrid .pg-ach-card")];
      const lethal = cards.find(c => c.dataset.ach === "lethal_warned");
      return { n:cards.length, lethalTitle:lethal ? lethal.querySelector("h3").textContent : "" };
    })()`);
    check("成就墙分类筛选：隐藏 5 枚，lethal_warned 标题仍遮为 ？？？", hiddenInfo.n === 5 && hiddenInfo.lethalTitle === "？？？", JSON.stringify(hiddenInfo));
    await backHome();

    /* 3) 结局图鉴 + 结局详情 + 致命结局特页 */
    await openFromMenu("ovGal");
    await waitFor(`!!document.getElementById("pageEndings")`);
    const end = await page.evaluate(`(() => ({
      cards:document.querySelectorAll("#endGrid .pg-end-card").length,
      lit:document.querySelectorAll("#endGrid .pg-end-card.lit").length,
      lethal:!!document.querySelector('#endGrid .pg-end-card[data-ending-id="lethal"]')
    }))()`);
    check("结局图鉴 13 张卡，点亮 4 张，含致命结局入口", end.cards === 13 && end.lit === 4 && end.lethal, JSON.stringify(end));
    await page.evaluate(`document.querySelector('#endGrid .pg-end-card[data-ending-id="a"]').click(); true`);
    await waitFor(`!!document.getElementById("pageEndingDetail")`);
    check("结局详情页可打开", await page.evaluate(`/街坊都知道你|A/.test(document.getElementById("pageEndingDetail").innerText)`));
    await page.evaluate(`document.querySelector("#pageEndingDetail #pBack").click(); true`);
    await waitFor(`!!document.getElementById("pageEndings")`);
    await page.evaluate(`document.querySelector('#endGrid .pg-end-card[data-ending-id="lethal"]').click(); true`);
    await waitFor(`!!document.querySelector(".p-lethal")`);
    const lethal = await page.evaluate(`(() => ({
      title:document.querySelector(".p-lethal h1")?.textContent || "",
      again:!!document.getElementById("lethalAgain"),
      src:!!document.getElementById("lethalSource"),
      dark:!!document.querySelector(".pg-lethal-dark"),
      remember:(document.querySelector(".pg-lethal-remember")?.innerText || "")
    }))()`);
    check("致命结局特页（公益警示单）渲染完整", lethal.title === "那口没救回来的" && lethal.again && lethal.src && lethal.dark && /黑木耳/.test(lethal.remember), lethal.title);
    await page.evaluate(`document.getElementById("lethalSource").click(); true`);
    await waitFor(`!!document.getElementById("pageSources")`);
    check("致命结局 → 官方科普依据可跳转", await page.evaluate(`/酵米面|米酵菌酸/.test(document.querySelector(".pg-src-card.focus")?.innerText || "")`));
    await backHome();

    /* 4) 规则手册 */
    await openFromMenu("ovRule");
    await waitFor(`!!document.getElementById("pageRulebook")`);
    const rule = await page.evaluate(`(() => ({
      states:document.querySelectorAll(".pg-state-card").length,
      rows:document.querySelectorAll(".pg-rule-row").length,
      locked:document.querySelectorAll(".pg-rule-row.lock").length,
      stamp:document.querySelector("#pageRulebook .p-stamp")?.innerText || ""
    }))()`);
    check("规则手册五状态 + 7 条规则（未开局 4 解锁 / 3 锁定）", rule.states === 5 && rule.rows === 7 && rule.locked === 3 && /4 \/ 7/.test(rule.stamp), JSON.stringify(rule));
    check("规则手册不再放科普依据跳转按钮", await page.evaluate(`!document.getElementById("ruleToSources")`));
    await backHome();

    /* 5) 科普依据 */
    await openFromMenu("ovSrc");
    await waitFor(`!!document.getElementById("pageSources")`);
    const src1 = await page.evaluate(`({ cards:document.querySelectorAll("#srcGrid .pg-src-card").length, tabs:document.querySelectorAll("#srcTabs .pg-tab").length, more:!!document.getElementById("srcToggle") })`);
    check("科普依据默认 6 条 + 等级筛选 + 展开按钮", src1.cards === 6 && src1.tabs >= 4 && src1.more, JSON.stringify(src1));
    await page.evaluate(`document.getElementById("srcToggle").click(); true`);
    await sleep(150);
    const srcAll = await page.evaluate(`document.querySelectorAll("#srcGrid .pg-src-card").length`);
    check("科普依据展开全部 16 条", srcAll === 16, String(srcAll));
    await backHome();

    /* 6) 专项训练 */
    await openFromMenu("ovTrain");
    await waitFor(`!!document.getElementById("pageTraining")`);
    const train = await page.evaluate(`({
      cats:document.querySelectorAll(".pg-train-card").length,
      sample:document.querySelectorAll(".pg-sample-opt").length,
      stat:document.querySelector(".pg-train-stat b")?.textContent || ""
    })`);
    check("专项训练 3 个类别 + 随堂示例 + 正确率", train.cats === 3 && train.sample === 3 && /75%/.test(train.stat), JSON.stringify(train));
    await page.evaluate(`document.querySelector('.pg-sample-opt[data-a="sell"]').click(); true`);
    await sleep(100);
    check("训练示例即时判分并给解析", await page.evaluate(`/判断|解析|知识点/.test(document.getElementById("sampleRes").innerText)`));
    await page.evaluate(`document.querySelector('[data-start="fungus"]').click(); true`);
    await waitFor(`!!document.querySelector(".pg-quiz")`);
    const quiz = await page.evaluate(`({ opts:document.querySelectorAll(".pg-quiz .pg-opt").length, head:document.querySelector(".pg-quiz-head")?.innerText || "" })`);
    check("进入真菌专场题目（3 个处置选项）", quiz.opts === 3 && /1 \/ 6/.test(quiz.head), JSON.stringify(quiz));
    await page.evaluate(`document.querySelector(".pg-quiz .pg-opt").click(); true`);
    await waitFor(`!!document.getElementById("quizRes")`);
    check("答题后显示对错与知识点", await page.evaluate(`/判断|知识点/.test(document.getElementById("quizRes").innerText)`));
    await page.evaluate(`document.querySelector("#pageTraining #pBack").click(); true`);
    await sleep(150);
    check("训练中返回回到类别选择", await page.evaluate(`document.querySelectorAll(".pg-train-card").length === 3`));
    await backHome();

    /* 7) 诊断教练 */
    await openFromMenu("ovCoach");
    await waitFor(`!!document.getElementById("pageCoach")`);
    const coach = await page.evaluate(`({
      opts:document.querySelectorAll(".pg-coach-opt").length,
      jump:document.querySelectorAll(".pg-jump").length,
      tag:document.getElementById("coachSceneTag")?.textContent || "",
      cite:!!document.getElementById("coachAskPage")
    })`);
    check("诊断教练：场景 + 3 个回答 + 三种思维跳跃", coach.opts === 3 && coach.jump === 3 && !!coach.tag, JSON.stringify(coach));
    const tagBefore = coach.tag;
    await page.evaluate(`document.querySelector('.pg-coach-opt[data-k="A"]').click(); true`);
    await sleep(100);
    check("选择回答后给出教练反馈", await page.evaluate(`/想通|差一点/.test(document.getElementById("coachFeedback").innerText)`));
    await page.evaluate(`document.getElementById("coachSubmit").click(); true`);
    await sleep(200);
    const tagAfter = await page.evaluate(`document.getElementById("coachSceneTag").textContent`);
    check("提交后可进入下一问", tagAfter !== tagBefore, `${tagBefore} → ${tagAfter}`);
    await page.evaluate(`document.getElementById("coachQPage").value="花生发霉后黄曲霉毒素耐热吗"; document.getElementById("coachAskPage").click(); true`);
    await sleep(200);
    check("具体问题走本地检索并给回答", await page.evaluate(`/回答|依据不足/.test(document.getElementById("coachAnsPage").textContent)`));
    await backHome();

    /* 8) 病害档案 + 详情 */
    await openFromMenu("ovDossier");
    await waitFor(`!!document.getElementById("pageDossier")`);
    const dos = await page.evaluate(`({
      cards:document.querySelectorAll("#dosGrid .pg-dos-card").length,
      lit:document.querySelectorAll("#dosGrid .pg-dos-card.lit").length,
      locked:document.querySelectorAll("#dosGrid .pg-dos-card.lock").length,
      stamp:document.querySelector("#pageDossier .p-stamp")?.innerText || "",
      tabs:document.querySelectorAll("#dosTabs .pg-tab").length
    })`);
    check("病害档案 57 种分页（首页 18 张）+ 已收录 4/57", dos.cards === 18 && dos.lit === 4 && dos.locked === 14 && /4 \/ 57/.test(dos.stamp) && dos.tabs === 5, JSON.stringify(dos));
    await page.evaluate(`(() => { const i = document.getElementById("dosSearch"); i.value = "甘蔗"; i.dispatchEvent(new Event("input", {bubbles:true})); return true; })()`);
    await sleep(180);
    await page.evaluate(`document.querySelector('#dosGrid .pg-dos-card[data-item="sugarcane"]').click(); true`);
    await waitFor(`!!document.getElementById("pageDossierDetail")`);
    const dd = await page.evaluate(`({
      title:document.querySelector("#pageDossierDetail h1")?.textContent || "",
      receipt:!!document.querySelector("#pageDossierDetail .pg-receipt-card"),
      seal:document.querySelector("#pageDossierDetail .pg-seal")?.textContent || "",
      code:/TH-\\d+/.test(document.getElementById("pageDossierDetail").innerText),
      advice:(document.querySelector(".pg-dos-advice")?.innerText || "")
    })`);
    check("病害详情页（红心甘蔗案例）档案编号 + 送检回执 + 建议", dd.title === "断面发红的甘蔗" && dd.receipt && /检验专用章/.test(dd.seal) && dd.code && /整批销毁/.test(dd.advice), dd.title);
    await page.evaluate(`document.querySelector("#pageDossierDetail #pBack").click(); true`);
    await waitFor(`!!document.getElementById("pageDossier")`);
    check("病害档案搜索命中红心甘蔗", await page.evaluate(`document.querySelectorAll("#dosGrid .pg-dos-card").length === 1 && /断面发红的甘蔗/.test(document.querySelector("#dosGrid").innerText)`));
    await page.evaluate(`(() => { const i = document.getElementById("dosSearch"); i.value = ""; i.dispatchEvent(new Event("input", {bubbles:true})); return true; })()`);
    await sleep(150);
    await page.evaluate(`document.getElementById("dosNext").click(); true`);
    await sleep(150);
    const page2 = await page.evaluate(`document.querySelector(".pg-dos-pageinfo")?.textContent || ""`);
    check("病害档案翻页到 19–36", /19–36/.test(page2), page2);
    await backHome();

    /* 9) 决策日志 */
    await openFromMenu("ovLog");
    await waitFor(`!!document.getElementById("pageLog")`);
    const log = await page.evaluate(`({
      rows:document.querySelectorAll(".pg-log-row").length,
      head:document.getElementById("logHeadTitle")?.textContent || "",
      days:[...new Set([...document.querySelectorAll(".pg-log-time")].map(x => x.textContent.trim().split("\\n")[0]))],
      lessons:document.querySelectorAll(".pg-lesson").length,
      stamp:document.querySelector("#pageLog .p-stamp")?.innerText || "",
      txt:!document.getElementById("logExportTxt")?.disabled,
      json:!document.getElementById("logExportJson")?.disabled
    })`);
    check("决策日志按天过滤（第 4 天 3 单）+ 3 个教训 + 可导出", log.rows === 3 && log.lessons === 3 && log.txt && log.json && /第 4 天流水/.test(log.head) && log.days.every(d => /第 4 天/.test(d)), JSON.stringify(log));
    await backHome();
    /* 决策日志节选：同一天 10 单时只先给 8 条，再展开全部 */
    await page.evaluate(`(() => {
      const h = JSON.parse(localStorage.getItem("qcr_history"));
      const base = h[0].log[0];
      h[0].log = Array.from({ length: 10 }, (_, i) => Object.assign({}, base, { day:4, id:"货品#" + (i + 1) }));
      localStorage.setItem("qcr_history", JSON.stringify(h));
      return true;
    })()`);
    await page.send("Page.navigate", { url:base }); await sleep(700);
    await openFromMenu("ovLog");
    await waitFor(`!!document.getElementById("pageLog")`);
    const ex1 = await page.evaluate(`({ rows:document.querySelectorAll(".pg-log-row").length, head:document.getElementById("logHeadTitle").textContent, toggle:!!document.getElementById("logToggle") })`);
    await page.evaluate(`document.getElementById("logToggle").click(); true`);
    await sleep(120);
    const ex2 = await page.evaluate(`({ rows:document.querySelectorAll(".pg-log-row").length, head:document.getElementById("logHeadTitle").textContent })`);
    check("决策日志节选 8 条 + 展开全部 10 条", ex1.rows === 8 && ex1.toggle && /节选 8 单 \/ 共 10 单/.test(ex1.head) && ex2.rows === 10 && /共 10 单/.test(ex2.head), JSON.stringify({ ex1, ex2 }));
    await reloadWithSeed();

    /* 10) 市场行情 */
    await openFromMenu("ovMarket");
    await waitFor(`!!document.getElementById("pageMarket")`);
    const mkt = await page.evaluate(`({
      svg:!!document.querySelector(".pg-mkt-chart"),
      paths:document.querySelectorAll(".pg-mkt-chart path").length,
      events:document.querySelectorAll(".pg-mkt-event").length,
      trends:document.querySelectorAll(".pg-mkt-trends span").length,
      more:!!document.getElementById("mktInsightBtn")
    })`);
    check("市场行情 3 条菜价曲线 + 3 个趋势 + 季节事件", mkt.svg && mkt.paths === 3 && mkt.trends === 3 && mkt.events >= 3 && mkt.more, JSON.stringify(mkt));
    await page.evaluate(`document.getElementById("mktInsightBtn").click(); true`);
    await sleep(80);
    check("明日行情内参可展开", await page.evaluate(`!document.getElementById("mktInsightMore").hidden`));
    await backHome();

    /* 11) 拍照辅助 / AI 店长（v4.29 起为独立页） / 能力雷达独立页 */
    await openFromMenu("ovPhoto");
    await waitFor(`!!document.getElementById("pagePhoto")`);
    check("拍照辅助打开独立页", await page.evaluate(`/拍照|手动/.test(document.querySelector(".photo-page")?.innerText || "")`));
    await backHome();
    await openFromMenu("ovAiManager");
    await waitFor(`!!document.getElementById("pageManager")`);
    check("AI 店长打开独立页", await page.evaluate(`/店长|本地/.test(document.querySelector(".manager-page")?.innerText || "")`));
    await backHome();
    await openFromMenu("ovRadar");
    await waitFor(`!!document.getElementById("pageRadar")`);
    const radarPage = await page.evaluate(`({
      axes:["真菌毒素","微生物","保质期","农残","机械伤","标签"].filter(n => (document.querySelector("#pageRadar .radar-svg")?.textContent || "").includes(n)).length,
      svg:!!document.querySelector("#pageRadar .radar-svg"),
      strong:!!document.querySelector("#pageRadar .pg-radar-card.strong"),
      train:!!document.getElementById("radarTrainBtn")
    })`);
    check("能力雷达独立页：六维 + SVG + 强项/补强", radarPage.axes === 6 && radarPage.svg && radarPage.strong && radarPage.train, JSON.stringify(radarPage));
    await backHome();

    /* 12) 移动端 390 宽：逐个页面检查横向溢出 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:390, height:844, deviceScaleFactor:2, mobile:true });
    await page.send("Page.navigate", { url:base });
    await sleep(700);
    await openMenu();
    const pageIds = ["ovAch","ovGal","ovRule","ovTrain","ovCoach","ovSrc","ovDossier","ovLog","ovMarket","ovRadar"];
    const over = [];
    for(const id of pageIds){
      if(!await page.evaluate(`!!document.querySelector(".ov-page")`)) await openMenu();
      await page.evaluate(`document.getElementById(${JSON.stringify(id)}).click(); true`);
      await waitFor(`!!document.querySelector(".p-page")`);
      await sleep(120);
      const r = await page.evaluate(`(() => {
        const p = document.querySelector(".p-page");
        if(!p) return { id:${JSON.stringify(id)}, missing:true };
        const vw = window.innerWidth;
        let maxR = 0;
        p.querySelectorAll("*").forEach(el => {
          if(el.closest("svg") && el.tagName !== "svg") return;
          const b = el.getBoundingClientRect();
          if(b.width > 0 && b.right > maxR) maxR = b.right;
        });
        return { id:${JSON.stringify(id)}, vw, maxR:Math.round(maxR), sw:p.scrollWidth, cw:p.clientWidth };
      })()`);
      if(r.missing || r.maxR > r.vw + 2 || r.sw > r.cw + 2) over.push(r);
      await backHome();
    }
    check("移动端 390px 九个页面无横向溢出", over.length === 0, JSON.stringify(over));
    /* 手机宽度补测：首页 + 致命结局特页（其余改版页由 smoke/test-art 390 覆盖） */
    const home390 = await page.evaluate(`({ hScroll:document.documentElement.scrollWidth > innerWidth + 1, hero:!!document.querySelector(".hero-sign") })`);
    if(!await page.evaluate(`!!document.querySelector(".ov-page")`)) await openMenu();
    await page.evaluate(`document.getElementById("ovGal").click(); true`);
    await waitFor(`!!document.getElementById("pageEndings")`);
    await page.evaluate(`document.querySelector('#endGrid .pg-end-card[data-ending-id="lethal"]').click(); true`);
    await waitFor(`!!document.querySelector(".p-lethal")`);
    const lethal390 = await page.evaluate(`(() => { const p = document.querySelector(".p-lethal"); return { hScroll:document.documentElement.scrollWidth > innerWidth + 1, sw:p.scrollWidth, cw:p.clientWidth }; })()`);
    check("移动端 390px 首页 / 致命结局特页无横向溢出", !home390.hScroll && home390.hero && !lethal390.hScroll && lethal390.sw <= lethal390.cw + 2, JSON.stringify({ home390, lethal390 }));
    await page.send("Emulation.clearDeviceMetricsOverride");

    /* 13) 致命结局「重新开一局」回到经营页 */
    await page.send("Emulation.setDeviceMetricsOverride", { width:1440, height:1000, deviceScaleFactor:1, mobile:false });
    await page.send("Page.navigate", { url:base });
    await sleep(700);
    await openMenu();
    await page.evaluate(`document.getElementById("ovGal").click(); true`);
    await waitFor(`!!document.getElementById("pageEndings")`);
    await page.evaluate(`document.querySelector('#endGrid .pg-end-card[data-ending-id="lethal"]').click(); true`);
    await waitFor(`!!document.getElementById("lethalAgain")`);
    await page.evaluate(`document.getElementById("lethalAgain").click(); true`);
    const started = await waitFor(`!!document.querySelector(".v428-board, #hud, .game-fixed, #app .v428-board")`, 7000);
    check("致命结局 → 重新开一局进入经营页", started);

  }catch(err){
    check("测试执行未抛异常", false, err && err.message ? err.message : String(err));
  }finally{
    page.close();
    try{ proc.kill(); }catch(_e){}
    server.close();
  }
  const pass = results.filter(r => r.ok).length;
  console.log(`\n结果：${pass}/${results.length} 通过`);
  if(pass !== results.length) process.exit(1);
}

main().catch(err => { console.error(err); process.exit(1); });
