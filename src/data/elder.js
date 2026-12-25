/* v4.22 社区/老年大字版（界面名：大字版）静态文案与映射
   说明：
   - 复用试吃关固定教学货 apple1 与 judgeTrial 判定，五处置码值沿用玩法（sell/process/discard/ret/keep）；
   - 本文件只放生活化文案，不改判定、不写存储、不调用网络/AI；
   - 若未来更换试吃关固定教学货，苹果专属文案须同步重写并复核。 */
const ELDER = {
  itemId: "apple1",
  title: "七日菜店 · 大字版",
  docTitle: "七日菜店 · 大字版",
  lead: ["慢慢看，不着急。", "今天看三样，再看今日账本。"],
  boundaryShort: "科普演示，不构成食品安全或医疗建议。",
  boundaryLong: "先看依据，再决定扔不扔。这是食品安全科普，不是医疗建议，也不能代替医生或专业机构的判断。",
  home: {
    pick: "看三样菜",
    ledger: "今日账本",
    back: "返回",
    magnet: "给长辈的冰箱贴 · A5 打印卡"
  },
  basisLabels: {
    smell: "气味",
    mold: "外观霉斑",
    touch: "触感",
    date: "日期",
    cut: "切开看"
  },
  basisHints: {
    smell: "闻一闻",
    mold: "看表面有没有霉",
    touch: "摸一摸、按一按",
    date: "看放了多久",
    cut: "切开看里面"
  },
  /* 依据反馈（basisOk 沿用 v411 映射表，只改生活化说明） */
  basisFeedback: {
    smell: "没有酒味、酸味，说明它还没发酵或腐败。",
    mold: "表面没有霉斑、没有渗水，排除了霉菌侵染。",
    touch: "磕碰处摸着还硬，只是表层变褐，没有软烂。",
    date: "日期只能说明放了多久，解释不了这块磕碰。",
    cut: "切开看不是这袋苹果的关键：判断它主要靠表面和手感。"
  },
  /* 处置：显示名、提示、码值、结果状态与反馈 */
  actions: [
    { id: "sell", label: "直接吃", hint: "削掉变色处就能吃", status: "合适", text: "这袋苹果还能吃，削掉变色处就行；没有浪费好货。" },
    { id: "process", label: "彻底加热后再吃", hint: "煮透或热透再吃", status: "合适", text: "加热后也能吃，但削掉变色处直接吃更省事；好货没有浪费。" },
    { id: "discard", label: "丢掉", hint: "当垃圾扔掉", status: "太可惜", text: "这袋其实还能吃，扔掉太可惜；下次先看看有没有霉、摸一摸硬不硬。" },
    { id: "ret", label: "退回商家", hint: "拿回去退换", status: "不太合适", text: "这袋苹果本身没有问题，退回去可惜，也麻烦。" },
    { id: "keep", label: "先放着", hint: "留到明天再看", status: "要留意", text: "它今天吃最好；放久了可能变软，别把好货放成坏货。" }
  ],
  apple1: {
    shortName: "磕碰苹果",
    cardText: "只磕坏一小块发褐，摸着还硬，没有毛。",
    basisChips: [
      { id: "mold", label: "看外皮" },
      { id: "touch", label: "摸一摸" },
      { id: "smell", label: "闻气味" }
    ],
    quickActions: [
      { id: "sell", label: "能吃 · 削掉坏处", tone: "ok" },
      { id: "discard", label: "不能吃 · 丢掉", tone: "bad" }
    ],
    step1Title: "这袋苹果还能吃吗？",
    step1Text: "苹果磕了一块，磕碰的地方发褐，摸着还硬，没有霉，也没有酒味。",
    imageAlt: "一只表皮磕碰处发褐的苹果",
    clues: "线索：只有磕碰处变褐 · 摸着硬实 · 没有霉、没有酒味",
    askBasis: "你凭什么判断？（选一条）",
    basisTip: "不计时，慢慢选。选一条就进下一步。",
    step2Title: "这一份，怎么处理？",
    step3Title: "真实情况：这袋苹果还能吃",
    why: "苹果磕碰后，里面的酶让颜色变褐，不是细菌或霉菌。摸着硬、没有霉、没有酒味，削掉变色处就能吃。",
    memory: "磕碰变褐不等于发霉；没霉、没酒味、摸着硬，削掉变色处还能吃。",
    limit: "只针对题面这一袋；拿不准就不吃；发霉、有酒味、发软渗水别吃。"
  },
  ledger: {
    title: "今日账本",
    estTag: "（估算）",
    emptyTitle: "还没有账本",
    emptyText: "先看一袋菜；或请家人打开普通版，开一局七日经营。",
    errorTitle: "暂时读不到账本",
    errorText: "本机记录暂时不可用，不影响你看菜。",
    startedTitle: "本局还没有判断记录",
    startedText: "先完成一单，再回来看看这本账。",
    estNote: "每份按 0.5 公斤、每公斤按 2.5 公斤二氧化碳估算（FAO，2013）。这是估算，不是称重。",
    zeroNum: "0 份 · 0 公斤 · 0 公斤二氧化碳（CO₂e）"
  },
  /* P1 附件：给长辈的 A5 冰箱贴 / 打印卡（逐字沿用规格 §5.3） */
  magnet: {
    title: "给长辈的冰箱贴",
    intro: "看着不太对，先别急着吃，也别急着扔。",
    checks: [
      "一看看：有没有霉斑、白毛、怪颜色？",
      "二闻闻：有没有酸味、酒味、哈喇味？",
      "三摸摸：是不是发黏、发软、渗水？"
    ],
    unsure: "拿不准，就问家里人或专业人员；先别吃。",
    throwHead: "这三样，直接丢，别回锅：",
    throwList: [
      "· 发霉的花生、玉米、坚果",
      "· 常温放了一夜的米饭、泡得太久发黏的木耳",
      "· 断面发红的甘蔗"
    ],
    keepHead: "这些别误扔：",
    keepList: [
      "· 只是磕碰变褐、摸着还硬的苹果：削掉变色处可以吃",
      "· 结出白色颗粒、没有霉毛和异味的蜂蜜：是结晶，可以吃"
    ],
    remember: "记住：发霉和毒素，不靠“切掉、洗洗、煮透”解决。",
    boundary: "本卡是食品安全科普，不是医疗建议，也不能代替医生的判断。"
  }
};

