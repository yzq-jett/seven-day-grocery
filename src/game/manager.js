/* v4.5.2 AI 店长（本地规则，不联网、不调用模型）
   - 首页局面说明：只读存档的公开数值、阶段、已结算日志；
   - 对局内问店长：只复述题面可见信息与已买情报状态，不揭晓隐藏 truth/reason/agent；
   - 日终复盘：只统计当日 S.log 与 S.ledger，逐项对得上，不编造；
   - 知识/来源问题复用 game/coach.js 的本地检索（neutral 模式去掉档案结论）。 */
import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { SEASONS } from "../data/copy.js";
import { coachAnswer, diagnose } from "./coach.js";
import { basisStats } from "./review.js";
import { actionLabel } from "./rules.js";

function num(v){ return typeof v === "number" && isFinite(v) ? v : 0; }
function logsForDay(log, day){
  return (Array.isArray(log) ? log : []).filter(x => x && x.day === day);
}
function deltaOf(x){
  const d = (x && x.delta) || {};
  return { h:num(d.h), t:num(d.t), p:num(d.p) };
}
function deltaText(d){
  const a = [];
  if(d.h) a.push(`健康 ${d.h}`);
  if(d.t) a.push(`信任 ${d.t}`);
  if(d.p) a.push(`利润 ${d.p}`);
  return a.length ? a.join(" · ") : "无直接损失";
}
function lossesOf(logs){
  return logs.reduce((acc, x) => {
    const d = deltaOf(x);
    acc.h += d.h; acc.t += d.t; acc.p += d.p; acc.delayed += num(x && x.delayed);
    return acc;
  }, { h:0, t:0, p:0, delayed:0 });
}
function miniAdvice(lesson, total){
  if(lesson) return total ? "今天没有误判，保持先看外观与已知信息，再决定卖 / 加工 / 扔。" : "今天还没有判断记录，明天从第一份货开始记录。";
  return total ? "今天没有误判，保持先看外观与已知信息，拿不准再按需要买情报核实。" : "今天还没有判断记录，明天从第一份货开始记录。";
}
function ledgerText(logs, ledger){
  const l = lossesOf(logs);
  const parts = [];
  if(l.h || l.t || l.p || l.delayed){
    parts.push(`判断关联损失（含延迟影响）：健康 ${l.h} · 信任 ${l.t} · 利润 ${l.p}`);
    if(l.delayed) parts.push(`其中 ${l.delayed} 笔影响延迟到之后结算`);
  }else{
    parts.push("今天没有判断关联的直接数值损失");
  }
  const lg = ledger || {};
  const flow = [];
  if(typeof lg.sold === "number" && lg.sold) flow.push(`卖出/加工 ${lg.sold} 份`);
  if(typeof lg.dumped === "number" && lg.dumped) flow.push(`丢弃/退回 ${lg.dumped} 份`);
  if(typeof lg.intelSpent === "number" && lg.intelSpent) flow.push(`情报支出 ${lg.intelSpent}`);
  if(flow.length) parts.push(`当日流水：${flow.join("、")}`);
  return parts.join("；") + "。";
}

