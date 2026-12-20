/* v4.6 本地 mock OpenAI 兼容服务 + 真实浏览器：验证 AI 店长 / 复盘前端路径
   覆盖：mode:"ai"、上游 500、服务端超时、上游 429、次数 429、输出越界回退；
   并检查复盘按「当天 + 局面」缓存，同一局面重绘不再请求。
   用法：npm run build && node tools/test-mock-ai.js（需要本机 Chrome） */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createApp } from "../server/app.js";
import { createAI } from "../server/ai.js";
import { MemoryStore, createStore } from "../server/store.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function launch(profile){
  const port = 9800 + Math.floor(Math.random() * 180);
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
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
  const pending = new Map(), events = [];
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if(m.id && pending.has(m.id)){
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }else if(m.method) events.push(m);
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
  return { send, evaluate, events, close:() => ws.close() };
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");

  const mock = { mode:"ok", reply:"", requests:[] };
  const mockServer = http.createServer((req, res) => {
    let raw = "";
    req.on("data", c => { raw += c; });
    req.on("end", () => {
      let body = null;
      try{ body = raw ? JSON.parse(raw) : null; }catch(e){}
      mock.requests.push({ url:req.url, body });
      res.on("error", () => {});
      if(mock.mode === "500"){
        res.writeHead(500, { "content-type":"application/json" });
        res.end('{"error":"mock_500"}');
        return;
      }
      if(mock.mode === "429"){
        res.writeHead(429, { "content-type":"application/json" });
        res.end('{"error":"mock_429"}');
        return;
      }
      const send = () => {
        if(res.writableEnded || res.destroyed) return;
        res.writeHead(200, { "content-type":"application/json" });
        res.end(JSON.stringify({ choices:[{ message:{ content:mock.reply } }] }));
      };
      if(mock.mode === "timeout"){ setTimeout(send, 3400); return; }
      send();
    });
  });
  await new Promise(r => mockServer.listen(0, "127.0.0.1", r));
  const mockBase = `http://127.0.0.1:${mockServer.address().port}/v1`;
  const ai = createAI({
    QCR_AI_BASE_URL:mockBase,
    QCR_AI_API_KEY:"mock-key-not-real",
    QCR_AI_MODEL:"mock-model",
    QCR_AI_TIMEOUT_MS:"3000"
  });
  const server = http.createServer(createApp({ distDir:ROOT, store:new MemoryStore(), ai }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-mock-ai-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);

  const waitFor = async (expr, timeout = 6000) => {
    const t0 = Date.now();
    while(Date.now() - t0 < timeout){
      try{ if(await page.evaluate(expr)) return true; }catch(_e){}
      await sleep(100);
    }
    return false;
  };
  const freshGame = async () => {
    await page.send("Page.navigate", { url:base });
    await sleep(600);
    await page.evaluate(`localStorage.clear()`);
    await page.send("Page.navigate", { url:base });
    await sleep(800);
    await page.evaluate(`document.getElementById("startBtn").click()`);
    await sleep(700);
    await page.evaluate(`document.getElementById("askManagerBtn").click()`);
    await sleep(350);
  };
  const ask = async q => {
    await page.evaluate(`document.getElementById("mgrQ").value = ${JSON.stringify(q)}; document.getElementById("mgrAsk").click(); true`);
  };
  const ansInfo = () => page.evaluate(`(() => {
    const a = document.querySelector(".manager-drawer .coach-ans");
    return { txt:a ? a.innerText : "", html:a ? a.innerHTML : "", via:a ? ((a.querySelector(".coach-ans-top em")||{}).textContent||"") : "" };
  })()`);

  try{
    /* 1) mode:"ai" */
    mock.mode = "ok";
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock AI 店长：当前第 1 天，页面可见信息已核对。", citations:[], followUp:"还想核对哪一项？" });
    await freshGame();
    const reqBefore = mock.requests.length;
    await ask("当前局面怎么样？");
    const gotAI = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 增强/.test(a.innerText) && /mock AI 店长/.test(a.innerText); })()`, 4000);
    const aiUi = await ansInfo();
    const aiReq = mock.requests[mock.requests.length - 1];
    check("前端 mode:ai：问店长显示模型答案与 AI 增强标签", gotAI && /AI 增强/.test(aiUi.via) && /mock AI 店长/.test(aiUi.txt), aiUi.via);
    check("前端 mode:ai：请求带 max_tokens=400 且无隐藏字段", mock.requests.length > reqBefore && aiReq.body.max_tokens === 400 && !/truth|lethal|borderline|toxin|microbe/.test(JSON.stringify(aiReq.body)), `max_tokens=${aiReq.body.max_tokens}`);

    /* 1.1) v4.8 AI 缓存命中：归一化问题不重复调用模型；无 KV 时如实说明只在内存 */
    const reqAfterFirst = mock.requests.length;
    await ask("  当前局面怎么样?  ");
    const cachedUI = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /缓存命中/.test(a.innerText); })()`, 3000);
    const cachedInfo = await ansInfo();
    const discTxt = await page.evaluate(`(() => { const d=document.getElementById("mgrDisclaimer"); return d ? d.textContent : ""; })()`);
    check("v4.8 前端缓存命中：归一化问题不重复调用模型", cachedUI && mock.requests.length === reqAfterFirst && /缓存命中/.test(cachedInfo.via) && /缓存命中：本次未重复调用模型/.test(cachedInfo.txt), `新增请求 ${mock.requests.length - reqAfterFirst}`);
    check("v4.8 无 KV：界面如实说明缓存只在进程内存", /未配置外部 REST KV/.test(discTxt) && /服务重启即失效/.test(discTxt) && /未配置 REST KV/.test(cachedInfo.txt));

    /* 2) 日终复盘 mode:"ai" + 同局面缓存 */
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock 模型复盘：第 1 天记录已逐项核对。", citations:[], followUp:"明天继续核对题面信息。" });
    await freshGame();
    await page.evaluate(`document.querySelector(".drawer-mask").click()`);
    await sleep(200);
    for(let i = 0; i < 3; i++){
      await page.evaluate(`document.querySelector('.act[data-a="sell"]').click()`); await sleep(300);
      await page.evaluate(`document.querySelector('[data-next]').click()`); await sleep(380);
    }
    await sleep(300);
    const rvAI = await waitFor(`(() => { const c=document.querySelector("#dayReview"); return !!c && c.dataset.mode==="ai" && /mock 模型复盘/.test(c.innerText); })()`, 4000);
    const rvInfo = await page.evaluate(`(() => { const c=document.querySelector("#dayReview"); return { mode:c ? c.dataset.mode : "", txt:c ? c.innerText : "", head:c ? ((c.querySelector(".ai-review-head em")||{}).textContent||"") : "" }; })()`);
    check("前端 mode:ai：日终复盘显示模型复盘与明天建议", rvAI && rvInfo.mode === "ai" && rvInfo.head === "AI 增强" && /mock 模型复盘/.test(rvInfo.txt) && /明天继续核对题面/.test(rvInfo.txt), rvInfo.head);
    const rvReqCount = mock.requests.filter(r => /复盘/.test(JSON.stringify(r.body)) || /mock 模型复盘/.test(JSON.stringify(r.body))).length;
    const allBefore = mock.requests.length;
    await page.evaluate(`document.dispatchEvent(new CustomEvent("qcr:ai-visibility")); true`);
    await sleep(700);
    const allAfter = mock.requests.length;
    const rvStill = await page.evaluate(`(() => { const c=document.querySelector("#dayReview"); return !!c && c.dataset.mode==="ai" && /mock 模型复盘/.test(c.innerText); })()`);
    check("前端复盘缓存：同一天同一局面重绘不再请求 /api/review", rvStill && allAfter === allBefore, `新增请求 ${allAfter - allBefore}，复盘请求约 ${rvReqCount}`);

    /* 3) 上游 500 */
    mock.mode = "500";
    await freshGame();
    await ask("今天的进度怎么样？");
    const got500 = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fb500 = await ansInfo();
    check("前端 500：回退本地并提示 AI 暂不可用", got500 && /AI 暂不可用，已回退本地检索/.test(fb500.txt) && /本地规则/.test(fb500.txt));

    /* 4) 上游 429 */
    mock.mode = "429";
    await freshGame();
    await ask("今天还剩几份货？");
    const got429 = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fb429 = await ansInfo();
    check("前端 429（上游）：回退本地并提示 AI 暂不可用", got429 && /AI 暂不可用，已回退本地检索/.test(fb429.txt));

    /* 5) 服务端超时（3 秒测试超时） */
    mock.mode = "timeout";
    await freshGame();
    const t0 = Date.now();
    await ask("本局情况如何？");
    const gotTimeout = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 5000);
    const elapsed = Date.now() - t0;
    const fbTimeout = await ansInfo();
    check("前端超时：回退本地并提示 AI 暂不可用", gotTimeout && /AI 暂不可用，已回退本地检索/.test(fbTimeout.txt) && elapsed >= 2800, `耗时 ${elapsed}ms`);

    /* 6) 输出越界（处置建议）→ 502 回退，违规文本不显示 */
    mock.mode = "ok";
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"建议直接卖掉这份货，马上处理。", citations:[], followUp:"" });
    await freshGame();
    await ask("当前状态如何？");
    const gotGuard = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fbGuard = await ansInfo();
    check("前端越界：回退本地且不显示违规文本", gotGuard && /AI 暂不可用，已回退本地检索/.test(fbGuard.txt) && !/建议直接卖掉/.test(fbGuard.txt));

    /* 7) 服务端次数 429（同一局同一天第 6 次） */
    mock.mode = "ok";
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock 正常回答。", citations:[], followUp:"继续。" });
    await freshGame();
    for(let i = 0; i < 6; i++){
      await ask("今天进度怎么样？");
      await sleep(320);
    }
    const gotQuota = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /次数已达上限/.test(a.innerText) && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fbQuota = await ansInfo();
    check("前端次数 429：提示上限并回退本地", gotQuota && /次数已达上限/.test(fbQuota.txt) && /AI 暂不可用，已回退本地检索/.test(fbQuota.txt));

    /* 8) v4.8 mock REST KV + mock 模型全链路：每日挑战 → 班级榜 → AI 缓存写 KV */
    const kvMap = new Map();
    const kvTtl = new Map();
    const kvSrv = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks).toString("utf8");
      res.setHeader("content-type", "application/json");
      if(req.method === "GET" && req.url.startsWith("/get/")){
        const key = decodeURIComponent(req.url.slice("/get/".length));
        res.writeHead(200); return res.end(JSON.stringify({ result: kvMap.has(key) ? kvMap.get(key) : null }));
      }
      if(req.method === "POST"){
        let args = [];
        try{ args = JSON.parse(body); }catch(e){ args = []; }
        if(Array.isArray(args) && args[0] === "SET"){
          kvMap.set(args[1], args[2]);
          if(args[3] === "EX") kvTtl.set(args[1], Number(args[4]));
          res.writeHead(200); return res.end(JSON.stringify({ result:"OK" }));
        }
        if(Array.isArray(args) && args[0] === "GET"){
          res.writeHead(200); return res.end(JSON.stringify({ result: kvMap.has(args[1]) ? kvMap.get(args[1]) : null }));
        }
        if(Array.isArray(args) && args[0] === "DEL"){
          kvMap.delete(args[1]); kvTtl.delete(args[1]);
          res.writeHead(200); return res.end(JSON.stringify({ result:1 }));
        }
      }
      res.writeHead(400); res.end(JSON.stringify({ error:"bad_command" }));
    });
    await new Promise(r => kvSrv.listen(0, "127.0.0.1", r));
    const kvStore = await createStore({ QCR_KV_REST_URL:`http://127.0.0.1:${kvSrv.address().port}`, QCR_KV_REST_TOKEN:"mock-kv-token", QCR_KV_KEY:"qcr:v48:mock" });
    const kvServerApp = http.createServer(createApp({ distDir:ROOT, store:kvStore, ai }));
    await new Promise(r => kvServerApp.listen(0, "127.0.0.1", r));
    const kvBase = `http://127.0.0.1:${kvServerApp.address().port}/`;

    await page.send("Page.navigate", { url:kvBase }); await sleep(600);
    await page.evaluate(`localStorage.clear()`);
    await page.send("Page.navigate", { url:kvBase }); await sleep(800);
    const kvHealthUI = await page.evaluate(`fetch("/api/health").then(r => r.json())`);
    check("v4.8 mock KV 服务：health persistent=true 且缓存模式 kv", kvHealthUI.persistent === true && kvHealthUI.storage === "kv" && kvHealthUI.aiCache === "kv");

    await page.evaluate(`document.getElementById("railChallenge").click()`); await sleep(350);
    await page.evaluate(`document.getElementById("chStart").click()`); await sleep(280);
    for(let i = 0; i < 5; i++){
      await page.evaluate(`(() => { const o=document.querySelector(".ch-opt"); if(o) o.click(); return true; })()`);
      await sleep(150);
      await page.evaluate(`(() => { const n=document.getElementById("chNext"); if(n) n.click(); return true; })()`);
      await sleep(200);
    }
    await waitFor(`!!document.getElementById("chSubmit")`, 3000);
    const kvEndInfo = await page.evaluate(`(() => ({ hasSubmit:!!document.getElementById("chSubmit"), text:(document.getElementById("chSubmitBox")||{}).innerText||"" }))()`);
    check("v4.8 mock KV：每日挑战完成页允许提交", kvEndInfo.hasSubmit && /提交今日挑战分数/.test(kvEndInfo.text));
    await page.evaluate(`document.getElementById("chBoard").click()`); await sleep(450);
    await page.evaluate(`(() => {
      const n = document.getElementById("cbNick"); if(n) n.value = "小满";
      const s = document.getElementById("cbSaveNick"); if(s) s.click();
      return true;
    })()`);
    await sleep(500);
    await page.evaluate(`(() => { const c = document.getElementById("cbName"); if(c) c.value = "全链路班"; const b = document.getElementById("cbCreate"); if(b) b.click(); return true; })()`);
    const createdOk = await waitFor(`!!document.getElementById("cbSubmit") && /班级榜/.test((document.querySelector(".cb-drawer")||{}).innerText||"")`, 4000);
    await page.evaluate(`(() => { const b = document.getElementById("cbSubmit"); if(b && !b.disabled) b.click(); return true; })()`);
    const submittedOk = await waitFor(`(() => { const b = document.querySelector(".cb-board"); return !!b && document.querySelectorAll(".cb-board .cb-row").length >= 1 && /小满/.test(b.innerText); })()`, 4000);
    const kvBoardInfo = await page.evaluate(`(() => {
      const d = document.querySelector(".cb-drawer");
      const t = d ? d.innerText : "";
      const boardEl = document.querySelector(".cb-board");
      return { text:t, board: boardEl ? boardEl.innerText : "", rows: document.querySelectorAll(".cb-board .cb-row").length };
    })()`);
    const kvKeys = [...kvMap.keys()];
    const dateKeyToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const scoreKey = kvKeys.find(k => k.startsWith("qcr:v48:class:") && k.includes(":score:"));
    const chKey = `qcr:v48:challenge:${dateKeyToday}`;
    check("v4.8 mock KV 全链路：创建班级 → 提交挑战 → 榜单显示昵称与分数", createdOk && submittedOk && kvBoardInfo.rows >= 1 && /小满/.test(kvBoardInfo.board) && /分/.test(kvBoardInfo.board), `created=${createdOk} submitted=${submittedOk} rows=${kvBoardInfo.rows} board=${kvBoardInfo.board.replace(/\n/g," ").slice(0,80)}`);
    check("v4.8 mock KV 全链路：榜单只显示昵称与分数（无评级/错判）", !/评级|正确|错判|正确率|S\+|grade/.test(kvBoardInfo.board));
    check("v4.8 mock KV 全链路：按日期分键写入并带 14 天 TTL", kvMap.has(chKey) && !!scoreKey && kvTtl.get(chKey) === 14 * 24 * 3600 && kvTtl.get(scoreKey) === 14 * 24 * 3600, `keys=${kvKeys.filter(k => k.startsWith("qcr:v48:")).length}`);
    await page.evaluate(`document.querySelector(".drawer-mask").click()`); await sleep(250);

    /* AI 缓存写入 mock KV：同一局面 + 归一化问题第二次命中，不再请求模型 */
    mock.mode = "ok";
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock KV 全链路回答：可见信息已核对。", citations:[], followUp:"继续核对。" });
    await page.evaluate(`document.getElementById("aiManagerBtn").click()`); await sleep(350);
    const kvReqBefore = mock.requests.length;
    await page.evaluate(`document.getElementById("mgrQ").value = "当前局面怎么样？"; document.getElementById("mgrAsk").click(); true`);
    const kvAns1 = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /mock KV 全链路回答/.test(a.innerText); })()`, 4000);
    const kvReqAfter1 = mock.requests.length;
    await page.evaluate(`document.getElementById("mgrQ").value = "  当前局面怎么样?  "; document.getElementById("mgrAsk").click(); true`);
    const kvAns2 = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /缓存命中/.test(a.innerText) && /mock KV 全链路回答/.test(a.innerText); })()`, 3000);
    const kvReqAfter2 = mock.requests.length;
    const aiCacheKeys = [...kvMap.keys()].filter(k => k.startsWith("qcr:v48:aicache:manager:"));
    check("v4.8 mock KV 全链路：AI 缓存命中不重复调用模型", kvAns1 && kvAns2 && kvReqAfter1 === kvReqBefore + 1 && kvReqAfter2 === kvReqAfter1, `requests ${kvReqBefore}→${kvReqAfter1}→${kvReqAfter2}`);
    check("v4.8 mock KV 全链路：AI 缓存写入 KV 并带 TTL", aiCacheKeys.length >= 1 && kvTtl.get(aiCacheKeys[0]) === 24 * 3600, `keys=${aiCacheKeys.length}`);
    await new Promise(r => kvServerApp.close(r));
    if(kvSrv.closeAllConnections) kvSrv.closeAllConnections();
    await new Promise(r => kvSrv.close(r));

    const errors = page.events.filter(e =>
      e.method === "Runtime.exceptionThrown" ||
      (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")
    );
    check("mock 流程控制台 0 错误", errors.length === 0, errors.length ? JSON.stringify(errors[0]).slice(0, 200) : "");
  }finally{
    page.close();
    proc.kill("SIGKILL");
    server.close();
    if(mockServer.closeAllConnections) mockServer.closeAllConnections();
    mockServer.close();
    try{ fs.rmSync(profile, { recursive:true, force:true, maxRetries:5, retryDelay:120 }); }catch(_e){}
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
}

main().catch(e => { console.error("mock AI 测试异常：", e.message); process.exit(1); });
