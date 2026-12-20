/* v4.4 服务端 AI 路由的提示词与结果清洗
   关键约束：模型只能引用服务端检索出的 S1–S16；引用片段必须能在来源原文里找到；
   出现「能不能吃」类结论、或引用全部不可信时，退回本地答案。 */

import { ITEMS, TRUTH_LABEL } from "../src/data/items.js";
import { answer as localAnswer, search, sourceById, citationValid } from "../src/game/knowledge.js";
import { managerReply } from "../src/game/manager.js";
import { SYMPTOMS } from "../src/game/photo.js";

const MAX_QUESTION = 200;
const MAX_LOG = 3000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const VERDICT_RE = /(能吃|不能吃|可以吃|不可以吃|放心吃|能吃吗|可以卖|不能卖|绝对安全|绝对有害|一定没事|一定有事)/;
/* v4.6：店长 / 复盘输出护栏——不给处置建议、不泄露隐藏状态 */
const DISPOSAL_ADVICE_RE = /(建议|应该|最好|要不要|可以|请|直接|优先|不如|必须|千万别|别|不要|赶紧|马上).{0,12}(卖掉|卖出|卖|加工|扔掉|丢弃|扔|退货|退回|留着|先放|存放|冷藏|冷冻|食用|吃|喝|处理|处置)/;
const DISPOSAL_DIRECT_RE = /(直接卖|直接扔|直接加工|赶紧卖|赶紧扔|别卖|别吃|不要吃|不要卖|拿去卖|拿去加工|扔掉它|退货吧|留着吧|先放着|先留着|放冰箱)/;
const HIDDEN_STATE_RE = /(这(份|件|批|筐|袋)?货|当前(这份|这件)?|它).{0,10}(是|属于|为|处于|其实|实际).{0,8}(安全|临界|微生物型|毒素型|致命|无解药)/;
const HIDDEN_WORD_RE = /(真实状态|隐藏状态|隐藏的真实|\b(safe|borderline|microbe|toxin|lethal)\b)/i;

