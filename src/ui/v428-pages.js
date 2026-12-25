/* v4.28 A 批 · 10 个独立页
   成就墙 / 结局图鉴 / 致命结局特页 / 规则手册 / 专项训练 / 诊断教练 /
   科普依据 / 病害档案（含详情）/ 决策日志 / 市场行情
   约定：只做展示与本机轻交互，不改判定 / 结算 / 存档键与数值。 */
import { VERSION } from "../config.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { ACH_HINT, RULES_DAILY, SEASONS, SEASON_EVENTS } from "../data/copy.js";
import { ENDINGS } from "../data/endings.js";
import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { SOURCES } from "../data/sources.js";
import { achProgress, achState } from "../game/achievements.js";
import { coachAnswer, diagnose } from "../game/coach.js";
import { currentLog, logLoss, logMeta, logPayload, logToText } from "../game/log.js";
import { priceSeries, todayChange } from "../game/market.js";
import { radar, radarHighlights } from "../game/radar.js";
import { dossier, filterSoldMistakes, gallery, hist, threatTotal } from "../game/progress.js";
import { radarSVG } from "./radar.js";
import { buildReview } from "../game/review.js";
import { actionLabel } from "../game/rules.js";
import { newGame, readSave, save, wipe } from "../game/session.js";
import { S, setS } from "../game/state.js";
import { buildQuiz, CATEGORIES, correctAction, explain, poolFor, recordAnswer, statOf } from "../game/training.js";
import { V410 } from "../game/v410.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers } from "./drawers.js";
import { downloadData, esc } from "./dom.js";
import { icon } from "./icons.js";
import { route } from "./router.js";
import { itemSVG, itemIdByName } from "./scenes.js";

const TRUTH_TAG = { safe:"安全", borderline:"临界", microbe:"微生物", toxin:"毒素", lethal:"致命" };
const TRUTH_MEAN = {
  safe:"状态正常，来源可靠、储存得当、无腐败或毒素迹象，正常流通即可。",
  borderline:"不是「坏了一半」，是「正在变坏的路上」——时间与温度会放大风险。",
  microbe:"细菌或霉菌已经在里面繁殖了，充分加热通常能杀灭活菌（但要留意有没有产耐热毒素）。",
  toxin:"毒素已经渗进去了，加热不能去除；削掉表面或煮沸都不保险。",
  lethal:"碰上了可能出大事：没有特效解毒药，卖出 / 加工 = 健康崩盘，直接丢弃。"
};
const SAFE_ADVICE = {
  safe:"正常流通；看着难看 ≠ 不能卖，误扔反而损利润与信任。",
  borderline:"当天处理掉，别留到明天；拿不准就送检或直接丢弃。",
  microbe:"充分加热可灭活；直接卖风险高，不确定就丢弃。",
  toxin:"不进餐桌：丢弃或前四天退货，加工 / 出售都救不回来。",
  lethal:"整批销毁，绝不降价、不卖、不加工；这类风险不靠概率，只讲后果。"
};

function ctxState(){ return S || readSave() || null; }
function truthTag(t){ return TRUTH_TAG[t] || "风险"; }
function firstLine(s){ return String(s || "").split("\n")[0]; }
function pToast(wrap, text){
  if(!wrap) return;
  const old = wrap.querySelector(".p-toast");
  if(old) old.remove();
  const t = document.createElement("div");
  t.className = "p-toast";
  t.setAttribute("role", "status");
  t.setAttribute("aria-live", "polite");
  t.textContent = text;
  wrap.appendChild(t);
  setTimeout(() => { if(t.parentNode) t.remove(); }, 2200);
}

/* ================================================================
   通用整页外壳
================================================================ */
function openPage(opts){
  closeAllDrawers();
  sfxPage();
  const wrap = document.createElement("div");
  wrap.className = "p-page " + (opts.cls || "");
  wrap.id = opts.id || "pageGeneric";
  wrap.dataset.page = opts.page || "";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-label", opts.aria || opts.title || "页面");
  const stamp = opts.stamp ? `<div class="p-stamp ${opts.stampCls || ""}">${opts.stamp}</div>` : "";

  wrap.innerHTML = `
    <header class="p-top">
      <div class="p-top-left">
        <button class="p-back" id="pBack" type="button"><span aria-hidden="true">←</span> 返回店铺</button>
        <span class="p-kicker-pill">${esc(opts.kicker || "")}</span>
      </div>
      <div class="p-top-right">
        <span class="p-ver">${esc(VERSION)}</span>
        <button class="p-top-btn" id="pRule" type="button">规则手册</button>
        <button class="p-top-btn" id="pMenu" type="button">菜单</button>
      </div>
    </header>
    ${opts.head === null ? "" : `<div class="p-head">
      <div class="p-head-main">
        <h1>${esc(opts.title || "")}</h1>
        ${opts.sub ? `<p class="p-sub">${opts.sub}</p>` : ""}
      </div>
      ${stamp}
    </div>`}
    <main class="p-body">${opts.body || ""}</main>
    <footer class="p-foot">${opts.foot || "本作品为科普演示，不构成医疗或经营建议 · 数据保存在本机浏览器"}</footer>`;
  document.body.appendChild(wrap);
  bindPageShell(wrap, typeof opts.back === "function" ? opts.back : () => closeAllDrawers());
  return wrap;
}
function bindPageShell(wrap, backFn){
  const back = wrap.querySelector("#pBack");
  if(back) back.onclick = () => { sfxTap(); backFn(); };
  const rule = wrap.querySelector("#pRule");
  if(rule) rule.onclick = () => { sfxTap(); openRulebookPage(); };
  const menu = wrap.querySelector("#pMenu");
  if(menu) menu.onclick = async () => {
    sfxTap();
    closeAllDrawers();
    const { openOverview } = await import("./home.js");
    const c = ctxState();
    openOverview((c && c.season) || "autumn");
  };
  if(back){
    back.classList.add("prog-focus");
    back.focus({ preventScroll:true });
    back.addEventListener("keydown", () => back.classList.remove("prog-focus"), { once:true });
  }
}

