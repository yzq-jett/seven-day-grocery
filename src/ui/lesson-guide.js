/* 校园食品安全课 · 对局内「课堂说明」抽屉：
   只做规则/计时说明、保存并退出、提前结束体验；不改判定与数值。 */
import { RULES_CARDS } from "../data/foodclass.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers } from "./drawers.js";

function openLessonGuide(opts){
  const o = opts || {};
  sfxPage();
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
    <div class="drawer left home-drawer lesson-guide-drawer" role="dialog" aria-modal="true" aria-label="课堂说明">
      <h2>课堂说明</h2>
      <p class="sub">校园食品安全课（本机课堂版）· 七日体验。约 45 分钟课堂中的 30 分钟体验，固定货单，不调用 AI，不写正式存档。</p>
      <div class="fc-guide-rules">
        ${RULES_CARDS.map((r, i) => `<p><b>${i + 1}</b><span>${r}</span></p>`).join("")}
      </div>
      <p class="fc-guide-note">计时只做正计时提醒，不会自动中断；实际用时会在结束后的记录里保留。</p>
      <div class="fc-guide-actions">
        <button class="btn ghost" id="lessonExitBtn" type="button">保存并退出（回到课堂首页）</button>
        <button class="btn ghost fc-danger-btn" id="lessonStopBtn" type="button">提前结束体验</button>
      </div>
      <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议；游戏结论只对应题面条件。</p>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => { closeAllDrawers(); };
  wrap.querySelector(".drawer-mask").onclick = close;
  wrap.querySelector("#lessonExitBtn").onclick = () => {
    sfxTap();
    close();
    if(typeof o.onExit === "function") o.onExit();
  };
  wrap.querySelector("#lessonStopBtn").onclick = () => {
    sfxTap();
    let ok = true;
    try{ ok = window.confirm("确定提前结束七日体验吗？已完成的判断会保留，之后仍可以去做后测。"); }catch(e){ ok = true; }
    if(!ok) return;
    close();
    if(typeof o.onStop === "function") o.onStop();
  };
}

export { openLessonGuide };
