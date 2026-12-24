/* v4.23 深度版视图组件（判定后五步解析 + 结局页 / 结果卡复用的 6 项判断力）
   - 内容全部来自 data/depth.js（经 game/depth.js 读取），不在这里硬编码文案；
   - 普通对局判定后与试吃关揭晓共用 depthPanelHTML；不改判定与存档。 */
import { depthForItem, judgmentSkills } from "../game/depth.js";
import { SKILL_TITLE, SKILL_SUBTITLE, SKILL_FOOTNOTE } from "../data/depth.js";
import { esc } from "./dom.js";

let dpUid = 0;
function depthPanelHTML(itemId, ctx){
  const d = depthForItem(itemId);
  if(!d) return "";
  const c = ctx || {};
  const judgeText = [c.basis || "", c.action || ""].filter(Boolean).join(" → ");
  const judge = judgeText || c.verdict
    ? `<p class="dp-judge"><b>你的判断</b><span>${esc(judgeText || "本局已判定")}${c.verdict ? ` · ${esc(c.verdict)}` : ""}</span></p>`
    : "";
  const stepsId = `dpSteps${++dpUid}`;
  const steps = d.steps.map((s, i) => `<li class="dp-step dp-${esc(s.key)}" data-step="${esc(s.key)}">
      <span class="dp-k">${i + 1} · ${esc(s.label)}</span>
      <p class="dp-v">${esc(s.text)}</p>
    </li>`).join("");
  return `<section class="depth-panel" data-depth-item="${esc(d.itemId)}" data-mis="${esc(d.tags.join(" "))}" aria-label="五步解析">
    <div class="dp-head">
      <b>五步解析</b>
      <span>依据 / 真相 / 误区 / 同类验证 / 证据等级</span>
    </div>
    ${judge}
    <ol class="dp-steps" id="${stepsId}">${steps}</ol>
    <button class="dp-toggle" type="button" aria-expanded="false" aria-controls="${stepsId}">展开五步解析（5 步）</button>
  </section>`;
}

/* v4.23.2：移动端默认折叠五步解析；点击展开/收起并同步 aria-expanded。
   桌面端由 CSS 保持全部展开并隐藏按钮。 */
function bindDepthPanels(root){
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll(".dp-toggle").forEach(btn => {
    if(btn.dataset.dpBound) return;
    btn.dataset.dpBound = "1";
    btn.addEventListener("click", () => {
      const panel = btn.closest(".depth-panel");
      if(!panel) return;
      const open = panel.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "收起五步解析" : "展开五步解析（5 步）";
    });
  });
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

export { depthPanelHTML, bindDepthPanels, judgmentSkillsHTML };