/* ================================================================
   1. 成就墙
================================================================ */
const ACH_ICON = {
  first_test:"search", lethal_saved:"target", instinct_clear:"spark", no_waste:"leaf",
  full_dossier:"petri", four_seasons:"calendar", lethal_triple:"flask", endings_all:"gallery",
  rookie_death:"clock", season_runner:"trophy", season_survive:"compass", regular_friend:"news",
  lethal_warned:"book"
};
function achCardHTML(a, st){
  const got = !!(st[a.id] && st[a.id].unlocked);
  const onlyHiddenTitle = a.id === "lethal_warned";
  const title = (got || !onlyHiddenTitle) ? a.title : "？？？";
  const hint = got ? a.desc : (ACH_HINT[a.id] || "继续游玩来解锁");
  return `<article class="pg-ach-card ${got ? "lit" : "lock"}${a.secret ? " secret" : ""}" data-tier="${esc(a.tier)}" data-ach="${esc(a.id)}">
    <span class="pg-ach-ic" aria-hidden="true">${icon(ACH_ICON[a.id] || "trophy")}</span>
    <div class="pg-ach-main">
      <div class="pg-ach-top">
        <span class="pg-tier">${esc(a.tier)}</span>
        <span class="pg-state">${got ? "已点亮" : "未解锁"}</span>
      </div>
      <h3>${esc(title)}</h3>
      <p>${esc(hint)}</p>
    </div>
  </article>`;
}
const ACH_VIEW_ORDER = [
  "first_test","lethal_saved","instinct_clear","no_waste","full_dossier",
  "four_seasons","lethal_triple","endings_all","rookie_death","season_runner",
  "season_survive","regular_friend","lethal_warned"
];
function achOrdered(){
  return ACHIEVEMENTS.slice().sort((a, b) => {
    const ia = ACH_VIEW_ORDER.indexOf(a.id), ib = ACH_VIEW_ORDER.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}
function openAchievementsPage(tier){
  const st = achState();
  const gotN = ACHIEVEMENTS.filter(a => st[a.id] && st[a.id].unlocked).length;
  let cur = tier || "all";
  const cnt = t => t === "all" ? ACHIEVEMENTS.length : ACHIEVEMENTS.filter(a => a.tier === t).length;
  const tabs = [["all","全部"],["行为","行为"],["收集","收集"],["隐藏","隐藏"]]
    .map(([k, label]) => `<button class="pg-tab${cur === k ? " on" : ""}" type="button" data-tier="${k}">${label} ${cnt(k)}</button>`).join("");
  const hiddenLeft = ACHIEVEMENTS.filter(a => a.secret && !(st[a.id] && st[a.id].unlocked));
  const warned = ACHIEVEMENTS.find(a => a.id === "lethal_warned");
  const warnedLocked = !!(warned && !(st.lethal_warned && st.lethal_warned.unlocked));
  const banner = hiddenLeft.length
    ? (warnedLocked
      ? `还有 <b>1</b> 枚隐藏成就等你发现：${esc(warned.title.replace(" ⚠", ""))}——提示：多翻翻规则手册`
      : `还有 <b>${hiddenLeft.length}</b> 枚隐藏成就等你发现：先继续经营，某些选择会自己找上门`)
    : `13 枚成就全部点亮。失败教训本身也会发光。`;
  const wrap = openPage({
    id:"pageAchievements",
    page:"achievements",
    kicker:"成就墙 · 13 枚行为勋章",
    title:"你走过的弯路，都算数",
    sub:`一共 ${ACHIEVEMENTS.length} 枚成就：行为类 ${cnt("行为")} 枚、收集类 ${cnt("收集")} 枚、隐藏类 ${cnt("隐藏")} 枚。失败教训本身也会发光。`,
    stamp:`已解锁<br><b>${gotN} / ${ACHIEVEMENTS.length}</b>`,
    stampCls:"green",
    body:`
      <div class="pg-toolbar">
        <div class="pg-tabs" role="tablist" aria-label="成就分类">${tabs}</div>
        <span class="pg-toolbar-note">点亮条件全部来自真实游玩行为，不可购买</span>
      </div>
      <div class="pg-ach-grid" id="achGrid"></div>
      <div class="pg-dark-banner" id="achBanner">${banner}</div>`
  });
  const grid = wrap.querySelector("#achGrid");
  const draw = () => {
    const all = achOrdered();
    const list = cur === "all"
      ? all.filter(a => a.id !== "lethal_warned")
      : all.filter(a => a.tier === cur);
    grid.innerHTML = list.map(a => achCardHTML(a, st)).join("");
    wrap.querySelectorAll(".pg-tab").forEach(b => b.classList.toggle("on", b.dataset.tier === cur));
  };
  wrap.querySelectorAll(".pg-tab").forEach(b => b.onclick = () => { sfxTap(); cur = b.dataset.tier; draw(); });
  draw();
}

/* ================================================================
   2. 结局图鉴独立页 + 结局详情
================================================================ */
const END_HINT = {
  health:"健康归零（常见于全卖、隔夜事故与致命货）",
  profit:"利润归零，账上撑不到第八天",
  trust:"信任归零，店里没人再来",
  inspect_close:"信任低于 50 时被抽检，且上一日有错误售出",
  master:"零事故、零误扔，健康 ≥65、利润 ≥45、信任 ≥75",
  s:"健康 ≥55、利润 ≥25、信任 ≥65，并验出面粉问题",
  nowaste:"零事故、零误扔，且利润 ≥35",
  instinct:"七天不买情报，健康 ≥40、利润 ≥25",
  loyalty:"信任 ≥85、健康 ≥45",
  a:"健康 ≥50、利润 ≥20、信任 ≥55",
  b:"健康 ≥40、利润 ≥10、信任 ≥45",
  c:"撑到第七天，但指标不足",
  lethal:"把致命档卖出去或加工出售"
};
function openEndingsPage(){
  const g = gallery(), keys = Object.keys(ENDINGS);
  const gotN = keys.filter(k => g[k]).length;
  const cards = keys.map(k => {
    const e = ENDINGS[k], got = !!g[k];
    const label = k === "lethal" ? "特殊" : e.bad ? "失败" : e.secret ? "隐藏" : "评级";
    const labelText = k === "master" ? "隐藏 · 评级最高" : label;
    const hint = END_HINT[k] || "继续经营来解锁";
    return `<button class="pg-end-card ${got ? "lit" : "lock"}${e.secret ? " secret" : ""}${k === "lethal" ? " lethal" : ""}" type="button" data-ending-id="${k}">
      <div class="pg-end-top">
        <span class="pg-grade">${esc(e.grade)}</span>
        <span class="pg-end-label">${esc(labelText)}</span>
      </div>
      <h3>${esc(e.title)}</h3>
      <p>${got ? esc(firstLine(e.text)) : `解锁条件提示：${esc(hint)}`}</p>
      <span class="pg-end-go">${got ? (k === "lethal" ? "查看特殊结局页 →" : "点开看当时怎么走到的 →") : "未点亮 · 再看一眼提示"}</span>
    </button>`;
  }).join("");
  const wrap = openPage({
    id:"pageEndings",
    page:"endings",
    kicker:"结局图鉴 · 13 种人生",
    title:"13 种结局图鉴",
    sub:"四种失败、八种评级与隐藏结局，外加一份最不想拿到的「那口没救回来的」。点开任意一张看当时怎么走到。",
    stamp:`已点亮<br><b>${gotN} / ${keys.length}</b>`,
    stampCls:"red",
    body:`
      <div class="pg-end-grid" id="endGrid">${cards}<div class="pg-dark-banner pg-tip-banner"><b>聪明提示</b><p>「凭直觉活下来」和「零浪费的账本」往往互相冲突——靠运气省下的情报费，迟早要在别处交学费。</p></div></div>`
  });
  wrap.querySelectorAll(".pg-end-card").forEach(b => b.onclick = () => {
    const k = b.dataset.endingId;
    if(!g[k]){ sfxTap(); pToast(wrap, "这个结局还没点亮：先按提示走一局。"); return; }
    sfxTap();
    if(k === "lethal") openLethalEndingPage({ from:"endings" });
    else openEndingDetailPage(k);
  });
}
function openEndingDetailPage(id){
  const rec = hist().find(x => x.id === id);
  const e = ENDINGS[id];
  if(!e) return;
  const seasonName = rec && rec.season ? ((SEASONS[rec.season] || {}).name || "") : "";
  const when = rec && rec.ts ? new Date(rec.ts).toLocaleString("zh-CN") : "";
  const body = rec ? `
    <section class="pg-detail-card">
      <div class="pg-detail-top">
        <span class="pg-grade big">${esc(e.grade)}</span>
        <div>
          <h2>${esc(e.title)}</h2>
          <p class="pg-muted">${esc(seasonName)}${when ? " · " + esc(when) : ""}</p>
        </div>
      </div>
      <p class="pg-quote">${esc(e.text)}</p>
      <div class="pg-stat-row">
        <div><span>健康</span><b>${rec.H}</b></div>
        <div><span>利润</span><b>${rec.P}</b></div>
        <div><span>信任</span><b>${rec.T}</b></div>
        <div><span>到达天数</span><b>第 ${rec.day || 0} 天</b></div>
      </div>
      <h3 class="pg-h3">你当时做的每一单</h3>
      <div class="pg-journal">${(rec.journal || []).map(j => `<div>· ${esc(j)}</div>`).join("") || "<div>没有留下逐单记录</div>"}</div>
      ${filterSoldMistakes(rec.mistakes).length ? `<h3 class="pg-h3">放出去的坏货 ${filterSoldMistakes(rec.mistakes).length} 份</h3>
        <div class="pg-journal">${filterSoldMistakes(rec.mistakes).map(m => `<div>第 ${m.day} 天 · ${esc(m.name)}：${m.action === "sell" ? "直接卖了" : "加工后卖了"}</div>`).join("")}</div>` : ""}
      ${rec.stats ? `<h3 class="pg-h3">这局的判断质量</h3><p class="pg-muted">买情报 ${rec.stats.intel || 0} 次 · 误扔好货 ${rec.stats.wasteSafe || 0} 次 · 健康事故 ${rec.stats.accidents || 0} 次</p>` : ""}
    </section>` : `<section class="pg-detail-card"><h2>${esc(e.title)}</h2><p class="pg-quote">${esc(e.text)}</p><p class="pg-muted">这个结局你已经解锁，但当时那一局的记录没有留存（可能是旧版本打出来的）。再打一局，这里就会显示你走到的每一步。</p></section>`;
  openPage({
    id:"pageEndingDetail",
    page:"ending-detail",
    kicker:"结局图鉴 · 当时怎么走到的",
    title:e.title,
    sub:`${e.grade} · ${e.bad ? "失败结局" : e.secret ? "隐藏结局" : "评级结局"}${seasonName ? " · " + esc(seasonName) : ""}`,
    stamp:`${esc(e.grade)}<br><b>${e.bad ? "失败" : e.secret ? "隐藏" : "评级"}</b>`,
    stampCls:e.bad ? "red" : "green",
    back:() => openEndingsPage(),
    body
  });
}

/* ================================================================
   3. 致命结局特页
================================================================ */
const LETHAL_NAMES = ["红心 / 断面发红甘蔗", "泡过夜的黑木耳", "没煮透的豆浆", "变质发酵米面制品"];
function lethalSourceIndex(info){
  const s = ((info && info.agent) || "") + " " + ((info && info.name) || "");
  if(/米酵菌酸|唐菖蒲|椰毒|木耳|银耳/.test(s)) return 3;
  if(/3-硝基丙酸|甘蔗|节菱孢/.test(s)) return 4;
  if(/氰|苦杏仁|银杏|白果|木薯/.test(s)) return 6;
  return 3;
}
function lethalMarkup(opts){
  const o = opts || {};
  const info = o.info || {};
  const name = info.name || "泡了一夜的黑木耳";
  const agent = info.agent || "唐菖蒲伯克霍尔德菌 / 米酵菌酸";
  const isWoodear = /米酵菌酸|黑木耳|银耳|唐菖蒲|椰毒/.test(name + agent);
  const lastLog = (S && Array.isArray(S.log) && S.log.length) ? S.log[S.log.length - 1] : ((currentLog() || []).slice(-1)[0] || null);
  const day = (S && S.day) || (lastLog && lastLog.day) || 4;
  const actionText = lastLog && lastLog.action ? ({ sell:"直接卖", process:"加工出售", discard:"扔掉", ret:"退货", keep:"先放着" })[lastLog.action] || actionLabel(lastLog.action) : "加热 / 直接卖";
  const poison = isWoodear ? "米酵菌酸" : (/3-硝基丙酸/.test(agent) ? "3-硝基丙酸" : (/氰/.test(agent) ? "氢氰酸" : "那种毒素"));
  const intro = isWoodear
    ? `米酵菌酸是由唐菖蒲伯克霍尔德氏菌（椰毒假单胞菌酵米面亚种）产生的毒素。<b>它耐高温、不怕开水，目前没有特效解毒药。</b>哪怕只是「闻不出异味」「煮了很久」，风险也已经存在。`
    : `这类风险来自 <b>${esc(agent)}</b>：<b>耐热、无特效解毒药</b>。${esc(ENDINGS.lethal.advice || "")}`;
  const heading = isWoodear ? "泡过一夜的黑木耳，<br>你本来只需要把它扔进垃圾袋。" : `${esc(name)}，<br>你本来只需要把它扔进垃圾袋。`;
  const srcIdx = lethalSourceIndex(info);
  const srcTitle = (SOURCES[srcIdx] && SOURCES[srcIdx].title) || "官方科普依据";
  return `
  <div class="p-page p-lethal" data-page="lethal">
    <header class="p-top">
      <div class="p-top-left">
        <button class="p-back" id="pBack" type="button"><span aria-hidden="true">←</span> 返回店铺</button>
        <span class="p-kicker-pill">特殊结局 · 公益警示单</span>
      </div>
      <div class="p-top-right">
        <span class="p-ver">${esc(VERSION)}</span>
        <button class="p-top-btn" id="pRule" type="button">规则手册</button>
        <button class="p-top-btn" id="pMenu" type="button">菜单</button>
      </div>
    </header>
    <div class="p-head p-lethal-head">
      <div class="p-head-main">
        <h1>那口没救回来的</h1>
        <p class="p-sub">急诊室的灯亮了一整夜，医生说是「${esc(poison)}」——没有解药，只能撑。</p>
      </div>
      <div class="p-stamp red">请务必<br><b>记住</b></div>
    </div>
    <main class="p-body pg-lethal-body">
      <section class="pg-lethal-dark">
        <span class="pg-lethal-pill">特别纪念页 · 这不是游戏惩罚，是现实提醒</span>
        <h2>${heading}</h2>
        <p class="pg-lethal-intro">${intro}</p>
        <div class="pg-lethal-grid3">
          <div class="pg-lethal-box"><b>✕ 误区：多煮一会儿就行</b><span>${isWoodear ? "米酵菌酸化学结构稳定，家庭 100℃ 煮沸 10–20 分钟也不能把它降解掉。" : "高温能杀死活菌，却分解不了已经产生的耐热毒素。"}</span></div>
          <div class="pg-lethal-box"><b>✕ 误区：没闻到酸味就没事</b><span>毒素并不等于「闻着异味」。感官闻不出，不代表毒素不存在。</span></div>
          <div class="pg-lethal-box ok"><b>✓ 正确做法：${isWoodear ? "泡多久要设闹钟" : "来路不明就别入口"}</b><span>${isWoodear ? "冷水泡发一般 1–2 小时即可，避免隔夜久泡；发现发黏、浑浊、异味立即整盆丢弃。" : "霉变、发红、久泡、未煮透的货直接丢弃，不尝、不卖、不加工。"}</span></div>
        </div>
        <div class="pg-lethal-compare">
          <div><small>把它扔进垃圾桶的成本</small><b>− 几元钱的进货成本</b><span>再加一句口头提醒，可能就拦住一次中毒</span></div>
          <em>VS</em>
          <div class="bad"><small>吃「应该没事」的代价</small><b>急诊抢救 · 无特效解毒</b><span>严重的 ${esc(poison)} 中毒可造成不可逆损伤</span></div>
        </div>
        <div class="pg-lethal-remember">
          <b>真正值得你单独记住的名字（不靠概率，直接避开）</b>
          <div>${LETHAL_NAMES.map(n => `<span class="pg-lethal-name">${esc(n)}</span>`).join("")}</div>
        </div>
      </section>
      <aside class="pg-lethal-side">
        <div class="pg-receipt-card">
          <div class="pg-receipt-head">这一次发生了什么</div>
          <div class="pg-lethal-art" aria-hidden="true">${icon("petri")}</div>
          <dl class="pg-kv">
            <div><dt>第几天</dt><dd>第 ${day} 天 · 中午</dd></div>
            <div><dt>你看到的线索</dt><dd>${esc((lastLog && lastLog.note) || "摸着滑、无酸味")}</dd></div>
            <div><dt>你的选择</dt><dd class="bad">${esc(actionText)}</dd></div>
            <div><dt>最坏的事</dt><dd>急诊抢救 · 无特效解毒</dd></div>
          </dl>
          <button class="pg-btn red pg-lethal-again" id="lethalAgain" type="button">我记住了，重新开一局</button>
          <button class="pg-btn ghost pg-lethal-src" id="lethalSource" type="button">查看：${esc(poison)}官方科普依据</button>
        </div>
        <p class="pg-lethal-note">本页只做科普提醒，不构成医疗建议；出现不适请立即就医。</p>
      </aside>
    </main>
    <footer class="p-foot">本作品为科普演示，不构成医疗或经营建议 · 数据保存在本机浏览器</footer>
  </div>`;
}
function bindLethal(root, opts){
  const o = opts || {};
  const backFn = typeof o.back === "function" ? o.back : () => closeAllDrawers();
  const back = root.querySelector("#pBack");
  if(back) back.onclick = () => { sfxTap(); backFn(); };
  const rule = root.querySelector("#pRule");
  if(rule) rule.onclick = () => { sfxTap(); openRulebookPage(); };
  const menu = root.querySelector("#pMenu");
  if(menu) menu.onclick = async () => {
    sfxTap();
    closeAllDrawers();
    const { openOverview } = await import("./home.js");
    openOverview((S && S.season) || "autumn");
  };
  const againSeason = o.season || (S && S.season) || (readSave() && readSave().season) || "autumn";
  const again = root.querySelector("#lethalAgain");
  if(again) again.onclick = () => {
    sfxTap();
    closeAllDrawers();
    wipe();
    setS(null);
    newGame(againSeason);
    save();
    route();
  };
  const src = root.querySelector("#lethalSource");
  if(src) src.onclick = () => {
    sfxTap();
    const info = o.info || {};
    openSourcesPage(lethalSourceIndex(info));
  };
  if(back){
    back.classList.add("prog-focus");
    back.focus({ preventScroll:true });
    back.addEventListener("keydown", () => back.classList.remove("prog-focus"), { once:true });
  }
}
function openLethalEndingPage(opts){
  closeAllDrawers();
  sfxPage();
  const wrap = document.createElement("div");
  wrap.innerHTML = lethalMarkup(opts);
  const root = wrap.firstElementChild;
  document.body.appendChild(root);
  bindLethal(root, opts);
  return root;
}
/* 给结局页（renderEnding）直接渲染进 #app 用 */
function renderLethalPage(opts){
  const o = opts || {};
  const container = o.container;
  if(!container) return openLethalEndingPage(o);
  closeAllDrawers();
  container.innerHTML = lethalMarkup(o);
  bindLethal(container.querySelector(".p-lethal"), o);
}

/* ================================================================
   4. 规则手册
================================================================ */
function openRulebookPage(){
  const c = ctxState();
  const day = (c && c.day) || 0;
  const season = c && c.season ? SEASONS[c.season] : null;
  const rules = [
    { n:1, text:"感官三件套「看、闻、摸」能筛掉大多数明显腐败，但对真菌毒素和天然毒素不够用。", unlock:0 },
    { n:2, text:"「临界」货放一晚，风险大概率升一档（隔夜方向只给方向，不告诉你具体升几档）。", unlock:0 },
    { n:3, text:`送检一次约 ¥10，出结果再决定处置；前 ${V410.RETURN_LAST_DAY} 天退货不伤健康与信任（利润 −${V410.RETURN_COST}、供货商信誉 −${V410.RETURN_TRUST_PENALTY}）。`, unlock:0 },
    { n:4, text:"供货商的话分两种——「陈述事实」和「打包票的口供」，后者最容易翻车。", unlock:0 },
    { n:5, text:RULES_DAILY[5] || "鼻子只能发现一部分变质。毒素往往无色无味，闻不出来 ≠ 安全。", unlock:5, lockHint:"完成第 5 天经营后解锁（与标签、保质期标注的误导性有关）" },
    { n:6, text:RULES_DAILY[6] || "同是发芽、打蜡、冷藏，背后的原因并不相同——先看外观与已知条件。", unlock:6, lockHint:"完成第 6 天经营后解锁（与复合风险叠加有关）" },
    { n:7, text:"七天走完再翻回来看：真正贵的不是那几元货钱，而是看错一次之后的代价。", unlock:7, lockHint:"第 7 天最终复盘前解锁（压轴总结页）" }
  ];
  const openList = rules.filter(r => day >= r.unlock);
  const lockedList = rules.filter(r => day < r.unlock);
  const states = [
    { k:"safe", name:"安全", desc:"状态正常，来源可靠、储存得当、无腐败或毒素迹象，正常流通。", ex:"例：磕碰苹果（仅褐变）" },
    { k:"borderline", name:"临界", desc:"不是「坏了一半」，是「正在变坏的路上」——时间与温度会放大风险。", ex:"关键决策：今天卖还是放着？" },
    { k:"microbe", name:"变质 · 微生物型", desc:"细菌或霉菌已经在里面繁殖了，充分加热通常能杀灭活菌（但要留意耐热毒素）。", ex:"例：隔夜西瓜" },
    { k:"toxin", name:"变质 · 毒素型", desc:"毒素已经渗进去了，加热不能去除。削掉表面或煮沸都不保险。", ex:"例：发芽土豆 / 霉变花生" },
    { k:"lethal", name:"致命 ⚠", desc:"碰上了可能出大事：3-硝基丙酸、米酵菌酸等，没有特效解毒药，直接丢弃。", ex:"卖出 / 加工 = 健康崩盘 / 特殊结局" }
  ].map(s => `<div class="pg-state-card ${s.k}">
      <b>${s.name}</b>
      <p>${esc(s.desc)}</p>
      <small>${esc(s.ex)}</small>
    </div>`).join("");
  const ruleRows = list => list.map(r => r.locked
    ? `<div class="pg-rule-row lock"><span class="pg-rule-n">${r.n}</span><b>第 ${r.n} 条：</b><span>${esc(r.lockHint)}</span></div>`
    : `<div class="pg-rule-row"><span class="pg-rule-n">${r.n}</span><b>第 ${r.n} 条：</b><span>${esc(r.text)}</span></div>`).join("");
  openPage({
    id:"pageRulebook",
    page:"rulebook",
    kicker:"规则手册 · 翻毛边的小册子",
    title:"先把「四种状态」说清楚",
    sub:"每天你都会多读懂一页。最重要的一课：「临界」不是「坏了一半」，而是「正在变坏的路上」。",
    stamp:`已解锁<br><b>${openList.length} / ${rules.length} 条规则</b>`,
    stampCls:"plain dark",
    body:`
      <div class="pg-state-grid">${states}</div>
      <div class="pg-rule-cols">
        <section class="pg-paper-card">
          <div class="pg-card-head"><b>本局已解锁的规则纸条</b><span>${season ? `当前：${esc(season.name)} · ${esc(season.rule)}` : "开张后随天数解锁"}</span></div>
          <div class="pg-rule-list">${ruleRows(openList.map(r => ({ ...r, locked:false })))}</div>
        </section>
        <section class="pg-paper-card">
          <div class="pg-card-head"><b>还没解锁的页</b><span>继续营业解锁</span></div>
          <div class="pg-rule-list">${lockedList.length ? ruleRows(lockedList.map(r => ({ ...r, locked:true }))) : `<p class="pg-muted">七页规则都翻完了。带着这本手册去收摊吧。</p>`}</div>
          <div class="pg-note-box"><b>设计用意：</b>不在第一天塞给你一本百科，先让你摔一跤，再翻到那一页，比背十条标准记得牢。</div>
        </section>
      </div>`
  });
}

/* ================================================================
   5. 专项训练
================================================================ */
function trainTone(id){ return id === "fungus" ? "red" : id === "toxin" ? "green" : "ochre"; }
function openTrainingPage(){
  let quiz = null;
  const wrap = openPage({
    id:"pageTraining",
    page:"training",
    kicker:"训练模式 · 只练一类",
    title:"哪块短板，就专练哪块",
    sub:"不分心练全盘，只挑真菌、毒素、农残里的一类猛练。每题配即时解析，不计入正式存档。",
    stamp:"专项训练",
    stampCls:"green",
    body:`<div id="trainRoot"></div>`
  });
  const root = wrap.querySelector("#trainRoot");
  const back = wrap.querySelector("#pBack");
  const goBack = () => {
    if(quiz){ sfxTap(); quiz = null; renderPick(); return; }
    sfxTap(); closeAllDrawers();
  };
  back.onclick = goBack;

  const sampleItem = poolFor("residue").find(x => x.id === "chive") || poolFor("residue")[0];
  function sampleHTML(){
    if(!sampleItem) return "";
    const opts = ["sell","process","discard"].map(k => ({ k, label:{ sell:"直接卖", process:"加工出售", discard:"扔掉" }[k] }));
    return `<section class="pg-train-sample">
      <div class="pg-sample-head"><b>农残与误区 · 随堂一示例</b><span>训练模式即时判分</span></div>
      <div class="pg-sample-row">
        <span class="pg-sample-art" aria-hidden="true">${itemSVG(sampleItem.id, { label:sampleItem.name })}</span>
        <p class="pg-sample-q">「${esc(sampleItem.prompt)}」</p>
      </div>
      <div class="pg-sample-opts">
        ${opts.map((o, i) => `<button class="pg-sample-opt" type="button" data-a="${o.k}"><b>${"ABC"[i]}</b>${esc(o.label)}</button>`).join("")}
      </div>
      <div class="pg-sample-res" id="sampleRes"></div>
    </section>`;
  }
  function renderPick(){
    root.innerHTML = `<div class="pg-train-cats">${CATEGORIES.map((c, i) => {
      const s = statOf(c.id);
      const pct = s.total ? Math.round(s.right / s.total * 100) : 0;
      const pool = poolFor(c.id);
      const taglines = { fungus:"霉斑和菌丝最会骗人", toxin:"加热救不回来的那些", residue:"别被清洗和漂白带偏" };
      const titles = { fungus:"真菌专场", toxin:"毒素专场", residue:"农残与清洗专场" };
      return `<article class="pg-train-card" data-cat="${c.id}">
        <div class="pg-train-top"><span>专项 0${i + 1}</span><em>${esc(taglines[c.id] || "")}</em></div>
        <h2>${icon(c.icon)} ${esc(titles[c.id] || c.name)}</h2>
        <p>${esc(c.hint)}</p>
        <div class="pg-train-stat"><span>你的正确率</span><b>${s.total ? `${pct}% · 练过 ${s.total} 题` : "还没练过 · 0 题"}</b></div>
        <div class="pg-bar"><i style="width:${pct}%"></i></div>
        <div class="pg-train-tags"><span>${c.name}</span><span>共 ${pool.length} 份货</span></div>
        <ul class="pg-train-ex">${pool.slice(0, 3).map(it => `<li><i class="pg-train-li-art" aria-hidden="true">${itemSVG(it.id, { label:it.name })}</i>${esc(it.name)} · <span>${esc(it.agent || "")}</span></li>`).join("")}</ul>
        <button class="pg-btn ${trainTone(c.id)}" type="button" data-start="${c.id}">开始练${esc(c.name)} →</button>
      </article>`;
    }).join("")}</div>${sampleHTML()}`;
    root.querySelectorAll("[data-start]").forEach(b => b.onclick = () => { sfxTap(); startQuiz(b.dataset.start); });
    const res = root.querySelector("#sampleRes");
    root.querySelectorAll(".pg-sample-opt").forEach(b => b.onclick = () => {
      if(!sampleItem || res.dataset.done) return;
      res.dataset.done = "1";
      const answer = correctAction(sampleItem.truth);
      const ok = b.dataset.a === answer;
      root.querySelectorAll(".pg-sample-opt").forEach(x => {
        x.disabled = true;
        if(x.dataset.a === answer) x.classList.add("right");
        else if(x.dataset.a === b.dataset.a) x.classList.add("wrong");
      });
      res.innerHTML = `<b class="${ok ? "good" : "bad"}">${ok ? "✓ 判断正确" : "✗ 判断偏了"}</b><p>${esc(explain(sampleItem))}</p><small>知识点：${esc(sampleItem.agent || "—")}</small>`;
      sfxTap();
    });
  }
  function startQuiz(catId){
    quiz = { cat:catId, idx:0, right:0, list:buildQuiz(catId, 6), picked:null };
    if(!quiz.list.length){ renderPick(); return; }
    renderQ();
  }
  function renderQ(){
    const q = quiz.list[quiz.idx];
    const cat = CATEGORIES.find(c => c.id === quiz.cat);
    if(!q){
      const rate = Math.round(quiz.right / quiz.list.length * 100);
      root.innerHTML = `<section class="pg-paper-card pg-quiz-end">
        <b>${quiz.right} / ${quiz.list.length}</b>
        <span>正确率 ${rate}% · ${esc(cat ? cat.name : "")}</span>
        <em>${rate >= 80 ? "这一类你已经能靠判断站住了。" : rate >= 50 ? "有一半是靠猜的，再来一组。" : "先把这一类的基础特征记住，再回来。"}</em>
        <div class="pg-actions"><button class="pg-btn" id="qAgain" type="button">再练一组</button><button class="pg-btn ghost" id="qBack" type="button">换个类别</button></div>
      </section>`;
      root.querySelector("#qAgain").onclick = () => { sfxTap(); startQuiz(quiz.cat); };
      root.querySelector("#qBack").onclick = () => { sfxTap(); quiz = null; renderPick(); };
      return;
    }
    root.innerHTML = `<section class="pg-paper-card pg-quiz">
      <div class="pg-quiz-head"><span>${esc(cat ? cat.name : "")} · 练一类</span><b>${quiz.idx + 1} / ${quiz.list.length}</b></div>
      <div class="pg-quiz-art" aria-hidden="true">${itemSVG(q.id, { label:q.name })}</div>
      <h2>${esc(q.name)}</h2>
      <p class="pg-quiz-prompt">${esc(q.prompt)}</p>
      <div class="pg-quiz-info">${(q.info || []).map(t => `<span>${esc(t)}</span>`).join("")}</div>
      <div class="pg-quiz-opts">
        ${q.options.map((o, i) => `<button class="pg-opt" type="button" data-a="${o.k}"><b>${"ABC"[i]}</b>${esc(o.label)}</button>`).join("")}
      </div>
      <div id="quizRes"></div>
    </section>`;
    root.querySelectorAll(".pg-opt").forEach(b => b.onclick = () => {
      if(quiz.picked) return;
      quiz.picked = b.dataset.a;
      const ok = quiz.picked === q.answer;
      if(ok) quiz.right++;
      recordAnswer(quiz.cat, ok);
      root.querySelectorAll(".pg-opt").forEach(x => {
        x.disabled = true;
        if(x.dataset.a === q.answer) x.classList.add("right");
        else if(x.dataset.a === quiz.picked) x.classList.add("wrong");
      });
      const res = root.querySelector("#quizRes");
      res.innerHTML = `<b class="${ok ? "good" : "bad"}">${ok ? "✓ 判断正确" : "✗ 判断偏了"}</b>
        <p>${esc(q.explain)}</p><small>知识点：${esc(q.agent || "—")}</small>
        <button class="pg-btn" id="qNext" type="button">${quiz.idx + 1 >= quiz.list.length ? "看结果" : "下一题"}</button>`;
      res.querySelector("#qNext").onclick = () => { sfxTap(); quiz.idx++; quiz.picked = null; renderQ(); };
    });
  }
  renderPick();
}


/* ================================================================
   6. 诊断教练
================================================================ */
const COACH_SCENARIOS = [
  {
    id:"peanut", itemId:"peanut1", day:4, name:"变色花生", agent:"黄曲霉 / 黄曲霉毒素 B1",
    claim:"我觉得它还能吃：花生仁只是颜色有点暗，又没长绿毛，而且一会儿炒菜要大火炒 10 分钟。",
    diagnosis:"你的推理链断了一环。你把「高温杀菌」套在了真菌毒素身上——杀菌杀的是活菌，但花生变色 / 哈喇味提示的可能不是活菌问题。",
    question:"如果毒素已经在花生仁里面了，锅里再高的温度，能把它「蒸发」掉吗？",
    options:[
      { k:"A", t:"好像不能……就像发霉的房子喷香水，味道盖住了，根源还在？", ok:true, fb:"对。毒素已经渗进食物，加热去不掉——这也是为什么手册把「毒素型」和「微生物型」分开写。" },
      { k:"B", t:"能蒸发吧，毒素也是水做的？", fb:"高温能杀死活菌，但杀不掉已经产生的毒素。再想想「杀菌」和「去毒」的区别。" },
      { k:"C", t:"不确定，我想查一下手册里毒素那一页", fb:"可以。第 5 条：鼻子只能发现一部分变质；毒素往往无色无味，闻不出来 ≠ 安全。" }
    ],
    hint:"先问自己：这里要解决的是「活菌」还是「已经产生的毒素」？"
  },
  {
    id:"rice", itemId:"ricebowl", day:3, name:"隔夜米饭", agent:"蜡样芽孢杆菌 / 蜡样芽孢菌素",
    claim:"我觉得热一下就行：米饭只是放了一晚，闻着没馊，回锅炒热就能吃。",
    diagnosis:"你的推理链断了一环。你把「加热」当成了万能键——蜡样芽孢杆菌的芽孢耐热，常温放置还会产生耐热毒素，回锅也不一定救得回来。",
    question:"「加热能灭活活菌」和「加热能去掉已经产生的毒素」，是一回事吗？",
    options:[
      { k:"A", t:"不是一回事，先看它属于微生物型还是毒素型？", ok:true, fb:"对。微生物型充分加热可灭活；毒素型加热无效。先分清类型，再决定处置。" },
      { k:"B", t:"差不多吧，反正都是加热？", fb:"差很多：杀菌杀的是活菌，去毒要求的是分解毒素，后者往往耐热。" },
      { k:"C", t:"我先查一下隔夜米饭的风险点", fb:"好。先看产毒条件与放置时间，再决定是否入口。" }
    ],
    hint:"先分清两类：活菌 vs 已经产生的毒素。"
  },
  {
    id:"greens", itemId:"greens1", day:2, name:"发蔫青菜", agent:"采后生理 · 失水",
    claim:"我觉得它坏了：叶子都蔫了，看着不新鲜，直接扔掉最保险。",
    diagnosis:"你的推理链可能断在「看着坏 = 坏了」上。发蔫首先提示失水，不一定等于腐败；但也要看有没有发黏、异味、霉斑。",
    question:"你扔掉它，是因为它真的腐败了，还是只是因为它不好看？",
    options:[
      { k:"A", t:"我先分清楚是失水还是腐败，再决定卖、加工还是扔？", ok:true, fb:"对。外观难看和不能吃是两件事；拿不准就送检，别让「看着」替你下判断。" },
      { k:"B", t:"看着不好就扔，省事。", fb:"误扔好货也会掉利润与信任——这正是「别扔错」要练的判断。" },
      { k:"C", t:"那我直接卖掉算了。", fb:"也不行，先确认没有发黏、异味等腐败线索再流通。" }
    ],
    hint:"把「感官线索」和「真实状态」分开看。"
  }
];
function openCoachPage(){
  const log = (S && Array.isArray(S.log)) ? S.log : (currentLog() || []);
  const d = diagnose(log);
  let idx = 0;
  if(log.length){
    const last = log[log.length - 1];
    if(last && last.truth === "toxin" || last && last.truth === "lethal") idx = 0;
    else if(last && last.truth === "microbe") idx = 1;
    else if(last && last.truth === "safe" || last && last.truth === "borderline") idx = 2;
  }
  const wrap = openPage({
    id:"pageCoach",
    page:"coach",
    kicker:"诊断教练 · 不直接报答案",
    title:"你为什么会这么判？",
    sub:"教练用本机规则诊断你的判断链，不照标准答案，只追问一个关键问题，让你自己卡壳的地方浮出来。",
    stamp:"纯本地规则<br><b>不调用大模型</b>",
    stampCls:"green",
    body:`
      <div class="pg-coach-grid">
        <section class="pg-coach-main">
          <div class="pg-card-head"><b>诊断现场 · ${log.length ? "上一单复盘" : "示例复盘"}</b><span id="coachSceneTag"></span></div>
          <div id="coachScene"></div>
          <details class="pg-coach-qa">
            <summary>还想问一个具体问题？</summary>
            <div class="pg-qa-row">
              <input id="coachQPage" maxlength="200" placeholder="例如：花生发霉后黄曲霉毒素耐热吗？" aria-label="向诊断教练提问">
              <button class="pg-btn green" id="coachAskPage" type="button">${icon("search")} 查依据</button>
            </div>
            <div id="coachAnsPage"></div>
          </details>
        </section>
        <aside class="pg-coach-side">
          <div class="pg-paper-card">
            <div class="pg-card-head"><b>常犯的三种思维跳跃</b><span>本机规则</span></div>
            <div class="pg-jump-list">
              <div class="pg-jump hit"><b>「杀菌 = 去毒」</b><span>杀菌杀的是活菌，毒素是另一回事</span><em>你中了</em></div>
              <div class="pg-jump"><b>「闻着没坏 = 安全」</b><span>毒素往往无色无味，闻不出来</span><em>常见</em></div>
              <div class="pg-jump ok"><b>「贵一点就安全」</b><span>价格与储存温度没有必然关系</span><em>你没事</em></div>
            </div>
          </div>
          <div class="pg-note-box">教练的话全部由本地规则模板生成：可离线、零成本、无幻觉，也绝不假装自己是医生。</div>
          ${d.findings && d.findings.length ? `<div class="pg-paper-card pg-coach-find"><div class="pg-card-head"><b>本局诊断摘要</b><span>${d.total} 次判断</span></div><p class="pg-muted">${esc(d.summary)}</p></div>` : ""}
        </aside>
      </div>
      <div class="pg-coach-foot">
        <span><b>诊断教练</b> 只问一个好问题，胜过直接告诉你十遍答案</span>
        <div>
          <button class="pg-btn ghost" id="coachRuleBtn" type="button">查看相关规则</button>
          <button class="pg-btn green" id="coachSubmit" type="button">提交我的回答 →</button>
        </div>
      </div>`
  });
  const sceneEl = wrap.querySelector("#coachScene");
  const tagEl = wrap.querySelector("#coachSceneTag");
  let picked = null;
  const sc = () => COACH_SCENARIOS[idx % COACH_SCENARIOS.length];
  function drawScene(){
    const s = sc();
    picked = null;
    tagEl.textContent = `第 ${s.day} 天 · ${s.name}`;
    sceneEl.innerHTML = `
      <div class="pg-bubble-row">
        <span class="pg-coach-art" aria-hidden="true">${itemSVG(s.itemId, { label:s.name })}</span>
        <div class="pg-bubble-user">${esc(s.claim)}</div>
      </div>
      <div class="pg-coach-diag">
        <div class="pg-diag-head"><span class="pg-badge red">教练诊断</span><b>你的推理链里断了一环。</b></div>
        <p>${esc(s.diagnosis)}</p>
        <div class="pg-coach-question"><span>我只追你一个问题：</span><b>${esc(s.question)}</b></div>
      </div>
      <div class="pg-coach-opts">
        ${s.options.map((o, i) => `<button class="pg-coach-opt" type="button" data-k="${o.k}"><b>${o.k}</b><span>${esc(o.t)}</span></button>`).join("")}
      </div>
      <div id="coachFeedback"></div>
      <div class="pg-coach-tools">
        <span id="coachStuck">卡住了？教练可以换个角度再问一次</span>
        <div>
          <button class="pg-btn ghost" id="coachHintBtn" type="button">给我一句提示</button>
        </div>
      </div>
      <div class="pg-coach-hint" id="coachHint" hidden>${esc(s.hint)}</div>`;
    sceneEl.querySelectorAll(".pg-coach-opt").forEach(b => b.onclick = () => {
      if(picked){ return; }
      picked = b.dataset.k;
      const opt = s.options.find(o => o.k === picked);
      sceneEl.querySelectorAll(".pg-coach-opt").forEach(x => {
        if(x.dataset.k === picked) x.classList.add(opt.ok ? "right" : "wrong");
      });
      const fb = sceneEl.querySelector("#coachFeedback");
      fb.innerHTML = `<div class="pg-coach-fb ${opt.ok ? "ok" : "bad"}"><b>${opt.ok ? "✓ 这一步想通了" : "✗ 还差一点"}</b><p>${esc(opt.fb)}</p></div>`;
      const submit = wrap.querySelector("#coachSubmit");
      if(submit) submit.textContent = "下一问 →";
      sfxTap();
    });
    sceneEl.querySelector("#coachHintBtn").onclick = () => {
      const h = sceneEl.querySelector("#coachHint");
      if(h) h.hidden = !h.hidden;
      sfxTap();
    };
  }
  wrap.querySelector("#coachRuleBtn").onclick = () => { sfxTap(); openRulebookPage(); };
  wrap.querySelector("#coachSubmit").onclick = () => {
    if(!picked){ pToast(wrap, "先选一个回答，再提交。"); return; }
    idx = (idx + 1) % COACH_SCENARIOS.length;
    const btn = wrap.querySelector("#coachSubmit");
    if(btn) btn.textContent = "提交我的回答 →";
    drawScene();
  };
  wrap.querySelector("#coachAskPage").onclick = () => {
    const q = (wrap.querySelector("#coachQPage").value || "").trim();
    const out = wrap.querySelector("#coachAnsPage");
    if(!q){ out.innerHTML = `<p class="pg-muted">先写一个问题，或点开上面的示例。</p>`; return; }
    sfxTap();
    const r = coachAnswer(q, { log });
    out.innerHTML = `<div class="pg-coach-answer">
      <div class="pg-diag-head"><span class="pg-badge green">本地检索</span><b>${r.refused ? "现有依据不足" : "回答"}</b></div>
      <p>${esc(r.answer)}</p>
      ${r.citations && r.citations.length ? `<div class="pg-cites">${r.citations.map(c => `<button class="pg-cite" type="button" data-src="${c.sourceIndex}"><b>${esc(c.id)}</b> ${esc(c.title)}<em>“${esc(c.quote)}”</em></button>`).join("")}</div>` : `<p class="pg-muted">现有依据不足，按规则拒答；不会编造来源编号。</p>`}
      <p class="pg-follow"><span>追问</span>${esc(r.followUp)}</p>
    </div>`;
    out.querySelectorAll(".pg-cite").forEach(b => b.onclick = () => { sfxTap(); openSourcesPage(parseInt(b.dataset.src, 10)); });
  };
  drawScene();
}

/* ================================================================
   7. 科普依据
================================================================ */
function openSourcesPage(focusIdx){
  let level = "all";
  let expanded = typeof focusIdx === "number" && focusIdx >= 0;
  const levels = [];
  SOURCES.forEach(s => { const l = s.level || "未分级"; if(!levels.includes(l)) levels.push(l); });
  const cnt = l => l === "all" ? SOURCES.length : SOURCES.filter(s => (s.level || "未分级") === l).length;
  const lvCls = { "国家标准":"gb", "机构指南":"org", "机构评估":"org", "同行评议":"paper", "地方机构":"local", "科普辟谣":"local", "教材":"book" };
  const wrap = openPage({
    id:"pageSources",
    page:"sources",
    kicker:"科普依据 · 16 条权威出处",
    title:"每一条判断，都找得到出处",
    sub:`共 ${SOURCES.length} 条来源：国家标准、市场监管总局风险解析、疾控与权威机构指南。点开可查看原文链接与证据等级。`,
    stamp:"GB 国标 / 机构指南<br><b>分级标注</b>",
    stampCls:"green",
    body:`
      <div class="pg-toolbar">
        <div class="pg-tabs" id="srcTabs" role="tablist" aria-label="依据等级">
          <button class="pg-tab${level === "all" ? " on" : ""}" type="button" data-level="all">全部 ${cnt("all")}</button>
          ${levels.map(l => `<button class="pg-tab${level === l ? " on" : ""}" type="button" data-level="${esc(l)}">${esc(l)} ${cnt(l)}</button>`).join("")}
        </div>
        <span class="pg-toolbar-note">标准与文献会更新，以最新版本为准</span>
      </div>
      <div class="pg-src-grid" id="srcGrid"></div>
      <div class="pg-src-more" id="srcMore"></div>
      <details class="pg-missing">
        <summary>依据边界 · 暂无专项权威来源 ${noSourceCount()} 条</summary>
        <p>以下判断来自采后病害与食品微生物的通识，查不到针对该说法的权威专项文献，因此只做保守处理，不当作有出处的结论：</p>
        <div class="pg-missing-list">${noSourceList().map(i => `<div><b>${esc(i.name)}</b><span>${esc(i.agent || "")}</span></div>`).join("")}</div>
      </details>`
  });
  const grid = wrap.querySelector("#srcGrid");
  const more = wrap.querySelector("#srcMore");
  const draw = () => {
    const list = SOURCES.map((s, i) => ({ s, i })).filter(x => level === "all" || (x.s.level || "未分级") === level);
    const show = expanded ? list : list.slice(0, 6);
    grid.innerHTML = show.map(({ s, i }) => `<article class="pg-src-card${i === focusIdx ? " focus" : ""}" data-idx="${i}">
      <div class="pg-src-top"><span class="pg-src-level ${lvCls[s.level] || "book"}">${esc(s.level || "未分级")}</span><em>${esc(s.std || "指南 / 资料")}</em></div>
      <h3>${esc(s.title)}</h3>
      ${s.note ? `<p>${esc(s.note)}</p>` : ""}
      <div class="pg-src-foot">
        <span>来源：${esc(s.org)}</span>
        ${s.url ? `<a class="pg-src-link" href="${esc(s.url)}" target="_blank" rel="noopener">查看原始链接 ↗</a>` : `<small>教材，无公开链接</small>`}
      </div>
    </article>`).join("");
    more.innerHTML = list.length > 6
      ? `<button class="pg-more-btn" id="srcToggle" type="button">${expanded ? "收起，只看前 6 条 ↑" : `展开全部 ${SOURCES.length} 条 ↓`}</button>`
      : "";
    const tg = more.querySelector("#srcToggle");
    if(tg) tg.onclick = () => { expanded = !expanded; draw(); };
    if(focusIdx != null && focusIdx >= 0){
      const el = grid.querySelector(`.pg-src-card[data-idx="${focusIdx}"]`);
      if(el) setTimeout(() => el.scrollIntoView({ block:"center" }), 80);
      focusIdx = null;
    }
  };
  wrap.querySelectorAll("#srcTabs .pg-tab").forEach(b => b.onclick = () => {
    sfxTap(); level = b.dataset.level;
    wrap.querySelectorAll("#srcTabs .pg-tab").forEach(x => x.classList.toggle("on", x === b));
    draw();
  });
  draw();
}
function noSourceList(){
  return Object.values(ITEMS).filter(i => (i.source || "").indexOf("暂无专项权威来源") >= 0);
}
function noSourceCount(){ return noSourceList().length; }

/* ================================================================
   8. 病害档案独立页 + 详情
================================================================ */
function dossierCat(it){
  const a = it.agent || "";
  if(/农药残留|保鲜剂|漂白|二氧化硫|生长调节剂|果蜡|果粉/.test(a)) return "other";
  if(/米酵菌酸|唐菖蒲|蜡样芽孢|沙门|李斯特|弯曲杆菌|布鲁氏|细菌/.test(a)) return "bacteria";
  if(/青霉|曲霉|灰霉|镰刀|赤霉|链核盘菌|长喙壳菌|节菱孢|展青|DON|黄曲霉|呕吐毒素|霉/.test(a)) return "fungus";
  if(/龙葵素|皂|凝集素|秋水仙碱|氰|苦杏仁|银杏|葫芦素|组胺|单宁|亚硝酸盐|原蕨苷|黄樟素|甘薯酮|3-硝基丙酸/.test(a)) return "natural";
  return "other";
}
const DOS_CATS = [
  ["all","全部"], ["fungus","真菌与产毒"], ["bacteria","细菌与致病菌"], ["natural","天然毒素"], ["other","其他风险"]
];
function threatItems(){
  return Object.entries(ITEMS)
    .filter(([, it]) => it.agent && it.agent !== "—")
    .map(([id, it]) => Object.assign({ id, cat:dossierCat(it) }, it));
}
function openDossierPage(state){
  const keep = state || {};
  let cat = keep.cat || "all";
  let pageNo = keep.page || 0;
  let query = keep.query || "";
  const d = dossier();
  const all = threatItems();
  const gotN = all.filter(it => d[it.name]).length;
  const per = 18;
  const wrap = openPage({
    id:"pageDossier",
    page:"dossier",
    kicker:"病害档案 · 送检一次收录一种",
    title:`${threatTotal()} 种病原与风险图鉴`,
    sub:"在店里花钱送检一次，就把一种病原收进档案。不是所有风险都叫「发霉」，点开每张卡看清它的脾气。",
    stamp:`已收录<br><b>${gotN} / ${all.length}</b>`,
    stampCls:"red",
    body:`
      <div class="pg-toolbar">
        <div class="pg-tabs" id="dosTabs" role="tablist" aria-label="病害分类">
          ${DOS_CATS.map(([k, label]) => `<button class="pg-tab${cat === k ? " on" : ""}" type="button" data-cat="${k}">${label} ${k === "all" ? all.length : all.filter(it => it.cat === k).length}</button>`).join("")}
        </div>
        <span class="pg-toolbar-note" id="dosCount">已收录 ${gotN} = 已送检收录</span>
      </div>
      <div class="pg-dos-grid" id="dosGrid"></div>
      <div class="pg-dos-foot">
        <div><b>集齐 ${all.length} 种 = 解锁隐藏成就「病原图鉴全收录」</b><span>图标与纸感沿用账本风格 · 每页 18 种，完整图鉴可在左右翻页检索</span></div>
        <div class="pg-dos-nav">
          <input id="dosSearch" type="search" placeholder="搜病原名 / 食材名…" value="${esc(query)}" aria-label="搜索病害档案">
          <button class="pg-btn" id="dosPrev" type="button">上一页</button>
          <button class="pg-btn dark" id="dosNext" type="button">下一页</button>
        </div>
      </div>`
  });
  const grid = wrap.querySelector("#dosGrid");
  const prev = wrap.querySelector("#dosPrev"), next = wrap.querySelector("#dosNext");
  const pageInfo = document.createElement("span");
  pageInfo.className = "pg-dos-pageinfo";
  wrap.querySelector(".pg-dos-nav").appendChild(pageInfo);
  const filtered = () => {
    const q = query.trim().toLowerCase();
    return all.filter(it => (cat === "all" || it.cat === cat)
      && (!q || (it.name || "").toLowerCase().includes(q) || (it.agent || "").toLowerCase().includes(q)))
      .sort((a, b) => (d[b.name] ? 1 : 0) - (d[a.name] ? 1 : 0));
  };
  const draw = () => {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / per));
    if(pageNo >= pages) pageNo = pages - 1;
    if(pageNo < 0) pageNo = 0;
    const slice = list.slice(pageNo * per, pageNo * per + per);
    grid.innerHTML = slice.length ? slice.map(it => {
      const got = !!d[it.name];
      const art = got
        ? itemSVG(it.id, { label:it.name })
        : `<span class="item-art is-fallback" role="img" aria-label="待解锁"><span class="item-art-fb" aria-hidden="true">？</span></span>`;
      return `<button class="pg-dos-card ${got ? "lit" : "lock"}" type="button" data-item="${it.id}" data-truth="${it.truth}">
        <div class="pg-dos-top"><span class="pg-dos-tag t-${it.truth}">${truthTag(it.truth)}</span><span class="pg-dos-state">${got ? "✓ 已收录" : "未收录"}</span></div>
        <div class="pg-dos-art" aria-hidden="true">${art}</div>
        <h3>${got ? esc(it.agent || it.name) : "？？？ 待解锁"}</h3>
        <p>${got ? `常见来源：${esc(it.name)}` : "在经营中送检一次，即可收录此页"}</p>
        <div class="pg-dos-bottom">${got ? esc(firstLine(it.source || it.agent || "")) : "未收录"}</div>
      </button>`;
    }).join("") : `<p class="pg-muted pg-empty">没有找到匹配的病原，换个关键词或分类试试。</p>`;
    const from = list.length ? pageNo * per + 1 : 0;
    const to = Math.min(list.length, (pageNo + 1) * per);
    pageInfo.textContent = `第 ${from}–${to} 种 · 共 ${list.length} 种`;
    prev.disabled = pageNo <= 0;
    next.disabled = pageNo >= pages - 1;
    next.textContent = `下一页${pageNo < pages - 1 ? ` (${to + 1}–${Math.min(list.length, to + per)})` : ""} →`;
    grid.querySelectorAll(".pg-dos-card").forEach(b => b.onclick = () => {
      const it = all.find(x => x.id === b.dataset.item);
      if(!it) return;
      if(!d[it.name]){ sfxTap(); pToast(wrap, "未收录：在经营中送检一次，就能收录这一页。"); return; }
      sfxTap();
      openDossierDetailPage(it, { cat, page:pageNo, query });
    });
  };
  wrap.querySelectorAll("#dosTabs .pg-tab").forEach(b => b.onclick = () => {
    sfxTap(); cat = b.dataset.cat; pageNo = 0;
    wrap.querySelectorAll("#dosTabs .pg-tab").forEach(x => x.classList.toggle("on", x === b));
    draw();
  });
  prev.onclick = () => { sfxTap(); pageNo--; draw(); };
  next.onclick = () => { sfxTap(); pageNo++; draw(); };
  wrap.querySelector("#dosSearch").addEventListener("input", e => { query = e.target.value || ""; pageNo = 0; draw(); });
  draw();
}
function sourceIndexForItem(it){
  const s = (it.source || "") + " " + (it.agent || "") + " " + (it.name || "");
  const rules = [
    [/GB 2761|黄曲霉|DON|呕吐毒素|展青|赭曲霉|玉米赤霉/, 0],
    [/GB 2762|亚硝酸盐/, 1],
    [/GB 2760|果蜡|棕榈蜡/, 2],
    [/米酵菌酸|唐菖蒲|椰毒|酵米面|银耳|木耳/, 3],
    [/3-硝基丙酸|甘蔗|节菱孢/, 4],
    [/龙葵素|土豆|马铃薯/, 5],
    [/氰|苦杏仁|银杏|白果|木薯/, 6],
    [/灰霉|草莓/, 7],
    [/番茄|裂口/, 8],
    [/西瓜/, 9],
    [/青霉|绿霉|橘子/, 10],
    [/李斯特|金针菇|生牛奶|蘑菇/, 11],
    [/组胺|螃蟹/, 12],
    [/生姜|黄樟素/, 13],
    [/四季豆|皂素|血球凝集素/, 14],
    [/豆浆|黄花菜|河蟹|食品卫生学|教材/, 15]
  ];
  const hit = rules.find(([re]) => re.test(s));
  return hit ? hit[1] : -1;
}
function openDossierDetailPage(it, backState){
  const all = threatItems();
  const idx = all.findIndex(x => x.id === it.id);
  const code = `TH-${String(idx + 1).padStart(2, "0")}`;
  const truth = it.truth;
  const srcIdx = sourceIndexForItem(it);
  const src = srcIdx >= 0 ? SOURCES[srcIdx] : null;
  const receiptResult = { safe:"未检出 · 符合常规", borderline:"临界 · 建议当天处理", microbe:"检出微生物污染", toxin:"阳性检出 · 耐热毒素", lethal:"阳性检出 · 致命风险" }[truth] || "已送检";
  const receiptAction = { safe:"正常流通", borderline:"当天处理 · 不留夜", microbe:"充分加热或丢弃", toxin:"禁止流通 · 丢弃 / 退货", lethal:"整批销毁 · 绝不入口" }[truth] || "按规则处置";
  const surface = {
    safe:"这是外观 / 生理变化，不等于腐败；看清线索，别误扔好货。",
    borderline:"临界货正在变坏的路上，隔夜风险会升档；削掉或放一晚都不保险。",
    microbe:"活菌靠充分加热可灭活；如果已经产毒，加热也无效。",
    toxin:"毒素已经渗入食物，削掉表面或煮沸都不能去除。",
    lethal:"没有安全处理方式：不尝、不卖、不加工，整批丢弃。"
  }[truth];
  const risk = {
    safe:"低风险：确认无腐败线索后正常流通。",
    borderline:"中风险：当天处理；拿不准就送检或丢弃。",
    microbe:"中高风险：直接卖可能把活菌送出去。",
    toxin:"高风险：可能造成急性中毒，无家庭去毒手段。",
    lethal:"致命风险：可能留下不可逆损伤，没有特效解毒药。"
  }[truth];
  const tips = (it.info && it.info.length ? it.info : ["看外观", "闻气味", "摸手感"]);
  const body = `
    <div class="pg-dos-detail-grid">
      <section class="pg-dos-sheet">
        <div class="pg-dos-sheet-top">
          <span class="pg-dos-ic pg-dos-detail-art" aria-hidden="true">${itemSVG(it.id, { label:it.name })}</span>
          <div>
            <span class="pg-status-pill t-${truth}">真实状态：${esc(TRUTH_LABEL[truth] || truth)} ${truth}</span>
            <h2>${esc(it.name)}</h2>
            <p class="pg-muted">致病元凶：${esc(it.agent || "—")}</p>
          </div>
        </div>
        <div class="pg-dos-info3">
          <div><b>① 为什么会出现</b><span>${esc(it.reason || it.prompt || "—")}</span></div>
          <div><b>② 为什么不能只处理表面</b><span>${esc(surface)}</span></div>
          <div><b>③ 风险有多高</b><span>${esc(risk)}</span></div>
        </div>
        <div class="pg-dos-advice ${truth === "safe" ? "ok" : ""}">
          <b>给摊主和家庭的唯一建议</b>
          <span>${esc(SAFE_ADVICE[truth] || "按规则谨慎处置。")}</span>
        </div>
        <div class="pg-dos-tips3">
          <div><b>买时看</b><span>${esc(tips.join("；"))}</span></div>
          <div><b>有异常时</b><span>${esc(it.hurt || "别入口，先隔离再判断")}</span></div>
          <div><b>记住这个元凶</b><span>${esc(it.agent || "—")}</span></div>
        </div>
        <div class="pg-dos-sheet-foot">
          <span>依据：${esc(it.source || "暂无专项权威来源")}</span>
          ${src && src.url ? `<a class="pg-btn ghost" href="${esc(src.url)}" target="_blank" rel="noopener">查看检测标准原文 ↗</a>` : `<button class="pg-btn ghost" id="dosOpenSrc" type="button">查看科普依据</button>`}
        </div>
      </section>
      <aside class="pg-dos-receipt">
        <div class="pg-receipt-card">
          <div class="pg-receipt-head">店内送检回执</div>
          <div class="pg-receipt-no">JC-2026-${String(idx + 1).padStart(4, "0")}</div>
          <dl class="pg-kv">
            <div><dt>送检样品</dt><dd>${esc(it.name)}</dd></div>
            <div><dt>检测项目</dt><dd>${esc(it.agent || "—")}</dd></div>
            <div><dt>检测结果</dt><dd class="bad">${esc(receiptResult)}</dd></div>
            <div><dt>建议处置</dt><dd class="bad">${esc(receiptAction)}</dd></div>
            <div><dt>送检花费</dt><dd>¥10 · 耗时 10 分钟</dd></div>
            <div><dt>可退规则</dt><dd>未流入顾客，前 ${V410.RETURN_LAST_DAY} 天可退（利润 −${V410.RETURN_COST}、供货商信誉 −${V410.RETURN_TRUST_PENALTY}）</dd></div>
          </dl>
          <div class="pg-seal">检验专用章</div>
        </div>
        <div class="pg-note-box">图案已收录：这张回执和机制说明会永久保存在你的「病害档案」第 ${esc(code)} 页，下一局遇到类似线索会先想起它。</div>
      </aside>
    </div>`;
  const wrap = openPage({
    id:"pageDossierDetail",
    page:"dossier-detail",
    kicker:"病害档案 · 致命毒素警示",
    title:it.name,
    sub:`档案编号 ${esc(code)} · ${esc(it.agent || "—")} · 这一类不靠概率，只讲后果。`,
    stamp:`${truth === "lethal" ? "致命风险" : truthTag(truth) + "风险"}`,
    stampCls:truth === "safe" ? "green" : "red",
    back:() => openDossierPage(backState || {}),
    body
  });
  const os = wrap.querySelector("#dosOpenSrc");
  if(os) os.onclick = () => { sfxTap(); openSourcesPage(srcIdx >= 0 ? srcIdx : undefined); };
}

