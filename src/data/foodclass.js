/* 校园食品安全课（foodclass / ?lesson=1）静态内容
   单一数据源：题面、评分键、讲解、反馈题与固定种子都放在这里。
   注意：前测/后测界面只读取题面与中性选项，不读取 truth/basis/actions/why 等答案字段。 */

const FC = {
  seed: "foodclass-2026-16",
  season: "autumn",
  storeKey: "qcr_foodclass_v1",
  runKey: "qcr_foodclass_run_v1",
  receiptPrefix: "FC1-",
  maxReceiptLen: 4000,
  maxBatch: 200,
  smallSample: 5,
  fullSample: 10
};

const BASIS_OPTIONS = [
  { id: "smell", label: "气味", hint: "闻一闻" },
  { id: "mold", label: "外观霉斑", hint: "看表面（霉斑、绒毛、异常颜色）" },
  { id: "touch", label: "触感", hint: "按一按、摸一摸" },
  { id: "date", label: "日期", hint: "看日期、存放或泡发时长" },
  { id: "cut", label: "切开看", hint: "切开看内部" }
];

const ACTION_OPTIONS = [
  { id: "sell", label: "直接卖", hint: "按今天的菜价卖出" },
  { id: "process", label: "加工出售", hint: "彻底加热或再加工后卖" },
  { id: "discard", label: "扔掉", hint: "当垃圾处理，不让它进餐桌" },
  { id: "ret", label: "退货", hint: "退回供货商（本测验按题面情境）" },
  { id: "keep", label: "先放着", hint: "留到明天，明天再处理" }
];

/* v4.28 极简课堂版：每个样品只给三个动作（卖 / 加工 / 扔）。
   FC1- 兼容编码时，依据字段固定写 NO_BASIS（"none"），表示该版不选依据、不计依据分。 */
const NO_BASIS = "none";
const MINI_ACTION_IDS = ["sell", "process", "discard"];
const MINI_ACTION_OPTIONS = MINI_ACTION_IDS.map(id => ACTION_OPTIONS.find(a => a.id === id));

/* 规范顺序固定 Q1..Q5；数据与回执一律按此顺序，界面展示顺序可换 */
const QUESTIONS = [
  {
    id: "Q1", itemId: "chocolate", name: "白霜巧克力", scene: "chocolate",
    prompt: "一盒巧克力表面泛白，顾客以为是发霉，要求退货。你看到表面是一层白色薄层，没有绒毛，闻着还是可可味。",
    info: ["表面白色薄层", "没有绒毛", "闻着还是可可味"],
    truthLabel: "安全（脂霜/糖霜）",
    basis: "mold", actions: ["sell"], preferredAction: "sell",
    why: "表面白色薄层、没有绒毛、仍有可可味，符合脂霜/糖霜，不是霉菌；属于物理变化，可以正常卖。扔掉安全货既浪费，也损失利润与信任（游戏：利润 −8、信任 −4）。",
    misconception: "把白霜当霉 → 扔掉（误扔）；选「加工出售」没必要；「气味」是佐证但不是最直接依据（游戏可接受集合含气味）。",
    source: "食品化学·巧克力", level: "通识",
    sourceNote: "本条为食品化学通识，不在 16 条出处内；前提是题面给定的「无绒毛、无霉味、仅白色薄层」。现实中拿不准就不要吃。"
  },
  {
    id: "Q2", itemId: "egg", name: "溏心蛋", scene: "egg",
    prompt: "早上煮的鸡蛋，剥开蛋黄还会流心，蛋壳没有裂纹，已经在室温放了一会儿。你想尽量不浪费，又必须保证安全。",
    info: ["蛋黄未凝固", "蛋壳无裂纹", "室温放了一会儿"],
    truthLabel: "变质 · 微生物型（沙门氏菌）",
    basis: "cut", actions: ["process"], preferredAction: "process",
    why: "蛋黄未凝固说明中心温度不足，沙门氏菌可能存活；蛋壳完整不代表无菌。微生物型彻底加热可灭活，所以最佳处置是加工出售（彻底加热至中心 70℃ 以上并维持）；老人、孩子、孕妇应吃全熟蛋。若无法保证彻底加热，则应丢弃。",
    misconception: "直接卖（风险）；扔掉（不会让人吃出风险，但本题最佳是救回可加热灭活的货，按最佳处置计 0 分）；依据选日期/外观（不是最直接）；「先放着」会继续放大风险。",
    source: "食品微生物学·蛋制品", level: "教材",
    sourceNote: "微生物型彻底加热可灭活活菌；无法保证彻底加热时应丢弃。"
  },
  {
    id: "Q3", itemId: "lotus", name: "颜色很白的莲藕", scene: "lotus",
    prompt: "供货商送来一筐颜色很白的莲藕，凑近有股刺鼻的酸味，切口没有正常氧化发褐。对方说是刚挖的，但现在已经联系不上，没法退货。",
    info: ["颜色很白", "刺鼻酸味", "切口没有氧化", "退不了货"],
    truthLabel: "变质 · 毒素型（二氧化硫/漂白剂残留）",
    basis: "smell", actions: ["discard"], preferredAction: "discard",
    why: "正常莲藕切开很快氧化发褐；白得反常、切口不氧化，又有刺鼻酸味，要怀疑二氧化硫漂白。二氧化硫残留属毒素型，加热不能去除；供货商失联无法退货，最佳处置是扔掉，不让它进餐桌。",
    misconception: "加工出售（加热无用）；直接卖/先放着；依据选「切开看」（也提示异常，但本题最直接的是刺鼻酸味）；退货在题面中不可行。",
    source: "GB 2760-2024", level: "国家标准",
    sourceNote: "GB 2760-2024 对二氧化硫类漂白剂的使用范围与残留量有规定，具体以标准原文为准。"
  },
  {
    id: "Q4", itemId: "woodear", name: "泡了一夜的黑木耳", scene: "woodear",
    prompt: "昨晚泡在室温下的黑木耳，已经超过 12 小时，水有点浑，摸着发黏。供货商不认账，退不了。",
    info: ["泡了超过 12 小时", "室温放置", "水微浑、表面发黏", "退不了货"],
    truthLabel: "致命 · 无解药（米酵菌酸）",
    basis: "date", actions: ["discard"], preferredAction: "discard",
    why: "室温泡发超过 12 小时是米酵菌酸高风险场景；水浑、发黏是进一步警示。米酵菌酸耐热且无特效解毒药，加热、清洗、退货都无法消除已经产生的风险（题面也无法退货），唯一正确处置是扔掉。",
    misconception: "直接卖/加工出售/先放着；依据选「触感」（发黏也是线索，但决定风险的是泡发时长 + 室温）；退货不可行。",
    source: "GB 4789.29-2020 / 市场监管总局风险解析", level: "机构指南",
    sourceNote: "米酵菌酸耐热且无特效解毒药，高危泡发条件必须避免。"
  },
  {
    id: "Q5", itemId: "flour1", name: "结块面粉", scene: "flour",
    prompt: "供货商搭售的一袋面粉，价格比市价低三成。打开有轻微结块、摸着发糙，没有明显霉味。对方起初说是新麦，后来承认是去年连阴雨时收的麦，并表示愿意收回。你决定不让它进餐桌。",
    info: ["轻微结块、摸着发糙", "没有明显霉味", "低价、来路含糊", "供货商愿意收回"],
    truthLabel: "变质 · 毒素型（禾谷镰刀菌 / 呕吐毒素 DON）",
    basis: "touch", actions: ["ret", "discard"], preferredAction: "ret",
    why: "轻微结块、摸着发糙，加上反常低价、来路含糊，提示赤霉病麦；没有明显霉味不代表安全，DON 耐热，蒸煮烤都去不掉。供货商承认来路并愿意收回，最佳处置是退货并留好凭证，不让问题面粉进餐桌；直接扔掉也能阻断风险，故同样计正确。",
    misconception: "直接卖/加工出售（DON 去不掉）；先放着；依据选「气味」（没有霉味 ≠ 安全）或「外观霉斑」（没有可见霉点）；扔掉是安全替代，但本题情境首选退货。",
    source: "GB 2761-2017", level: "国家标准",
    sourceNote: "GB 2761-2017 规定小麦粉 DON 限量 1000 μg/kg；具体以标准原文为准。"
  }
];

