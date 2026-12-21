/* v4.4 诊断教练 + 拍照辅助
   教练：
     - 默认本地检索（sources / items / dossiers / endings），回答带来源编号与原文片段；
     - 服务端配了大模型时，才把检索片段交给模型，并在服务端清洗引用；
     - 回答形态固定为「诊断 + 一个追问」，不做聊天。
   拍照：
     - 图片只在内存里；没有视觉模型就手动选货品 / 症状，不假装识别成功；
     - 只输出风险点与建议查看的依据，不给能不能吃的结论。 */

import { ITEMS } from "../data/items.js";
import { coachAnswer, diagnose } from "../game/coach.js";
import { currentLog } from "../game/log.js";
import { photoAdvice, symptomList } from "../game/photo.js";
import { S } from "../game/state.js";
import { api, aiStatus } from "../services/api.js";
import { aiUsageHTML, getAiStatus } from "../services/ai-usage.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers, openSources, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";

function scrollToResult(selector){
  setTimeout(() => {
    const el = document.querySelector(selector);
    if(el && el.scrollIntoView) el.scrollIntoView({ block:"nearest" });
  }, 40);
}

function panel(title, sub, body, cls){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer ${cls || ""}">
    <h2>${esc(title)}</h2>
    <p class="sub">${sub}</p>
    <div class="mod-body">${body}</div>
    <p class="disclaimer">只做风险点与依据说明，不判断能不能吃，也不构成食品安全建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  return wrap;
}

function modeBadge(st){
  if(!st) return `<span class="ai-badge"><i></i>正在检测服务端…</span>`;
  if(!st.reachable) return `<span class="ai-badge off"><i></i>本地模式 · 离线</span>`;
  if(st.chat) return `<span class="ai-badge on"><i></i>AI 模式 · 本地检索 + AI 增强${st.model ? " · " + esc(st.model) : ""}</span>`;
  /* 服务端可达但没配模型：如实说明，不暗示真实模型已上线 */
  return `<span class="ai-badge"><i></i>本地模式 · 接口已接未配置模型</span>`;
}

function citeHTML(c){
  return `<button class="coach-cite" data-src="${c.sourceIndex}" title="打开这条依据">
    <span class="coach-cite-id">${esc(c.id)}</span>
    <span class="coach-cite-tx"><b>${esc(c.title)}</b><em>“${esc(c.quote)}”</em></span>
    <span class="coach-cite-go">${icon("sources")}</span>
  </button>`;
}

function answerHTML(r, via, note){
  return `<div class="coach-ans ${r.refused ? "refuse" : ""}">
    <div class="coach-ans-top">
      <span class="m-tag">${r.refused ? "拒答 / 只给依据" : "回答"}</span>
      <em>${esc(via || "本地检索")}</em>
    </div>
    <p class="coach-ans-text">${esc(r.answer)}</p>
    ${r.citations && r.citations.length
      ? `<div class="coach-cites">${r.citations.map(citeHTML).join("")}</div>`
      : `<p class="coach-nosrc">没有可核查来源，按规则拒答；不会编造来源编号。</p>`}
    ${r.evidence ? `<div class="coach-ev">
      <b>货品档案 · ${esc(r.evidence.title)}</b>
      <p>${esc(r.evidence.text)}</p>
      <em>本作内容，不当作外部依据</em>
    </div>` : ``}
    <p class="coach-follow"><span>追问</span>${esc(r.followUp)}</p>
    ${note ? `<p class="coach-note">${esc(note)}</p>` : ``}
  </div>`;
}