/* ================================================================
   9. 决策日志
================================================================ */
function logActionText(a){
  return { sell:"直接卖", process:"加工出售", discard:"扔掉", ret:"退货", keep:"先放着" }[a] || actionLabel(a) || a;
}
function openDecisionLogPage(){
  const activeLog = S && Array.isArray(S.log) && S.log.length ? S.log : null;
  const lastHist = hist()[0];
  const log = activeLog || (lastHist && Array.isArray(lastHist.log) && lastHist.log.length ? lastHist.log : null) || currentLog() || [];
  const meta = logMeta();
  const wrong = log.filter(x => x && !x.correct).length;
  const soldBad = log.filter(x => x && (x.action === "sell" || x.action === "process") && (x.truth === "toxic" || x.truth === "toxin" || x.truth === "lethal" || (x.truth === "microbe" && x.action === "sell") || (x.truth === "borderline" && x.action === "sell"))).length;
  const diag = diagnose(log);
  const rv = buildReview(log);
  const lessons = [];
  (diag.findings || []).slice(0, 3).forEach(f => lessons.push({ tone:f.tone === "bad" ? "bad" : "warn", title:`「${f.label}」反复出错`, text:`${f.total} 次里错了 ${f.errors} 次。${f.advice}` }));
  rv.tips.forEach(t => { if(lessons.length < 3) lessons.push({ tone:"warn", title:"系统提醒", text:t }); });
  while(lessons.length < 3 && log.length){
    lessons.push({ tone:"ok", title:"继续稳住", text:["先选能验证的依据，再拍板处置。", "高风险货先送检，别只凭外观。", "好货别误扔，坏货别手软。"][lessons.length] });
  }
  const dayKeys = [...new Set(log.map(x => x.day || 0))].sort((a, b) => b - a);
  const focusDay = dayKeys.length ? dayKeys[0] : (meta.day || 0);
  const dayLogs = log.map((x, i) => ({ x, i })).filter(({ x }) => (x.day || 0) === focusDay);
  let expanded = false;
  const renderRows = () => {
    const show = expanded ? dayLogs : dayLogs.slice(0, 8);
    return show.map(({ x, i }) => {
      const cls = (x.waste || !x.correct) ? "bad" : ((x.action === "ret" || x.action === "keep" || x.truth === "borderline") ? "warn" : "ok");
      const loss = logLoss(x);
      return `<div class="pg-log-row ${cls}" data-idx="${i}">
        <div class="pg-log-time">第 ${x.day || "?"} 天<br>#${String(i + 1).padStart(2, "0")}</div>
        <div class="pg-log-main">
          <div class="pg-log-top">
            <i class="pg-log-art" aria-hidden="true">${itemSVG(itemIdByName(x.id), { label:x.id || "" })}</i>
            <b>${esc(x.id || "—")}</b>
            <span class="pg-log-tag">${esc(TRUTH_LABEL[x.truth] || x.truth || "—")}</span>
            ${x.basisLabel ? `<span class="pg-log-tag">依据：${esc(x.basisLabel)}${x.basisCorrect === true ? " ✓" : x.basisCorrect === false ? " ✗" : ""}</span>` : ""}
            ${x.guessedRight ? `<span class="pg-log-tag">蒙对</span>` : ""}
            ${x.waste ? `<span class="pg-log-tag bad">误扔</span>` : ""}
          </div>
          <p>${esc(x.note || "—")}${loss !== "无直接数值损失" ? " · " + esc(loss) : ""}</p>
          <small>知识点：${esc(x.agent || "—")}${(x.intel || []).length ? " · 情报：" + esc(x.intel.join(" / ")) : ""}</small>
        </div>
        <span class="pg-log-stamp ${cls}">${esc(logActionText(x.action))}</span>
      </div>`;
    }).join("");
  };
  const logHeadText = () => `第 ${focusDay || "?"} 天流水（${dayLogs.length > 8 && !expanded ? `节选 ${Math.min(8, dayLogs.length)} 单 / 共 ${dayLogs.length} 单` : `共 ${dayLogs.length} 单`}）`;
  const wrap = openPage({
    id:"pageLog",
    page:"log",
    kicker:"决策日志 · 每一单怎么走的",
    title:"上一局复盘流水",
    sub:"把上一局每一单的线索、动作和结果按时间摊开，错在哪一单、当时漏看了什么，一清二楚。",
    stamp:`共 ${log.length} 条 · 误判 ${wrong} · 漏放 ${soldBad}`,
    stampCls:"green",
    body:`
      <div class="pg-log-grid">
        <section class="pg-paper-card">
          <div class="pg-card-head"><b id="logHeadTitle">${esc(log.length ? logHeadText() : `第 ${esc(String(meta.day || "?"))} 天流水（共 0 单）`)}</b><span>按天过滤 · 可导出为 txt 文本</span></div>
          ${log.length ? `<div class="pg-log-list" id="logList">${renderRows()}</div><div class="pg-log-more" id="logMore">${dayLogs.length > 8 ? `<button class="pg-btn ghost" id="logToggle" type="button">展开全部 ${dayLogs.length} 条 ↓</button>` : ""}</div>` : `<div class="pg-empty pg-log-empty">
            <b>还没有判断记录</b>
            <p>开一局后，每一次卖 / 加工 / 扔 / 退 / 留都会记在这里；旧存档从本局开始记录。</p>
            <div class="pg-actions"><button class="pg-btn" id="logGoHome" type="button">回首页开一局</button></div>
          </div>`}
        </section>
        <aside class="pg-paper-card pg-log-side">
          <div class="pg-card-head"><b>系统自动帮你圈出的 ${Math.max(lessons.length, 3)} 个教训</b><span>本机规则</span></div>
          <div class="pg-lessons">
            ${lessons.length ? lessons.slice(0, 3).map((l, i) => `<div class="pg-lesson ${l.tone}"><b>${i + 1}. ${esc(l.title)}</b><p>${esc(l.text)}</p></div>`).join("") : `<p class="pg-muted">这一局还没有可复盘的记录。</p>`}
          </div>
          <div class="pg-log-actions">
            <button class="pg-btn dark" id="logExportTxt" type="button" ${log.length ? "" : "disabled"}>导出完整决策日志 .txt</button>
            <button class="pg-btn ghost" id="logExportJson" type="button" ${log.length ? "" : "disabled"}>导出 JSON</button>
          </div>
        </aside>
      </div>`
  });
  const gh = wrap.querySelector("#logGoHome");
  if(gh) gh.onclick = () => { sfxTap(); closeAllDrawers(); };
  const logToggle = wrap.querySelector("#logToggle");
  if(logToggle) logToggle.onclick = () => {
    sfxTap();
    expanded = !expanded;
    wrap.querySelector("#logList").innerHTML = renderRows();
    wrap.querySelector("#logHeadTitle").textContent = logHeadText();
    logToggle.textContent = expanded ? "收起，只看节选 ↑" : `展开全部 ${dayLogs.length} 条 ↓`;
  };
  if(log.length){
    wrap.querySelector("#logExportTxt").onclick = () => {
      sfxTap();
      downloadData(logToText(log, meta), `七日菜店_决策日志_${meta.season || "season"}_${Date.now()}.txt`, "text/plain;charset=utf-8");
    };
    wrap.querySelector("#logExportJson").onclick = () => {
      sfxTap();
      downloadData(JSON.stringify(logPayload(log, meta), null, 2), `七日菜店_决策日志_${meta.season || "season"}_${Date.now()}.json`, "application/json;charset=utf-8");
    };
  }
}

