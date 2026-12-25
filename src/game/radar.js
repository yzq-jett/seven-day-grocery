/* v4.29 六维能力雷达：只用决策日志与货品档案，不引入新数值、不接外部模型。
   六个维度（样本 <5 时返回 null，界面显示「样本不足」，不给假精度）：
   - 真菌毒素警觉：真菌 / 霉菌毒素类货的判断正确率（correct）。
   - 微生物风险：细菌 / 腐败 / 微生物类货的判断正确率（correct）。
   - 保质期与储存：沿用原「储存」口径——隔夜 / 留存判断里，坏货没有继续流通的比例。
   - 农残与清洗：农残 / 漂白 / 保鲜剂类货的判断正确率（correct）。
   - 机械伤识别：机械伤 / 褐变 / 失水 / 冷害类货的判断正确率（correct，误扔好货计错）。
   - 标签与真伪：沿用原「来源」口径——非安全货里，至少用过一次情报的比例。
   分类只读现有货品字段（agent / truth）与日志字段（correct / intel / carried / action / truth），
   不新增埋点、不猜旧记录；缺少 correct 布尔值的旧条目不计入四个正确率维度。
   均分参考 = 已出分轴的算术平均；不足两项时不显示（不是考试总分或排名）。 */

import { ITEMS } from "../data/items.js";

const MIN = { toxin:5, microbe:5, storage:5, residue:5, mechanic:5, label:5 };

const NAME_TO_ITEM = {};
Object.keys(ITEMS).forEach(id => {
  const it = ITEMS[id];
  if(it && it.name && !NAME_TO_ITEM[it.name]) NAME_TO_ITEM[it.name] = it;
});

const RE = {
  residue: /农药|农残|漂白|二氧化硫|保鲜剂|生长调节剂|6-苄基|防腐|多菌灵|腐霉利|克百威|抑霉唑/,
  toxin: /黄曲霉|曲霉|镰刀|赤霉|青霉|展青|赭曲|玉米赤霉|DON|呕吐毒素|甘薯酮|节菱孢|3-硝基丙酸|霉变|真菌毒素|交链孢|杂色曲霉/,
  microbe: /沙门|李斯特|布鲁|弯曲|大肠|蜡样|米酵菌酸|唐菖蒲|洋葱伯克|耶尔森|副溶血|肉毒|细菌|腐败|组胺|灰霉|酵母|切面微生物|微生物/,
  mechanic: /多酚氧化酶|褐变|后熟|失水|冷害|压伤|裂口|机械|碰伤|冻伤|采后|氧化|萎蔫|空心|物理伤/
};

function pct(n, d){ return d > 0 ? Math.max(0, Math.min(100, Math.round(n / d * 100))) : null; }
function hasCorrect(x){ return x && typeof x.correct === "boolean"; }

/* 每条日志按「元凶 / 状态」归到一个主要风险类别；归不进去的返回 null（如天然毒素、纯物理变化） */
function riskKind(x){
  if(!x) return null;
  const item = NAME_TO_ITEM[x.id] || ITEMS[x.id] || null;
  const agent = String(x.agent || (item && item.agent) || "");
  if(!agent) return null;
  if(RE.residue.test(agent)) return "residue";
  if(RE.toxin.test(agent)) return "toxin";
  if(RE.microbe.test(agent)) return "microbe";
  if(RE.mechanic.test(agent)) return "mechanic";
  return null;
}

