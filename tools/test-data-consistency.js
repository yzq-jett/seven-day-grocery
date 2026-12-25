/* v4.30.2 数据一致性回归（npm run test:data）
   起因：秋季事件 autumn_rush 把安全货（打蜡苹果 / 光亮苹果）运行时改成毒素型，
        送检回执显示「变质 · 毒素型」却配着「水果打蜡是允许的」的静态说明。
   本测试锁住：
     1) 59 件货 id ↔ 名称 ↔ 插画 ↔ 场景 ↔ 状态表 ↔ 手册文案 ↔ 判断依据 ↔ 病害档案；
     2) 日历 / 季节货池 / 课堂 / 大字版 / 家庭卡里的货品 id 全部存在；
     3) 59 件逐件批量处置：日志与货品/真实状态一一对应，处置判定与状态匹配，无索引错位；
     4) 查货情报按 day_index 绑定，打蜡苹果送检拿到「安全」与自己的 reason；
     5) 季节事件只加重不降级、秋收新粮不误伤苹果，每日一局同种子可复现；
     6) 病害档案只收录 57 种真实病原（agent 为「—」的安全货不混入）；
     7) 13 个结局与 13 条成就的 id / 触发钩子完整可触发。
   用法：node tools/test-data-consistency.js（退出码 0 全过 / 1 有失败） */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ITEMS, TRUTH_LABEL, TRUTH_DESC } from "../src/data/items.js";
import { ITEM_ART } from "../src/data/item-art.js";
import { SCENES, SCENE_ART } from "../src/data/scenes.js";
import { POOL, DAYS } from "../src/data/days.js";
import { SEASON_EVENTS, ACH_HINT } from "../src/data/copy.js";
import { ENDINGS } from "../src/data/endings.js";
import { ACHIEVEMENTS } from "../src/data/achievements.js";
import { QUESTIONS } from "../src/data/foodclass.js";
import { ELDER, ELDER_EXTRA_SCENES } from "../src/data/elder.js";
import { FAMILY_QUESTIONS } from "../src/data/family.js";
import { DEPTH } from "../src/data/sources.js";
import { ACCEPTABLE_BASES, BASIS_IDS } from "../src/game/v411.js";
import { testMethod, testReceiptText } from "../src/game/rules.js";
import { dossier, DOS_KEY, threatTotal, unlockDossier } from "../src/game/progress.js";
import { setRaw, removeKey } from "../src/services/storage.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if(typeof globalThis.window === "undefined") globalThis.window = { S:null };

const { newGame, startDay, buyInfo, resolveBatch, intelKey } = await import("../src/game/session.js");
const state = await import("../src/game/state.js");
const { ending } = await import("../src/game/ending.js");
const { ACH_COND } = await import("../src/game/achievements.js");

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TRUTHS = ["safe", "borderline", "microbe", "toxin", "lethal"];
const ids = Object.keys(ITEMS);

/* ================================================================
   1) 59 件货：id ↔ 名称 ↔ 插画 ↔ 场景 ↔ 状态表 ↔ 手册文案
================================================================ */
check("v4.30.2 货品总数为 59 件", ids.length === 59, `实际 ${ids.length}`);

const nameDup = Object.values(ITEMS).map(it => it.name).filter((n, i, arr) => arr.indexOf(n) !== i);
check("v4.30.2 59 件货名称非空且不重复",
  nameDup.length === 0 && Object.values(ITEMS).every(it => typeof it.name === "string" && it.name.trim()),
  nameDup.length ? `重复：${[...new Set(nameDup)].join("、")}` : "");

