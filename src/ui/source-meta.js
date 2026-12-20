import { SOURCES } from "../data/sources.js";
import { esc } from "./dom.js";

const SRC_LV_CLASS = { "国家标准":"lv-gb", "机构指南":"lv-org", "机构评估":"lv-org", "同行评议":"lv-paper",
  "教材":"lv-muted", "科普辟谣":"lv-muted", "地方机构":"lv-muted", "通识":"lv-muted", "暂无专项来源":"lv-none" };
const SRC_KEYWORDS = [
  { re:/科普中国/, level:"科普辟谣" },
  { re:/EFSA/, level:"机构评估" },
  { re:/USDA|UC\s?IPM|UC\s?Davis|FDA/, level:"机构指南" },
  { re:/疾控|市场监[督管]|卫健委|卫生健康委/, level:"地方机构" },
  { re:/食品卫生学|植物病理学|食品微生物学|采后生理学|《/, level:"教材" }
];
function srcMeta(it){
  const s = String((it && it.source) || "").trim();
  const cut = t => (t.length > 34 ? t.slice(0, 34) + "…" : t);
  /* 0) 货品自己写明了“暂无专项权威来源”，就按这个显示，不要硬拔高等级 */
  if(s.indexOf("暂无专项权威来源") >= 0) return { level:"暂无专项来源", label:"按采后病害通识保守表述", idx:-1, url:"" };
  if(!s || s === "—") return { level:"通识", label:"完好货，无病害判定", idx:-1, url:"" };
  /* 1) 先按出处条目精确匹配（标准号可能写成“GB x / GB y”，逐段比对） */
  for(let i = 0; i < SOURCES.length; i++){
    const x = SOURCES[i];
    const stds = String(x.std || "").split("/").map(t => t.trim()).filter(Boolean);
    if(stds.some(t => s.indexOf(t) >= 0) || (x.title && s.indexOf(x.title) >= 0) || (x.org && s.indexOf(x.org) >= 0)){
      return { level:x.level || "未分级", label:(x.std || x.org), idx:i, url:x.url || "" };
    }
  }
  /* 2) 只写了标准号：按国家标准处理，能对上条目就给跳转 */
  const gb = (s.match(/GB\s?\d{3,}(?:[.\-]\d+)*/) || [])[0];
  if(gb){
    const hit = SOURCES.findIndex(x => String(x.std || "").indexOf(gb) >= 0 || String(x.title || "").indexOf(gb) >= 0);
    return { level:"国家标准", label:gb, idx:hit, url:"" };
  }
  /* 3) 机构/教材关键词 */
  for(let i = 0; i < SRC_KEYWORDS.length; i++){
    if(SRC_KEYWORDS[i].re.test(s)) return { level:SRC_KEYWORDS[i].level, label:cut(s), idx:-1, url:"" };
  }
  return { level:"通识", label:cut(s), idx:-1, url:"" };
}
function sourceStrip(it){
  const m = srcMeta(it);
  return `<div class="oc-src">
    <span class="src-level src-pill ${SRC_LV_CLASS[m.level] || "lv-muted"}">${esc(m.level)}</span>
    <em>${esc(m.label)}</em>
    <button class="src-link" type="button" data-src="${m.idx}">看依据 ↗</button>
  </div>`;
}

export { SRC_LV_CLASS, SRC_KEYWORDS, srcMeta, sourceStrip };
