import { VERSION } from "../config.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { SEASONS, SEASON_COLOR, SEASON_ORDER } from "../data/copy.js";
import { DAYS, TOTAL_JUDGE } from "../data/days.js";
import { ENDINGS } from "../data/endings.js";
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
import { icon } from "./icons.js";
import { withLazy } from "./loading.js";
import { challengeRecord } from "../game/challenge.js";
import { aiEntryHidden, setAiEntryHidden } from "../services/ai-entry-settings.js";
import { aiIntelEnabled, setAiIntelEnabled } from "../game/ai-intel-settings.js";
import { route } from "./router.js";
import { itemSVG } from "./scenes.js";
import { TRIAL_DONE_KEY, parseTrialDone } from "../game/trial.js";
import { getRaw } from "../services/storage.js";

function trialDone(){
  try{ return parseTrialDone(getRaw(TRIAL_DONE_KEY)).done; }catch(e){ return false; }
}

function renderHome(){
  let sv = readSave();
  const hasSave = !!sv;
  let savedSeason = "autumn", savedDay = 0;
  if(sv){
    if(SEASONS[sv.season]) savedSeason = sv.season;
    if(sv.day) savedDay = sv.day;
  }
  /* v4.21 首页「一屏一件事」：一句品牌句 + 今日一袋卡 + 实心主按钮 + 文字链次入口 + 底部细带 */
  const sk = (sv && SEASONS[sv.season]) ? sv.season : savedSeason;
  const day = (sv && sv.day) ? sv.day : 1;
  const todayN = (sv && Array.isArray(sv.queue) && sv.queue.length) ? sv.queue.length : (DAYS[day - 1] || DAYS[0]).length;
  const carriedN = (sv && Array.isArray(sv.carried)) ? sv.carried.length : 0;
  const dk = dateKey();
  const drec = dailyRecord(dk);
  const dRunning = !!(sv && sv.mode === "daily" && sv.dateKey === dk && !drec);
  const crec = challengeRecord(dk);
  const tried = trialDone();
  /* 三态：首次 = 开张主 / 试吃次；已试吃 = 开张主 / 再看试吃；进行中 = 继续主 / 新局 */
  const state = hasSave ? "saved" : (tried ? "tried" : "fresh");
  const startLabel = state === "saved" ? "继续营业" : "开张营业";
  const startSub = state === "saved"
    ? `第 ${day} 天 · 今日 ${todayN} 份${carriedN ? ` + ${carriedN} 份隔夜` : ""}`
    : "7 天 · 23 次判断";
  const trialLabel = state === "saved" ? "开张新的一局" : state === "tried" ? "再看一遍试吃" : "先试吃一口";
  app.innerHTML = `
  <div class="home v427-home">
    <main class="page hero">
      <header class="topbar">
        <div class="brand">校园食品安全公益课 · 七日菜店</div>
        <div class="top-right">
          ${aiEntryHidden() ? "" : `<button class="ai-home-btn" id="aiManagerBtn" type="button" aria-label="AI 店长 本机模式 · 打开 AI 店长（未配置模型时为本地规则）" title="AI 店长 · 本机模式（未配置模型时为本地规则）">${icon("spark")}<span>AI 店长</span><em class="ai-home-mode">本机模式</em></button>`}
          <span class="ver">${VERSION}</span>
          <button class="menu-btn" id="homeMenuBtn" type="button" aria-label="打开菜单">
            <span class="menu-ic" aria-hidden="true"><i></i><i></i><i></i></span>
            <span>菜单</span>
          </button>
        </div>
      </header>

      <section class="hero-sign" aria-label="七日菜店">
        <span class="nail n1"></span><span class="nail n2"></span>
        <span class="nail n3"></span><span class="nail n4"></span>
        <div class="hero-panel">
          <span class="hero-seal" aria-hidden="true"><span>公</span><span>益</span></span>
          <h1>看着坏了，<em>其实能吃</em></h1>
          <p class="tagline">别扔错，也别吃错 · AI 观察 / 规则判定 / 人来拍板</p>
        </div>
      </section>

      <section class="cards" aria-label="三个入口">
        <button class="card rescue" id="railRescue" type="button" aria-label="急诊摊 · 30 秒复核｜先看再扔｜30 秒复核 · 别扔错别吃错｜AI 只做观察，规则来判定｜3 个生活场景 · 本地零 Key 可玩 · 处置卡可打印">
          <span class="kicker">急诊摊 · 30 秒复核</span>
          <span class="stamp" aria-hidden="true"><span>先</span><span>看</span><span>再</span><span>扔</span></span>
          <span class="rescue-body">
            <b class="rescue-title">30 秒复核 · 别扔错别吃错</b>
            <small class="rescue-sub">AI 只做观察，规则来判定</small>
            <span class="rescue-scenes">
              <span class="rescue-scene"><i>饭</i>隔夜米饭<em>看 · 闻 · 摸</em>›</span>
              <span class="rescue-scene"><i>果</i>磕碰水果<em>切开再判断</em>›</span>
              <span class="rescue-scene"><i>仁</i>变色花生<em>别只看颜色</em>›</span>
            </span>
            <span class="rescue-chips" aria-label="四个复核动作"><span>看</span><span>闻</span><span>摸</span><span>查</span></span>
            <span class="rs-hero-sub rescue-meta">3 个生活场景 · 本地零 Key 可玩 · 处置卡可打印</span>
          </span>
          <span class="rescue-foot">
            <span class="go-arrow" aria-hidden="true">→</span>
          </span>
        </button>

        <section class="card main-stall" id="taskCard" aria-label="主摊 · 七日经营">
          <div class="card-top">
            <span class="kicker">主摊 · 七日经营</span>
            <span class="side-tag">本机存档</span>
          </div>
          <div class="main-feats">
            <span class="main-feat"><b>01</b>59 份食材档案，每份都有真实依据</span>
            <span class="main-feat"><b>02</b>先看外观线索，再定处置</span>
            <span class="main-feat"><b>03</b>市集传闻与今日情报，别只听一面</span>
          </div>
          <div class="main-art-strip">
            <span class="item-art" aria-hidden="true">${itemSVG("apple1", { label:"磕碰苹果" })}</span>
            <span class="item-art" aria-hidden="true">${itemSVG("ricebowl", { label:"隔夜米饭" })}</span>
            <span class="item-art" aria-hidden="true">${itemSVG("peanut1", { label:"变色花生" })}</span>
            <small>每天 3 份货，7 天走完一局。</small>
          </div>
          <div class="mid-actions">
            <button class="btn btn-primary" id="startBtn" type="button" aria-label="${startLabel} · ${startSub}">
              <span>${startLabel}</span><span class="btn-arrow" aria-hidden="true">→</span>
            </button>
            <button class="btn btn-secondary" id="trialBtn" type="button">
              <span>${trialLabel}</span><span class="btn-arrow" aria-hidden="true">›</span>
            </button>
          </div>
          <p class="mid-stats"><b>7</b> 天 · 每天 <b>3</b> 次判断 · <b>13</b> 种结局</p>
        </section>

        <section class="card class-stall" aria-label="公益摊 · 校园课堂">
          <div class="card-top">
            <span class="kicker">公益摊 · 校园课堂</span>
          </div>
          <div class="class-body">
            <p class="class-title">校园公益课堂 · 匿名本机 · 可直接打印</p>
            <div class="class-steps" aria-label="课堂流程：前测 → 经营 → 后测">
              <span class="class-step"><b>前测 5 题</b><small>三选一</small></span>
              <span class="class-step"><b>经营 7 天</b><small>卖 / 加工 / 扔</small></span>
              <span class="class-step"><b>后测 5 题</b><small>找回执票</small></span>
            </div>
            <div class="class-topics" aria-label="课堂主题">
              <span>真菌毒素</span><span>微生物</span><span>农残清洗</span><span>天然毒素</span>
            </div>
            <div class="class-actions">
              <button class="btn btn-class-primary" id="lessonEntry" type="button" aria-label="进入学生课堂（前测 → 七日 → 后测）">
                <span>进入学生课堂（前测 → 七日 → 后测）</span><span class="btn-arrow" aria-hidden="true">→</span>
              </button>
              <button class="btn btn-class" id="homeTeacherEntry" type="button">
                <span>教师报告 · 汇总回执</span><span class="btn-arrow" aria-hidden="true">›</span>
              </button>
              <button class="btn btn-class" id="homeFamilyEntry" type="button">
                <span>家庭带回家卡</span><span class="btn-arrow" aria-hidden="true">›</span>
              </button>
            </div>
          </div>
        </section>
      </section>

      <div class="home-more-fold open" id="homeMoreFold">
        <div class="more-bar" id="homeMoreBtn" aria-expanded="true" aria-controls="homeMoreRail" aria-label="更多玩法，共 6 个">
          <span class="more-left">
            <span class="more-title">更多玩法</span>
            <span class="more-count">6 个</span>
          </span>
          <button class="more-all" id="railAll" type="button">全部玩法 · 功能总览 ›</button>
        </div>
        <div class="home-rail-wrap" id="homeMoreRail">
          <nav class="home-rail" aria-label="今日与档案">
            <button class="rail-item" id="railDaily" type="button">${icon("calendar")}<b>每日一局</b><small>${drec ? `已完成 · ${esc(drec.grade)}` : dRunning ? "进行中" : dateLabel(dk) + " 可开"}</small></button>
            <button class="rail-item" id="railChallenge" type="button">${icon("target")}<b>每日挑战</b><small>${crec ? `已完成 · ${crec.score} 分` : "今日 5 题 · 同题"}</small></button>
            <button class="rail-item" id="railNews" type="button">${icon("news")}<b>今日小报</b><small>便条指向一件货</small></button>
            <button class="rail-item" id="railMarket" type="button">${icon("chart")}<b>市场行情</b><small>菜价与季节预告</small></button>
            <button class="rail-item" id="railTrain" type="button">${icon("target")}<b>训练模式</b><small>只练一类</small></button>
            <button class="rail-item" id="railManager" type="button">${icon("spark")}<b>AI 店长</b><small>本地规则 · 零联网</small></button>
          </nav>
        </div>
      </div>

      <p class="footer footer-note">本作品为科普演示，不构成食品安全或医疗建议。具体判断请以权威标准与专业机构意见为准；逐条依据见菜单里的「科普依据」。</p>
    </main>
  </div>`;
  let picked = savedSeason;
  document.getElementById("startBtn").onclick = () => {
    sfxTap();
    if(state === "saved" && hasSave && load()) route();
    else { newGame(picked); save(); route(); }
  };
  document.getElementById("trialBtn").onclick = async () => {
    sfxTap();
    if(state === "saved"){
      wipe(); setS(null); newGame(picked); save(); route();
    }else{
      const m = await withLazy("试吃关", () => import("./trial.js"));
      m.openTrial({ season: picked });
    }
  };
  const lessonEntry = document.getElementById("lessonEntry");
  if(lessonEntry) lessonEntry.onclick = () => {
    sfxTap();
    location.href = location.pathname + "?lesson=1";
  };
  const homeTeacherEntry = document.getElementById("homeTeacherEntry");
  if(homeTeacherEntry) homeTeacherEntry.onclick = () => {
    sfxTap();
    location.href = location.pathname + "?lesson=result";
  };
  const homeFamilyEntry = document.getElementById("homeFamilyEntry");
  if(homeFamilyEntry) homeFamilyEntry.onclick = () => {
    sfxTap();
    location.href = location.pathname + "?family=1";
  };
  const rescueEntry = document.getElementById("railRescue");
  if(rescueEntry) rescueEntry.onclick = () => {
    sfxTap();
    location.href = location.pathname + "?rescue=1";
  };
  document.getElementById("homeMenuBtn").onclick = () => openOverview(picked);
  const railAll = document.getElementById("railAll");
  if(railAll) railAll.onclick = () => { sfxTap(); openOverview(picked); };
  const aiBtn = document.getElementById("aiManagerBtn");
  if(aiBtn) aiBtn.onclick = async () => {
    const m = await withLazy("AI 店长", () => import("./manager.js"));
    m.openManager({ from:"home" });
  };
  const rail = (id, label, loader, fn) => {
    const b = document.getElementById(id);
    if(b) b.onclick = async () => {
      sfxTap();
      const m = await withLazy(label, loader);
      fn(m);
    };
  };
  rail("railDaily", "每日一局", () => import("./modules.js"), m => m.openDaily());
  rail("railChallenge", "每日挑战", () => import("./challenge.js"), m => m.openChallenge());
  rail("railNews", "今日小报", () => import("./modules.js"), m => m.openNotice());
  rail("railMarket", "市场行情", () => import("./v428-pages.js"), m => m.openMarketPage());
  rail("railTrain", "训练模式", () => import("./v428-pages.js"), m => m.openTrainingPage());
  rail("railManager", "AI 店长", () => import("./manager.js"), m => m.openManager({ from:"home" }));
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

/* v4.28 原抽屉 DOM 只保留给测试用（默认隐藏），用户路径不再出现侧滑抽屉 */
function openHomeMenu(picked){
  sfxTap();
  closeAllDrawers();
  const wrap = buildLegacyMenu(picked);
  document.body.appendChild(wrap);
}
function buildLegacyMenu(picked){
  const saved = hasSave();
  const rawSave = readSave();
  const dk = dateKey();
  const drec = dailyRecord(dk);
  const dRunning = !!(rawSave && rawSave.mode === "daily" && rawSave.dateKey === dk && !drec);
  const crec = challengeRecord(dk);
  const runLog = currentLog() || (hist()[0] && hist()[0].log) || [];
  const gN = Object.keys(gallery()).length;
  const sDay = (rawSave && rawSave.day) ? rawSave.day : 1;
  const sN = (rawSave && Array.isArray(rawSave.queue) && rawSave.queue.length) ? rawSave.queue.length : (DAYS[sDay - 1] || DAYS[0]).length;
  const tried = trialDone();
  const state = saved ? "saved" : (tried ? "tried" : "fresh");
  const item = (id, ic, title, small, badge, badgeCls) =>
    `<button class="hm-item" id="${id}" type="button"><span class="hm-ic">${icon(ic)}</span><span class="hm-tx"><b>${title}</b><small>${small}</small></span>${badge ? `<span class="hm-badge d-badge${badgeCls ? ` ${badgeCls}` : ""}">${badge}</span>` : ""}</button>`;
  const group = (key, ic, title, sub, body) => `
    <div class="hm-group" data-group="${key}">
      <button class="hm-group-head" id="hmGroup${key}" type="button" aria-expanded="false" aria-controls="hmPanel${key}">
        <span class="hm-group-ic">${icon(ic)}</span>
        <span class="hm-group-tx"><b>${title}</b><small>${sub}</small></span>
        <span class="hm-caret" aria-hidden="true">▾</span>
      </button>
      <div class="hm-group-panel" id="hmPanel${key}" hidden>
        <div class="hm-list">${body}</div>
      </div>
    </div>`;
  const startBody = [
    item("hmStart", "leaf", state === "saved" ? "继续营业" : "开张", state === "saved" ? `第 ${sDay} 天 · 今日 ${sN} 份` : "7 天 · 23 次判断", "本机", "local"),
    item("hmTrial", "clock", "试吃关", "固定教学货 · 30 秒 · 不写存档", "本机", "local"),
    item("hmDaily", "calendar", "每日一局", `${drec ? `今日已完成 · ${esc(drec.grade)}` : dRunning ? "进行中" : "按日期播种"} · 同一批货`, "本机", "local"),
    item("hmChallenge", "target", "每日挑战", `${crec ? `今日已完成 · ${crec.score} 分` : "今日 5 题短局"} · 不写正式存档`, "本机", "local"),
    item("hmNews", "news", "今日小报", "一张便条 · 指向一件货", "本机", "local")
  ].join("");
  const mineBody = [
    item("hmAch", "trophy", "成就", `行为 · 收集 · 隐藏 · ${achCount()}/${ACHIEVEMENTS.length}`, "本机", "local"),
    item("hmGal", "gallery", "结局图鉴", gN === 0 ? "完成一局后解锁" : `点开看当时怎么走到的 · ${gN}/${Object.keys(ENDINGS).length}`, "本机", "local"),
    item("hmArchive", "archive", "店史档案馆", `病害 · 结局 · 成就 · 战绩 · ${gN + dossierCount() + achCount()} 条`, "本机", "local"),
    item("hmLog", "receipt", "决策日志", runLog.length ? `上一局每一单怎么走的 · ${runLog.length} 条` : "上一局每一单怎么走的", "本机", "local"),
    item("hmRadar", "target", "能力雷达", "六维判断力画像 · 真实样本", "本机", "local")
  ].join("");
  const learnBody = [
    item("hmTrain", "target", "训练模式", "真菌 / 毒素 / 农残 · 只练一类", "本机", "local"),
    item("hmCoach", "compass", "诊断教练", "本机规则诊断 + 一个追问", "本机", "local"),
    item("hmSrc", "sources", "科普依据", "16 条出处与证据等级", "本机", "local"),
    item("hmDos", "petri", "病害档案", `送检一次，收录一种 · ${dossierCount()}/${threatTotal()}`, "本机", "local"),
    item("hmMarket", "chart", "市场行情", "菜价走势 · 季节预告", "本机", "local"),
    item("hmSup", "truck", "供货商档案", "信誉 · 履约 · 专属货源", "本机", "local"),
    item("hmRule", "book", "规则手册", "四种状态与每天解锁的规则", "本机", "local"),
    item("hmPhoto", "camera", "拍照辅助", "未配视觉模型时手动选货与症状", "本机", "local")
  ].join("");
  const classBody = [
    item("hmFoodClass", "book", "校园食品安全课（本机课堂版）", "45 分钟 · 前测 + 七日体验 + 后测", "本机", "local"),
    item("hmFamily", "share", "家庭带回家卡", "3 个生活场景 · 约 3 分钟 · 不计分", "本机", "local"),
    item("hmTeacher", "file", "教师端（结果与打印报告）", "汇总 FC1- 回执 · A4 打印报告", "本机", "local"),
    item("hmFamilyLedger", "scale", "家庭反浪费账本", "本局误扔好货 · 重量与碳排估算", "本机", "local"),
    item("hmElder", "book", "社区大字版", "大字 · 高对比 · 看一袋菜与今日账本", "本机", "local"),
    item("hmRescue", "target", "30 秒复核台", "别扔错别吃错 · AI 只做观察，规则来判定", "本机", "local"),
    item("hmClass", "target", "联网班级", "班级码 · 完成率与卡点", "需服务端", "server"),
    item("hmClassBoard", "trophy", "联网班级榜", "班级 14 天挑战榜", "需服务端", "server"),
    item("hmBoard", "receipt", "每日榜", "前 20 名与我的名次", "需服务端", "server"),
    item("hmMute", MUTED ? "mute" : "sound", "音效", `${MUTED ? "已关闭" : "已开启"} · 点一下切换`, "本机", "local"),
    item("hmAiUsage", "spark", "AI 使用情况", "当前模式 · 模型名 · 会话次数", "本机", "local"),
    item("hmAiToggle", "spark", "AI 店长入口", `本机模式 · 当前${aiEntryHidden() ? "已隐藏" : "已显示"}`, "本机", "local"),
    item("hmAiIntelToggle", "spark", "AI 情报（第 4 渠道）", "本地规则 · 未调用模型 · 关闭时不显示入口", aiIntelEnabled() ? "已开启" : "默认关闭", aiIntelEnabled() ? "local" : "off"),
    item("hmUpd", "update", "更新日志", `当前版本 ${VERSION}`, "本机", "local"),
    item("hmInstall", "install", "添加到桌面", "离线也能打开", "本机", "local"),
    saved ? item("hmRestart", "restart", "重新开始", "放弃当前这一局，回首页重开", "本机", "local") : "",
    `<button class="hm-item" id="hmDisclaimer" type="button" aria-expanded="false" aria-controls="hmLegal"><span class="hm-ic">${icon("book")}</span><span class="hm-tx"><b>免责声明</b><small>科普演示 · 不构成食品安全或医疗建议</small></span><span class="hm-badge d-badge local">本机</span></button>
     <p class="hm-legal" id="hmLegal" hidden>本作品为科普演示，不构成食品安全、医疗或经营建议。具体判断请以权威标准与专业机构意见为准；逐条依据见「科普依据」。</p>`
  ].join("");
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer left home-drawer">
    <h2>菜单</h2>
    <p class="sub">四组入口 · 点开一组再选；本机能力与需服务端能力已分开标注。</p>
    <div class="hm-groups">
      ${group("Start", "target", "开始", "继续 / 开张 · 试吃 · 每日一局 · 每日挑战", startBody)}
      ${group("Mine", "archive", "我的", "成就 · 结局图鉴 · 档案馆 · 决策日志", mineBody)}
      ${group("Learn", "book", "学习", "训练 · 诊断教练 · 科普 · 病害 · 行情 · 供货商", learnBody)}
      ${group("Class", "install", "课堂与设置", "课堂 · 家庭卡 · 账本 · 大字版 · 设置", classBody)}
    </div>
  </div>`;
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  /* v4.21 手风琴：默认只露出 4 个组头；展开一组时收起其它组 */
  const heads = [...wrap.querySelectorAll(".hm-group-head")];
  heads.forEach(h => {
    h.onclick = () => {
      sfxTap();
      const willOpen = h.getAttribute("aria-expanded") !== "true";
      heads.forEach(x => {
        const on = x === h && willOpen;
        x.setAttribute("aria-expanded", on ? "true" : "false");
        const p = wrap.querySelector("#" + x.getAttribute("aria-controls"));
        if(p) p.hidden = !on;
        const g = x.closest(".hm-group");
        if(g) g.classList.toggle("open", on);
      });
    };
  });
  const go = (sel, fn) => {
    const b = wrap.querySelector(sel);
    if(b) b.onclick = () => { closeAllDrawers(); fn(); };
  };
  const goLazy = (sel, label, loader, fn) => {
    go(sel, async () => {
      const m = await withLazy(label, loader);
      fn(m);
    });
  };
  go("#hmStart", () => { if(saved && load()) route(); else { newGame(picked); save(); route(); } });
  goLazy("#hmTrial", "试吃关", () => import("./trial.js"), m => m.openTrial({ season:picked }));
  go("#hmRule", openDrawer);
  go("#hmAch", openAchievements);
  go("#hmDos", openDossier);
  go("#hmGal", openGallery);
  go("#hmLog", openDecisionLog);
  goLazy("#hmRadar", "能力雷达", () => import("./v428-pages.js"), m => m.openRadarPage());
  go("#hmSrc", openSources);
  go("#hmUpd", openChangelog);
  go("#hmInstall", installPWA);
  go("#hmFoodClass", () => { location.href = location.pathname + "?lesson=1"; });
  go("#hmFamily", () => { location.href = location.pathname + "?family=1"; });
  go("#hmTeacher", () => { location.href = location.pathname + "?lesson=result"; });
  goLazy("#hmFamilyLedger", "家庭反浪费账本", () => import("./ledger.js"), m => m.openLedger({ fromApp:true }));
  go("#hmElder", () => { location.href = location.pathname + "?elder=1"; });
  go("#hmRescue", () => { location.href = location.pathname + "?rescue=1"; });
  goLazy("#hmDaily", "每日一局", () => import("./modules.js"), m => m.openDaily());
  goLazy("#hmChallenge", "每日挑战", () => import("./challenge.js"), m => m.openChallenge());
  goLazy("#hmNews", "今日小报", () => import("./modules.js"), m => m.openNotice());
  goLazy("#hmMarket", "市场行情", () => import("./modules.js"), m => m.openMarket());
  goLazy("#hmSup", "供货商档案", () => import("./modules.js"), m => m.openSuppliers());
  goLazy("#hmBoard", "每日榜", () => import("./community.js"), m => m.openBoard());
  goLazy("#hmClass", "联网班级", () => import("./community.js"), m => m.openClassroom());
  goLazy("#hmClassBoard", "班级榜", () => import("./classboard.js"), m => m.openClassBoard());
  goLazy("#hmArchive", "店史档案馆", () => import("./modules.js"), m => m.openArchive());
  goLazy("#hmTrain", "训练模式", () => import("./modules.js"), m => m.openTraining());
  goLazy("#hmCoach", "诊断教练", () => import("./coach.js"), m => m.openCoach());
  goLazy("#hmPhoto", "拍照辅助", () => import("./coach.js"), m => m.openPhotoAssist());
  goLazy("#hmAiUsage", "AI 使用情况", () => import("./ai-usage-ui.js"), m => m.openAiUsage());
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
  const disc = wrap.querySelector("#hmDisclaimer");
  const legal = wrap.querySelector("#hmLegal");
  if(disc && legal) disc.onclick = () => {
    const open = legal.hidden;
    legal.hidden = !open;
    disc.setAttribute("aria-expanded", open ? "true" : "false");
    sfxTap();
  };
  return wrap;
}

/* ---------- v4.28 功能总览页（整页悬浮，非侧滑抽屉） ---------- */
let ovEscBound = false;
function openWip(label){
  sfxTap();
  const wrap = document.createElement("div");
  wrap.className = "wip-page";
  wrap.innerHTML = `<div class="wip-card">
    <div class="wip-kicker">功能总览 · 占位</div>
    <h1>${esc(label)}</h1>
    <p>这一块还没做完，MVP 这一版只开放经营页、今日账本与功能总览，其余入口先留纸卡占位，不留空链接。</p>
    <div class="wip-badge">第 2 批上线</div>
    <div class="wip-actions">
      <button class="paper-btn" id="wipBackOv" type="button">返回功能总览</button>
      <button class="paper-btn" id="wipHome" type="button">回首页</button>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector("#wipBackOv").onclick = () => {
    closeAllDrawers();
    openOverview(pickedSeasonCache);
  };
  wrap.querySelector("#wipHome").onclick = () => {
    closeAllDrawers();
    save();
    setS(null);
    renderHome();
  };
  wrap.querySelector("#wipBackOv").focus();
}
let pickedSeasonCache = "autumn";
function openOverview(picked){
  pickedSeasonCache = picked || pickedSeasonCache || "autumn";
  sfxTap();
  closeAllDrawers();
  const saved = hasSave();
  const rawSave = readSave();
  const dk = dateKey();
  const drec = dailyRecord(dk);
  const dRunning = !!(rawSave && rawSave.mode === "daily" && rawSave.dateKey === dk && !drec);
  const crec = challengeRecord(dk);
  const gN = Object.keys(gallery()).length;
  const sDay = (rawSave && rawSave.day) ? rawSave.day : 1;
  const sN = (rawSave && Array.isArray(rawSave.queue) && rawSave.queue.length) ? rawSave.queue.length : (DAYS[sDay - 1] || DAYS[0]).length;
  const state = saved ? "saved" : (trialDone() ? "tried" : "fresh");
  const item = (id, ic, title, small, badge, wip) =>
    `<button class="ov-item" id="${id}" type="button"${wip ? ' data-wip="1"' : ""}><span class="ov-ic">${icon(ic)}</span><span class="ov-tx"><b>${title}</b><small>${small}</small></span>${badge ? `<span class="ov-badge${wip ? " wip" : ""}">${badge}</span>` : ""}</button>`;
  const group = (key, title, sub, body, extra = "") => `
    <section class="ov-group" data-group="${key}" aria-label="${esc(title)}">
      <div class="ov-group-head"><b>${title}</b><span>${sub}</span></div>
      <div class="ov-list">${body}</div>${extra}
    </section>`;
  const startBody = [
    item("ovStart", "leaf", state === "saved" ? "继续营业" : "开张", state === "saved" ? `第 ${sDay} 天 · 今日 ${sN} 份` : "7 天 · 23 次判断"),
    item("ovTrial", "clock", "试吃关", "固定教学货 · 30 秒 · 不写存档"),
    item("ovDaily", "calendar", "每日一局", drec ? `今日已完成 · ${esc(drec.grade)}` : dRunning ? "进行中" : "按日期播种 · 同一批货"),
    item("ovChallenge", "target", "每日挑战", crec ? `今日已完成 · ${crec.score} 分` : "今日 5 题短局"),
    item("ovNews", "news", "今日小报", "一张便条 · 指向一件货")
  ].join("");
  const mineBody = [
    item("ovAch", "trophy", "成就墙", `行为 · 收集 · 隐藏 · 已点亮 ${achCount()}/${ACHIEVEMENTS.length}`, `${achCount()}/${ACHIEVEMENTS.length}`),
    item("ovGal", "gallery", "结局图鉴", gN === 0 ? "完成一局后解锁" : `已点亮 ${gN}/${Object.keys(ENDINGS).length}`, `${gN}/${Object.keys(ENDINGS).length}`),
    item("ovDossier", "petri", "病害档案", `送检一次，收录一种 · ${dossierCount()}/${threatTotal()}`, `${dossierCount()}/${threatTotal()}`),
    item("ovLog", "receipt", "决策日志", "上一局每一单怎么走的", "复盘"),
    item("ovRadar", "target", "能力雷达", "六维判断力画像 · 真实样本", "六维")
  ].join("");
  const learnBody = [
    item("ovTrain", "target", "训练模式", "真菌 / 毒素 / 农残 · 只练一类", "3 类"),
    item("ovCoach", "compass", "诊断教练", "本机规则诊断 + 一个追问", "本地"),
    item("ovSrc", "sources", "科普依据", "16 条出处与证据等级", "16 条"),
    item("ovMarket", "chart", "市场行情", "菜价走势 · 季节预告", "7 日"),
    item("ovRule", "book", "规则手册", "四种状态与每天解锁的规则", "7 条"),
    item("ovPhoto", "camera", "拍照辅助", "未配视觉模型时手动选货与症状", "手动"),
    item("ovAiManager", "spark", "AI 店长", "本机模式 · 未配置模型时为本地规则", "本机")
  ].join("");
  const classBody = [
    item("ovFoodClass", "book", "校园食品安全课", "45 分钟 · 前测 + 七日体验 + 后测"),
    item("ovTeacher", "file", "教师端", "汇总 FC1- 回执 · A4 打印报告"),
    item("ovFamily", "share", "家庭带回家卡", "3 个生活场景 · 约 3 分钟 · 不计分"),
    item("ovFamilyLedger", "scale", "家庭低碳账本", "本局误扔好货 · 重量与碳排估算"),
    item("ovElder", "book", "社区大字版", "大字 · 高对比 · 看一袋菜与今日账本"),
    item("ovRescue", "target", "30 秒复核台", "别扔错别吃错 · AI 只做观察，规则来判定"),
    item("ovClass", "target", "联网班级", "班级码 · 完成率与卡点"),
    item("ovMute", MUTED ? "mute" : "sound", "音效", MUTED ? "已关闭 · 点一下开启" : "已开启 · 点一下关闭"),
    item("ovAiIntel", "spark", "AI 情报", aiIntelEnabled() ? "已开启 · 本地规则 · 未调用模型" : "默认关闭 · 本地规则 · 未调用模型"),
    item("ovAiUsage", "spark", "AI 使用情况", "当前模式 · 模型名 · 会话次数"),
    item("ovChangelog", "update", "更新日志", `当前版本 ${VERSION}`),
    item("ovInstall", "install", "安装", "添加到桌面 · 离线也能打开"),
    `<button class="ov-item" id="ovDisclaimer" type="button" aria-expanded="false" aria-controls="ovLegal"><span class="ov-ic">${icon("book")}</span><span class="ov-tx"><b>免责声明</b><small>科普演示 · 不构成食品安全或医疗建议</small></span></button>`
  ].join("");
  const wrap = document.createElement("div");
  wrap.className = "ov-page";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-label", "功能总览");
  wrap.innerHTML = `
    <header class="ov-top">
      <div class="ov-title-wrap">
        <h1 class="ov-title">功能总览</h1>
        <span class="ov-sub">四组入口 · 全部页面可直接打开</span>
      </div>
      <button class="ov-close" id="ovClose" type="button" aria-label="关闭功能总览">关闭 ✕</button>
    </header>
    <div class="ov-groups">
      ${group("Start", "开始与今日", "开张 · 试吃 · 每日一局 · 每日挑战 · 今日小报", startBody)}
      ${group("Mine", "我的记录", "成就 · 结局图鉴 · 病害档案 · 决策日志 · 能力雷达", mineBody)}
      ${group("Learn", "学习与经营工具", "训练 · 诊断教练 · 科普依据 · 市场行情 · 规则手册 · 拍照辅助 · AI 店长", learnBody)}
      ${group("Class", "课堂、公益与设置", "校园课 · 教师端 · 家庭卡 · 低碳账本 · 大字版 · 复核台 · 联网班级 · 设置", classBody, `<p class="ov-legal" id="ovLegal" hidden>本作品为科普演示，不构成食品安全、医疗或经营建议。具体判断请以权威标准与专业机构意见为准；逐条依据见「科普依据」。</p>`)}
    </div>
    <div class="ov-foot">七日菜店 · ${esc(VERSION)} · 本机存档 · 不联网也能玩</div>`;
  /* 原抽屉 DOM 保留在总览里（隐藏）给旧测试用；用户路径不会看到抽屉 */
  const legacy = buildLegacyMenu(picked);
  legacy.classList.add("legacy-home-menu");
  legacy.setAttribute("aria-hidden", "true");
  wrap.appendChild(legacy);
  document.body.appendChild(wrap);
  const close = () => { closeAllDrawers(); };
  wrap.querySelector("#ovClose").onclick = close;
  if(!ovEscBound){
    ovEscBound = true;
    document.addEventListener("keydown", e => {
      if(e.key === "Escape" && document.querySelector(".ov-page, .wip-page")) closeAllDrawers();
    });
  }
  const closeThen = fn => () => { closeAllDrawers(); fn(); };
  const bind = (id, fn) => { const b = wrap.querySelector("#" + id); if(b) b.onclick = fn; };
  const lazy = (id, label, loader, fn) => bind(id, async () => {
    closeAllDrawers();
    const m = await withLazy(label, loader);
    fn(m);
  });
  const wip = label => closeThen(() => openWip(label));
  bind("ovStart", closeThen(() => { if(saved && load()) route(); else { newGame(picked); save(); route(); } }));
  bind("ovTrial", closeThen(async () => {
    const m = await withLazy("试吃关", () => import("./trial.js"));
    m.openTrial({ season: picked });
  }));
  lazy("ovDaily", "每日一局", () => import("./modules.js"), m => m.openDaily());
  lazy("ovChallenge", "每日挑战", () => import("./challenge.js"), m => m.openChallenge());
  lazy("ovNews", "今日小报", () => import("./modules.js"), m => m.openNotice());
  const P = () => import("./v428-pages.js");
  lazy("ovAch", "成就墙", P, m => m.openAchievementsPage());
  lazy("ovGal", "结局图鉴", P, m => m.openEndingsPage());
  lazy("ovLog", "决策日志", P, m => m.openDecisionLogPage());
  lazy("ovRadar", "能力雷达", P, m => m.openRadarPage());
  lazy("ovTrain", "训练模式", P, m => m.openTrainingPage());
  lazy("ovCoach", "诊断教练", P, m => m.openCoachPage());
  lazy("ovSrc", "科普依据", P, m => m.openSourcesPage());
  lazy("ovRule", "规则手册", P, m => m.openRulebookPage());
  lazy("ovPhoto", "拍照辅助", () => import("./coach.js"), m => m.openPhotoAssist());
  lazy("ovAiManager", "AI 店长", () => import("./manager.js"), m => m.openManager({ from:"home" }));
  lazy("ovDossier", "病害档案", P, m => m.openDossierPage());
  lazy("ovMarket", "市场行情", P, m => m.openMarketPage());
  bind("ovFoodClass", closeThen(() => { location.href = location.pathname + "?lesson=1"; }));
  bind("ovTeacher", closeThen(() => { location.href = location.pathname + "?lesson=result"; }));
  bind("ovFamily", closeThen(() => { location.href = location.pathname + "?family=1"; }));
  lazy("ovFamilyLedger", "家庭低碳账本", () => import("./ledger.js"), m => m.openLedger({ fromApp:true }));
  bind("ovElder", closeThen(() => { location.href = location.pathname + "?elder=1"; }));
  bind("ovRescue", closeThen(() => { location.href = location.pathname + "?rescue=1"; }));
  lazy("ovClass", "联网班级", () => import("./community.js"), m => m.openClassroom());
  bind("ovMute", () => { setMute(!MUTED); closeAllDrawers(); openOverview(picked); });
  bind("ovAiIntel", () => {
    const on = !aiIntelEnabled();
    setAiIntelEnabled(on);
    closeAllDrawers();
    document.dispatchEvent(new CustomEvent("qcr:ai-intel-visibility"));
    showHomeEntryToast(on ? "AI 情报已开启（默认关闭）" : "AI 情报已关闭（默认关闭）");
    openOverview(picked);
  });
  lazy("ovAiUsage", "AI 使用情况", () => import("./ai-usage-ui.js"), m => m.openAiUsage());
  bind("ovChangelog", closeThen(openChangelog));
  bind("ovInstall", closeThen(installPWA));
  const disc = wrap.querySelector("#ovDisclaimer");
  const legal = wrap.querySelector("#ovLegal");
  if(disc && legal) disc.onclick = () => {
    const open = legal.hidden;
    legal.hidden = !open;
    disc.setAttribute("aria-expanded", open ? "true" : "false");
    sfxTap();
  };
  const closeBtn = wrap.querySelector("#ovClose");
  if(closeBtn) closeBtn.focus();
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

export { renderHome, openHomeMenu, openGallery, openOverview };