const artErr = [];
for(const id of ids){
  const it = ITEMS[id];
  if(ITEM_ART[id] !== `./art/items/${id}.svg`) artErr.push(`${id} 映射=${ITEM_ART[id]}`);
  const file = path.join(ROOT, "public", "art", "items", id + ".svg");
  if(!fs.existsSync(file)){ artErr.push(`${id} 缺 SVG`); continue; }
  const svg = fs.readFileSync(file, "utf8");
  const m = svg.match(/aria-label="([^"]*)"/);
  if(!m || m[1] !== it.name) artErr.push(`${id} SVG 名称=${m ? m[1] : "无"}≠${it.name}`);
}
const extraArt = Object.keys(ITEM_ART).filter(id => !ITEMS[id]);
check("v4.30.2 59 件货插画映射与 SVG 名称逐件一致",
  artErr.length === 0 && extraArt.length === 0,
  [...artErr.slice(0, 4), ...extraArt.map(id => `多余映射 ${id}`)].join("；"));

const sceneErr = [];
for(const [id, it] of Object.entries(ITEMS)){
  if(typeof SCENES[it.scene] !== "function" && !SCENE_ART[it.scene]) sceneErr.push(`${id} 场景 ${it.scene} 无实现`);
  if(SCENE_ART[it.scene] && !fs.existsSync(path.join(ROOT, "public", "art", "scenes", it.scene + ".svg"))) sceneErr.push(`${id} 场景图 ${it.scene}.svg 缺失`);
}
check("v4.30.2 59 件货场景映射都有实现与素材", sceneErr.length === 0, sceneErr.slice(0, 4).join("；"));

const TRUTH_MARKERS = {
  safe: /安全|正常|普通|后熟|冷害|结晶|脂霜|糖霜|乳清|果粉|酶促|失水|熟透|全熟|已熟/,
  borderline: /临界|峰值|未熟|不明|裂口|压伤|发软|隔夜|陈味|亚硝酸盐|调节剂|保鲜剂|刺鼻/,
  microbe: /微生物|腐败|霉|菌|皂|血球|未全熟|未灭菌|常温放置|细菌|沙门|李斯特|弯曲杆菌|假沸|未炒透/,
  toxin: /毒素|龙葵素|黄曲霉|米酵菌酸|展青|甘薯酮|秋水仙碱|黄樟素|组胺|农药残留|葫芦素|漂白|原蕨苷|蜡样芽孢|亚硝酸盐/,
  lethal: /致命|氰|银杏酸|节菱孢|米酵菌酸|红心/
};
const copyErr = [];
for(const id of ids){
  const it = ITEMS[id];
  if(!TRUTHS.includes(it.truth)) copyErr.push(`${id} truth=${it.truth}`);
  if(!TRUTH_LABEL[it.truth] || !TRUTH_DESC[it.truth]) copyErr.push(`${id} 状态缺中文标签/说明`);
  if(!it.prompt || !it.reason || !it.source || !it.agent) copyErr.push(`${id} 文案字段为空`);
  if(!Array.isArray(it.info) || ![2, 3].includes(it.info.length) || it.info.some(x => !String(x).trim())) copyErr.push(`${id} info 应为 2–3 条`);
  if(!Array.isArray(it.manual) || it.manual.length !== 2 || it.manual.some(x => !String(x).trim())) copyErr.push(`${id} manual 应为 2 条文案`);
  else if(!it.manual.some(o => TRUTH_MARKERS[it.truth] && TRUTH_MARKERS[it.truth].test(o))) copyErr.push(`${id} 手册选项与状态 ${it.truth} 无对应`);
  if(it.truth === "safe" && /必须扔|不能吃|剧毒|致命|无解药/.test(it.reason)) copyErr.push(`${id} 安全货 reason 与状态冲突`);
  if(it.truth === "toxin" && /放心卖|可以吃|正常可食|安全无害/.test(it.reason)) copyErr.push(`${id} 毒素型 reason 与状态冲突`);
  if(it.truth === "lethal" && /可以吃|放心卖|正常可食/.test(it.reason)) copyErr.push(`${id} 致命货 reason 与状态冲突`);
}
check("v4.30.2 59 件货状态表 ↔ 手册选项 ↔ 查货文案一致", copyErr.length === 0, copyErr.slice(0, 5).join("；"));

