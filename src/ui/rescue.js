/* v4.24.0 · 30 秒复核台（?rescue=1）
   约束：
   - bootRescue() 自己渲染完整 #app，不依赖首页 DOM；
   - 不写 S / save() / wipe()，不读写任何既有 qcr_* 键；
   - 只通过 src/game/rescue.js 写 qcr_rescue_v1；Key / 照片只在内存；
   - 自定义照片 BYOK 默认 smell/soak=不确定，确认前不会出 can_eat / trim_then_eat；
   - 失败保留照片与人工标签，标「BYOK 失败 · 纯人工核对（未调用模型）」并给具体原因。 */
import { app } from "./dom.js";
import { esc } from "./dom.js";
import { itemSVG } from "./scenes.js";
import {
  RESCUE_TAGS,
  RESCUE_RISK_FLAGS,
  RESCUE_TAG_OPTIONS,
  RESCUE_RISK_OPTIONS,
  RESCUE_SMELL_OPTIONS,
  RESCUE_SOAK_OPTIONS,
  RESCUE_SOURCES,
  RESCUE_SCENARIOS,
  RESCUE_RULES,
  RESCUE_CARD_FOOTERS,
  RESCUE_SLOGAN,
  RESCUE_BOUNDARY,
  RESCUE_BYOK,
  RESCUE_PROMPT,
  buildRescueCard,
  buildRescueCardText
} from "../data/rescue.js";
import { judge, filterModelObservation } from "../game/rescue-rules.js";
import { loadRescue, saveRescue, defaultRescueState } from "../game/rescue.js";

const MAX_PHOTO = 4 * 1024 * 1024;
const SCENARIO_MAP = new Map(RESCUE_SCENARIOS.map(s => [s.id, s]));
const RESCUE_ART_ITEM = { white_chocolate:"chocolate", woodear:"woodear", bruised_apple:"apple1" };

function scenarioById(id){
  return SCENARIO_MAP.get(id) || RESCUE_SCENARIOS[0];
}

function sourceLabel(key){
  return RESCUE_SOURCES[key] || RESCUE_SOURCES.preset;
}

function initialMemState(){
  const saved = loadRescue();
  const hasScenario = SCENARIO_MAP.has(saved.scenarioId);
  const base = hasScenario ? scenarioById(saved.scenarioId) : RESCUE_SCENARIOS[0];
  const preserveProgress = hasScenario;
  return {
    scenarioId: base.id,
    observation: preserveProgress && saved.observation ? saved.observation : base.observation,
    tags: preserveProgress && Array.isArray(saved.tags) && saved.tags.length ? saved.tags.slice() : base.tags.slice(),
    risk_flags: preserveProgress && Array.isArray(saved.risk_flags) ? saved.risk_flags.slice() : base.risk_flags.slice(),
    smell: preserveProgress ? saved.smell : base.smell,
    soak: preserveProgress ? saved.soak : base.soak,
    note: base.note,
    source: preserveProgress ? (saved.source || "preset") : "preset",
    byokBaseUrl: (saved.byok && saved.byok.baseUrl) || RESCUE_BYOK.defaultBaseUrl,
    byokModel: (saved.byok && saved.byok.model) || RESCUE_BYOK.defaultModel,
    apiKey: "",
    photoDataUrl: "",
    photoName: "",
    byokStatus: "",
    lastCard: null,
    lastResult: null,
    loading: false
  };
}

function cardHTML(card, opts = {}){
  if(!card) return "";
  const print = !!opts.print;
  return `<article class="rs-card rs-card-${esc(card.outcome)}"${print ? ' aria-label="可打印处置卡"' : ""}>
    <div class="rs-card-top">
      <span class="rs-card-kicker">${print ? "30 秒复核 · 处置卡" : "规则判定结果"}</span>
      <strong class="rs-card-label">${esc(card.label)}</strong>
    </div>
    <h2 class="rs-card-big">${esc(card.big)}</h2>
    <p class="rs-card-scenario">${esc(card.scenarioTitle)} · 观察摘要：${esc(card.observation)}</p>
    <ol class="rs-card-actions rs-card-actions-plain">${card.actions.map(a => `<li>${esc(a)}</li>`).join("")}</ol>
    <div class="rs-card-rule">
      <b>${esc(card.ruleCode)} · ${esc(card.ruleName)}</b>
      <p>${esc(card.basis)}</p>
    </div>
    <p class="rs-card-slogan">${esc(card.slogan)}</p>
    <div class="rs-card-foot">${card.footerLines.map(l => `<p>${esc(l)}</p>`).join("")}</div>
    <p class="rs-card-source">来源：${esc(card.source)}</p>
    ${print ? "" : `<div class="rs-card-btns no-print">
      <button class="rs-btn ghost" id="rescueCopy" type="button">复制卡片文字</button>
      <button class="rs-btn ghost" id="rescuePrint" type="button">打印卡片</button>
      <button class="rs-btn" id="rescueAgain" type="button">再复核</button>
    </div>`}
  </article>`;
}

