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
import { withLazy } from "./loading.js";
import { challengeRecord } from "../game/challenge.js";
import { aiEntryHidden, setAiEntryHidden } from "../services/ai-entry-settings.js";
import { aiIntelEnabled, setAiIntelEnabled } from "../game/ai-intel-settings.js";
import { route } from "./router.js";
import { TRIAL_DONE_KEY, parseTrialDone, trialItem } from "../game/trial.js";
import { getRaw } from "../services/storage.js";
import { sceneSVG } from "./scenes.js";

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
  const bag = trialItem() || ITEMS.apple1;
  const tried = trialDone();
  /* 三态：首次 = 试吃主 / 开张文字链；已试吃 = 开张主 / 再看试吃；进行中 = 继续主 / 新局文字链 */
  const state = hasSave ? "saved" : (tried ? "tried" : "fresh");
  const primaryHTML = state === "fresh"
    ? `<button class="home-primary" id="trialBtn" type="button"><span>30 秒判断这袋菜</span><small>不写正式存档 · 不计成就 · 不调 AI</small></button>`
    : `<button class="home-primary" id="startBtn" type="button"><span>${state === "saved" ? "继续营业" : "开张"}</span><small>${state === "saved" ? `第 ${day} 天 · 今日 ${todayN} 份${carriedN ? ` + ${carriedN} 份隔夜` : ""}` : "7 天 · 23 次判断"}</small></button>`;
  const secondaryHTML = state === "fresh"
    ? `<button class="home-link" id="startBtn" type="button">跳过试吃，直接开张 →</button>`
    : state === "tried"
      ? `<button class="home-link" id="trialBtn" type="button">再看一遍试吃 →</button>`
      : `<button class="home-link" id="trialBtn" type="button">开张新的一局 →</button>`;
  app.innerHTML = `
  <div class="home v421-home v426-home">
    <section class="hero">
      <div class="hero-art" aria-hidden="true">
        <div class="art-wide">${heroArt()}</div>
        <div class="art-tall">${heroTall()}</div>
      </div>
      <div class="hero-scrim"></div>
      <div class="hero-bar">
        <button class="home-menu-btn" id="homeMenuBtn" aria-label="打开菜单">${icon("menu")}<span>菜单</span></button>
        <div class="hero-bar-right">
          ${aiEntryHidden() ? "" : `<button class="ai-home-btn" id="aiManagerBtn" type="button" aria-label="AI 店长 本机模式 · 打开 AI 店长（未配置模型时为本地规则）" title="AI 店长 · 本机模式（未配置模型时为本地规则）">${icon("spark")}<span>AI 店长</span><em class="ai-home-mode">本机模式</em></button>`}
          <div class="brand"><span class="dot"></span><span class="brand-tx">校园食品安全公益课 · 七日菜店</span><span class="ver">${VERSION}</span></div>
        </div>
      </div>
      <main class="hero-stage">
        <div class="hero-sheet">
          <h1>看着坏了，<br><em>其实能吃</em>。</h1>
        </div>
        <p class="hero-tagline">别扔错，也别吃错 · AI 观察 / 规则判定 / 人来拍板</p>
        <div class="home-stalls">
          <section class="stall stall-main" aria-label="主摊 · 七日经营">
            <div class="stall-head"><span class="stall-tag">主摊</span><b>七日经营</b></div>
            <div class="today-bag" id="taskCard">
              <div class="td-art" aria-hidden="true">${sceneSVG(bag.scene)}</div>
              <div class="td-copy">
                <p class="td-kicker">今日一袋 · 试吃固定货</p>
                <p class="td-line">表皮有磕碰，果肉没坏</p>
                <p class="td-meta">先判断，再处置 · 不写正式存档</p>
              </div>
            </div>
            <div class="hero-actions">
              ${primaryHTML}
              ${secondaryHTML}
            </div>
          </section>
          <section class="stall stall-rescue" aria-label="急诊摊 · 30 秒复核">
            <div class="stall-head"><span class="stall-tag">急诊摊</span><b>30 秒复核</b></div>
            <button class="home-rescue-card" id="railRescue" type="button" aria-label="30 秒复核 · 别扔错别吃错｜AI 只做观察，规则来判定｜3 个生活场景 · 本地零 Key 可玩 · 处置卡可打印">
              <span class="rs-hero-ic" aria-hidden="true">${icon("target")}</span>
              <span class="rs-hero-tx">
                <b>30 秒复核 · 别扔错别吃错</b><small>AI 只做观察，规则来判定</small><span class="rs-hero-sub">3 个生活场景 · 本地零 Key 可玩 · 处置卡可打印</span>
              </span>
            </button>
          </section>
          <section class="stall stall-class" aria-label="公益摊 · 校园课堂">
            <div class="stall-head"><span class="stall-tag">公益摊</span><b>校园课堂</b></div>
            <p class="home-class-title">校园公益课堂 · 匿名本机 · 可直接打印</p>
            <div class="home-class-actions">
              <button class="hc-btn hc-primary" id="lessonEntry" type="button" aria-label="进入学生课堂（前测 → 七日 → 后测）">进入学生课堂（前测 → 七日 → 后测）</button>
              <button class="hc-btn" id="homeTeacherEntry" type="button">教师报告 · 汇总回执</button>
              <button class="hc-btn" id="homeFamilyEntry" type="button">家庭带回家卡</button>
            </div>
          </section>
        </div>
      </main>
    </section>
    <section class="home-more" aria-label="更多入口">
      <div class="home-strip">
        <span class="hs-stats">59 份货 · 13 结局 · 科普演示</span>
      </div>
      <div class="home-more-fold" id="homeMoreFold">
        <button class="home-more-btn" id="homeMoreBtn" type="button" aria-expanded="false" aria-controls="homeMoreRail"><span class="hmf-ic">${icon("menu")}</span><span class="hmf-tx"><b>更多玩法</b><small>每日一局 · 每日挑战 · 今日小报 · 市场行情 · 训练模式</small></span><span class="hmf-caret" aria-hidden="true">▾</span></button>
        <div class="home-rail-wrap" id="homeMoreRail">
          <nav class="home-rail" aria-label="今日与档案">
            <button class="rail-item" id="railDaily" type="button">${icon("calendar")}<b>每日一局</b><small>${drec ? `已完成 · ${esc(drec.grade)}` : dRunning ? "进行中" : dateLabel(dk) + " 可开"}</small></button>
            <button class="rail-item" id="railChallenge" type="button">${icon("target")}<b>每日挑战</b><small>${crec ? `已完成 · ${crec.score} 分` : "今日 5 题 · 同题"}</small></button>
            <button class="rail-item" id="railNews" type="button">${icon("news")}<b>今日小报</b><small>便条指向一件货</small></button>
            <button class="rail-item" id="railMarket" type="button">${icon("chart")}<b>市场行情</b><small>菜价与季节预告</small></button>
            <button class="rail-item" id="railTrain" type="button">${icon("target")}<b>训练模式</b><small>只练一类</small></button>
          </nav>
        </div>
      </div>
      <p class="footer-note">本作品为科普演示，不构成食品安全或医疗建议。具体判断请以权威标准与专业机构意见为准；逐条依据见菜单里的「科普依据」。</p>
    </section>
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
  document.getElementById("homeMenuBtn").onclick = () => openHomeMenu(picked);
  const moreBtn = document.getElementById("homeMoreBtn"), moreFold = document.getElementById("homeMoreFold");
  if(moreBtn && moreFold) moreBtn.onclick = () => {
    sfxTap();
    const open = !moreFold.classList.contains("open");
    moreFold.classList.toggle("open", open);
    moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
  };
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
  rail("railMarket", "市场行情", () => import("./modules.js"), m => m.openMarket());
  rail("railTrain", "训练模式", () => import("./modules.js"), m => m.openTraining());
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
    item("hmLog", "receipt", "决策日志", runLog.length ? `上一局每一单怎么走的 · ${runLog.length} 条` : "上一局每一单怎么走的", "本机", "local")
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
  document.body.appendChild(wrap);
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
