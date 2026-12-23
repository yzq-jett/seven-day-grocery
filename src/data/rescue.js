/* v4.24.0 · 30 秒复核台（独立模块）
   说明：
   - 只做「观察 → 规则 → 处置卡」，本地默认零 Key、零网络、零 /api；
   - 规则只读标签与人工单选（气味 / 久泡），不读模型文本结论；
   - 本文件集中预置场景、标签枚举、规则文案、卡片文案、BYOK 默认值与边界声明；
   - 不读写任何既有 qcr_* 键，进度由 src/game/rescue.js 单独写入 qcr_rescue_v1。 */

export const RESCUE_TAGS = ["uniform_powder", "enzymatic_browning", "slimy", "long_soak", "other"];
export const RESCUE_RISK_FLAGS = ["mold_fuzzy"];
export const RESCUE_FORBIDDEN_TAGS = ["off_odor", "heat_stable_toxin_risk"];

export const RESCUE_TAG_OPTIONS = [
  { id: "uniform_powder", label: "均匀白霜 / 白色粉末（连片）" },
  { id: "enzymatic_browning", label: "局部褐变（酶促褐变）" },
  { id: "slimy", label: "表面有黏液光泽" },
  { id: "long_soak", label: "浸泡时间久" },
  { id: "other", label: "其他异常 / 说不清" }
];

export const RESCUE_RISK_OPTIONS = [
  { id: "mold_fuzzy", label: "绒毛状霉斑（mold_fuzzy）" }
];

export const RESCUE_SMELL_OPTIONS = ["无", "有", "不确定"];
export const RESCUE_SOAK_OPTIONS = ["否", "是", "不确定"];

export const RESCUE_SOURCES = {
  preset: "本地演示 · 预置 AI 观察文本，未调用大模型",
  byokOk: "BYOK 模型观察 · 已过滤标签",
  byokFail: "BYOK 失败 · 纯人工核对（未调用模型）",
  manual: "人工修改后重新判定 · 本地规则"
};

export const RESCUE_MEASURED = { planned: "2 场 × 15 人", status: "待录入" };

export const RESCUE_BOUNDARY =
  "本工具是公益科普，不构成食品安全或医疗建议，也不能代替医生或专业机构的判断；拿不准就不吃，必要时咨询专业人员。";

export const RESCUE_CARD_FOOTERS = [
  "本卡是食品安全科普，不是医疗建议，也不能代替医生或专业机构的判断。",
  "拿不准就不吃；发霉、霉味、久泡发黏一律丢弃，不靠切掉、洗洗或回锅解决。"
];

export const RESCUE_SLOGAN = "别扔错，别吃错——先看依据，再做决定。";

export const RESCUE_RULES = {
  "R-01": {
    code: "R-01",
    name: "高风险信号 · 通用红线",
    basis:
      "出现黏液光泽、明显变质等高风险信号时，不要靠闻、尝、切掉或回锅处理；直接丢弃更安全，避免继续扩散或误食。"
  },
  "R-02": {
    code: "R-02",
    name: "木耳久泡红线",
    basis:
      "木耳、银耳等长时间室温泡发，可能被椰毒假单胞菌污染并产生米酵菌酸。米酵菌酸耐热，日常焯水、炒煮不足以可靠破坏；且「没有异味」不能作为安全依据。泡发应冷藏、短时，泡发过久一律不救。"
  },
  "R-02b": {
    code: "R-02b",
    name: "霉斑与异味红线",
    basis:
      "表面出现绒毛状霉斑，或闻到霉味、酸败味、酒味等异味，说明可能已发生霉变或腐败；霉菌毒素可能扩散到看着完好的部分，切掉、洗净、加热都不能保证安全，直接丢弃，不尝不试。"
  },
  "R-03": {
    code: "R-03",
    name: "依据不足 · 暂缓判断",
    basis:
      "仅凭外观照片无法排除所有风险，气味、存放时间等关键信息缺失时，保守处理比侥幸尝试更安全。"
  },
  "R-04": {
    code: "R-04",
    name: "局部褐变 · 削掉再吃",
    basis:
      "苹果切开或磕碰后，多酚氧化酶催化酚类物质氧化，形成褐色物质，属于酶促褐变，本身不产生毒素。能否食用要看有没有霉斑、软烂、发酵味；局部碰伤削去变色部分即可，整只丢弃属于不必要的浪费。"
  },
  "R-05": {
    code: "R-05",
    name: "均匀白霜 · 不是发霉",
    basis:
      "巧克力在温度波动下，可可脂会重新结晶并析出到表面形成白霜，属于物理变化，不改变食用安全性。真正的霉变常伴随绒毛状斑点、受潮软化和霉味；判断依据是「有没有霉斑与异味」，而不是「有没有变白」。"
  }
};

