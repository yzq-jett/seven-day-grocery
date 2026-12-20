
const ACHIEVEMENTS = [
  // ---- 行为类：单局内可触发 ----
  { id:"first_test",    tier:"行为", title:"第一次送检",
    desc:"第一次把利润砸进送检台——你终于承认：眼睛和鼻子不够。",
    hook:"intelDone" },

  { id:"lethal_saved",  tier:"行为", title:"悬崖勒马",
    desc:"把致命档扔进了垃圾箱。那一秒，你比任何人都清楚为什么它不该卖。",
    hook:"lethalDiscard" },

  { id:"instinct_clear",tier:"行为", title:"凭直觉活下来",
    desc:"七天里没花一分钱情报，居然撑住了。运气好是本事——但下次未必。",
    hook:"gameEnd" },

  { id:"no_waste",      tier:"行为", title:"不浪费的店主",
    desc:"七天里没扔过一份能吃的货，街坊的信任没让你失望。",
    hook:"gameEnd" },

  { id:"full_dossier",  tier:"收集", title:"病原图鉴全收录",
    desc:"跨局把 57 种病原全送过检，档案一页不缺。你不是在做菜——你是在写教材。",
    hook:"gameEnd" },

  // ---- 收集类：跨局累计 ----
  { id:"four_seasons",  tier:"收集", title:"四季轮战",
    desc:"春夏秋冬四个季节都赢过。你见过浆果在梅雨里发霉、木耳在盛夏里开饭。",
    hook:"gameEnd" },

  { id:"lethal_triple", tier:"收集", title:"三种绝味",
    desc:"三种致命货都送过检或打过照面（万幸你没卖出去）。",
    hook:"lethalMet" },

  { id:"endings_all",   tier:"收集", title:"图鉴大师",
    desc:"所有结局（含隐藏）都解锁过。你在这家菜店里活过一千种死法。",
    hook:"endingUnlock" },

  // ---- 隐藏类 ----
  { id:"rookie_death",  tier:"隐藏", title:"新手村惨案",
    desc:"第一局在前两天就关了门。没事——这成就就是为你准备的。",
    hook:"gameEnd", secret:true },

  { id:"season_runner", tier:"隐藏", title:"季冠",
    desc:"同一个季节连续赢了三局。你把这个季节的风险谱背下来了。",
    hook:"gameEnd", secret:true },

  // ---- 季节事件联动 ----
  { id:"season_survive",tier:"隐藏", title:"风里来雨里去",
    desc:"同一局触发过 ≥2 个季节事件，还没关门。你在跟老天爷抢饭吃。",
    hook:"gameEnd", secret:true },

  // ---- 熟客系统联动 ----
  { id:"regular_friend", tier:"隐藏", title:"街坊的眼睛",
    desc:"熟客给你透的消息不止一次。有些事仪器不一定看得出来。",
    hook:"gameEnd", secret:true },

  // ---- 致命档伏笔联动 ----
  { id:"lethal_warned", tier:"隐藏", title:"我见过那个 ⚠",
    desc:"翻手册时你见过致命档的警告标记，并且这次没卖出去。你学会读字里的意思了。",
    hook:"lethalMet", secret:true },
];



// HUD 用：已解锁成就数

export { ACHIEVEMENTS };
