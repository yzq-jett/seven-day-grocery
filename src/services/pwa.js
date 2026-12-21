import { esc } from "../ui/dom.js";

let deferredInstall = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstall = e;
});
function installHelpByUA(){
  const ua = navigator.userAgent || "";
  if(/iPad|iPhone|iPod/.test(ua)){
    return "iPhone / iPad：用 Safari 打开本页 → 点底部「分享」→「添加到主屏幕」。";
  }
  if(/Android/.test(ua)){
    return "Android：用 Chrome 打开本页 → 右上角菜单 →「安装应用」或「添加到主屏幕」。";
  }
  return "电脑：用 Chrome / Edge 打开本页，点地址栏右侧的安装图标，或菜单 →「安装七日菜店」。需要用 http(s) 访问（本地可先起静态服务器）。";
}
function installPWA(){
  if(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches){
    showInstallHelp("已经添加到桌面了。下次从桌面图标打开，就是独立窗口。");
    return;
  }
  if(deferredInstall){
    const p = deferredInstall;
    deferredInstall = null;
    /* v4.16：安装弹窗被浏览器拦截或拒绝时，退回操作说明，保证入口点开必有反馈 */
    try{
      const r = p.prompt();
      if(r && typeof r.catch === "function") r.catch(() => showInstallHelp(installHelpByUA()));
      return;
    }catch(e){
      showInstallHelp(installHelpByUA());
      return;
    }
  }
  showInstallHelp(installHelpByUA());
}
function showInstallHelp(text){
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer">
    <h2>添加到桌面</h2>
    <p class="sub">装到桌面后可以全屏打开，断网也能玩。</p>
    <div class="rule"><b>怎么做</b>${esc(text)}</div>
    <div class="rule"><b>注意</b>直接双击 index.html（file://）时浏览器不会注册离线缓存；请用 http(s) 静态托管或 localhost 访问一次。</div>
    <p class="disclaimer">本作品为科普演示，不构成食品安全或医疗建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = () => wrap.remove();
}

/* ================================================================
   存档 / 声音
================================================================ */

export { installPWA, showInstallHelp };