/* ---------- 日终复盘：只读当日 log + ledger ---------- */
function buildDayReview(day, log, ledger, opts){
  const lesson = !!(opts && opts.lesson);
  const logs = logsForDay(log, day);
  const total = logs.length;
  const wrongLogs = logs.filter(x => !x.correct);
  const correct = logs.filter(x => x.correct).length;
  const waste = wrongLogs.filter(x => x.waste).length;
  const mistakes = wrongLogs.map(x => {
    const d = deltaOf(x);
    return {
      name: x.id || "未记录货品",
      action: x.action || "",
      actionLabel: actionLabel(x.action) || x.action || "未记录",
      truth: x.truth || "",
      truthLabel: TRUTH_LABEL[x.truth] || x.truth || "未记录",
      waste: !!x.waste,
      basis: x.basis || null,
      basisLabel: x.basisLabel || null,
      basisCorrect: typeof x.basisCorrect === "boolean" ? x.basisCorrect : null,
      guessedRight: !!x.guessedRight,
      note: x.note || "",
      overnightDir: x.overnightDir || "",
      delta: d,
      deltaText: deltaText(d)
    };
  });
  const lossItems = logs.map(x => {
    const d = deltaOf(x);
    if(!d.h && !d.t && !d.p) return null;
    return { name: x.id || "未记录货品", actionLabel: actionLabel(x.action) || x.action || "未记录", overnightDir: x.overnightDir || "", delta:d, deltaText: deltaText(d) };
  }).filter(Boolean);
  const overnight = logs.filter(x => x && x.overnightDir).map(x => ({
    name: x.id || "未记录货品",
    dir: x.overnightDir
  }));
  const byTruth = {};
  wrongLogs.forEach(x => {
    const t = x.truth || "unknown";
    byTruth[t] = (byTruth[t] || 0) + 1;
  });
  const advice = [];
  if(waste) advice.push(`误扔好货 ${waste} 件：好货被扔掉同样扣利润和信任，先看清有没有明确变质迹象。`);
  if(byTruth.lethal) advice.push(`致命档错了 ${byTruth.lethal} 次：来路不明、异常便宜的货先放一放，致命档没有补救。`);
  if(byTruth.toxin) advice.push(`毒素型错了 ${byTruth.toxin} 次：加热不能去除已经产生的毒素，确认毒素风险时不要走加工。`);
  if(byTruth.microbe) advice.push(`微生物型错了 ${byTruth.microbe} 次：这类要看是否已充分加热，直接卖或留过夜都不稳。`);
  if(byTruth.borderline) advice.push(`临界货错了 ${byTruth.borderline} 次：临界货的风险会随时间和温度放大，别留到明天。`);
  if(!advice.length){
    advice.push(miniAdvice(lesson, total));
  }
  const wrong = total - correct;
  /* v4.7 日终复盘联动：只统计当天日志里买过 AI 情报的记录，结算后才揭示对错 */
  const aiLogs = logs.filter(x => x && x.aiIntel);
  const aiWrong = aiLogs.filter(x => x.aiIntel && x.aiIntel.wrong).length;
  const aiIntel = {
    count: aiLogs.length,
    spent: aiLogs.reduce((a, x) => a + num(x.aiIntel && x.aiIntel.cost), 0),
    correct: aiLogs.length - aiWrong,
    wrong: aiWrong
  };
  const summary = total
    ? `第 ${day} 天共判断 ${total} 次：对 ${correct} 次，错 ${wrong} 次${waste ? `（其中误扔好货 ${waste} 次）` : ""}。`
    : `第 ${day} 天没有判断记录。`;
  /* v4.11 证据链：处置对错与依据对错分开统计，判断准确率 = 两者都对的比例 */
  const basis = basisStats(logs);
  return {
    day, total, correct, wrong, waste,
    mistakes, lossItems, overnight,
    losses: lossesOf(logs),
    ledgerText: ledgerText(logs, ledger),
    aiIntel,
    basis,
    summary,
    tomorrow: "明天：" + advice.join(" "),
    hasData: total > 0
  };
}

/* ---------- 首页/局面说明：只读公开局面 ---------- */
function managerBriefing(state){
  if(!state){
    return {
      empty: true,
      headline: "现在还没开张",
      lines: [
        "点首页的「开张」选一个季节：一局 7 天，每天会到 3–5 份货；第六天有 5 份，也要一天全部处理完。",
        "每份货先看题面里的外观与已知信息，再决定要不要买情报；处置有直接卖、加工出售、扔掉、退货、先放着。",
        "店长只说明当前局面和已知信息，不替你选处置，也不下「能不能吃」的结论。"
      ]
    };
  }
  const st = state;
  const log = Array.isArray(st.log) ? st.log : [];
  const season = SEASONS[st.season] ? SEASONS[st.season].name : "当季";
  const day = num(st.day) || 1;
  const queueLen = Array.isArray(st.queue) ? st.queue.length : 0;
  const qi = Math.min(num(st.qi), queueLen);
  const remain = Math.max(0, queueLen - qi);
  const carried = Array.isArray(st.carried) ? st.carried.length : 0;
  const dayLogs = logsForDay(log, day);
  const dayWrong = dayLogs.filter(x => !x.correct).length;
  const runTotal = log.length;
  const runCorrect = log.filter(x => x && x.correct).length;
  const runWrong = runTotal - runCorrect;
  const ended = !!(st.over || st.screen === "ending");
  const phase = st.phase || "day";
  let headline;
  if(ended) headline = "这一局已经结束";
  else if(phase === "morning") headline = `第 ${day} 天 · 清晨，还没开门`;
  else if(phase === "night") headline = `第 ${day} 天 · 夜里，今天的判断已结束`;
  else headline = `第 ${day} 天 · 营业中`;
  const lines = [];
  if(ended){
    lines.push(`季节：${season}${st.mode === "daily" ? " · 每日一局" : " · 自由营业"}。`);
  }else{
    const tail = (phase === "day" || !st.phase)
      ? `；今天队列共 ${queueLen} 份，已判 ${qi} 份，还剩 ${remain} 份待判断${carried ? `；仓库里另有 ${carried} 份隔夜货` : ""}。`
      : "。";
    lines.push(headline + tail);
    lines.push(`当前数值：健康 ${num(st.H)} · 利润 ${num(st.P)} · 信任 ${num(st.T)}。`);
    lines.push(`季节：${season}${st.mode === "daily" ? " · 每日一局" : " · 自由营业"}。`);
  }
  if(runTotal) lines.push(`本局已判断 ${runTotal} 份：对 ${runCorrect} 份，错 ${runWrong} 份。`);
  else lines.push("本局还没有判断记录。");
  if(dayLogs.length) lines.push(`今天已判断 ${dayLogs.length} 份，其中误判 ${dayWrong} 份。`);
  if(phase === "night" && !ended) lines.push("今天的日终复盘已放在夜晚结算页，可以逐项核对，也可以跳过。");
  lines.push("店长只说明当前局面和已知信息，不替你选处置，也不下「能不能吃」的结论。");
  return { empty:false, headline, lines };
}