const basisErr = [];
for(const id of ids){
  const list = ACCEPTABLE_BASES[id];
  if(!Array.isArray(list) || !list.length) basisErr.push(`${id} 缺可接受依据`);
  else if(list.some(b => !BASIS_IDS.includes(b))) basisErr.push(`${id} 依据非法`);
  if(!DEPTH[id]) basisErr.push(`${id} 缺病害档案 DEPTH`);
}
check("v4.30.2 59 件货判断依据与病害档案逐件覆盖", basisErr.length === 0, basisErr.slice(0, 5).join("；"));

/* ================================================================
   2) 全仓引用抽查：日历 / 货池 / 课堂 / 大字版 / 家庭卡
================================================================ */
const refErr = [];
for(const [k, arr] of Object.entries(POOL)){
  arr.forEach(id => { if(!ITEMS[id]) refErr.push(`POOL.${k}→${id}`); });
}
DAYS.forEach((d, i) => d.forEach(id => { if(!ITEMS[id]) refErr.push(`DAYS[${i + 1}]→${id}`); }));
QUESTIONS.forEach(q => {
  if(q.itemId && !ITEMS[q.itemId]) refErr.push(`课堂 ${q.id}→${q.itemId}`);
  if(q.itemId && ITEMS[q.itemId] && q.name !== ITEMS[q.itemId].name) refErr.push(`课堂 ${q.id} 名称=${q.name}≠${ITEMS[q.itemId].name}`);
});
FAMILY_QUESTIONS.forEach(q => {
  if(q.itemId && !ITEMS[q.itemId]) refErr.push(`家庭卡 ${q.id}→${q.itemId}`);
  if(q.itemId && ITEMS[q.itemId] && q.shortTitle !== ITEMS[q.itemId].name) refErr.push(`家庭卡 ${q.id} 名称=${q.shortTitle}≠${ITEMS[q.itemId].name}`);
});
if(!ITEMS[ELDER.itemId]) refErr.push(`大字版主场景→${ELDER.itemId}`);
(ELDER_EXTRA_SCENES || []).forEach(s => {
  if(s.itemId && !ITEMS[s.itemId]) refErr.push(`大字版额外场景→${s.itemId}`);
  if(s.itemId && ITEMS[s.itemId] && s.shortName !== ITEMS[s.itemId].name) refErr.push(`大字版额外场景名称=${s.shortName}≠${ITEMS[s.itemId].name}`);
});
check("v4.30.2 日历/货池/课堂/大字版/家庭卡引用货品 id 全部存在", refErr.length === 0, refErr.slice(0, 5).join("；"));

/* ================================================================
   3) 59 件逐件处置：日志 ↔ 货品 ↔ 状态 ↔ 判定无错位
================================================================ */
const ACTION_BY_TRUTH = { safe:"sell", borderline:"process", microbe:"process", toxin:"discard", lethal:"discard" };
newGame("autumn");
{
  const S = state.S;
  S.day = 3;
  S.phase = "day";
  S.screen = "game";
  S.over = null;
  S.H = 100; S.P = 100; S.T = 100;
  S.log = [];
  S.mistakes = [];
  S.pending = [];
  S.carried = [];
  S.intel = {};
  S.queue = ids.map(id => ({ id, truth:ITEMS[id].truth }));
  ids.forEach((id, i) => { S.intel[`3_${i}`] = { test:{ truth:ITEMS[id].truth, text:ITEMS[id].reason }, last:"test" }; });
  const picks = ids.map(id => ({ basis:(ACCEPTABLE_BASES[id] || ["smell"])[0], action:ACTION_BY_TRUTH[ITEMS[id].truth] }));
  resolveBatch(picks);
  const log = S.log || [];
  const mis = [];
  if(log.length !== 59) mis.push(`日志 ${log.length} 条`);
  ids.forEach((id, i) => {
    const e = log[i];
    if(!e){ mis.push(`缺第 ${i + 1} 条`); return; }
    if(e.id !== ITEMS[id].name) mis.push(`#${i + 1} 名称 ${e.id}≠${ITEMS[id].name}`);
    if(e.truth !== ITEMS[id].truth) mis.push(`#${i + 1} 状态 ${e.truth}≠${ITEMS[id].truth}`);
    if(!e.correct) mis.push(`#${i + 1} ${ITEMS[id].name} 正确处置被判错`);
    if(!Array.isArray(e.intel) || !e.intel.includes("送检")) mis.push(`#${i + 1} 情报未归到本件`);
  });
  if((S.mistakes || []).length) mis.push(`出现误记 ${S.mistakes.length} 条`);
  check("v4.30.2 59 件逐件批量处置：日志/名称/状态/判定/情报无错位",
    mis.length === 0, mis.slice(0, 5).join("；"));
}

