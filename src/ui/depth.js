/* v4.23 深度版视图组件（判定后五步解析 + 结局页 / 结果卡复用的 6 项判断力）
   - 内容全部来自 data/depth.js（经 game/depth.js 读取），不在这里硬编码文案；
   - 普通对局判定后与试吃关揭晓共用 depthPanelHTML；不改判定与存档。 */
import { depthForItem, judgmentSkills } from "../game/depth.js";
import { SKILL_TITLE, SKILL_SUBTITLE, SKILL_FOOTNOTE } from "../data/depth.js";
import { esc } from "./dom.js";

function depthPanelHTML(itemId){
  const d = depthForItem(itemId);
  if(!d) return "";
  const steps = d.steps.map((s, i) => `<li class="dp-step dp-${esc(s.key)}" data-step="${esc(s.key)}">
      <span class="dp-k">${i + 1} · ${esc(s.label)}</span>
      <p class="dp-v">${esc(s.text)}</p>
    </li>`).join("");
  return `<section class="depth-panel" data-depth-item="${esc(d.itemId)}" data-mis="${esc(d.tags.join(" "))}" aria-label="五步解析">
    <div class="dp-head">
      <b>五步解析</b>
      <span>依据 / 真相 / 误区 / 同类验证 / 证据等级</span>
    </div>
    <ol class="dp-steps">${steps}</ol>
  </section>`;
}

function judgmentSkillsHTML(log){
  const skills = judgmentSkills(log);
  const rows = skills.map(s => `<li class="js-row" data-skill="${esc(s.id)}" data-status="${esc(s.status)}">
      <span class="js-badge ${esc(s.status)}">${esc(s.statusLabel)}</span>
      <b class="js-name">${esc(s.name)}</b>
      <span class="js-hint">${esc(s.hint)}</span>
    </li>`).join("");
  return `<div class="judgment-skills-card" id="judgmentSkills" data-schema="A1-A6">
    <div class="js-head"><b>${esc(SKILL_TITLE)}</b></div>
    <p class="js-sub">${esc(SKILL_SUBTITLE)}</p>
    <ul class="js-list">${rows}</ul>
    <p class="js-note">${esc(SKILL_FOOTNOTE)}</p>
  </div>`;
}

export { depthPanelHTML, judgmentSkillsHTML };
