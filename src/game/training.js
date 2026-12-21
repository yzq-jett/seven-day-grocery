/* v4.1 训练模式：只练一类，不做经营、不扣数值，只记正确率。
   题库来自现有 59 份货单（data/items.json），按病原描述归到三类。
   v4.2 起「农残 / 清洗」有真正的农残与清洗题（韭菜、豇豆、莲藕、豆芽等），
   不再用打蜡/腌渍/泡发临时顶替。 */
import { ITEMS } from "../data/items.js";
import { getJSON, setJSON } from "../services/storage.js";
import { shuffle } from "./random.js";

const TRAIN_KEY = "qcr_train";

/* v4.17：用显式排除词解决「腐霉利」（农药残留）含「霉」被归入真菌、「蜡样芽孢杆菌」含「蜡」被归入农残的问题 */
const CATEGORIES = [
  { id:"fungus", name:"真菌", icon:"petri",
    hint:"霉菌与产毒真菌：灰霉、青霉、曲霉、镰刀菌。",
    match:a => /霉|镰刀|青霉|曲霉|灰霉|酵母|真菌/.test(a),
    exclude:/腐霉利|农药残留|蜡样芽孢/ },
  { id:"toxin", name:"毒素", icon:"flask",
    hint:"耐热毒素与天然毒素：DON、黄曲霉毒素、龙葵素、米酵菌酸。",
    match:a => /毒素|DON|龙葵素|皂素|皂苷|凝集素|秋水仙碱|亚硝酸盐|组胺|氢氰酸|3-硝基丙酸|黄樟素|蜡样芽孢/.test(a) },
  { id:"residue", name:"农残 / 清洗", icon:"leaf",
    hint:"农药残留与表面处理：韭菜、豇豆、莲藕、豆芽，以及打蜡、腌渍、泡发。",
    match:a => /蜡|腌|泡发|亚硝酸盐|清洗|农药残留|漂白|保鲜剂|生长调节剂|二氧化硫/.test(a),
    exclude:/蜡样芽孢/ }
];
/* 显式类别覆盖：优先于关键词，避免特殊货名再被字面误伤 */
const CATEGORY_OVERRIDES = {
  chive: "residue",   /* 蓝斑韭菜：农药残留（腐霉利等） */
  ricebowl: "toxin"   /* 隔夜米饭：蜡样芽孢杆菌 / 蜡样芽孢菌素 */
};

function categoryOf(item){
  if(item && item.id && CATEGORY_OVERRIDES[item.id]) return CATEGORY_OVERRIDES[item.id];
  const a = (item && item.agent) || "";
  if(!a || a === "—") return null;
  const hit = CATEGORIES.find(c => c.match(a) && !(c.exclude && c.exclude.test(a)));
  return hit ? hit.id : null;
}

const ACTION_LABEL = { sell:"直接卖", process:"加工出售", discard:"扔掉" };
function correctAction(truth){
  if(truth === "safe") return "sell";
  if(truth === "microbe") return "process";
  return "discard";
}
function explain(it){
  if(it.truth === "safe") return "安全货正常流通即可；扔掉反而亏了利润与信任。";
  if(it.truth === "microbe") return "微生物型已经坏了，但加热能灭活——加工是这里唯一能救回来的处理。";
  if(it.truth === "borderline") return "临界货不是「坏了一半」，是「正在变坏的路上」。训练里按保守解算：不进流通。";
  if(it.truth === "toxin") return "毒素已经渗进去了，加热也去不掉，只能扔。";
  return "致命档没有解药，唯一正确的动作是扔掉。";
}

function poolFor(catId){
  return Object.keys(ITEMS)
    .map(id => Object.assign({ id }, ITEMS[id]))
    .filter(it => categoryOf(it) === catId);
}

function buildQuiz(catId, n){
  const pool = shuffle(poolFor(catId)).slice(0, n || 6);
  return pool.map(it => ({
    id:it.id, name:it.name, prompt:it.prompt, info:it.info || [],
    truth:it.truth, agent:it.agent, reason:it.reason,
    answer:correctAction(it.truth),
    explain:explain(it),
    options:["sell", "process", "discard"].map(k => ({ k, label:ACTION_LABEL[k] }))
  }));
}

/* ---------- 正确率 ---------- */
function trainStats(){
  try{ return getJSON(TRAIN_KEY, {}) || {}; }catch(e){ return {}; }
}
function statOf(catId){
  const s = trainStats()[catId] || {};
  return { right:Number(s.right) || 0, total:Number(s.total) || 0 };
}
function recordAnswer(catId, ok){
  try{
    const all = trainStats();
    const s = Object.assign({ right:0, total:0 }, all[catId] || {});
    s.total += 1;
    if(ok) s.right += 1;
    all[catId] = s;
    setJSON(TRAIN_KEY, all);
  }catch(e){}
}
function trainSummary(catId){
  const s = statOf(catId);
  return { ...s, rate:s.total ? Math.round(s.right / s.total * 100) : null };
}

export { TRAIN_KEY, CATEGORIES, ACTION_LABEL, categoryOf, correctAction, poolFor, buildQuiz, trainStats, statOf, recordAnswer, trainSummary, explain };