/* ================================================================
   9.5 能力雷达（v4.29 六维判断力画像）
================================================================ */
function openRadarPage(){
  const activeLog = S && Array.isArray(S.log) && S.log.length ? S.log : null;
  const lastHist = hist()[0];
  const histLog = lastHist && Array.isArray(lastHist.log) && lastHist.log.length ? lastHist.log : null;
  const log = activeLog || histLog || currentLog() || [];
  const sourceLabel = activeLog ? "本局记录" : (histLog ? "最近一局" : "本机历史");
  const r = radar(log);
  const hi = radarHighlights(r);
  const strong = hi.strong;
  const weak = hi.weak;
  const missingNames = hi.unscored.map(a => a.name);
  const strongHTML = strong
    ? `<div class="pg-radar-high">
        <div class="pg-radar-medal good"><b>${strong.score}</b><span>分</span></div>
        <div class="pg-radar-high-tx">
          <b>${esc(strong.name)}</b>
          <p>${esc(strong.desc)}</p>
          <small>样本 ${strong.sample} 条 · ${esc(strong.formula)}</small>
        </div>
      </div>`
    : `<div class="pg-radar-empty">
        <b>还没有出分的强项</b>
        <p>雷达按真实决策样本计算；样本少于 5 条时先留空，不拿一两条记录凑分。</p>
      </div>`;
  const weakHTML = weak
    ? `<div class="pg-radar-high">
        <div class="pg-radar-medal weak"><b>${weak.score}</b><span>分</span></div>
        <div class="pg-radar-high-tx">
          <b>建议补强：${esc(weak.name)}</b>
          <p>${esc(weak.desc)}</p>
          <small>${weak.sample} 条样本里「${esc(weak.issueLabel)}」${weak.wrong} 次 · ${esc(weak.formula)}</small>
        </div>
      </div>`
    : `<div class="pg-radar-empty">
        <b>${missingNames.length ? "先攒够样本再看补强项" : "六项都还没有出分"}</b>
        <p>${missingNames.length ? `当前样本不足：${esc(missingNames.join("、"))}（每项至少 5 条真实判断）。` : "打完一局经营，六维雷达会按真实决策自动出分。"}</p>
      </div>`;
  const wrap = openPage({
    id:"pageRadar",
    page:"radar",
    kicker:"能力雷达 · 判断力画像",
    title:"你的判断力长什么样",
    sub:"按历史判断样本汇总六个维度的表现；样本不足的维度如实标灰，不硬凑分数。",
    stamp:`${esc(sourceLabel)}<br><b>实时计算</b>`,
    stampCls:"plain",
    body:`
      <div class="pg-radar-grid">
        <section class="pg-paper-card pg-radar-main">
          <div class="pg-card-head">
            <b>六维能力雷达</b>
            <span>外圈 = 100 分 · 样本门槛 5 次 · ${esc(sourceLabel)}</span>
          </div>
          <div class="pg-radar-chart">${radarSVG(r)}</div>
          <p class="pg-radar-foot">${r.total ? `共 ${r.total} 条决策记录 · 已出分 ${r.scored} / 6 项${r.overall == null ? "" : ` · 已出分项均分 ${r.overall}`}` : "还没有决策记录，雷达要打完一局才有形状。"}。所有分数只来自本机决策日志，不改结算、不联网、不排名。</p>
        </section>
        <aside class="pg-radar-side">
          <section class="pg-paper-card pg-radar-card strong">
            <div class="pg-card-head"><b>你的强项</b><span>已出分项里最高</span></div>
            ${strongHTML}
          </section>
          <section class="pg-paper-card pg-radar-card weak">
            <div class="pg-card-head"><b>建议补强</b><span>已出分项里最低</span></div>
            ${weakHTML}
            <button class="pg-btn green pg-radar-train-btn" id="radarTrainBtn" type="button">去训练模式练这一类 →</button>
          </section>
          <div class="pg-note-box">
            <b>为什么有的格子是灰的？</b>
            样本少于 5 次时，一次蒙对或蒙错就会把比例拉得很极端，雷达图选择诚实留空。样本够了会自动出现分数，不需要刷题凑数。
            ${missingNames.length ? `<br><span class="pg-radar-miss">当前样本不足：${esc(missingNames.join("、"))}</span>` : ""}
          </div>
        </aside>
      </div>`
  });
  const trainBtn = wrap.querySelector("#radarTrainBtn");
  if(trainBtn) trainBtn.onclick = () => { sfxTap(); openTrainingPage(); };
}

