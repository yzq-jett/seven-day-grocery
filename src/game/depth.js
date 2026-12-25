/* v4.23 深度版纯逻辑（只读数据与日志，不改判定 / 存档 / 课堂 5 题评分）
   - depthForItem(id)：货品 misconception 标签 + 五步解析；
   - m6FromLog(log)：课堂游戏日志里 apple1 的体验观察派生值（按中文名映射）；
   - judgmentSkills(log)：6 项判断力 A1–A6（strong / practice / not_seen，按本局日志）；
   - buildMisconceptionMap(summary)：教师报告「班级误区地图」（M1–M6 × 前后测、Top 3 错题、3 条再教学活动）。
   不碰 DOM / 网络 / localStorage。 */
import { ITEMS } from "../data/items.js";
import { QUESTIONS, FC, ACTION_OPTIONS, MINI_ACTION_IDS } from "../data/foodclass.js";
import {
  DEPTH_META, MISCONCEPTIONS, MISCONCEPTION_ROWS, MISCONCEPTION_IDS,
  SKILL_STATUS, SKILL_STATUS_LABELS, SKILL_STATUS_SHORT, JUDGMENT_SKILLS,
  SKILL_OLD_NOTE, STEP_KEYS, STEP_LABELS, DEPTH_ITEMS, ANSWER_KEYS,
  RETEACH_ACTIVITIES, DEPTH_TEXT
} from "../data/depth.js";

const MISCONCEPTION_BY_ID = MISCONCEPTIONS.reduce((acc, m) => { acc[m.id] = m; return acc; }, {});

/* 日志只存货品中文名（entry.id = it.name），用名称反查货品 id；不改动日志与存档 */
const IDS_BY_NAME = {};
Object.keys(ITEMS).forEach(id => {
  const name = ITEMS[id] && ITEMS[id].name;
  if(!name) return;
  if(!IDS_BY_NAME[name]) IDS_BY_NAME[name] = [];
  IDS_BY_NAME[name].push(id);
});
function resolveItemId(entry){
  if(!entry || typeof entry !== "object") return null;
  if(entry.itemId && ITEMS[entry.itemId]) return entry.itemId;
  const ids = IDS_BY_NAME[entry.id] || [];
  return ids[0] || null;
}

/* ---------- 五步解析 ---------- */
function depthForItem(itemId){
  const raw = DEPTH_ITEMS[itemId];
  if(!raw) return null;
  const steps = STEP_KEYS.map(key => ({
    key, label: STEP_LABELS[key], text: (raw.steps && raw.steps[key]) || ""
  }));
  const tags = Array.isArray(raw.tags) ? raw.tags.slice() : [];
  return {
    itemId,
    tags,
    tagLabels: tags.map(id => (MISCONCEPTION_BY_ID[id] && MISCONCEPTION_BY_ID[id].name) || id),
    steps,
    basis: steps[0].text,
    truth: steps[1].text,
    misconception: steps[2].text,
    verify: steps[3].text,
    evidence: steps[4].text
  };
}

/* ---------- M6 体验观察派生值（课堂游戏日志 → 记录 / 回执只读字段） ---------- */
function m6FromLog(log){
  const list = Array.isArray(log) ? log.filter(Boolean) : [];
  const apple = list.filter(x => resolveItemId(x) === "apple1");
  const seen = apple.length > 0;
  const wasted = seen && apple.some(x => x.action === "discard" || x.waste === true);
  return { m6AppleSeen: seen ? 1 : 0, m6AppleWasted: wasted ? 1 : 0 };
}

/* ---------- 6 项判断力 A1–A6 ---------- */
function judgmentSkills(log){
  const list = Array.isArray(log) ? log.filter(Boolean) : [];
  return JUDGMENT_SKILLS.map(skill => {
    const ids = new Set(skill.items || []);
    const rawEntries = list.filter(x => {
      const id = resolveItemId(x);
      return id && ids.has(id);
    });
    /* 旧记录缺少 correct 布尔值时不猜测，忽略该条 */
    const valid = rawEntries.filter(x => typeof x.correct === "boolean");
    let status;
    if(!valid.length) status = SKILL_STATUS.NOT_SEEN;
    else if(valid.every(x => x.correct === true)) status = SKILL_STATUS.STRONG;
    else status = SKILL_STATUS.PRACTICE;
    const oldData = status === SKILL_STATUS.NOT_SEEN && rawEntries.length > 0;
    return {
      id: skill.id, code: skill.code, name: skill.name,
      misconception: skill.misconception, items: skill.items.slice(),
      status,
      statusLabel: SKILL_STATUS_LABELS[status],
      statusShort: SKILL_STATUS_SHORT[status],
      hint: oldData ? SKILL_OLD_NOTE : skill.hints[status],
      oldData,
      sample: valid.length
    };
  });
}

