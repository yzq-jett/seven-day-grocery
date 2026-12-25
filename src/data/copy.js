
const SIGNOFF = [
  "卖菜这行，主打一个良心。",
  "别让“看着”替你下判断。",
  "十块钱买个不烧心，值。",
  "手搓的生意，机器抢不走。",
  "街坊的嘴，比检测仪还灵。",
  "今天的货，你看得比谁都细。"
];
const RULES_BASE = [
  "霉变的花生、玉米，加热也去不掉毒素——毒素型污染，加工无效。",
  "局部腐烂的水果，毒素会扩散到看似完好的部分，削掉烂处不保险。",
  "泡发类食物，室温久泡是高危场景：泡多久，比洗多净更关键。"
];
const RULES_DAILY = {
  2:"切开后冷藏，只能减速、不能灭菌。24 小时是道坎。",
  3:"发芽土豆的芽眼和发绿部位富集龙葵素，挖掉芽也去不净。",
  4:"赤霉病麦的呕吐毒素（DON）耐热——蒸、煮、烤都分解不了它。",
  5:"鼻子只能发现一部分变质。毒素往往无色无味，闻不出来 ≠ 安全。",
  6:"同是发芽、打蜡、冷藏，背后的原因并不相同——先看外观与已知条件，别让「看着」替你下判断。"
};

const SEASON_COLOR = { spring:"#5FB3A8", summer:"#E88F3F", autumn:"#D9AE4A", winter:"#6FA3D6" };
const SEASONS = {
  spring:{ name:"梅雨春", tag:"湿", risk:1.25, temp:"18–24℃ · 阴雨连绵",
    lore:"墙面返潮，纸箱底都是软的。这种天气，霉菌比你先反应过来。",
    rule:"梅雨季：浆果最先出事，临界货的隔夜风险更高。" },
  summer:{ name:"盛夏", tag:"热", risk:1.35, temp:"32–38℃ · 闷热",
    lore:"后厨像蒸笼。冰柜一开一关，冷气跑掉的比补上的快。",
    rule:"盛夏：泡发干货和熟食是米酵菌酸的高危区，整体腐坏更快。" },
  autumn:{ name:"秋收", tag:"燥", risk:1.0, temp:"20–26℃ · 干燥",
    lore:"新粮刚下来，收购价最低。烘干不够的，霉在袋子里。",
    rule:"秋收：新粮、花生、玉米的黄曲霉风险高。常温基准。" },
  winter:{ name:"寒冬", tag:"冷", risk:0.8, temp:"0–8℃ · 干冷",
    lore:"门外就是天然冷库。但冻过的菜，化开就烂。",
    rule:"寒冬：细菌繁殖慢，但冻伤和冷害多。腐坏风险最低。" }
};
const SEASON_ORDER = ["spring","summer","autumn","winter"];

/* ================================================================
   季节专属事件（数据驱动）
   每个事件：season 匹配季节 / prob 每天触发概率 / minDay-maxDay 时间窗口
            / effect(S, today, rng) 对当天队列或状态的修改 / text 叙事文案
   同一事件一局内只触发一次（S.seasonEvents 数组去重）
================================================================ */
/* v4.30.2：季节事件只做「加重」，不改名换姓。
   - 目标货品池按事件叙事限定（如秋收「新粮」只影响粮食类），不能把苹果/打蜡水果改成毒素型；
   - 绝不让已经变质的货变回临界/微生物型（避免微生物型/致命档被降级）；
   - 没有合适目标时返回 false，由 triggerSeasonEvent 跳过并留待次日；
   - 随机源由外部注入 rnd，保证每日一局/课堂同种子可复现。 */