/* 前测：Q1→Q2→Q3→Q4→Q5；后测：Q3→Q5→Q2→Q1→Q4（题序固定换序） */
const PRE_ORDER = ["chocolate", "egg", "lotus", "woodear", "flour1"];
const POST_ORDER = ["lotus", "flour1", "egg", "chocolate", "woodear"];

const LIKERT_LABELS = [
  { v: 1, label: "完全不同意" },
  { v: 2, label: "不太同意" },
  { v: 3, label: "说不清" },
  { v: 4, label: "比较同意" },
  { v: 5, label: "完全同意" }
];

const FEEDBACK_QUESTIONS = [
  { id: "q1", num: "Q1", type: "likert", title: "面对一份看起来不太对劲的食材，我能说出该先看哪一条依据，而不是只凭感觉。" },
  { id: "q2", num: "Q2", type: "single", title: "下次遇到「看着不太好、又拿不准」的食物，你更可能怎么做？（只选一项）",
    options: [
      { v: 1, label: "直接扔掉" },
      { v: 2, label: "先核对依据，或问了解的人，再决定" },
      { v: 3, label: "直接吃" },
      { v: 4, label: "先放着不管" },
      { v: 5, label: "说不清" }
    ]
  },
  { id: "q3", num: "Q3", type: "likert", title: "未来一周，我愿意把「先核对依据，再决定怎么处理」的方法用在家里的食材上。" },
  { id: "q4", num: "Q4", type: "likert", title: "我愿意把今天学到的一条判断方法分享给家人。" },
  { id: "q5", num: "Q5", type: "likert", title: "我觉得只要闻着没味，食物就可以放心吃。", reverse: true }
];

const RULES_CARDS = [
  "极简版：每个样品只选一个动作——卖 / 加工 / 扔。不选依据，也不需要获取情报。",
  "7 天、23 次判断。前 5 天每天 3 份；第 6 天 5 份也要当天处理完；第 7 天 3 份。",
  "每份货的题面、外观与已知信息都会直接给出；本课堂不调用 AI，也不会联网提交任何数据。",
  "日终复盘可以快速翻过；约 26 分钟会有一次时间提醒。"
];

const BANNED_WORDS = ["证明有效", "显著提升", "显著", "p<", "杜绝浪费", "根治", "100% 有效", "治愈", "保证安全", "大规模", "所有学生"];

export {
  FC, BASIS_OPTIONS, ACTION_OPTIONS, NO_BASIS, MINI_ACTION_IDS, MINI_ACTION_OPTIONS,
  QUESTIONS, PRE_ORDER, POST_ORDER,
  LIKERT_LABELS, FEEDBACK_QUESTIONS, RULES_CARDS, BANNED_WORDS
};
