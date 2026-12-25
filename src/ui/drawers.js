import { VERSION } from "../config.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { ACH_HINT, SEASONS } from "../data/copy.js";
import { ENDINGS } from "../data/endings.js";
import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { SOURCES } from "../data/sources.js";
import { achProgress, achState } from "../game/achievements.js";
import { currentLog, logLoss, logMeta, logPayload, logToText } from "../game/log.js";
import { dossier, filterSoldMistakes, gallery, hist } from "../game/progress.js";
import { actionLabel } from "../game/rules.js";
import { S } from "../game/state.js";
import { V410 } from "../game/v410.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { downloadData, esc } from "./dom.js";
import { allRules } from "./hud.js";
import { itemSVG, itemIdByName } from "./scenes.js";

let _achToastShown = {};
function showAchieveToast(list){
  if(!list || !list.length) return;
  const div = document.createElement("div");
  div.className = "ach-toast-wrap";
  div.setAttribute("role", "status");
  div.setAttribute("aria-live", "polite");
  div.setAttribute("aria-atomic", "true");
  div.innerHTML = list.map(a => `
    <div class="ach-toast">
      <span class="ach-tag">成就解锁</span>
      <b>${esc(a.title)}</b>
      <small>${esc(a.desc)}</small>
    </div>
  `).join("");
  document.body.appendChild(div);
  // 3 秒后淡出移除
  setTimeout(() => { div.classList.add("out"); setTimeout(() => div.remove(), 400); }, 3200);
}

function achievementsHTML(){
  const st = achState();
  const unlocked = ACHIEVEMENTS.filter(a => st[a.id] && st[a.id].unlocked);
  const visible = ACHIEVEMENTS.map(a => {
    const got = st[a.id] && st[a.id].unlocked;
    const title = got ? a.title : (a.secret ? "？？？" : a.title);
    const hint = got ? a.desc : (ACH_HINT[a.id] || "继续游玩来解锁");
    /* v3.2：进度既给数字也给一条进度条，已解锁 / 未解锁 / 隐藏三档各有配色 */
    const prog = String(achProgress(a));
    const nums = prog.split("/").map(Number);
    const pct = nums.length === 2 && nums[1] > 0 ? Math.max(0, Math.min(100, Math.round(nums[0] / nums[1] * 100))) : 0;
    return `<div class="ach-card ${got ? "" : "lock"}${(!got && a.secret) ? " secret" : ""}">
      <b>${esc(title)}</b>
      <small>${got ? "✅ 已解锁 · " : "🔒 未解锁 · "}${esc(hint)}</small>
      <em class="ach-prog">进度 ${esc(prog)}</em>
      <div class="ach-bar" role="img" aria-label="进度 ${esc(prog)}"><i style="width:${pct}%"></i></div>
      <span class="ach-tier ${a.tier}">${a.tier}</span>
    </div>`;
  }).join("");

  return `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>成就</h2>
    <p class="sub">已解锁 ${unlocked.length} / ${ACHIEVEMENTS.length} · 跨局累计，换赛季也保留</p>
    <div class="gallery">
      ${visible}
    </div>
    <p class="disclaimer">未解锁项会显示条件提示；隐藏成就只给模糊提示。</p>
  </div>`;
}

function openAchievements(){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = achievementsHTML();
  const mask = wrap.querySelector(".drawer-mask");
  const drawer = wrap.querySelector(".drawer");
  document.body.appendChild(mask);
  document.body.appendChild(drawer);
  mask.onclick = closeAllDrawers;
  const dis = drawer.querySelector(".disclaimer");
  if(dis) dis.onclick = closeAllDrawers;
}

/* v4.19 焦点管理：打开抽屉时记住触发按钮，关闭时把焦点还回去；
   Tab 在抽屉内循环，不跳到背后的页面，也不停在隐藏元素上。 */
let _drawerReturnFocus = null;

