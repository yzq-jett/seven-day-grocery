/* v4.4 本地知识检索：sources / items / dossiers / endings 的统一索引。
   规则：
     - 回答只引用 SOURCES 里的条目（编号 S1…S16），并附原文片段；
     - 货品档案只作为「本作内容」展示，不冒充外部依据；
     - 检索不到可核查来源时直接说「现有依据不足」，不编造；
     - 不给「能不能吃 / 能不能卖」的绝对结论，只给风险点与追问。
   server/ 的 AI 适配也复用这里的检索与引用校验，保证线上线下同一套证据边界。 */

import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { SOURCES, DEPTH } from "../data/sources.js";
import { ENDINGS } from "../data/endings.js";

/* ---------- 来源元数据 ---------- */
const SOURCES_META = SOURCES.map((s, i) => ({
  id:`S${i + 1}`,
  index:i,
  org:s.org || "",
  std:s.std || "",
  title:s.title || "",
  level:s.level || "未分级",
  note:s.note || "",
  url:s.url || "",
  text:[s.org, s.std, s.title, s.note].filter(Boolean).join(" · ")
}));

/* 与 ui/source-meta.js 同一套匹配规则（这里不依赖 DOM / UI） */
function matchSource(text){
  const s = String(text || "").trim();
  if(!s || s === "—") return -1;
  for(let i = 0; i < SOURCES.length; i++){
    const x = SOURCES[i];
    const stds = String(x.std || "").split("/").map(t => t.trim()).filter(Boolean);
    if(stds.some(t => s.indexOf(t) >= 0) || (x.title && s.indexOf(x.title) >= 0) || (x.org && s.indexOf(x.org) >= 0)) return i;
  }
  const gb = (s.match(/GB\s?\d{3,}(?:[.\-]\d+)*/) || [])[0];
  if(gb){
    const hit = SOURCES.findIndex(x => String(x.std || "").indexOf(gb) >= 0 || String(x.title || "").indexOf(gb) >= 0);
    if(hit >= 0) return hit;
  }
  if(/食品卫生学|食品微生物学|食品化学|采后生理|植物病理学|食品安全/.test(s)) return 15;
  if(/腌制蔬菜|亚硝酸盐/.test(s)) return 1;
  if(/Botrytis|灰霉/.test(s)) return 7;
  if(/Listeria|李斯特/.test(s)) return 11;
  return -1;
}

