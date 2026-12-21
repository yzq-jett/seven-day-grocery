import { SEASON_COLOR } from "../data/copy.js";
import { ending } from "../game/ending.js";
import { S } from "../game/state.js";
import { app, shakeEl } from "./dom.js";
import { renderEnding } from "./ending.js";
import { renderLessonGame } from "./foodclass.js";
import { renderGame } from "./game.js";
import { renderHome } from "./home.js";

function route(){
  document.documentElement.style.setProperty("--season", (S && SEASON_COLOR[S.season]) || "#D9AE4A");
  if(!S){ if(app) app.classList.remove("fading"); return renderHome(); }
  /* 校园食品安全课：独立渲染入口，不改正式对局与结局页副作用 */
  if(S.mode === "lesson"){ if(app) app.classList.remove("fading"); renderLessonGame(); return; }
  if(S.screen === "ending"){ if(app) app.classList.remove("fading"); renderEnding(); shakeEl(document.querySelector(".sheet-card"), "e"); return; }
  renderGame();
  if(app){
    app.classList.remove("fading");
    if(S.phase === "morning") shakeEl(document.querySelector(".sheet-card"), "m" + S.day);
    else if(S.phase === "night") shakeEl(document.querySelector(".sheet-card"), "n" + S.day);
    else if(S.outcome && (S.outcome.fx || []).some(f => f.k === "H" && f.v < 0))
      shakeEl(document.querySelector(".outcome"), "o" + S.day + S.qi);
  }
}

export { route };