function isVisibleFocusable(el){
  if(!el || el.disabled) return false;
  if(el.hidden) return false;
  if(el.closest("[hidden]")) return false;
  if(el.getAttribute("aria-hidden") === "true") return false;
  const cs = window.getComputedStyle(el);
  if(!cs || cs.display === "none" || cs.visibility === "hidden") return false;
  return true;
}
function drawerFocusables(drawer){
  if(!drawer) return [];
  const sel = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
  return Array.from(drawer.querySelectorAll(sel)).filter(isVisibleFocusable);
}
function fallbackFocusTarget(){
  return document.getElementById("homeMenuBtn")
    || document.getElementById("lessonGuideBtn")
    || document.getElementById("fmHomeLink")
    || document.getElementById("fcBackHome")
    || document.getElementById("app");
}
function restoreDrawerFocus(){
  const target = _drawerReturnFocus;
  _drawerReturnFocus = null;
  if(target && target.isConnected && !target.closest(".drawer") && typeof target.focus === "function" && isVisibleFocusable(target)){
    try{ target.focus({ preventScroll: true }); return; }catch(_e) {}
  }
  const fb = fallbackFocusTarget();
  if(fb && typeof fb.focus === "function"){
    try{ fb.focus({ preventScroll: true }); }catch(_e) {}
  }
}
function closeAllDrawers(){
  const had = document.querySelector(".drawer, .drawer-mask, .ov-page, .wip-page, .p-page");
  document.querySelectorAll(".drawer-mask, .drawer, .ov-page, .wip-page, .p-page").forEach(n => {
    const p = n.parentElement;
    n.remove();
    if(p && p !== document.body && !p.children.length) p.remove();
  });
  document.body.classList.toggle("drawer-open", false);
  if(had) restoreDrawerFocus();
}
/* 所有抽屉统一补一个 44×44 关闭按钮，并锁住背景滚动（移动端尤其需要）
   v2.7：关闭栏与正文分开——关闭栏固定在抽屉顶部占位，正文放进 .drawer-body 自己滚动，
   这样滚动时不会再有深色关闭栏浮在内容上挡住字。 */