const AUTUMN_GRAIN_IDS = ["flour1", "rice1", "rice2", "corn1", "peanut1", "peanut2"];
const SEASON_EVENTS = [
  // ---- 春：梅雨 ----
  { id:"spring_rain", season:"spring", prob:0.18, minDay:2, maxDay:5, label:"连阴雨 · 临界货变多",
    text:"连下三天雨。纸箱底都软了，今天送来的货里，临界档翻了一倍。",
    effect:(S, today, rng) => {
      // 只把本来安全的货推到临界，不能把已经变质的货往回改
      const r = typeof rng === "function" ? rng : Math.random;
      const safeList = today.filter(x => x.truth === "safe");
      if(!safeList.length) return false;
      const t = safeList[Math.floor(r() * safeList.length)];
      t.truth = "borderline";
      return true;
    } },
  { id:"spring_mold", season:"spring", prob:0.12, minDay:3, maxDay:6, label:"返潮 · 街坊投诉",
    text:"货架上长了一层白毛——你赶紧擦了。但街坊说昨天买的草莓回家就发霉了。信任 -5。",
    effect:(S, today) => { S.T = Math.max(0, S.T - 5); } },

  // ---- 夏：盛夏 ----
  { id:"summer_wrong", season:"summer", prob:0.15, minDay:2, maxDay:5, label:"送错货 · 混进隔夜菜",
    text:"供货商送错货了——本来应该是新鲜蔬菜，结果送来的是他上周剩的。随机 1 份本来新鲜的货，变成了微生物型。",
    effect:(S, today, rng) => {
      const r = typeof rng === "function" ? rng : Math.random;
      // 只把本来安全的货变成隔夜菜，避免把毒素型/致命货降级成微生物型
      const fresh = today.filter(x => x.truth === "safe");
      if(!fresh.length) return false;
      const t = fresh[Math.floor(r() * fresh.length)];
      t.truth = "microbe";
      return true;
    } },
  { id:"summer_switch", season:"summer", prob:0.10, minDay:4, maxDay:6, label:"跳电 · 冰柜失守",
    text:"你摸了摸冰柜——刚才跳电 40 分钟。已经进冰柜的货变软了，街坊开始抱怨。利润 -5，信任 -4。",
    effect:(S, today) => { S.P = Math.max(0, S.P - 5); S.T = Math.max(0, S.T - 4); } },

  // ---- 秋：秋收 ----
  { id:"autumn_dust", season:"autumn", prob:0.10, minDay:3, maxDay:6, label:"干风 · 面粉蒙灰",
    text:"今天刮了一场干风，门口晒的一袋面粉蒙了灰。有人说那是发霉的征兆（其实不是）。信任 -3。",
    effect:(S, today) => { S.T = Math.max(0, S.T - 3); } },
  { id:"autumn_rush", season:"autumn", prob:0.12, minDay:2, maxDay:5, label:"新粮 · 烘干不足",
    text:"新粮刚收上来，烘干不够就送来了。随机 1 份本来还好的粮食，悄悄变成了毒素型。",
    effect:(S, today, rng) => {
      const r = typeof rng === "function" ? rng : Math.random;
      // 只影响粮食类货品（面粉/大米/玉米/花生），不能把苹果、打蜡水果等改成毒素型
      const grain = today.filter(x => AUTUMN_GRAIN_IDS.includes(x.id) && (x.truth === "safe" || x.truth === "borderline"));
      if(!grain.length) return false;
      const t = grain[Math.floor(r() * grain.length)];
      t.truth = "toxin";
      return true;
    } },

  // ---- 冬：寒冬 ----
  { id:"winter_freeze", season:"winter", prob:0.15, minDay:2, maxDay:5, label:"寒潮 · 冻伤",
    text:"昨夜零下 8 度，窗户结了厚冰。你忘了换电池的冰柜跳了两小时。随机 1 份货冻伤（安全变临界）。",
    effect:(S, today, rng) => {
      const r = typeof rng === "function" ? rng : Math.random;
      const safeList = today.filter(x => x.truth === "safe");
      if(!safeList.length) return false;
      const t = safeList[Math.floor(r() * safeList.length)];
      t.truth = "borderline";
      return true;
    } },
  { id:"winter_cold", season:"winter", prob:0.08, minDay:3, maxDay:6, label:"流感 · 客流下降",
    text:"流感在小区蔓延。今天街坊本来应该来买菜的，结果没几个人来。利润 -5。",
    effect:(S, today) => { S.P = Math.max(0, S.P - 5); } },
];