/* ================================================================
   诊断教练
================================================================ */
function openCoach(){
  sfxPage();
  const log = (S && Array.isArray(S.log)) ? S.log : (currentLog() || []);
  const d = diagnose(log);
  const presets = ["裂口番茄主要怕什么？", "花生发霉后黄曲霉毒素耐热吗？", "腌菜里的亚硝酸盐限量是多少？", "蜂蜜结晶是坏了吗？"];
  const wrap = panel("诊断教练",
    "本机模式：先看本局反复错判的类型，再问一个具体问题。回答只引用可核查来源，检索不到就说依据不足。",
    `<div id="coachBody">
      <div class="coach-head">
        <div class="coach-head-top"><span class="m-tag">诊断</span><b>本局决策日志</b>${modeBadge(null)}</div>
        <p class="coach-sum">${esc(d.summary)}</p>
        <p class="coach-mode" id="coachMode"></p>
        <div id="coachUsage" class="ai-usage-slot">${aiUsageHTML(getAiStatus())}</div>
      </div>
      ${d.findings.length ? d.findings.map(f => `
        <div class="m-find ${f.tone}">
          <div class="m-find-top"><b>${esc(f.label)}</b><span>错 ${f.errors} / 共 ${f.total}</span></div>
          <p>${esc(f.advice)}</p>
        </div>`).join("") : `<p class="m-tip">没有发现反复错判的类型。可以问一个具体的货品或风险点。</p>`}
      <h3 class="m-h">${icon("search")} 问一个具体问题</h3>
      <div class="coach-ask">
        <input id="coachQ" maxlength="200" placeholder="例如：番茄裂口为什么容易腐烂？" aria-label="向诊断教练提问">
        <button class="btn coach-send" id="coachAsk">${icon("search")} 查依据</button>
      </div>
      <div class="coach-presets">${presets.map(p => `<button class="cm-chip coach-preset" data-q="${esc(p)}">${esc(p)}</button>`).join("")}</div>
      <div id="coachAns"></div>
    </div>`,
    "mod-drawer coach-drawer");
  const body = wrap.querySelector("#coachBody");
  const ans = wrap.querySelector("#coachAns");
  let mode = null;
  let busy = false;

  body.addEventListener("click", e => {
    const c = e.target && e.target.closest ? e.target.closest(".coach-cite") : null;
    if(c){
      closeAllDrawers();
      openSources(parseInt(c.dataset.src, 10));
    }
  });

  async function ask(question){
    if(busy) return;
    const q = String(question == null ? (body.querySelector("#coachQ") || {}).value : question).trim();
    if(!q){ ans.innerHTML = `<p class="coach-note">先写一个问题，或点上面的示例。</p>`; return; }
    busy = true;
    sfxTap();
    const local = coachAnswer(q, { log });
    ans.innerHTML = answerHTML(local, "本地检索");
    const st = mode || await aiStatus(true);
    mode = st;
    if(!st.chat){ busy = false; return; }
    ans.innerHTML = answerHTML(local, "本地检索", "正在请求 AI 增强…");
    try{
      const res = await api.coach(q, log);
      if(res.mode === "ai"){
        ans.innerHTML = answerHTML({ answer:res.answer, citations:res.citations || [], evidence:null, followUp:res.followUp, refused:false }, "AI 增强", res.rejected ? `已丢弃 ${res.rejected} 条不可信引用。` : "");
      }else if(res.mode === "guard"){
        ans.innerHTML = answerHTML(res, "本地规则 · 安全护栏");
      }else{
        ans.innerHTML = answerHTML(res, "本地检索", "AI 没有给出可用依据，已回退本地检索。");
      }
    }catch(e){
      ans.innerHTML = answerHTML(local, "本地检索", "AI 暂不可用，已回退本地检索。");
    }finally{
      busy = false;
      const usageSlot = wrap.querySelector("#coachUsage");
      if(usageSlot) usageSlot.innerHTML = aiUsageHTML(getAiStatus());
      scrollToResult(".coach-ans");
    }
  }

  wrap.querySelector("#coachAsk").onclick = () => ask();
  wrap.querySelector("#coachQ").addEventListener("keydown", e => {
    if(e.key === "Enter"){ e.preventDefault(); ask(); }
  });
  wrap.querySelectorAll(".coach-preset").forEach(b => {
    b.onclick = () => {
      const input = wrap.querySelector("#coachQ");
      if(input) input.value = b.dataset.q;
      ask(b.dataset.q);
    };
  });

  aiStatus(true).then(st => {
    mode = st;
    const slot = wrap.querySelector(".coach-head-top .ai-badge");
    if(slot) slot.outerHTML = modeBadge(st);
    const usageSlot = wrap.querySelector("#coachUsage");
    if(usageSlot) usageSlot.innerHTML = aiUsageHTML(st);
    const noteEl = wrap.querySelector("#coachMode");
    if(noteEl && st.reachable && !st.chat){
      noteEl.textContent = "本地检索已可用；AI 增强已接好接口，当前未配置模型，不会假装调用模型。";
    }
  });
}

