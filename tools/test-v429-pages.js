/* v4.29 B 批冒烟：六维能力雷达 / AI 店长独立页 / 拍照辅助独立页 /
   大字版三卡并排 / 家庭卡落地与 A5 正反面打印。
   用法：npm run build && node tools/test-v429-pages.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createApp } from "../server/app.js";
import { MemoryStore } from "../server/store.js";
import { FAMILY_BASIS_OPTIONS, FAMILY_ACTION_OPTIONS, FAMILY_QUESTIONS, FAMILY_CARD } from "../src/data/family.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function launch(profile){
  const port = 9920 + Math.floor(Math.random() * 160);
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

/* 六维样本：真菌 4/5、微生物 4 条（样本不足）、农残 5/5、机械伤 4/5、储存 4/5、标签 12/15 */
function radarLog(){
  const out = [];
  for(let i = 0; i < 5; i++) out.push({
    day:1, id:"发芽花生", truth:"toxin", action:i === 0 ? "process" : "discard", correct:i !== 0,
    agent:"黄曲霉 / 黄曲霉毒素 B1", intel:i === 0 ? [] : ["送检"]
  });
  for(let i = 0; i < 4; i++) out.push({
    day:2, id:"生鸡蛋", truth:"microbe", action:"discard", correct:true,
    agent:"沙门氏菌", intel:i < 2 ? ["送检"] : []
  });
  for(let i = 0; i < 5; i++) out.push({
    day:3, id:"蓝斑韭菜", truth:"toxin", action:"discard", correct:true,
    agent:"农药残留（腐霉利等）", intel:["送检"]
  });
  for(let i = 0; i < 5; i++) out.push({
    day:4, id:"磕碰苹果", truth:"safe", action:i === 0 ? "discard" : "sell", correct:i !== 0,
    waste:i === 0, agent:"多酚氧化酶 / 褐变", intel:[]
  });
  for(let i = 0; i < 5; i++) out.push({
    day:5, id:i === 4 ? "隔夜青菜" : "安全青菜", truth:i === 4 ? "borderline" : "safe",
    action:"keep", carried:true, correct:i !== 4, agent:i === 4 ? "亚硝酸盐 / 室温放置" : "标签信息核对",
    intel:i === 4 ? ["翻手册"] : []
  });
  return out;
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore() }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v429-pages-"));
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
  const openMenu = async () => {
    await waitFor(`!!document.getElementById("homeMenuBtn")`);
    await page.evaluate(`document.getElementById("homeMenuBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ov-page")`);
  };
  const openFromMenu = async id => {
    if(!await page.evaluate(`!!document.querySelector(".ov-page")`)) await openMenu();
    await page.evaluate(`document.getElementById(${JSON.stringify(id)}).click(); true`);
  };
  const back = async () => {
    await page.evaluate(`document.querySelector(".p-page #pBack") && document.querySelector(".p-page #pBack").click(); true`);
    await sleep(220);
  };
  const noOverflow = async () => page.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`);

  try{
    await nav(base);
    await width(1440, 1000);
    const seed = {
      qcr_history: JSON.stringify([{
        id:"v429r", ending:"教科书店主", grade:"S+", ts:Date.now(), H:92, P:86, T:88, day:7, season:"autumn",
        log:radarLog(), mistakes:[], stats:{ intel:4, wasteSafe:1, accidents:0, kept:5 }
      }])
    };
    const js = Object.entries(seed).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("");
    await page.evaluate(js + "true");
    await nav(base);

    /* ================================================================
       1) 六维能力雷达页
    ================================================================ */
    await openFromMenu("ovRadar");
    await waitFor(`!!document.getElementById("pageRadar")`);
    const radar = await page.evaluate(`(() => {
      const p = document.getElementById("pageRadar");
      const txt = p ? p.innerText : "";
      const svgTxt = (p.querySelector(".radar-svg") || {}).textContent || "";
      return {
        page:!!p, axes:["真菌毒素","微生物","保质期","农残","机械伤","标签"].filter(n => svgTxt.includes(n)).length,
        score80:svgTxt.includes("80"), score100:svgTxt.includes("100"), na:svgTxt.includes("样本不足"),
        strong:(p.querySelector(".strong") || {}).innerText || "", weak:(p.querySelector(".weak") || {}).innerText || "",
        note:(p.querySelector(".pg-note-box") || {}).innerText || "", train:!!document.getElementById("radarTrainBtn"),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.29 能力雷达：真实样本出六维（含样本不足留空）",
      radar.page && radar.axes === 6 && radar.score80 && radar.score100 && radar.na && /农残与清洗/.test(radar.strong) && /100/.test(radar.strong)
      && /建议补强/.test(radar.weak) && /样本少于 5 次/.test(radar.note) && radar.train && !radar.hScroll,
      `axes=${radar.axes} na=${radar.na}`);
    check("v4.29 能力雷达：样本不足维度不硬凑分数（微生物 4 条留空）", await page.evaluate(`/微生物风险[\\s\\S]*样本不足/.test(document.getElementById("pageRadar").innerText) && /样本不足[\\s\\S]*微生物风险/.test(document.querySelector("#pageRadar .pg-note-box").innerText)`));
    await width(390, 844);
    await nav(base);
    await openFromMenu("ovRadar");
    await waitFor(`!!document.getElementById("pageRadar")`);
    check("v4.29 能力雷达 390 无横向溢出", await noOverflow());
    await back();
    await width(1440, 1000);

    /* ================================================================
       2) AI 店长独立页
    ================================================================ */
    await nav(base);
    await openFromMenu("ovAiManager");
    await waitFor(`!!document.getElementById("pageManager")`);
    const mgr = await page.evaluate(`(() => {
      const p = document.getElementById("pageManager");
      const t = p ? p.innerText : "";
      const ctl = [...p.querySelectorAll("#managerBody button, #managerBody input, #managerBody a")].filter(el => {
        const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
      });
      return {
        page:!!p, isPage:p && p.classList.contains("p-page") && p.classList.contains("manager-page"),
        drawer:!!p && p.classList.contains("drawer") && !p.classList.contains("p-page"),
        title:p.querySelector("h1") ? p.querySelector("h1").textContent : "",
        stamp:(p.querySelector(".mgr-mode-stamp") || {}).innerText || "",
        greeting:(p.querySelector(".mgr-chat-log .mgr-msg.bot") || {}).innerText || "",
        presets:p.querySelectorAll(".mgr-preset").length,
        sideCards:p.querySelectorAll(".mgr-side .pg-paper-card").length,
        canOk:p.querySelectorAll(".mgr-can-list .can-ok li").length, canNo:p.querySelectorAll(".mgr-can-list .can-no li").length,
        todo:p.querySelectorAll(".mgr-todo-list li").length,
        aiUsageBtn:!!document.getElementById("mgrAiUsageBtn"), hideBtn:!!document.getElementById("mgrHideBtn"),
        minH:Math.min(...ctl.map(el => Math.round(el.getBoundingClientRect().height))),
        small:ctl.filter(el => el.getBoundingClientRect().height < 44).map(el => (el.id || el.className) + ":" + Math.round(el.getBoundingClientRect().height)).slice(0, 4),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.29 AI 店长独立页：页头/本机模式/对话窗/三张侧卡齐全",
      mgr.page && mgr.isPage && !mgr.drawer && /参谋/.test(mgr.title) && /本机模式/.test(mgr.stamp) && /早上好/.test(mgr.greeting)
      && mgr.presets >= 3 && mgr.sideCards >= 3 && mgr.canOk >= 3 && mgr.canNo >= 3 && mgr.todo === 3 && mgr.aiUsageBtn && mgr.hideBtn,
      `${mgr.title} · side=${mgr.sideCards} · todo=${mgr.todo}`);
    check("v4.29 AI 店长独立页：正文控件点击区 ≥44px 且无横向溢出", mgr.minH >= 44 && mgr.small.length === 0 && !mgr.hScroll, `minH=${mgr.minH} small=${mgr.small.join(",")}`);
    await page.evaluate(`document.getElementById("mgrQ").value = "豆浆怎么处理？"; document.getElementById("mgrAsk").click(); true`);
    await waitFor(`!!document.querySelector("#mgrAns .coach-ans")`, 4000);
    const ask1 = await page.evaluate(`(() => {
      const a = document.querySelector("#mgrAns .coach-ans"), t = a ? a.innerText : "";
      return { refuse:a ? a.classList.contains("refuse") : false, t, user:document.querySelectorAll("#mgrHistory .mgr-msg.user").length };
    })()`);
    check("v4.29 AI 店长：本地规则拒答处置且保留用户气泡", ask1.refuse && /不替你选处置/.test(ask1.t) && ask1.user === 1, ask1.t.replace(/\n/g, " ").slice(0, 40));
    await page.evaluate(`document.getElementById("mgrQ").value = "花生发霉后黄曲霉毒素耐热吗？"; document.getElementById("mgrAsk").click(); true`);
    await waitFor(`document.querySelectorAll("#mgrAns .coach-cite").length >= 1`, 4000);
    const ask2 = await page.evaluate(`(() => ({ ans:document.querySelectorAll("#mgrAns .coach-ans").length, cites:document.querySelectorAll("#mgrAns .coach-cite").length, user:document.querySelectorAll("#mgrHistory .mgr-msg.user").length, bots:document.querySelectorAll("#mgrHistory .mgr-msg.bot").length }))()`);
    check("v4.29 AI 店长：本地检索带来源，历史回答归档到气泡", ask2.ans === 1 && ask2.cites >= 1 && ask2.user === 2 && ask2.bots === 1, JSON.stringify(ask2));
    await page.evaluate(`document.querySelector(".mgr-preset[data-q='今天哪类货最容易误判？']").click(); true`);
    await sleep(350);
    check("v4.29 AI 店长：快捷提问可点且更新回答", await page.evaluate(`(document.getElementById("mgrQ").value || "").includes("哪类货") && !!document.querySelector("#mgrAns .coach-ans")`));
    await page.evaluate(`document.getElementById("mgrAiUsageBtn").click(); true`);
    await waitFor(`!!document.querySelector(".ai-usage-drawer")`, 4000);
    check("v4.29 AI 店长：AI 使用情况入口可打开本地模式面板", await page.evaluate(`/本地模式/.test((document.querySelector(".ai-usage-drawer")||{}).innerText || "") && !document.getElementById("pageManager")`));
    await page.evaluate(`document.querySelector(".drawer-mask").click(); true`);
    await sleep(250);
    await width(390, 844);
    await nav(base);
    await openFromMenu("ovAiManager");
    await waitFor(`!!document.getElementById("pageManager")`);
    const mgr390 = await page.evaluate(`(() => { const p=document.getElementById("pageManager"); return { hScroll:document.documentElement.scrollWidth > innerWidth + 1, pageOvf:p ? p.scrollWidth > p.clientWidth + 1 : true }; })()`);
    check("v4.29 AI 店长 390 无横向溢出", !mgr390.hScroll && !mgr390.pageOvf);
    await back();
    await width(1440, 1000);

    /* ================================================================
       3) 拍照辅助独立页
    ================================================================ */
    await nav(base);
    await openFromMenu("ovPhoto");
    await waitFor(`!!document.getElementById("pagePhoto")`);
    const ph = await page.evaluate(`(() => {
      const p = document.getElementById("pagePhoto");
      return {
        page:!!p, isPage:p && p.classList.contains("p-page") && p.classList.contains("photo-page"),
        title:p.querySelector("h1") ? p.querySelector("h1").textContent : "",
        stamp:(p.querySelector(".ph-mode-stamp") || {}).innerText || "",
        view:!!p.querySelector(".ph-viewfinder"), shutter:p.querySelector('label.ph-shutter[for="phFile"]') ? true : false,
        cats:p.querySelectorAll(".ph-cat").length, syms:p.querySelectorAll(".ph-sym input").length,
        opts:p.querySelectorAll("#phItem option").length, draft:(document.getElementById("phDraftText") || {}).textContent || "",
        badge:(p.querySelector(".ai-badge") || {}).textContent || "",
        toRescue:!!document.getElementById("phToRescue"), manual:!!document.getElementById("phManual"),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.29 拍照辅助独立页：取景框 + 手动草稿 + 兜底说明",
      ph.page && ph.isPage && /拍下它，或手动告诉我/.test(ph.title) && /本地选图/.test(ph.stamp) && ph.view && ph.shutter
      && ph.cats === 7 && ph.syms >= 8 && ph.opts === 59 && ph.draft.includes("「") && /未配置视觉模型 · 手动兜底/.test(ph.badge)
      && ph.toRescue && ph.manual && !ph.hScroll,
      `cats=${ph.cats} syms=${ph.syms} opts=${ph.opts}`);
    await page.evaluate(`document.querySelector(".ph-cat[data-cat='fruit']").click(); true`);
    await sleep(180);
    const phCat = await page.evaluate(`(() => { const opts=[...document.querySelectorAll("#phItem option")]; return { n:opts.length, hasApple:opts.some(o => /苹果/.test(o.textContent)), draft:document.getElementById("phDraftText").textContent }; })()`);
    check("v4.29 拍照辅助：品类筛选只留真实同类货品", phCat.n > 0 && phCat.n < 59 && phCat.hasApple, `fruit opts=${phCat.n}`);
    await page.evaluate(`document.querySelector(".ph-cat[data-cat='fruit']").click(); true`);
    await sleep(160);
    await page.evaluate(`(() => {
      const sel = document.getElementById("phItem");
      const o = [...sel.options].find(x => x.textContent.includes("裂口番茄"));
      if(o){ sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles:true })); }
      return true;
    })()`);
    await sleep(160);
    await page.evaluate(`document.querySelector('.ph-sym input[value="brown"]').click(); true`);
    await sleep(160);
    await page.evaluate(`document.querySelector('.ph-opt[data-opt="touch"][data-val="发黏"]').click(); true`);
    await sleep(160);
    await page.evaluate(`document.querySelector('.ph-opt[data-opt="temp"][data-val="常温放置"]').click(); true`);
    await sleep(160);
    await page.evaluate(`document.querySelector('.ph-opt[data-opt="odor"][data-val="无味"]').click(); true`);
    await sleep(180);
    const draft = await page.evaluate(`document.getElementById("phDraftText").textContent || ""`);
    check("v4.29 拍照辅助：草稿汇总货品/症状/触感/温度/气味",
      draft.includes("裂口番茄") && draft.includes("局部褐变") && draft.includes("手感发黏") && draft.includes("常温放置") && draft.includes("闻不出异味"), draft);
    await page.evaluate(`document.getElementById("phManual").click(); true`);
    await waitFor(`!!document.querySelector(".ph-out")`, 3000);
    const phAdvice = await page.evaluate(`(() => { const o=document.querySelector(".ph-out"); return { t:o ? o.innerText : "", cites:document.querySelectorAll(".ph-out .coach-cite").length }; })()`);
    check("v4.29 拍照辅助：手动生成风险点与依据，不判断能不能吃", /风险点/.test(phAdvice.t) && /不判断/.test(phAdvice.t) && phAdvice.cites >= 1, `cites=${phAdvice.cites}`);
    await width(390, 844);
    await nav(base);
    await openFromMenu("ovPhoto");
    await waitFor(`!!document.getElementById("pagePhoto")`);
    const ph390 = await page.evaluate(`(() => { const p=document.getElementById("pagePhoto"); return { hScroll:document.documentElement.scrollWidth > innerWidth + 1, pageOvf:p ? p.scrollWidth > p.clientWidth + 1 : true }; })()`);
    check("v4.29 拍照辅助 390 无横向溢出", !ph390.hScroll && !ph390.pageOvf);
    await width(1440, 1000);

    /* ================================================================
       4) 大字版三卡并排
    ================================================================ */
    await nav(base + "?elder=1");
    await waitFor(`document.querySelectorAll("#elderCards .el-card").length === 3`);
    const elder = await page.evaluate(`(() => {
      const cards = [...document.querySelectorAll("#elderCards .el-card")];
      const R = el => el.getBoundingClientRect();
      const fs = el => parseFloat(getComputedStyle(el).fontSize);
      const text = cards[0].querySelector(".el-card-text"), acts = [...cards[0].querySelectorAll(".el-act")], chips = [...cards[0].querySelectorAll(".el-chip")];
      const footerBtns = [...document.querySelectorAll(".el-three-foot .el-main-actions .el-btn")];
      return {
        n:cards.length, tops:cards.map(c => Math.round(R(c).top)),
        sameRow:Math.max(...cards.map(c => R(c).top)) - Math.min(...cards.map(c => R(c).top)) < 3,
        names:cards.map(c => (c.querySelector("h2") || {}).textContent || ""),
        title:(document.querySelector(".el-three-head .el-title") || {}).textContent || "",
        stamp:(document.querySelector(".el-stamp") || {}).textContent || "",
        textFs:fs(text), qFs:fs(cards[0].querySelector(".el-card-q")),
        chipMinH:Math.min(...chips.map(c => Math.round(R(c).height))), chipFs:Math.min(...chips.map(c => fs(c))),
        actMinH:Math.min(...acts.map(a => Math.round(R(a).height))), actFs:Math.min(...acts.map(a => fs(a))),
        actCount:cards[0].querySelectorAll(".el-act").length, chipCount:cards[0].querySelectorAll(".el-chip").length,
        footerN:footerBtns.length, footerMinH:Math.min(...footerBtns.map(b => Math.round(R(b).height))),
        fontBtn:!!document.getElementById("elderFontBtn"), hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.29 大字版：三样菜并排 + 标题/印章/点击区不缩水",
      elder.n === 3 && elder.sameRow && elder.names.join(",") === "磕碰苹果,隔夜米饭,变色花生" && /慢慢看/.test(elder.title) && /先看再决定/.test(elder.stamp)
      && elder.textFs >= 18 && elder.qFs >= 18 && elder.chipMinH >= 56 && elder.chipFs >= 18 && elder.actMinH >= 56 && elder.actFs >= 18
      && elder.actCount === 2 && elder.chipCount === 3 && elder.footerN === 3 && elder.footerMinH >= 56 && elder.fontBtn && !elder.hScroll,
      `text=${elder.textFs}px act=${elder.actMinH}px/${elder.actFs}px chip=${elder.chipMinH}px sameRow=${elder.sameRow}`);
    await page.evaluate(`document.getElementById("elderFontBtn").click(); true`);
    await sleep(160);
    const bigFs = await page.evaluate(`({ big:document.getElementById("elderApp").classList.contains("el-big"), fs:parseFloat(getComputedStyle(document.querySelector(".el-card-text")).fontSize) })`);
    check("v4.29 大字版：字体再大一点可放大正文", bigFs.big && bigFs.fs > elder.textFs, `${elder.textFs}→${bigFs.fs}px`);
    await page.evaluate(`(() => {
      const c = document.querySelector('#elderCards .el-card[data-i="0"]');
      c.querySelector('.el-option[data-b="touch"]').click();
      return true;
    })()`);
    await sleep(160);
    await page.evaluate(`document.querySelector('#elderCards .el-card[data-i="0"] .el-option[data-a="discard"]').click(); true`);
    await waitFor(`!!document.querySelector('#elderCards .el-card[data-i="0"] .el-reveal')`, 3000);
    const elReveal = await page.evaluate(`(() => {
      const r = document.querySelector('#elderCards .el-card[data-i="0"] .el-reveal');
      const rec = JSON.parse(localStorage.getItem("qcr_trial_done") || "{}");
      return { t:r ? r.innerText : "", rec, again:!!document.getElementById("elderAgainBtn") };
    })()`);
    check("v4.29 大字版：第 1 样先选依据再处置，揭晓并记录试吃关标记",
      /站得住|不太准/.test(elReveal.t) && /一句话记住/.test(elReveal.t) && elReveal.rec.action === "discard" && elReveal.rec.wrong === 1 && elReveal.again,
      JSON.stringify(elReveal.rec));
    await width(390, 844);
    await nav(base + "?elder=1");
    await waitFor(`document.querySelectorAll("#elderCards .el-card").length === 3`);
    const elder390 = await page.evaluate(`(() => {
      const cards=[...document.querySelectorAll("#elderCards .el-card")];
      const tops=cards.map(c => Math.round(c.getBoundingClientRect().top));
      const fs=parseFloat(getComputedStyle(cards[0].querySelector(".el-card-text")).fontSize);
      const minH=Math.min(...[...cards[0].querySelectorAll(".el-act,.el-chip")].map(x => Math.round(x.getBoundingClientRect().height)));
      return { stacked:new Set(tops).size === 3, fs, minH, hScroll:document.documentElement.scrollWidth > innerWidth + 1 };
    })()`);
    check("v4.29 大字版 390：三卡纵向排布、字号与点击区不缩水、无横向溢出", elder390.stacked && elder390.fs >= 18 && elder390.minH >= 56 && !elder390.hScroll, JSON.stringify(elder390));
    await width(1440, 1000);

    /* ================================================================
       5) 家庭卡落地页 + A5 正反面
    ================================================================ */
    await nav(base + "?family=1");
    await waitFor(`!!document.querySelector(".fm-v429")`);
    const fam = await page.evaluate(`(() => {
      const p = document.querySelector(".fm-v429");
      return {
        page:!!p, title:(p.querySelector(".fc-h1") || {}).textContent || "", stamp:(p.querySelector(".fm-stamp") || {}).textContent || "",
        scenes:p.querySelectorAll(".fm-pv-scene").length, memories:p.querySelectorAll(".fm-pv-memories p").length,
        code:!!p.querySelector(".fm-code-box"), howto:p.querySelectorAll(".fm-howto li").length,
        start:!!document.getElementById("fmStartBtn"), print:!!document.getElementById("fmPrintBtn"),
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    check("v4.29 家庭卡落地页：效果图版式（A5 预览 + 回执码 + 3 步用法）",
      fam.page && /带回家，一起判三样/.test(fam.title) && /带回家/.test(fam.stamp) && fam.scenes === 3 && fam.memories === 3
      && fam.code && fam.howto === 3 && fam.start && fam.print && !fam.hScroll, JSON.stringify(fam));
    await width(390, 844);
    await nav(base + "?family=1");
    await waitFor(`!!document.querySelector(".fm-v429")`);
    check("v4.29 家庭卡落地页 390 无横向溢出", await noOverflow());
    await width(1440, 1000);

    await nav(base + "?family=print");
    await waitFor(`document.querySelectorAll(".a5-sheet").length === 2`);
    const a5Expected = (() => {
      const all = [];
      FAMILY_QUESTIONS.forEach(q => {
        all.push(q.story, q.why, q.source, q.memory, q.refBasisLabel, ...q.clues);
      });
      FAMILY_BASIS_OPTIONS.forEach(o => all.push(o.label));
      FAMILY_ACTION_OPTIONS.forEach(o => all.push(o.label));
      return all;
    })();
    const a5 = await page.evaluate(`(() => {
      const front = document.getElementById("a5Front"), back = document.getElementById("a5Back");
      const R = el => { const r = el.getBoundingClientRect(); return { w:Math.round(r.width), h:Math.round(r.height) }; };
      const clipped = [];
      [front, back].forEach((s, si) => {
        if(s.scrollHeight > s.clientHeight + 1) clipped.push((si ? "back" : "front") + " scroll " + s.scrollHeight + ">" + s.clientHeight);
        s.querySelectorAll(".a5-scene,.a5-answer,.a5-memory,.a5-foot,.a5-back-foot").forEach(el => {
          const er = el.getBoundingClientRect(), sr = s.getBoundingClientRect();
          if(er.bottom > sr.bottom + 1) clipped.push((si ? "back" : "front") + ":" + (el.className || el.tagName) + " overflow " + Math.round(er.bottom - sr.bottom) + "px");
        });
      });
      return {
        n:document.querySelectorAll(".a5-sheet").length, front:R(front), back:R(back),
        frontTxt:front.innerText, backTxt:back.innerText, clipped,
        memoryTitle:!!front.querySelector(".a5-memory"), stamp:(front.querySelector(".a5-stamp") || {}).textContent || "",
        scenes:front.querySelectorAll(".a5-scene").length, answers:back.querySelectorAll(".a5-answer").length,
        arts:front.querySelectorAll(".a5-art .item-art, .a5-art img, .a5-art svg").length,
        hScroll:document.documentElement.scrollWidth > innerWidth + 1
      };
    })()`);
    const missingA5 = a5Expected.filter(t => !(a5.frontTxt + "\n" + a5.backTxt).includes(t));
    const mm = (v, target) => Math.abs(v - target) <= 6;
    check("v4.29 A5 家庭卡：正反面各一张 148×210mm，含插画/印章/背面记忆卡",
      a5.n === 2 && mm(a5.front.w, 559) && mm(a5.front.h, 794) && mm(a5.back.w, 559) && mm(a5.back.h, 794)
      && a5.scenes === 3 && a5.answers === 3 && a5.memoryTitle && a5.stamp === FAMILY_CARD.stampFront && a5.arts >= 6,
      `front=${a5.front.w}×${a5.front.h} back=${a5.back.w}×${a5.back.h} arts=${a5.arts}`);
    check("v4.29 A5 家庭卡：真实题面/依据/处置/解释/出处/记忆卡全部保留", missingA5.length === 0, missingA5.slice(0, 4).join(" | "));
    check("v4.29 A5 家庭卡：屏幕版式无裁切、无横向溢出", a5.clipped.length === 0 && !a5.hScroll, a5.clipped.slice(0, 3).join(" | "));

    await page.send("Emulation.setEmulatedMedia", { media:"print" });
    await sleep(250);
    const a5Print = await page.evaluate(`(() => {
      const sheets = [...document.querySelectorAll(".a5-sheet")];
      const clipped = sheets.filter(s => s.scrollHeight > s.clientHeight + 1).map(s => s.id + ":" + s.scrollHeight + ">" + s.clientHeight);
      const blocks = [];
      sheets.forEach(s => s.querySelectorAll(".a5-scene,.a5-answer,.a5-memory,.a5-foot,.a5-back-foot").forEach(el => {
        if(el.getBoundingClientRect().bottom > s.getBoundingClientRect().bottom + 1) blocks.push(s.id + ":" + el.className);
      }));
      const tb = document.querySelector(".fm-print-toolbar");
      return { n:sheets.length, clipped, blocks, toolbarHidden:tb ? getComputedStyle(tb).display === "none" : false,
        h:sheets.map(s => Math.round(s.getBoundingClientRect().height)) };
    })()`);
    await page.send("Emulation.setEmulatedMedia", { media:"" });
    check("v4.29 A5 家庭卡打印：只输出两页，无裁切不丢内容、工具栏隐藏",
      a5Print.n === 2 && a5Print.clipped.length === 0 && a5Print.blocks.length === 0 && a5Print.toolbarHidden && a5Print.h.every(h => mm(h, 794)),
      `clipped=${a5Print.clipped.join(",")} blocks=${a5Print.blocks.join(",")} h=${a5Print.h.join("/")}`);
    await width(390, 844);
    await nav(base + "?family=print");
    await sleep(250);
    check("v4.29 A5 打印页 390 无横向溢出", await noOverflow());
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
