import { VERSION } from "../config.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { SEASONS, SEASON_COLOR, SEASON_ORDER } from "../data/copy.js";
import { DAYS, TOTAL_JUDGE } from "../data/days.js";
import { ENDINGS } from "../data/endings.js";
import { ITEMS } from "../data/items.js";
import { achCount } from "../game/achievements.js";
import { dailyDone, dailyRecord } from "../game/daily.js";
import { currentLog } from "../game/log.js";
import { dossierCount, gallery, hist, threatTotal } from "../game/progress.js";
import { pick } from "../game/random.js";
import { dateKey, dateLabel } from "../game/seed.js";
import { newGame } from "../game/session.js";
import { S, setS } from "../game/state.js";
import { installPWA } from "../services/pwa.js";
import { MUTED, setMute, sfxPage, sfxTap } from "../services/sound.js";
import { hasSave, load, readSave, save, wipe } from "../game/session.js";
import { app, esc } from "./dom.js";
import { closeAllDrawers, galleryHTML, openAchievements, openChangelog, openDecisionLog, openDossier, openDrawer, openSources } from "./drawers.js";
import { heroArt, heroTall } from "./hero.js";
import { icon } from "./icons.js";
import { openArchive, openDaily, openMarket, openNotice, openSuppliers, openTraining } from "./modules.js";
import { openCoach, openPhotoAssist } from "./coach.js";
import { openAiUsage } from "./ai-usage-ui.js";
import { openBoard, openClassroom } from "./community.js";
import { openChallenge } from "./challenge.js";
import { openClassBoard } from "./classboard.js";
import { challengeRecord } from "../game/challenge.js";
import { aiEntryHidden, openManager, setAiEntryHidden } from "./manager.js";
import { aiIntelEnabled, setAiIntelEnabled } from "../game/ai-intel-settings.js";
import { route } from "./router.js";
import { openTrial, trialDone } from "./trial.js";