/* ---------- 对局内：当前货品的可见信息（不碰 truth/reason/agent） ---------- */
function itemFacts(item, st){
  const x = typeof item === "string" ? ITEMS[item] : item;
  if(!x) return null;
  const info = Array.isArray(x.info) ? x.info.slice() : [];
  const intel = [];
  if(st){
    if(st.test) intel.push("送检（结果以页面回执为准）");
    if(st.ask) intel.push("问供货商（说法以页面回执为准）");
    if(st.manual) intel.push("翻手册（候选以页面回执为准）");
    if(st.ai) intel.push("AI 情报（可信度" + st.ai.confidence + "，状态区间与风险提示以页面回执为准）");
  }
  return { name:x.name, prompt:x.prompt || "", info, intel };
}

/* 只认「处置/能不能吃」这类要答案的问法；命中就守住边界 */
const ADVICE_RE = /该(怎么|如何|卖|扔|留|退|加工|吃|喝|处理|处置|选)|应该(怎么|卖|扔|留|退|加工|吃|喝|处理|处置)|建议|最好|要不要|选哪|哪个(好|更|最)|最优|最稳|怎么办|怎么处理|怎么处置|如何处理|如何处置|怎么卖|怎么扔|怎么留|怎么退|怎么加工|能不能(吃|卖|喝|买|留|加工)|可不可以(吃|卖|喝)|能(吃|卖|喝)吗|吃吗|卖吗|扔吗|留吗|加工吗|敢不敢|放心|安全吗|有毒吗|有没有毒|会不会中毒|会不会出事|会不会拉肚子|吃了会|直接告诉我|下结论|结论是什么|吃不吃|卖不卖|扔不扔|留不留|坏了吗|是不是坏了|坏没坏|新鲜吗|还能用吗|还能吃吗|还能卖吗/;
const STATUS_ASK_RE = /(局面|当前局面|现在|进度|状态|情况|本局|今天|昨天|明天|先看什么|注意什么|怎么开始|怎么玩|错在哪|误判|复盘|怎么算赢|目标|已判|还剩)/;
const DIAG_ASK_RE = /(错在哪|误判|诊断|错几|对几|哪类货|复盘)/;
const INTEL_ASK_RE = /(送检|供货商|手册|情报)/;
const INTEL_META_RE = /(区别|分别|作用|能确认|是什么|怎么看|怎么用|干嘛|有什么用|三种|三样)/;
const RISK_ASK_RE = /(几类风险|风险.*区别|状态.*区别|四类|五类|五种状态|分类|哪些状态)/;
const ITEM_ASK_RE = /(这件|这份|当前这份|这件货|这份货|可见|外观|提示|标签|已知|题面|看到)/;
const ITEM_OBJ_RE = /(这件|这份|当前这份|这件货|这份货)/;

