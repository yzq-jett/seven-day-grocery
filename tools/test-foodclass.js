/* v4.23.3 课堂模块最小测试（npm run test:foodclass）
   覆盖：评分 / FC1- 回执编解码与校验 / 试吃关 M6 可选字段兼容 / 去重合并 /
        0 次判断「未完成」/ 教师报告分档与误区地图。纯逻辑，不依赖浏览器。 */
import { ITEMS } from "../src/data/items.js";
import { QUESTIONS, FC, NO_BASIS, MINI_ACTION_IDS, MINI_ACTION_OPTIONS } from "../src/data/foodclass.js";
import {
  scoreAnswers, buildGameSummary, buildReceipt, parseReceipt, validatePayload,
  previewReceiptImport, mergeReceipts, buildLocalRecord, summarizeClassroom,
  buildTeacherReport, buildReceiptPayload, buildSummaryText
} from "../src/game/foodclass.js";

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

const goodAnswers = {};
QUESTIONS.forEach(q => { goodAnswers[q.itemId] = [q.basis, q.actions[0]]; });
const badAnswers = {};
QUESTIONS.forEach(q => { badAnswers[q.itemId] = [q.basis === "smell" ? "cut" : "smell", "ret"]; });

/* ---------- 1. 评分 ---------- */
const sGood = scoreAnswers(goodAnswers);
check("评分：全按参考答案 → 依据 5 / 处置 5 / 总分 10 / 完整 5",
  sGood.basis === 5 && sGood.action === 5 && sGood.total === 10 && sGood.both === 5 && sGood.guessed === 0,
  `basis=${sGood.basis} action=${sGood.action} total=${sGood.total}`);
const sGuessed = scoreAnswers({ ...badAnswers, chocolate: ["smell", "sell"] });
check("评分：处置对但依据错记「蒙对」",
  sGuessed.guessed >= 1 && sGuessed.per[0].guessed === true);

/* ---------- 2. FC1- 回执与旧字段兼容 ---------- */
const record = {
  attemptId: "fcl_20261223_abcd_123456",
  anonCode: "K-ABCD",
  createdAt: 1798000000000,
  dateKey: "2026-12-23",
  source: "local",
  pre: { answers: goodAnswers },
  post: { answers: goodAnswers },
  feedback: { q1: 5, q2: 2, q3: 4, q4: 4, q5: 1 },
  game: {
    status: "ended", daysCompleted: 7, judgments: 23,
    basisAnswered: 23, basisCorrect: 20, disposalCorrect: 21, bothCorrect: 19,
    guessedRight: 2, safeSeen: 3, wasteSafe: 1, accidents: 1, H: 10, P: 20, T: 30,
    intelUsed: 2, endingId: "steady", endingTitle: "稳", grade: "A", endedEarly: false,
    durationSec: 1500, wrongByType: { safe: 1, borderline: 0, microbe: 1, toxin: 0, lethal: 0 }
  }
};
const code = buildReceipt(record);
const parsed = parseReceipt(code);
check("回执：生成并解析 FC1- 成功，答案与游戏摘要还原",
  parsed.ok && parsed.payload.id === "K-ABCD" && parsed.payload.pre.length === 5
  && parsed.payload.game && parsed.payload.game.j === 23);
const legacyPayload = buildReceiptPayload(record);
delete legacyPayload.m6ts; delete legacyPayload.m6tw;
check("回执：旧回执缺 M6 字段仍合法", validatePayload(legacyPayload) === "");
const withTrial = { ...record, m6TrialSeen: 1, m6TrialWrong: 1 };
const trialCode = buildReceipt(withTrial);
const trialParsed = parseReceipt(trialCode);
check("回执：试吃关 M6 字段写入并可还原",
  trialParsed.ok && trialParsed.payload.m6ts === 1 && trialParsed.payload.m6tw === 1);
const badM6 = buildReceiptPayload(record);
badM6.m6ts = 0; badM6.m6tw = 1;
check("回执：m6tw=1 但 m6ts=0 被拒绝", /M6/.test(validatePayload(badM6)));

/* ---------- 3. 导入去重与合并 ---------- */
const pre1 = previewReceiptImport(code + "\n" + code, []);
check("导入：同一回执重复行去重，只新增 1 条",
  pre1.valid === 2 && pre1.added === 1 && pre1.duplicate === 1 && pre1.records.length === 1,
  `added=${pre1.added} dup=${pre1.duplicate}`);
const legacyRec = { ...record };
const merged = mergeReceipts([{ ...record, m6TrialSeen: 1, m6TrialWrong: 0 }], [legacyRec], 1798000001000);
check("合并：旧记录缺 M6 字段时由新回执补齐",
  merged.records[0].m6TrialSeen === 1 && merged.records[0].m6TrialWrong === 0,
  `seen=${merged.records[0].m6TrialSeen}`);