function syncDrawerClose(focusNew){
  const shouldFocus = typeof focusNew === "boolean" ? focusNew : true;
  const drawer = document.querySelector(".drawer");
  const btn = document.getElementById("drawerClose");
  if(drawer && !btn){
    /* 打开后焦点进入抽屉；记录触发按钮，关闭时归位（链式打开时保留最初的触发按钮） */
    const ae = document.activeElement;
    if(ae && ae !== document.body && !ae.closest(".drawer") && isVisibleFocusable(ae)){
      _drawerReturnFocus = ae;
    }else if(!_drawerReturnFocus || !_drawerReturnFocus.isConnected){
      const fb = fallbackFocusTarget();
      if(fb && fb !== document.body && fb !== ae) _drawerReturnFocus = fb;
    }
    /* v3.1：抽屉按对话面板的无障碍约定标注（借 daisyUI drawer / modal 的 ARIA 结构，
       结构本身手写，因为要保住 v2.7 的关闭栏 + 独立滚动容器） */
    const title = drawer.querySelector("h2");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    if(title) drawer.setAttribute("aria-label", title.textContent.trim());
    const mask = document.querySelector(".drawer-mask");
    if(mask) mask.setAttribute("aria-hidden", "true");
    const bar = document.createElement("div");
    bar.className = "drawer-close";
    const b = document.createElement("button");
    b.id = "drawerClose"; b.type = "button"; b.setAttribute("aria-label", "关闭");
    b.textContent = "✕"; b.onclick = closeAllDrawers;
    bar.appendChild(b);
    const body = document.createElement("div");
    body.className = "drawer-body";
    while(drawer.firstChild) body.appendChild(drawer.firstChild);
    drawer.appendChild(bar);
    drawer.appendChild(body);
    if(shouldFocus){
      try { b.focus({ preventScroll: true }); } catch(_e) { /* 老浏览器忽略 */ }
    }
  }
  document.body.classList.toggle("drawer-open", !!drawer);
}
new MutationObserver(syncDrawerClose).observe(document.body, { childList:true });
document.addEventListener("keydown", e => {
  const drawer = document.querySelector(".drawer");
  if(e.key === "Escape"){
    if(drawer || document.querySelector(".p-page")){
      e.preventDefault();
      closeAllDrawers();
    }
    return;
  }
  if(e.key === "Tab" && drawer){
    const list = drawerFocusables(drawer);
    if(!list.length){ e.preventDefault(); return; }
    const first = list[0], last = list[list.length - 1];
    const ae = document.activeElement;
    if(!drawer.contains(ae)){
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if(!e.shiftKey && ae === last){ e.preventDefault(); first.focus(); }
    else if(e.shiftKey && ae === first){ e.preventDefault(); last.focus(); }
  }
});



function galleryHTML(){
  const g = gallery(), keys = Object.keys(ENDINGS);
  const n = keys.filter(k => g[k]).length;
  /* v4.19 S-5：一局都没完成时不再显示「0/13」，直接给出解锁引导 */
  const countText = n === 0 ? "完成一局后解锁" : `${n} / ${keys.length}`;
  return `<div class="gallery">
    <div class="g-head"><span>结局图鉴 · 点开看当时怎么走到的</span><b>${countText}</b></div>
    <div class="g-grid">${keys.map(k => g[k]
      ? `<div class="g-item on ${ENDINGS[k].secret ? "secret" : ""}" data-e="${k}" role="button" tabindex="0" aria-label="查看结局：${esc(ENDINGS[k].title)}（${esc(ENDINGS[k].grade)}）"><span class="gg">${ENDINGS[k].grade}</span>${esc(ENDINGS[k].title)}</div>`
      : `<div class="g-item"><span class="gg">?</span>${ENDINGS[k].bad ? "失败结局" : ENDINGS[k].secret ? "隐藏结局" : "未解锁"}</div>`).join("")}
    </div>
  </div>`;
}

function openDossier(){
  sfxPage();
  const d = dossier(), items = Object.values(ITEMS).filter(i => i.agent && i.agent !== "—")
    /* v3.2：已收录的排前面，一眼能看见自己攒到的；未收录保持原有顺序做占位 */
    .sort((a, b) => (d[b.name] ? 1 : 0) - (d[a.name] ? 1 : 0));
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer dossier-drawer">
    <h2>病害档案</h2>
    <p class="sub">送检一次，收录一种 · ${Object.keys(d).length} / ${items.length}</p>
    <div class="dos-list">${items.map(i => {
      const got = d[i.name];
      return `<div class="dos ${got ? "" : "lock"}">
        <em class="dos-tag">${got ? "已收录" : "未收录"}</em>
        <b>${got ? esc(i.name) : "未送检"}</b>
        <span>${got ? esc(i.agent) : "？？？"}</span>
        ${got ? `<small>${esc(i.source || "")}</small>` : ``}
      </div>`;
    }).join("")}</div>
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
}

function openEndingDetail(id){
  const rec = hist().find(x => x.id === id);
  const e = ENDINGS[id];
  if(!e) return;
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>${esc(e.title)}</h2>
    <p class="sub">${e.grade}${rec && rec.season ? " · " + (SEASONS[rec.season] ? SEASONS[rec.season].name : "") : ""}${rec ? " · " + new Date(rec.ts).toLocaleString("zh-CN") : " · 还没有记录"}</p>
    ${rec ? `
      <div class="end-stats" style="margin-bottom:14px">
        <div class="stat"><div class="n" style="color:var(--c-leaf-ink-paper)">${rec.H}</div><div class="t">健康</div></div>
        <div class="stat"><div class="n" style="color:var(--c-amber-ink-paper)">${rec.P}</div><div class="t">利润</div></div>
        <div class="stat"><div class="n" style="color:#1E4B6B">${rec.T}</div><div class="t">信任</div></div>
      </div>
      <div class="review" style="margin-top:0"><div class="rv-h">你当时做的每一单</div>
        ${(rec.journal || []).map(j => `<div class="ev-line">${esc(j)}</div>`).join("") || `<div class="ev-line">没有留下记录</div>`}
      </div>
      ${filterSoldMistakes(rec.mistakes).length ? `<div class="review"><div class="rv-h">放出去的坏货 ${filterSoldMistakes(rec.mistakes).length} 份</div>
        ${filterSoldMistakes(rec.mistakes).map(m => `<div class="ev-line">第 ${m.day} 天 · ${esc(m.name)}：${m.action === "sell" ? "直接卖了" : "加工后卖了"}</div>`).join("")}
      </div>` : ""}
      ${rec.stats ? `<div class="review"><div class="rv-h">这局的判断质量</div>
        <div class="ev-line">买情报 ${rec.stats.intel || 0} 次 · 误扔好货 ${rec.stats.wasteSafe || 0} 次 · 健康事故 ${rec.stats.accidents || 0} 次</div>
      </div>` : ""}
    ` : `<p style="font-size:13.5px;line-height:1.8;color:#41524A">这个结局你已经解锁，但当时那一局的记录没有留存（可能是旧版本打出来的）。再打一局，这里就会显示你走到的每一步。</p>`}
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
}

/* ================================================================
   v2.0 科普依据 / 更新日志 / PWA 安装
================================================================ */
async function openChangelog(){
  sfxPage();
  const { CHANGELOG } = await import("../data/changelog.js");
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>更新日志</h2>
    <p class="sub">当前版本 ${VERSION} · 每一次改动都留个凭证。</p>
    ${CHANGELOG.map(c => `<div class="log-item">
      <b><span class="log-v">${esc(c.v)}</span>${esc(c.date)} · ${esc(c.title)}</b>
      ${c.items.map(t => `<div>· ${esc(t)}</div>`).join("")}
    </div>`).join("")}
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
}
function noSourceItems(){
  return Object.values(ITEMS).filter(i => (i.source || "").indexOf("暂无专项权威来源") >= 0);
}
function openSources(focusIdx){
  sfxPage();
  const miss = noSourceItems();
  const lv = { "国家标准":"lv-gb", "机构指南":"lv-org", "机构评估":"lv-org", "同行评议":"lv-paper", "教材":"lv-muted", "科普辟谣":"lv-muted", "地方机构":"lv-muted" };
  const cnt = {};
  SOURCES.forEach(s => { const l = s.level || "未分级"; cnt[l] = (cnt[l] || 0) + 1; });
  const cntText = Object.keys(cnt).map(l => l + " " + cnt[l]).join(" · ");
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>科普依据</h2>
    <p class="sub">每份货的判定依据写在病害档案里；这里是完整出处与证据等级。</p>
    ${SOURCES.map((s, i) => `<div class="src-card" data-idx="${i}">
      <b>${esc(s.org)}<em class="src-level ${lv[s.level] || "lv-muted"}">${esc(s.level || "未分级")}</em></b>
      <span>${s.std ? esc(s.std) + " · " : ""}${esc(s.title)}</span>
      ${s.note ? `<small>${esc(s.note)}</small>` : ""}
      ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">查看出处 ↗</a>` : `<small>教材，无公开链接</small>`}
    </div>`).join("")}
    <div class="src-note"><b>证据等级怎么读</b>国家标准（强制性限量与检测方法）＞ 机构指南 / 机构评估（EFSA、USDA、UC 等）＞ 同行评议论文 ＞ 教材 ＞ 科普辟谣与地方机构提示。等级只说明出处有多硬，不代表每条具体判断都被专项研究覆盖；标准与文献会更新，请以最新版本为准。<br>本页 ${SOURCES.length} 条：${esc(cntText)}。</div>
    <div class="src-note"><b>依据边界 · 暂无专项来源 ${miss.length} 条</b>以下判断来自采后病害与食品微生物的通识，查不到针对该说法的权威专项文献，因此只做保守处理，不当作有出处的结论：
      ${miss.map(i => `<div class="miss-item"><b>${esc(i.name)}</b><em class="src-level lv-none">暂无专项来源</em><span>${esc(i.agent)}</span></div>`).join("")}
    </div>
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。标准与文献会更新，请以最新版本和监管部门意见为准。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  /* v2.6：从对局里的「看依据」跳进来时，直接定位到对应条目 */
  if(typeof focusIdx === "number" && focusIdx >= 0){
    const card = wrap.querySelector('.src-card[data-idx="' + focusIdx + '"]');
    if(card){
      card.classList.add("focus");
      setTimeout(() => card.scrollIntoView({ block:"center", behavior:"smooth" }), 60);
    }
  }
}

function openDecisionLog(){
  sfxPage();
  const log = currentLog() || [];
  const meta = logMeta();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer log-drawer">
    <h2>决策日志</h2>
    <p class="sub">${log.length} 条判断 · ${esc(SEASONS[meta.season] ? SEASONS[meta.season].name : meta.season)} · ${esc(meta.ending)}</p>
    ${log.length ? `<div class="log-list">${log.map((x, i) => `<div class="log-row ${x.correct ? "ok" : "bad"}">
      <div class="log-top"><i class="log-art" aria-hidden="true">${itemSVG(itemIdByName(x.id), { label:x.id })}</i><b>#${String(i + 1).padStart(2, "0")} 第${x.day}天 · ${esc(x.id)}</b><span>${actionLabel(x.action)}</span></div>
      <div class="log-tags">${(x.intel || []).map(t => `<em>${esc(t)}</em>`).join("")}${x.overnightDir ? `<em class="carry">过夜：${esc(x.overnightDir)}</em>` : ""}<em class="truth">${esc(TRUTH_LABEL[x.truth] || x.truth)}</em><em class="${x.correct ? "good" : "bad"}">${x.correct ? "✓ 正确" : "✗ 错误"}${x.waste ? " · 误扔" : ""}</em>${x.basisLabel ? `<em class="basis-tag">依据：${esc(x.basisLabel)}${x.basisCorrect === true ? " ✓" : x.basisCorrect === false ? " ✗" : ""}</em>` : ""}${x.guessedRight ? `<em class="luck-tag">蒙对</em>` : ""}</div>
      <div class="log-res">${esc(x.note)}${logLoss(x) !== "无直接数值损失" ? " · " + esc(logLoss(x)) : ""}</div>
      <div class="log-know">知识点：${esc(x.agent || "—")}</div>
    </div>`).join("")}</div>` : `<div class="log-empty">还没有判断记录。开一局后，每一次卖/加工/扔/退/留都会记在这里；旧存档从本局开始记录。</div>`}
    <div class="log-actions">
      <button class="btn" id="logJson" ${log.length ? "" : "disabled"}>⬇ 导出 JSON</button>
      <button class="btn ghost" id="logTxt" ${log.length ? "" : "disabled"}>⬇ 导出文本</button>
    </div>
    <p class="disclaimer">日志只存在本机浏览器；导出文件可用于复盘或提交。本作品不构成食品安全建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  if(log.length){
    wrap.querySelector("#logJson").onclick = () => { sfxTap(); downloadData(JSON.stringify(logPayload(log, meta), null, 2), `七日菜店_决策日志_${meta.season}_${Date.now()}.json`, "application/json;charset=utf-8"); };
    wrap.querySelector("#logTxt").onclick = () => { sfxTap(); downloadData(logToText(log, meta), `七日菜店_决策日志_${meta.season}_${Date.now()}.txt`, "text/plain;charset=utf-8"); };
  }
}
function openDrawer(){
  sfxTap();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>规则手册</h2>
    <p class="sub">翻毛了边的小册子，每天你都能读懂更多一点。</p>
    ${S ? "" : `<div class="rule"><b>提示</b>开张后每天会再解锁一条；对局中可从顶栏的 📖 翻开。</div>`}
    <div class="rule"><b>先说清楚：四种状态</b>
      <span style="color:var(--c-leaf-ink-paper);font-weight:700">安全</span>：状态正常。<br>
      <span style="color:var(--c-amber-ink-paper);font-weight:700">临界</span>：<b style="color:var(--c-amber-ink-paper);display:inline;font-size:inherit;letter-spacing:0">它不是“坏了一半”，是“正在变坏的路上”</b>——时间与温度会放大风险。<br>
      <span style="color:var(--c-clay-ink-paper);font-weight:700">变质 · 微生物型</span>：细菌/霉菌已经在里面了；充分加热能灭活。<br>
      <span style="color:var(--c-clay-ink-paper);font-weight:700">变质 · 毒素型</span>：菌产出的毒素已经渗进去了，加热不能去除。
    </div>
    <div class="rule"><b>退货规则</b>仅前 ${V410.RETURN_LAST_DAY} 天可退：利润 −${V410.RETURN_COST}、当前供货商信誉 −${V410.RETURN_TRUST_PENALTY}；健康与信任不变，不计误扔好货。</div>
    ${allRules().map((r, i) => `<div class="rule"><b>第 ${i + 1} 条</b>${esc(r)}</div>`).join("")}
    <button class="btn ghost" id="drawerSrc" style="margin-top:10px">📚 科普依据</button>
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。具体判断请以权威标准与专业机构意见为准。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  const ds = wrap.querySelector("#drawerSrc");
  if(ds) ds.onclick = () => { closeAllDrawers(); openSources(); };
}

/* ---------- 结局 ---------- */

export { showAchieveToast, achievementsHTML, openAchievements, closeAllDrawers, syncDrawerClose, galleryHTML, openDossier, openEndingDetail, openChangelog, noSourceItems, openSources, openDecisionLog, openDrawer };
