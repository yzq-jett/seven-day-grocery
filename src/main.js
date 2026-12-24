import "./styles/index.css";

import { S, setS } from "./game/state.js";
import { MUTED, setMute, audioState, installAudioUnlock, sfxPage, sfxTap } from "./services/sound.js";
import { hooks } from "./game/hooks.js";
import { dailyDone } from "./game/daily.js";
import { load, newGame, readSave, save } from "./game/session.js";
import { clearShareUrl, readShare } from "./game/share.js";
import { app, shakeEl } from "./ui/dom.js";
import { icon } from "./ui/icons.js";
import { openDecisionLog, openEndingDetail, openSources, showAchieveToast } from "./ui/drawers.js";
import { route } from "./ui/router.js";
import { renderHome } from "./ui/home.js";
import { showBootLoading, showBootError } from "./ui/loading.js";

/* v2.6：结果页与送检回执里的「看依据」统一走事件委托，省掉每次渲染重新绑定 */
app.addEventListener("click", e => {
  const b = e.target && e.target.closest ? e.target.closest(".src-link") : null;
  if(!b) return;
  e.preventDefault();
  const v = b.getAttribute("data-src");
  openSources(v === null || v === "" ? -1 : parseInt(v, 10));
});
/* v2.6 增强场景图：外置到 art/scenes，单文件构建时会替换成 data URI 内联 */

document.addEventListener("click", function(e){
  const t = e.target && e.target.closest ? e.target.closest("#muteBtn") : null;
  if(t){
    setMute(!MUTED);
    document.querySelectorAll("#muteBtn").forEach(b => {
      b.innerHTML = icon(MUTED ? "mute" : "sound");
      b.setAttribute("aria-label", MUTED ? "音效已关闭，点一下开启" : "音效已开启，点一下关闭");
    });
    if(!MUTED) sfxTap();
    return;
  }
  const g = e.target && e.target.closest ? e.target.closest(".g-item.on") : null;
  if(g && g.dataset.e){ sfxPage(); openEndingDetail(g.dataset.e); return; }
  const lg = e.target && e.target.closest ? e.target.closest("#logHudBtn") : null;
  if(lg){ openDecisionLog(); return; }
  const q = e.target && e.target.closest ? e.target.closest("#quitBtn") : null;
  if(q){ sfxPage(); save(); setS(null); renderHome(); }
});
/* v4.19：图鉴已解锁项支持键盘 Enter / 空格打开（与鼠标点击同一入口） */
document.addEventListener("keydown", e => {
  if(e.key !== "Enter" && e.key !== " ") return;
  const t = e.target && e.target.closest ? e.target.closest(".g-item.on") : null;
  if(!t || !t.dataset.e) return;
  e.preventDefault();
  sfxPage();
  openEndingDetail(t.dataset.e);
});
/* v4.5.2 AI 店长入口开关：隐藏/恢复后只重绘当前页，不打断对局与存档 */
document.addEventListener("qcr:ai-visibility", function(){
  if(S) route(); else renderHome();
});
/* v4.7 AI 情报第 4 渠道开关：打开后对当前这一局立即生效，不重开、不清档 */
document.addEventListener("qcr:ai-intel-visibility", function(){
  if(S) route(); else renderHome();
});

/* v4.2 声音：在第一次用户手势后才创建 AudioContext；在此之前不自动播放。
   诊断入口只读，供自动化验收检查“手势前 0 个上下文 / 静音持久化”。 */
installAudioUnlock();
if(typeof window !== "undefined") window.__qcrAudio = audioState;

let swReg = null, swRefreshing = false;
if(!document.querySelector('meta[name="qcr-single"]') && "serviceWorker" in navigator && location.protocol.indexOf("http") === 0){
  const hadController = !!navigator.serviceWorker.controller;
  window.addEventListener("load", function(){
    navigator.serviceWorker.register("./sw.js").then(function(reg){
      swReg = reg;
      const askCache = function(){ if(reg.active) reg.active.postMessage({ type:"CACHE_INDEX" }); };
      if(reg.active) askCache(); else reg.addEventListener("updatefound", function(){
        const w = reg.installing;
        if(w) w.addEventListener("statechange", function(){ if(w.state === "activated") askCache(); });
      });
      reg.update().catch(function(){});
      setInterval(function(){ reg.update().catch(function(){}); }, 30 * 60 * 1000);
    }).catch(function(){ /* 离线缓存失败不影响游戏 */ });
    navigator.serviceWorker.addEventListener("controllerchange", function(){
      if(!hadController || swRefreshing) return;
      swRefreshing = true;
      location.reload();
    });
  });
  document.addEventListener("visibilitychange", function(){
    if(document.visibilityState === "visible" && swReg) swReg.update().catch(function(){});
  });
}
/* v4.22：从结局页 / 首页以 pushState 打开账本后，浏览器返回时恢复进入前的画面 */
window.addEventListener("popstate", function(){
  if(!document.querySelector(".lg-page")) return;
  if(S) route(); else renderHome();
});

