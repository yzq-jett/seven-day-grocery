/* 内容构建门禁（v4.2）
   用法：node tools/check-content.js
   npm run build / build:single 会先跑它，再交给 Vite。

   校验四件事：
   1) 字段完整与类型（名称、题面、信息、状态、手册、理由、病原、来源）
   2) 场景存在（src/data/scenes.js 里有内联 SVG 或外置 SVG 兜底）
   3) 来源合法（国家标准 / 机构指南 / 教材 / 科普辟谣，或明确写「暂无专项权威来源」）
   4) 货单引用（DAYS 与四季 POOL 里不能出现不存在的 ID）
   有错误时退出码 1，构建直接失败；警告不会阻断构建。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DAYS, POOL } from "../src/data/days.js";
import { SCENES, SCENE_ART } from "../src/data/scenes.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const JSON_PATH = path.join(ROOT, "src", "data", "items.json");
const items = JSON.parse(fs.readFileSync(JSON_PATH, "utf8"));

const TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];
const REQUIRED = ["name", "scene", "prompt", "info", "truth", "manual", "reason", "agent", "source"];
const errors = [];
const warn = [];

/* 来源白名单：命中任意前缀即视为「可核查来源」 */
const SOURCE_PREFIXES = [
  "GB 2760", "GB 2761", "GB 2762", "GB 2763", "GB 4789", "GB 5009",
  "EFSA", "USDA", "UC IPM", "UC Davis", "WHO", "IARC",
  "《食品卫生学》", "食品卫生学", "食品化学", "食品微生物学", "食品安全", "采后生理", "植物病理学",
  "科普中国", "国家市场监督管理总局", "国家卫生健康委员会", "农业农村部",
  "赤峰市", "淄博市", "Frontiers", "暂无专项权威来源"
];
function sourceLegal(s){
  const t = String(s || "").trim();
  if(!t) return false;
  if(t === "—") return true;
  return SOURCE_PREFIXES.some(p => t.startsWith(p));
}

/* ---------- 1. 字段与类型 ---------- */
const seenName = new Map();
Object.entries(items).forEach(([id, it]) => {
  const at = `items.${id}`;
  if(!/^[a-z][a-zA-Z0-9]*$/.test(id)) errors.push(`${at}：ID 应为小驼峰英文`);
  if(!it || typeof it !== "object") { errors.push(`${at}：不是对象`); return; }
  REQUIRED.forEach(k => { if(it[k] == null || it[k] === "") errors.push(`${at}：缺少字段 ${k}`); });
  if(typeof it.name !== "string" || !it.name.trim()) errors.push(`${at}：name 必须是非空字符串`);
  if(seenName.has(it.name)) errors.push(`${at}：货名「${it.name}」与 ${seenName.get(it.name)} 重复`);
  else seenName.set(it.name, id);
  if(!TRUTHS.includes(it.truth)) errors.push(`${at}：truth 非法「${it.truth}」`);
  if(!Array.isArray(it.info) || it.info.length < 2 || it.info.length > 3 || it.info.some(x => typeof x !== "string" || !x.trim()))
    errors.push(`${at}：info 必须是 2–3 条非空字符串`);
  if(!Array.isArray(it.manual) || it.manual.length !== 2 || it.manual.some(x => typeof x !== "string" || !x.trim()))
    errors.push(`${at}：manual 必须是 2 条非空字符串`);
  ["supplier", "lie"].forEach(k => {
    if(it[k] !== null && it[k] !== undefined && typeof it[k] !== "string") errors.push(`${at}：${k} 必须是字符串或 null`);
  });
  if(it.hurt !== undefined && typeof it.hurt !== "string") errors.push(`${at}：hurt 必须是字符串`);
  if(typeof it.reason !== "string" || it.reason.trim().length < 12) errors.push(`${at}：reason 太短（至少 12 字）`);
});

/* ---------- 2. 场景 ---------- */
Object.entries(items).forEach(([id, it]) => {
  const s = it && it.scene;
  if(!s) return;
  if(typeof SCENES[s] !== "function" && !SCENE_ART[s]) errors.push(`items.${id}：场景「${s}」没有 SVG 实现，也没有外置图兜底`);
});

/* ---------- 3. 来源 ---------- */
let noSource = 0;
Object.entries(items).forEach(([id, it]) => {
  if(!it || !it.source) return;
  if(!sourceLegal(it.source)) errors.push(`items.${id}：来源「${it.source}」不在白名单内，也非「暂无专项权威来源」`);
  if(String(it.source).startsWith("暂无专项权威来源")) noSource++;
  if(it.truth !== "safe" && it.source === "—") errors.push(`items.${id}：非安全货必须有来源或明确标注暂无专项来源`);
  if(it.truth === "safe" && it.agent === "—" && it.source !== "—") warn.push(`items.${id}：安全货没有病原，但写了来源`);
});
if(noSource) warn.push(`${noSource} 份货标注「暂无专项权威来源」，已使用保守表述`);

/* ---------- 4. 货单引用 ---------- */
const ids = new Set(Object.keys(items));
DAYS.forEach((d, i) => d.forEach(id => { if(!ids.has(id)) errors.push(`DAYS 第 ${i + 1} 天引用了不存在的货品：${id}`); }));
Object.entries(POOL).forEach(([season, list]) => {
  list.forEach(id => { if(!ids.has(id)) errors.push(`POOL.${season} 引用了不存在的货品：${id}`); });
});

/* ---------- 5. 平衡提示 ---------- */
const byTruth = {};
Object.values(items).forEach(it => { byTruth[it.truth] = (byTruth[it.truth] || 0) + 1; });
const sceneCount = new Set(Object.values(items).map(i => i.scene)).size;
const size = fs.statSync(JSON_PATH).size;

console.log(`内容门禁：${Object.keys(items).length} 份货 · ${sceneCount} 个场景 · ${(size / 1024).toFixed(1)} KB`);
console.log("状态分布：" + TRUTHS.map(t => `${t} ${byTruth[t] || 0}`).join(" · "));
warn.forEach(w => console.log("  warn  " + w));
if(errors.length){
  errors.forEach(e => console.log("  ERROR " + e));
  console.log(`\n✕ 内容校验失败：${errors.length} 项`);
  process.exit(1);
}
console.log("✓ 内容校验通过（字段 / 场景 / 来源 / 货单引用）");