/* ================================================================
   10. 市场行情
================================================================ */
function openMarketPage(){
  const lastHist = hist()[0];
  const active = S || (lastHist && Array.isArray(lastHist.priceHistory) && lastHist.priceHistory.length
    ? { season:lastHist.season, day:lastHist.day, priceMod:lastHist.priceHistory[lastHist.priceHistory.length - 1].mod, priceHistory:lastHist.priceHistory }
    : null);
  const seasonKey = (active && SEASONS[active.season]) ? active.season : "autumn";
  const season = SEASONS[seasonKey];
  const day = Math.max(1, Math.min(7, (active && active.day) || 3));
  const actualPct = active && active.priceMod != null ? Math.round(active.priceMod * 100) : null;
  const series = active ? priceSeries(active) : [];
  const chg = series.length ? todayChange(active) : null;
  const upcoming = SEASON_EVENTS.filter(e => e.season === seasonKey && e.minDay > day);
  const seasonEvents = SEASON_EVENTS.filter(e => e.season === seasonKey).sort((a, b) => a.minDay - b.minDay);
  const events = upcoming.concat(seasonEvents.filter(e => !upcoming.includes(e)));
  const W = 720, H = 286, L = 46, R = 18, T = 18, B = 44;
  const x = i => L + i * (W - L - R) / 6;
  const y = v => T + (10 - v) / 8 * (H - T - B);
  const curves = [
    { id:"leaf", name:"叶菜（看涨）", color:"#B33A2B", vals:[6.5, 6.8, 7.1, 7.6, 8.0, 8.3, 8.6], dash:"" },
    { id:"root", name:"根茎（看跌）", color:"#46512B", vals:[7.4, 7.2, 6.9, 6.7, 6.6, 6.5, 6.5], dash:"" },
    { id:"apple", name:"苹果（平稳）", color:"#7C5318", vals:[5.0, 5.05, 4.95, 5.0, 5.05, 5.15, 5.2], dash:"6 5" }
  ];
  const pathOf = vals => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const trend = c => {
    const pct = Math.round((c.vals[6] - c.vals[0]) / c.vals[0] * 100);
    return { pct, arrow:pct > 1 ? "↑" : pct < -1 ? "↓" : "→", text:`${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}% ${pct > 1 ? "↑" : pct < -1 ? "↓" : "→"}` };
  };
  const gridLines = [2, 4, 6, 8, 10].map(v => `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="rgba(74,55,40,.16)" stroke-width="1"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#6B5942">${v}</text>`).join("");
  const xLabels = Array.from({ length: 7 }, (_, i) => {
    const d = i + 1;
    const anchor = i === 0 ? "start" : i === 6 ? "end" : "middle";
    const tx = i === 0 ? x(0) - 6 : i === 6 ? x(6) + 4 : x(i);
    return `<text x="${tx.toFixed(1)}" y="${H - 14}" text-anchor="${anchor}" font-size="11.5" font-weight="700" fill="${d === day ? "#B33A2B" : "#4A3728"}">${d === day ? `第 ${d} 天（今天）` : `第 ${d} 天`}</text>`;
  }).join("");
  const lines = curves.map(c => `<path d="${pathOf(c.vals)}" fill="none" stroke="${c.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"${c.dash ? ` stroke-dasharray="${c.dash}"` : ""}/>${c.vals.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${i === day - 1 ? 4.5 : 2.6}" fill="${c.color}"/>`).join("")}`).join("");
  const todayIdx = day - 1;
  const bandX = Math.min(W - R - 56, Math.max(L, x(todayIdx) - 26));
  const todayBand = `<rect x="${bandX.toFixed(1)}" y="${T}" width="52" height="${H - T - B}" fill="rgba(179,58,43,.08)"/><text x="${(bandX + 26).toFixed(1)}" y="${T + 14}" text-anchor="middle" font-size="11" font-weight="800" fill="#B33A2B">今天</text>`;
  const insightText = upcoming.length
    ? `接下来 第 ${upcoming[0].minDay}–${upcoming[0].maxDay} 天 预告：${esc(upcoming[0].label)}。${esc(firstLine(upcoming[0].text || ""))} 菜价会被天气与运输拖着走，但潮湿环境同样会让面粉、谷物和花生更容易返潮霉变。`
    : `本季剩下的天气窗口不多了。菜价只是参考，真正决定今天囤不囤的，是货源、储存条件与风险。`;
  const eventCards = events.map(e => `<div class="pg-mkt-event">
      <span class="pg-mkt-event-ic" aria-hidden="true">${icon(/rain|dust|freeze|cold|mold/.test(e.id) ? "leaf" : /rush|switch|wrong/.test(e.id) ? "truck" : "news")}</span>
      <div><b>第 ${e.minDay}–${e.maxDay} 天 · ${esc(e.label)}</b><p>${esc(firstLine(e.text || ""))}</p></div>
    </div>`).join("") + `<div class="pg-mkt-event">
      <span class="pg-mkt-event-ic" aria-hidden="true">${icon("news")}</span>
      <div><b>${esc(season.name)}时令 · ${esc(season.tag)}</b><p>${esc(season.rule)}</p></div>
    </div>`;
  const wrap = openPage({
    id:"pageMarket",
    page:"market",
    kicker:"市场行情 · 菜价与天时",
    title:"菜价会骗人，规律不会",
    sub:"便宜可能是捡漏，也可能是来路有问题。结合 7 日菜价走势与季节事件预告，决定今天囤不囤、退不退。",
    stamp:`第 ${day} 天 · ${esc(season.name)}<br><b>${esc(season.tag)}</b>`,
    stampCls:"plain",
    body:`
      <div class="pg-mkt-grid">
        <section class="pg-paper-card pg-mkt-main">
          <div class="pg-card-head">
            <b>七日批发价走势（元 / 斤）</b>
            <span>红涨绿跌 · 示意行情${actualPct != null ? ` · 本局今日菜价 × ${actualPct}%` : ""}${chg ? `（${esc(chg.label)}）` : ""}</span>
          </div>
          <div class="pg-mkt-legend">
            ${curves.map(c => `<span><i style="background:${c.color}"></i>${esc(c.name)}</span>`).join("")}
          </div>
          <svg class="pg-mkt-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="七日批发价示意走势：叶菜看涨、根茎看跌、苹果平稳">
            ${todayBand}${gridLines}${lines}
            <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="rgba(74,55,40,.5)" stroke-width="1.5"/>
            ${xLabels}
          </svg>
          <div class="pg-mkt-trends">
            ${curves.map(c => { const t = trend(c); return `<span><b>${esc(c.name.split("（")[0])}趋势</b><em class="${t.pct > 0 ? "up" : t.pct < 0 ? "down" : "flat"}">${t.text}</em></span>`; }).join("")}
          </div>
          <div class="pg-mkt-insight"><b>今日行情解读：</b>${insightText}</div>
        </section>
        <aside class="pg-mkt-side">
          <section class="pg-paper-card">
            <div class="pg-card-head"><b>${upcoming.length ? "季节事件预告" : "季节事件回顾"}</b><span>天气影响风险</span></div>
            <div class="pg-mkt-events">${eventCards}</div>
          </section>
          <button class="pg-btn ghost pg-mkt-more-btn" id="mktInsightBtn" type="button">看明日批发价内参（仅预览）</button>
          <div class="pg-mkt-more" id="mktInsightMore" hidden>
            <b>明日内参 · 只做预告，不扣游戏数值</b>
            <p>${day >= 7 ? "今天是最后一天，明天货架会换成新一局的季节。" : `第 ${day + 1} 天仍处在「${esc(season.name)}」：${esc(nextEventText(seasonKey, day + 1))}`}</p>
            ${active && series.length ? `<p class="pg-muted">本局已记录菜价：${series.map(s => `D${s.day} × ${Math.round(s.mod * 100)}%`).join(" · ")}</p>` : ""}
          </div>
          <div class="pg-note-box">行情页只做呈现，不改判定与结算；实际卖价 = 12 × 当日倍率，四舍五入。</div>
        </aside>
      </div>`
  });
  wrap.querySelector("#mktInsightBtn").onclick = () => {
    const more = wrap.querySelector("#mktInsightMore");
    const open = more.hidden;
    more.hidden = !open;
    wrap.querySelector("#mktInsightBtn").textContent = open ? "收起明日批发价内参 ↑" : "看明日批发价内参（仅预览）";
    sfxTap();
  };
}
function nextEventText(seasonKey, day){
  const ev = SEASON_EVENTS.filter(e => e.season === seasonKey && day >= e.minDay && day <= e.maxDay);
  if(ev.length) return ev.map(e => e.label).join("、") + "；备货时给高风险货留出退路。";
  return "没有明确天气事件，按常规检查货源与储存条件即可。";
}

export {
  openAchievementsPage,
  openEndingsPage,
  openEndingDetailPage,
  openLethalEndingPage,
  renderLethalPage,
  openRulebookPage,
  openTrainingPage,
  openCoachPage,
  openSourcesPage,
  openDossierPage,
  openDossierDetailPage,
  openDecisionLogPage,
  openRadarPage,
  openMarketPage
};