export const RESCUE_CARDS = {
  can_eat: {
    outcome: "can_eat",
    label: "可以吃",
    big: "通常可以吃：更像脂霜，不是霉",
    actions: [
      "① 核对表面有无绒毛状斑点或绿黑霉点；",
      "② 闻一下有无霉味、哈喇味；",
      "③ 两项都没有即可正常食用，若出现任一则整份丢弃。"
    ]
  },
  trim_then_eat: {
    outcome: "trim_then_eat",
    label: "处理后可吃",
    big: "削掉变色处，剩下的可以吃",
    actions: [
      "① 削去变色及周围一圈果肉；",
      "② 确认切口无霉斑、无软烂流水、无发酵酒味；",
      "③ 满足后食用剩余部分，变色部分丢弃"
    ]
  },
  unknown: {
    outcome: "unknown",
    label: "先别下结论",
    big: "证据不足，别靠猜",
    actions: [
      "① 补确认气味与泡发/存放时间后重新出卡；",
      "② 仍不确定时宁可丢弃或咨询专业检测；",
      "③ 绝不靠试吃来验证安全"
    ]
  },
  discard: {
    outcome: "discard",
    label: "直接丢弃",
    big: "这份直接丢",
    actions: [
      "整份丢弃，不尝、不试、不喂给家人或宠物。",
      "不靠切掉、洗洗、回锅或加调料来解决。",
      "接触过的容器清洗，处理完洗手。"
    ]
  },
  discard_soak: {
    outcome: "discard",
    label: "直接丢弃",
    big: "存在高风险信号：整批丢弃，不要靠煮透或试吃验证",
    actions: [
      "① 整批丢弃，连同接触水体与容器一并清理，绝不试吃；",
      "② 容器开水烫洗晾干；",
      "③ 木耳银耳以后冷藏短时泡发，室温久泡一律不救"
    ]
  }
};

function detectDiscardBasisCode(tags, risk_flags, smell, soak){
  if(soak === "是" || tags.includes("long_soak")) return "R-02";
  if(risk_flags.includes("mold_fuzzy") || smell === "有") return "R-02b";
  return "R-01";
}

export const RESCUE_SCENARIOS = [
  {
    id: "white_chocolate",
    shortTitle: "白霜巧克力",
    title: "白霜巧克力",
    question: "这块巧克力表面的白霜，是发霉吗？",
    observation: "表面覆盖一层均匀白色粉末，分布连片，未见绒毛状斑点",
    tags: ["uniform_powder"],
    risk_flags: [],
    smell: "无",
    soak: "否",
    note: "",
    signLabel: "示意图",
    svg: `<svg viewBox="0 0 160 120" role="img" aria-label="白霜巧克力示意图"><rect x="18" y="22" width="124" height="76" rx="10" fill="#4b2f1f"/><rect x="27" y="30" width="106" height="60" rx="6" fill="#6b442b"/><path d="M80 30v60M27 60h106" stroke="#4b2f1f" stroke-width="4"/><g fill="#f4efe4" opacity=".92"><circle cx="46" cy="44" r="7"/><circle cx="60" cy="50" r="6"/><circle cx="74" cy="42" r="7"/><circle cx="92" cy="48" r="6"/><circle cx="108" cy="42" r="7"/><circle cx="122" cy="50" r="6"/><circle cx="42" cy="73" r="6"/><circle cx="58" cy="79" r="7"/><circle cx="76" cy="72" r="6"/><circle cx="94" cy="79" r="7"/><circle cx="112" cy="73" r="6"/></g><text x="80" y="114" text-anchor="middle" font-size="10" fill="#7a6552">示意图</text></svg>`
  },
  {
    id: "woodear",
    shortTitle: "泡发过久黑木耳",
    title: "泡发过久黑木耳",
    question: "这盆泡了一夜的黑木耳，还能吃吗？",
    observation: "木耳膨大浸于水中，局部表面有黏液光泽，浸泡时间久",
    tags: ["long_soak", "slimy"],
    risk_flags: [],
    smell: "无",
    soak: "是",
    note: "闻着没异味不代表安全",
    signLabel: "示意图",
    svg: `<svg viewBox="0 0 160 120" role="img" aria-label="泡发过久黑木耳示意图"><rect x="14" y="58" width="132" height="44" rx="14" fill="#8fb7c9" opacity=".55"/><ellipse cx="52" cy="63" rx="23" ry="15" fill="#26201d"/><ellipse cx="92" cy="60" rx="27" ry="17" fill="#302721"/><ellipse cx="122" cy="72" rx="17" ry="12" fill="#221c19"/><ellipse cx="65" cy="81" rx="24" ry="14" fill="#2b241f"/><ellipse cx="103" cy="85" rx="21" ry="11" fill="#3a2e27"/><path d="M38 58c8-7 18-8 26-3M82 51c9-6 21-5 29 1M112 66c7-4 13-3 19 0" stroke="#9eb6aa" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/><circle cx="48" cy="69" r="1.8" fill="#cfd8cf"/><circle cx="98" cy="66" r="1.8" fill="#cfd8cf"/><circle cx="114" cy="77" r="1.8" fill="#cfd8cf"/><text x="80" y="114" text-anchor="middle" font-size="10" fill="#7a6552">示意图</text></svg>`
  },
  {
    id: "bruised_apple",
    shortTitle: "磕碰褐变苹果",
    title: "磕碰褐变苹果",
    question: "苹果磕了一块发褐，还能吃吗？",
    observation: "表面一处局部褐色凹陷，边缘较清晰，未见霉毛与渗液",
    tags: ["enzymatic_browning"],
    risk_flags: [],
    smell: "无",
    soak: "否",
    note: "",
    signLabel: "示意图",
    svg: `<svg viewBox="0 0 160 120" role="img" aria-label="磕碰褐变苹果示意图"><path d="M80 24c23 0 42 19 42 43 0 25-20 42-42 42S38 92 38 67c0-24 19-43 42-43z" fill="#c94b3f"/><path d="M80 24c-3-9 3-14 10-15" stroke="#5c3a21" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M89 10c9-5 17-2 20 4-8 4-15 2-20-4z" fill="#4f8a58"/><ellipse cx="108" cy="73" rx="18" ry="15" fill="#7b4a29"/><ellipse cx="108" cy="73" rx="12" ry="9" fill="#93603a" opacity=".8"/><text x="80" y="114" text-anchor="middle" font-size="10" fill="#7a6552">示意图</text></svg>`
  }
];

