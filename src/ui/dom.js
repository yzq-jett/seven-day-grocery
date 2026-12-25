const app = document.getElementById("app");
const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

// -------- 成就面板（抽屉） --------
function downloadData(data, name, type){
  const blob = new Blob([data], { type:type || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
let lastShakeKey = "";
function shakeEl(el, key){
  if(!el) return;
  if(key && lastShakeKey === key) return;
  if(key) lastShakeKey = key;
  el.classList.remove("shake"); void el.offsetWidth;
  el.classList.add("shake"); setTimeout(() => el.classList.remove("shake"), 620);
}
/* 打印前等待字体与下一帧排版，避免异步渲染/字体替换导致打印预览空白或截断 */
function printPage(warnEl){
  if(typeof window.print !== "function"){
    if(warnEl) warnEl.hidden = false;
    return false;
  }
  const run = () => {
    try{ window.print(); }
    catch(e){ if(warnEl) warnEl.hidden = false; }
  };
  const fonts = (document.fonts && document.fonts.ready)
    ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 800))])
    : Promise.resolve();
  Promise.resolve(fonts).then(() => {
    if(typeof requestAnimationFrame === "function"){
      requestAnimationFrame(() => requestAnimationFrame(run));
    }else{
      setTimeout(run, 32);
    }
  });
  return true;
}

export { app, esc, downloadData, shakeEl, printPage };