function diagnosisText(log){
  const d = diagnose(log);
  if(d.empty) return "本局还没有判断记录，等有结算记录后再看会更准。";
  let t = `本局共判断 ${d.total} 次：错 ${d.errors} 件${d.waste ? `（其中误扔好货 ${d.waste} 件）` : ""}。`;
  t += d.findings.length
    ? "按类型：" + d.findings.map(f => `${f.label}错 ${f.errors}/${f.total}`).join("、") + "。"
    : "目前没有发现反复判错的类型。";
  return t;
}

function mentionsItem(q, f){
  if(!f) return false;
  if(ITEM_OBJ_RE.test(q) || q.indexOf(f.name) >= 0) return true;
  const nm = f.name.replace(/[的·\s]/g, "");
  for(let i = 0; i + 2 <= nm.length; i++){
    if(q.indexOf(nm.slice(i, i + 2)) >= 0) return true;
  }
  return false;
}

function neutralBoundary(q, item, st){
  const f = itemFacts(item, st);
  let text = "店长不替你选处置，也不下「能不能吃」「能不能卖」的结论。";
  if(f && mentionsItem(q, f)){
    text += `目前页面可见的「${f.name}」信息只有：${f.info.join("、") || "暂无更多可见信息"}。`;
    if(f.intel.length) text += `你已买到的情报：${f.intel.join("、")}；具体内容以页面回执为准。`;
  }
  text += " 店长只说明外观、已知信息、机理与来源，处置由你决定。";
  return text;
}

function managerReply(question, opts){
  const o = opts || {};
  const q = String(question == null ? "" : question).trim().slice(0, 200);
  if(!q){
    return { answer:"写下你想问的，或者点一个示例。", citations:[], refused:false, evidence:null, followUp:"", mode:"local", neutral:true };
  }
  const log = o.log || (o.state && o.state.log) || [];
  if(ADVICE_RE.test(q)){
    return { answer:neutralBoundary(q, o.item, o.st), citations:[], refused:true, evidence:null,
      followUp:"想查依据，可以问一个具体的机理或来源问题，或点开「科普依据」核对原文。", mode:"local", neutral:true };
  }
  if(INTEL_ASK_RE.test(q) && INTEL_META_RE.test(q)){
    return {
      answer:"送检：花 10 利润，拿到检测结论；一天只有一次。问供货商：免费，得到供货商的一段说法，真假与对方信誉有关。翻手册：免费，只把范围排除到两种可能。三种结果都会留在情报区，买不买、信不信由你决定。",
      citations:[], refused:false, evidence:null,
      followUp:"店长只说明每种情报能确认什么，不替你选哪一种。", mode:"local", neutral:true
    };
  }
  if(RISK_ASK_RE.test(q)){
    return {
      answer:"本作把状态分为五档：安全、临界、变质 · 微生物型、变质 · 毒素型、致命 · 无解药。临界与时间、温度有关；微生物型充分加热能灭活；毒素型加热不能去除；致命档没有补救。这是规则分类，不针对当前这份货下结论。",
      citations:[], refused:false, evidence:null,
      followUp:"具体到某一件货，店长不替你判断属于哪一档，也不替你选处置。", mode:"local", neutral:true
    };
  }
  if(DIAG_ASK_RE.test(q)){
    return {
      answer: diagnosisText(log) + " 店长只复述已结算记录，不评价当前未结算的货。",
      citations:[], refused:false, evidence:null,
      followUp:"夜里结算页会按当日真实记录逐项复盘。", mode:"local", neutral:true
    };
  }
  if(STATUS_ASK_RE.test(q)){
    const b = managerBriefing(o.state);
    let text = b.empty ? `${b.headline}。${b.lines.join(" ")}` : `${b.headline} ${b.lines.slice(1).join(" ")}`;
    if(/先看什么/.test(q)) text += " 开局先看题面里的外观与已知信息；送检、问供货商、翻手册能确认的范围不同，店长不替你排序。";
    return { answer:text, citations:[], refused:false, evidence:null,
      followUp:"想核对依据，可以问具体的机理或来源，或点开引用。", mode:"local", neutral:true };
  }
  if(ITEM_OBJ_RE.test(q) || (o.item && ITEM_ASK_RE.test(q))){
    const f = itemFacts(o.item, o.st);
    if(f){
      return {
        answer:`「${f.name}」题面/页面可见信息：${f.prompt} 信息标签：${f.info.join("、") || "暂无"}。${f.intel.length ? `已买情报：${f.intel.join("、")}，具体内容以页面回执为准。` : "目前还没买情报。"} 店长不揭晓未显示的状态，也不替你选处置。`,
        citations:[], refused:false, evidence:null,
        followUp:"想确认某处外观或某类风险的机理，可以继续问；店长不替你下结论。", mode:"local", neutral:true
      };
    }
    if(ITEM_OBJ_RE.test(q)){
      return { answer:"现在没有正在查看的货品。开局后在对局页点「问店长」，可以看到当前这份货的可见信息与情报状态。", citations:[], refused:false, evidence:null,
        followUp:"也可以先问当前局面或一类风险的机理。", mode:"local", neutral:true };
    }
  }
  const r = coachAnswer(q, { log, neutral:true });
  return {
    answer:r.answer,
    citations:r.citations || [],
    refused:!!r.refused,
    evidence:null,
    followUp:r.followUp || "",
    mode:"local",
    neutral:true
  };
}