export const RESCUE_BYOK = {
  title: "可选实验：自带 API Key 直连模型 · 因浏览器 CORS 或网络可能失败，失败可降级手动核对",
  defaultBaseUrl: "https://api.openai.com/v1",
  defaultModel: "gpt-4o-mini",
  examples: [
    { name: "火山方舟", url: "https://ark.cn-beijing.volces.com/api/v3", note: "模型如 doubao-vision 系列，需已开通" },
    { name: "阿里云百炼", url: "https://dashscope.aliyuncs.com/compatible-mode/v1", note: "模型如 qwen-vl-plus / qwen-vl-max" },
    { name: "OpenAI", url: "https://api.openai.com/v1", note: "模型如 gpt-4o-mini" }
  ],
  note: "各平台模型名以你自己控制台开通的为准，仅支持图像输入模型。",
  timeoutMs: 20000
};

export const RESCUE_PROMPT =
  "你只做画面观察，不做食品安全结论。请严格只返回 JSON，不要 markdown 代码块，不要多余文字：" +
  '{"observation":"一句中文观察描述","tags":[],"risk_flags":[]}。' +
  'tags 只能从 ["uniform_powder","enzymatic_browning","slimy","long_soak","other"] 选择；' +
  'risk_flags 只能使用 ["mold_fuzzy"]。不要输出能不能吃、处置建议或置信度。';

export function buildRescueCard({ outcome, ruleCode, ruleName, scenario, observation, source }){
  const cardKey = outcome === "discard" && ruleCode === "R-02" ? "discard_soak" : outcome;
  const base = RESCUE_CARDS[cardKey] || RESCUE_CARDS.unknown;
  const rule = RESCUE_RULES[ruleCode] || RESCUE_RULES["R-03"];
  return {
    outcome: base.outcome,
    label: base.label,
    big: base.big,
    actions: base.actions.slice(),
    observation: observation || (scenario && scenario.observation) || "",
    scenarioTitle: (scenario && scenario.title) || "自定义照片",
    ruleCode: rule.code,
    ruleName: ruleName || rule.name,
    basis: rule.basis,
    slogan: RESCUE_SLOGAN,
    footerLines: RESCUE_CARD_FOOTERS.slice(),
    source: source || RESCUE_SOURCES.preset
  };
}

export function buildRescueCardText(card){
  if(!card) return "";
  const lines = [
    `【${card.label}】${card.big}`,
    `场景：${card.scenarioTitle}`,
    `观察摘要：${card.observation}`,
    "怎么做：",
    ...card.actions,
    `规则：${card.ruleCode} · ${card.ruleName}`,
    `依据：${card.basis}`,
    card.slogan,
    ...card.footerLines,
    `来源：${card.source}`
  ];
  return lines.join("\n");
}

export { detectDiscardBasisCode };
