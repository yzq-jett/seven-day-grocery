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

export { app, esc, downloadData, shakeEl };
