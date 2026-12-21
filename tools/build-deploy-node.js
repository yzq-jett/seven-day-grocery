/* v4.5 一键部署包生成 / 校验（npm run build:deploy / npm run check:deploy）
   把构建产物与运行时源码同步到 deploy-node/（FunctionWeb 固定输出目录）：
     dist/    → deploy-node/dist/     （先跑 npm run build）
     server/  → deploy-node/server/   （入口 server/index.js）
     src 运行时模块 → deploy-node/src/...（从 server/ 出发按相对 import 递归收集，不再手写清单）
     package.json → 精简清单（只有 start、engines >=20、无 devDependencies，版本跟随根目录）
     README.md    ← tools/deploy-node-README.md（部署包专用说明模板，随仓库维护）
     .env.example ← 根目录 .env.example（仅变量名与说明；源码 ZIP 不包含 .env*）
   用法：
     node tools/build-deploy-node.js          写入并清理多余文件
     node tools/build-deploy-node.js --check  只校验，不一致时退出码 1，不改任何文件
     node tools/build-deploy-node.js --deps   仅校验 server → src 运行时依赖闭包并列出模块（守卫用） */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY = path.join(ROOT, "deploy-node");
const CHECK = process.argv.includes("--check");
const DEPS_ONLY = process.argv.includes("--deps");

function die(msg){
  console.error("[deploy-node] " + msg);
  process.exit(1);
}

const relPosix = abs => path.relative(ROOT, abs).split(path.sep).join("/");

