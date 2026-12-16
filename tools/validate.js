// 数据一致性校验：node tools/validate.js
// 不依赖浏览器，直接校验 index.html 里的内容层，防止加货/改数值时把数据写坏。
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(FILE, "utf8");

function grab(name, open, close) {
  const startMark = "const " + name + " = " + open;
  const i = html.indexOf(startMark);
  if (i < 0) throw new Error("找不到数据段 const " + name);
  const endMark = "\n" + close + ";";
  const j = html.indexOf(endMark, i);
  if (j < 0) throw new Error("找不到数据段结尾 const " + name);
  return "const " + name + " = " + open + html.slice(i + startMark.length, j) + "\n" + close + ";";
}

const src = [grab("ITEMS", "{", "}"), grab("DAYS", "[", "]")].join("\n");
const env = new Function(src + "\nreturn { ITEMS, DAYS };")();
const { ITEMS, DAYS } = env;

const TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];
const REQUIRED = ["name", "scene", "prompt", "info", "truth", "manual", "reason", "agent", "source"];
const errors = [];
const warn = [];

// 1. 天数与每日货量
if (DAYS.length !== 7) errors.push(`DAYS 应为 7 天，实际 ${DAYS.length}`);
DAYS.forEach((d, i) => {
  if (![3, 5].includes(d.length)) errors.push(`第 ${i + 1} 天货量为 ${d.length}，应为 3 或 5`);
  d.forEach(id => { if (!ITEMS[id]) errors.push(`第 ${i + 1} 天引用了不存在的货品：${id}`); });
});

// 2. 货品字段与状态
Object.entries(ITEMS).forEach(([id, it]) => {
  REQUIRED.forEach(k => { if (!it[k]) errors.push(`${id} 缺少字段 ${k}`); });
  if (!TRUTHS.includes(it.truth)) errors.push(`${id} 状态非法：${it.truth}`);
  if (it.info && ![2, 3].includes(it.info.length)) errors.push(`${id} 的已知信息应为 2-3 条，实际 ${it.info.length}`);
  if (it.manual && it.manual.length !== 2) errors.push(`${id} 的手册候选应为 2 条，实际 ${it.manual && it.manual.length}`);
  if (it.truth === "safe" && !it.supplier) warn.push(`${id} 是安全货但没写供货商口径（可接受）`);
});

// 3. 场景图是否都有对应实现
const scenes = new Set(Object.values(ITEMS).map(i => i.scene));
scenes.forEach(s => {
  if (!html.includes("\n  " + s + ": () =>") && !html.includes('\n  "' + s + '": () =>')) errors.push(`场景 ${s} 没有对应 SVG 实现`);
});

// 4. 结局数量与字段
const endMatch = html.match(/const ENDINGS = \{([\s\S]*?)\n\};/);
if (!endMatch) errors.push("找不到 ENDINGS");
else {
  const count = (endMatch[1].match(/^\s{2}[a-zA-Z]+:\{/gm) || []).length;
  if (count < 10) errors.push(`结局数量 ${count}，预期 11`);
}

// 5. 规则手册覆盖
for (let d = 2; d <= 6; d++) {
  if (!html.includes("\n  " + d + ':"')) errors.push(`规则手册缺少第 ${d} 天条目`);
}

// 报告
const total = Object.keys(ITEMS).length;
console.log(`货品 ${total} 份 · ${DAYS.length} 天 · 每日 ${DAYS.map(d => d.length).join("/")}`);
console.log(`状态分布：` + TRUTHS.map(t => `${t} ${Object.values(ITEMS).filter(i => i.truth === t).length}`).join(" · "));
warn.forEach(w => console.log("  warn  " + w));
if (errors.length) {
  errors.forEach(e => console.log("  ERROR " + e));
  console.log(`\n✕ 校验失败：${errors.length} 项`);
  process.exit(1);
} else {
  console.log("\n✓ 数据校验通过");
}
