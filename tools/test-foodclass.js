/* v4.23.3 课堂模块最小测试（npm run test:foodclass）
   覆盖：评分 / FC1- 回执编解码与校验 / 试吃关 M6 可选字段兼容 / 去重合并 /
        0 次判断「未完成」/ 教师报告分档与误区地图。纯逻辑，不依赖浏览器。 */
import { ITEMS } from "../src/data/items.js";
import { QUESTIONS, FC } from "../src/data/foodclass.js";
import {
  scoreAnswers, buildGameSummary, buildReceipt, parseReceipt, validatePayload,
  previewReceiptImport, mergeReceipts, buildLocalRecord, summarizeClassroom,
  buildTeacherReport, buildReceiptPayload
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

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
