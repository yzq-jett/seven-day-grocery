import { SCENES, SCENE_ART } from "../data/scenes.js";

let scenesWarmed = false;
/* v4.17：场景图预加载限制为最多 4 张并发，避免首页一次性并发 20 个请求触发 429 */
const WARM_CONCURRENCY = 4;
function warmScenes(){
  if(scenesWarmed) return;
  scenesWarmed = true;
  const keys = Object.keys(SCENE_ART);
  let next = 0, active = 0;
  /* 持有 Image 引用直到加载结束，避免被回收后浏览器重发请求导致并发抬升 */
  const pending = new Set();
  const pump = () => {
    while(active < WARM_CONCURRENCY && next < keys.length){
      const key = keys[next++];
      active++;
      const im = new Image();
      pending.add(im);
      let settled = false;
      const done = () => {
        if(settled) return;
        settled = true;
        pending.delete(im);
        active--;
        pump();
      };
      im.onload = done;
      im.onerror = done;
      im.decoding = "async";
      im.src = SCENE_ART[key];
    }
  };
  pump();
}
function sceneSVG(key){
  if(SCENE_ART[key]){
    return `<img class="scene-img" src="${SCENE_ART[key]}" width="900" height="600" alt="货品插画" decoding="async">`;
  }
  const f = SCENES[key];
  return `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="货品插画">${f ? f() : ""}</svg>`;
}

export { warmScenes, sceneSVG };