function renderHome(){
  let sv = readSave();
  const hasSave = !!sv;
  let savedSeason = "autumn", savedDay = 0;
  if(sv){
    if(SEASONS[sv.season]) savedSeason = sv.season;
    if(sv.day) savedDay = sv.day;
  }
  /* v2.6 任务卡：一进首页就知道今天做什么 */
  const sk = (sv && SEASONS[sv.season]) ? sv.season : savedSeason;
  const day = (sv && sv.day) ? sv.day : 1;
  const judged = (sv && Array.isArray(sv.log))
    ? sv.log.length
    : (sv ? DAYS.slice(0, Math.max(0, day - 1)).reduce((a, d) => a + d.length, 0) + (sv.qi || 0) : 0);
  const remain = Math.max(0, TOTAL_JUDGE - judged);
  const todayN = (sv && Array.isArray(sv.queue) && sv.queue.length) ? sv.queue.length : (DAYS[day - 1] || DAYS[0]).length;
  const carriedN = (sv && Array.isArray(sv.carried)) ? sv.carried.length : 0;
  const P = (sv && typeof sv.P === "number") ? sv.P : 50;
  const T = (sv && typeof sv.T === "number") ? sv.T : 60;
  const goal = hasSave
    ? `把今天这 ${todayN} 份货判完${carriedN ? `，外加仓库里 ${carriedN} 份隔夜货` : ""}；健康、利润、信任哪条先归零，哪条就先收摊。`
    : `选好季节开张，把今天到货的 ${todayN} 份货一一拍板：卖、加工、扔、退，还是留到明天。`;
  /* v4.1：每日一局的状态（不占主视觉，只在下半段的纸签条上） */
  const dk = dateKey();
  const drec = dailyRecord(dk);
  const dRunning = !!(sv && sv.mode === "daily" && sv.dateKey === dk && !drec);
  const crec = challengeRecord(dk);
  app.innerHTML = `
  <div class="home">
    <section class="hero">
      <div class="hero-art" aria-hidden="true">
        <div class="art-wide">${heroArt()}</div>
        <div class="art-tall">${heroTall()}</div>
      </div>
      <div class="hero-scrim"></div>
      <div class="hero-bar">
        <button class="home-menu-btn" id="homeMenuBtn" aria-label="打开菜单">${icon("menu")}<span>菜单</span></button>
        <div class="hero-bar-right">
          ${aiEntryHidden() ? "" : `<button class="ai-home-btn" id="aiManagerBtn" type="button" aria-label="打开 AI 店长（本机模式，未配置模型时为本地规则）" title="AI 店长 · 本机模式（未配置模型时为本地规则）">${icon("spark")}<span>AI 店长</span><em class="ai-home-mode">本机模式</em></button>`}
          <div class="brand"><span class="dot"></span><span class="brand-tx">农学 · 植物病理 · 模拟经营</span><span class="ver">${VERSION}</span></div>
        </div>
      </div>
      <div class="hero-stage">
        <div class="hero-sheet">
          <p class="hero-kicker"><i></i>${hasSave ? `第 ${day} 天 · ${SEASONS[sk].name}` : `开张之前 · ${SEASONS[sk].name}`}</p>
          <h1>看着坏了，<br><em>其实能吃</em></h1>
          <p class="lede">七天，${Object.keys(ITEMS).length} 份货里随机来二十三次判断：<b>卖、加工、扔、退，还是赌一把留到明天。</b>有些后果，要过两三天才找上门。</p>
          <button class="trial-cta" id="trialBtn" type="button">
            <span class="tc-flag">${trialDone() ? "已完成 · 可再练一遍" : "第一次来？先走这里"}</span>
            <b>先拿一袋菜试试 · 30 秒</b>
            <small>固定一份教学货 · 不写存档 · 不计成就 · 不调 AI</small>
          </button>
          <button class="lesson-entry" id="lessonEntry" type="button">教师入口 · 校园食品安全课（本机课堂版）45 分钟 →</button>
          ${hasSave ? `<p class="hero-note">上次停在这里：今天还有 <b>${todayN}</b> 份货${carriedN ? `，外加 <b>${carriedN}</b> 份隔夜货` : ""}。</p>` : `
          <div class="season-pick">
            <div class="sp-head">选季节<span>季节不同，货坏得不一样</span></div>
            <div class="sp-grid">${SEASON_ORDER.map(k => `
              <button class="sp ${k === savedSeason ? "on" : ""}" data-s="${k}" style="--sc:${SEASON_COLOR[k]}">
                <b>${SEASONS[k].name}</b><small>${SEASONS[k].temp}</small>
              </button>`).join("")}
            </div>
            <p class="sp-note" id="spNote">${SEASONS[savedSeason].lore}</p>
          </div>`}
        </div>
        <button class="wood-sign secondary" id="startBtn" ${hasSave ? "" : `data-season="${savedSeason}"`}>
          <span class="ws-nail" aria-hidden="true"></span>
          <b>${hasSave ? "继续营业" : "开张"}</b>
          <small>第 ${hasSave ? day : 1} 天 · ${todayN} 份货 · 老手直接进</small>
        </button>
      </div>
    </section>
    <section class="home-body">
      <nav class="home-rail" aria-label="今日与档案">
        <button class="rail-item" id="railDaily">${icon("calendar")}<b>每日一局</b><small>${drec ? `已完成 · ${esc(drec.grade)}` : dRunning ? "进行中" : dateLabel(dk) + " 可开"}</small></button>
        <button class="rail-item" id="railChallenge">${icon("target")}<b>每日挑战</b><small>${crec ? `已完成 · ${crec.score} 分` : "今日 5 题 · 同题"}</small></button>
        <button class="rail-item" id="railNews">${icon("news")}<b>今日小报</b><small>便条指向一件货</small></button>
        <button class="rail-item" id="railMarket">${icon("chart")}<b>市场行情</b><small>菜价与季节预告</small></button>
        <button class="rail-item" id="railTrain">${icon("target")}<b>训练模式</b><small>只练一类</small></button>
      </nav>
      <div class="home-task" id="taskCard">
        <div class="ht-head">
          <h2>今天的店</h2>
          <span class="tc-day">第 ${day} / 7 天</span>
        </div>
        <p class="tc-goal"><b>今日目标</b>${goal}</p>
        <div class="tc-facts">
          <div class="tc-fact"><b>${todayN}</b><span>今日待判断</span></div>
          <div class="tc-fact"><b>${remain}</b><span>本局剩余判断</span></div>
          <div class="tc-fact"><b>${P}</b><span>利润 · 资金</span></div>
          <div class="tc-fact"><b>${T}</b><span>信任 · 信誉</span></div>
        </div>
        <p class="tc-meta">${esc(SEASONS[sk].rule)} · 一局 7 天 · 共 ${TOTAL_JUDGE} 次判断${hasSave ? " · 要从头再来，在菜单里选「重新开始」" : ""}</p>
      </div>
      <p class="footer-note">本作品为科普演示，不构成食品安全或医疗建议。具体判断请以权威标准与专业机构意见为准；逐条依据见菜单里的「科普依据」。</p>
    </section>
  </div>`;
  let picked = savedSeason;
  document.querySelectorAll(".sp").forEach(b => {
    b.onclick = () => {
      picked = b.dataset.s;
      document.querySelectorAll(".sp").forEach(x => x.classList.toggle("on", x === b));
      const note = document.getElementById("spNote");
      if(note) note.textContent = SEASONS[picked].lore;
      sfxTap();
    };
  });
  document.getElementById("startBtn").onclick = () => {
    sfxTap();
    if(hasSave && load()) route();
    else { newGame(picked); save(); route(); }
  };
  document.getElementById("trialBtn").onclick = () => {
    sfxTap();
    openTrial({ season: picked });
  };
  const lessonEntry = document.getElementById("lessonEntry");
  if(lessonEntry) lessonEntry.onclick = () => {
    sfxTap();
    location.href = location.pathname + "?lesson=1";
  };
  document.getElementById("homeMenuBtn").onclick = () => openHomeMenu(picked);
  const aiBtn = document.getElementById("aiManagerBtn");
  if(aiBtn) aiBtn.onclick = () => { openManager({ from:"home" }); };
  const rail = (id, fn) => {
    const b = document.getElementById(id);
    if(b) b.onclick = () => { sfxTap(); fn(); };
  };
  rail("railDaily", openDaily);
  rail("railChallenge", () => openChallenge());
  rail("railNews", openNotice);
  rail("railMarket", openMarket);
  rail("railTrain", () => openTraining());
}