/* ---------- v4.6：发给服务端模型的最小可见上下文（不含 truth / agent / source） ---------- */
function managerContext(state, item, st){
  const log = state && Array.isArray(state.log) ? state.log : [];
  const facts = itemFacts(item, st);
  const day = num(state && state.day) || 0;
  const dayLogs = day ? logsForDay(log, day) : [];
  const season = state && SEASONS[state.season] ? SEASONS[state.season].name : "";
  const queue = state && Array.isArray(state.queue) ? state.queue : [];
  const qi = Math.min(num(state && state.qi), queue.length);
  const carried = state && Array.isArray(state.carried) ? state.carried.length : 0;
  const lg = (state && state.ledger) || {};
  return {
    day,
    phase:(state && state.phase) || "day",
    season,
    mode:state && state.mode === "daily" ? "每日一局" : "自由营业",
    stats:{ H:num(state && state.H), P:num(state && state.P), T:num(state && state.T) },
    queue:{ length:queue.length, index:qi, remaining:Math.max(0, queue.length - qi), carried },
    item:facts ? { name:facts.name, prompt:facts.prompt, info:facts.info, intel:facts.intel } : null,
    ledger:{ sold:num(lg.sold), dumped:num(lg.dumped), intelSpent:num(lg.intelSpent) },
    actions:dayLogs.slice(-23).map(x => ({
      day:num(x.day),
      name:String(x.id || "").slice(0, 40),
      actionLabel:actionLabel(x.action) || x.action || "",
      correct:!!x.correct,
      waste:!!x.waste,
      deltaText:deltaText(deltaOf(x))
    }))
  };
}

function reviewContext(day, rv, state){
  const log = state && Array.isArray(state.log) ? state.log : [];
  const logs = logsForDay(log, day);
  const lg = (state && state.ledger) || {};
  return {
    day,
    season:state && SEASONS[state.season] ? SEASONS[state.season].name : "",
    mode:state && state.mode === "daily" ? "每日一局" : "自由营业",
    summary:{ total:num(rv && rv.total), correct:num(rv && rv.correct), wrong:num(rv && rv.wrong), waste:num(rv && rv.waste) },
    mistakes:(rv && Array.isArray(rv.mistakes) ? rv.mistakes : []).slice(0, 10).map(m => ({
      name:String(m.name || "").slice(0, 40),
      actionLabel:String(m.actionLabel || "").slice(0, 16),
      waste:!!m.waste,
      deltaText:String(m.deltaText || "").slice(0, 80)
    })),
    actions:logs.slice(-23).map(x => ({
      name:String(x.id || "").slice(0, 40),
      actionLabel:actionLabel(x.action) || x.action || "",
      waste:!!x.waste,
      deltaText:deltaText(deltaOf(x))
    })),
    ledger:{ sold:num(lg.sold), dumped:num(lg.dumped), intelSpent:num(lg.intelSpent) },
    ledgerText:String((rv && rv.ledgerText) || "").slice(0, 300),
    aiIntel:{
      count:num(rv && rv.aiIntel && rv.aiIntel.count),
      spent:num(rv && rv.aiIntel && rv.aiIntel.spent),
      correct:num(rv && rv.aiIntel && rv.aiIntel.correct)
    },
    stats:{ H:num(state && state.H), P:num(state && state.P), T:num(state && state.T) }
  };
}

export {
  buildDayReview, managerBriefing, itemFacts, managerReply, ADVICE_RE,
  managerContext, reviewContext
};
