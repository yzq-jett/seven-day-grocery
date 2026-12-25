/* v4.31.3 Service Worker 错误缓存防回归（npm run test:v4313）
   背景：线上用户打开 https://37rtx8ocyfl4dfio8xq.traesite.cn/#app 只有未加载样式的
        「跳到主要内容」链接，页面空白。复现确认：v4.31.2 及以前的 SW 在静态资源
        cache-miss 回源时，把部署间隙拿到的 404 也写进了缓存；hashed 资源随后一直
        cache-first 命中这个 404，即使部署完成、刷新页面也永久停在空白页。
   本测试锁住：
     1) SW_VERSION 与 package.json 版本一致；
     2) SW 静态资源分支只在 res.ok 时写缓存，命中非 2xx 旧缓存会先删再回源；
     3) 浏览器实测：部署间隙新 hashed 资源 404 不写缓存，部署完成后同一旧会话
        自动恢复渲染，不再需要手动清缓存；
     4) 已中毒缓存（手工写入 404）命中后能自愈并回填 200；
     5) 旧会话（同一 profile 重启 + 禁用 HTTP 缓存）打开首页与关键路由正常；
     6) 旧会话仍由 v4.31.3 SW 接管、缓存键完整。
   用法：npm run build && node tools/test-v4313-sw-cache.js（需要本机 Chrome） */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.resolve(ROOT_DIR, "dist");
const CHROME = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
const swSrc = fs.readFileSync(path.join(ROOT_DIR, "public", "sw.js"), "utf8");
const swVer = (swSrc.match(/const SW_VERSION = "([^"]+)"/) || [])[1];
check("v4.31.3 SW_VERSION 与 package.json 版本一致",
  swVer === `v${pkg.version}-sw1`, `SW_VERSION=${swVer} version=${pkg.version}`);

const fetchBranch = swSrc.slice(swSrc.indexOf("/* v4.31.3：只缓存 2xx"));
check("v4.31.3 SW 静态资源只缓存 res.ok，非 2xx 命中先删再回源",
  /if \(hit && hit\.ok\) return hit;/.test(fetchBranch)
  && /if \(hit\)[\s\S]*cache\.delete\(req\)/.test(fetchBranch)
  && /if \(res && res\.ok\)[\s\S]*cache\.put\(req, copy\)/.test(fetchBranch)
  && !/cache\.put\(req, copy\)[\s\S]*return res;\s*\}\);/.test(fetchBranch.replace(/if \(res && res\.ok\)[\s\S]*?cache\.put\(req, copy\)\)\.catch\(\(\) => \{\}\);\s*\}\s*return res;/, "")),
  "fetchBranch guards ok");

if(!CHROME) throw new Error("找不到 Chrome");
if(!fs.existsSync(path.join(DIST, "index.html"))) throw new Error("dist/index.html 不存在，先跑 npm run build");

