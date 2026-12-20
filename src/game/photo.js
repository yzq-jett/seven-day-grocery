/* v4.4 拍照辅助的本地知识：症状 → 风险点 → 建议查看的依据。
   约束：
     - 只输出「可能相关的风险点」与「建议查看的依据」，不判断能不能吃；
     - 没有视觉模型时完全本地按手动选择生成，不假装识别成功；
     - 不保存图片、不写日志（图片只存在于调用方内存里）。 */

import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { DEPTH } from "../data/sources.js";
import { matchSource, search, sourceById, citeOf } from "./knowledge.js";

const SYMPTOMS = [
  { id:"mold", label:"白霉 / 绿霉 / 绒毛", risks:["霉层只是表面，菌丝可能已深入组织","孢子容易扩散，别和同批货挨着放"] },
  { id:"crack", label:"裂口 / 破损 / 压伤", risks:["伤口是微生物入口，裂口处易继发感染","破损货的货架期通常更短"] },
  { id:"sprout", label:"发芽 / 变绿", risks:["龙葵素集中在芽眼与绿皮，挖芽不够，需要削皮","变绿部位不能按普通货处理"] },
  { id:"soft", label:"发软 / 渗水 / 塌陷", risks:["组织崩解后细菌繁殖快，汁液会污染同批货","发软本身也可能是冷害或后熟，不一定是腐败"] },
  { id:"smell", label:"酸味 / 酒味 / 异味", risks:["微生物代谢产物通常伴随异味","部分毒素耐热，重新加热不一定能去除"] },
  { id:"sticky", label:"发黏 / 泡发水浑", risks:["长时间室温泡发是米酵菌酸的高风险场景","这类毒素没有特效解药，只能预防"] },
  { id:"cut", label:"切开 / 分切 / 去皮", risks:["切面是细菌培养基，冷藏只能减速","切开后应尽快冷藏并缩短存放时间"] },
  { id:"cook", label:"没熟透 / 假沸 / 生食", risks:["皂苷、植物血凝素、秋水仙碱需要彻底加热","假沸会让人误以为已经煮开"] },
  { id:"overnight", label:"隔夜 / 室温放置", risks:["蜡样芽孢杆菌与亚硝酸盐风险随放置时间上升","室温放置比冷藏风险更高"] },
  { id:"cold", label:"冷藏后发软 / 起沙", risks:["冷害更多是品质问题，不等于腐败","李斯特菌在冷藏温度下仍能繁殖"] },
  { id:"wax", label:"表面发亮 / 打蜡 / 保鲜剂", risks:["食用蜡允许使用；工业蜡肉眼分不出","来源不明的保鲜处理需要问清来源"] },
  { id:"pesticide", label:"农药味 / 来源不明", risks:["农药残留需要看监测标准与安全间隔期","仅凭外观与气味无法判断残留是否超标"] }
];

const SYMPTOM_BY_ID = {};
SYMPTOMS.forEach(s => { SYMPTOM_BY_ID[s.id] = s; });

function symptomList(){ return SYMPTOMS.map(s => ({ id:s.id, label:s.label })); }

/* 由「货品 + 症状」生成风险点与依据；不返回任何能不能吃的结论 */
function photoAdvice(itemId, symptomIds){
  const it = ITEMS[itemId] || null;
  const picked = (symptomIds || []).map(id => SYMPTOM_BY_ID[id]).filter(Boolean);
  const risks = [];
  const push = t => { if(t && risks.indexOf(t) < 0) risks.push(t); };

  picked.forEach(s => (s.risks || []).forEach(push));
  if(it && it.agent) push(`本作档案归类：${it.agent}`);
  const depth = it ? DEPTH[itemId] : null;
  if(depth && depth.mech) push(`机理提示：${depth.mech}`);

  const citations = [];
  if(it){
    const mi = matchSource(it.source);
    const src = mi >= 0 ? sourceById(`S${mi + 1}`) : null;
    if(src) citations.push(citeOf(src));
  }
  /* 货品本身没有专项来源时，按名称 / 理由去来源里找相关条目（如裂口番茄 → 番茄机械伤），
     找不到就不硬套，保留「暂无专项权威来源」的空白。 */
  if(it && !citations.length){
    const byName = search(it.name, { type:"source", limit:3 }).find(h => h.score >= 2.8);
    const hit = byName || search(`${it.name} ${it.reason}`, { type:"source", limit:3 }).find(h => h.score >= 2.8);
    if(hit) citations.push(citeOf(hit.doc));
  }

  const archive = it ? {
    itemId,
    name:it.name,
    truth:it.truth,
    truthLabel:TRUTH_LABEL[it.truth] || it.truth || "",
    agent:it.agent || "",
    reason:it.reason || "",
    sourceText:it.source || ""
  } : null;

  const followUp = it
    ? `这处变化是今天才出现，还是收货时就有？有没有异味或渗水？`
    : "先确认这是哪一件货：同一处症状，在不同货上的风险并不一样。";

  return {
    risks:risks.slice(0, 6),
    citations,
    archive,
    followUp,
    hasVerdict:false,
    disclaimer:"本页只列可能相关的风险点与建议查看的依据，不判断这批货能不能吃。现实中的处理请以专业机构、监管标准与检测结果为准。"
  };
}

export { SYMPTOMS, SYMPTOM_BY_ID, symptomList, photoAdvice };
