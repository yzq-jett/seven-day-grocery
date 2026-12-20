/* v4.3 API 测试（npm run test:api）
   不起外部进程、不依赖浏览器：直接 createApp + FileStore，用 fetch 打接口。
   覆盖：健康检查 / 静态托管 / 班级创建加入统计结束删除 / 每日榜提交与名次 /
        同昵称留最好 / 伪造种子与越界分数拒绝 / 请求体上限 / 限流 / 路径越界 / 持久化重开。 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server/app.js";
import { FileStore, MemoryStore } from "../server/store.js";
import { dailySeed, dateKey } from "../server/validate.js";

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
  check("健康检查版本与 package.json 一致（v4.5.2）", health.data.version === "v4.5.2", `version=${health.data.version}`);
  check("存储声明为 file 且持久", health.data.storage === "file" && health.data.persistent === true);
  check("服务端日期与种子", health.data.dateKey === today && health.data.seed === seed, `${health.data.dateKey}/${health.data.seed}`);

  const page = await fetch(app.base + "/");
  const pageText = await page.text();
  check("静态首页可访问", page.status === 200 && pageText.includes("看着坏了"), `${page.status} · ${pageText.length} 字节`);
  check("静态资源 404", (await call(app.base, "/missing-abc.js")).status === 404);
  check("未知接口 404", (await call(app.base, "/api/nope")).status === 404);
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
  check("AI 状态不返回密钥字段", !/key|token|secret/i.test(JSON.stringify(aiSt.data)));
  const coachNoKey = await call(app.base, "/api/coach", { method:"POST", body:{ question:"番茄裂口为什么容易腐烂？" } });
  check("未配置模型时 /api/coach 503", coachNoKey.status === 503 && coachNoKey.data.error === "ai_not_configured");
  const coachEmpty = await call(app.base, "/api/coach", { method:"POST", body:{ question:"" } });
  check("空问题被拒绝", coachEmpty.status === 400 && coachEmpty.data.error === "question_invalid");
  const px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const visNoKey = await call(app.base, "/api/vision", { method:"POST", body:{ image:px } });
  check("未配置视觉模型时 /api/vision 503", visNoKey.status === 503 && visNoKey.data.error === "vision_not_configured");
  const visBad = await call(app.base, "/api/vision", { method:"POST", body:{ image:"not-an-image" } });
  check("非法图片格式被拒绝", visBad.status === 400 && visBad.data.error === "image_invalid");

  /* ---------- v4.4 AI：用假模型验证引用清洗与结论拦截 ---------- */
  const { SOURCES } = await import("../src/data/sources.js");
  const reply = { value:"" };
  const fakeAI = {
    status:() => ({ chat:true, vision:true, model:"fake-chat", visionModel:"fake-vision", provider:"openai-compatible" }),
    async chat(){ return reply.value; },
    async vision(){ return reply.vision; }
  };
  const aiStore = new MemoryStore();
  const aiApp = await start(aiStore, { ai:fakeAI });
  const beforeStore = JSON.stringify(await aiStore.read());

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

  const afterStore = JSON.stringify(await aiStore.read());
  check("图片不写存储", beforeStore === afterStore);
  const dataFiles = fs.readdirSync(path.dirname(dataFile)).filter(f => /\.(png|jpg|jpeg|webp)$/i.test(f));
  check("数据目录没有图片落盘", dataFiles.length === 0);
  await aiApp.close();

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
