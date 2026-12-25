/* 家庭带回家卡（?family=1 / ?family=print）静态内容
   单一数据源：3 道家庭场景、家庭版措辞、A5 正反面文案与回执规则都放在这里。
   口径：不计分、不排名、不进入课堂有效配对；只改家庭场景显示文案，不改玩法判定与 59 份货品。 */

export const FAMILY = {
  runKey: "qcr_familycard_run_v1",
  storeKey: "qcr_familycard_v1",
  receiptPrefix: "FM1-",
  maxReceiptLen: 512,
  maxBatch: 200,
  paperMax: 999
};

/* 依据标签与课堂/卡面一致 */
export const FAMILY_BASIS_OPTIONS = [
  { id: "smell", label: "气味" },
  { id: "mold", label: "外观霉斑" },
  { id: "touch", label: "触感" },
  { id: "date", label: "日期（放了多久）" },
  { id: "cut", label: "切开看" }
];

/* 家庭处置措辞映射：只改显示文案，码值与判定不变 */
export const FAMILY_ACTION_OPTIONS = [
  { id: "sell", label: "直接吃" },
  { id: "process", label: "彻底加热后再吃" },
  { id: "discard", label: "丢掉" },
  { id: "ret", label: "退回商家" },
  { id: "keep", label: "先放着" }
];

/* 顺序固定：变色花生 → 隔夜米饭 → 结晶蜂蜜（回执 a 顺序） */
export const FAMILY_QUESTIONS = [
  {
    id: "scene1",
    num: "场景 1",
    itemId: "peanut1",
    shortTitle: "变色花生",
    title: "这袋花生还能吃吗？",
    story: "储物柜里翻出一袋花生米：约一成变色、带灰绿斑，闻着有轻微哈喇味。家里人说把坏的挑出去，剩下的炒一炒还能吃；早市买的，已经找不到摊主了。",
    clues: ["约一成灰绿斑", "轻微哈喇味", "家人想挑粒再炒", "退不了"],
    basis: "mold",
    refBasisLabel: "外观霉斑",
    action: "discard",
    altBases: ["smell", "mold"],
    why: "灰绿斑提示霉变，可能已有黄曲霉毒素；挑出霉粒不能保证去净，炒制也破坏不了，整袋丢掉。",
    memory: "灰绿斑提示霉变，可能带黄曲霉毒素；挑粒、清洗、回锅都去不掉，整袋丢。",
    source: "GB 2761-2017《食品安全国家标准 食品中真菌毒素限量》· 花生及其制品黄曲霉毒素 B1 限量 20 μg/kg",
    level: "国家标准"
  },
  {
    id: "scene2",
    num: "场景 2",
    itemId: "ricebowl",
    shortTitle: "隔夜米饭",
    title: "这锅米饭还能吃吗？",
    story: "昨晚的米饭留在电饭锅里，在室温下放了一夜。今天闻着没什么味，米粒却有点发黏；家里人说回锅炒一炒就能吃。",
    clues: ["常温放了一夜", "闻着正常", "米粒略发黏", "想回锅加热"],
    basis: "date",
    refBasisLabel: "日期（放了多久、是否常温）",
    action: "discard",
    altBases: ["smell", "touch", "date"],
    why: "米饭在室温放一夜，蜡样芽孢杆菌可能繁殖并产生耐热的毒素，回锅加热也去不掉，闻着没味不代表安全。",
    memory: "常温放一夜的米饭可能带耐热毒素；闻着正常也别回锅硬救。",
    source: "《食品卫生学》· 蜡样芽孢杆菌",
    level: "教材"
  },
  {
    id: "scene3",
    num: "场景 3",
    itemId: "honey",
    shortTitle: "结晶蜂蜜",
    title: "这罐蜂蜜还能吃吗？",
    story: "家里一罐蜂蜜放了一冬，罐底结了一层白色颗粒。用干净勺子压一压，颗粒沙沙的，没有霉毛，也没有酸味。家里人怀疑掺了糖或发霉，要扔掉。",
    clues: ["底部白色颗粒", "压着沙沙的", "无霉毛、无异味"],
    basis: "touch",
    refBasisLabel: "触感",
    action: "sell",
    altBases: ["smell", "mold", "touch", "date"],
    why: "蜂蜜结晶是葡萄糖析出的物理现象，不是发霉，也不等于掺糖；没有霉毛、没有酸味时可以直接吃。",
    memory: "蜂蜜结晶是葡萄糖析出，不是发霉也不是掺糖；无霉毛、无异味可吃。",
    source: "食品化学·蜂蜜",
    level: "通识（不在 16 条出处内）"
  }
];

export const FAMILY_CARD = {
  headerLeft: "七日菜店 · 家庭带回家卡",
  previewHeadLeft: "七日菜店 · 家庭食安小卡",
  previewHeadRight: "先选依据，再选处置",
  headerRight: "匿名 · 不计分 · 不排名",
  title: "带回家，一起判三样",
  intro: "先选依据，再选处置。每题两问，和家人商量着勾；不用写名字。做完翻到背面，一起对答案。",
  introLine: "先选依据，再选处置。这里不计分、不排名。",
  stampLanding: "带回家",
  stampFront: "先揭晓",
  landingSub: "3 个场景 · 约 3 分钟 · 匿名，不写姓名",
  memoryTitle: "卡背面 · 一句话记住这三样",
  previewFoot: "做完对照背面答案 · 生成 FM1 回执码交给老师",
  tip: "小提示：「日期」也包括放了多久、是否常温。",
  frontFoot: "只作科普练习，不替代专业判断；现实里拿不准就不吃。",
  turn: "做完翻面 → 对答案、看一句解释和出处",
  backTitle: "背面｜参考答案与出处（和家人一起看）",
  backFoot: "交回学校不用写名字：老师只统计参与份数，不排名、不公布分数。",
  boundary: "边界：本卡是科普练习，不替代专业判断。发霉、毒素、致命风险一律丢掉，不靠闻、尝、切掉或回锅处理；拿不准就不吃，必要时咨询专业人员。",
  qrSlot: "二维码位 · 18×18 mm",
  receiptTitle: "你的匿名回执码",
  receiptKicker: "只统计参与份数",
  receiptHint: "做完页面里的三样判断后自动生成专属回执码（此刻为版式图示）",
  receiptCopy: "复制回执码",
  howtoTitle: "这张卡怎么用",
  howto: [
    { n: "1", title: "带回家给爸妈看看", text: "先别替答案，让他们凭生活经验判一次。" },
    { n: "2", title: "一起对答案讲依据", text: "卡背面附 3 条食安科普出处。" },
    { n: "3", title: "贴冰箱上天天见", text: "A5 尺寸正好一张 A4 对折大小。" }
  ],
  wechatBtn: "在微信里查看电子答题版",
  landingFoot: "只作科普练习，不替代专业判断；拿不准就不吃。"
};