/* 首页左侧菜单：次要入口全部收在这里，带数量角标 */
function showHomeEntryToast(text){
  const old = document.getElementById("hmEntryToast");
  if(old) old.remove();
  const t = document.createElement("div");
  t.id = "hmEntryToast";
  t.className = "hm-entry-toast";
  t.setAttribute("role", "status");
  t.setAttribute("aria-live", "polite");
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => { if(t.parentNode) t.remove(); }, 1900);
}

function openHomeMenu(picked){
  sfxTap();
  closeAllDrawers();
  const saved = hasSave();
  const rawSave = readSave();
  const dk = dateKey();
  const drec = dailyRecord(dk);
  const dRunning = !!(rawSave && rawSave.mode === "daily" && rawSave.dateKey === dk && !drec);
  const crec = challengeRecord(dk);
  const runLog = currentLog() || (hist()[0] && hist()[0].log) || [];
  const gN = Object.keys(gallery()).length;
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer left home-drawer">
    <h2>菜单</h2>
    <p class="sub">首屏只留主视觉与开张；其余入口都在这里。</p>
    <div class="hm-list">
      <button class="hm-item" id="hmRule"><span class="hm-ic">${icon("book")}</span><span class="hm-tx"><b>规则手册</b><small>四种状态与每天解锁的规则</small></span></button>
      <button class="hm-item" id="hmAch"><span class="hm-ic">${icon("trophy")}</span><span class="hm-tx"><b>成就</b><small>行为、收集与隐藏</small></span><span class="hm-badge d-badge">${achCount()}/${ACHIEVEMENTS.length}</span></button>
      <button class="hm-item" id="hmDos"><span class="hm-ic">${icon("petri")}</span><span class="hm-tx"><b>病害档案</b><small>送检一次，收录一种</small></span><span class="hm-badge d-badge">${dossierCount()}/${threatTotal()}</span></button>
      <button class="hm-item" id="hmGal"><span class="hm-ic">${icon("gallery")}</span><span class="hm-tx"><b>结局图鉴</b><small>${gN === 0 ? "完成一局后解锁" : "点开看当时怎么走到的"}</small></span>${gN === 0 ? "" : `<span class="hm-badge d-badge">${gN}/${Object.keys(ENDINGS).length}</span>`}</button>
      <button class="hm-item" id="hmLog"><span class="hm-ic">${icon("receipt")}</span><span class="hm-tx"><b>决策日志</b><small>上一局每一单怎么走的</small></span>${runLog.length ? `<span class="hm-badge d-badge">${runLog.length} 条</span>` : ``}</button>
      <button class="hm-item" id="hmSrc"><span class="hm-ic">${icon("sources")}</span><span class="hm-tx"><b>科普依据</b><small>16 条出处与证据等级</small></span></button>
      <button class="hm-item" id="hmUpd"><span class="hm-ic">${icon("update")}</span><span class="hm-tx"><b>更新日志</b><small>当前版本 ${VERSION}</small></span></button>
    </div>
    <h3 class="hm-h">公益课堂</h3>
    <div class="hm-list">
      <button class="hm-item" id="hmFoodClass"><span class="hm-ic">${icon("book")}</span><span class="hm-tx"><b>校园食品安全课（本机课堂版）</b><small>45 分钟 · 5 题前测 + 30 分钟七日体验 + 后测对比</small></span><span class="hm-badge d-badge">本机</span></button>
    </div>
    <h3 class="hm-h">今日与数据</h3>
    <div class="hm-list">
      <button class="hm-item" id="hmDaily"><span class="hm-ic">${icon("calendar")}</span><span class="hm-tx"><b>每日一局</b><small>按日期播种 · 同一批货</small></span>${drec ? `<span class="hm-badge d-badge">已完成</span>` : dRunning ? `<span class="hm-badge d-badge">进行中</span>` : ``}</button>
      <button class="hm-item" id="hmChallenge"><span class="hm-ic">${icon("target")}</span><span class="hm-tx"><b>每日挑战</b><small>今日 5 题短局 · 不写正式存档 · 提交分数需服务端</small></span>${crec ? `<span class="hm-badge d-badge">${crec.score} 分</span>` : `<span class="hm-badge d-badge">需服务端</span>`}</button>
      <button class="hm-item" id="hmNews"><span class="hm-ic">${icon("news")}</span><span class="hm-tx"><b>今日小报</b><small>一张便条 · 指向一件货</small></span></button>
      <button class="hm-item" id="hmMarket"><span class="hm-ic">${icon("chart")}</span><span class="hm-tx"><b>市场行情</b><small>菜价走势 · 季节预告</small></span></button>
      <button class="hm-item" id="hmSup"><span class="hm-ic">${icon("truck")}</span><span class="hm-tx"><b>供货商档案</b><small>信誉 · 履约 · 专属货源</small></span></button>
      <button class="hm-item" id="hmBoard"><span class="hm-ic">${icon("trophy")}</span><span class="hm-tx"><b>每日榜</b><small>前 20 与我的名次 · 需服务端</small></span><span class="hm-badge d-badge">需服务端</span></button>
      <button class="hm-item" id="hmClass"><span class="hm-ic">${icon("target")}</span><span class="hm-tx"><b>联网班级</b><small>需服务端 · 需服务器与外部存储 · 班级码 · 完成率与卡点</small></span><span class="hm-badge d-badge">需服务端</span></button>
      <button class="hm-item" id="hmClassBoard"><span class="hm-ic">${icon("trophy")}</span><span class="hm-tx"><b>联网班级榜</b><small>班级码 · 当日挑战分数 · 14 天 · 需服务端</small></span><span class="hm-badge d-badge">需服务端</span></button>
    </div>
    <h3 class="hm-h">档案与练习</h3>
    <div class="hm-list">
      <button class="hm-item" id="hmArchive"><span class="hm-ic">${icon("archive")}</span><span class="hm-tx"><b>店史档案馆</b><small>病害 · 结局 · 成就 · 战绩</small></span><span class="hm-badge d-badge">${gN + dossierCount() + achCount()}</span></button>
      <button class="hm-item" id="hmTrain"><span class="hm-ic">${icon("target")}</span><span class="hm-tx"><b>训练模式</b><small>真菌 / 毒素 / 农残，只练一类</small></span></button>
      <button class="hm-item" id="hmCoach"><span class="hm-ic">${icon("compass")}</span><span class="hm-tx"><b>诊断教练</b><small>本机规则诊断 + 一个追问，带来源编号</small></span><span class="hm-badge d-badge">本机模式</span></button>
      <button class="hm-item" id="hmPhoto"><span class="hm-ic">${icon("camera")}</span><span class="hm-tx"><b>拍照辅助</b><small>未配视觉模型时手动兜底 · 手动选货与症状，只列风险点，不判断能不能吃</small></span><span class="hm-badge d-badge">手动兜底</span></button>
    </div>
    <h3 class="hm-h">设置</h3>
    <div class="hm-list">
      <button class="hm-item" id="hmAiUsage"><span class="hm-ic">${icon("spark")}</span><span class="hm-tx"><b>AI 使用情况</b><small>当前模式 · 模型名 · 本次会话已用次数与上限</small></span><span class="hm-badge d-badge">本机模式</span></button>
      <button class="hm-item" id="hmAiToggle"><span class="hm-ic">${icon("spark")}</span><span class="hm-tx"><b>AI 店长入口</b><small>${aiEntryHidden() ? "已隐藏 · 首页与对局内都不显示，点一下恢复" : "已显示 · 点一下隐藏，不影响主流程"}</small></span><span class="hm-badge d-badge">${aiEntryHidden() ? "已隐藏" : "已显示"}</span></button>
      <button class="hm-item" id="hmAiIntelToggle"><span class="hm-ic">${icon("spark")}</span><span class="hm-tx"><b>AI 情报（第 4 渠道）</b><small>${aiIntelEnabled() ? "已开启 · 本地规则 · 未调用模型 · 本局生效" : "默认关闭 · 本地规则 · 未调用模型 · 关闭时不显示入口、不扣钱"}</small></span><span class="hm-badge d-badge">${aiIntelEnabled() ? "已开启" : "默认关闭"}</span></button>
      <button class="hm-item" id="hmMute"><span class="hm-ic">${icon(MUTED ? "mute" : "sound")}</span><span class="hm-tx"><b>音效</b><small>${MUTED ? "已关闭" : "已开启"} · 点一下切换</small></span></button>
      <button class="hm-item" id="hmInstall"><span class="hm-ic">${icon("install")}</span><span class="hm-tx"><b>添加到桌面</b><small>离线也能打开</small></span></button>
      ${saved ? `<button class="hm-item" id="hmRestart"><span class="hm-ic">${icon("restart")}</span><span class="hm-tx"><b>重新开始</b><small>放弃当前这一局，重新选季节</small></span></button>` : ``}
    </div>
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。具体判断请以权威标准与专业机构意见为准。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  const go = (sel, fn) => {
    const b = wrap.querySelector(sel);
    if(b) b.onclick = () => { closeAllDrawers(); fn(); };
  };
  go("#hmRule", openDrawer);
  go("#hmAch", openAchievements);
  go("#hmDos", openDossier);
  go("#hmGal", openGallery);
  go("#hmLog", openDecisionLog);
  go("#hmSrc", openSources);
  go("#hmUpd", openChangelog);
  go("#hmInstall", installPWA);
  go("#hmFoodClass", () => { location.href = location.pathname + "?lesson=1"; });
  go("#hmDaily", openDaily);
  go("#hmChallenge", () => openChallenge());
  go("#hmNews", openNotice);
  go("#hmMarket", openMarket);
  go("#hmSup", openSuppliers);
  go("#hmBoard", () => openBoard());
  go("#hmClass", () => openClassroom());
  go("#hmClassBoard", () => openClassBoard());
  go("#hmArchive", openArchive);
  go("#hmTrain", () => openTraining());
  go("#hmCoach", openCoach);
  go("#hmPhoto", openPhotoAssist);
  go("#hmAiUsage", openAiUsage);
  const mb = wrap.querySelector("#hmMute");
  if(mb) mb.onclick = () => { setMute(!MUTED); closeAllDrawers(); openHomeMenu(picked); };
  const at = wrap.querySelector("#hmAiToggle");
  if(at) at.onclick = () => { sfxTap(); const hidden = !aiEntryHidden(); setAiEntryHidden(hidden); closeAllDrawers(); document.dispatchEvent(new CustomEvent("qcr:ai-visibility")); showHomeEntryToast(hidden ? "AI 店长入口已隐藏（本机模式）" : "AI 店长入口已显示（本机模式）"); };
  const ait = wrap.querySelector("#hmAiIntelToggle");
  if(ait) ait.onclick = () => {
    sfxTap();
    const on = !aiIntelEnabled();
    setAiIntelEnabled(on);
    closeAllDrawers();
    document.dispatchEvent(new CustomEvent("qcr:ai-intel-visibility"));
    showHomeEntryToast(on ? "AI 情报已开启（默认关闭）" : "AI 情报已关闭（默认关闭）");
  };
  const rb = wrap.querySelector("#hmRestart");
  if(rb) rb.onclick = () => { wipe(); setS(null); closeAllDrawers(); renderHome(); };
}

/* 结局图鉴（首页菜单入口，复用手风琴图鉴块） */
function openGallery(){
  sfxPage();
  const g = gallery();
  const n = Object.keys(g).length;
  const len = Object.keys(ENDINGS).length;
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>结局图鉴</h2>
    <p class="sub">${n === 0 ? "完成一局后解锁" : `${n} / ${len} 已解锁`} · 点开任意结局，看当时怎么走到的。</p>
    ${galleryHTML()}
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
}

/* ---------- 互动主屏 ---------- */

export { renderHome, openHomeMenu, openGallery };
