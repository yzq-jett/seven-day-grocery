#!/usr/bin/env node
/*
 * v2.6 增强场景图生成器
 * 从 index.html 的 SCENES 里取出已有的矢量造型，套上统一的外景（暗色台面、顶光、接触投影、暗角），
 * 输出 900×600 的独立 SVG 到 public/art/scenes/（构建后即 dist/art/scenes/）。这样：
 *   1) 造型与游戏内元素一致，不另起一套画风；
 *   2) 外置文件可被 Service Worker 缓存，也便于单独替换；
 *   3) 单文件构建时由 vite.config.single.js 转成 data URI 内联，file:// 直接可用。
 *
 * 每个场景可调三个数：s=放大倍数，by=造型底边的 y（300×200 坐标系），cx=造型水平中心。
 * 生成时按「底边落在台面 466」反推平移量，保证每一份货都稳稳立在台面上。
 * 用法：node tools/gen_scenes.js [--only=apple-bruise,strawberry]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "art", "scenes");
fs.mkdirSync(OUT, { recursive: true });

/* ---- v3.0：造型直接来自 src/data/scenes.js ---- */
const html = fs.readFileSync(path.join(ROOT, "src", "data", "scenes.js"), "utf8");
function artOf(key) {
  const re = new RegExp("^\\s{2}\"?" + key + "\"?\\s*:\\s*\\(\\)\\s*=>\\s*`([\\s\\S]*?)`", "m");
  const m = html.match(re);
  if (!m) throw new Error("SCENES 里找不到 " + key);
  return m[1].trim();
}

/* ---- 场景配置：主题色 / 造型参数 / 前景点缀 ---- */
const SCENES = {
  "apple-bruise": {
    label: "磕碰苹果", accent: "#D9483B", s: 2.7, by: 156, cx: 150, sh: 168,
    extra: ``
  },
  strawberry: {
    label: "长毛草莓", accent: "#E2513F", s: 2.7, by: 167, cx: 150, sh: 150,
    extra: `<g fill="#EAF2E6" opacity=".4">
      <circle cx="286" cy="222" r="3"/><circle cx="318" cy="192" r="2.2"/><circle cx="262" cy="186" r="2"/>
      <circle cx="334" cy="234" r="2.6"/><circle cx="300" cy="158" r="1.8"/>
    </g>`
  },
  banana: {
    label: "发黑香蕉", accent: "#E9C542", s: 2.8, by: 163, cx: 146, sh: 170,
    extra: `<g fill="#4A3B15" opacity=".3">
      <ellipse cx="266" cy="456" rx="9" ry="3"/><ellipse cx="296" cy="464" rx="6" ry="2.4"/>
    </g>`
  },
  potato: {
    label: "发芽土豆", accent: "#C99A5E", s: 2.7, by: 168, cx: 150, sh: 175,
    extra: `<g fill="#6B5533" opacity=".45">
      <circle cx="234" cy="460" r="4"/><circle cx="252" cy="468" r="2.6"/>
      <circle cx="690" cy="462" r="3.4"/><circle cx="664" cy="454" r="2.2"/>
    </g>`
  },
  flour: {
    label: "结块面粉", accent: "#E3D8C0", s: 2.6, by: 163, cx: 150, sh: 150,
    extra: `<g fill="#F7F1E3" opacity=".13">
      <circle cx="300" cy="440" r="26"/><circle cx="268" cy="452" r="15"/><circle cx="332" cy="452" r="12"/>
    </g>`
  },
  peanut: {
    label: "霉花生", accent: "#D9B87A", s: 2.6, by: 164, cx: 150, sh: 150,
    extra: `<g fill="#8A6A3C" opacity=".45">
      <ellipse cx="262" cy="458" rx="7" ry="3" transform="rotate(-12 262 458)"/>
      <ellipse cx="660" cy="452" rx="5" ry="2.4" transform="rotate(16 660 452)"/>
    </g>`
  },
  tremella: {
    label: "泡发银耳", accent: "#F1E8D8", s: 2.5, by: 170, cx: 150, sh: 175,
    extra: `<g stroke="#CFE2D6" stroke-width="2" fill="none" opacity=".22">
      <path d="M296 292c26-22 54-30 76-26"/><path d="M604 286c-18-18-38-26-56-26"/>
    </g>`
  },
  sugarcane: {
    label: "霉变甘蔗", accent: "#A8844E", s: 2.4, by: 175, cx: 160, sh: 170,
    extra: `<g fill="#C4482F" opacity=".22">
      <circle cx="700" cy="462" r="6"/><circle cx="718" cy="456" r="3.4"/>
    </g>`
  },
  tomato: {
    label: "裂口番茄", accent: "#D3412F", s: 2.6, by: 170, cx: 150, sh: 160,
    extra: `<g fill="#D3412F" opacity=".25">
      <ellipse cx="288" cy="460" rx="10" ry="3.4"/><ellipse cx="668" cy="454" rx="7" ry="2.6"/>
    </g>`
  },
  crab: {
    label: "死蟹", accent: "#E0705A", s: 2.7, by: 168, cx: 150, sh: 210,
    extra: `<g stroke="#CFE2D6" stroke-width="2.4" fill="none" opacity=".18" stroke-linecap="round">
      <path d="M338 292c-14-26-6-44 8-52"/><path d="M562 292c14-26 6-44-8-52"/>
    </g>`
  }
};