function makeCard(state){
  const result = judge({
    tags: state.tags,
    risk_flags: state.risk_flags,
    smell: state.smell,
    soak: state.soak
  });
  state.lastResult = result;
  const card = buildRescueCard({
    outcome: result.outcome,
    ruleCode: result.ruleCode,
    ruleName: result.ruleName,
    scenario: state.scenarioId === "custom" ? null : scenarioById(state.scenarioId),
    observation: state.observation,
    source: sourceLabel(state.source)
  });
  if(state.scenarioId === "custom"){
    card.scenarioTitle = "自定义照片";
  }
  state.lastCard = card;
  return card;
}

function persist(state){
  saveRescue({
    scenarioId: state.scenarioId === "custom" ? "white_chocolate" : state.scenarioId,
    observation: state.observation,
    tags: state.tags,
    risk_flags: state.risk_flags,
    smell: state.smell,
    soak: state.soak,
    source: state.source,
    byok: { baseUrl: state.byokBaseUrl, model: state.byokModel },
    lastCard: state.lastResult ? {
      outcome: state.lastResult.outcome,
      ruleCode: state.lastResult.ruleCode,
      ruleName: state.lastResult.ruleName
    } : null
  });
}

function checksHTML(tagState){
  return RESCUE_TAG_OPTIONS.map(t => {
    const on = tagState.includes(t.id);
    return `<label class="rs-check"><input type="checkbox" data-rs-tag="${esc(t.id)}"${on ? " checked" : ""}><span>${esc(t.label)}</span></label>`;
  }).join("");
}

function riskHTML(riskState){
  return RESCUE_RISK_OPTIONS.map(r => {
    const on = riskState.includes(r.id);
    return `<label class="rs-check"><input type="checkbox" data-rs-risk="${esc(r.id)}"${on ? " checked" : ""}><span>${esc(r.label)}</span></label>`;
  }).join("");
}

function radiosHTML(name, options, value){
  return options.map(v => `<label class="rs-radio"><input type="radio" name="${esc(name)}" value="${esc(v)}"${value === v ? " checked" : ""}><span>${esc(v)}</span></label>`).join("");
}

function scenarioButtonsHTML(currentId){
  return RESCUE_SCENARIOS.map(s => `<button class="rs-scene${s.id === currentId ? " is-active" : ""}" type="button" data-rs-scenario="${esc(s.id)}" aria-pressed="${s.id === currentId ? "true" : "false"}">
    <span class="rs-scene-art">${RESCUE_ART_ITEM[s.id] ? itemSVG(RESCUE_ART_ITEM[s.id], { label:s.title }) : s.svg}</span>
    <span class="rs-scene-title">${esc(s.title)}</span>
    <span class="rs-scene-question">${esc(s.question)}</span>
  </button>`).join("");
}