/* ================================================================
   4) 查货结果取值链路：intel 键按 day_index 绑定，苹果送检为安全
================================================================ */
newGame("autumn");
{
  const S = state.S;
  S.day = 2;
  S.phase = "day";
  S.queue = [
    { id:"waxApple", truth:"safe" },
    { id:"apple3", truth:"safe" },
    { id:"apple2", truth:"toxin" }
  ];
  S.intel = {};
  S.qi = 0;
  const expect = ["waxApple", "apple3", "apple2"];
  let keyOk = true;
  expect.forEach((id, i) => {
    S.qi = i;
    if(intelKey() !== `2_${i}`) keyOk = false;
    buyInfo("manual");
    const opts = (S.intel[`2_${i}`] && S.intel[`2_${i}`].manual && S.intel[`2_${i}`].manual.opts || []).slice().sort().join("|");
    if(opts !== ITEMS[id].manual.slice().sort().join("|")) keyOk = false;
  });
  const keys = Object.keys(S.intel).sort().join(",");
  check("v4.30.2 查货情报按 day_index 绑定，不串货",
    keyOk && keys === "2_0,2_1,2_2", `keys=${keys}`);

  /* 打蜡苹果送检：真实状态取队列 safety，回执文案取自己的 reason */
  S.intel = {};
  S.qi = 0;
  S.P = 50;
  S.testedToday = 0;
  buyInfo("test");
  await sleep(1400);
  const st = S.intel["2_0"] && S.intel["2_0"].test;
  check("v4.30.2 打蜡苹果送检回执为自己的「安全」+ 自身说明",
    !!st && st.truth === "safe" && TRUTH_LABEL[st.truth] === "安全" && st.text === ITEMS.waxApple.reason,
    st ? `${st.truth} / ${String(st.text).slice(0, 18)}…` : "未出结果");

  /* 运行时状态被季节事件改变时，回执文案改用状态说明，避免「毒素型 + 可以放心卖」 */
  const mutated = testReceiptText(ITEMS.waxApple, { truth:"toxin", text:ITEMS.waxApple.reason });
  const normal = testReceiptText(ITEMS.waxApple, { truth:"safe", text:ITEMS.waxApple.reason });
  const methodToxin = testMethod(ITEMS.waxApple, "toxin");
  check("v4.30.2 送检文案随真实状态对齐（不出现状态与说明矛盾）",
    normal === ITEMS.waxApple.reason
      && mutated.includes(TRUTH_DESC.toxin) && mutated.includes("它平时的说明")
      && mutated !== ITEMS.waxApple.reason
      && /胶体金/.test(methodToxin),
    `mutated=${mutated.slice(0, 24)}…`);
}

