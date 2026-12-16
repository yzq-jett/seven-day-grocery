// 平衡自测：node tools/simulate.js
// 说明：这是对游戏规则的独立复刻，用于检查"全卖/全扔/最优"是否真的会走向不同结局，
// 以及数值有没有崩。它不代表线上代码的每一处细节，但能发现设计层面的失衡。
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
function grab(name, open, close) {
  const start = "const " + name + " = " + open;
  const i = html.indexOf(start);
  const j = html.indexOf("\n" + close + ";", i);
  return "const " + name + " = " + open + html.slice(i + start.length, j) + "\n" + close + ";";
}
const { ITEMS, DAYS } = new Function(grab("ITEMS", "{", "}") + "\n" + grab("DAYS", "[", "]") + "\nreturn { ITEMS, DAYS };")();

const DEG = { safe: "borderline", borderline: "microbe", microbe: "toxin", toxin: "toxin" };
const clamp = v => Math.max(0, Math.min(100, v));
const RISK = { spring: 1.25, summer: 1.35, autumn: 1.0, winter: 0.8 };

function play(policy, season) {
  const risk = RISK[season] || 1;
  const S = { H: 70, P: 50, T: 60, pending: [], carried: [], accidents: 0, waste: 0, sold: 0 };
  for (let day = 1; day <= 7; day++) {
    const due = S.pending.filter(e => e.due <= day);
    S.pending = S.pending.filter(e => e.due > day);
    due.forEach(e => {
      S.H = clamp(S.H + e.h); S.T = clamp(S.T + e.t);
      if (e.h < 0) S.accidents++;
    });
    S.carried = S.carried.map(c => ({ id: c.id, truth: DEG[c.truth] }));
    const queue = S.carried.concat(DAYS[day - 1].map(id => ({ id, truth: ITEMS[id].truth })));
    S.carried = [];
    const limit = day === 6 ? 3 : Infinity;
    let served = 0;
    for (const g of queue) {
      if (served >= limit) { S.carried.push(g); continue; }
      served++;
      const t = g.truth;
      const act = policy(t, g.id, day);
      if (act === "sell") {
        S.P = clamp(S.P + 12); S.sold++;
        if (t === "safe") S.T = clamp(S.T + 3);
        else if (t === "borderline") {
          if (Math.random() < Math.min(0.7, 0.3 * risk)) S.pending.push({ due: day + 1 + Math.floor(Math.random() * 2), h: -8, t: -5 });
        } else if (t === "microbe") S.pending.push({ due: day + 1, h: -12, t: -8 });
        else S.pending.push({ due: day + 2 + Math.floor(Math.random() * 2), h: -20, t: -10 });
      } else if (act === "process") {
        S.P = clamp(S.P + 6);
        if (t === "toxin") S.pending.push({ due: day + 2, h: -15, t: -8 });
        else if (t === "borderline" && Math.random() < 0.3) S.H = clamp(S.H - 3);
      } else if (act === "discard") {
        S.P = clamp(S.P - 8);
        if (t === "safe") { S.waste++; if (Math.random() < 0.5) S.T = clamp(S.T - 4); }
      } else if (act === "ret" && day <= 4) {
        S.P = clamp(S.P - 3); S.T = clamp(S.T + 1);
      } else {
        S.carried.push(g);
      }
    }
  }
  S.pending.forEach(e => { S.H = clamp(S.H + e.h); S.T = clamp(S.T + e.t); if (e.h < 0) S.accidents++; });
  S.late = S.pending.length;
  return S;
}

function grade(S) {
  if (S.H <= 0) return "失败·健康";
  if (S.P <= 0) return "失败·利润";
  if (S.T <= 0) return "失败·信任";
  if (S.H >= 65 && S.P >= 45 && S.T >= 75 && S.accidents === 0 && S.waste === 0) return "S+";
  if (S.H >= 55 && S.P >= 25 && S.T >= 65) return "S";
  if (S.H >= 50 && S.P >= 20 && S.T >= 55) return "A";
  if (S.H >= 40 && S.P >= 10 && S.T >= 45) return "B";
  return "C";
}

const policies = {
  "全卖": () => "sell",
  "全扔": () => "discard",
  "全加工": () => "process",
  "最优(知真相)": t => t === "safe" ? "sell" : t === "borderline" ? "sell" : t === "microbe" ? "process" : "discard",
  "真最优(临界也加工)": t => t === "safe" ? "sell" : t === "toxin" ? "discard" : "process",
  "保守(坏就扔)": t => t === "safe" ? "sell" : "discard",
  "随机": () => ["sell", "process", "discard", "ret"][Math.floor(Math.random() * 4)]
};

const N = 10;
const seasons = process.argv[2] ? [process.argv[2]] : ["autumn"];
for (const season of seasons) {
  console.log(`\n=== 季节：${season}（每种策略 ${N} 局）===`);
  console.log("策略".padEnd(14) + "S+  S  A  B  C  失败".replace(/ /g, "  ") + "   平均 H/P/T   平均事故/误扔");
  for (const [name, fn] of Object.entries(policies)) {
    const dist = {}; let h = 0, p = 0, t = 0, acc = 0, waste = 0;
    for (let i = 0; i < N; i++) {
      const S = play(fn, season);
      const g = grade(S);
      dist[g] = (dist[g] || 0) + 1;
      h += S.H; p += S.P; t += S.T; acc += S.accidents; waste += S.waste;
    }
    const f = k => (dist[k] || 0);
    const fail = Object.keys(dist).filter(k => k.startsWith("失败")).reduce((a, k) => a + dist[k], 0);
    console.log(
      name.padEnd(14) +
      [f("S+"), f("S"), f("A"), f("B"), f("C"), fail].map(x => String(x).padStart(2)).join("  ") +
      "   " + `${Math.round(h / N)}/${Math.round(p / N)}/${Math.round(t / N)}`.padEnd(14) +
      ` ${(acc / N).toFixed(1)}/${(waste / N).toFixed(1)}`
    );
  }
}
