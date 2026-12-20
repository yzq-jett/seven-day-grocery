import { ENDINGS } from "../data/endings.js";
import { ACH_KEY, ACH_PER_KEY, checkAchievements } from "./achievements.js";
import { S } from "./state.js";

function ending(){
  if(S.lethalHit){
    const li = S.lethalInfo || {};
    return Object.assign({ id:"lethal" }, ENDINGS.lethal, {
      text: ENDINGS.lethal.text.replace("{毒}", li.agent || "那种毒素").replace("{货}", li.name || "那份货")
    });
  }
  if(S.over) return Object.assign({ id:S.over }, ENDINGS[S.over]);
  const { H, P, T } = S, st = S.stats || {};
  let id;
  if(H >= 65 && P >= 45 && T >= 75 && st.accidents === 0 && st.wasteSafe === 0) id = "master";
  else if(H >= 55 && P >= 25 && T >= 65 && S.flourIdentified) id = "s";
  else if(st.accidents === 0 && st.wasteSafe === 0 && P >= 35) id = "nowaste";
  else if(st.intel === 0 && H >= 40 && P >= 25) id = "instinct";
  else if(T >= 85 && H >= 45) id = "loyalty";
  else if(H >= 50 && P >= 20 && T >= 55) id = "a";
  else if(H >= 40 && P >= 10 && T >= 45) id = "b";
  else id = "c";
  return Object.assign({ id }, ENDINGS[id]);
}

/* ================================================================
   成就系统（MVP 10 条，跨局统计独立持久化，运行时查表判定）
   持久化分层：
     ACH_KEY      —— 每个成就的 unlocked / progress
     ACH_PER_KEY  —— 跨局累计计数器（常更新）
   所有 condition 函数放 ACH_COND，运行时由 checkAchievements 查表调用
================================================================ */

export { ending };
