import { SEASON_COLOR } from "../data/copy.js";
import { S } from "../game/state.js";
import { app, shakeEl } from "./dom.js";
import { renderHome } from "./home.js";

/* v4.19：换屏后把焦点放到主要内容容器，下一次 Tab 从新屏幕的第一个控件开始，
   不会留在已移除的旧按钮上，也不会先绕回跳过链接。 */
function focusMain(){
  if(!app) return;
  if(document.querySelector(".drawer") || document.activeElement && document.activeElement.closest && document.activeElement.closest(".drawer")) return;
  try{ app.focus({ preventScroll: true }); }catch(_e) {}
}
/* v4.26 性能：首页只加载首屏关键路径；对局 / 结局 / 课堂 / 首页模块按需 import() */
async function route(){
  document.documentElement.style.setProperty("--season", (S && SEASON_COLOR[S.season]) || "#D9AE4A");
  if(!S){
    if(app) app.classList.remove("fading");
    renderHome();
    focusMain();
    return;
  }
  /* 校园食品安全课：独立渲染入口，不改正式对局与结局页副作用 */
  if(S.mode === "lesson"){
    const { renderLessonGame } = await import("./foodclass.js");
    if(S && S.mode === "lesson"){ if(app) app.classList.remove("fading"); renderLessonGame(); focusMain(); }
    return;
  }
  if(S.screen === "ending"){
    const { renderEnding } = await import("./ending.js");
    if(S && S.screen === "ending"){ if(app) app.classList.remove("fading"); renderEnding(); focusMain(); shakeEl(document.querySelector(".sheet-card"), "e"); }
    return;
  }
  const { renderGame } = await import("./game.js");
  if(!S) return;
  await renderGame();
  if(!S) return;
  if(app){
    app.classList.remove("fading");
    if(S.phase === "morning") shakeEl(document.querySelector(".sheet-card"), "m" + S.day);
    else if(S.phase === "night") shakeEl(document.querySelector(".sheet-card"), "n" + S.day);
    else if(S.outcome && (S.outcome.fx || []).some(f => f.k === "H" && f.v < 0))
      shakeEl(document.querySelector(".outcome"), "o" + S.day + S.qi);
  }
  focusMain();
}

export { route };