/* 提取静态 import / export from / 动态 import 的相对路径说明符 */
function relativeSpecifiers(code){
  const specs = [];
  const re = /(?:^|[\s;])(?:import|export)\s+(?:[^'";]*?\s+from\s+)?["']([^"']+)["']|(?:^|[^\w$])import\s*\(\s*["']([^"']+)["']\s*\)/g;
  let m;
  while((m = re.exec(code))){
    const spec = m[1] || m[2];
    if(spec && spec.startsWith(".")) specs.push(spec);
  }
  return specs;
}

function resolveImport(fromAbs, spec){
  const base = path.resolve(path.dirname(fromAbs), spec.split("?")[0].split("#")[0]);
  const candidates = [base, base + ".js", base + ".json", path.join(base, "index.js")];
  for(const cand of candidates){
    if(fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  die("无法解析相对依赖 " + spec + "（来自 " + relPosix(fromAbs) + "）");
}

/* 从 server/ 入口出发递归收集 src/ 运行时模块；新增 import 会自动进入部署包 */
function collectRuntimeSrc(){
  const runtime = new Map(); // rel -> abs
  const visited = new Set();
  const serverDir = path.join(ROOT, "server");
  const srcDir = path.join(ROOT, "src");

  function visit(abs){
    if(visited.has(abs)) return;
    visited.add(abs);
    if(!/\.(?:js|json)$/.test(abs)) return;
    if(abs.endsWith(".json")) return;
    const code = fs.readFileSync(abs, "utf8");
    for(const spec of relativeSpecifiers(code)){
      const target = resolveImport(abs, spec);
      if(target.startsWith(srcDir + path.sep)){
        const rel = relPosix(target);
        runtime.set(rel, target);
        visit(target);
      } else if(target.startsWith(serverDir + path.sep)){
        visit(target);
      } else {
        die("运行时代码引用了部署范围外的文件 " + relPosix(target) + "（来自 " + relPosix(abs) + "）");
      }
    }
  }

  for(const rel of walk(serverDir)){
    if(rel.endsWith(".js")) visit(path.join(serverDir, rel));
  }
  return [...runtime.keys()].sort();
}

/* 守卫：server/ 与已收集 src 模块中的每条相对 import 都必须落在部署文件集合内 */
function assertRuntimeClosure(runtimeSrc){
  const serverDir = path.join(ROOT, "server");
  const allowedServer = new Set(walk(serverDir).map(rel => "server/" + rel));
  const allowedSrc = new Set(runtimeSrc);
  const files = [
    ...walk(serverDir).filter(rel => rel.endsWith(".js")).map(rel => path.join(serverDir, rel)),
    ...runtimeSrc.filter(rel => rel.endsWith(".js")).map(rel => path.join(ROOT, rel))
  ];
  const errors = [];
  for(const abs of files){
    const code = fs.readFileSync(abs, "utf8");
    for(const spec of relativeSpecifiers(code)){
      const target = resolveImport(abs, spec);
      const rel = relPosix(target);
      if(target.startsWith(serverDir + path.sep)){
        if(!allowedServer.has(rel)) errors.push(relPosix(abs) + " → " + rel + " 未随 server/ 复制");
      } else if(target.startsWith(path.join(ROOT, "src") + path.sep)){
        if(!allowedSrc.has(rel)) errors.push(relPosix(abs) + " → " + rel + " 未收集进运行时 src");
      } else {
        errors.push(relPosix(abs) + " → " + rel + " 超出部署范围");
      }
    }
  }
  if(errors.length){
    errors.forEach(e => console.error("[deploy-node] 依赖闭包错误：" + e));
    die("运行时依赖闭包不完整，请检查 server/ 与 src/ 的相对 import");
  }
}

function walk(dir, base = dir, out = []){
  for(const ent of fs.readdirSync(dir, { withFileTypes: true })){
    if(ent.name === "node_modules" || ent.name === ".DS_Store") continue;
    const abs = path.join(dir, ent.name);
    if(ent.isDirectory()) walk(abs, base, out);
    else if(ent.isFile()) out.push(path.relative(base, abs).split(path.sep).join("/"));
  }
  return out;
}

const RUNTIME_SRC = collectRuntimeSrc();
assertRuntimeClosure(RUNTIME_SRC);
if(DEPS_ONLY){
  console.log("[deploy-node] 运行时依赖闭包校验通过：" + RUNTIME_SRC.length + " 个 src 模块");
  RUNTIME_SRC.forEach(rel => console.log("  " + rel));
  process.exit(0);
}

function deployPackageJSON(){
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const pkg = {
    name: "seven-day-grocery-server",
    private: true,
    version: rootPkg.version,
    type: "module",
    description: "《看着坏了，其实能吃 · 七日菜店》FunctionWeb 部署包：Node 单进程单端口同时托管前端 dist 与 /api（每日榜 / 课堂 / 教练 / 视觉 / 店长 / 复盘）",
    scripts: { start: "node server/index.js" },
    engines: { node: ">=20" }
  };
  return JSON.stringify(pkg, null, 2) + "\n";
}

/* 生成 deploy-node 应有的全部文件：相对路径 → Buffer */
function desiredFiles(){
  const files = new Map();
  const distDir = path.join(ROOT, "dist");
  if(!fs.existsSync(path.join(distDir, "index.html"))) die("找不到 dist/index.html，请先运行 npm run build");
  for(const rel of walk(distDir)) files.set("dist/" + rel, fs.readFileSync(path.join(distDir, rel)));
  for(const rel of walk(path.join(ROOT, "server"))) files.set("server/" + rel, fs.readFileSync(path.join(ROOT, "server", rel)));
  for(const rel of RUNTIME_SRC){
    // 由 collectRuntimeSrc 递归收集，包含 JSON 与新增依赖。
    const abs = path.join(ROOT, rel);
    if(!fs.existsSync(abs)) die("缺少运行时模块 " + rel);
    files.set(rel, fs.readFileSync(abs));
  }
  files.set("package.json", Buffer.from(deployPackageJSON(), "utf8"));
  const readmeTemplate = path.join(ROOT, "tools", "deploy-node-README.md");
  if(!fs.existsSync(readmeTemplate)) die("缺少部署包 README 模板 tools/deploy-node-README.md");
  files.set("README.md", fs.readFileSync(readmeTemplate));
  const envExample = path.join(ROOT, ".env.example");
  if(fs.existsSync(envExample)) files.set(".env.example", fs.readFileSync(envExample));
  return files;
}

/* deploy-node 里由本脚本管理的现有文件（运行时 data/、node_modules/、锁文件不算） */
function managedExisting(){
  if(!fs.existsSync(DEPLOY)) return [];
  const out = [];
  for(const dir of ["dist", "server", "src"]){
    const abs = path.join(DEPLOY, dir);
    if(fs.existsSync(abs)) for(const rel of walk(abs)) out.push(dir + "/" + rel);
  }
  if(fs.existsSync(path.join(DEPLOY, "package.json"))) out.push("package.json");
  if(fs.existsSync(path.join(DEPLOY, "README.md"))) out.push("README.md");
  if(fs.existsSync(path.join(DEPLOY, ".env.example"))) out.push(".env.example");
  return out;
}

const want = desiredFiles();
const have = managedExisting();
const haveSet = new Set(have);
const missing = [...want.keys()].filter(k => !haveSet.has(k));
const extra = have.filter(k => !want.has(k));
const differ = [...want.keys()].filter(k => haveSet.has(k) && !want.get(k).equals(fs.readFileSync(path.join(DEPLOY, k))));

if(CHECK){
  if(missing.length || extra.length || differ.length){
    console.error("[deploy-node] 与主仓库不一致：缺少 " + missing.length + "，多余 " + extra.length + "，内容不同 " + differ.length);
    missing.slice(0, 10).forEach(f => console.error("  缺少 " + f));
    extra.slice(0, 10).forEach(f => console.error("  多余 " + f));
    differ.slice(0, 10).forEach(f => console.error("  不同 " + f));
    console.error("请运行 npm run build && npm run build:deploy 重新生成。");
    process.exit(1);
  }
  console.log("[deploy-node] 校验通过：与主仓库一致（" + want.size + " 个文件）");
  process.exit(0);
}

let written = 0, removed = 0, same = 0;
for(const rel of extra){
  fs.rmSync(path.join(DEPLOY, rel), { force: true });
  removed++;
}
for(const [rel, buf] of want){
  const abs = path.join(DEPLOY, rel);
  if(fs.existsSync(abs) && fs.readFileSync(abs).equals(buf)){ same++; continue; }
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buf);
  written++;
}
/* 清掉 dist / server / src 里被删空后残留的空目录 */
function pruneEmpty(dir){
  if(!fs.existsSync(dir)) return;
  for(const ent of fs.readdirSync(dir, { withFileTypes: true })){
    if(ent.isDirectory()) pruneEmpty(path.join(dir, ent.name));
  }
  if(fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}
for(const dir of ["dist", "server", "src"]) pruneEmpty(path.join(DEPLOY, dir));

const totalBytes = [...want.values()].reduce((n, b) => n + b.length, 0);
console.log("[deploy-node] 已同步 " + want.size + " 个文件（新写/更新 " + written + "，未变 " + same + "，删除 " + removed + "，合计 " + totalBytes + " 字节）");