function byokHTML(state){
  const examples = RESCUE_BYOK.examples.map(e => `<li>${esc(e.name)} <code>${esc(e.url)}</code>（${esc(e.note)}）</li>`).join("");
  return `<section class="rs-panel rs-byok-panel no-print" aria-label="BYOK 可选实验">
    <details class="rs-byok-details">
      <summary>${esc(RESCUE_BYOK.title)}</summary>
      <div class="rs-byok-body">
        <p class="rs-byok-intro">默认收起；不填 Key 也能完成全部本地复核。Key、照片只存在于当前页面内存，不写 localStorage / sessionStorage，关闭或刷新即丢弃。</p>
        <div class="rs-byok-grid">
          <label>Base URL<input id="rsBaseUrl" type="url" autocomplete="off" spellcheck="false" value="${esc(state.byokBaseUrl)}"></label>
          <label>模型<input id="rsModel" type="text" autocomplete="off" spellcheck="false" value="${esc(state.byokModel)}"></label>
          <label>API Key（仅内存）<input id="rsKey" type="password" autocomplete="off" spellcheck="false" placeholder="只保存在当前页面内存" value="${esc(state.apiKey)}"></label>
        </div>
        <div class="rs-examples">
          <p>Base URL 示例（各平台模型名以你自己控制台开通的为准，仅支持图像输入模型）：</p>
          <ul>${examples}</ul>
        </div>
        <p class="rs-note-muted">${esc(RESCUE_BYOK.note)}</p>
        <div class="rs-photo-row">
          <label class="rs-file-label">自定义照片（只在内存，不写存储）
            <input id="rsPhoto" type="file" accept="image/jpeg,image/png,image/webp">
          </label>
          ${state.photoDataUrl ? `<img class="rs-photo-preview" src="${esc(state.photoDataUrl)}" alt="自定义照片预览（仅在当前页面内存）">` : ""}
        </div>
        <div class="rs-actions-row">
          <button class="rs-btn" id="rsByokRun" type="button"${state.loading ? " disabled" : ""}>${state.loading ? "正在请求模型…" : "用模型观察"}</button>
          <p class="rs-byok-status" id="rsByokStatus" role="status" aria-live="polite">${esc(state.byokStatus || "模型只做观察；气味与久泡始终由你人工单选。")}</p>
        </div>
        <p class="rs-note-muted">模型只返回 observation / tags / risk_flags，并严格过滤到允许枚举；不采纳模型的任何「能不能吃」结论。自定义图片初始气味与久泡均为「不确定」，在你人工确认前不会给出可以吃或削掉再吃。</p>
      </div>
    </details>
  </section>`;
}

function pageHTML(state, card){
  const scenario = state.scenarioId === "custom" ? null : scenarioById(state.scenarioId);
  const note = state.note ? `<p class="rs-note">旁注：${esc(state.note)}</p>` : "";
  const customHint = state.scenarioId === "custom" ? `<p class="rs-note">自定义照片：气味与久泡默认为「不确定」，请人工确认后再重新判定。</p>` : "";
  const preview = state.photoDataUrl ? `<span class="rs-source">已载入照片（仅内存）</span>` : "";
  const base = location.pathname || "/";
  return `<div class="rs-page">
    <header class="rs-top no-print">
      <div class="rs-top-in">
        <button class="rs-back" id="rescueHome" type="button">← 返回首页</button>
        <div class="rs-title">
          <p class="rs-kicker">30 秒复核台 · 独立演示</p>
          <h1>别扔错，也别吃错</h1>
          <p class="rs-sub">AI 只做观察，规则来判定 · 本地默认零 Key、加载后断网可跑</p>
        </div>
        <span class="rs-badge">本地演示 · 预置 AI 观察文本，未调用大模型</span>
      </div>
    </header>
    <main class="rs-wrap">
      <section class="rs-scenarios" aria-label="选择复核场景">
        ${scenarioButtonsHTML(state.scenarioId)}
      </section>
      <div class="rs-work">
        <section class="rs-panel rs-observation" aria-label="观察与人工确认">
          <div class="rs-panel-head">
            <h2>① 观察</h2>
            <span class="rs-source" id="rescueSource">${esc(sourceLabel(state.source))}</span>
          </div>
          <p class="rs-obs-text" id="rescueObservation">${esc(state.observation)}</p>
          ${note}${customHint}
          <fieldset class="rs-fieldset">
            <legend class="rs-legend">视觉标签（可人工修改后点「重新判定」）</legend>
            <div class="rs-checks" id="rescueTags">${checksHTML(state.tags)}</div>
          </fieldset>
          <fieldset class="rs-fieldset">
            <legend class="rs-legend">可见风险信号（如绒毛状霉斑）</legend>
            <div class="rs-checks" id="rescueRisk">${riskHTML(state.risk_flags)}</div>
          </fieldset>
          <div class="rs-manual-grid">
            <fieldset class="rs-fieldset rs-radio-group">
              <legend class="rs-legend">气味（人工单选，不能由模型代替）</legend>
              <div class="rs-radio-row">${radiosHTML("rsSmell", RESCUE_SMELL_OPTIONS, state.smell)}</div>
            </fieldset>
            <fieldset class="rs-fieldset rs-radio-group">
              <legend class="rs-legend">是否久泡（人工单选）</legend>
              <div class="rs-radio-row">${radiosHTML("rsSoak", RESCUE_SOAK_OPTIONS, state.soak)}</div>
            </fieldset>
          </div>
          <div class="rs-actions-row">
            <button class="rs-btn" id="rescueRejudge" type="button">重新判定</button>
            <span class="rs-hint">气味和久泡请按你的实际检查选择；拿不准就选「不确定」。${state.photoDataUrl ? preview : ""}</span>
          </div>
        </section>
        <section class="rs-panel rs-result-panel" aria-label="规则判定结果">
          <div class="rs-panel-head">
            <h2>② 规则判定</h2>
            <span class="rs-live" id="rescueLive" aria-live="polite"></span>
          </div>
          <div id="rescueResult">${cardHTML(card)}</div>
        </section>
      </div>
      ${byokHTML(state)}
      <section class="rs-extra">
        <h2>继续看 / 继续学</h2>
        <div class="rs-links">
          <a href="${esc(base)}">进入完整七日经营 →</a>
          <a href="${esc(base)}?lesson=1">进入校园课堂 →</a>
          <a href="${esc(base)}?lesson=result">查看教师端报告 →</a>
          <a href="${esc(base)}?family=1">领取家庭带回家卡 →</a>
        </div>
        <p class="rs-measured">线下小测实录：已开展 2 场 × 15 人（共 30 人次）面对面小测与讲解（已留存现场照片记录，未采集前后测分数，不作分数提升推断）。</p>
      </section>
    </main>
    <footer class="rs-footer no-print">
      <p>${esc(RESCUE_BOUNDARY)}</p>
    </footer>
    <section id="rescuePrintSheet" class="rescue-print-sheet" aria-hidden="true">${cardHTML(card, { print:true })}</section>
  </div>`;
}