/* ---------- 本地“两次部署”服务器：旧 HTML -> 新 hashed 资源 404 -> 新 hashed 资源 200 ---------- */
const distIndex = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
const entryAssets = [...distIndex.matchAll(/assets\/([^"']+\.(?:js|css))/g)].map(m => m[1]);
const OLD_JS = entryAssets.find(f => /^index-.*\.js$/.test(f)) || entryAssets.find(f => f.endsWith(".js"));
const OLD_CSS = entryAssets.find(f => f.endsWith(".css"));
if(!OLD_JS || !OLD_CSS) throw new Error("dist/index.html 未找到入口 JS/CSS");
const NEW_JS = "index-SWINVAL1.js";
const NEW_CSS = "index-SWINVAL2.css";
const MIME = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".svg":"image/svg+xml", ".png":"image/png", ".webp":"image/webp", ".json":"application/json", ".webmanifest":"application/manifest+json" };
let phase = "old"; // old | broken | fixed
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  let p = u.pathname;
  if(p === "/") p = "/index.html";
  if(p === "/index.html"){
    let html = distIndex;
    if(phase !== "old") html = html.replaceAll(OLD_JS, NEW_JS).replaceAll(OLD_CSS, NEW_CSS);
    res.writeHead(200, { "content-type":MIME[".html"], "cache-control":"no-store" });
    res.end(html);
    return;
  }
  if(p === `/assets/${NEW_JS}` || p === `/assets/${NEW_CSS}`){
    if(phase === "broken"){
      res.writeHead(404, { "content-type":"application/json; charset=utf-8", "cache-control":"no-store" });
      res.end(JSON.stringify({ ok:false, error:"not_found", message:"没有这个文件" }));
      return;
    }
    const src = p.endsWith(".js") ? path.join(DIST, "assets", OLD_JS) : path.join(DIST, "assets", OLD_CSS);
    res.writeHead(200, { "content-type":p.endsWith(".js") ? MIME[".js"] : MIME[".css"], "cache-control":"public, max-age=31536000, immutable" });
    res.end(fs.readFileSync(src));
    return;
  }
  const file = path.join(DIST, decodeURIComponent(p));
  if(!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()){
    res.writeHead(404, { "content-type":"application/json; charset=utf-8", "cache-control":"no-store" });
    res.end(JSON.stringify({ ok:false, error:"not_found", message:"没有这个文件" }));
    return;
  }
  res.writeHead(200, { "content-type":MIME[path.extname(file)] || "application/octet-stream", "cache-control":p.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
  res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

/* ---------- 无头 Chrome CDP ---------- */
async function launch(profile){
  const port = 10360 + Math.floor(Math.random() * 180);
  const proc = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--window-size=1440,1000",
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
async function stopChrome(proc){
  try{ proc.kill("SIGTERM"); }catch(_e){}
  for(let i = 0; i < 30; i++){
    if(proc.exitCode !== null || proc.killed) break;
    await sleep(100);
  }
  try{ proc.kill("SIGKILL"); }catch(_e){}
  await sleep(250);
}
async function cdp(wsUrl){
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const responses = [];
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if(m.id && pending.has(m.id)){
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      return;
    }
    if(m.method === "Network.responseReceived"){
      responses.push({ url:m.params.response.url, status:m.params.response.status });
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id:mid, method, params }));
  });
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
  const evaluate = async expr => {
    const r = await send("Runtime.evaluate", { expression:expr, awaitPromise:true, returnByValue:true });
    if(r.exceptionDetails) throw new Error("页面报错：" + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  return { send, evaluate, responses, clearResponses:() => { responses.length = 0; }, close:() => ws.close() };
}
async function waitFor(page, expr, timeout = 8000){
  const t0 = Date.now();
  while(Date.now() - t0 < timeout){
    try{ if(await page.evaluate(expr)) return true; }catch(_e){}
    await sleep(100);
  }
  return false;
}
async function snapshot(page){
  return page.evaluate(`(async () => {
    const app = document.getElementById("app");
    const skip = document.querySelector(".skip-link");
    const cs = skip ? getComputedStyle(skip) : null;
    const cached = {};
    for(const k of await caches.keys()){
      const c = await caches.open(k);
      for(const req of await c.keys()){
        if(/SWINVAL/.test(req.url)){
          const res = await c.match(req);
          cached[new URL(req.url).pathname] = res ? res.status : null;
        }
      }
    }
    return {
      href: location.href,
      title: document.title,
      appChildren: app ? app.childElementCount : null,
      appLen: app ? app.innerHTML.length : null,
      hasStart: !!document.getElementById("startBtn"),
      hasLesson: !!document.getElementById("lessonEntry"),
      bodyText: (document.body ? document.body.innerText : "").replace(/\\s+/g, " ").trim().slice(0, 120),
      skipTransform: cs ? cs.transform : null,
      skipBg: cs ? cs.backgroundColor : null,
      controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
      cacheKeys: await caches.keys(),
      cached
    };
  })()`);
}

async function main(){
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-v4313-"));
  let { proc, wsUrl } = await launch(profile);
  let page = await cdp(wsUrl);
  try{
    /* 1) 旧版本正常访问：SW 安装并接管 */
    phase = "old";
    await page.send("Page.navigate", { url:BASE });
    await sleep(4200);
    const ready = await waitFor(page, `!!(navigator.serviceWorker && navigator.serviceWorker.controller) && caches.keys().then(k => k.some(x => x.startsWith("qcr-v4313sw1-")))`, 8000);
    await sleep(800);
    const s1 = await snapshot(page);
    check("v4.31.3 首次访问：首页正常渲染，SW v4.31.3 接管并建缓存",
      ready && s1.hasStart && s1.controller && s1.cacheKeys.some(k => k.startsWith("qcr-v4313sw1-")),
      `start=${s1.hasStart} controller=${s1.controller} caches=${s1.cacheKeys.join(",")}`);

    /* 2) 部署间隙：新 HTML 引用的新 hashed JS/CSS 暂时 404 */
    phase = "broken";
    page.clearResponses();
    await page.send("Page.navigate", { url:BASE + "?deploy=broken" });
    await sleep(4200);
    const s2 = await snapshot(page);
    const badCached2 = Object.entries(s2.cached).filter(([, st]) => st !== 200);
    const http404 = page.responses.filter(r => r.status === 404 && /SWINVAL/.test(r.url));
    check("v4.31.3 部署间隙资源 404：页面暂时空白（与用户截图一致），但 SW 不把 404 写进缓存",
      s2.appChildren === 0 && s2.bodyText === "跳到主要内容" && s2.skipTransform === "none" && s2.skipBg === "rgba(0, 0, 0, 0)"
      && Object.keys(s2.cached).length === 0 && badCached2.length === 0 && http404.length >= 2,
      `children=${s2.appChildren} body="${s2.bodyText}" cached=${JSON.stringify(s2.cached)} 404=${http404.map(r => new URL(r.url).pathname).join(",")}`);

    /* 3) 部署完成：同一旧会话直接刷新即可恢复，无需清缓存 */
    phase = "fixed";
    page.clearResponses();
    await page.send("Page.navigate", { url:BASE + "?deploy=fixed" });
    await sleep(4200);
    const s3 = await snapshot(page);
    const httpErr3 = page.responses.filter(r => r.status >= 400 && !/favicon/.test(r.url));
    check("v4.31.3 部署完成后同一旧会话刷新恢复渲染，新 hashed 资源回填为 200",
      s3.hasStart && s3.appChildren > 0 && httpErr3.length === 0
      && s3.cached[`/assets/${NEW_JS}`] === 200 && s3.cached[`/assets/${NEW_CSS}`] === 200,
      `start=${s3.hasStart} children=${s3.appChildren} cached=${JSON.stringify(s3.cached)} err=${httpErr3.length}`);

    /* 4) 模拟 v4.31.2 遗留中毒缓存：缓存里已有一条 404，命中后应删掉并回源 200 */
    const cssUrl = BASE + `assets/${NEW_CSS}`;
    await page.evaluate(`(async () => {
      const keys = (await caches.keys()).filter(k => k.startsWith("qcr-"));
      let n = 0;
      for(const k of keys){
        const c = await caches.open(k);
        if(await c.match(${JSON.stringify(cssUrl)})){
          await c.put(${JSON.stringify(cssUrl)}, new Response("poison", { status:404, headers:{ "content-type":"application/json" } }));
          n++;
        }
      }
      return n;
    })()`);
    page.clearResponses();
    await page.send("Network.setCacheDisabled", { cacheDisabled:true });
    await page.send("Network.clearBrowserCache");
    await page.send("Page.navigate", { url:BASE + "?heal=1" });
    await sleep(4200);
    const s4 = await snapshot(page);
    check("v4.31.3 命中旧缓存里的 404 时自愈：删除后重新回源，页面正常且缓存回填 200",
      s4.hasStart && s4.appChildren > 0 && s4.cached[`/assets/${NEW_CSS}`] === 200
      && !page.responses.some(r => r.status === 404 && /SWINVAL/.test(r.url)),
      `start=${s4.hasStart} cssStatus=${s4.cached[`/assets/${NEW_CSS}`]} children=${s4.appChildren}`);

    /* 5) 旧会话（同一 profile 重启 + 禁用 HTTP 缓存）打开首页与关键路由 */
    page.close();
    await stopChrome(proc);
    ({ proc, wsUrl } = await launch(profile));
    page = await cdp(wsUrl);
    await page.send("Network.setCacheDisabled", { cacheDisabled:true });
    const routes = [
      ["/?old=home", "startBtn"],
      ["/?lesson=1&old=1", null],
      ["/?family=1&old=1", null],
      ["/?elder=1&old=1", null],
      ["/?rescue=1&old=1", null]
    ];
    const oldRouteResults = [];
    for(const [r, sel] of routes){
      page.clearResponses();
      await page.send("Page.navigate", { url:BASE + r.replace(/^\//, "") });
      await sleep(2200);
      const exists = await page.evaluate(`(() => {
        const app = document.getElementById("app");
        return {
          children: app ? app.childElementCount : 0,
          len: app ? app.innerHTML.length : 0,
          sel: ${sel ? `!!document.getElementById("${sel}")` : "true"},
          body: (document.body ? document.body.innerText : "").replace(/\\s+/g, " ").trim().slice(0, 40)
        };
      })()`);
      const err = page.responses.filter(x => x.status >= 400 && !/favicon/.test(x.url));
      oldRouteResults.push({ r, ...exists, err:err.length });
    }
    check("v4.31.3 旧会话（同一 profile 重启 + 禁用 HTTP 缓存）首页与关键路由全部正常渲染",
      oldRouteResults.every(x => x.children > 0 && x.len > 100 && x.sel && x.err === 0),
      oldRouteResults.map(x => `${x.r}:${x.children}/${x.err}`).join(" "));
    const s5 = await snapshot(page);
    check("v4.31.3 旧会话仍由 v4.31.3 SW 接管、缓存键完整",
      s5.controller && s5.cacheKeys.some(k => k.startsWith("qcr-v4313sw1-")),
      `controller=${s5.controller} caches=${s5.cacheKeys.join(",")}`);
  }catch(e){
    console.log("SW 缓存回归异常：", e && e.stack || e);
    check("SW 缓存回归运行未抛异常", false, String(e && e.message || e));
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
