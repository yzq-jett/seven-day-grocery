import { SEASONS, SEASON_EVENTS } from "../data/copy.js";
import { rnd } from "./random.js";
import { S } from "./state.js";

function triggerSeasonEvent(S, today){
  const s = S.season;
  const available = SEASON_EVENTS.filter(e =>
    e.season === s &&
    (S.seasonEvents || []).indexOf(e.id) < 0 &&
    S.day >= e.minDay && S.day <= e.maxDay &&
    rnd() < e.prob
  );
  const fired = [];
  // 每天最多 1 个季节事件，避免接二连三
  if(available.length){
    const e = available[Math.floor(rnd()*available.length)];
    /* v4.30.2：把当天随机源传进事件；没有合适目标时 effect 返回 false，不记入已触发、也不播报 */
    try{
      if(e.effect(S, today, rnd) !== false){
        fired.push(e);
        S.seasonEvents = S.seasonEvents || [];
        S.seasonEvents.push(e.id);
      }
    }catch(err){ console.warn("season event error:", e.id, err); }
  }
  return fired;
}

function curSeason(){ return SEASONS[(S && S.season) || "autumn"] || SEASONS.autumn; }

/* ================================================================
   供货商信誉系统
   每天从 3 个里随机选 1 个，挂到 S.supplier
   说谎概率 = (10 - trust) / 20  → 老张 10% / 老王 25% / 老李 40%
   D7 供货商停机逻辑保留
================================================================ */

export { triggerSeasonEvent, curSeason };
