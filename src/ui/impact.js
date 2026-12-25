/* v4.11 社会影响账单 UI：日终复盘与本局结局共用。
   纯本地渲染，不依赖 KV / Key / 网络；所有数字来自 buildDayImpact / buildRunImpact。
   v4.14：主数字 + 一行标签的紧凑卡片；估算口径收进默认折叠；CO₂e 用 <sub> 下标。 */
import { sfxTap } from "../services/sound.js";
import { esc } from "./dom.js";
import { copyText } from "./modules.js";

/* 估算假设与分享文案统一使用 kg CO₂e；落到 DOM 时把下标 ₂ 换成 <sub>2</sub> */
function co2SubHTML(escaped){
  return String(escaped || "").replace(/CO₂e/g, "CO<sub>2</sub>e");
}

function impactBillHTML(imp, scope){
  if(!imp) return "";
  const title = scope === "run" ? "本局影响" : "本日影响";
  const id = scope === "run" ? "runImpact" : "dayImpact";
  return `<section class="impact-bill${scope === "day" ? " rv-card" : ""}" id="${id}" data-scope="${esc(scope)}" aria-label="${title}（估算）">
    <div class="ib-head">
      ${scope === "day" ? `<span class="m-tag">影响账单</span>` : ""}
      <b>${title}</b>
      <span class="ib-tag">估算</span>
      <button class="ib-copy" id="${id}Copy" type="button" aria-label="复制${title}分享文案">复制分享文案</button>
    </div>
    <div class="ib-grid">
      <div class="ib-cell ib-waste"><b>${imp.wasted}</b><span>浪费份数</span></div>
      <div class="ib-cell ib-return"><b>${imp.returned}</b><span>退货份数</span></div>
      <div class="ib-cell ib-inc"><b>${imp.incidents}</b><span>事故次数</span></div>
      <div class="ib-cell ib-weight"><b>${imp.weightKg}</b><span>折合重量 kg</span></div>
      <div class="ib-cell ib-carbon"><b>${imp.carbonKg}</b><span>碳排 kg CO<sub>2</sub>e</span></div>
    </div>
    <p class="ib-share" id="${id}Share">${co2SubHTML(esc(imp.shareText))}</p>
    ${scope === "day"
      ? `<p class="ib-note"><b>估算口径：</b>误扔好货 ${imp.wastedSafe} 份；${co2SubHTML(esc(imp.assumptionsText))}</p>`
      : `<details class="ib-more">
      <summary>估算口径</summary>
      <p class="ib-safe">误扔好货 ${imp.wastedSafe} 份</p>
      <p class="ib-note">${co2SubHTML(esc(imp.assumptionsText))}</p>
    </details>`}
  </section>`;
}

function bindImpactCopy(imp, scope){
  if(!imp) return;
  const id = scope === "run" ? "runImpact" : "dayImpact";
  const btn = document.getElementById(id + "Copy");
  if(!btn) return;
  let timer = null;
  const reset = () => {
    btn.textContent = "复制分享文案";
    btn.classList.remove("ok");
    timer = null;
  };
  btn.onclick = () => {
    sfxTap();
    copyText(imp.shareText).then(ok => {
      btn.textContent = ok ? "已复制" : "复制失败";
      btn.classList.toggle("ok", !!ok);
      if(timer) clearTimeout(timer);
      timer = setTimeout(reset, 1500);
    });
  };
}

export { impactBillHTML, bindImpactCopy };