function cleanText(value, max){
  if(typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function logBrief(log){
  if(!Array.isArray(log)) return "";
  return log.slice(-23).map(x => {
    if(!x) return "";
    return `${x.day || "?"}日 ${cleanText(x.id, 16)} ${cleanText(x.truth, 12)} ${cleanText(x.action, 8)} ${x.correct ? "对" : "错"}`;
  }).filter(Boolean).join("；").slice(0, MAX_LOG);
}

function buildPrompt(question, log){
  const hits = search(question, { limit:8 });
  const refs = [];
  hits.forEach(h => {
    if(h.doc.type === "source"){
      const s = sourceById(h.doc.id);
      if(s) refs.push(`[${s.id}] ${s.title}｜${s.note || s.title}`);
    }else if(h.doc.type === "item"){
      refs.push(`[货品档案] ${h.doc.title}｜${h.doc.quote || ""}`);
    }
  });
  const logText = logBrief(log);
  return [
    "你是「七日菜店」的诊断助手，只做风险点与依据说明，不做聊天陪聊。",
    "只能使用下面给出的资料回答；不得使用资料之外的知识，不得编造来源。",
    "每条结论必须带来源编号（如 S1）与资料原文片段；引用片段必须是资料中的原文子串。",
    "不得给出「能不能吃 / 能不能卖」的结论，不得说绝对安全或绝对有害。",
    "检索不到可核查来源时，必须 insufficient=true 且 citations 为空。",
    refs.length ? "资料：\n" + refs.join("\n") : "资料：无",
    logText ? "本局决策摘要：\n" + logText : "",
    "只输出 JSON：{\"insufficient\":boolean,\"diagnosis\":\"不超过120字\",\"citations\":[{\"id\":\"S1\",\"quote\":\"原文片段\"}],\"followUp\":\"一个追问\"}",
    "问题：" + question
  ].filter(Boolean).join("\n\n");
}

function parseJSON(text){
  if(!text) return null;
  try{ return JSON.parse(text); }catch(e){}
  const m = /\{[\s\S]*\}/.exec(String(text));
  if(!m) return null;
  try{ return JSON.parse(m[0]); }catch(e){ return null; }
}

/* 校验并清洗模型输出；返回 { answer, citations, rejected, insufficient }
   v4.6：options.requireCitations=false 时允许没有引用（店长 / 复盘），其余护栏完全复用 */
function sanitizeModel(raw, question, opts = {}){
  const data = parseJSON(raw);
  if(!data || typeof data !== "object") throw new Error("模型没有返回可解析的 JSON");
  const diagnosis = cleanText(data.diagnosis, 400);
  const followUp = cleanText(data.followUp, 120);
  const list = Array.isArray(data.citations) ? data.citations.slice(0, 4) : [];
  const citations = [];
  const seen = new Set();
  let rejected = 0;
  for(const c of list){
    const id = cleanText(c && c.id, 8).toUpperCase();
    const quote = cleanText(c && c.quote, 160);
    if(!citationValid({ id, quote }) || seen.has(id)){ rejected++; continue; }
    const src = sourceById(id);
    citations.push({ id, sourceIndex:src.index, title:src.title, org:src.org, level:src.level, quote });
    seen.add(id);
    if(citations.length >= 3) break;
  }
  const requireCitations = opts.requireCitations !== false;
  const insufficient = Boolean(data.insufficient) || !diagnosis || (requireCitations && citations.length === 0);
  if(VERDICT_RE.test(diagnosis) || VERDICT_RE.test(followUp)) throw new Error("模型给出了绝对结论");
  return { answer:diagnosis, citations, rejected, insufficient, followUp };
}

/* ---------- v4.6 店长 / 复盘：输入裁剪（只允许页面可见信息） ---------- */
function strList(value, maxItems, maxLen){
  if(!Array.isArray(value)) return [];
  return value.slice(0, maxItems).map(x => cleanText(x, maxLen)).filter(Boolean);
}
function boundedInt(value, min, max, fallback = 0){
  const n = Number(value);
  if(!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeManagerContext(raw){
  const r = raw && typeof raw === "object" ? raw : {};
  const stats = r.stats && typeof r.stats === "object" ? r.stats : {};
  const q = r.queue && typeof r.queue === "object" ? r.queue : {};
  const lg = r.ledger && typeof r.ledger === "object" ? r.ledger : {};
  const itemRaw = r.item && typeof r.item === "object" ? r.item : null;
  const item = itemRaw ? {
    name:cleanText(itemRaw.name, 40),
    prompt:cleanText(itemRaw.prompt, 240),
    info:strList(itemRaw.info, 3, 80),
    intel:strList(itemRaw.intel, 3, 40)
  } : null;
  const actions = Array.isArray(r.actions) ? r.actions.slice(-23).map(x => {
    if(!x || typeof x !== "object") return null;
    return {
      day:boundedInt(x.day, 0, 7),
      name:cleanText(x.name, 40),
      actionLabel:cleanText(x.actionLabel, 16),
      correct:!!x.correct,
      waste:!!x.waste,
      deltaText:cleanText(x.deltaText, 80)
    };
  }).filter(Boolean) : [];
  return {
    day:boundedInt(r.day, 0, 7),
    phase:cleanText(r.phase, 16) || "day",
    season:cleanText(r.season, 16),
    mode:cleanText(r.mode, 16),
    stats:{
      H:boundedInt(stats.H, 0, 100),
      P:boundedInt(stats.P, 0, 100),
      T:boundedInt(stats.T, 0, 100)
    },
    queue:{
      length:boundedInt(q.length, 0, 50),
      index:boundedInt(q.index, 0, 50),
      remaining:boundedInt(q.remaining, 0, 50),
      carried:boundedInt(q.carried, 0, 50)
    },
    item:item && item.name ? item : null,
    ledger:{
      sold:boundedInt(lg.sold, 0, 999),
      dumped:boundedInt(lg.dumped, 0, 999),
      intelSpent:boundedInt(lg.intelSpent, 0, 9999)
    },
    actions
  };
}

function sanitizeReviewContext(raw){
  const r = raw && typeof raw === "object" ? raw : {};
  const sm = r.summary && typeof r.summary === "object" ? r.summary : {};
  const lg = r.ledger && typeof r.ledger === "object" ? r.ledger : {};
  const stats = r.stats && typeof r.stats === "object" ? r.stats : {};
  const mistakes = Array.isArray(r.mistakes) ? r.mistakes.slice(0, 10).map(m => {
    if(!m || typeof m !== "object") return null;
    return {
      name:cleanText(m.name, 40),
      actionLabel:cleanText(m.actionLabel, 16),
      waste:!!m.waste,
      deltaText:cleanText(m.deltaText, 80)
    };
  }).filter(Boolean) : [];
  const actions = Array.isArray(r.actions) ? r.actions.slice(-23).map(x => {
    if(!x || typeof x !== "object") return null;
    return {
      name:cleanText(x.name, 40),
      actionLabel:cleanText(x.actionLabel, 16),
      waste:!!x.waste,
      deltaText:cleanText(x.deltaText, 80)
    };
  }).filter(Boolean) : [];
  return {
    day:boundedInt(r.day, 0, 7),
    season:cleanText(r.season, 16),
    mode:cleanText(r.mode, 16),
    summary:{
      total:boundedInt(sm.total, 0, 50),
      correct:boundedInt(sm.correct, 0, 50),
      wrong:boundedInt(sm.wrong, 0, 50),
      waste:boundedInt(sm.waste, 0, 50)
    },
    mistakes,
    actions,
    ledger:{
      sold:boundedInt(lg.sold, 0, 999),
      dumped:boundedInt(lg.dumped, 0, 999),
      intelSpent:boundedInt(lg.intelSpent, 0, 9999)
    },
    ledgerText:cleanText(r.ledgerText, 300),
    stats:{
      H:boundedInt(stats.H, 0, 100),
      P:boundedInt(stats.P, 0, 100),
      T:boundedInt(stats.T, 0, 100)
    }
  };
}

function actionLines(actions){
  if(!actions || !actions.length) return "无";
  return actions.map(x => {
    const bits = [x.name || "未记录货品", x.actionLabel || "未记录"];
    if(x.waste) bits.push("误扔");
    if(x.deltaText) bits.push(x.deltaText);
    return "· " + bits.join(" / ");
  }).join("\n");
}

function buildManagerPrompt(question, ctx){
  const c = ctx || sanitizeManagerContext({});
  /* 只给公开来源条目做引用参考；不把货品档案 / 隐藏状态塞进提示词 */
  const hits = search(question, { limit:8 }).filter(h => h.doc.type === "source");
  const refs = [];
  const seen = new Set();
  for(const h of hits){
    const s = sourceById(h.doc.id);
    if(s && !seen.has(s.id)){ refs.push(`[${s.id}] ${s.title}｜${s.note || s.title}`); seen.add(s.id); }
  }
  const itemLines = c.item ? [
    `当前货品可见信息：${c.item.name}`,
    `题面：${c.item.prompt || "（无）"}`,
    `信息标签：${c.item.info.join("、") || "暂无"}`,
    `已买情报：${c.item.intel.join("、") || "还没买"}`
  ] : ["当前货品：无（首页 / 不在对局中）"];
  return [
    "你是「七日菜店」的 AI 店长，只说明当前局面、货品可见信息与可核查依据，不做聊天陪聊。",
    "只能使用下面给出的可见信息与公开来源；不得猜测、编造或透露页面之外的内部数据或规则。",
    "不得给处置建议（不要建议卖、加工、扔、退货、留着、吃或喝），不得下「能不能吃 / 能不能卖」的结论，不得说绝对安全或绝对有害。",
    "引用只能来自下面列出的公开来源编号 S1–S16，片段必须是来源原文子串；没有可核查来源就让 citations 为空，不得编造。",
    refs.length ? "公开来源：\n" + refs.join("\n") : "公开来源：无",
    `第 ${c.day} 天 · 阶段 ${c.phase} · 季节 ${c.season || "未知"} · ${c.mode || "自由营业"}`,
    `当前数值：健康 ${c.stats.H} · 利润 ${c.stats.P} · 信任 ${c.stats.T}`,
    `今日队列：共 ${c.queue.length} 份，已判 ${c.queue.index} 份，还剩 ${c.queue.remaining} 份，隔夜 ${c.queue.carried} 份`,
    itemLines.join("\n"),
    `当日流水：卖出/加工 ${c.ledger.sold} 份，丢弃/退回 ${c.ledger.dumped} 份，情报支出 ${c.ledger.intelSpent}`,
    "今日已做处置（页面可见）：\n" + actionLines(c.actions),
    "只输出 JSON：{\"insufficient\":boolean,\"diagnosis\":\"不超过120字\",\"citations\":[{\"id\":\"S1\",\"quote\":\"原文片段\"}],\"followUp\":\"一个追问\"}",
    "玩家问题：" + question
  ].join("\n\n");
}

function buildReviewPrompt(ctx){
  const c = ctx || sanitizeReviewContext({});
  const mistakeText = c.mistakes.length
    ? c.mistakes.map(m => `· ${m.name || "未记录货品"} / ${m.actionLabel || "未记录"}${m.waste ? " / 误扔" : ""} / ${m.deltaText || "无直接损失"}`).join("\n")
    : "今天没有误判记录。";
  return [
    "你是「七日菜店」的 AI 店长，正在做日终复盘，只复述给定的当日记录与流水。",
    "不得编造未给出的货品状态或来源；不得猜测或透露页面之外的内部数据或规则。",
    "不得针对某一件货给处置建议，不得下「能不能吃 / 能不能卖」的结论；「明天」只给一般性的观察与核对建议。",
    "引用只能来自公开来源编号 S1–S16 的原文子串；没有可核查来源就让 citations 为空，不得编造。",
    `第 ${c.day} 天 · 季节 ${c.season || "未知"} · ${c.mode || "自由营业"}`,
    `当日统计：共判断 ${c.summary.total} 次，对 ${c.summary.correct} 次，错 ${c.summary.wrong} 次，误扔 ${c.summary.waste} 次`,
    "误判记录：\n" + mistakeText,
    "当日处置（页面可见）：\n" + actionLines(c.actions),
    `当日流水：卖出/加工 ${c.ledger.sold} 份，丢弃/退回 ${c.ledger.dumped} 份，情报支出 ${c.ledger.intelSpent}`,
    c.ledgerText ? "流水说明：" + c.ledgerText : "",
    `当前数值：健康 ${c.stats.H} · 利润 ${c.stats.P} · 信任 ${c.stats.T}`,
    "只输出 JSON：{\"insufficient\":false,\"diagnosis\":\"不超过160字的当日复盘，只复述给定记录\",\"citations\":[],\"followUp\":\"不超过80字的明天注意点\"}"
  ].filter(Boolean).join("\n\n");
}

/* 用裁剪后的可见上下文重建本地店长回答，保证未配置 / 护栏 / 回退时与本地一致 */
function managerLocalAnswer(question, ctx){
  const c = ctx || sanitizeManagerContext({});
  const logs = c.actions.map(x => ({
    day:x.day, id:x.name, action:x.actionLabel, correct:x.correct, waste:x.waste
  }));
  const state = {
    day:c.day, phase:c.phase, season:c.season, mode:c.mode === "每日一局" ? "daily" : "free",
    H:c.stats.H, P:c.stats.P, T:c.stats.T,
    queue:new Array(c.queue.length).fill(null), qi:c.queue.index,
    carried:new Array(c.queue.carried).fill(null),
    log:logs, over:false, screen:"game"
  };
  const item = c.item ? { name:c.item.name, prompt:c.item.prompt, info:c.item.info } : null;
  const intel = c.item ? {
    test:c.item.intel.some(x => x.indexOf("送检") >= 0),
    ask:c.item.intel.some(x => x.indexOf("供货商") >= 0),
    manual:c.item.intel.some(x => x.indexOf("手册") >= 0)
  } : null;
  return managerReply(question, { state, log:logs, item, st:intel });
}

function guardManagerText(out){
  const text = `${out.answer || ""} ${out.followUp || ""}`;
  if(!out.answer) throw new Error("模型没有给出店长回答");
  if(DISPOSAL_ADVICE_RE.test(text) || DISPOSAL_DIRECT_RE.test(text)) throw new Error("模型给出了处置建议");
  if(HIDDEN_STATE_RE.test(text) || HIDDEN_WORD_RE.test(text)) throw new Error("模型泄露了隐藏状态");
  return out;
}
function sanitizeManagerModel(raw, question){
  const out = sanitizeModel(raw, question, { requireCitations:false });
  return out.insufficient ? out : guardManagerText(out);
}
function guardReviewText(out){
  const text = `${out.answer || ""} ${out.followUp || ""}`;
  if(!out.answer) throw new Error("模型没有给出可用的复盘");
  if(DISPOSAL_ADVICE_RE.test(text) || DISPOSAL_DIRECT_RE.test(text)) throw new Error("复盘给出了处置建议");
  if(HIDDEN_STATE_RE.test(text) || HIDDEN_WORD_RE.test(text)) throw new Error("复盘泄露了隐藏状态");
  return out;
}
function sanitizeReviewModel(raw){
  const out = sanitizeModel(raw, "review", { requireCitations:false });
  return out.insufficient ? out : guardReviewText(out);
}

function buildVisionPrompt(){
  const names = Object.keys(ITEMS).map(id => ITEMS[id].name);
  return [
    "看这张农产品照片，只做候选识别，不判断能不能吃，不给处理建议。",
    "从下面的货品名里选最多 3 个最接近的候选；如果都不像，就返回空数组。",
    "货品名：" + names.join("、"),
    "可参考的症状类型：" + SYMPTOMS.map(s => s.label).join("、"),
    "只输出 JSON：{\"candidates\":[{\"name\":\"货品名\",\"confidence\":0到1,\"reasons\":[\"最多3条，每条不超过40字的观察点\"]}]}"
  ].join("\n");
}

function sanitizeVision(raw){
  const data = parseJSON(raw);
  if(!data || !Array.isArray(data.candidates)) return [];
  const byName = {};
  Object.keys(ITEMS).forEach(id => { byName[ITEMS[id].name] = id; });
  const out = [];
  const seen = new Set();
  for(const c of data.candidates.slice(0, 5)){
    const name = cleanText(c && c.name, 24);
    const id = byName[name];
    if(!id || seen.has(id)) continue;
    seen.add(id);
    const conf = Number(c.confidence);
    const reasons = Array.isArray(c.reasons)
      ? c.reasons.slice(0, 3).map(r => cleanText(r, 48)).filter(r => r && !VERDICT_RE.test(r))
      : [];
    out.push({
      itemId:id, name, confidence:Number.isFinite(conf) ? Math.max(0, Math.min(1, Math.round(conf * 100) / 100)) : 0.5,
      reasons, truth:ITEMS[id].truth, truthLabel:TRUTH_LABEL[ITEMS[id].truth] || ITEMS[id].truth
    });
    if(out.length >= 3) break;
  }
  return out;
}

function validateImage(dataUrl){
  if(typeof dataUrl !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl)) return { ok:false, code:"image_invalid" };
  const b64 = dataUrl.split(",")[1] || "";
  const bytes = Math.floor(b64.length * 3 / 4);
  if(bytes > MAX_IMAGE_BYTES) return { ok:false, code:"image_too_large" };
  return { ok:true, bytes };
}

export {
  MAX_QUESTION, MAX_LOG, MAX_IMAGE_BYTES,
  buildPrompt, sanitizeModel, buildVisionPrompt, sanitizeVision, validateImage, localAnswer,
  sanitizeManagerContext, sanitizeReviewContext, buildManagerPrompt, buildReviewPrompt,
  managerLocalAnswer, sanitizeManagerModel, sanitizeReviewModel,
  VERDICT_RE, DISPOSAL_ADVICE_RE, HIDDEN_STATE_RE
};
