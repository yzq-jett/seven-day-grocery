/* v4.5 一键部署包生成 / 校验（npm run build:deploy / npm run check:deploy）
   把构建产物与运行时源码同步到 deploy-node/（FunctionWeb 固定输出目录）：
     dist/    → deploy-node/dist/     （先跑 npm run build）
     server/  → deploy-node/server/   （入口 server/index.js）
     src 运行时 11 模块 → deploy-node/src/...（server 直接 / 间接 import 的 11 个）
     package.json → 精简清单（只有 start、engines >=20、无 devDependencies，版本跟随根目录）
     README.md    ← tools/deploy-node-README.md（部署包专用说明模板，随仓库维护）
     .env.example ← 根目录 .env.example（仅变量名与说明；源码 ZIP 不包含 .env*）
   用法：
     node tools/build-deploy-node.js          写入并清理多余文件
     node tools/build-deploy-node.js --check  只校验，不一致时退出码 1，不改任何文件 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOY = path.join(ROOT, "deploy-node");
const CHECK = process.argv.includes("--check");

/* server/ 运行时直接 / 间接 import 的前端模块（其余 src/ 不需要进部署包）
   v4.6：新增 manager.js（本地先拒答与可见上下文）及其依赖 coach / rules / state / copy */
const RUNTIME_SRC = [
  "src/data/items.js",
  "src/data/items.json",
  "src/data/sources.js",
  "src/data/endings.js",
  "src/data/copy.js",
  "src/game/knowledge.js",
  "src/game/coach.js",
  "src/game/rules.js",
  "src/game/state.js",
  "src/game/manager.js",
  "src/game/photo.js"
];

function die(msg){
  console.error("[deploy-node] " + msg);
  process.exit(1);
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
