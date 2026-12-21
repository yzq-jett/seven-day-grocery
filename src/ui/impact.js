/* v4.11 社会影响账单 UI：日终复盘与本局结局共用。
   纯本地渲染，不依赖 KV / Key / 网络；所有数字来自 buildDayImpact / buildRunImpact。 */
import { sfxTap } from "../services/sound.js";
import { esc } from "./dom.js";
import { copyText } from "./modules.js";

function impactBillHTML(imp, scope){
  if(!imp) return "";
  const title = scope === "run" ? "本局影响" : "本日影响";
  const id = scope === "run" ? "runImpact" : "dayImpact";
  return `<section class="impact-bill" id="${id}" data-scope="${esc(scope)}" aria-label="${title}（估算）">
    <div class="ib-head">
      <b>${title}</b>
      <span class="ib-tag">估算</span>
      <span class="ib-sub">只读日志与流水</span>
    </div>
    <div class="ib-grid">
      <div><b>${imp.wasted}</b><span>浪费份数</span><small>误扔好货 ${imp.wastedSafe}</small></div>
      <div><b>${imp.returned}</b><span>退货份数</span><small>供货商退回</small></div>
      <div><b>${imp.incidents}</b><span>事故次数</span><small>挂账影响</small></div>
      <div><b>${imp.weightKg}</b><span>折合重量 kg</span><small>按份估算</small></div>
      <div><b>${imp.carbonKg}</b><span>碳排估算 kg CO2e</span><small>按重量估算</small></div>
    </div>
    <p class="ib-share" id="${id}Share">${esc(imp.shareText)}</p>
    <div class="ib-foot">
      <button class="btn ghost ib-copy" id="${id}Copy" type="button">复制分享文案</button>
    </div>
    <p class="ib-note">${esc(imp.assumptionsText)}</p>
  </section>`;
}

function bindImpactCopy(imp, scope){
  if(!imp) return;
  const id = scope === "run" ? "runImpact" : "dayImpact";
  const btn = document.getElementById(id + "Copy");
  if(!btn) return;
  btn.onclick = () => {
    sfxTap();
    copyText(imp.shareText).then(ok => {
      btn.textContent = ok ? "已复制分享文案" : "复制失败，请长按文案复制";
    });
  };
}

export { impactBillHTML, bindImpactCopy };
