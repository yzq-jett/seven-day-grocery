// 平衡自测：node tools/simulate.js [--legacy] [--seed=N] [--games=N] [--json]
// v4.10：直接驱动真实对局逻辑（每日一局种子可复现），固定种子下输出：
//   1) 放一天占比（keep 动作 / 全部动作）
//   2) 正期望货数（59 货中「留一夜后次日卖出」等权 H/P/T 期望 > 0 的数量）
//   3) 13 结局分布（真实 ending() 判定）
//   4) 前四天退货占比（前四天退货动作 / 前四天动作）
// --legacy 用 v4.9 规则对照（退货 P−3、不扣供货商信誉）；数值集中读取 src/game/v410.js。
import { ITEMS } from "../src/data/items.js";
import { DAYS } from "../src/data/days.js";
import { SEASONS } from "../src/data/copy.js";
import { ENDINGS } from "../src/data/endings.js";
import { V410 } from "../src/game/v410.js";
import { degrade } from "../src/game/rules.js";
import { hashStr, mulberry32 } from "../src/game/seed.js";
import { seasonForSeed } from "../src/game/share.js";
import { storage } from "../src/services/storage.js";

const args = process.argv.slice(2);
const LEGACY = args.includes("--legacy");
const JSON_OUT = args.includes("--json");
const seedArg = args.find(a => a.startsWith("--seed="));
const gamesArg = args.find(a => a.startsWith("--games="));
const BASE_SEED = seedArg ? Number(seedArg.split("=")[1]) : 20261221;
const N_PER_SEASON = gamesArg ? Math.max(1, Number(gamesArg.split("=")[1])) : 100;

if (LEGACY) {
  V410.RETURN_COST = 3;
  V410.RETURN_TRUST_PENALTY = 0;
}

if (typeof globalThis.window === "undefined") globalThis.window = { S: null };
const sess = await import("../src/game/session.js");
const state = await import("../src/game/state.js");
const { ending } = await import("../src/game/ending.js");

const SEASONS_LIST = ["spring", "summer", "autumn", "winter"];

/* ---------- 1. 正期望货数（等权 H/P/T） ---------- */
const riskQs = SEASONS_LIST.map(k => Math.min(0.7, 0.3 * SEASONS[k].risk));
const qAvg = riskQs.reduce((a, b) => a + b, 0) / riskQs.length;
function keepNextDaySellEV(truth) {
  const after = degrade(truth);
  let h = 0, p = 12, t = 0;
  if (after === "safe") t += 3;
  else if (after === "borderline") { const prob = qAvg; h -= 8 * prob; t -= 5 * prob; }
  else if (after === "microbe") { h -= 12; t -= 8; }
  else if (after === "toxin") { h -= 20; t -= 10; }
  else { h -= 100; t -= 20; }
  return (h + p + t) / 3;
}
const itemEVs = Object.entries(ITEMS).map(([id, it]) => ({ id, truth: it.truth, ev: keepNextDaySellEV(it.truth) }));
const positiveEV = itemEVs.filter(x => x.ev > 0);
const positiveCount = positiveEV.length;

/* ---------- 2. 固定种子与策略 ---------- */
function seedsFor(season, n) {
  const out = [];
  let s = BASE_SEED;
  while (out.length < n) {
    if (seasonForSeed(s) === season && !out.includes(s)) out.push(s);
    s += 1;
  }
  return out;
}
const seedsBySeason = {};
SEASONS_LIST.forEach(k => { seedsBySeason[k] = seedsFor(k, N_PER_SEASON); });