/* ---------- 4. 本地记录：试吃关观察可选 ---------- */
const run = {
  attemptId: record.attemptId, anonCode: record.anonCode, createdAt: record.createdAt,
  dateKey: record.dateKey, pre: { answers: goodAnswers }, post: { answers: goodAnswers },
  feedback: { q1: 5, q2: 2, q3: 4, q4: 4, q5: 1, submittedAt: 1798000000000 },
  gameSummary: record.game
};
const localNoTrial = buildLocalRecord(run, 1798000000000);
check("本地记录：未做试吃关时不写 M6 试吃关字段（不补 0）",
  !Object.prototype.hasOwnProperty.call(localNoTrial, "m6TrialSeen"));
const localWithTrial = buildLocalRecord(run, 1798000000000, { m6TrialSeen: 1, m6TrialWrong: 1 });
check("本地记录：附带试吃关当次选择派生 M6 字段",
  localWithTrial.m6TrialSeen === 1 && localWithTrial.m6TrialWrong === 1);

/* ---------- 5. 0 次判断记「未完成」 ---------- */
const zeroGame = buildGameSummary({ log: [], seed: FC.seed, season: FC.season, day: 1, phase: "day", H: 70, P: 50, T: 60 }, { id: "unknown", title: "未完成", grade: "A" }, { daysCompleted: 0, endedEarly: true });
check("课堂游戏：0 次判断提前结束评级为「未完成」", zeroGame.judgments === 0 && zeroGame.grade === "未完成");

/* ---------- 6. 汇总与教师报告分档 ---------- */
const summary = summarizeClassroom([record, { ...record, attemptId: "fcl_20261223_abcd_654321", anonCode: "K-EFGH" }]);
check("课堂汇总：2 份有效配对，n=2 为小样本",
  summary.n === 2 && summary.small === true && summary.medium === false);
const report = buildTeacherReport(summary, { className: "测试班" }, { online: 1, paper: 2 });
check("教师报告：n<5 不出均分与 Top 3，但保留局限与建议",
  report.empty === false && report.tiny === true && report.means === null
  && report.topWrong.length === 0 && report.limits.length >= 4 && report.advice.length === 3);
check("教师报告：误区地图随报告输出，含 M1–M6",
  report.misconceptionMap && report.misconceptionMap.rows.length === 5 && report.misconceptionMap.m6.observedN === 0);

/* M6 试吃关来源进入教师报告 */
const trialRecord = { ...record, attemptId: "fcl_20261223_abcd_777777", m6TrialSeen: 1, m6TrialWrong: 1 };
const sumWithTrial = summarizeClassroom([trialRecord]);
const repTrial = buildTeacherReport(sumWithTrial, {}, { online: 0, paper: null });
check("教师报告：M6 读取试吃关当次选择（trialObserved=1 / trialWrong=1）",
  repTrial.misconceptionMap.m6.available === true
  && repTrial.misconceptionMap.m6.sources.trialObserved === 1
  && repTrial.misconceptionMap.m6.sources.trialWrong === 1);

const n0 = buildTeacherReport(summarizeClassroom([]), {}, { online: 0, paper: null });
check("教师报告：n=0 显示空态，不给 0% 指标",
  n0.empty === true && n0.means === null && n0.perQuestion.length === 5
  && n0.advice[0].includes("先完成前测"));

/* ---------- 7. v4.28 极简课堂三选一：FC1 兼容映射与统计口径 ---------- */
const miniAccept = q => q.actions.find(a => MINI_ACTION_IDS.includes(a));
const miniGoodAnswers = {};
QUESTIONS.forEach(q => { miniGoodAnswers[q.itemId] = [NO_BASIS, miniAccept(q)]; });
const miniWrongAnswers = {};
QUESTIONS.forEach(q => { miniWrongAnswers[q.itemId] = [NO_BASIS, q.actions.includes("sell") ? "discard" : "sell"]; });

check("极简版：动作选项正好是卖 / 加工 / 扔三项",
  MINI_ACTION_OPTIONS.length === 3
  && MINI_ACTION_OPTIONS.map(a => a.id).join(",") === "sell,process,discard");

const sMini = scoreAnswers(miniGoodAnswers);
check("极简版评分：仅处置计分（5/5），依据未测不计、不记蒙对",
  sMini.actionOnly === true && sMini.action === 5 && sMini.basis === 0
  && sMini.total === 5 && sMini.both === 5 && sMini.guessed === 0 && sMini.maxPoints === 5,
  `basis=${sMini.basis} action=${sMini.action} total=${sMini.total} guessed=${sMini.guessed}`);
const sMiniWrong = scoreAnswers(miniWrongAnswers);
check("极简版评分：全错时处置 0/5、Q1 误扔计 1、不误记蒙对",
  sMiniWrong.action === 0 && sMiniWrong.total === 0 && sMiniWrong.both === 0
  && sMiniWrong.guessed === 0 && sMiniWrong.q1Waste === 1);
check("极简版编码：依据字段仅接受 none 或旧版五依据",
  validatePayload({
    v: 1, aid: "fcl_20261223_abcd_123456", id: "K-ABCD", d: "2026-12-23",
    pre: QUESTIONS.map(q => [NO_BASIS, miniAccept(q)]),
    post: QUESTIONS.map(q => [NO_BASIS, miniAccept(q)]),
    fb: null, game: null
  }) === "");

