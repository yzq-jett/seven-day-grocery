/* v4.4 拍照辅助的本地知识：症状 → 风险点 → 建议查看的依据。
   约束：
     - 只输出「可能相关的风险点」与「建议查看的依据」，不判断能不能吃；
     - 没有视觉模型时完全本地按手动选择生成，不假装识别成功；
     - 不保存图片、不写日志（图片只存在于调用方内存里）。 */

import { ITEMS, TRUTH_LABEL } from "../data/items.js";
import { DEPTH } from "../data/sources.js";
import { matchSource, search, sourceById, citeOf } from "./knowledge.js";

const SYMPTOMS = [
  { id:"sticky", label:"表面发黏滑腻", risks:["长时间室温泡发是米酵菌酸的高风险场景","这类毒素没有特效解药，只能预防"] },
  { id:"mold", label:"长绿毛 / 白毛", risks:["霉层只是表面，菌丝可能已深入组织","孢子容易扩散，别和同批货挨着放"] },
  { id:"overnight", label:"泡发时间超过 8 小时", risks:["蜡样芽孢杆菌与米酵菌酸风险随泡发/放置时间上升","室温放置比冷藏风险更高"] },
  { id:"brown", label:"局部褐变", risks:["褐变可能是机械伤或酶促氧化，不等于腐败","褐变部位组织已破损，货架期通常更短"] },
  { id:"swollen", label:"胀袋 / 漏气", risks:["胀袋提示产气微生物繁殖，密封包装一旦胀袋整包不再食用","漏气会引入二次污染，低温也只能减速"] },
  { id:"redcut", label:"断面发红", risks:["甘蔗断面发红提示霉变，可能带 3-硝基丙酸，整根丢弃","断面变色别靠削掉解决"] },
  { id:"rancid", label:"有哈喇味", risks:["哈喇味提示油脂氧化酸败，加热也回不到安全状态","花生、坚果出现哈喇味要警惕霉变与毒素"] },
  { id:"none", label:"无明显异常", risks:["外观正常不等于安全：微生物或毒素可能没有明显气味","拿不准时用「送检 / 翻手册」确认，而不是假设没事"] },
  { id:"crack", label:"裂口 / 破损 / 压伤", risks:["伤口是微生物入口，裂口处易继发感染","破损货的货架期通常更短"] },
  { id:"sprout", label:"发芽 / 变绿", risks:["龙葵素集中在芽眼与绿皮，挖芽不够，需要削皮","变绿部位不能按普通货处理"] },
  { id:"soft", label:"发软 / 渗水 / 塌陷", risks:["组织崩解后细菌繁殖快，汁液会污染同批货","发软本身也可能是冷害或后熟，不一定是腐败"] },
  { id:"smell", label:"酸味 / 酒味 / 异味", risks:["微生物代谢产物通常伴随异味","部分毒素耐热，重新加热不一定能去除"] },
  { id:"cut", label:"切开 / 分切 / 去皮", risks:["切面是细菌培养基，冷藏只能减速","切开后应尽快冷藏并缩短存放时间"] },
  { id:"cook", label:"没熟透 / 假沸 / 生食", risks:["皂苷、植物血凝素、秋水仙碱需要彻底加热","假沸会让人误以为已经煮开"] },
  { id:"cold", label:"冷藏后发软 / 起沙", risks:["冷害更多是品质问题，不等于腐败","李斯特菌在冷藏温度下仍能繁殖"] },
  { id:"wax", label:"表面发亮 / 打蜡 / 保鲜剂", risks:["食用蜡允许使用；工业蜡肉眼分不出","来源不明的保鲜处理需要问清来源"] },
  { id:"pesticide", label:"农药味 / 来源不明", risks:["农药残留需要看监测标准与安全间隔期","仅凭外观与气味无法判断残留是否超标"] }
];

/* 拍照辅助第一问的品类：按货品名称关键词归类，只用于筛选手动选项 */
const PHOTO_CATEGORIES = [
  { id:"fungus", label:"木耳 / 菌菇", re:/木耳|银耳|蘑菇|香菇|菌|金针/ },
  { id:"grain", label:"谷物面粉", re:/面粉|米饭|米|玉米|麦|面|谷|糕|粉|馒头|面包/ },
  { id:"fruit", label:"水果", re:/苹果|香蕉|橙|柑|橘|草莓|葡萄|桃|荔枝|西瓜|梨|枣|柿|甘蔗|芒果|菠萝/ },
  { id:"veg", label:"蔬菜", re:/菜|番茄|西红柿|蒜|豆角|藕|豆芽|甘薯|红薯|黄花菜|蕨|土豆|萝卜|椒|姜|葱/ },
  { id:"soy", label:"豆制品", re:/豆浆|豆腐|豆皮|腐竹|毛豆|黄豆/ },
  { id:"animal", label:"肉蛋奶", re:/蛋|奶|肉|鸡|鱼|虾|蟹|酸奶|奶酪|沙拉/ },
  { id:"other", label:"其他", re:null }
];
function itemCategory(itemIdOrItem){
  const it = typeof itemIdOrItem === "string" ? (ITEMS[itemIdOrItem] || null) : itemIdOrItem;
  const name = String((it && it.name) || itemIdOrItem || "");
  for(const c of PHOTO_CATEGORIES){
    if(c.re && c.re.test(name)) return c.id;
  }
  return "other";
}
function categoryLabel(id){
  const c = PHOTO_CATEGORIES.find(x => x.id === id);
  return c ? c.label : "其他";
}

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

export { SYMPTOMS, SYMPTOM_BY_ID, symptomList, photoAdvice, PHOTO_CATEGORIES, itemCategory, categoryLabel };