function bestImmediateEV(truth, day) {
  const q = qAvg;
  const ev = {};
  ev.sell = truth === "safe" ? (12 + 3) / 3
    : truth === "borderline" ? (12 - 13 * q) / 3
      : truth === "microbe" ? (12 - 12 - 8) / 3
        : truth === "toxin" ? (12 - 20 - 10) / 3
          : (12 - 100 - 20) / 3;
  ev.process = truth === "safe" ? 2
    : truth === "borderline" ? (6 - 0.3 * 3) / 3
      : truth === "microbe" ? 2
        : truth === "toxin" ? (6 - 15) / 3
          : (6 - 100) / 3;
  ev.discard = truth === "safe" ? (-8 - 4) / 3 : -8 / 3;
  if (day <= V410.RETURN_LAST_DAY) ev.ret = -V410.RETURN_COST / 3;
  return ev;
}
function keepEV(truth, day) {
  const after = degrade(truth);
  const ev = bestImmediateEV(after, day + 1);
  return Math.max(...Object.values(ev));
}
function evPolicy(truth, id, day) {
  const ev = bestImmediateEV(truth, day);
  if (day < 7) ev.keep = keepEV(truth, day);
  let best = -Infinity, act = "discard";
  // 平手时优先「先放着」，让留夜成为一个真实可选项
  const order = ["keep", "process", "sell", "ret", "discard"];
  for (const k of order) {
    if (ev[k] == null) continue;
    if (ev[k] > best + 1e-9) { best = ev[k]; act = k; }
  }
  return act;
}
function randomPolicyFactory(rng) {
  return (truth, id, day) => {
    const pool = ["sell", "process", "discard"];
    if (day < 7) pool.push("keep");
    if (day <= V410.RETURN_LAST_DAY) pool.push("ret");
    return pool[Math.floor(rng() * pool.length)];
  };
}
const POLICIES = {
  "全卖": () => "sell",
  "全扔": () => "discard",
  "全加工": () => "process",
  "最优(知真相)": (t, id, day) => {
    if (t === "safe") return "sell";
    if (t === "borderline" || t === "microbe") return "process";
    if (t === "toxin") return day <= V410.RETURN_LAST_DAY ? "ret" : "discard";
    return "discard";
  },
  "保守(坏就扔)": t => t === "safe" ? "sell" : "discard",
  "能退就退": (t, id, day) => t === "safe" ? "sell" : day <= V410.RETURN_LAST_DAY ? "ret" : "discard",
  "均衡(等权期望)": evPolicy,
  "混合(会留一天)": (t, id, day) => {
    if (t === "safe") return "sell";
    if (t === "borderline") return "process";
    if (t === "microbe") return day < 7 ? "keep" : "process";
    if (t === "toxin") return day <= V410.RETURN_LAST_DAY ? "ret" : "discard";
    return "discard";
  }
};

/* ---------- 3. 驱动真实对局 ---------- */
const agg = { games: 0, actions: 0, keep: 0, pre4Actions: 0, pre4Ret: 0, endings: {}, byPolicy: {} };
Object.keys(ENDINGS).forEach(k => { agg.endings[k] = 0; });

function runGame(policy, seed, policyName) {
  storage.clear();
  sess.newGame(null, { mode: "daily", seed, dateKey: "sim-" + seed });
  let guard = 0;
  while (state.S.screen !== "ending" && guard++ < 200) {
    const S = state.S;
    if (S.phase === "morning") S.phase = "day";
    if (S.phase === "day") {
      while (S.phase === "day") {
        const c = S.queue[S.qi];
        if (!c) break;
        let act = policy(c.truth, c.id, S.day, S);
        if (act === "ret" && S.day > V410.RETURN_LAST_DAY) act = "discard";
        if (act === "keep" && S.day >= 7) act = "discard";
        const rec = agg.byPolicy[policyName];
        agg.actions++; rec.actions++;
        if (act === "keep") { agg.keep++; rec.keep++; }
        if (S.day <= V410.RETURN_LAST_DAY) {
          agg.pre4Actions++; rec.pre4Actions++;
          if (act === "ret") { agg.pre4Ret++; rec.pre4Ret++; }
        }
        sess.resolve(act);
        if (state.S.screen === "ending") break;
        sess.nextGoods();
      }
    } else if (S.phase === "night") {
      sess.nextDay();
    } else break;
  }
  return ending().id;
}