/* ---------- 教师报告：班级误区地图 ---------- */
function round1(x){ return x == null ? null : Math.round(x * 10) / 10; }
function pctOf(num, den){ return den ? round1(num / den * 100) : null; }

function buildMisconceptionMap(summary){
  const sm = summary || {};
  const n = typeof sm.n === "number" ? sm.n : 0;
  const rows = Array.isArray(sm.rows) ? sm.rows : [];
  const enough = n >= FC.smallSample;
  const tier = n === 0 ? "n0" : (n < FC.smallSample ? "n1_4" : (n < FC.fullSample ? "n5_9" : "n10_plus"));
  const showRates = enough;
  const showPpChanges = enough;
  const showTop3 = enough;

  /* M1–M5：只按 action 行为误区判定（依据错误 / Q2 扔掉 / Q3、Q4 退货均不混入） */
  const qiByItem = {};
  QUESTIONS.forEach((q, i) => { qiByItem[q.itemId] = i; });
  const misRows = MISCONCEPTION_ROWS.map(def => {
    const qi = qiByItem[def.questionId];
    const wrongActions = def.wrongActions || [];
    const isWrong = (phase) => {
      const per = phase && phase.per && phase.per[qi];
      if(!per) return false;
      return wrongActions.includes(per.action);
    };
    let preWrong = 0, postWrong = 0;
    rows.forEach(r => {
      if(isWrong(r.pre)) preWrong++;
      if(isWrong(r.post)) postWrong++;
    });
    const preRate = showRates ? pctOf(preWrong, n) : null;
    const postRate = showRates ? pctOf(postWrong, n) : null;
    return {
      code: def.code, id: def.code, name: def.name,
      questionId: def.questionId, itemLabel: def.itemLabel,
      preWrong, postWrong,
      deltaCount: postWrong - preWrong,
      preRate, postRate,
      deltaPp: showRates ? round1((postWrong - preWrong) / n * 100) : null,
      errorRule: def.errorRule
    };
  });

  /* M6：仅体验后观察（游戏日志派生字段 + v4.23.3 试吃关当次选择派生字段；旧记录缺省不补 0） */
  let trialObserved = 0, trialWrong = 0, gameObserved = 0, gameWrong = 0;
  let observedN = 0, wrongCount = 0;
  rows.forEach(r => {
    const rec = r.record || {};
    const g = rec.game || {};
    const hasGameField = g.m6AppleSeen === 0 || g.m6AppleSeen === 1;
    const gameSeen = hasGameField && g.m6AppleSeen === 1;
    const gameWaste = gameSeen && g.m6AppleWasted === 1;
    const hasTrialField = rec.m6TrialSeen === 0 || rec.m6TrialSeen === 1;
    const trialSeen = hasTrialField && rec.m6TrialSeen === 1;
    const trialWaste = trialSeen && rec.m6TrialWrong === 1;
    if(gameSeen){ gameObserved++; if(gameWaste) gameWrong++; }
    if(trialSeen){ trialObserved++; if(trialWaste) trialWrong++; }
    if(gameSeen || trialSeen) observedN++;
    if(gameWaste || trialWaste) wrongCount++;
  });
  const m6Available = observedN > 0;
  const m6 = {
    available: m6Available,
    observedN, wrongCount,
    wrongRate: observedN >= FC.smallSample ? round1(wrongCount / observedN * 100) : null,
    sources: { trialObserved, trialWrong, gameObserved, gameWrong },
    note: DEPTH_TEXT.m6Note
  };

  /* Top 3 错题 / 计分点：旧版 Q1–Q5 × {依据, 处置} 共 10 个；极简版只算处置 5 个。
     极简版依据字段固定 none，不把未选依据误计为「依据错误」。 */
  const miniMode = rows.length > 0 && rows.every(r => r.pre && r.post && r.pre.actionOnly && r.post.actionOnly);
  const miniActionKey = q => q.actions
    .filter(a => MINI_ACTION_IDS.includes(a))
    .map(a => (ACTION_OPTIONS.find(x => x.id === a) || {}).label || a).join(" / ");
  const points = [];
  QUESTIONS.forEach((q, qi) => {
    const dims = miniMode
      ? [{ dimension: "action", dimensionLabel: "处置", ok: per => per.actionOk }]
      : [
        { dimension: "basis", dimensionLabel: "依据", ok: per => per.basisOk },
        { dimension: "action", dimensionLabel: "处置", ok: per => per.actionOk }
      ];
    dims.forEach((d, di) => {
      let preWrong = 0, postWrong = 0;
      rows.forEach(r => {
        if(!d.ok(r.pre.per[qi])) preWrong++;
        if(!d.ok(r.post.per[qi])) postWrong++;
      });
      points.push({
        order: qi * dims.length + di,
        questionId: q.id, itemId: q.itemId, itemLabel: `${q.id} ${q.name}`,
        dimension: d.dimension, dimensionLabel: d.dimensionLabel,
        preWrong, postWrong, deltaCount: postWrong - preWrong,
        postRate: n ? round1(postWrong / n * 100) : null,
        answerKey: miniMode ? miniActionKey(q) : (ANSWER_KEYS[q.itemId] || "")
      });
    });
  });
  const allItemCounts = points.map(p => ({
    questionId: p.questionId, itemLabel: p.itemLabel,
    dimension: p.dimension, dimensionLabel: p.dimensionLabel,
    preWrong: p.preWrong, postWrong: p.postWrong
  }));
  const topErrors = showTop3
    ? points.slice()
      .sort((a, b) => (b.postWrong - a.postWrong) || (b.preWrong - a.preWrong) || (a.order - b.order))
      .slice(0, 3)
      .map((p, i) => ({
        rank: i + 1, questionId: p.questionId, itemLabel: p.itemLabel,
        dimension: p.dimension, dimensionLabel: p.dimensionLabel,
        preWrong: p.preWrong, postWrong: p.postWrong, deltaCount: p.deltaCount,
        postRate: p.postRate, answerKey: p.answerKey
      }))
    : [];

  /* 3 条 10 分钟再教学活动；n≥5 时按本次错误人数 >0 标「相关」，不排名 */
  const rowByCode = misRows.reduce((acc, r) => { acc[r.code] = r; return acc; }, {});
  const activities = RETEACH_ACTIVITIES.map(a => {
    let matched = false;
    if(enough){
      matched = (a.targets || []).some(code => {
        if(code === "M6") return m6Available && m6.wrongCount > 0;
        return !!(rowByCode[code] && rowByCode[code].postWrong > 0);
      });
    }
    return Object.assign({}, a, { matched });
  });

  const tierBanner = n === 0 ? DEPTH_TEXT.empty
    : (n < FC.smallSample ? DEPTH_TEXT.n1_4(n)
      : (n < FC.fullSample ? DEPTH_TEXT.n5_9 : DEPTH_TEXT.n10_plus));
  const notices = {
    tierBanner,
    fixedLimitations: n >= FC.fullSample ? DEPTH_TEXT.n10_plus : (n >= FC.smallSample ? DEPTH_TEXT.n5_9 : ""),
    m6Note: DEPTH_TEXT.m6Note,
    m6RowNote: DEPTH_TEXT.m6RowNote,
    tableFootnote: miniMode
      ? "错误人数只按三选一处置行为判定；极简版不选依据，依据未测、不计入 Top 3。"
      : DEPTH_TEXT.tableFootnote,
    top3Empty: miniMode
      ? "n<5，不生成 Top 3 排行；请直接查看 5 个计分点（三选一处置）的原始错误人数或逐人记录。"
      : DEPTH_TEXT.top3Empty,
    activitiesNote: DEPTH_TEXT.activitiesNote
  };

  return {
    reportVersion: DEPTH_META.reportVersion,
    n, tier, mode: miniMode ? "actionOnly" : "full", pointCount: points.length,
    showRates, showPpChanges, showTop3,
    enough, empty: n === 0, tiny: n > 0 && n < FC.smallSample,
    rows: misRows, m6, topErrors, allItemCounts, activities, notices
  };
}

export {
  MISCONCEPTIONS, MISCONCEPTION_ROWS, MISCONCEPTION_IDS, MISCONCEPTION_BY_ID,
  JUDGMENT_SKILLS, SKILL_STATUS, SKILL_STATUS_LABELS, SKILL_STATUS_SHORT,
  resolveItemId, depthForItem, m6FromLog, judgmentSkills, buildMisconceptionMap
};
