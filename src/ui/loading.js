/* v4.26 性能：路由入口按需加载时的加载态 / 离线失败兜底 / 抽屉短延迟提示 */
import { app, esc } from "./dom.js";

let toastTimer = 0;
function showLazyToast(label){
  if(document.getElementById("lazyToast")) return;
  const t = document.createElement("div");
  t.id = "lazyToast";
  t.className = "lazy-toast";
  t.setAttribute("role", "status");
  t.setAttribute("aria-live", "polite");
  t.textContent = label ? `正在打开${label}…` : "正在打开…";
  document.body.appendChild(t);
}
function hideLazyToast(){
  const t = document.getElementById("lazyToast");
  if(t) t.remove();
}
/* 本地小 chunk 通常 50ms 内完成；超过 150ms 才显示提示，避免闪一下 */
async function withLazy(label, importer){
  toastTimer = setTimeout(() => showLazyToast(label), 150);
  try{
    return await importer();
  }finally{
    clearTimeout(toastTimer);
    hideLazyToast();
  }
}

function showBootLoading(label){
  if(!app) return;
  app.innerHTML = `<main class="boot-loading" role="status" aria-live="polite">
    <div class="boot-card">
      <span class="boot-kicker">七日菜店</span>
      <h1>${esc(label || "正在摆摊")}</h1>
      <p>正在把摊位支起来…</p>
    </div>
  </main>`;
}

function showBootError(){
  if(!app) return;
  app.innerHTML = `<main class="boot-loading" role="alert">
    <div class="boot-card">
      <span class="boot-kicker">七日菜店</span>
      <h1>页面没能打开</h1>
      <p>可能是网络断开，或新版本的资源还没缓存。请检查网络后重试；已缓存过的页面可离线打开。</p>
      <p class="boot-actions"><button class="btn boot-retry" type="button">重新加载</button><a class="btn ghost" href="./">回首页</a></p>
    </div>
  </main>`;
  const btn = app.querySelector(".boot-retry");
  if(btn) btn.addEventListener("click", () => location.reload());
}

export { showBootLoading, showBootError, showLazyToast, hideLazyToast, withLazy };