const TABLE_Y = 466;

function build(key, cfg) {
  const art = artOf(key);
  const s = cfg.s, tx = (450 - s * cfg.cx).toFixed(1), ty = (TABLE_Y - s * cfg.by).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" width="900" height="600" role="img" aria-label="${cfg.label}插画">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2A3A31"/><stop offset=".62" stop-color="#1A2620"/><stop offset="1" stop-color="#111A15"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${cfg.accent}" stop-opacity=".22"/>
      <stop offset=".55" stop-color="${cfg.accent}" stop-opacity=".05"/>
      <stop offset="1" stop-color="${cfg.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#F2E6C8" stop-opacity=".11"/>
      <stop offset="1" stop-color="#F2E6C8" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5C4830"/><stop offset=".35" stop-color="#3E3021"/><stop offset="1" stop-color="#241C14"/>
    </linearGradient>
    <radialGradient id="pool" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#FFE9B8" stop-opacity=".16"/>
      <stop offset="1" stop-color="#FFE9B8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig" cx="50%" cy="44%" r="72%">
      <stop offset=".52" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".5"/>
    </radialGradient>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="16"/>
    </filter>
    <filter id="tight" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
  </defs>
  <rect width="900" height="600" fill="url(#bg)"/>
  <g stroke="#FFFFFF" stroke-opacity=".045" stroke-width="1.5">
    <path d="M0 126h900"/><path d="M0 300h900"/>
  </g>
  <g stroke="#FFFFFF" stroke-opacity=".028" stroke-width="1">
    <path d="M0 212h900"/><path d="M0 388h900"/>
  </g>
  <ellipse cx="450" cy="300" rx="330" ry="250" fill="url(#glow)"/>
  <path d="M336 0h228l128 466H208z" fill="url(#beam)"/>
  <path d="M0 470h900v130H0z" fill="url(#wood)"/>
  <path d="M0 470h900v7H0z" fill="#A08052" opacity=".38"/>
  <ellipse cx="450" cy="484" rx="250" ry="40" fill="url(#pool)"/>
  <g stroke="#000" stroke-opacity=".13" stroke-width="2" stroke-linecap="round">
    <path d="M40 512h280"/><path d="M210 552h360"/><path d="M556 520h300"/><path d="M120 582h260"/>
  </g>
  <ellipse cx="450" cy="${TABLE_Y + 4}" rx="${cfg.sh}" ry="20" fill="#000" opacity=".5" filter="url(#soft)"/>
  <ellipse cx="450" cy="${TABLE_Y + 2}" rx="${Math.round(cfg.sh * 0.62)}" ry="10" fill="#000" opacity=".45" filter="url(#tight)"/>
  <g transform="translate(${tx},${ty}) scale(${s})">${art}</g>
  ${cfg.extra || ""}
  <rect width="900" height="600" fill="url(#vig)"/>
</svg>
`;
}

const onlyArg = process.argv.find(a => a.startsWith("--only="));
const keys = onlyArg ? onlyArg.slice(7).split(",").map(k => k.trim()) : Object.keys(SCENES);
let total = 0;
keys.forEach(k => {
  const cfg = SCENES[k];
  if (!cfg) throw new Error("未定义的场景：" + k);
  const svg = build(k, cfg);
  fs.writeFileSync(path.join(OUT, k + ".svg"), svg);
  total += Buffer.byteLength(svg);
  console.log("✓ public/art/scenes/" + k + ".svg  " + (Buffer.byteLength(svg) / 1024).toFixed(1) + " KB");
});
console.log("共 " + keys.length + " 个场景，" + (total / 1024).toFixed(1) + " KB");