/* ================================================================
   5) 季节事件：只加重不降级、秋收不误伤苹果、同种子可复现
================================================================ */
const RANK = { safe:0, borderline:1, microbe:2, toxin:3, lethal:4 };
const eventErr = [];
for(const e of SEASON_EVENTS){
  if(typeof e.effect !== "function") continue;
  for(const id of ids){
    const today = [{ id, truth:ITEMS[id].truth }];
    let ret;
    try{ ret = e.effect({ T:60, P:50 }, today, () => 0); }catch(err){ eventErr.push(`${e.id} 抛错 ${err.message}`); continue; }
    const after = today[0].truth;
    if(RANK[after] < RANK[ITEMS[id].truth]) eventErr.push(`${e.id} 降级 ${id}: ${ITEMS[id].truth}→${after}`);
    if(e.id === "autumn_rush" && (id === "waxApple" || id === "apple3") && after !== "safe") eventErr.push(`秋收新粮误改 ${id}→${after}`);
    if(e.id === "autumn_rush" && ret !== false && !["flour1", "rice1", "rice2", "corn1", "peanut1", "peanut2"].includes(id)) {
      eventErr.push(`秋收新粮影响非粮食 ${id}`);
    }
  }
}
check("v4.30.2 季节事件只加重不降级，秋收新粮不碰苹果/非粮食",
  eventErr.length === 0, eventErr.slice(0, 5).join("；"));

/* 秋收实跑 80 局：苹果与打蜡苹果运行时状态不应偏离静态设定（IQ 无需事件触发） */
let appleDrift = 0;
for(let g = 0; g < 80; g++){
  newGame("autumn");
  for(let d = 2; d <= 5; d++){
    state.S.day = d;
    state.S.phase = "morning";
    state.S.seasonEvents = [];
    startDay();
    for(const q of state.S.queue){
      if((q.id === "waxApple" || q.id === "apple3") && q.truth !== ITEMS[q.id].truth) appleDrift++;
    }
  }
}
check("v4.30.2 秋收实跑 80 局：打蜡苹果/光亮苹果不会被改成毒素型",
  appleDrift === 0, `漂移 ${appleDrift} 次`);

/* 每日一局同种子重播：队列与季节事件完全一致 */
function runDaily(seed){
  newGame("autumn", { mode:"daily", dateKey:"2026-12-25", seed });
  return {
    season: state.S.season,
    queue: state.S.queue.map(q => q.id + ":" + q.truth).join(","),
    days: JSON.stringify(state.S.days),
    events: (state.S.seasonEvents || []).slice().sort().join(",")
  };
}
let dailyBad = "";
for(const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]){
  const a = runDaily(seed), b = runDaily(seed);
  if(JSON.stringify(a) !== JSON.stringify(b)) dailyBad = `seed=${seed}`;
}
check("v4.30.2 每日一局同种子重播一致（含季节事件目标）", !dailyBad, dailyBad);

/* ================================================================
   6) 病害档案：只收录 57 种病原，安全无元凶货不混入
================================================================ */
try{
  removeKey(DOS_KEY);
  setRaw(DOS_KEY, JSON.stringify({
    "断面发红的甘蔗": { agent:"节菱孢霉 / 3-硝基丙酸", source:"", ts:1 },
    "光亮苹果": { agent:"—", source:"", ts:1 },
    "不存在的货品": { agent:"x", source:"", ts:1 }
  }));
  const d1 = dossier();
  unlockDossier(ITEMS.apple3);
  const d2 = dossier();
  unlockDossier(ITEMS.apple2);
  const d3 = dossier();
  check("v4.30.2 病害档案只收录 57 种真实病原，安全无元凶货不污染计数",
    threatTotal() === 57
      && Object.keys(d1).length === 1 && d1["断面发红的甘蔗"]
      && Object.keys(d2).length === 1
      && Object.keys(d3).length === 2 && d3["一角变褐的苹果"],
    `threatTotal=${threatTotal()} d1=${Object.keys(d1).length} d2=${Object.keys(d2).length} d3=${Object.keys(d3).length}`);
}finally{
  removeKey(DOS_KEY);
}

