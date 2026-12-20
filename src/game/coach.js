/* v4.1 诊断教练：读决策日志，找出「同一类反复判错」，给一句追问。
   不接外部模型、不需要 API Key；规则全在本地。
   预留适配接口：任何实现了 { id, label, needsKey, run(log) } 的对象都可以替换 COACH_ADAPTER，
   run 返回同样的 { findings, summary } 结构即可（以后接模型时只换适配器，不动 UI）。 */
import { TRUTH_LABEL } from "../data/items.js";
import { answer as knowledgeAnswer } from "./knowledge.js";

const TYPE = {
  microbe:{ label:"微生物型", tone:"warn",
    advice:"微生物型的关键是「加热能灭活」：该加工的时候别直接卖，也别急着扔。",
    question:"下次看到「已经坏了」的货，你会先问自己一句：这是能加热救回来的，还是加热也去不掉的？" },
  toxin:{ label:"毒素型", tone:"bad",
    advice:"毒素型的关键是「加热无效」：一旦确认是毒素，加工和出售都救不回来。",
    question:"你判断「能不能靠加热解决」时，依据的是气味和外观，还是这类毒素本身耐不耐热？" },
  borderline:{ label:"临界", tone:"warn",
    advice:"临界的风险不在今天，而在隔夜：当天处理掉是稳妥解，留到明天就是赌。",
    question:"你说「应该还能放一天」的时候，是在评估货，还是在给自己省事？" },
  safe:{ label:"安全货", tone:"good",
    advice:"安全货被扔掉，损的是利润和信任；「看着难看」不等于「不能卖」。",
    question:"你扔掉它，是因为它真的坏了，还是因为它不好看？" },
  lethal:{ label:"致命档", tone:"bad",
    advice:"致命档只有一种正确答案：不进餐桌。任何「卖一点试试」都是终局。",
    question:"面对「来路不明 + 异常便宜」的货，你会不会先假设它有问题？" }
};

function blank(){
  return { total:0, errors:0, waste:0, byType:{} };
}

function diagnose(log){
  const acc = blank();
  if(!Array.isArray(log) || !log.length){
    return { empty:true, ...acc, findings:[], summary:"还没有决策记录。先打一局，诊断才有东西可读。" };
  }
  acc.total = log.length;
  log.forEach(x => {
    if(!x) return;
    const t = x.truth || "unknown";
    acc.byType[t] = acc.byType[t] || { total:0, errors:0, waste:0 };
    acc.byType[t].total += 1;
    if(x.waste){
      acc.waste += 1;
      acc.byType[t].waste += 1;
      acc.byType[t].errors += 1;
    }else if(!x.correct){
      acc.errors += 1;
      acc.byType[t].errors += 1;
    }
  });
  const findings = Object.keys(acc.byType)
    .filter(t => acc.byType[t].errors > 0)
    .sort((a, b) => acc.byType[b].errors - acc.byType[a].errors)
    .slice(0, 3)
    .map(t => {
      const info = acc.byType[t], meta = TYPE[t] || TYPE.toxin;
      return {
        truth:t, label:TRUTH_LABEL[t] || meta.label, tone:meta.tone,
        errors:info.errors, total:info.total,
        advice:meta.advice, question:meta.question,
        repeat:info.errors >= 2
      };
    });
  let summary;
  if(!acc.errors) summary = `这 ${acc.total} 次判断没有安全判定错误。可以接着练更难的季节。`;
  else if(findings.length && findings[0].repeat) summary = `你在「${findings[0].label}」上反复出错：${findings[0].total} 次里错了 ${findings[0].errors} 次。先只盯这一类。`;
  else summary = `${acc.total} 次判断，错 ${acc.errors} 件${acc.waste ? `（其中误扔好货 ${acc.waste} 件）` : ""}。`;
  return { empty:false, ...acc, findings, summary };
}

/* 预留适配器：以后接模型时实现同签名即可 */
const COACH_ADAPTER = {
  id:"local-rules",
  label:"本地规则诊断",
  needsKey:false,
  run:log => diagnose(log)
};

/* v4.4：诊断 + 检索回答。问题由 game/knowledge.js 按来源回答，
   这里只把「本局反复错判」合并进来，保证回答永远是「诊断 + 一个追问」。 */
function coachAnswer(question, opts){
  const o = opts || {};
  const base = knowledgeAnswer(question);
  const d = diagnose(o.log);
  let answer = base.answer;
  if(!o.neutral){
    if(!base.refused && base.evidence) answer += ` 本作货品档案（不是外部依据）：${base.evidence.text}`;
    if(d && !d.empty && d.findings && d.findings.length) answer += ` 本局诊断：${d.summary}`;
  }
  const followUp = o.neutral
    ? (base.refused ? "可以换个更具体的机理或来源问法；店长不替你选处置，也不下结论。" : "可以继续问这类风险的具体机理，或点开引用核对原文。")
    : ((d && d.findings && d.findings[0] && d.findings[0].question) || base.followUp);
  const out = Object.assign({}, base, { mode:"local", answer, followUp, diagnosis:d });
  /* 店长中性模式：不展示货品档案里的结论，也不把“本局诊断”混进具体知识回答 */
  if(o.neutral) out.evidence = null;
  return out;
}

function runDiagnosis(log, adapter){
  const a = adapter || COACH_ADAPTER;
  try{ return a.run(log); }catch(e){ return diagnose(log); }
}

export { TYPE, diagnose, COACH_ADAPTER, runDiagnosis, coachAnswer };