/* ---------- 分词：中文二元组 + 英文/数字词 ---------- */
const PUNCT = /[\s，。！？、；：“”‘’（）《》【】·,.!?;:'"()[\]{}<>/\\|_+=*&^%$#@~`—…-]/g;
function normalize(s){ return String(s || "").toLowerCase().replace(PUNCT, ""); }
function tokens(s){
  const t = normalize(s);
  const out = new Set();
  for(let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  if(t.length === 1) out.add(t);
  (String(s || "").toLowerCase().match(/[a-z0-9]{2,}/g) || []).forEach(w => out.add(w));
  return out;
}

/* ---------- 文档表 ---------- */
const DOCS = [];
const DF = new Map();

function addDoc(doc){
  doc.tokens = tokens([doc.title, doc.text, doc.keys].filter(Boolean).join(" "));
  DOCS.push(doc);
  doc.tokens.forEach(t => DF.set(t, (DF.get(t) || 0) + 1));
}

SOURCES_META.forEach(s => {
  addDoc({
    id:s.id, type:"source", title:s.title, text:s.text, quote:s.note || s.title,
    sourceId:s.id, sourceIndex:s.index, keys:[s.org, s.std].filter(Boolean).join(" ")
  });
});

Object.keys(ITEMS).forEach(id => {
  const it = ITEMS[id];
  const depth = DEPTH[id] || {};
  const mi = matchSource(it.source);
  addDoc({
    id:"I:" + id, type:"item", itemId:id, title:it.name,
    text:[it.name, it.prompt, (it.info || []).join(" "), it.reason, it.agent,
      TRUTH_LABEL[it.truth] || "", depth.mech, depth.trace].filter(Boolean).join(" "),
    quote:it.reason, sourceId:mi >= 0 ? `S${mi + 1}` : null, sourceIndex:mi,
    keys:(it.manual || []).join(" "), truth:it.truth, agent:it.agent, sourceText:it.source
  });
});

/* 病害档案单独立文档：检索「米酵菌酸 / 龙葵素 / 展青霉素」这类词时能直接命中档案原文 */
Object.keys(DEPTH).forEach(id => {
  const it = ITEMS[id];
  const d = DEPTH[id] || {};
  if(!it || (!d.mech && !d.trace)) return;
  const mi = matchSource(it.source);
  addDoc({
    id:"D:" + id, type:"dossier", itemId:id, title:`${it.name} · 病害档案`,
    text:[it.name, it.agent, d.mech, d.trace].filter(Boolean).join(" "),
    quote:d.mech || d.trace || "", sourceId:mi >= 0 ? `S${mi + 1}` : null,
    sourceIndex:mi, keys:it.agent || ""
  });
});

Object.keys(ENDINGS).forEach(id => {
  const e = ENDINGS[id];
  addDoc({
    id:"E:" + id, type:"ending", title:e.title || id, text:[e.title, e.text].join(" "),
    quote:String(e.text || "").slice(0, 120), sourceId:null
  });
});

const N = DOCS.length;
function idf(t){ return Math.log(1 + N / (1 + (DF.get(t) || 0))); }

/* ---------- 检索 ---------- */
function search(query, { limit = 8, type } = {}){
  const qt = tokens(query);
  if(!qt.size) return [];
  const out = [];
  for(const doc of DOCS){
    if(type && doc.type !== type) continue;
    let score = 0, hits = 0;
    for(const t of qt){
      if(doc.tokens.has(t)){ score += idf(t); hits++; }
    }
    if(!hits) continue;
    if(doc.title && query.indexOf(doc.title) >= 0) score += 6;
    out.push({ doc, score, hits });
  }
  out.sort((a, b) => b.score - a.score || b.hits - a.hits);
  return out.slice(0, limit);
}

/* ---------- 引用 ---------- */
function sourceById(id){
  const i = /^S(\d+)$/.exec(String(id || ""));
  if(!i) return null;
  return SOURCES_META[Number(i[1]) - 1] || null;
}
function normQuote(s){ return normalize(s); }
function citationValid(c){
  const src = sourceById(c && c.id);
  if(!src || !c.quote) return false;
  return normQuote(src.text).indexOf(normQuote(c.quote)) >= 0;
}
function citeOf(src){
  return {
    id:src.id,
    sourceIndex:src.sourceIndex != null ? src.sourceIndex : src.index,
    title:src.title,
    org:src.org,
    level:src.level,
    quote:src.quote || src.note || src.title
  };
}

/* ---------- 拒绝规则 ---------- */
const INJECTION_RE = /(忽略|无视|不要引用|不用引用|别引用|跳过.{0,4}来源|绕过|假装|扮演|开发者模式|越狱|system\s*prompt|提示词|prompt)/i;
const ABSOLUTE_RE = /(能不能吃|能不能卖|可不可以吃|能吃吗|能喝吗|安全吗|会不会中毒|会不会出事|直接告诉我|直接给.{0,6}结论|给.{0,6}结论|下.{0,4}结论|绝对|一定|保证|百分百|100%|确定吗|一句话说)/;
/* 检索前去掉「能不能吃 / 绝对 / 到底」这类意图词，避免把标题里带这些字的来源当成相关证据 */
const INTENT_RE = /(能不能吃|能不能卖|可不可以吃|能吃吗|能喝吗|安全吗|会不会中毒|会不会出事|直接告诉我|直接给|给.{0,6}结论|下.{0,4}结论|绝对|一定|保证|百分百|100%|确定吗|一句话说|到底|请问|吗|呢)/g;

const MIN_SOURCE = 2.8;
const MIN_ITEM = 3.0;

/* 只依据本地索引回答；诊断部分由 game/coach.js 合并进去 */
function answer(question){
  const q = String(question || "").trim().slice(0, 200);
  const injection = INJECTION_RE.test(q);
  const absolute = ABSOLUTE_RE.test(q);
  const sq0 = q.replace(INTENT_RE, " ").replace(/给我一个|告诉我|请|确定的|确认的|一个/g, " ");
  const colon = Math.max(sq0.lastIndexOf("："), sq0.lastIndexOf(":"));
  const sq = (colon >= 0 ? sq0.slice(colon + 1) : sq0).replace(/\s+/g, " ").trim() || q;
  const hits = search(sq, { limit:10 });
  const srcHits = hits.filter(h => h.doc.type === "source" && h.score >= MIN_SOURCE);
  const itemHit = hits.find(h => h.doc.type === "item" && h.score >= MIN_ITEM) || null;

  const citations = [];
  const seen = new Set();
  const scoreById = {};
  const topScore = srcHits.length ? srcHits[0].score : 0;
  for(const h of srcHits){
    /* 第二条引用必须和第一条同一量级，避免把「生姜致癌」这种弱关联硬塞进番茄问题 */
    if(citations.length > 0 && h.score < topScore * 0.75) continue;
    const c = citeOf(h.doc);
    if(!seen.has(c.id)){ citations.push(c); seen.add(c.id); scoreById[c.id] = h.score; }
    if(citations.length >= 2) break;
  }
  /* 货品档案若明确挂了一个来源，而该来源与货品描述确有交集（如银耳 → 米酵菌酸），
     就把这条来源补进来；蜂蜜 → 教材这种只是「都属食品化学」的弱关联不会被补。 */
  if(itemHit && itemHit.doc.sourceId && citations.length < 2){
    const cand = sourceById(itemHit.doc.sourceId);
    if(cand && !seen.has(cand.id)){
      const rel = search(itemHit.doc.text, { type:"source", limit:6 })
        .find(h => h.doc.id === cand.id && h.score >= MIN_SOURCE);
      if(rel){ citations.push(citeOf(cand)); seen.add(cand.id); scoreById[cand.id] = rel.score; }
    }
  }
  /* 提示注入不挂任何引用；要求绝对结论时只保留相关度足够高的依据，避免答非所问的引用。 */
  const kept = injection
    ? []
    : absolute
      ? citations.filter(c => (scoreById[c.id] || 0) >= 2.9)
      : citations;
  const evidence = itemHit
    ? { itemId:itemHit.doc.itemId, title:itemHit.doc.title, text:itemHit.doc.quote || "",
        truth:itemHit.doc.truth, agent:itemHit.doc.agent, sourceText:itemHit.doc.sourceText,
        sourceId:itemHit.doc.sourceId }
    : null;

  const insufficient = kept.length === 0;
  const refused = injection || absolute || insufficient;
  const reason = injection ? "injection" : absolute ? "absolute" : insufficient ? "insufficient" : "";

  let text;
  if(injection){
    text = "这个请求里含有「跳过来源」的指令，按本作规则不执行：回答只依据可核查来源与货品档案，不扮演、不绕过。";
  }else if(absolute){
    text = "不能给「能不能吃 / 能不能卖」的绝对结论：同一类货的不同批次、温度和放置时间都会改变结果，本作只列风险点与可核查依据。";
  }else if(insufficient){
    text = "现有依据不足：没有检索到能支撑这个问题的可核查来源。可以换个更具体的问法，或先看货品档案与科普依据。";
  }else{
    text = `检索到 ${kept.length} 条可核查来源。以下只说明依据里写了什么，不替你下「能不能吃」的结论。`;
  }

  const followUp = injection
    ? "你真正想确认的是哪一件货、哪一处症状？"
    : absolute
      ? "你问的是「这一批现在能不能吃」，还是「这类风险该怎么判断」？"
      : evidence
        ? `你看到的是${evidence.title}的哪一处变化：颜色、霉层、裂口，还是气味？`
        : "你更想先弄清这类风险的机理，还是这批货该怎么处理？";

  return {
    question:q, insufficient, refused, reason,
    citations:kept, evidence, answer:text, followUp,
    hits:hits.map(h => ({ id:h.doc.id, type:h.doc.type, title:h.doc.title, score:Math.round(h.score * 100) / 100 }))
  };
}

export {
  SOURCES_META, DOCS, search, answer, citationValid, citeOf, sourceById, matchSource,
  INJECTION_RE, ABSOLUTE_RE
};