const miniGame = {
  status: "ended", daysCompleted: 7, judgments: 23, endedEarly: false,
  endingId: "steady", endingTitle: "稳", grade: "A",
  basisAnswered: 0, basisCorrect: 0, disposalCorrect: 20, bothCorrect: 0,
  guessedRight: 0, safeSeen: 5, wasteSafe: 1, accidents: 1, H: 10, P: 20, T: 30,
  intelUsed: 0, durationSec: 1200,
  wrongByType: { safe: 1, borderline: 0, microbe: 1, toxin: 0, lethal: 0 }
};
const miniCodes = ["K-AAAA", "K-BBBB", "K-CCCC", "K-DDDD", "K-EEEE"];
const miniRecords = miniCodes.map((code, i) => ({
  ...record,
  attemptId: `fcl_20261223_abcd_12345${i}`,
  anonCode: code,
  pre: { answers: miniGoodAnswers },
  post: { answers: miniGoodAnswers },
  game: miniGame
}));
const miniCode = buildReceipt(miniRecords[0]);
const miniParsed = parseReceipt(miniCode);
check("极简版回执：FC1- 可生成并解析，答案编码为 [none, 动作]",
  miniParsed.ok && miniParsed.payload.pre.length === 5
  && miniParsed.payload.pre.every(pair => pair[0] === NO_BASIS)
  && miniParsed.payload.post.every(pair => MINI_ACTION_IDS.includes(pair[1])),
  miniParsed.ok ? "" : miniParsed.reason);
const miniPreview = previewReceiptImport(miniCode, []);
check("极简版回执：可被教师端导入为有效记录，游戏摘要 ba=0 保留",
  miniPreview.valid === 1 && miniPreview.added === 1 && miniPreview.records.length === 1
  && miniPreview.records[0].game && miniPreview.records[0].game.basisAnswered === 0
  && miniPreview.records[0].game.disposalCorrect === 20);

const miniSummary = summarizeClassroom(miniRecords);
check("极简版汇总：mode=actionOnly，判断按 5 分制，依据指标为未测（null）",
  miniSummary.n === 5 && miniSummary.mode === "actionOnly"
  && miniSummary.metrics.maxPoints === 5
  && miniSummary.metrics.judge.pre === 100 && miniSummary.metrics.judge.post === 100
  && miniSummary.metrics.action.pre === 100
  && miniSummary.metrics.basis.pre === null && miniSummary.metrics.basis.post === null
  && miniSummary.metrics.guessedPost === 0);
check("极简版游戏统计：无依据记录时按三选一处置准确率计算",
  miniSummary.game.n === 5 && miniSummary.game.actionOnly === true
  && Math.abs(miniSummary.game.judgeAccuracy - 20 / 23 * 100) < 0.01
  && miniSummary.game.disposalAccuracy === miniSummary.game.judgeAccuracy,
  `judgeAccuracy=${miniSummary.game.judgeAccuracy}`);

const miniReport = buildTeacherReport(miniSummary, { className: "极简测试班" }, { online: 5, paper: null });
check("极简版教师报告：口径兼容，均分 5 分制、依据留空为 null",
  miniReport.mode === "actionOnly" && miniReport.means !== null
  && miniReport.means.judgePre === 100 && miniReport.means.basisPre === null
  && miniReport.means.actionPre === 100
  && miniReport.mappingNote.includes("sell") && miniReport.mappingNote.includes("none"));
check("极简版误区地图：仅统计 5 个处置计分点，Q5 答案键只列三选一动作",
  miniReport.misconceptionMap.mode === "actionOnly"
  && miniReport.misconceptionMap.pointCount === 5
  && miniReport.misconceptionMap.allItemCounts.length === 5
  && miniReport.perQuestion[4].actionLabel === "扔掉"
  && miniReport.perQuestion[4].basisLabel.includes("未选依据"));
const miniText = buildSummaryText(miniSummary, { className: "极简测试班" });
check("极简版摘要：写明三选一与 none 映射，不出现未测依据的错误百分比",
  miniText.includes("极简版三选一") && miniText.includes("none")
  && !/依据得分率：\d/.test(miniText));

/* 旧版五依据记录仍按原口径（full / 10 分制）汇总，不被极简版影响 */
const oldSummary = summarizeClassroom([record, { ...record, attemptId: "fcl_20261223_abcd_654322", anonCode: "K-EFGI" }]);
const oldReport = buildTeacherReport(oldSummary, { className: "旧版测试班" }, { online: 2, paper: null });
check("兼容：旧版五依据记录仍为 full 口径、10 分制、依据有值",
  oldSummary.mode === "full" && oldReport.mode === "full"
  && oldSummary.metrics.maxPoints === 10
  && oldSummary.metrics.basis.pre === 100
  && oldReport.misconceptionMap.mode === "full"
  && oldReport.misconceptionMap.pointCount === 10);

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
