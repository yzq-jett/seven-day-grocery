/* v4.4 服务端 AI 路由的提示词与结果清洗
   关键约束：模型只能引用服务端检索出的 S1–S16；引用片段必须能在来源原文里找到；
   出现「能不能吃」类结论、或引用全部不可信时，退回本地答案。 */

import { ITEMS, TRUTH_LABEL } from "../src/data/items.js";
import { answer as localAnswer, search, sourceById, citationValid } from "../src/game/knowledge.js";
import { SYMPTOMS } from "../src/game/photo.js";

const MAX_QUESTION = 200;
const MAX_LOG = 3000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const VERDICT_RE = /(能吃|不能吃|可以吃|不可以吃|放心吃|能吃吗|可以卖|不能卖|绝对安全|绝对有害|一定没事|一定有事)/;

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

/* 校验并清洗模型输出；返回 { answer, citations, rejected, insufficient } */
function sanitizeModel(raw, question){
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
  const insufficient = Boolean(data.insufficient) || citations.length === 0 || !diagnosis;
  if(VERDICT_RE.test(diagnosis) || VERDICT_RE.test(followUp)) throw new Error("模型给出了绝对结论");
  return { answer:diagnosis, citations, rejected, insufficient, followUp };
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
  buildPrompt, sanitizeModel, buildVisionPrompt, sanitizeVision, validateImage, localAnswer
};