function bootRescue(){
  const nq = new URLSearchParams(location.search);
  if(nq.get("rescue") !== "1") return false;
  document.title = "七日菜店 · 30 秒复核台";
  const state = initialMemState();
  let card = makeCard(state);
  persist(state);

  function applyScenario(id){
    const s = scenarioById(id);
    state.scenarioId = s.id;
    state.observation = s.observation;
    state.tags = s.tags.slice();
    state.risk_flags = s.risk_flags.slice();
    state.smell = s.smell;
    state.soak = s.soak;
    state.note = s.note;
    state.source = "preset";
    state.photoDataUrl = "";
    state.photoName = "";
    state.byokStatus = "";
    state.loading = false;
    state.lastResult = null;
    card = makeCard(state);
    persist(state);
    render();
    const live = app.querySelector("#rescueLive");
    if(live) live.textContent = `已切换到「${s.title}」场景`;
  }

  function markManual(){
    if(state.scenarioId === "custom" && state.source === "byokFail") return;
    state.source = "manual";
  }

  function applyCustomPhoto(file){
    if(!file) return;
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)){
      state.byokStatus = "只支持 JPEG / PNG / WebP 图片。";
      updateStatus();
      return;
    }
    if(file.size > MAX_PHOTO){
      state.byokStatus = "图片不能超过 4 MB。";
      updateStatus();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.scenarioId = "custom";
      state.observation = "等待模型观察，或直接人工核对并选择标签。";
      state.tags = [];
      state.risk_flags = [];
      state.smell = "不确定";
      state.soak = "不确定";
      state.note = "";
      state.photoDataUrl = String(reader.result || "");
      state.photoName = file.name || "自定义照片";
      state.source = "manual";
      state.byokStatus = "照片已载入（只在当前页面内存）。请填写 Key 后点「用模型观察」，或直接人工核对。";
      state.lastResult = null;
      card = makeCard(state);
      persist(state);
      render();
    };
    reader.onerror = () => {
      state.byokStatus = "读取图片失败，请换一张或直接人工核对。";
      updateStatus();
    };
    reader.readAsDataURL(file);
  }

  function updateStatus(){
    const el = app.querySelector("#rsByokStatus");
    if(el) el.textContent = state.byokStatus;
    const btn = app.querySelector("#rsByokRun");
    if(btn){ btn.disabled = !!state.loading; btn.textContent = state.loading ? "正在请求模型…" : "用模型观察"; }
  }

  async function runByok(){
    if(state.loading) return;
    if(!state.photoDataUrl){
      state.byokStatus = "请先选择一张自定义照片（只在内存）。";
      updateStatus();
      return;
    }
    if(!state.apiKey.trim()){
      state.byokStatus = "请填写 API Key（只保存在当前页面内存，不会写入存储）。";
      updateStatus();
      return;
    }
    const baseUrl = state.byokBaseUrl.trim().replace(/\/+$/, "");
    const model = state.byokModel.trim();
    if(!/^https?:\/\//i.test(baseUrl)){
      state.byokStatus = "Base URL 需要以 http:// 或 https:// 开头。";
      updateStatus();
      return;
    }
    if(!model){
      state.byokStatus = "请填写模型名。";
      updateStatus();
      return;
    }
    state.loading = true;
    state.byokStatus = "正在请求模型（最多 20 秒）…";
    updateStatus();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RESCUE_BYOK.timeoutMs);
    let failure = "";
    try{
      const res = await fetch(baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + state.apiKey.trim()
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          messages: [
            { role: "system", content: "你只做观察，不做食品安全结论。" },
            {
              role: "user",
              content: [
                { type: "text", text: RESCUE_PROMPT },
                { type: "image_url", image_url: { url: state.photoDataUrl } }
              ]
            }
          ]
        }),
        signal: controller.signal
      });
      if(!res.ok){
        throw new Error(`HTTP ${res.status}${res.status === 401 ? "（Key 无效或无权限）" : res.status === 429 ? "（触发限流）" : ""}`);
      }
      let data;
      try{ data = await res.json(); }catch(e){ throw new Error("响应不是 JSON"); }
      const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      const text = typeof content === "string" ? content : Array.isArray(content) ? content.map(x => x && x.text || "").join("") : "";
      let parsed;
      try{
        const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
        parsed = JSON.parse(cleaned);
      }catch(e){
        throw new Error("模型返回不是严格 JSON");
      }
      if(!parsed || typeof parsed !== "object" || typeof parsed.observation !== "string" || !parsed.observation.trim()){
        throw new Error("模型返回缺少 observation 字段");
      }
      const filtered = filterModelObservation(parsed);
      state.observation = filtered.observation;
      state.tags = filtered.tags;
      state.risk_flags = filtered.risk_flags;
      state.smell = "不确定";
      state.soak = "不确定";
      state.source = "byokOk";
      state.byokStatus = "已获取模型观察并过滤标签；气味与久泡已重置为「不确定」，请人工确认后再点「重新判定」。";
      state.lastResult = null;
      card = makeCard(state);
      persist(state);
    }catch(e){
      const msg = e && e.name === "AbortError"
        ? "20 秒超时，已中止请求"
        : /Failed to fetch|NetworkError|Load failed/i.test(String(e && e.message || ""))
          ? "网络失败或被浏览器 CORS 拦截"
          : String((e && e.message) || e || "未知错误");
      failure = msg;
      state.source = "byokFail";
      state.byokStatus = `纯人工核对（未调用模型）：${msg}。已保留照片与人工标签，可继续手动核对。`;
      card = makeCard(state);
      persist(state);
    }finally{
      clearTimeout(timer);
      state.loading = false;
      if(failure){
        render();
        const s = app.querySelector("#rsByokStatus");
        if(s) s.textContent = state.byokStatus;
      }else{
        render();
      }
    }
  }

  function copyCard(){
    const text = buildRescueCardText(state.lastCard);
    window.__lastRescueCopy = text;
    const live = app.querySelector("#rescueLive");
    const done = () => { if(live) live.textContent = "已复制卡片文字（不含 API Key 与照片）。"; };
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
      }else{
        fallbackCopy(text, done);
      }
    }catch(e){ fallbackCopy(text, done); }
  }

  function fallbackCopy(text, done){
    try{
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }catch(e){}
    done();
  }

  function render(){
    app.innerHTML = pageHTML(state, card);
    bind();
  }

  function bind(){
    const home = app.querySelector("#rescueHome");
    if(home) home.onclick = () => { location.href = (location.pathname || "/"); };
    app.querySelectorAll("[data-rs-scenario]").forEach(b => {
      b.onclick = () => applyScenario(b.getAttribute("data-rs-scenario"));
    });
    app.querySelectorAll("[data-rs-tag]").forEach(cb => {
      cb.onchange = () => {
        const id = cb.getAttribute("data-rs-tag");
        state.tags = state.tags.filter(x => x !== id);
        if(cb.checked) state.tags.push(id);
        state.tags = state.tags.filter(x => RESCUE_TAGS.includes(x));
        markManual();
        persist(state);
        const src = app.querySelector("#rescueSource");
        if(src) src.textContent = sourceLabel(state.source);
        const live = app.querySelector("#rescueLive");
        if(live) live.textContent = "已修改标签，请点「重新判定」。";
      };
    });
    app.querySelectorAll("[data-rs-risk]").forEach(cb => {
      cb.onchange = () => {
        const id = cb.getAttribute("data-rs-risk");
        state.risk_flags = state.risk_flags.filter(x => x !== id);
        if(cb.checked) state.risk_flags.push(id);
        state.risk_flags = state.risk_flags.filter(x => RESCUE_RISK_FLAGS.includes(x));
        markManual();
        persist(state);
        const src = app.querySelector("#rescueSource");
        if(src) src.textContent = sourceLabel(state.source);
        const live = app.querySelector("#rescueLive");
        if(live) live.textContent = "已修改风险标记，请点「重新判定」。";
      };
    });
    app.querySelectorAll('input[name="rsSmell"]').forEach(r => {
      r.onchange = () => {
        if(r.checked){ state.smell = r.value; markManual(); persist(state); }
        const src = app.querySelector("#rescueSource");
        if(src) src.textContent = sourceLabel(state.source);
        const live = app.querySelector("#rescueLive");
        if(live) live.textContent = "已修改气味，请点「重新判定」。";
      };
    });
    app.querySelectorAll('input[name="rsSoak"]').forEach(r => {
      r.onchange = () => {
        if(r.checked){ state.soak = r.value; markManual(); persist(state); }
        const src = app.querySelector("#rescueSource");
        if(src) src.textContent = sourceLabel(state.source);
        const live = app.querySelector("#rescueLive");
        if(live) live.textContent = "已修改久泡选项，请点「重新判定」。";
      };
    });
    const rejudge = app.querySelector("#rescueRejudge");
    if(rejudge) rejudge.onclick = () => {
      card = makeCard(state);
      persist(state);
      const result = app.querySelector("#rescueResult");
      if(result) result.innerHTML = cardHTML(card);
      const sheet = app.querySelector("#rescuePrintSheet");
      if(sheet) sheet.innerHTML = cardHTML(card, { print:true });
      const src = app.querySelector("#rescueSource");
      if(src) src.textContent = sourceLabel(state.source);
      const live = app.querySelector("#rescueLive");
      if(live) live.textContent = `已重新判定：${card.label}（${card.ruleCode}）`;
      bindCardButtons();
    };
    bindCardButtons();
    const baseUrl = app.querySelector("#rsBaseUrl");
    if(baseUrl) baseUrl.oninput = () => { state.byokBaseUrl = baseUrl.value; persist(state); };
    const model = app.querySelector("#rsModel");
    if(model) model.oninput = () => { state.byokModel = model.value; persist(state); };
    const key = app.querySelector("#rsKey");
    if(key) key.oninput = () => { state.apiKey = key.value; };
    const photo = app.querySelector("#rsPhoto");
    if(photo) photo.onchange = () => { const f = photo.files && photo.files[0]; if(f) applyCustomPhoto(f); };
    const run = app.querySelector("#rsByokRun");
    if(run) run.onclick = () => { runByok(); };
  }

  function bindCardButtons(){
    const copy = app.querySelector("#rescueCopy");
    if(copy) copy.onclick = copyCard;
    const print = app.querySelector("#rescuePrint");
    if(print) print.onclick = () => { window.print(); };
    const again = app.querySelector("#rescueAgain");
    if(again) again.onclick = () => {
      if(state.scenarioId === "custom"){
        state.observation = "等待模型观察，或直接人工核对并选择标签。";
        state.tags = [];
        state.risk_flags = [];
        state.smell = "不确定";
        state.soak = "不确定";
        state.source = "manual";
        state.byokStatus = "";
      }else{
        const s = scenarioById(state.scenarioId);
        state.observation = s.observation;
        state.tags = s.tags.slice();
        state.risk_flags = s.risk_flags.slice();
        state.smell = s.smell;
        state.soak = s.soak;
        state.note = s.note;
        state.source = "preset";
      }
      state.lastResult = null;
      state.lastCard = null;
      card = makeCard(state);
      persist(state);
      render();
      const live = app.querySelector("#rescueLive");
      if(live) live.textContent = "已重置为当前场景的初始复核状态。";
    };
  }

  window.__qcrRescue = {
    getState: () => ({ scenarioId: state.scenarioId, tags: state.tags.slice(), risk_flags: state.risk_flags.slice(), smell: state.smell, soak: state.soak, source: state.source }),
    getCard: () => state.lastCard,
    getCopyText: () => buildRescueCardText(state.lastCard)
  };
  render();
  return true;
}

export { bootRescue };