/* ================================================================
   拍照辅助
================================================================ */
const MAX_IMAGE = 4 * 1024 * 1024;

/* v4.9：视觉失败按原因给提示，并统一回退手动选择；不吞错、不显示伪造候选 */
function visionErrorText(e){
  const code = e && e.code;
  const status = e && e.status;
  if(code === "vision_not_configured") return "未配置视觉模型 · 手动兜底（服务端提示未配置模型）。";
  if(code === "timeout" || code === "vision_timeout") return "视觉模型超时，已回退手动选择。";
  if(code === "vision_rate_limited" || status === 429) return "视觉模型请求太频繁（429），已回退手动选择。";
  if(code === "network") return "连不上服务端，已回退手动选择。";
  if(code === "vision_failed" || status >= 500){
    const msg = (e && e.message) || `视觉模型服务异常（HTTP ${status || 500}）`;
    return /已回退/.test(msg) ? msg : msg + "，已回退手动选择。";
  }
  return "视觉模型暂不可用（" + ((e && e.message) || "未知错误") + "），已回退手动选择。";
}

function itemOptions(){
  return Object.keys(ITEMS)
    .map(id => ({ id, name:ITEMS[id].name }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh"));
}

function openPhotoAssist(){
  sfxPage();
  const symptoms = symptomList();
  const opts = itemOptions();
  const state = { image:null, candidates:null, confirmed:null, advice:null, note:"", busy:false,
    itemId:opts[0] ? opts[0].id : "", symptoms:[] };

  const wrap = panel("拍照辅助（手动兜底）",
    "未配视觉模型时手动兜底：手动选货与症状；上传只在内存里处理。只给风险点与依据，不判断能不能吃。",
    `<div id="photoBody"></div>`, "mod-drawer coach-drawer photo-drawer");
  const body = wrap.querySelector("#photoBody");
  let mode = null;

  const manualHTML = () => `
    <h3 class="m-h">${icon("search")} 手动选择（兜底，始终可用）</h3>
    <p class="ph-manual-hint">候选由玩家手选，不自动下结论；选好货品与症状后再生成风险点。</p>
    <div class="ph-field">
      <label for="phItem">这是哪一件货</label>
      <select id="phItem">${opts.map(o => `<option value="${o.id}" ${o.id === state.itemId ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>
    </div>
    <div class="ph-field">
      <label>看到了哪些变化（可多选）</label>
      <div class="ph-syms">${symptoms.map(s => `<label class="ph-sym"><input type="checkbox" value="${s.id}" ${state.symptoms.indexOf(s.id) >= 0 ? "checked" : ""}><span>${esc(s.label)}</span></label>`).join("")}</div>
    </div>
    <div class="cm-actions"><button class="btn" id="phManual">${icon("spark")} 生成风险点</button></div>`;

  const adviceHTML = (advice, label) => `
    <div class="ph-out">
      <div class="coach-ans-top"><span class="m-tag">风险点</span><em>${esc(label)}</em></div>
      ${advice.archive ? `<p class="ph-arc">货品档案：<b>${esc(advice.archive.name)}</b> · ${esc(advice.archive.truthLabel)}${advice.archive.agent ? " · " + esc(advice.archive.agent) : ""}</p>` : ``}
      ${advice.risks.length ? `<ul class="ph-risks">${advice.risks.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : `<p class="coach-nosrc">没有可展开的风险点，换一个货品或症状再试。</p>`}
      <h4 class="ph-h4">建议查看的依据</h4>
      ${advice.citations.length
        ? `<div class="coach-cites">${advice.citations.map(citeHTML).join("")}</div>`
        : `<p class="coach-nosrc">这件货在本作里标注「暂无专项权威来源」；不硬套来源。</p>`}
      <p class="coach-follow"><span>追问</span>${esc(advice.followUp)}</p>
      <p class="ph-disclaimer">${esc(advice.disclaimer)}</p>
    </div>`;

  function render(){
    const vision = !!(mode && mode.vision);
    const online = !!(mode && mode.reachable);
    const badge = vision
      ? `<span class="ai-badge on"><i></i>视觉模型已配置${mode.visionModel ? " · " + esc(mode.visionModel) : ""}</span>`
      : !mode ? `<span class="ai-badge"><i></i>正在检测视觉模型…</span>`
      : `<span class="ai-badge off"><i></i>未配置视觉模型 · 手动兜底</span>`;
    const sum = vision
      ? "自动识别只给候选货品；必须由你确认是哪一件后，才生成风险点，不自动下结论。"
      : !online || !mode
        ? "当前没有视觉模型可用：未配置视觉模型 · 手动兜底，不会假装识别成功，候选由你手动选择。"
        : mode.chat
          ? "接口已接好，但未配置视觉模型 · 手动兜底：不会假装识别成功，候选由你手动选择。"
          : "接口已接好，当前未配置视觉模型 · 手动兜底：不会假装识别成功，候选由你手动选择。";
    body.innerHTML = `
      <div class="coach-head">
        <div class="coach-head-top">
          <span class="m-tag">辅助</span><b>图片 → 风险点</b>
          ${badge}
        </div>
        <p class="coach-sum">${sum}</p>
        <div id="phUsage" class="ai-usage-slot">${aiUsageHTML(getAiStatus(), { vision:true })}</div>
      </div>
      <div class="ph-upload">
        <label class="ph-file" for="phFile">${icon("camera")} 选择 / 拍摄一张图片</label>
        <input id="phFile" type="file" accept="image/jpeg,image/png,image/webp" capture="environment">
        <span class="ph-file-note">JPEG / PNG / WebP · ≤4 MB · 只在内存里处理</span>
      </div>
      ${state.image ? `<div class="ph-preview"><img src="${state.image}" alt="待辅助的图片预览"><button class="btn ghost ph-clear" id="phClear">${icon("close")} 移除图片</button></div>` : ``}
      ${vision && state.image ? `<div class="cm-actions"><button class="btn" id="phVision" ${state.busy ? "disabled" : ""}>${icon("spark")} ${state.busy ? "识别中…" : "用视觉模型识别"}</button></div>` : ``}
      ${state.note ? `<p class="cm-msg">${esc(state.note)}</p>` : ``}
      ${state.candidates ? `<div class="ph-cands">
        <h3 class="m-h">${icon("target")} 候选货品（需你确认）</h3>
        ${state.candidates.length ? state.candidates.map(c => `<label class="ph-cand">
          <input type="radio" name="phCand" value="${c.itemId}">
          <span class="ph-cand-main"><b>${esc(c.name)}</b><em>${esc(c.truthLabel || "")} · 置信度 ${Math.round((c.confidence || 0) * 100)}%</em>
          ${c.reasons && c.reasons.length ? `<small>${c.reasons.map(r => esc(r)).join("；")}</small>` : ``}</span>
        </label>`).join("") : `<p class="coach-nosrc">没有识别出可信候选。请用手动选择。</p>`}
        ${state.candidates.length ? `<div class="cm-actions"><button class="btn" id="phConfirm">${icon("check")} 确认这件货</button></div>` : ``}
      </div>` : ``}
      ${manualHTML()}
      <div id="phAdvice">${state.advice ? adviceHTML(state.advice, state.confirmed ? "已确认货品" : "手动选择") : ``}</div>
      <p class="ph-privacy">${icon("sources")} 图片只存在于当前页面内存：不上传存储、不写日志、关闭面板即丢弃。手动选择不需要任何图片。</p>`;

    const file = body.querySelector("#phFile");
    if(file) file.onchange = () => {
      const f = file.files && file.files[0];
      if(!f) return;
      if(!/^image\/(jpeg|png|webp)$/.test(f.type)){ state.note = "只支持 JPEG / PNG / WebP。"; render(); return; }
      if(f.size > MAX_IMAGE){ state.note = "图片不能超过 4 MB。"; render(); return; }
      const reader = new FileReader();
      reader.onload = () => {
        state.image = String(reader.result || "");
        state.candidates = null; state.confirmed = null; state.advice = null; state.note = "";
        render();
      };
      reader.onerror = () => { state.note = "读取图片失败，请换一张或用手动选择。"; render(); };
      reader.readAsDataURL(f);
    };
    const sel = body.querySelector("#phItem");
    if(sel) sel.onchange = () => { state.itemId = sel.value; };
    body.querySelectorAll(".ph-sym input").forEach(x => {
      x.onchange = () => {
        state.symptoms = [...body.querySelectorAll(".ph-sym input:checked")].map(y => y.value);
      };
    });
    const clear = body.querySelector("#phClear");
    if(clear) clear.onclick = () => {
      state.image = null; state.candidates = null; state.confirmed = null; state.advice = null; state.note = "";
      render();
    };
    const vis = body.querySelector("#phVision");
    if(vis) vis.onclick = async () => {
      if(!state.image || state.busy) return;
      state.busy = true; state.note = ""; render();
      try{
        const res = await api.vision(state.image);
        /* 无论服务端是否声明 requiresConfirm，都必须由玩家点选并确认后才生成风险点 */
        state.candidates = Array.isArray(res.candidates) ? res.candidates : [];
        state.confirmed = null;
        state.advice = null;
        state.note = state.candidates.length
          ? "只返回候选，需你确认是哪一件货后才生成风险点。"
          : "没有识别出可信候选，请用手动选择。";
      }catch(e){
        state.note = visionErrorText(e);
        state.candidates = null;
        state.confirmed = null;
        state.advice = null;
      }
      state.busy = false; render();
    };
    const conf = body.querySelector("#phConfirm");
    if(conf) conf.onclick = () => {
      const picked = body.querySelector('input[name="phCand"]:checked');
      if(!picked){ state.note = "先选中一件货，再生成风险点。"; render(); return; }
      state.confirmed = picked.value;
      state.itemId = picked.value;
      state.advice = photoAdvice(picked.value, []);
      state.note = "";
      sfxTap();
      render();
      scrollToResult(".ph-out");
    };
    const manual = body.querySelector("#phManual");
    if(manual) manual.onclick = () => {
      const selEl = body.querySelector("#phItem");
      state.itemId = selEl ? selEl.value : state.itemId;
      state.symptoms = [...body.querySelectorAll(".ph-sym input:checked")].map(x => x.value);
      state.advice = photoAdvice(state.itemId, state.symptoms);
      state.confirmed = null;
      sfxTap();
      render();
      scrollToResult(".ph-out");
    };
  }

  body.addEventListener("click", e => {
    const c = e.target && e.target.closest ? e.target.closest(".coach-cite") : null;
    if(c){ closeAllDrawers(); openSources(parseInt(c.dataset.src, 10)); }
  });

  render();
  aiStatus(true).then(st => { mode = st; render(); });
}

export { openCoach, openPhotoAssist };