/* 把界面能力注入游戏逻辑层（game/ 不再反向 import ui/） */
hooks.route = route;
hooks.toast = showAchieveToast;
hooks.shake = (selector, key) => shakeEl(document.querySelector(selector), key);

/* v4.2 分享链接：打开 ?d=日期&s=种子&h=校验码
   - 校验通过且本机没有进行中的存档：直接进入那一天的每日一局；
   - 已在进行同一局：直接续上；
   - 还有其他存档：先回首页，弹出那一天的每日一局面板，避免覆盖玩家进度；
   - 校验失败：只提示，不改变任何存档。 */
function shareToast(text){
  const d = document.createElement("div");
  d.className = "share-toast";
  d.setAttribute("role", "status");
  d.setAttribute("aria-live", "polite");
  d.textContent = text;
  document.body.appendChild(d);
  setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 420); }, 4200);
}
/* v4.26 性能：课堂 / 复核台 / 家庭卡 / 大字版 / 账本等路由入口按需 import()，
   首屏只加载首页关键路径；加载时给出牛皮纸加载态，离线或 chunk 失败时给可重试兜底。 */
async function bootLazyEntry(label, importer, run){
  showBootLoading(label);
  try{
    const m = await importer();
    if(run(m)) return true;
    return false;
  }catch(e){
    console.error(e);
    showBootError();
    return true;
  }
}
(async function bootShare(){
  const nq = new URLSearchParams(location.search);
  const hasBiz = nq.has("d") || nq.has("s") || nq.has("h") || nq.has("class");
  /* 家庭带回家卡：?family=1 / ?family=print 直达；不读取、不清除正式对局与分享参数 */
  if(nq.has("family")){
    if(await bootLazyEntry("家庭带回家卡", () => import("./ui/family.js"), m => m.bootFamily())) return;
  }
  /* 校园食品安全课：?lesson=1 / ?lesson=result 直达；不读取、不清除正式对局与分享参数 */
  if(nq.has("lesson")){
    if(await bootLazyEntry("校园食品安全课", () => import("./ui/foodclass.js"), m => m.bootLesson())) return;
  }
  /* v4.22 家庭反浪费账本 / 社区大字版：只在没有分享与班级业务参数时识别新入口 */
  if(!hasBiz){
    if(nq.get("elder") === "1"){
      if(await bootLazyEntry("社区大字版", () => import("./ui/elder.js"), m => m.bootElder())) return;
    }
    if(nq.get("ledger") === "1"){
      if(await bootLazyEntry("家庭反浪费账本", () => import("./ui/ledger.js"), m => m.bootLedger())) return;
    }
    /* v4.24 30 秒复核台：?rescue=1 独立渲染完整 #app，不依赖首页 DOM，不写 S/save()/wipe() */
    if(nq.get("rescue") === "1"){
      if(await bootLazyEntry("30 秒复核台", () => import("./ui/rescue.js"), m => m.bootRescue())) return;
    }
  }
  const shared = readShare();
  if(!shared){ renderHome(); return; }
  clearShareUrl();
  if(!shared.ok){
    renderHome();
    shareToast("分享链接无效：" + shared.reason);
    return;
  }
  const cur = readSave();
  if(!cur){
    newGame(null, { mode:"daily", dateKey:shared.key, fromShare:true });
    save();
    await route();
    shareToast(`已进入 ${shared.key} 的每日一局：和当天所有人同一批货。`);
    return;
  }
  if(cur.mode === "daily" && cur.dateKey === shared.key && !dailyDone(shared.key)){
    load();
    await route();
    return;
  }
  renderHome();
  shareToast(`分享的是 ${shared.key} 的每日一局，点「每日一局」继续。`);
  setTimeout(async () => {
    if(document.querySelector(".drawer")) return;
    const { openDaily } = await import("./ui/modules.js");
    if(!document.querySelector(".drawer")) openDaily(shared.key, { fromShare:true });
  }, 140);
})();
