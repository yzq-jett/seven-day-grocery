/* v4.3 断 API 降级测试（npm run test:degrade）
   只起一个纯静态服务器（没有 /api），验证：
     1) 每日榜显示「本期榜单仅本机」，不出现提交按钮；
     2) 课堂模式如实说明连不上，加入/创建按钮不可用；
     3) 没有服务端时游戏照常开张、五个处置都在；
     4) 全程控制台 0 错误。
   用法：node tools/test-degrade.js（先 npm run build） */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { dateKey, dailySeed } from "../server/validate.js";

const ROOT = path.resolve("dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const MIME = { ".html":"text/html;charset=utf-8", ".js":"text/javascript;charset=utf-8", ".css":"text/css;charset=utf-8", ".json":"application/json", ".webmanifest":"application/manifest+json", ".svg":"image/svg+xml", ".png":"image/png", ".webp":"image/webp", ".ico":"image/x-icon" };

function serve(){
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    if(url.startsWith("/api")){ res.writeHead(404, { "content-type":"application/json" }); res.end('{"ok":false,"error":"not_found"}'); return; }
    let file = path.join(ROOT, url === "/" ? "index.html" : url);
    if(!file.startsWith(ROOT)){ res.writeHead(403).end(); return; }
    if(!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, "index.html");
    res.writeHead(200, { "content-type":MIME[path.extname(file)] || "application/octet-stream", "cache-control":"no-store" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r({ server, port:server.address().port })));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
    }catch(_e){ /* 还没起来 */ }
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

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

async function main(){
  if(!CHROME) throw new Error("找不到 Chrome");
  if(!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");
  const { server, port } = await serve();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-degrade-"));
  const { proc, wsUrl } = await launch(profile);
  const page = await cdp(wsUrl);
  const base = `http://127.0.0.1:${port}/`;
  const key = dateKey(), seed = dailySeed(key);

  try{
    for(const [w, h] of [[390, 844], [1440, 900]]){
      await page.send("Emulation.setDeviceMetricsOverride", { width:w, height:h, deviceScaleFactor:1, mobile:w < 700 });
      await page.send("Page.navigate", { url:base });
      await sleep(700);
      await page.evaluate(`(()=>{
        localStorage.clear();
        const rec = { key:${JSON.stringify(key)}, seed:${seed}, season:"autumn", grade:"B", title:"勉强撑住",
          rows:["🟩🟩🟥","🟩🟩🟩","🟩🟨🟩"], cells:"🟩🟩🟥🟩🟩🟩🟩🟨🟩",
          correct:7, total:9, wrong:{microbe:1,waste:1}, stuck:["隔夜米饭"], done:true, ts:Date.now() };
        localStorage.setItem("qcr_daily", JSON.stringify({ [${JSON.stringify(key)}]:rec }));
        localStorage.setItem("qcr_nick", JSON.stringify("本机小满"));
      })()`);
      await page.send("Page.navigate", { url:base });
      await sleep(900);
      const tag = `${w}x${h}`;

      await page.evaluate(`document.getElementById("homeMenuBtn").click()`);
      await sleep(320);
      await page.evaluate(`document.getElementById("hmBoard").click()`);
      await sleep(1500);
      const board = await page.evaluate(`(()=>{
        const d = document.querySelector(".drawer");
        return {
          text: d ? d.innerText : "",
          hasSubmit: !!document.getElementById("cmSubmit"),
          hasLocal: !!document.querySelector(".cm-row.me"),
          hasRetry: !!document.getElementById("cmRetry"),
          overflow: document.documentElement.scrollWidth > innerWidth + 1
        };
      })()`);
      check(`${tag} 每日榜标注「本期榜单仅本机」`, board.text.includes("本期榜单仅本机") && board.text.includes("未连接服务端"));
      check(`${tag} 无服务端时不出现提交按钮`, board.hasSubmit === false);
      check(`${tag} 仍显示本机成绩`, board.hasLocal && /7\/9/.test(board.text));
      check(`${tag} 每日榜无横向溢出`, !board.overflow);

      await page.evaluate(`document.querySelector(".drawer-mask").click()`);
      await sleep(260);
      await page.evaluate(`document.getElementById("homeMenuBtn").click()`);
      await sleep(320);
      await page.evaluate(`document.getElementById("hmClass").click()`);
      await sleep(1200);
      const room = await page.evaluate(`(()=>{
        const d = document.querySelector(".drawer");
        const join = document.getElementById("cmJoin");
        return { text:d ? d.innerText : "", disabled: join ? join.disabled : null, retry:!!document.getElementById("cmRetry") };
      })()`);
      check(`${tag} 课堂模式离线如实提示`, room.text.includes("本期榜单仅本机") && room.disabled === true);
      check(`${tag} 课堂模式提供重试`, room.retry === true);

      await page.evaluate(`document.querySelector(".drawer-mask").click()`);
      await sleep(240);

      /* v4.4 教练：没有服务端也能本地检索、带来源编号 */
      await page.evaluate(`document.getElementById("homeMenuBtn").click()`);
      await sleep(320);
      await page.evaluate(`document.getElementById("hmCoach").click()`);
      await sleep(900);
      await page.evaluate(`(()=>{
        const i=document.querySelector("#coachQ");
        i.value="裂口番茄主要怕什么？";
        document.querySelector("#coachAsk").click();
      })()`);
      await sleep(600);
      const coach = await page.evaluate(`(()=>{
        const a=document.querySelector(".coach-ans");
        return { text:a?a.innerText:"", cites:[...document.querySelectorAll(".coach-cite-id")].map(x=>x.textContent),
          badge:(document.querySelector(".ai-badge")||{}).textContent||"" };
      })()`);
      check(`${tag} 离线也能本地检索并带来源`, coach.cites.includes("S9") && /追问/.test(coach.text), coach.cites.join(","));
      check(`${tag} 离线模式标注如实`, /离线|未配置模型/.test(coach.badge), coach.badge.trim());

      await page.evaluate(`document.querySelector(".drawer-mask").click()`);
      await sleep(240);
      await page.evaluate(`document.getElementById("homeMenuBtn").click()`);
      await sleep(320);
      await page.evaluate(`document.getElementById("hmPhoto").click()`);
      await sleep(900);
      const photoInit = await page.evaluate(`(()=>{
        const d=document.querySelector(".drawer");
        return { text:d?d.innerText:"", manual:!!document.querySelector("#phManual") };
      })()`);
      check(`${tag} 拍照辅助离线走手动兜底`, photoInit.manual && /没有视觉模型/.test(photoInit.text));
      const photo = await page.evaluate(`(()=>{
        const sel=document.querySelector("#phItem");
        const o=[...sel.options].find(x=>x.textContent.includes("裂口番茄"));
        if(o) sel.value=o.value;
        const c=document.querySelector('.ph-sym input[value="crack"]');
        if(c) c.checked=true;
        document.querySelector("#phManual").click();
        return o?o.textContent:"";
      })()`);
      await sleep(400);
      const advice = await page.evaluate(`(()=>{
        const o=document.querySelector(".ph-out");
        return { text:o?o.innerText:"", cites:[...document.querySelectorAll(".coach-cite-id")].map(x=>x.textContent) };
      })()`);
      check(`${tag} 手动兜底生成风险点与 S9 依据`, !!photo && advice.cites.includes("S9") && /风险点/.test(advice.text));
      check(`${tag} 不判断能不能吃`, /不判断/.test(advice.text));

      await page.evaluate(`document.querySelector(".drawer-mask").click()`);
      await sleep(240);
      await page.evaluate(`document.getElementById("startBtn").click()`);
      await sleep(800);
      const game = await page.evaluate(`(()=>{
        const acts = [...document.querySelectorAll(".act")];
        return { n:acts.length, prompt:!!document.querySelector(".prompt") };
      })()`);
      check(`${tag} 无服务端仍能开张游玩`, game.n === 5 && game.prompt);
    }

    const errors = page.events.filter(e =>
      e.method === "Runtime.exceptionThrown" ||
      (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")
    );
    check("降级过程控制台 0 错误", errors.length === 0, errors.length ? JSON.stringify(errors[0]).slice(0, 200) : "");
  }finally{
    page.close();
    proc.kill("SIGKILL");
    server.close();
    try{ fs.rmSync(profile, { recursive:true, force:true, maxRetries:5, retryDelay:120 }); }catch(_e){}
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
}

main().catch(e => { console.error("降级测试异常：", e.message); process.exit(1); });