/* v4.25：大字版第 2、3 袋菜（独立导出常量，不改 ELDER 既有字段结构）。
   判定由 src/game/elder-scenes.js 的 judgeElderExtra 纯计算；
   文案不出现分数、排名、经营数值等词。 */
const ELDER_EXTRA_SCENES = [
  {
    id: "rice",
    itemId: "ricebowl",
    scene: "rice-bowl",
    shortName: "隔夜米饭",
    cardText: "吃了留了一晚上，米粒有点发黏。",
    basisChips: [
      { id: "date", label: "看状态" },
      { id: "touch", label: "摸一摸" },
      { id: "smell", label: "闻气味" }
    ],
    quickActions: [
      { id: "process", label: "热透再吃", tone: "ok" },
      { id: "discard", label: "不能吃 · 丢掉", tone: "bad" }
    ],
    step1Title: "这锅隔夜米饭还能吃吗？",
    step1Text: "昨晚的米饭留在电饭锅里，在室温下放了一夜。闻着没什么怪味，米粒有点发黏。",
    clues: "线索：室温放了一夜 · 闻着正常 · 米粒略发黏",
    imageAlt: "一碗常温放置一夜的米饭",
    basis: "date",
    altBases: ["date", "touch", "smell"],
    action: "discard",
    step3Title: "真实情况：这锅米饭要整锅丢掉",
    why: "米饭在室温放一夜，细菌可能繁殖并产生耐热的毒素，回锅炒热也去不掉。闻着没味不代表安全。",
    memory: "常温放了一夜的米饭，别靠回锅加热硬救；拿不准就倒掉。",
    limit: "只针对题面这一锅；这是科普提示，不是医疗建议。",
    basisFb: {
      smell: "细菌产的耐热毒素不一定有气味，闻着正常也可能有风险。",
      mold: "没长霉不等于没细菌毒素，有些细菌看不见。",
      touch: "米粒发黏提示已经变质，和放置时间互相印证。",
      date: "常温放了一夜是关键信息：细菌已经有足够时间繁殖。",
      cut: "米饭不用切开看，关键是它在室温放了多久。"
    },
    actionFb: {
      sell: { label: "直接吃", status: "不合适", text: "闻着没味也可能有毒素，别直接吃。" },
      process: { label: "彻底加热后再吃", status: "不合适", text: "煮透也去不掉这类耐热毒素，别指望回锅解决。" },
      discard: { label: "丢掉", status: "合适", text: "整锅丢掉，不拿健康冒险，这是最稳妥的处理。" },
      ret: { label: "退回商家", status: "不合适", text: "剩饭是自家放了一夜，不是商家的责任，直接倒掉更省事。" },
      keep: { label: "先放着", status: "要留意", text: "继续放着只会更危险，别留到下一顿。" }
    }
  },
  {
    id: "peanut",
    itemId: "peanut1",
    scene: "peanut",
    shortName: "变色花生",
    cardText: "颜色发暗，闻着有股油哈味。",
    basisChips: [
      { id: "mold", label: "看颜色" },
      { id: "touch", label: "摸一摸" },
      { id: "smell", label: "闻气味" }
    ],
    quickActions: [
      { id: "sell", label: "能吃", tone: "ok" },
      { id: "discard", label: "不能吃 · 丢掉", tone: "bad" }
    ],
    step1Title: "这袋花生还能吃吗？",
    step1Text: "柜子里翻出一袋花生：大约一成果仁变色、带灰绿斑，闻着有轻微哈喇味。家里人说把坏的挑出去、炒一炒就行。",
    clues: "线索：部分果仁灰绿斑 · 轻微哈喇味 · 想挑掉再炒",
    imageAlt: "一袋部分变色的花生",
    basis: "mold",
    altBases: ["mold", "smell"],
    action: "discard",
    step3Title: "真实情况：这袋花生要整袋丢掉",
    why: "灰绿斑提示可能发霉，容易产生黄曲霉毒素。这种毒素很耐热，挑出坏的再炒也去不掉，整袋丢掉最安全。参考：GB 2761 对花生黄曲霉毒素有严格限量要求。",
    memory: "花生一旦霉变，挑粒、清洗、回锅炒都去不掉毒素。",
    limit: "只针对题面这一袋；现实里拿不准就不吃。",
    basisFb: {
      smell: "哈喇味提示油脂氧化、已经变质，闻着不对就别吃。",
      mold: "看霉斑最直接：灰绿斑提示可能发霉，可能带黄曲霉毒素。",
      touch: "摸一摸发现不了毒素，发霉的花生照样可能看着完整。",
      date: "放得久不久不是关键，关键是已经出现变色和灰绿斑。",
      cut: "切开也去不掉毒素，看到霉斑就该整袋处理。"
    },
    actionFb: {
      sell: { label: "直接吃", status: "不合适", text: "有霉斑的花生可能带毒素，别直接吃。" },
      process: { label: "彻底加热后再吃", status: "不合适", text: "高温也去不掉黄曲霉毒素，炒一炒不能解决。" },
      discard: { label: "丢掉", status: "合适", text: "整袋丢掉最安全，挑出坏的也不能保证去净毒素。" },
      ret: { label: "退回商家", status: "不合适", text: "这是家里存放受潮变质，直接丢掉比找商家省事。" },
      keep: { label: "先放着", status: "要留意", text: "继续放着可能让更多果仁受潮发霉，别留。" }
    }
  }
];

export { ELDER, ELDER_EXTRA_SCENES };
