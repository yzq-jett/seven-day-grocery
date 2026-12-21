/* v4.3 API 测试（npm run test:api）
   不起外部进程、不依赖浏览器：直接 createApp + FileStore，用 fetch 打接口。
   覆盖：健康检查 / 静态托管 / 班级创建加入统计结束删除 / 每日榜提交与名次 /
        同昵称留最好 / 伪造种子与越界分数拒绝 / 请求体上限 / 限流 / 路径越界 / 持久化重开。 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server/app.js";
import { createAI } from "../server/ai.js";
import { FileStore, MemoryStore, createStore } from "../server/store.js";
import { dailySeed, dateKey, challengeSeed } from "../server/validate.js";

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}
function start(store, opts = {}){
  const server = http.createServer(createApp({ distDir:path.resolve("dist"), store, ...opts }));
  return new Promise(resolve => {
    server.listen(0, "127.0.0.1", () => resolve({
      base:`http://127.0.0.1:${server.address().port}`,
      close:() => new Promise(r => server.close(r)),
      server
    }));
  });
}
async function call(base, p, { method = "GET", body, headers = {}, raw } = {}){
  const init = { method, headers:{ ...headers }, cache:"no-store" };
  if(raw !== undefined){ init.body = raw; init.headers["content-type"] = "application/json"; }
  else if(body !== undefined){ init.body = JSON.stringify(body); init.headers["content-type"] = "application/json"; }
  const res = await fetch(base + p, init);
  const text = await res.text();
  let data = null;
  try{ data = text ? JSON.parse(text) : null; }catch(e){ data = text; }
  return { status:res.status, data, headers:res.headers };
}

const today = dateKey();
const seed = dailySeed(today);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qcr-api-"));
const dataFile = path.join(tmpDir, "store.json");
let app, cls, teacherKey, app2;

try{
  const store = await new FileStore(dataFile).init();
  app = await start(store);

  /* ---------- 健康检查与静态托管 ---------- */
  const health = await call(app.base, "/api/health");
  check("健康检查返回 ok", health.status === 200 && health.data.ok, `store=${health.data && health.data.storage}`);
  const pkgVersion = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8")).version;
  check("健康检查版本与 package.json 一致", health.data.version === "v" + pkgVersion, `version=${health.data.version}`);
  check("本地文件存储标记为非持久（重新部署即清空）", health.data.storage === "file" && health.data.persistent === false);
  check("服务端日期与种子", health.data.dateKey === today && health.data.seed === seed, `${health.data.dateKey}/${health.data.seed}`);

  const page = await fetch(app.base + "/");
  const pageText = await page.text();
  check("静态首页可访问", page.status === 200 && pageText.includes("看着坏了"), `${page.status} · ${pageText.length} 字节`);
  check("静态资源 404", (await call(app.base, "/missing-abc.js")).status === 404);
  const unknownApi = await call(app.base, "/api/nope");
  check("未知接口 404 返回 JSON", unknownApi.status === 404 && String(unknownApi.headers.get("content-type") || "").includes("application/json") && unknownApi.data && unknownApi.data.error === "not_found", `ct=${unknownApi.headers.get("content-type")}`);
  const apiRoot = await call(app.base, "/api");
  check("/api 根路径 404 返回 JSON", apiRoot.status === 404 && String(apiRoot.headers.get("content-type") || "").includes("application/json") && apiRoot.data && apiRoot.data.error === "not_found");
  const spaRes = await fetch(app.base + "/some/spa/route");
  const spaText = await spaRes.text();
  check("非 /api 路径回落 index.html", spaRes.status === 200 && spaText.includes("看着坏了"), `${spaRes.status} · ${spaText.length} 字节`);
  check("静态资源拒绝 POST", (await call(app.base, "/", { method:"POST" })).status === 405);
  const traversal = await fetch(app.base + "/%2e%2e/package.json");
  check("路径越界被拒绝", traversal.status === 403 || traversal.status === 404, String(traversal.status));

  /* ---------- 班级 ---------- */
  const created = await call(app.base, "/api/class", { method:"POST", body:{ name:"高一一班" } });
  cls = created.data;
  teacherKey = created.data && created.data.teacherKey;
  check("创建班级", created.status === 201 && /^[A-HJ-NP-Z2-9]{6}$/.test(cls.code), `code=${cls.code}`);
  check("返回教师密钥与加入链接", typeof teacherKey === "string" && teacherKey.length >= 20 && cls.joinUrl.endsWith(cls.code));

  const joined = await call(app.base, "/api/class/join", { method:"POST", body:{ code:cls.code, nickname:"小满" } });
  check("学生用昵称加入", joined.status === 200 && joined.data.members === 1, `members=${joined.data.members}`);
  const again = await call(app.base, "/api/class/join", { method:"POST", body:{ code:cls.code, nickname:"小满" } });
  check("重复加入不重复计数", again.status === 200 && again.data.members === 1);
  const joinBad = await call(app.base, "/api/class/join", { method:"POST", body:{ code:"ZZZZZZ", nickname:"小满" } });
  check("不存在的班级码 404", joinBad.status === 404, joinBad.data && joinBad.data.error);
  const joinXss = await call(app.base, "/api/class/join", { method:"POST", body:{ code:cls.code, nickname:"<img>" } });
  check("昵称拒绝 HTML 片段", joinXss.status === 400 && joinXss.data.error === "nickname_invalid");

  const noKey = await call(app.base, `/api/class/stats?code=${cls.code}`);
  check("教师页需要密钥", noKey.status === 401, noKey.data && noKey.data.error);
  const stats0 = await call(app.base, `/api/class/stats?code=${cls.code}`, { headers:{ "x-teacher-key":teacherKey } });
  check("教师页可读", stats0.status === 200 && stats0.data.members === 1 && stats0.data.completion === 0, `avg=${stats0.data.avgScore}`);

  /* ---------- 每日榜提交 ---------- */
  const base = {
    dateKey:today, seed, nickname:"小满", correct:6, total:7, grade:"A",
    wrong:{ microbe:1, waste:0 }, stuck:["隔夜米饭","泡发木耳"],
    classCode:cls.code
  };
  const s1 = await call(app.base, "/api/daily/submit", { method:"POST", body:base });
  check("提交成绩并给出名次", s1.status === 200 && s1.data.rank === 1 && s1.data.best.score === 86, `rank=${s1.data.rank} score=${s1.data.best.score}`);

  const board = await call(app.base, `/api/daily?date=${today}&nickname=${encodeURIComponent("小满")}`);
  check("榜单返回前 20 与我的名次", board.status === 200 && board.data.top.length === 1 && board.data.me.rank === 1, `total=${board.data.total}`);
  const boardNoMe = await call(app.base, `/api/daily?date=${today}`);
  check("榜单不传昵称也能读", boardNoMe.status === 200 && boardNoMe.data.me === null);

  const worse = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { correct:3, grade:"B" }) });
  check("同昵称更差成绩被保留原最好", worse.status === 200 && worse.data.kept === true && worse.data.best.correct === 6);

  const better = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { correct:7, grade:"S" }) });
  check("同昵称更好成绩替换", better.status === 200 && better.data.kept === false && better.data.best.correct === 7);

  /* 先玩后入班：不更好的成绩也要把班级挂上，否则教师统计漏人 */
  const cls2 = (await call(app.base, "/api/class", { method:"POST", body:{ name:"高二三班" } })).data;
  await call(app.base, "/api/class/join", { method:"POST", body:{ code:cls2.code, nickname:"小测" } });
  const preClass = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { nickname:"小测", correct:5, grade:"C", classCode:null }) });
  const lateClass = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { nickname:"小测", correct:4, grade:"C", classCode:null }) });
  const lateClass2 = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { nickname:"小测", correct:4, grade:"C", classCode:cls2.code }) });
  const cls2Stats = await call(app.base, `/api/class/stats?code=${cls2.code}`, { headers:{ "x-teacher-key":cls2.teacherKey } });
  check("先玩后入班也能计入班级统计", preClass.status === 200 && lateClass.status === 200 && lateClass2.status === 200
    && cls2Stats.data.completion === 1 && cls2Stats.data.members === 1, `completion=${cls2Stats.data.completion}`);
  await call(app.base, `/api/class?code=${cls2.code}`, { method:"DELETE", headers:{ "x-teacher-key":cls2.teacherKey } });

  const forgedSeed = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { seed:seed + 1 }) });
  check("伪造种子被拒绝", forgedSeed.status === 400 && forgedSeed.data.error === "seed_mismatch");
  const future = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { dateKey:"2099-01-01", seed:dailySeed("2099-01-01") }) });
  check("未来日期被拒绝", future.status === 400 && future.data.error === "date_not_today");
  const overCorrect = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { correct:9, total:7 }) });
  check("判对数超过总数被拒绝", overCorrect.status === 400 && overCorrect.data.error === "correct_invalid");
  const hugeTotal = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { total:99, correct:90 }) });
  check("判断总数越界被拒绝", hugeTotal.status === 400 && hugeTotal.data.error === "total_invalid");
  const badGrade = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { grade:"Z" }) });
  check("非法评级被拒绝", badGrade.status === 400 && badGrade.data.error === "grade_invalid");
  const wrongSum = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { wrong:{ microbe:5, toxin:5 } }) });
  check("错判数量之和越界被拒绝", wrongSum.status === 400 && wrongSum.data.error === "wrong_range");
  const badCode = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { classCode:"abc" }) });
  check("非法班级码被拒绝", badCode.status === 400 && badCode.data.error === "class_invalid");

  const bigBody = "{\"nickname\":\"" + "x".repeat(17000) + "\"}";
  const tooLarge = await call(app.base, "/api/daily/submit", { method:"POST", raw:bigBody });
  check("请求体超限 413", tooLarge.status === 413, tooLarge.data && tooLarge.data.error);
  const badJson = await call(app.base, "/api/daily/submit", { method:"POST", raw:"{oops" });
  check("非法 JSON 400", badJson.status === 400 && badJson.data.error === "bad_json");

  /* ---------- 教师统计 ---------- */
  const stats1 = await call(app.base, `/api/class/stats?code=${cls.code}`, { headers:{ "x-teacher-key":teacherKey } });
  const st = stats1.data;
  check("完成率与平均分", stats1.status === 200 && st.completion === 1 && st.avgScore === 100, `completion=${st.completion} avg=${st.avgScore}`);
  check("错判类型分布", st.wrongDist && st.wrongDist.microbe === 1 && st.wrongDist.toxin === 0);
  check("常见卡点", Array.isArray(st.stuck) && st.stuck.length === 2 && st.stuck[0].count === 1, JSON.stringify(st.stuck));

  const closed = await call(app.base, "/api/class/finish", { method:"POST", body:{ code:cls.code }, headers:{ "x-teacher-key":teacherKey } });
  check("一键结束班级", closed.status === 200 && closed.data.status === "closed");
  const joinClosed = await call(app.base, "/api/class/join", { method:"POST", body:{ code:cls.code, nickname:"后来的" } });
  check("结束后不能再加入", joinClosed.status === 409 && joinClosed.data.error === "class_closed");
  const submitClosed = await call(app.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { nickname:"小满" }) });
  check("结束后不再收成绩", submitClosed.status === 409);

  /* ---------- 删除班级 ---------- */
  const del = await call(app.base, `/api/class?code=${cls.code}`, { method:"DELETE", headers:{ "x-teacher-key":teacherKey } });
  check("删除班级与数据", del.status === 200 && del.data.deleted === true);
  const statsGone = await call(app.base, `/api/class/stats?code=${cls.code}`, { headers:{ "x-teacher-key":teacherKey } });
  check("删除后教师页 404", statsGone.status === 404);
  const boardGone = await call(app.base, `/api/daily?date=${today}`);
  check("删除后榜单不再含该班成绩", boardGone.status === 200 && boardGone.data.total === 0, `total=${boardGone.data.total}`);
  const wrongKey = await call(app.base, "/api/class/finish", { method:"POST", body:{ code:cls.code }, headers:{ "x-teacher-key":"not-the-key" } });
  check("错误教师密钥被拒绝", wrongKey.status === 404 || wrongKey.status === 401);

  /* ---------- v4.4 AI：未配置时如实降级 ---------- */
  const aiSt = await call(app.base, "/api/ai/status");
  check("AI 状态未配置时标记 local", aiSt.status === 200 && aiSt.data.chat === false && aiSt.data.vision === false && aiSt.data.mode === "local");
  check("AI 状态反映店长与复盘能力为 false", aiSt.data.manager === false && aiSt.data.review === false);
  check("AI 状态不返回密钥字段", !/key|token|secret/i.test(JSON.stringify(aiSt.data)));
  const coachNoKey = await call(app.base, "/api/coach", { method:"POST", body:{ question:"番茄裂口为什么容易腐烂？" } });
  check("未配置模型时 /api/coach 503", coachNoKey.status === 503 && coachNoKey.data.error === "ai_not_configured");
  const coachEmpty = await call(app.base, "/api/coach", { method:"POST", body:{ question:"" } });
  check("空问题被拒绝", coachEmpty.status === 400 && coachEmpty.data.error === "question_invalid");
  const mgrNoKey = await call(app.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", context:{ day:1, stats:{ H:70, P:50, T:60 } } } });
  check("未配置模型时 /api/manager 503", mgrNoKey.status === 503 && mgrNoKey.data.error === "ai_not_configured");
  const mgrEmpty = await call(app.base, "/api/manager", { method:"POST", body:{ question:"" } });
  check("店长空问题 400", mgrEmpty.status === 400 && mgrEmpty.data.error === "question_invalid");
  const reviewNoKey = await call(app.base, "/api/review", { method:"POST", body:{ context:{ day:1, summary:{ total:1, correct:1, wrong:0, waste:0 } } } });
  check("未配置模型时 /api/review 503", reviewNoKey.status === 503 && reviewNoKey.data.error === "ai_not_configured");
  const reviewEmpty = await call(app.base, "/api/review", { method:"POST", body:{} });
  check("复盘缺少当日数据 400", reviewEmpty.status === 400 && reviewEmpty.data.error === "review_invalid");
  const px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const visNoKey = await call(app.base, "/api/vision", { method:"POST", body:{ image:px } });
  check("未配置视觉模型时 /api/vision 503", visNoKey.status === 503 && visNoKey.data.error === "vision_not_configured");
  const visBad = await call(app.base, "/api/vision", { method:"POST", body:{ image:"not-an-image" } });
  check("非法图片格式被拒绝", visBad.status === 400 && visBad.data.error === "image_invalid");

  /* ---------- v4.4 AI：用假模型验证引用清洗与结论拦截 ---------- */
  const { SOURCES } = await import("../src/data/sources.js");
  const reply = { value:"", vision:"", lastMessages:null, chatCalls:0 };
  const fakeAI = {
    status:() => ({ chat:true, vision:true, manager:true, review:true, model:"fake-chat", visionModel:"fake-vision", provider:"openai-compatible" }),
    async chat(messages){ reply.chatCalls++; reply.lastMessages = messages; return reply.value; },
    async vision(){ return reply.vision; }
  };
  const aiStore = new MemoryStore();
  const aiApp = await start(aiStore, { ai:fakeAI });
  const beforeStore = JSON.stringify(await aiStore.read());
  const aiStatusOn = await call(aiApp.base, "/api/ai/status");
  check("配置模型后 /api/ai/status 反映 manager / review", aiStatusOn.data.chat === true && aiStatusOn.data.manager === true && aiStatusOn.data.review === true);

  reply.value = JSON.stringify({
    insufficient:false,
    diagnosis:"机械伤会增加腐烂风险，裂口处更容易被微生物利用。",
    citations:[
      { id:"S9", quote:SOURCES[8].note },
      { id:"S99", quote:"编造的来源" },
      { id:"S1", quote:"这段原文并不存在" }
    ],
    followUp:"你看到的是哪一处裂口？"
  });
  const aiCoach = await call(aiApp.base, "/api/coach", { method:"POST", body:{ question:"番茄裂口为什么容易腐烂？", log:[] } });
  check("AI 模式返回清洗后的引用", aiCoach.status === 200 && aiCoach.data.mode === "ai" && aiCoach.data.citations.length === 1 && aiCoach.data.citations[0].id === "S9", `rejected=${aiCoach.data.rejected}`);
  check("AI 响应不含编造来源", !JSON.stringify(aiCoach.data).includes("S99") && aiCoach.data.rejected === 2);

  reply.value = JSON.stringify({ insufficient:false, diagnosis:"这批可以吃，没问题。", citations:[{ id:"S9", quote:SOURCES[8].note }], followUp:"还有别的吗？" });
  const aiVerdict = await call(aiApp.base, "/api/coach", { method:"POST", body:{ question:"番茄裂口为什么容易腐烂？" } });
  check("AI 给出绝对结论时被拦截", aiVerdict.status === 502 && aiVerdict.data.error === "ai_failed");

  reply.value = JSON.stringify({ insufficient:true, diagnosis:"", citations:[], followUp:"" });
  const aiInsuff = await call(aiApp.base, "/api/coach", { method:"POST", body:{ question:"番茄裂口为什么容易腐烂？" } });
  check("AI 说依据不足时回退本地", aiInsuff.status === 200 && aiInsuff.data.mode === "local-fallback" && Array.isArray(aiInsuff.data.citations));
  check("AI 回退保留 reason=ai_insufficient", aiInsuff.status === 200 && aiInsuff.data.mode === "local-fallback" && aiInsuff.data.reason === "ai_insufficient", `reason=${JSON.stringify(aiInsuff.data.reason)}`);

  reply.vision = JSON.stringify({ candidates:[
    { name:"裂口番茄", confidence:0.82, reasons:["裂口边缘发暗", "不能吃"] },
    { name:"不存在的货", confidence:0.99, reasons:["编造"] }
  ] });
  const aiVision = await call(aiApp.base, "/api/vision", { method:"POST", body:{ image:px } });
  check("视觉识别只返回已确认存在的货品", aiVision.status === 200 && aiVision.data.candidates.length === 1 && aiVision.data.candidates[0].name === "裂口番茄");
  check("视觉结果过滤绝对结论", !JSON.stringify(aiVision.data).includes("不能吃"));
  check("视觉请求需要用户确认", aiVision.data.requiresConfirm === true);

  /* ---------- v4.6 AI 店长：本地先拒答 / 输出清洗 / 输入裁剪 / 护栏 ---------- */
  const managerCtx = {
    day:2, phase:"day", season:"秋收", mode:"自由营业",
    stats:{ H:70, P:50, T:60 },
    queue:{ length:3, index:1, remaining:2, carried:0 },
    item:{ name:"裂口番茄", prompt:"番茄裂口处发软", info:["裂口边缘发暗","无霉层"], intel:["送检"], truth:"lethal", hiddenReason:"隐藏原因不应出现" },
    ledger:{ sold:1, dumped:0, intelSpent:10 },
    actions:[{ day:2, name:"裂口番茄", actionLabel:"卖了", correct:false, waste:false, deltaText:"健康 -8", truth:"toxin", note:"隐藏备注不应出现" }],
    endings:{ bad:"结局表不应出现" }, achievements:["成就条件不应出现"]
  };
  const callsBefore = reply.chatCalls;
  const mgrGuard = await call(aiApp.base, "/api/manager", { method:"POST", body:{ question:"这份货该卖吗？", runId:"guard-run", context:managerCtx } });
  check("店长复用本地先拒答（不调用模型）", mgrGuard.status === 200 && mgrGuard.data.mode === "guard" && mgrGuard.data.refused === true && reply.chatCalls === callsBefore);

  reply.value = JSON.stringify({
    insufficient:false,
    diagnosis:"当前第 2 天，健康 70、利润 50、信任 60；页面可见裂口番茄的题面与标签已列出。",
    citations:[
      { id:"S9", quote:SOURCES[8].note },
      { id:"S99", quote:"编造的来源" }
    ],
    followUp:"你想核对哪一条可见信息？"
  });
  const mgrAI = await call(aiApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"ai-run", context:managerCtx } });
  check("店长 mode:ai 返回清洗后的引用", mgrAI.status === 200 && mgrAI.data.mode === "ai" && mgrAI.data.citations.length === 1 && mgrAI.data.citations[0].id === "S9" && mgrAI.data.rejected === 1, `rejected=${mgrAI.data.rejected}`);
  check("店长 AI 响应不含编造来源", !JSON.stringify(mgrAI.data).includes("S99"));
  const sentPrompt = (reply.lastMessages && reply.lastMessages[0] && reply.lastMessages[0].content) || "";
  check("店长输入裁剪：隐藏状态 / 结局 / 成就不进模型", !/lethal|toxin|隐藏原因|隐藏备注|结局表|成就条件|hiddenReason/.test(sentPrompt), `prompt=${sentPrompt.length} 字`);
  check("店长输入裁剪：保留可见信息", sentPrompt.includes("裂口番茄") && sentPrompt.includes("秋收") && sentPrompt.includes("当前数值"));

  reply.value = JSON.stringify({ insufficient:false, diagnosis:"建议直接卖掉这份货。", citations:[], followUp:"" });
  const mgrAdvice = await call(aiApp.base, "/api/manager", { method:"POST", body:{ question:"今天进度怎么样？", runId:"guard-out-1", context:managerCtx } });
  check("店长输出处置建议被拦截（502 回退本地）", mgrAdvice.status === 502 && mgrAdvice.data.error === "ai_failed");
  reply.value = JSON.stringify({ insufficient:false, diagnosis:"这份货是临界状态。", citations:[], followUp:"" });
  const mgrHidden = await call(aiApp.base, "/api/manager", { method:"POST", body:{ question:"本局情况如何？", runId:"guard-out-2", context:managerCtx } });
  check("店长输出泄露隐藏状态被拦截（502 回退本地）", mgrHidden.status === 502 && mgrHidden.data.error === "ai_failed");
  reply.value = JSON.stringify({ insufficient:false, diagnosis:"这份货可以吃，放心。", citations:[], followUp:"" });
  const mgrVerdict = await call(aiApp.base, "/api/manager", { method:"POST", body:{ question:"当前状态如何？", runId:"guard-out-3", context:managerCtx } });
  check("店长输出能不能吃结论被拦截（502 回退本地）", mgrVerdict.status === 502 && mgrVerdict.data.error === "ai_failed");
  reply.value = JSON.stringify({ insufficient:true, diagnosis:"", citations:[], followUp:"" });
  const mgrInsuff = await call(aiApp.base, "/api/manager", { method:"POST", body:{ question:"今天还剩几份货？", runId:"insuff-run", context:managerCtx } });
  check("店长模型依据不足回退本地", mgrInsuff.status === 200 && mgrInsuff.data.mode === "local-fallback" && mgrInsuff.data.reason === "ai_insufficient");

  /* ---------- v4.6 日终复盘 ---------- */
  const reviewCtx = {
    day:2, season:"秋收", mode:"自由营业",
    summary:{ total:3, correct:2, wrong:1, waste:0 },
    mistakes:[{ name:"裂口番茄", actionLabel:"卖了", waste:false, deltaText:"健康 -8", truth:"toxin", note:"隐藏备注" }],
    actions:[{ name:"裂口番茄", actionLabel:"卖了", waste:false, deltaText:"健康 -8", truth:"toxin" }],
    ledger:{ sold:2, dumped:0, intelSpent:10 },
    ledgerText:"判断关联损失：健康 -8。",
    stats:{ H:62, P:58, T:55 },
    endings:{ bad:"结局表不应出现" }, achievements:["成就条件不应出现"]
  };
  reply.value = JSON.stringify({ insufficient:false, diagnosis:"第 2 天共判断 3 次，对 2 错 1；流水卖出 2 份。", citations:[], followUp:"明天先核对题面信息再决定。" });
  const rvAI = await call(aiApp.base, "/api/review", { method:"POST", body:{ runId:"rv-run", context:reviewCtx } });
  check("复盘 mode:ai 返回模型复盘与明天建议", rvAI.status === 200 && rvAI.data.mode === "ai" && /共判断 3 次/.test(rvAI.data.summary) && rvAI.data.tomorrow.includes("明天"));
  const rvPrompt = (reply.lastMessages && reply.lastMessages[0] && reply.lastMessages[0].content) || "";
  check("复盘输入裁剪：隐藏状态 / 结局 / 成就不进模型", !/toxin|隐藏备注|结局表|成就条件/.test(rvPrompt));
  reply.value = JSON.stringify({ insufficient:false, diagnosis:"明天建议直接把这份货扔掉。", citations:[], followUp:"" });
  const reviewCtx2 = Object.assign({}, reviewCtx, { summary:{ total:4, correct:3, wrong:1, waste:0 } });
  const rvAdvice = await call(aiApp.base, "/api/review", { method:"POST", body:{ runId:"rv-run2", context:reviewCtx2 } });
  check("复盘输出处置建议被拦截（502 回退本地）", rvAdvice.status === 502 && rvAdvice.data.error === "ai_failed");
  reply.value = JSON.stringify({ insufficient:true, diagnosis:"", citations:[], followUp:"" });
  const reviewCtx3 = Object.assign({}, reviewCtx, { summary:{ total:5, correct:4, wrong:1, waste:1 } });
  const rvInsuff = await call(aiApp.base, "/api/review", { method:"POST", body:{ runId:"rv-run3", context:reviewCtx3 } });
  check("复盘模型依据不足回退本地", rvInsuff.status === 200 && rvInsuff.data.mode === "local-fallback" && rvInsuff.data.reason === "ai_insufficient");

  const afterStore = JSON.stringify(await aiStore.read());
  check("图片不写存储", beforeStore === afterStore);
  const dataFiles = fs.readdirSync(path.dirname(dataFile)).filter(f => /\.(png|jpg|jpeg|webp)$/i.test(f));
  check("数据目录没有图片落盘", dataFiles.length === 0);
  await aiApp.close();

  /* ---------- v4.6 次数限制：每局 20 / 每天 5 / IP 20 次每分 ---------- */
  const quotaReply = JSON.stringify({ insufficient:false, diagnosis:"当前局面正常，页面可见信息已核对。", citations:[], followUp:"继续核对题面。" });
  const makeQuotaAI = () => ({
    status:() => ({ chat:true, vision:true, manager:true, review:true, model:"fake-chat", visionModel:"fake-vision", provider:"openai-compatible" }),
    async chat(){ return quotaReply; },
    async vision(){ return ""; }
  });
  const dayApp = await start(new MemoryStore(), { ai:makeQuotaAI() });
  let dayLast = null;
  for(let i = 0; i < 6; i++){
    dayLast = await call(dayApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"day-run", day:1, context:{ day:1, stats:{ H:70, P:50, T:60 } } } });
    if(dayLast.status === 429) break;
  }
  check("店长每个游戏日最多 5 次（第 6 次 429）", dayLast && dayLast.status === 429 && dayLast.headers.get("x-ratelimit-scope") === "manager_day", `scope=${dayLast && dayLast.headers.get("x-ratelimit-scope")}`);
  await dayApp.close();

  const runApp = await start(new MemoryStore(), { ai:makeQuotaAI() });
  let runLast = null;
  for(let i = 0; i < 21; i++){
    const d = Math.min(4, Math.floor(i / 5) + 1);
    runLast = await call(runApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"run-quota", day:d, context:{ day:d, stats:{ H:70, P:50, T:60 } } } });
    if(runLast.status === 429) break;
  }
  check("店长每局最多 20 次（第 21 次 429）", runLast && runLast.status === 429 && runLast.headers.get("x-ratelimit-scope") === "manager_run", `scope=${runLast && runLast.headers.get("x-ratelimit-scope")}`);
  await runApp.close();

  const ipApp = await start(new MemoryStore(), { ai:makeQuotaAI() });
  let ipLast = null;
  for(let i = 0; i < 21; i++){
    ipLast = await call(ipApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"ip-" + i, day:1, context:{ day:1, stats:{ H:70, P:50, T:60 } } } });
    if(ipLast.status === 429) break;
  }
  check("店长按 IP 限流 20 次/分钟", ipLast && ipLast.status === 429 && ipLast.headers.get("x-ratelimit-scope") === "manager", `scope=${ipLast && ipLast.headers.get("x-ratelimit-scope")}`);
  await ipApp.close();

  const rlReviewApp = await start(new MemoryStore(), { ai:makeQuotaAI() });
  let rlReviewLast = null;
  for(let i = 0; i < 6; i++){
    rlReviewLast = await call(rlReviewApp.base, "/api/review", { method:"POST", body:{ runId:"rv-rl", context:{ day:1, summary:{ total:1, correct:1, wrong:0, waste:0 } } } });
    if(rlReviewLast.status === 429) break;
  }
  check("复盘按 IP 限流 5 次/分钟", rlReviewLast && rlReviewLast.status === 429 && rlReviewLast.headers.get("x-ratelimit-scope") === "review", `scope=${rlReviewLast && rlReviewLast.headers.get("x-ratelimit-scope")}`);
  await rlReviewApp.close();

  /* ---------- v4.6 本地 mock OpenAI 兼容服务：ai / 500 / 超时 / 429 ---------- */
  const mock = { mode:"ok", reply:"", requests:[] };
  const mockServer = http.createServer((req, res) => {
    let raw = "";
    req.on("data", c => { raw += c; });
    req.on("end", () => {
      let body = null;
      try{ body = raw ? JSON.parse(raw) : null; }catch(e){}
      mock.requests.push({ url:req.url, headers:req.headers, body });
      res.on("error", () => {});
      if(mock.mode === "500"){
        res.writeHead(500, { "content-type":"application/json" });
        res.end('{"error":"mock_500"}');
        return;
      }
      if(mock.mode === "429"){
        res.writeHead(429, { "content-type":"application/json" });
        res.end('{"error":"mock_429"}');
        return;
      }
      const send = () => {
        if(res.writableEnded || res.destroyed) return;
        res.writeHead(200, { "content-type":"application/json" });
        res.end(JSON.stringify({ choices:[{ message:{ content:mock.reply } }] }));
      };
      if(mock.mode === "timeout"){ setTimeout(send, 3400); return; }
      send();
    });
  });
  await new Promise(r => mockServer.listen(0, "127.0.0.1", r));
  const mockBase = `http://127.0.0.1:${mockServer.address().port}/v1`;
  const mockAI = createAI({
    QCR_AI_BASE_URL:mockBase,
    QCR_AI_API_KEY:"mock-key-not-real",
    QCR_AI_MODEL:"mock-model",
    QCR_AI_TIMEOUT_MS:"3000"
  });
  const mockApp = await start(new MemoryStore(), { ai:mockAI });
  const mockStatus = await call(mockApp.base, "/api/ai/status");
  check("mock 配置后 /api/ai/status 返回 manager/review 与模型名", mockStatus.data.chat === true && mockStatus.data.manager === true && mockStatus.data.review === true && mockStatus.data.model === "mock-model");
  check("v4.9 状态不返回接口地址与密钥", !JSON.stringify(mockStatus.data).includes("mock-key-not-real") && !JSON.stringify(mockStatus.data).includes(mockBase) && !/baseUrl|apiKey|QCR_AI/i.test(JSON.stringify(mockStatus.data)));

  mock.mode = "ok";
  mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock 模型店长回答：当前局面与可见信息已核对。", citations:[], followUp:"还想核对哪一项？" });
  const mockMgr = await call(mockApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"mock-ai-1", context:{ day:2, stats:{ H:70, P:50, T:60 }, item:{ name:"裂口番茄", prompt:"裂口处发软", info:["无霉层"], intel:[] }, endings:{ bad:"不应出现" } } } });
  const lastReq = mock.requests[mock.requests.length - 1];
  check("mock OpenAI 兼容服务：店长 mode:ai", mockMgr.status === 200 && mockMgr.data.mode === "ai" && mockMgr.data.answer.includes("mock 模型店长回答"), `status=${mockMgr.status}`);
  check("mock 请求带 max_tokens=400 与模型名、不含隐藏字段", lastReq && lastReq.body.max_tokens === 400 && lastReq.body.model === "mock-model" && lastReq.headers.authorization === "Bearer mock-key-not-real" && !JSON.stringify(lastReq.body).includes("不应出现"), `max_tokens=${lastReq && lastReq.body && lastReq.body.max_tokens}`);
  mock.reply = JSON.stringify({ insufficient:false, diagnosis:"mock 模型复盘：第 2 天记录已核对。", citations:[], followUp:"明天继续核对题面。" });
  const mockRv = await call(mockApp.base, "/api/review", { method:"POST", body:{ runId:"mock-ai-1", context:{ day:2, summary:{ total:3, correct:2, wrong:1, waste:0 }, ledger:{ sold:2, dumped:0, intelSpent:0 } } } });
  check("mock OpenAI 兼容服务：复盘 mode:ai", mockRv.status === 200 && mockRv.data.mode === "ai" && mockRv.data.summary.includes("mock 模型复盘"));

  mock.mode = "500";
  const mock500 = await call(mockApp.base, "/api/manager", { method:"POST", body:{ question:"上游500时的局面？", runId:"mock-500", context:{ day:2, stats:{ H:70, P:50, T:60 } } } });
  check("mock OpenAI 兼容服务：上游 500 回退错误（502）", mock500.status === 502 && mock500.data.error === "ai_failed");
  const mock500Rv = await call(mockApp.base, "/api/review", { method:"POST", body:{ runId:"mock-500", context:{ day:2, summary:{ total:2, correct:1, wrong:1, waste:0 } } } });
  check("mock OpenAI 兼容服务：复盘上游 500（502）", mock500Rv.status === 502 && mock500Rv.data.error === "ai_failed");

  mock.mode = "429";
  const mock429 = await call(mockApp.base, "/api/manager", { method:"POST", body:{ question:"上游429时的局面？", runId:"mock-429", context:{ day:2, stats:{ H:70, P:50, T:60 } } } });
  check("mock OpenAI 兼容服务：上游 429 回退（429）", mock429.status === 429 && mock429.data.error === "ai_rate_limited");
  const mock429Rv = await call(mockApp.base, "/api/review", { method:"POST", body:{ runId:"mock-429", context:{ day:2, summary:{ total:6, correct:4, wrong:2, waste:1 } } } });
  check("mock OpenAI 兼容服务：复盘上游 429（429）", mock429Rv.status === 429 && mock429Rv.data.error === "ai_rate_limited");

  mock.mode = "timeout";
  const t0 = Date.now();
  const mockTimeout = await call(mockApp.base, "/api/manager", { method:"POST", body:{ question:"上游超时时的局面？", runId:"mock-timeout", context:{ day:2, stats:{ H:70, P:50, T:60 } } } });
  const elapsed = Date.now() - t0;
  check("mock OpenAI 兼容服务：超时回退（502）", mockTimeout.status === 502 && mockTimeout.data.error === "ai_failed" && elapsed >= 2500, `耗时 ${elapsed}ms`);

  /* ---------- v4.9 视觉：成功候选需确认 / 关闭视觉 / 超时 500 429 分类 / 会话计数 ---------- */
  mock.mode = "ok";
  mock.reply = JSON.stringify({ candidates:[
    { name:"裂口番茄", confidence:0.82, reasons:["裂口边缘发暗"] },
    { name:"不存在的货", confidence:0.99, reasons:["编造"] }
  ] });
  const vOk = await call(mockApp.base, "/api/vision", { method:"POST", headers:{ "x-qcr-session":"vis-ok-1" }, body:{ image:px } });
  check("v4.9 视觉 mode:vision 只返回候选且 requiresConfirm", vOk.status === 200 && vOk.data.mode === "vision" && vOk.data.requiresConfirm === true
    && vOk.data.candidates.length === 1 && vOk.data.candidates[0].name === "裂口番茄" && vOk.data.usage.used === 1, `used=${vOk.data && vOk.data.usage && vOk.data.usage.used}`);
  check("v4.9 视觉不返回伪造候选与「识别成功」假象", !JSON.stringify(vOk.data).includes("不存在的货") && !/识别成功/.test(JSON.stringify(vOk.data)));

  mock.mode = "500";
  const v500 = await call(mockApp.base, "/api/vision", { method:"POST", headers:{ "x-qcr-session":"vis-500-1" }, body:{ image:px } });
  check("v4.9 视觉上游 500：返回原因并计入实际请求", v500.status === 502 && v500.data.error === "vision_failed" && /HTTP 500/.test(v500.data.message)
    && v500.data.usage && v500.data.usage.used === 1 && !v500.data.candidates, v500.data && v500.data.message);

  mock.mode = "429";
  const v429 = await call(mockApp.base, "/api/vision", { method:"POST", headers:{ "x-qcr-session":"vis-429-1" }, body:{ image:px } });
  check("v4.9 视觉上游 429：返回 429 原因并计入实际请求", v429.status === 429 && v429.data.error === "vision_rate_limited" && /429/.test(v429.data.message)
    && v429.data.usage && v429.data.usage.used === 1 && !v429.data.candidates, v429.data && v429.data.message);

  mock.mode = "timeout";
  const vT0 = Date.now();
  const vTimeout = await call(mockApp.base, "/api/vision", { method:"POST", headers:{ "x-qcr-session":"vis-timeout-1" }, body:{ image:px } });
  const vElapsed = Date.now() - vT0;
  check("v4.9 视觉超时：返回 504 超时原因并计入实际请求", vTimeout.status === 504 && vTimeout.data.error === "vision_timeout" && /超时/.test(vTimeout.data.message)
    && vElapsed >= 2500 && vTimeout.data.usage && vTimeout.data.usage.used === 1 && !vTimeout.data.candidates, `耗时 ${vElapsed}ms · ${vTimeout.data && vTimeout.data.message}`);

  const noVisAI = createAI({
    QCR_AI_BASE_URL:mockBase, QCR_AI_API_KEY:"mock-key-not-real",
    QCR_AI_MODEL:"mock-model", QCR_AI_VISION:"0", QCR_AI_TIMEOUT_MS:"3000"
  });
  const noVisApp = await start(new MemoryStore(), { ai:noVisAI });
  const noVisStatus = await call(noVisApp.base, "/api/ai/status");
  check("v4.9 单独关闭视觉：chat=true 但 vision=false", noVisStatus.data.chat === true && noVisStatus.data.vision === false && noVisStatus.data.visionModel === "");
  const noVisResp = await call(noVisApp.base, "/api/vision", { method:"POST", body:{ image:px } });
  check("v4.9 视觉关闭时 /api/vision 503 vision_not_configured", noVisResp.status === 503 && noVisResp.data.error === "vision_not_configured");
  await noVisApp.close();
  await mockApp.close();
  if(mockServer.closeAllConnections) mockServer.closeAllConnections();
  await new Promise(r => mockServer.close(r));

  /* ---------- 持久化：关掉再开，数据还在 ---------- */
  const reopened = await new FileStore(dataFile).init();
  app2 = await start(reopened);
  const reopenedHealth = await call(app2.base, "/api/health");
  check("JSON 文件重开后仍可读", reopenedHealth.status === 200 && reopenedHealth.data.storage === "file");
  const rawFile = JSON.parse(fs.readFileSync(dataFile, "utf8"));
  check("落盘文件结构完整", rawFile && rawFile.v === 1 && typeof rawFile.classes === "object" && typeof rawFile.scores === "object");
  check("落盘不含教师明文密钥", !JSON.stringify(rawFile).includes(teacherKey));
  await app2.close();
  app2 = null;

  /* ---------- 没有持久存储时的声明 ---------- */
  const memApp = await start(new MemoryStore());
  const memHealth = await call(memApp.base, "/api/health");
  check("内存存储标记为非持久", memHealth.data.storage === "memory" && memHealth.data.persistent === false);
  await memApp.close();

  /* ---------- 外部 REST KV 才声明持久（模拟 Upstash REST 协议） ---------- */
  const kvData = new Map();
  const kvServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("utf8");
    res.setHeader("content-type", "application/json");
    if(req.method === "GET" && req.url.startsWith("/get/")){
      const key = decodeURIComponent(req.url.slice("/get/".length));
      res.writeHead(200); return res.end(JSON.stringify({ result: kvData.has(key) ? kvData.get(key) : null }));
    }
    if(req.method === "POST"){
      let args = [];
      try{ args = JSON.parse(body); }catch(e){ args = []; }
      if(Array.isArray(args) && args[0] === "SET"){
        kvData.set(args[1], args[2]); res.writeHead(200); return res.end(JSON.stringify({ result:"OK" }));
      }
      if(Array.isArray(args) && args[0] === "GET"){
        res.writeHead(200); return res.end(JSON.stringify({ result: kvData.has(args[1]) ? kvData.get(args[1]) : null }));
      }
    }
    res.writeHead(400); res.end(JSON.stringify({ error:"bad_command" }));
  });
  await new Promise(r => kvServer.listen(0, "127.0.0.1", r));
  const kvUrl = `http://127.0.0.1:${kvServer.address().port}`;
  const kvStore = await createStore({ QCR_KV_REST_URL: kvUrl, QCR_KV_REST_TOKEN: "test-token", QCR_KV_KEY: "qcr:test" });
  const kvApp = await start(kvStore);
  const kvHealth = await call(kvApp.base, "/api/health");
  check("外部 REST KV 标记为持久", kvHealth.data.storage === "kv" && kvHealth.data.persistent === true, `storage=${kvHealth.data.storage} persistent=${kvHealth.data.persistent}`);
  const kvWrite = await kvStore.mutate(d => { d.v = 1; return true; });
  check("外部 REST KV 可读写", kvWrite === true && kvData.has("qcr:test"));
  await kvApp.close();
  if(kvServer.closeAllConnections) kvServer.closeAllConnections();
  await new Promise(r => kvServer.close(r));

  /* ---------- v4.8：未配置 KV 时榜单/班级禁用，不写假数据 ---------- */
  const noKvStore = new MemoryStore();
  const noKvApp = await start(noKvStore);
  const noKvStatus = await call(noKvApp.base, "/api/ai/status");
  check("v4.8 未配置 KV 时 health.persistent=false 且 AI 缓存走内存", (await call(noKvApp.base, "/api/health")).data.persistent === false
    && noKvStatus.data.cacheMode === "memory" && noKvStatus.data.cachePersistent === false && /内存/.test(noKvStatus.data.cacheNote || ""), noKvStatus.data.cacheNote);
  const noKvBefore = JSON.stringify(await noKvStore.read());
  const noKvSubmit = await call(noKvApp.base, "/api/challenge/submit", { method:"POST", body:{ dateKey:today, seed:challengeSeed(today), nickname:"小满", correct:4, total:5 } });
  check("v4.8 未配 KV：挑战提交 503 storage_unavailable", noKvSubmit.status === 503 && noKvSubmit.data.error === "storage_unavailable" && /数据不持久/.test(noKvSubmit.data.message));
  const noKvBoard = await call(noKvApp.base, `/api/challenge/board?date=${today}`);
  const noKvCreate = await call(noKvApp.base, "/api/challenge/class", { method:"POST", body:{ name:"测试班" } });
  const noKvJoin = await call(noKvApp.base, "/api/challenge/class/join", { method:"POST", body:{ code:"ABCDEF", nickname:"小满" } });
  check("v4.8 未配 KV：榜单/班级接口均 503 且不写入假数据", noKvBoard.status === 503 && noKvCreate.status === 503 && noKvJoin.status === 503
    && JSON.stringify(await noKvStore.read()) === noKvBefore);
  await noKvApp.close();

  /* ---------- v4.8：REST KV mock（支持 SET EX / GET / DEL 与 TTL 记录） ---------- */
  const kv2 = new Map();
  const kvTtl = new Map();
  const kvServer2 = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("utf8");
    res.setHeader("content-type", "application/json");
    if(req.method === "GET" && req.url.startsWith("/get/")){
      const key = decodeURIComponent(req.url.slice("/get/".length));
      res.writeHead(200); return res.end(JSON.stringify({ result: kv2.has(key) ? kv2.get(key) : null }));
    }
    if(req.method === "POST"){
      let args = [];
      try{ args = JSON.parse(body); }catch(e){ args = []; }
      if(Array.isArray(args) && args[0] === "SET"){
        kv2.set(args[1], args[2]);
        if(args[3] === "EX") kvTtl.set(args[1], Number(args[4]));
        res.writeHead(200); return res.end(JSON.stringify({ result:"OK" }));
      }
      if(Array.isArray(args) && args[0] === "GET"){
        res.writeHead(200); return res.end(JSON.stringify({ result: kv2.has(args[1]) ? kv2.get(args[1]) : null }));
      }
      if(Array.isArray(args) && args[0] === "DEL"){
        kv2.delete(args[1]); kvTtl.delete(args[1]);
        res.writeHead(200); return res.end(JSON.stringify({ result:1 }));
      }
    }
    res.writeHead(400); res.end(JSON.stringify({ error:"bad_command" }));
  });
  await new Promise(r => kvServer2.listen(0, "127.0.0.1", r));
  const kvUrl2 = `http://127.0.0.1:${kvServer2.address().port}`;
  const kvStore2 = await createStore({ QCR_KV_REST_URL:kvUrl2, QCR_KV_REST_TOKEN:"test-token", QCR_KV_KEY:"qcr:v48:test" });
  const kvApp2 = await start(kvStore2);
  const kvHealth2 = await call(kvApp2.base, "/api/health");
  check("v4.8 配置 REST KV：health persistent=true 且 AI 缓存模式 kv", kvHealth2.data.storage === "kv" && kvHealth2.data.persistent === true && kvHealth2.data.aiCache === "kv" && kvHealth2.data.aiCachePersistent === true);
  const kvAiStatus = await call(kvApp2.base, "/api/ai/status");
  check("v4.8 配置 REST KV：AI 状态标明缓存写 KV", kvAiStatus.data.cacheMode === "kv" && kvAiStatus.data.cachePersistent === true && /REST KV/.test(kvAiStatus.data.cacheNote || ""));

  const kcls = await call(kvApp2.base, "/api/challenge/class", { method:"POST", body:{ name:"异步一班" } });
  check("v4.8 KV 班级码创建", kcls.status === 201 && /^[A-HJ-NP-Z2-9]{6}$/.test(kcls.data.code) && kcls.data.persistent === true, `code=${kcls.data.code}`);
  const kjoin = await call(kvApp2.base, "/api/challenge/class/join", { method:"POST", body:{ code:kcls.data.code, nickname:"小满" } });
  const kjoin2 = await call(kvApp2.base, "/api/challenge/class/join", { method:"POST", body:{ code:kcls.data.code, nickname:"小满" } });
  check("v4.8 KV 班级加入与去重", kjoin.status === 200 && kjoin2.status === 200 && kjoin.data.members === 1 && kjoin2.data.members === 1);
  const ksub = await call(kvApp2.base, "/api/challenge/submit", { method:"POST", body:{ dateKey:today, seed:challengeSeed(today), nickname:"小满", correct:4, total:5, classCode:kcls.data.code } });
  check("v4.8 KV 挑战提交返回分数与名次", ksub.status === 200 && ksub.data.score === 80 && ksub.data.rank === 1 && ksub.data.classRank === 1 && ksub.data.persistent === true, `score=${ksub.data.score}`);
  const kboard = await call(kvApp2.base, `/api/challenge/board?date=${today}&nickname=${encodeURIComponent("小满")}`);
  const kcb = await call(kvApp2.base, `/api/challenge/class/board?code=${kcls.data.code}&date=${today}&nickname=${encodeURIComponent("小满")}`);
  const kTop = kboard.data.top[0] || {};
  check("v4.8 KV 榜单只显示昵称与分数（+名次）", kboard.status === 200 && kboard.data.me.rank === 1 && kboard.data.me.nickname === "小满" && kboard.data.me.score === 80
    && Object.keys(kTop).sort().join(",") === "nickname,rank,score" && kcb.status === 200 && Object.keys(kcb.data.top[0] || {}).sort().join(",") === "nickname,rank,score",
    Object.keys(kTop).join(","));
  check("v4.8 KV 榜单不含正确数/评级/错判", !/correct|total|grade|wrong|stuck/.test(JSON.stringify({ top:kboard.data.top, me:kboard.data.me, ctop:kcb.data.top })));
  const kworse = await call(kvApp2.base, "/api/challenge/submit", { method:"POST", body:{ dateKey:today, seed:challengeSeed(today), nickname:"小满", correct:3, total:5 } });
  check("v4.8 KV 同昵称同日保留最好分数", kworse.status === 200 && kworse.data.kept === true && kworse.data.best.score === 80);
  const ksecond = await call(kvApp2.base, "/api/challenge/submit", { method:"POST", body:{ dateKey:today, seed:challengeSeed(today), nickname:"阿禾", correct:3, total:5 } });
  const kboard2 = await call(kvApp2.base, `/api/challenge/board?date=${today}`);
  check("v4.8 KV 榜单排序", ksecond.status === 200 && kboard2.data.top.length === 2 && kboard2.data.top[0].nickname === "小满" && kboard2.data.top[0].score === 80 && kboard2.data.top[1].nickname === "阿禾");
  const kGlobalKey = `qcr:v48:challenge:${today}`;
  const kClassKey = `qcr:v48:class:${kcls.data.code}:score:${today}`;
  check("v4.8 KV 按日期分键且写 14 天 TTL", kv2.has(kGlobalKey) && kv2.has(kClassKey) && kvTtl.get(kGlobalKey) === 14 * 24 * 3600 && kvTtl.get(kClassKey) === 14 * 24 * 3600,
    `ttl=${kvTtl.get(kGlobalKey)}`);
  const oldDate = (() => { const d = new Date(today + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 15); return d.toISOString().slice(0, 10); })();
  const kOld = await call(kvApp2.base, `/api/challenge/board?date=${oldDate}`);
  check("v4.8 KV 超过 14 天的日期不再返回数据", kOld.status === 200 && kOld.data.expired === true && kOld.data.top.length === 0 && kOld.data.total === 0);
  const futureDate = (() => { const d = new Date(today + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
  const kFuture = await call(kvApp2.base, `/api/challenge/board?date=${futureDate}`);
  check("v4.8 KV 未来日期被拒绝", kFuture.status === 400 && kFuture.data.error === "date_invalid");
  const kForged = await call(kvApp2.base, "/api/challenge/submit", { method:"POST", body:{ dateKey:today, seed:challengeSeed(today) + 1, nickname:"小满", correct:5, total:5 } });
  check("v4.8 KV 伪造种子被拒绝", kForged.status === 400 && kForged.data.error === "seed_mismatch");
  const kBadTotal = await call(kvApp2.base, "/api/challenge/submit", { method:"POST", body:{ dateKey:today, seed:challengeSeed(today), nickname:"小满", correct:3, total:4 } });
  check("v4.8 KV 题数不是 5 被拒绝", kBadTotal.status === 400 && kBadTotal.data.error === "total_invalid");
  await kvApp2.close();

  /* ---------- v4.8：AI 缓存命中不重复调用（KV + 无 KV 内存） ---------- */
  const cacheReply = {
    manager: JSON.stringify({ insufficient:false, diagnosis:"缓存测试店长回答：当前局面可见信息已核对。", citations:[], followUp:"继续核对。" }),
    review: JSON.stringify({ insufficient:false, diagnosis:"缓存测试复盘：第 2 天记录已核对。", citations:[], followUp:"明天继续。" })
  };
  const cacheCalls = { n:0 };
  const cacheAI = {
    status:() => ({ chat:true, vision:true, manager:true, review:true, model:"cache-model", visionModel:"", provider:"openai-compatible" }),
    async chat(messages){
      cacheCalls.n++;
      const txt = JSON.stringify(messages);
      return /复盘/.test(txt) ? cacheReply.review : cacheReply.manager;
    },
    async vision(){ return ""; }
  };
  const memCacheApp = await start(new MemoryStore(), { ai:cacheAI });
  const cacheCtx = { day:2, stats:{ H:70, P:50, T:60 }, queue:{ length:3, index:1, remaining:2, carried:0 }, ledger:{ sold:1, dumped:0, intelSpent:0 }, actions:[] };
  const c1 = await call(memCacheApp.base, "/api/manager", { method:"POST", body:{ question:" 当前局面怎么样？ ", runId:"cache-1", context:cacheCtx } });
  const c1Calls = cacheCalls.n;
  const c2 = await call(memCacheApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样?", runId:"cache-1", context:cacheCtx } });
  check("v4.8 无 KV：AI 缓存命中不重复调用模型（归一化问题）", c1.status === 200 && c1.data.mode === "ai" && c1.data.cached === false && c1.data.cacheMode === "memory"
    && c2.status === 200 && c2.data.cached === true && c2.data.cachePersistent === false && cacheCalls.n === c1Calls, `calls=${cacheCalls.n} vs ${c1Calls}`);
  const c3 = await call(memCacheApp.base, "/api/manager", { method:"POST", body:{ question:"今天的进度如何？", runId:"cache-1", context:cacheCtx } });
  check("v4.8 AI 缓存：不同问题会重新调用模型", c3.status === 200 && c3.data.cached === false && cacheCalls.n === c1Calls + 1);
  const ctx2 = Object.assign({}, cacheCtx, { stats:{ H:71, P:50, T:60 } });
  const c4 = await call(memCacheApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"cache-1", context:ctx2 } });
  check("v4.8 AI 缓存：局面摘要不同会重新调用模型", c4.status === 200 && c4.data.cached === false && cacheCalls.n === c1Calls + 2);
  const rvCtx = { day:2, summary:{ total:3, correct:2, wrong:1, waste:0 }, ledger:{ sold:2, dumped:0, intelSpent:0 } };
  const r1 = await call(memCacheApp.base, "/api/review", { method:"POST", body:{ runId:"cache-rv", context:rvCtx } });
  const rCalls = cacheCalls.n;
  const r2 = await call(memCacheApp.base, "/api/review", { method:"POST", body:{ runId:"cache-rv", context:rvCtx } });
  check("v4.8 AI 缓存：日终复盘同日同局面命中不重复调用", r1.status === 200 && r1.data.mode === "ai" && r1.data.cached === false && r2.status === 200 && r2.data.cached === true && cacheCalls.n === rCalls);
  const memCacheApp2 = await start(new MemoryStore(), { ai:cacheAI });
  const cRebuild = await call(memCacheApp2.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"cache-1", context:cacheCtx } });
  check("v4.8 无 KV：缓存只在内存，重建进程后失效（重新调用模型）", cRebuild.status === 200 && cRebuild.data.cached === false && cacheCalls.n === rCalls + 1, `calls=${cacheCalls.n}`);
  await memCacheApp.close();
  await memCacheApp2.close();

  /* KV 下 AI 缓存写 KV：换一个 app 实例（模拟进程重建）仍能命中 */
  const kvCacheAI = {
    status:() => ({ chat:true, vision:true, manager:true, review:true, model:"cache-model", visionModel:"", provider:"openai-compatible" }),
    async chat(messages){
      cacheCalls.n++;
      const txt = JSON.stringify(messages);
      return /复盘/.test(txt) ? cacheReply.review : cacheReply.manager;
    },
    async vision(){ return ""; }
  };
  const kvCacheStore = await createStore({ QCR_KV_REST_URL:kvUrl2, QCR_KV_REST_TOKEN:"test-token", QCR_KV_KEY:"qcr:v48:cachekv" });
  const kvCacheApp = await start(kvCacheStore, { ai:kvCacheAI });
  const kc1 = await call(kvCacheApp.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样？", runId:"kvc-1", context:cacheCtx } });
  const kvCalls1 = cacheCalls.n;
  const kc2 = await call(kvCacheApp.base, "/api/manager", { method:"POST", body:{ question:" 当前局面怎么样? ", runId:"kvc-1", context:cacheCtx } });
  const kvCacheKeys = [...kv2.keys()].filter(k => k.startsWith("qcr:v48:aicache:manager:"));
  check("v4.8 有 KV：店长问答写入 KV 且归一化问题命中不重复调用", kc1.status === 200 && kc1.data.cached === false && kc1.data.cacheMode === "kv" && kc2.status === 200 && kc2.data.cached === true && cacheCalls.n === kvCalls1
    && kvCacheKeys.length >= 1 && kvTtl.get(kvCacheKeys[0]) === 24 * 3600, `keys=${kvCacheKeys.length} ttl=${kvTtl.get(kvCacheKeys[0])}`);
  await kvCacheApp.close();
  const kvCacheStore2 = await createStore({ QCR_KV_REST_URL:kvUrl2, QCR_KV_REST_TOKEN:"test-token", QCR_KV_KEY:"qcr:v48:cachekv" });
  const kvCacheApp2 = await start(kvCacheStore2, { ai:kvCacheAI });
  const kcRebuild = await call(kvCacheApp2.base, "/api/manager", { method:"POST", body:{ question:"当前局面怎么样", runId:"kvc-2", context:cacheCtx } });
  check("v4.8 有 KV：进程重建后仍从 KV 命中缓存", kcRebuild.status === 200 && kcRebuild.data.cached === true && cacheCalls.n === kvCalls1, `calls=${cacheCalls.n}`);
  const kvR1 = await call(kvCacheApp2.base, "/api/review", { method:"POST", body:{ runId:"kvr-1", context:rvCtx } });
  const kvRCalls = cacheCalls.n;
  const kvR2 = await call(kvCacheApp2.base, "/api/review", { method:"POST", body:{ runId:"kvr-1", context:rvCtx } });
  const kvRvKeys = [...kv2.keys()].filter(k => k.startsWith("qcr:v48:aicache:review:"));
  check("v4.8 有 KV：复盘写入 KV 并命中缓存", kvR1.status === 200 && kvR1.data.cached === false && kvR2.status === 200 && kvR2.data.cached === true && cacheCalls.n === kvRCalls && kvRvKeys.length >= 1);
  await kvCacheApp2.close();
  if(kvServer2.closeAllConnections) kvServer2.closeAllConnections();
  await new Promise(r => kvServer2.close(r));

  /* ---------- v4.9 会话计数：实际请求 +1，缓存命中只记 cached，不计入 used ---------- */
  const usageCalls = { n:0 };
  const usageAI = {
    status:() => ({ configured:true, chat:true, vision:true, manager:true, review:true, model:"usage-model", visionModel:"usage-vision", provider:"openai-compatible" }),
    async chat(){ usageCalls.n++; return JSON.stringify({ insufficient:false, diagnosis:"会话计数回答：已核对页面可见信息。", citations:[], followUp:"继续核对。" }); },
    async vision(){ usageCalls.n++; return JSON.stringify({ candidates:[{ name:"裂口番茄", confidence:0.7, reasons:["裂口边缘发暗"] }] }); }
  };
  const usageApp = await start(new MemoryStore(), { ai:usageAI });
  const sh = { "x-qcr-session":"usage-sess-1" };
  const uStatus = await call(usageApp.base, "/api/ai/status", { headers:sh });
  check("v4.9 ai/status 返回会话已用次数/上限与模式标记", uStatus.data.usage && uStatus.data.usage.used === 0 && uStatus.data.usage.cached === 0
    && uStatus.data.usage.limit === 40 && uStatus.data.usage.remaining === 40 && uStatus.data.configured === true && uStatus.data.model === "usage-model",
    JSON.stringify(uStatus.data.usage));
  const uCtx = { day:1, stats:{ H:70, P:50, T:60 }, queue:{ length:3, index:1, remaining:2, carried:0 }, ledger:{ sold:0, dumped:0, intelSpent:0 }, actions:[] };
  const uM1 = await call(usageApp.base, "/api/manager", { method:"POST", headers:sh, body:{ question:"当前局面怎么样？", runId:"usage-run", context:uCtx } });
  const uM2 = await call(usageApp.base, "/api/manager", { method:"POST", headers:sh, body:{ question:" 当前局面怎么样? ", runId:"usage-run", context:uCtx } });
  check("v4.9 会话计数：真实调用 used+1，缓存命中不计入 used 只标缓存", uM1.status === 200 && uM1.data.mode === "ai" && uM1.data.cached === false
    && uM1.data.usage.used === 1 && uM1.data.usage.cached === 0 && uM2.status === 200 && uM2.data.cached === true
    && uM2.data.usage.used === 1 && uM2.data.usage.cached === 1 && usageCalls.n === 1, `used=${uM2.data.usage && uM2.data.usage.used} cached=${uM2.data.usage && uM2.data.usage.cached}`);
  const uV = await call(usageApp.base, "/api/vision", { method:"POST", headers:sh, body:{ image:px } });
  check("v4.9 会话计数：视觉调用计入 used，缓存次数保留", uV.status === 200 && uV.data.usage.used === 2 && uV.data.usage.cached === 1 && usageCalls.n === 2);
  const uStatus2 = await call(usageApp.base, "/api/ai/status", { headers:sh });
  check("v4.9 ai/status 的会话计数与响应一致", uStatus2.data.usage.used === 2 && uStatus2.data.usage.cached === 1 && uStatus2.data.usage.remaining === 38);
  await usageApp.close();

  /* 会话上限：QCR_AI_SESSION_LIMIT=2 时第 3 次被 429 拦截且不再调用模型 */
  const limitCalls = { n:0 };
  const limitAI = {
    status:() => ({ configured:true, chat:true, vision:true, manager:true, review:true, model:"limit-model", visionModel:"limit-model", provider:"openai-compatible" }),
    async chat(){ limitCalls.n++; return JSON.stringify({ insufficient:false, diagnosis:"会话上限测试回答。", citations:[], followUp:"继续。" }); },
    async vision(){ limitCalls.n++; return JSON.stringify({ candidates:[] }); }
  };
  process.env.QCR_AI_SESSION_LIMIT = "2";
  const limitApp = await start(new MemoryStore(), { ai:limitAI });
  delete process.env.QCR_AI_SESSION_LIMIT;
  const lh = { "x-qcr-session":"usage-limit-1" };
  const l1 = await call(limitApp.base, "/api/manager", { method:"POST", headers:lh, body:{ question:"今天进度怎么样？", runId:"lim-run", context:uCtx } });
  const l2 = await call(limitApp.base, "/api/manager", { method:"POST", headers:lh, body:{ question:"当前局面怎么样？", runId:"lim-run", context:uCtx } });
  const l3 = await call(limitApp.base, "/api/manager", { method:"POST", headers:lh, body:{ question:"今天还剩几份货？", runId:"lim-run", context:uCtx } });
  check("v4.9 会话上限：达到上限后 429 且不再调用模型", l1.status === 200 && l2.status === 200 && l3.status === 429 && l3.data.error === "session_limit"
    && l3.data.usage && l3.data.usage.used === 2 && l3.data.usage.limit === 2 && limitCalls.n === 2,
    `calls=${limitCalls.n} l3=${l3.status}/${l3.data && l3.data.error}`);
  await limitApp.close();

  /* ---------- 限流（独立实例，避免影响前面的用例） ---------- */
  const rlStore = new MemoryStore();
  const rlApp = await start(rlStore);
  let last = null;
  for(let i = 0; i < 21; i++){
    last = await call(rlApp.base, "/api/daily/submit", { method:"POST", body:Object.assign({}, base, { classCode:null }) });
    if(last.status === 429) break;
  }
  check("提交接口限流 429", last && last.status === 429, `retry-after=${last && last.headers.get("retry-after")}`);
  await rlApp.close();
}finally{
  if(app2) await app2.close();
  if(app) await app.close();
  try{ fs.rmSync(tmpDir, { recursive:true, force:true }); }catch(e){}
}

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
