import { SCENES, SCENE_ART } from "../data/scenes.js";

let scenesWarmed = false;
function warmScenes(){
  if(scenesWarmed) return;
  scenesWarmed = true;
  Object.keys(SCENE_ART).forEach(k => { const im = new Image(); im.src = SCENE_ART[k]; });
}
function sceneSVG(key){
  if(SCENE_ART[key]){
    return `<img class="scene-img" src="${SCENE_ART[key]}" width="900" height="600" alt="货品插画" decoding="async">`;
  }
  const f = SCENES[key];
  return `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="货品插画">${f ? f() : ""}</svg>`;
}

export { warmScenes, sceneSVG };