// 触发季节事件：在 season.js 的 triggerSeasonEvent 里调用；随机源由外部注入
const SUPPLIERS = [
  { id:"zhang", name:"老张", trust:8, desc:"开了十几年菜铺，话不多，基本实诚",
    since:"在城西菜市开了十七年", bio:"天不亮就去地里收，叶菜根茎都自己过一遍手。问他话，他答得慢，但很少说假话。",
    goods:["greens1","potato1","garlic1","sweetpotato"], tag:"叶菜 · 根茎",
    lines:["今天的叶菜是后半夜收的，露水还没干。",
      "有一袋我不太放心，你要是拿不准，就别卖。",
      "价钱按老样子，不跟你绕。"] },
  { id:"wang",  name:"老王", trust:5, desc:"刚来半年，嘴甜，但有时说不清楚",
    since:"去年秋天才盘下这个档口", bio:"会来事，逢年过节给老主顾塞两个橘子。货不算差，就是有些来路他自己也没弄明白。",
    goods:["strawberry1","tomato1","watermelon1","sugarcane"], tag:"水果 · 瓜类",
    lines:["这箱是产地直发，卖相绝对好——真的。",
      "你放心，我什么时候坑过你？……就上回那次。",
      "今天的货有点娇气，你手脚轻点。"] },
  { id:"li",    name:"老李", trust:2, desc:"总说自己货源最好——反正每天都这么说",
    since:"行踪不定，电话经常停机", bio:"报价永远最低，理由永远是「产地直发」。他的货，你得自己看。",
    goods:["tremella1","woodear","peanut1","flour1"], tag:"菌菇 · 干货",
    lines:["这批是最后一箱，给你留的，别人我都没给。",
      "放心卖，我自己家也吃这个。",
      "你不信我？那我也没办法，反正便宜。"] },
];
const REPLAY = {
  title:"田间回放 · 一场雨的下游",
  sub:"你那袋面粉，可能来自半年前的一场雨",
  steps:[
    {art:"wheat-rain", text:"小麦抽穗扬花期，连续几天阴雨。花器是开放的，禾谷镰刀菌正好从这里进去。"},
    {art:"wheat-grain", text:"收获时，病粒混进好麦一起磨成了面粉。从颜色和手感上，你根本分不出来。"},
    {art:"wheat-bun", text:"呕吐毒素（DON）耐热，蒸成馒头也还在。所以「看着没事」，从来不等于「安全」。"}
  ]
};

/* ================================================================
   渲染层
================================================================ */
const ACH_HINT = {
  first_test:"在情报台完成 1 次送检",
  lethal_saved:"把任意一份致命档货扔掉",
  instinct_clear:"一局不买情报，健康≥40、利润≥25",
  no_waste:"一局不误扔安全货，信任≥55",
  full_dossier:"累计收录全部 57 种病原",
  four_seasons:"春夏秋冬各通关一次",
  lethal_triple:"累计遇到 3 种不同的致命货",
  endings_all:"解锁全部 13 个结局",
  rookie_death:"隐藏 · 第一局前两天就关门",
  season_runner:"隐藏 · 同一季节连续通关 3 局",
  season_survive:"隐藏 · 一局触发 ≥2 个季节事件并活下来",
  regular_friend:"隐藏 · 一局接到熟客线索并活下来",
  lethal_warned:"隐藏 · 翻过致命档警告并扔掉致命货"
};

// 运行时判定函数（hook → 条件 → 是否解锁）
// 每个函数返回 true 表示成就达成

export { SIGNOFF, RULES_BASE, RULES_DAILY, SEASON_COLOR, SEASONS, SEASON_ORDER, SEASON_EVENTS, SUPPLIERS, REPLAY, ACH_HINT };