function radar(log){
  const list = Array.isArray(log) ? log.filter(Boolean) : [];
  const total = list.length;

  const kindAxis = (id, name, short, desc, formula, issueLabel) => {
    const hits = list.filter(x => hasCorrect(x) && riskKind(x) === id);
    const right = hits.filter(x => x.correct).length;
    return {
      id, name, short, desc, formula, issueLabel,
      score: hits.length >= MIN[id] ? pct(right, hits.length) : null,
      sample: hits.length,
      need: MIN[id],
      wrong: hits.length - right
    };
  };

  const storageItems = list.filter(x => x.carried || x.action === "keep");
  const storageBad = storageItems.filter(x =>
    x.truth !== "safe" && (x.action === "sell" || x.action === "process" || x.action === "keep"));

  const risky = list.filter(x => x.truth && x.truth !== "safe");
  const sourced = risky.filter(x => Array.isArray(x.intel) && x.intel.length > 0);

  const axes = [
    kindAxis("toxin", "真菌毒素警觉", "真菌毒素",
      "霉变、黄曲霉毒素、呕吐毒素这类「加热也去不掉」的风险，判对了吗。",
      "真菌毒素类货的判对次数 ÷ 这类判断总数（误判计错；样本不足 5 条不给分）", "判错"),
    kindAxis("microbe", "微生物风险", "微生物",
      "细菌繁殖、腐败变质、米酵菌酸这类微生物风险，是否会直接卖或留存。",
      "微生物类货的判对次数 ÷ 这类判断总数（样本不足 5 条不给分）", "判错"),
    {
      id:"storage", name:"保质期与储存", short:"储存",
      desc:"隔夜、留存与临界货的处理，有没有让坏货继续流通。",
      formula:"（隔夜/留存判断数 − 坏货继续流通数）÷ 隔夜/留存判断数", issueLabel:"坏货继续流通",
      score: storageItems.length >= MIN.storage ? pct(storageItems.length - storageBad.length, storageItems.length) : null,
      sample: storageItems.length, need: MIN.storage, wrong: storageBad.length
    },
    kindAxis("residue", "农残与清洗", "农残清洗",
      "农残、漂白、保鲜剂这类「洗不掉、看不出」的风险，判断是否保守。",
      "农残 / 漂白 / 保鲜剂类货的判对次数 ÷ 这类判断总数（样本不足 5 条不给分）", "判错"),
    kindAxis("mechanic", "机械伤识别", "机械伤",
      "磕碰褐变、失水、冷害这类机械伤与生理变化，能否和腐败分开。",
      "机械伤 / 褐变 / 失水 / 冷害类货的判对次数 ÷ 这类判断总数（误扔好货计错）", "判错"),
    {
      id:"label", name:"标签与真伪", short:"标签真伪",
      desc:"面对来源、标签与供货商说法，有没有先用可核查的情报。",
      formula:"非安全货里，至少用过一次情报（送检 / 问供货商 / 翻手册 / AI 情报）的比例", issueLabel:"没查情报",
      score: risky.length >= MIN.label ? pct(sourced.length, risky.length) : null,
      sample: risky.length, need: MIN.label, wrong: risky.length - sourced.length
    }
  ];

  const scored = axes.filter(a => a.score != null);
  const overall = scored.length >= 2 ? Math.round(scored.reduce((a, b) => a + b.score, 0) / scored.length) : null;
  return { total, axes, overall, scored:scored.length, missing:axes.length - scored.length };
}

/* 强项 / 待补强 / 样本不足：只从真实分数与样本里挑，不编造建议项 */
function radarHighlights(r){
  const axes = (r && r.axes) || [];
  const scored = axes.filter(a => a.score != null);
  const strong = scored.slice().sort((a, b) => b.score - a.score || b.sample - a.sample)[0] || null;
  const weak = scored.slice().sort((a, b) => a.score - b.score || b.sample - a.sample)[0] || null;
  return { strong, weak, unscored: axes.filter(a => a.score == null) };
}

/* 一句话总结：只描述看得见的样本，不替玩家下结论 */
function radarSummary(r){
  if(!r || !r.total) return "还没有决策记录，雷达要打完一局才有形状。";
  const weak = r.axes.filter(a => a.score != null).sort((a, b) => a.score - b.score)[0];
  const miss = r.axes.filter(a => a.score == null).map(a => a.name);
  const parts = [];
  if(weak) parts.push(`目前最弱的一项：${weak.name} ${weak.score}`);
  if(miss.length) parts.push(`${miss.join("、")} 样本不足`);
  return parts.join(" · ") || "六项都还没有足够样本。";
}

export { MIN, pct, radar, radarHighlights, radarSummary };
