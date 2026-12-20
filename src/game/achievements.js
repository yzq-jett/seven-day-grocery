import { getRaw, getJSON, setJSON, setRaw, removeKey } from "../services/storage.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { ENDINGS } from "../data/endings.js";
import { dossier, gallery, threatTotal } from "./progress.js";
import { S } from "./state.js";

const ACH_KEY = "qcr_ach";
const ACH_PER_KEY = "qcr_ach_per";

// 成就定义表（固定顺序，不写函数到持久化里）


// 成就条件提示（未解锁时显示；隐藏成就给模糊提示）
const ACH_COND = {
  first_test:    (S, PER) => S.stats.intel >= 1,
  lethal_saved:  (S, PER) => (PER.lethalDiscarded || []).length > 0,
  instinct_clear:(S, PER) => S.stats.intel === 0 && !S.lethalHit && S.H >= 40 && S.P >= 25,
  no_waste:      (S, PER) => S.stats.wasteSafe === 0 && !S.lethalHit && S.T >= 55,
  full_dossier:  (S, PER) => Object.keys(dossier()).length >= threatTotal(),
  four_seasons:  (S, PER) => (PER.seasonsCleared || []).length >= 4,
  lethal_triple: (S, PER) => (PER.lethalMetUnique || []).length >= 3,
  endings_all:   (S, PER) => (PER.endingsUnlockedTotal || 0) >= Object.keys(ENDINGS).length,
  rookie_death:  (S, PER) => S.day <= 2 && (S.over || S.H <= 0),
  season_runner: (S, PER) => (PER.seasonStreak || 0) >= 3,
  season_survive:(S, PER) => (S.seasonEvents || []).length >= 2 && !S.lethalHit && !S.H <= 0,
  regular_friend:(S, PER) => (S.regularCalls || 0) >= 1 && !S.lethalHit && S.H >= 40,
  lethal_warned: (S, PER) => S.lethalManualSeen && S.lethalDiscardedThisRun,
};

// HUD 用：已解锁成就数
function achCount(){
  try{
    const s = getJSON(ACH_KEY, {});
    return Object.keys(s).filter(k => s[k] && s[k].unlocked).length;
  }catch(e){ return 0; }
}

// 成就进度：可累计的显示分数，其余显示 0/1
function achProgress(a){
  const PER = achPer();
  if(a.id === "full_dossier") return Object.keys(dossier()).length + "/" + threatTotal();
  if(a.id === "four_seasons") return (PER.seasonsCleared || []).length + "/4";
  if(a.id === "lethal_triple") return (PER.lethalMetUnique || []).length + "/3";
  if(a.id === "endings_all") return Object.keys(gallery()).length + "/" + Object.keys(ENDINGS).length;
  if(a.id === "season_runner") return (PER.seasonStreak || 0) + "/3";
  if(a.id === "lethal_saved") return (PER.lethalDiscarded || []).length + "/1";
  const st = achState()[a.id];
  return st && st.unlocked ? "1/1" : "0/1";
}

// -------- 持久化 --------
function achState(){
  try{ return getJSON(ACH_KEY, {}); }catch(e){ return {}; }
}
function achPersistAll(s){
  try{ setJSON(ACH_KEY, s); }catch(e){}
}
function achPer(){
  try{ return getJSON(ACH_PER_KEY, {}); }catch(e){ return {}; }
}
function achPerSave(p){
  try{ setJSON(ACH_PER_KEY, p); }catch(e){}
}

// -------- 核心检查函数 --------
// hook: intelDone / lethalDiscard / lethalMet / lethalHit / actionDone / gameEnd / endingUnlock
// ctx: 当前 S（对局状态）或 相关数据
function checkAchievements(hook, ctx){
  const S = ctx && typeof ctx === "object" && ("H" in ctx || "day" in ctx) ? ctx : (window.S || {});
  const PER = achPer();
  let perDirty = false;

  // --- 跨局计数器更新（不同 hook 各自处理） ---
  if(hook === "intelDone"){
    PER.firstTestDone = true; perDirty = true;
  }
  if(hook === "lethalDiscard"){
    PER.lethalDiscarded = PER.lethalDiscarded || [];
    if(!PER.lethalDiscarded.includes(ctx.name)) PER.lethalDiscarded.push(ctx.name);
    perDirty = true;
  }
  if(hook === "lethalMet"){
    PER.lethalMetUnique = PER.lethalMetUnique || [];
    if(!PER.lethalMetUnique.includes(ctx.name)) PER.lethalMetUnique.push(ctx.name);
    perDirty = true;
  }
  if(hook === "gameEnd"){
    // 通关（非致命、非健康归零）时更新季节通关与连赢
    if(!S.lethalHit && !S.over && S.H >= 40 && S.P >= 20 && S.T >= 45){
      PER.seasonsCleared = PER.seasonsCleared || [];
      if(!PER.seasonsCleared.includes(S.season)) PER.seasonsCleared.push(S.season);
      // 连赢
      PER.lastWinSeason = S.season;
      PER.seasonStreak = (PER.lastWinSeason === S.season) ? (PER.seasonStreak || 0) + 1 : 1;
    } else {
      PER.seasonStreak = 0;
    }
    // 结局累计解锁数（防止单独 endingUnlock 漏）
    try{
      const g = getJSON("qcr_endings", {});
      PER.endingsUnlockedTotal = Object.keys(g).filter(k => g[k]).length;
    }catch(e){}
    perDirty = true;
  }
  if(hook === "endingUnlock"){
    try{
      const g = getJSON("qcr_endings", {});
      PER.endingsUnlockedTotal = Object.keys(g).filter(k => g[k]).length;
    }catch(e){}
    perDirty = true;
  }

  if(perDirty) achPerSave(PER);

  // --- 逐条检查是否达成 ---
  const st = achState();
  const newly = [];
  for(const a of ACHIEVEMENTS){
    if(st[a.id] && st[a.id].unlocked) continue;
    // 只检查与当前 hook 相关的成就（hook 匹配才查）
    if(a.hook !== hook && a.hook !== "*") continue;
    const cond = ACH_COND[a.id];
    if(!cond) continue;
    let ok = false;
    try{ ok = cond(S, PER); }catch(e){ ok = false; }
    if(ok){
      st[a.id] = { unlocked:true, at:Date.now() };
      newly.push(a);
    }
  }
  if(newly.length){ achPersistAll(st); }
  return newly;
}

// -------- 解锁通知（toast，不干扰主流程） --------

export { ACH_COND, ACH_KEY, ACH_PER_KEY, achCount, achProgress, achState, achPersistAll, achPer, achPerSave, checkAchievements };
