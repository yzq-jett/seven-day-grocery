import { ITEMS } from "../data/items.js";
import { ITEM_ART } from "../data/item-art.js";
import { SCENES, SCENE_ART } from "../data/scenes.js";

function escAttr(s){
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sceneSVG(key){
  if(SCENE_ART[key]){
    return `<img class="scene-img" src="${SCENE_ART[key]}" width="900" height="600" alt="货品插画" decoding="async">`;
  }
  const f = SCENES[key];
  return `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="货品插画">${f ? f() : ""}</svg>`;
}

/* v4.28 货品插画：按货品 id 使用 public/art/items/<id>.svg（256×256），
   图片加载失败先回退旧场景图（外置或内联），仍失败则显示文字兜底占位，绝不出现破图。
   兜底占位保持同样尺寸，避免把卡片撑开或造成横向溢出。 */
function itemIdByName(name){
  if(!name) return "";
  if(ITEMS[name]) return name;
  return Object.keys(ITEMS).find(k => ITEMS[k].name === name) || "";
}

function fallbackChar(item, opts){
  const n = (item && item.name) || (opts && opts.label) || "";
  return String(n).trim().slice(0, 1) || "货";
}

function itemSVG(itemOrId, opts = {}){
  const id = typeof itemOrId === "string" ? itemOrId : (itemOrId && itemOrId.id);
  const item = (id && ITEMS[id]) || null;
  const art = id && ITEM_ART[id];
  const alt = opts.alt || "货品插画";
  const cls = ["item-art", opts.cls || ""].filter(Boolean).join(" ");
  if(!item || !art){
    return `<span class="${cls} is-fallback" role="img" aria-label="${escAttr(alt)}"><span class="item-art-fb" aria-hidden="true">${escAttr(fallbackChar(item, opts))}</span></span>`;
  }
  return `<span class="${cls}" data-item="${escAttr(id)}" data-name="${escAttr(item.name || "")}"><img class="scene-img item-art-img" src="${escAttr(art)}" width="256" height="256" alt="${escAttr(alt)}" decoding="async" data-item="${escAttr(id)}" data-scene="${escAttr(item.scene || "")}"><span class="item-art-fb" aria-hidden="true">${escAttr(fallbackChar(item, opts))}</span></span>`;
}

function handleItemArtError(img){
  const box = img.closest ? img.closest(".item-art") : null;
  if(!box || box.classList.contains("is-fallback")) return;
  const scene = img.getAttribute("data-scene") || "";
  const tried = img.getAttribute("data-fallback") === "1";
  if(!tried){
    img.setAttribute("data-fallback", "1");
    if(scene && SCENE_ART[scene]){
      img.src = SCENE_ART[scene];
      return;
    }
    if(scene && typeof SCENES[scene] === "function"){
      const alt = img.getAttribute("alt") || "货品插画";
      box.classList.add("is-fallback-old");
      box.innerHTML = `<svg class="scene-img item-art-old" viewBox="0 0 300 200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escAttr(alt)}">${SCENES[scene]()}</svg>`;
      return;
    }
  }
  box.classList.add("is-fallback");
  img.removeAttribute("src");
  img.style.display = "none";
}

function installItemArtFallback(){
  if(typeof window === "undefined" || window.__qcrItemArtFallbackBound) return;
  window.__qcrItemArtFallbackBound = true;
  window.addEventListener("error", ev => {
    const t = ev.target;
    if(t && t.tagName === "IMG" && t.classList && t.classList.contains("item-art-img")) handleItemArtError(t);
  }, true);
}
installItemArtFallback();

export { sceneSVG, itemSVG, itemIdByName, installItemArtFallback };