for (const [name, fn] of Object.entries(POLICIES)) {
  agg.byPolicy[name] = { actions: 0, keep: 0, pre4Actions: 0, pre4Ret: 0, games: 0, endings: {} };
  Object.keys(ENDINGS).forEach(k => { agg.byPolicy[name].endings[k] = 0; });
  for (const season of SEASONS_LIST) {
    for (const seed of seedsBySeason[season]) {
      const end = runGame(fn, seed, name);
      agg.games++; agg.byPolicy[name].games++;
      agg.endings[end] = (agg.endings[end] || 0) + 1;
      agg.byPolicy[name].endings[end] = (agg.byPolicy[name].endings[end] || 0) + 1;
    }
  }
}

/* 随机策略单独跑一组（带自身种子） */
{
  const name = "随机(五处置)";
  agg.byPolicy[name] = { actions: 0, keep: 0, pre4Actions: 0, pre4Ret: 0, games: 0, endings: {} };
  Object.keys(ENDINGS).forEach(k => { agg.byPolicy[name].endings[k] = 0; });
  for (const season of SEASONS_LIST) {
    for (const seed of seedsBySeason[season]) {
      const rng = mulberry32(hashStr(seed + ":sim:" + name));
      const end = runGame(randomPolicyFactory(rng), seed, name);
      agg.games++; agg.byPolicy[name].games++;
      agg.endings[end] = (agg.endings[end] || 0) + 1;
      agg.byPolicy[name].endings[end] = (agg.byPolicy[name].endings[end] || 0) + 1;
    }
  }
}

const pct = (a, b) => b ? +(a / b * 100).toFixed(2) : 0;
const report = {
  mode: LEGACY ? "v4.9-baseline" : "v4.10",
  rules: {
    returnCost: V410.RETURN_COST,
    returnTrustPenalty: V410.RETURN_TRUST_PENALTY,
    returnLastDay: V410.RETURN_LAST_DAY
  },
  seed: BASE_SEED,
  gamesPerSeasonPerPolicy: N_PER_SEASON,
  totalGames: agg.games,
  totalActions: agg.actions,
  keepShare: pct(agg.keep, agg.actions) + "%",
  keepShareValue: pct(agg.keep, agg.actions),
  positiveEVCount: positiveCount,
  positiveEVShare: pct(positiveCount, itemEVs.length) + "%",
  pre4ReturnShare: pct(agg.pre4Ret, agg.pre4Actions) + "%",
  pre4ReturnShareValue: pct(agg.pre4Ret, agg.pre4Actions),
  positiveEVGoods: positiveEV.map(x => x.id),
  endings: agg.endings,
  byPolicy: Object.fromEntries(Object.entries(agg.byPolicy).map(([n, v]) => [n, {
    games: v.games,
    keepShare: pct(v.keep, v.actions) + "%",
    pre4ReturnShare: pct(v.pre4Ret, v.pre4Actions) + "%",
    endings: v.endings
  }]))
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`\n=== 七日菜店 v4.10 固定种子对照（${report.mode}）===`);
  console.log(`种子 ${BASE_SEED} · 每策略每季 ${N_PER_SEASON} 局 · 共 ${agg.games} 局 / ${agg.actions} 次动作`);
  console.log(`规则：退货 P−${V410.RETURN_COST}，供货商信誉 −${V410.RETURN_TRUST_PENALTY}，仅前 ${V410.RETURN_LAST_DAY} 天可退`);
  console.log(`\n放一天占比：${report.keepShare}（${agg.keep}/${agg.actions}）`);
  console.log(`正期望货数：${positiveCount}/${itemEVs.length}（${report.positiveEVShare}）`);
  console.log(`前四天退货占比：${report.pre4ReturnShare}（${agg.pre4Ret}/${agg.pre4Actions}）`);
  console.log(`\n13 结局分布（${agg.games} 局）：`);
  Object.keys(ENDINGS).forEach(k => {
    console.log(`  ${k.padEnd(14)} ${String(agg.endings[k] || 0).padStart(4)}  ${ENDINGS[k].title}`);
  });
  console.log("\n分策略：");
  Object.entries(agg.byPolicy).forEach(([n, v]) => {
    console.log(`  ${n.padEnd(14)} 局 ${String(v.games).padStart(3)} · 放一天 ${pct(v.keep, v.actions).toFixed(1)}% · 前四天退货 ${pct(v.pre4Ret, v.pre4Actions).toFixed(1)}%`);
  });
  console.log("");
}