/* ================================================================
   7) 结局 / 成就 id 与触发完整
================================================================ */
const achIds = ACHIEVEMENTS.map(a => a.id);
const HOOKS = ["intelDone", "lethalDiscard", "lethalMet", "gameEnd", "endingUnlock", "*"];
const achErr = [];
if(new Set(achIds).size !== 13 || achIds.length !== 13) achErr.push(`成就数 ${achIds.length}`);
ACHIEVEMENTS.forEach(a => {
  if(!ACH_COND[a.id]) achErr.push(`${a.id} 缺触发条件`);
  if(!ACH_HINT[a.id]) achErr.push(`${a.id} 缺提示`);
  if(!HOOKS.includes(a.hook)) achErr.push(`${a.id} 钩子=${a.hook}`);
});
Object.keys(ACH_COND).forEach(id => { if(!achIds.includes(id)) achErr.push(`ACH_COND 多余 ${id}`); });
Object.keys(ACH_HINT).forEach(id => { if(!achIds.includes(id)) achErr.push(`ACH_HINT 多余 ${id}`); });
check("v4.30.2 13 条成就 id / 触发条件 / 钩子 / 提示齐全", achErr.length === 0, achErr.slice(0, 5).join("；"));

const ENDING_CASES = [
  ["lethal", { lethalHit:true, lethalInfo:{ agent:"测试毒素", name:"测试货" }, over:null, H:70, P:50, T:60, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["health", { lethalHit:false, over:"health", H:0, P:50, T:60, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["profit", { lethalHit:false, over:"profit", H:70, P:0, T:60, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["trust", { lethalHit:false, over:"trust", H:70, P:50, T:0, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["inspect_close", { lethalHit:false, over:"inspect_close", H:70, P:50, T:30, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["master", { lethalHit:false, over:null, H:65, P:45, T:75, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["s", { lethalHit:false, over:null, H:55, P:25, T:65, stats:{ accidents:1, wasteSafe:1, intel:1 }, flourIdentified:true }],
  ["nowaste", { lethalHit:false, over:null, H:50, P:35, T:50, stats:{ accidents:0, wasteSafe:0, intel:1 }, flourIdentified:false }],
  ["instinct", { lethalHit:false, over:null, H:40, P:25, T:50, stats:{ accidents:1, wasteSafe:1, intel:0 }, flourIdentified:false }],
  ["loyalty", { lethalHit:false, over:null, H:45, P:10, T:85, stats:{ accidents:1, wasteSafe:1, intel:1 }, flourIdentified:false }],
  ["a", { lethalHit:false, over:null, H:50, P:20, T:55, stats:{ accidents:1, wasteSafe:1, intel:1 }, flourIdentified:false }],
  ["b", { lethalHit:false, over:null, H:40, P:10, T:45, stats:{ accidents:1, wasteSafe:1, intel:1 }, flourIdentified:false }],
  ["c", { lethalHit:false, over:null, H:10, P:10, T:10, stats:{ accidents:1, wasteSafe:1, intel:1 }, flourIdentified:false }]
];
const endErr = [];
if(Object.keys(ENDINGS).length !== 13) endErr.push(`ENDINGS ${Object.keys(ENDINGS).length}`);
for(const [want, s] of ENDING_CASES){
  state.setS(s);
  const e = ending();
  if(!e || e.id !== want) endErr.push(`${want}→${e && e.id}`);
  if(!e || !e.title || !e.text) endErr.push(`${want} 缺标题/文案`);
  if(!ENDINGS[want] || !ENDINGS[want].title || !ENDINGS[want].text || !ENDINGS[want].grade) endErr.push(`ENDINGS.${want} 缺字段`);
}
state.setS(null);
check("v4.30.2 13 个结局 id 全部存在且可由 ending() 触发", endErr.length === 0, endErr.slice(0, 5).join("；"));

/* ================================================================
   汇总
================================================================ */
state.setS(null);
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){
  console.log("失败项：" + failed.map(f => f.name).join("、"));
  process.exit(1);
}
