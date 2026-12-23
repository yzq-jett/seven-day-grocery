/* v4.2 能力雷达：只用决策日志，不引入新数值、不接外部模型。
   四项与公式（样本不足时返回 null，界面显示「样本不足」，不给假精度）：
   - 识别：判对次数 ÷ 总判断数；误扔好货计为错。样本 = 总判断数，<6 不给分。
   - 储存：（隔夜/留存判断数 − 坏货继续流通数）÷ 隔夜/留存判断数。
           坏货继续流通 = 非安全货被卖出/加工，或非安全货被「先放着」。样本 <3 不给分。
   - 来源：非安全货里，至少用过一次情报（送检/问供货商/翻手册）的比例。样本 <4 不给分。
   - 风险：（毒素型 + 致命档数 − 其中被卖出/加工数）÷（毒素型 + 致命档数）。样本 <2 不给分。
   均分参考 = 已出分轴的算术平均；不足两项时不显示（不是考试总分或排名）。 */

const MIN = { identify:6, storage:3, source:4, risk:2 };
function pct(n, d){ return d > 0 ? Math.max(0, Math.min(100, Math.round(n / d * 100))) : null; }

function radar(log){
  const list = Array.isArray(log) ? log.filter(Boolean) : [];
  const total = list.length;

  const identify = total >= MIN.identify ? pct(list.filter(x => x.correct).length, total) : null;

  const storageItems = list.filter(x => x.carried || x.action === "keep");
  const storageBad = storageItems.filter(x =>
    x.truth !== "safe" && (x.action === "sell" || x.action === "process" || x.action === "keep"));
  const storage = storageItems.length >= MIN.storage
    ? pct(storageItems.length - storageBad.length, storageItems.length) : null;

  const risky = list.filter(x => x.truth !== "safe");
  const sourced = risky.filter(x => Array.isArray(x.intel) && x.intel.length > 0);
  const source = risky.length >= MIN.source ? pct(sourced.length, risky.length) : null;

  const high = list.filter(x => x.truth === "toxin" || x.truth === "lethal");
  const highBad = high.filter(x => x.action === "sell" || x.action === "process");
  const risk = high.length >= MIN.risk ? pct(high.length - highBad.length, high.length) : null;

  const axes = [
    { id:"identify", name:"识别", score:identify, sample:total, need:MIN.identify,
      formula:"判对次数 ÷ 总判断数（误扔好货计为错）" },
    { id:"storage", name:"储存", score:storage, sample:storageItems.length, need:MIN.storage,
      formula:"（隔夜/留存判断数 − 坏货继续流通数）÷ 隔夜/留存判断数" },
    { id:"source", name:"来源", score:source, sample:risky.length, need:MIN.source,
      formula:"非安全货中，至少用过一次情报的比例" },
    { id:"risk", name:"风险", score:risk, sample:high.length, need:MIN.risk,
      formula:"（毒素型+致命档数 − 被卖出/加工数）÷（毒素型+致命档数）" }
  ];
  const scored = axes.filter(a => a.score != null);
  const overall = scored.length >= 2 ? Math.round(scored.reduce((a, b) => a + b.score, 0) / scored.length) : null;
  return { total, axes, overall, scored:scored.length, missing:axes.length - scored.length };
}

/* 一句话总结：只描述看得见的样本，不替玩家下结论 */
function radarSummary(r){
  if(!r || !r.total) return "还没有决策记录，雷达要打完一局才有形状。";
  const weak = r.axes.filter(a => a.score != null).sort((a, b) => a.score - b.score)[0];
  const miss = r.axes.filter(a => a.score == null).map(a => a.name);
  const parts = [];
  if(weak) parts.push(`目前最弱的一项：${weak.name} ${weak.score}`);
  if(miss.length) parts.push(`${miss.join("、")} 样本不足`);
  return parts.join(" · ") || "四项都还没有足够样本。";
}

export { MIN, pct, radar, radarSummary };
