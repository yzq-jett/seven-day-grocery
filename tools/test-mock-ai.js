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
    const ai = await ansInfo();
    const aiReq = mock.requests[mock.requests.length - 1];
    check("前端 mode:ai：问店长显示模型答案与 AI 增强标签", gotAI && /AI 增强/.test(ai.via) && /mock AI 店长/.test(ai.txt), ai.via);
    check("前端 mode:ai：请求带 max_tokens=400 且无隐藏字段", mock.requests.length > reqBefore && aiReq.body.max_tokens === 400 && !/truth|lethal|borderline|toxin|microbe/.test(JSON.stringify(aiReq.body)), `max_tokens=${aiReq.body.max_tokens}`);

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
    await ask("当前局面怎么样？");
    const got500 = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fb500 = await ansInfo();
    check("前端 500：回退本地并提示 AI 暂不可用", got500 && /AI 暂不可用，已回退本地检索/.test(fb500.txt) && /本地规则/.test(fb500.txt));

    /* 4) 上游 429 */
    mock.mode = "429";
    await freshGame();
    await ask("当前局面怎么样？");
    const got429 = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fb429 = await ansInfo();
    check("前端 429（上游）：回退本地并提示 AI 暂不可用", got429 && /AI 暂不可用，已回退本地检索/.test(fb429.txt));

    /* 5) 服务端超时（3 秒测试超时） */
    mock.mode = "timeout";
    await freshGame();
    const t0 = Date.now();
    await ask("当前局面怎么样？");
    const gotTimeout = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 5000);
    const elapsed = Date.now() - t0;
    const fbTimeout = await ansInfo();
    check("前端超时：回退本地并提示 AI 暂不可用", gotTimeout && /AI 暂不可用，已回退本地检索/.test(fbTimeout.txt) && elapsed >= 2800, `耗时 ${elapsed}ms`);

    /* 6) 输出越界（处置建议）→ 502 回退，违规文本不显示 */
    mock.mode = "ok";
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"建议直接卖掉这份货，马上处理。", citations:[], followUp:"" });
    await freshGame();
    await ask("当前局面怎么样？");
    const gotGuard = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fbGuard = await ansInfo();
    check("前端越界：回退本地且不显示违规文本", gotGuard && /AI 暂不可用，已回退本地检索/.test(fbGuard.txt) && !/建议直接卖掉/.test(fbGuard.txt));

    /* 7) 服务端次数 429（同一局同一天第 6 次） */
    mock.mode = "ok";
    mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock 正常回答。", citations:[], followUp:"继续。" });
    await freshGame();
    for(let i = 0; i < 6; i++){
      await ask("当前局面怎么样？");
      await sleep(320);
    }
    const gotQuota = await waitFor(`(() => { const a=document.querySelector(".manager-drawer .coach-ans"); return !!a && /次数已达上限/.test(a.innerText) && /AI 暂不可用，已回退本地/.test(a.innerText); })()`, 3000);
    const fbQuota = await ansInfo();
    check("前端次数 429：提示上限并回退本地", gotQuota && /次数已达上限/.test(fbQuota.txt) && /AI 暂不可用，已回退本地检索/.test(fbQuota.txt));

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
