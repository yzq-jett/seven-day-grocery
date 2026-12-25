/* v4.1 模块面板（全部是抽屉）：今日小报 / 市场行情 / 供货商档案 / 店史档案馆 /
   训练模式 / 每日一局。
   约定：入口不占首页主视觉；数据全部读现有存档与数据表；不改玩法数值。
   v4.4 起诊断教练与拍照辅助拆到 ui/coach.js。 */
import { ACHIEVEMENTS } from "../data/achievements.js";
import { SEASONS, SEASON_ORDER } from "../data/copy.js";
import { ENDINGS } from "../data/endings.js";
import { ITEMS } from "../data/items.js";
import { achState } from "../game/achievements.js";
import { dailyDone, dailyRecord, emojiRows, shareLink, shareText } from "../game/daily.js";
import { sparkPath, sparkPoints, priceSeries, todayChange, seasonPreview } from "../game/market.js";
import { dossier, gallery, hist } from "../game/progress.js";
import { dateKey, dateLabel } from "../game/seed.js";
import { save, newGame, hasSave } from "../game/session.js";
import { S } from "../game/state.js";
import { supplierProfiles } from "../game/suppliers.js";
import { CATEGORIES, buildQuiz, recordAnswer, statOf } from "../game/training.js";
import { sfxPage, sfxPaper, sfxTap } from "../services/sound.js";
import { closeAllDrawers, galleryHTML, openSources, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";
import { supplierAvatar } from "./avatars.js";
import { itemSVG } from "./scenes.js";
import { openBoard } from "./community.js";
import { route } from "./router.js";
import { V410 } from "../game/v410.js";

/* ---------- 通用 ---------- */
function copyText(text){
  const fallback = () => {
    try{
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }catch(e){ return false; }
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    return navigator.clipboard.writeText(text).then(() => true).catch(fallback);
  }
  return Promise.resolve(fallback());
}
function panel(title, sub, body, cls){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer ${cls || ""}">
    <h2>${esc(title)}</h2>
    <p class="sub">${sub}</p>
    <div class="mod-body">${body}</div>
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  return wrap;
}
function paperNote(inner, cls){
  return `<div class="m-paper ${cls || ""}">${inner}</div>`;
}

/* ================================================================
   今日小报 / 顾客留言
================================================================ */
function openNotice(){
  sfxPaper();
  const note = (S && S.notice) || null;
  const season = S ? (SEASONS[S.season] || SEASONS.autumn) : null;
  const chg = S ? todayChange(S) : null;
  const day = S ? S.day : 0;
  const body = `
    <div class="m-paper m-news">
      <div class="m-news-head">
        <b>今日小报</b>
        <span>${S ? `${season.name} · 第 ${day} / 7 天` : `还没开张 · ${dateLabel(dateKey())}`}</span>
      </div>
      ${note ? `
        <p class="m-news-lead">${esc(note.text)}</p>
        <span class="m-note-sig">—— ${esc(note.sig || note.who)}</span>
        <div class="m-note-ask"><span>${icon("compass")}</span>${esc(note.ask)}</div>
        <p class="m-note-foot">线索只指向“该多看一眼的货”，不告诉你它到底是什么状态。</p>
      ` : S ? `
        <p class="m-news-lead">这一局是在 v4.1 之前开的，今天的便条没有生成。</p>
        <p class="m-note-foot">从明天清晨开始，每天都会有一张。</p>
      ` : `
        <p class="m-news-lead">店还没开门，今天的便条还没贴上来。</p>
        <p class="m-note-foot">开张后每天会有一张便条，指向当天到货里的某一件。</p>
      `}
      <div class="m-news-foot">
        <span>菜价 ${chg ? chg.label : "—"}</span>
        <span>${S && S.supplier ? "今日送货：" + esc(S.supplier.name) : "供货商未定"}</span>
      </div>
    </div>
    <p class="m-tip">小报是街坊的嘴，不是检测仪：它能提醒你“该查哪份”，但查不查、怎么判，还得你自己来。</p>`;
  panel("今日小报", "每天一张便条，指向某件货，但不点破它的真实状态。", body, "mod-drawer");
}

/* ================================================================
   市场行情
================================================================ */
function openMarket(){
  sfxPage();
  const last = hist()[0];
  const src = S || (last && Array.isArray(last.priceHistory) && last.priceHistory.length
    ? { priceHistory:last.priceHistory, season:last.season, day:last.day,
        priceMod:last.priceHistory[last.priceHistory.length - 1].mod, supplier:null }
    : null);
  if(!src){
    panel("市场行情", "开张之后才有逐日菜价。", `<p class="m-tip">行情面板会记录每天的菜价倍率、今日涨跌，以及本季还没到期的事件窗口。打完一局后，首页也能翻上一局的行情。</p>`, "mod-drawer");
    return;
  }
  const series = priceSeries(src);
  const vals = series.map(x => x.mod);
  const chg = todayChange(src);
  const pts = sparkPoints(vals, 260, 72, 6);
  const line = sparkPath(vals, 260, 72, 6);
  const preview = seasonPreview(src);
  const body = `
    <div class="m-paper m-market">
      ${!S ? `<p class="m-note-foot" style="margin:0 0 6px">上一局 · ${esc((SEASONS[src.season] || {}).name || "")} · 到第 ${src.day} 天</p>` : ``}
      <div class="m-market-top">
        <div>
          <span class="m-k">今日菜价</span>
          <b class="m-price">× ${Math.round(src.priceMod * 100)}%</b>
        </div>
        <span class="m-change ${chg.dir}">${esc(chg.label)}</span>
      </div>
      <svg class="m-spark" viewBox="0 0 260 72" role="img" aria-label="最近七天菜价走势">
        ${series.length > 1
          ? `<path d="${line}" fill="none" stroke="rgba(228,181,105,.85)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
             ${pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="3" fill="#E4B569"/>`).join("")}`
          : `<path d="M6 44h248" stroke="rgba(228,181,105,.35)" stroke-width="2" stroke-dasharray="5 6"/>
             <text x="130" y="34" text-anchor="middle" font-size="11" fill="rgba(246,240,225,.45)">第 1 天只有开张价，明天起有走势</text>`}
      </svg>
      <div class="m-spark-x">${series.map(x => `<span>D${x.day}</span>`).join("")}</div>
      <div class="m-rows">
        ${series.slice().reverse().map((x, i) => `<div class="m-row"><span>第 ${x.day} 天</span><b>× ${Math.round(x.mod * 100)}%</b></div>`).join("")}
      </div>
      <p class="m-note-foot">卖价 = 12 × 今日倍率，四舍五入。倍率高说明街坊舍得花钱，不代表货更好卖。</p>
    </div>
    <h3 class="m-h">${icon("calendar")} 季节事件预告</h3>
    ${preview.length ? `<div class="m-list">${preview.map(e => `<div class="m-list-row">
      <span class="m-win">${esc(e.window)}</span>
      <b>${esc(e.label)}</b>
    </div>`).join("")}</div>` : `<p class="m-tip">本季的事件窗口已经过完，后面的日子靠你自己看货。</p>`}
    <p class="m-tip">预告只给时间窗与事件类型，不保证一定发生；数值影响仍按游戏内结算。</p>`;
  panel("市场行情", "复用现有菜价倍率与季节事件，只做呈现，不加新数值。", body, "mod-drawer");
}

/* ================================================================
   供货商档案
================================================================ */
function openSuppliers(){
  sfxPage();
  const list = supplierProfiles();
  const today = S && S.supplier ? S.supplier.id : null;
  const body = `<div class="m-sup-list">${list.map(p => `
    <div class="m-paper m-sup ${p.id === today ? "today" : ""}">
      <div class="m-sup-head">
        <span class="m-sup-avatar" aria-hidden="true">${supplierAvatar(p.id)}</span>
        <span class="m-sup-name"><b>${esc(p.name)}</b><small>${esc(p.tag)} · ${esc(p.since)}</small></span>
        ${p.id === today ? `<em class="m-flag">今天送货</em>` : ``}
        <span class="m-lv ${p.level.tone}">${p.level.code} · ${p.level.text}</span>
      </div>
      <p class="m-sup-meta">${esc(p.desc)}</p>
      <p class="m-sup-bio">${esc(p.bio)}</p>
      ${p.lines.length ? `<div class="m-sup-lines">${p.lines.map(l => `<p>「${esc(l)}」</p>`).join("")}</div>` : ``}
      <div class="m-sup-stats">
        <div><span>信誉</span><b>${p.trust}/10</b></div>
        <div><span>问过</span><b>${p.asks}</b></div>
        <div><span>被忽悠</span><b>${p.lies}</b></div>
        <div><span>履约率</span><b>${p.rate == null ? "—" : p.rate + "%"}</b></div>
      </div>
      <div class="m-sup-goods"><span>专属货源</span>${p.goods.map(g => `<em>${esc(g)}</em>`).join("")}</div>
    </div>`).join("")}</div>
    <p class="m-tip">履约率只统计你「问供货商」的次数：他说的话里有几次是假的。问得越多，这个数越准。退货每次扣当前供货商信誉 ${V410.RETURN_TRUST_PENALTY} 点（利润 −${V410.RETURN_COST}，仅前 ${V410.RETURN_LAST_DAY} 天可退）。</p>`;
  panel("供货商档案", "三位供货商的信誉、履约历史与专属货源。", body, "mod-drawer");
}

/* ================================================================
   店史档案馆：病害档案 + 结局图鉴 + 成就 + 历史战绩
================================================================ */
function openArchive(){
  sfxPage();
  closeAllDrawers();
  const wrap = document.createElement("div");
  const all = hist();
  const years = [...new Set(all.map(x => new Date(x.ts || 0).getFullYear()).filter(Boolean))];
  const st = { season:"all", year:"all" };
  let firstDraw = true;
  document.body.appendChild(wrap);
  /* v4.19 S-4：整本档案馆为空时给出引导，并把空白分区折叠起来；
     分区标题与内容仍保留在 DOM 里，点开即可查看。 */
  const fold = (title, countText, bodyHtml, empty, hint) => {
    if(!empty) return `<h3 class="m-h">${icon(title.icon)} ${title.text} ${countText}</h3>${bodyHtml}`;
    return `<details class="arc-fold" data-arc="${title.key}">
      <summary class="m-h${title.key === "gallery" ? " arc-gal" : ""}">${icon(title.icon)} ${title.text} ${countText}<span class="arc-fold-tip">空 · 点开看引导</span></summary>
      <div class="arc-fold-body">${hint ? `<p class="arc-hint">${hint}</p>` : ""}${bodyHtml}</div>
    </details>`;
  };
  const draw = () => {
    const d = dossier(), g = gallery(), ach = achState();
    const rows = all.filter(x =>
      (st.season === "all" || x.season === st.season) &&
      (st.year === "all" || new Date(x.ts || 0).getFullYear() === st.year)
    );
    const achN = ACHIEVEMENTS.filter(a => ach[a.id] && ach[a.id].unlocked).length;
    const dosItems = Object.values(ITEMS).filter(i => i.agent && i.agent !== "—");
    const dosN = Object.keys(d).length;
    const galN = Object.keys(g).length;
    const filtered = st.season !== "all" || st.year !== "all";
    const allEmpty = all.length === 0 && dosN === 0 && achN === 0 && galN === 0;
    const histBody = rows.length ? `<div class="m-list">${rows.slice(0, 12).map(x => `<div class="m-list-row m-hist">
          <span class="m-win">${new Date(x.ts || 0).toLocaleDateString("zh-CN")}</span>
          <b>${esc(x.ending || "—")}</b>
          <em>${esc((SEASONS[x.season] || {}).name || "")} · ${esc(x.grade || "")} · 第 ${x.day || 0} 天</em>
        </div>`).join("")}</div>` : `<p class="m-tip">${filtered ? "这个筛选下还没有战绩。换一个季节或年份看看。" : "还没有战绩：完成一局经营后，这里会自动记下结局、评级与天数。"}</p>`;
    const dosBody = `<div class="m-dos">${dosItems.map(i => d[i.name]
          ? `<div class="m-dos-row"><b>${esc(i.name)}</b><span>${esc(i.agent)}</span><em class="m-src">${esc(i.source || "—")}</em></div>`
          : `<div class="m-dos-row lock"><b>？？？</b><span>送检后收录</span></div>`).join("")}</div>`;
    const achBody = `<div class="m-ach">${ACHIEVEMENTS.map(a => ach[a.id] && ach[a.id].unlocked
          ? `<span class="m-ach-on">${esc(a.title)}</span>`
          : `<span class="m-ach-off">${a.secret ? "？？？" : esc(a.title)}</span>`).join("")}</div>`;
    const galBody = galleryHTML();
    wrap.innerHTML = `<div class="drawer-mask"></div>
    <div class="drawer mod-drawer">
      <h2>店史</h2>
      <p class="sub">把病害档案、结局图鉴、成就与每一局的战绩装进同一本册子 · 可按季节与年份翻。</p>
      <div class="mod-body">
        ${allEmpty ? `<div class="arc-empty" role="status">
          <b>档案馆还是空的</b>
          <p>① 回首页点「开张」完成一局：结局图鉴与成就会记在这里；② 对局里买一次「送检」，病害档案会收录这一种；③ 每局战绩自动留档，可按季节与年份筛选。</p>
          <p class="arc-empty-tip">所有记录只在本机，不上传；下面四个空分区已折叠，点开可先看说明。</p>
        </div>` : ""}
        <div class="m-filters">
          <div class="m-filter-row">
            ${["all"].concat(SEASON_ORDER).map(k => `<button class="m-chip ${st.season === k ? "on" : ""}" data-s="${k}">${k === "all" ? "全部季节" : SEASONS[k].name}</button>`).join("")}
          </div>
          <div class="m-filter-row">
            <button class="m-chip ${st.year === "all" ? "on" : ""}" data-y="all">全部年份</button>
            ${years.map(y => `<button class="m-chip ${st.year === y ? "on" : ""}" data-y="${y}">${y}</button>`).join("")}
          </div>
        </div>

        ${fold({ key:"hist", icon:"receipt", text:"战绩" }, `${rows.length} 局`, histBody, rows.length === 0,
          "完成一局七日经营后，这里会逐局记录结局、评级与到达天数。")}

        ${fold({ key:"dos", icon:"petri", text:"病害档案" }, `${dosN} / ${dosItems.length}`, dosBody, dosN === 0,
          "对局里买一次「送检」，就会把这份货的病害收录进档案；未收录的保持「？？？」。")}

        ${fold({ key:"ach", icon:"trophy", text:"成就" }, `${achN} / ${ACHIEVEMENTS.length}`, achBody, achN === 0,
          "成就跨局累计：完成一局、判对或学会一种判断依据都会逐步解锁。")}

        ${fold({ key:"gallery", icon:"gallery", text:"结局" }, `${galN} / ${Object.keys(ENDINGS).length}`, galBody, galN === 0,
          "完成一局后解锁第一个结局；不同经营走向会点亮不同结局。")}

        <div class="m-actions"><button class="btn ghost" id="mSrc">${icon("sources")} 完整科普依据</button></div>
        <p class="disclaimer">档案里的来源徽章与对局信息层同源；战绩只保留最近 30 局。</p>
      </div>
      <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
    </div>`;
    wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
    syncDrawerClose(firstDraw);
    firstDraw = false;
    wrap.querySelectorAll(".m-chip").forEach(b => {
      b.onclick = () => {
        if(b.dataset.s) st.season = b.dataset.s;
        if(b.dataset.y) st.year = b.dataset.y === "all" ? "all" : Number(b.dataset.y);
        sfxTap(); draw();
        const on = wrap.querySelector(".m-chip.on");
        if(on) on.focus({ preventScroll:true });
      };
    });
    const src = wrap.querySelector("#mSrc");
    if(src) src.onclick = () => openSources();
  };
  draw();
}

/* ================================================================
   训练模式
================================================================ */
function openTraining(cat){
  sfxPage();
  closeAllDrawers();
  const wrap = document.createElement("div");
  document.body.appendChild(wrap);
  const quiz = { cat:cat || null, list:[], idx:0, right:0, picked:null };

  const shell = body => `<div class="drawer-mask"></div>
    <div class="drawer mod-drawer">
      <h2>训练模式</h2>
      <p class="sub">只练一类，不做经营、不动数值；答完记正确率。</p>
      <div class="mod-body">${body}</div>
      <p class="disclaimer">题目来自现有货单；训练里的「正确答案」是保守解，不等于唯一解。</p>
    </div>`;

  const bindBasics = () => {
    wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
    syncDrawerClose();
  };

  const renderPick = () => {
    wrap.innerHTML = shell(`
      <div class="m-cats">${CATEGORIES.map(c => {
        const s = statOf(c.id);
        return `<button class="m-cat" data-c="${c.id}">
          <span class="m-cat-ic">${icon(c.icon)}</span>
          <b>${esc(c.name)}</b>
          <small>${esc(c.hint)}</small>
          <em>${s.total ? `${s.right}/${s.total} · ${Math.round(s.right / s.total * 100)}%` : "还没练过"}</em>
        </button>`;
      }).join("")}</div>
      <p class="m-tip">「农残 / 清洗」覆盖农药残留（韭菜、豇豆）、漂白与保鲜剂（莲藕、荔枝、豆芽）以及打蜡、腌渍、泡发。</p>`);
    bindBasics();
    wrap.querySelectorAll(".m-cat").forEach(b => b.onclick = () => { sfxTap(); start(b.dataset.c); });
  };

  const start = cid => {
    quiz.cat = cid; quiz.idx = 0; quiz.right = 0; quiz.picked = null;
    quiz.list = buildQuiz(cid, 6);
    if(!quiz.list.length){
      wrap.innerHTML = shell(`<p class="m-tip">这一类暂时没有可出的题。</p>`);
      bindBasics(); return;
    }
    renderQ();
  };

  const renderQ = () => {
    const q = quiz.list[quiz.idx];
    const cat = CATEGORIES.find(c => c.id === quiz.cat);
    if(!q){
      const rate = Math.round(quiz.right / quiz.list.length * 100);
      wrap.innerHTML = shell(`
        <div class="m-paper m-quiz-end">
          <b>${quiz.right} / ${quiz.list.length}</b>
          <span>正确率 ${rate}% · ${esc(cat.name)}</span>
          <em>${rate >= 80 ? "这一类你已经能靠判断站住了。" : rate >= 50 ? "有一半是靠猜的，再来一组。" : "先把这一类的基础特征记住，再回来。"}</em>
        </div>
        <div class="m-actions">
          <button class="btn" id="mAgain">再练一组</button>
          <button class="btn ghost" id="mBack">换个类别</button>
        </div>`);
      bindBasics();
      wrap.querySelector("#mAgain").onclick = () => { sfxTap(); start(quiz.cat); };
      wrap.querySelector("#mBack").onclick = () => { sfxTap(); renderPick(); };
      return;
    }
    wrap.innerHTML = shell(`
      <div class="m-quiz-head">
        <span>${esc(cat.name)}</span>
        <b>${quiz.idx + 1} / ${quiz.list.length}</b>
      </div>
      <div class="m-paper m-quiz">
        <div class="m-quiz-art" aria-hidden="true">${itemSVG(q.id, { label:q.name })}</div>
        <b class="m-quiz-name">${esc(q.name)}</b>
        <p class="m-quiz-prompt">${esc(q.prompt)}</p>
        <div class="m-quiz-info">${q.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
        <div class="m-quiz-opts">
          ${q.options.map(o => `<button class="m-opt" data-a="${o.k}">${esc(o.label)}</button>`).join("")}
        </div>
        <div class="m-quiz-res" id="mRes"></div>
      </div>`);
    bindBasics();
    wrap.querySelectorAll(".m-opt").forEach(b => b.onclick = () => {
      if(quiz.picked) return;
      quiz.picked = b.dataset.a;
      const ok = quiz.picked === q.answer;
      if(ok) quiz.right++;
      recordAnswer(quiz.cat, ok);
      wrap.querySelectorAll(".m-opt").forEach(x => {
        x.disabled = true;
        if(x.dataset.a === q.answer) x.classList.add("right");
        else if(x.dataset.a === quiz.picked) x.classList.add("wrong");
      });
      const res = wrap.querySelector("#mRes");
      res.innerHTML = `<b class="${ok ? "good" : "bad"}">${ok ? "✓ 判断正确" : "✗ 判断偏了"}</b>
        <p>${esc(q.explain)}</p>
        <p class="m-quiz-know">知识点：${esc(q.agent)}</p>
        <button class="btn" id="mNext">${quiz.idx + 1 >= quiz.list.length ? "看结果" : "下一题"}</button>`;
      res.querySelector("#mNext").onclick = () => { sfxTap(); quiz.idx++; quiz.picked = null; renderQ(); };
    });
  };

  if(cat) start(cat); else renderPick();
}

/* ================================================================
   每日一局
================================================================ */
function startDaily(key){
  const k = key || dateKey();
  if(hasSave() && S){
    const ok = window.confirm(`开始 ${dateLabel(k)} 的每日一局会替换当前这一局（战绩与历史不会丢）。继续吗？`);
    if(!ok) return;
  }
  newGame(null, { mode:"daily", dateKey:k });
  save();
  closeAllDrawers();
  route();
}
function openDaily(sharedKey, opts){
  sfxPage();
  const o = opts || {};
  const key = sharedKey || dateKey();
  const isToday = key === dateKey();
  const rec = dailyRecord(key);
  const done = dailyDone(key);
  const active = !!(S && S.mode === "daily" && S.dateKey === key && !done);
  const grid = rec ? (rec.rows || []) : (active && Array.isArray(S.log) ? emojiRows(S.log) : []);
  const body = `
    <div class="m-paper m-daily">
      <div class="m-daily-head">
        <b>每日一局 · ${dateLabel(key)}</b>
        <span>${done ? (isToday ? "今日已完成" : "这一天已完成") : active ? "进行中" : "还没开始"}</span>
      </div>
      <p class="m-daily-sub">同一天进来的人，拿到的是同一批货；刷新不会换题。${isToday ? "" : "这是分享链接里的那一天。"}</p>
      ${o.fromShare ? `<p class="m-daily-share">你从分享链接进来。当前还有一局没打完，先替你留着——要进这一天，点下面的按钮。</p>` : ``}
      ${grid.length ? `<div class="m-grid">${grid.map(r => `<div>${r}</div>`).join("")}</div>` : `<p class="m-tip">还没有可以分享的判定。</p>`}
      ${rec ? `<div class="m-daily-meta">
        <span>判定 ${rec.correct}/${rec.total}</span>
        <span>评级 ${esc(rec.grade)}「${esc(rec.title)}」</span>
        <span>${esc((SEASONS[rec.season] || {}).name || rec.season)}</span>
      </div>
      <div class="m-actions">
        <button class="btn" id="mCopy">${icon("copy")} 复制分享文本（含链接）</button>
        <button class="btn ghost" id="mCopyLink">${icon("share")} 只复制链接</button>
      </div>
      <pre class="m-share-pre" id="mSharePre">${esc(shareText(rec))}</pre>
      <div class="m-share-url">${esc(shareLink(key))}</div>` : ``}
      ${!done ? `<div class="m-actions">
        <button class="btn" id="mStartDaily">${active ? "继续这一局" : "开始这一局"}</button>
      </div>` : ``}
      <div class="m-actions">
        <button class="btn ghost" id="mBoard">${icon("trophy")} 看今日榜</button>
      </div>
      ${done && S && S.mode === "daily" && S.dateKey === key ? `<p class="m-tip">这一局已经记进店史，明天会换一批货。</p>` : ``}
      <p class="m-note-foot">种子：${esc(String(active && S.seed ? S.seed : (rec && rec.seed) || "—"))} · 每日 0 点（UTC+8）换题 · 分享链接保留最近 7 天。</p>
    </div>
    <p class="m-tip">链接里带日期、种子与校验码：改日期或改种子都会校验失败，不能靠改 URL 换题。</p>`;
  const wrap = panel("每日一局", "按日期播种的七日局：同一批货，比谁判得准。", body, "mod-drawer daily-drawer");
  const cp = wrap.querySelector("#mCopy");
  if(cp) cp.onclick = () => {
    copyText(shareText(rec)).then(ok => {
      cp.innerHTML = ok ? `${icon("check")} 已复制` : `${icon("copy")} 复制失败，长按下方文本复制`;
      sfxTap();
    });
  };
  const cpl = wrap.querySelector("#mCopyLink");
  if(cpl) cpl.onclick = () => {
    copyText(shareLink(key)).then(ok => {
      cpl.innerHTML = ok ? `${icon("check")} 链接已复制` : `${icon("share")} 复制失败`;
      sfxTap();
    });
  };
  const st = wrap.querySelector("#mStartDaily");
  if(st) st.onclick = () => {
    sfxTap();
    if(active){ closeAllDrawers(); route(); }
    else startDaily(key);
  };
  const bd = wrap.querySelector("#mBoard");
  if(bd) bd.onclick = () => { sfxTap(); closeAllDrawers(); openBoard({ key }); };
}

export { copyText, openNotice, openMarket, openSuppliers, openArchive, openTraining, openDaily };
