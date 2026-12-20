/* v4.9 AI 使用情况面板（首页菜单 → 设置 → AI 使用情况）：
   显示当前模式（本地模式 / 接口已接未配置模型 / AI 模式）、模型名、本次会话已用次数与上限、缓存命中。 */
import { aiStatus } from "../services/api.js";
import { aiUsageHTML, getAiStatus } from "../services/ai-usage.js";
import { sfxPage } from "../services/sound.js";
import { closeAllDrawers, syncDrawerClose } from "./drawers.js";

function openAiUsage(){
  sfxPage();
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer mod-drawer ai-usage-drawer">
    <h2>AI 使用情况</h2>
    <p class="sub">本次会话的模式、模型名与调用计数；只呈现模式、模型名与用量。</p>
    <div class="mod-body" id="aiUsageBody"></div>
    <p class="disclaimer">AI 只做辅助：所有入口在本地模式下仍可用，只给本地检索 / 规则结果；视觉与模型输出都必须由你确认，不自动下结论，也不构成食品安全建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  const body = wrap.querySelector("#aiUsageBody");
  const draw = st => {
    if(!body || !document.body.contains(body)) return;
    body.innerHTML = aiUsageHTML(st, { detail:true });
  };
  draw(getAiStatus());
  aiStatus(true).then(st => draw(st)).catch(() => {});
}

export { openAiUsage };
