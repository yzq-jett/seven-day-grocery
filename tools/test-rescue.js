/* v4.24.0 · 30 秒复核台纯逻辑 / 存储隔离测试（npm run test:rescue）
   覆盖：三场景数据与枚举、危险优先顺序、unknown / trim / can_eat、
        discard 依据分支（R-02 / R-02b / R-01）、BYOK 默认不确定、
        模型字段过滤、卡片文案、独立存储 qcr_rescue_v1（不存 Key/照片）。 */
import fs from "node:fs";
import path from "node:path";
import {
  RESCUE_TAGS,
  RESCUE_RISK_FLAGS,
  RESCUE_FORBIDDEN_TAGS,
  RESCUE_SCENARIOS,
  RESCUE_RULES,
  RESCUE_SOURCES,
  RESCUE_MEASURED,
  RESCUE_BYOK,
  RESCUE_BOUNDARY,
  RESCUE_CARD_FOOTERS,
  buildRescueCard,
  buildRescueCardText
} from "../src/data/rescue.js";
import { judge, discardBasis, filterModelObservation } from "../src/game/rescue-rules.js";
import { saveRescue, loadRescue, clearRescue, sanitizeRescueState, RESCUE_STORAGE_KEY } from "../src/game/rescue.js";

const raw = new Map();
const writes = [];
globalThis.localStorage = {
  getItem: k => raw.has(k) ? raw.get(k) : null,
  setItem: (k, v) => { writes.push(k); raw.set(k, String(v)); },
  removeItem: k => { raw.delete(k); },
  clear: () => { raw.clear(); },
  key: i => [...raw.keys()][i] ?? null,
  get length(){ return raw.size; }
};

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ---------- 1. 数据与枚举 ---------- */
check("三场景齐全且字段符合规定", (() => {
  if(RESCUE_SCENARIOS.length !== 3) return false;
  const choc = RESCUE_SCENARIOS.find(s => s.id === "white_chocolate");
  const wood = RESCUE_SCENARIOS.find(s => s.id === "woodear");
  const apple = RESCUE_SCENARIOS.find(s => s.id === "bruised_apple");
  return choc.observation === "表面覆盖一层均匀白色粉末，分布连片，未见绒毛状斑点"
    && choc.tags.join(",") === "uniform_powder" && choc.risk_flags.length === 0 && choc.smell === "无" && choc.soak === "否"
    && wood.observation === "木耳膨大浸于水中，局部表面有黏液光泽，浸泡时间久"
    && wood.tags.join(",") === "long_soak,slimy" && wood.soak === "是" && wood.smell === "无" && /闻着没异味不代表安全/.test(wood.note)
    && apple.observation === "表面一处局部褐色凹陷，边缘较清晰，未见霉毛与渗液"
    && apple.tags.join(",") === "enzymatic_browning" && apple.smell === "无" && apple.soak === "否"
    && RESCUE_SCENARIOS.every(s => s.svg.includes("<svg") && s.signLabel === "示意图");
})());
check("标签枚举仅 5 个合法值且不含禁用标签", RESCUE_TAGS.join(",") === "uniform_powder,enzymatic_browning,slimy,long_soak,other"
  && RESCUE_FORBIDDEN_TAGS.every(t => !RESCUE_TAGS.includes(t)));
check("risk_flags 仅允许 mold_fuzzy", RESCUE_RISK_FLAGS.join(",") === "mold_fuzzy");

/* ---------- 2. 判定顺序与结果 ---------- */
const choc = RESCUE_SCENARIOS.find(s => s.id === "white_chocolate");
const wood = RESCUE_SCENARIOS.find(s => s.id === "woodear");
const apple = RESCUE_SCENARIOS.find(s => s.id === "bruised_apple");

const jChoc = judge({ tags: choc.tags, risk_flags: choc.risk_flags, smell: choc.smell, soak: choc.soak });
check("白霜巧克力 → can_eat / R-05", jChoc.outcome === "can_eat" && jChoc.ruleCode === "R-05" && jChoc.ruleName === RESCUE_RULES["R-05"].name);
const jWood = judge({ tags: wood.tags, risk_flags: wood.risk_flags, smell: wood.smell, soak: wood.soak });
check("泡发过久黑木耳 → discard / R-02", jWood.outcome === "discard" && jWood.ruleCode === "R-02");
const jApple = judge({ tags: apple.tags, risk_flags: apple.risk_flags, smell: apple.smell, soak: apple.soak });
check("磕碰褐变苹果 → trim_then_eat / R-04", jApple.outcome === "trim_then_eat" && jApple.ruleCode === "R-04");
check("判定返回仅 {outcome, ruleCode, ruleName}", Object.keys(jChoc).sort().join(",") === "outcome,ruleCode,ruleName");

check("危险一票否决：soak=是 优先于 smell 不确定", judge({ tags: [], risk_flags: [], smell: "不确定", soak: "是" }).outcome === "discard");
check("危险一票否决：long_soak 优先", judge({ tags: ["long_soak"], risk_flags: [], smell: "无", soak: "否" }).outcome === "discard");
check("危险一票否决：smell=有 → discard / R-02b", (() => { const r = judge({ tags: [], risk_flags: [], smell: "有", soak: "否" }); return r.outcome === "discard" && r.ruleCode === "R-02b"; })());
check("危险一票否决：mold_fuzzy → discard / R-02b", (() => { const r = judge({ tags: [], risk_flags: ["mold_fuzzy"], smell: "无", soak: "否" }); return r.outcome === "discard" && r.ruleCode === "R-02b"; })());
check("危险一票否决：仅 slimy → discard / R-01 通用高风险", (() => { const r = judge({ tags: ["slimy"], risk_flags: [], smell: "无", soak: "否" }); return r.outcome === "discard" && r.ruleCode === "R-01"; })());
check("气味不确定 → unknown / R-03", (() => { const r = judge({ tags: ["uniform_powder"], risk_flags: [], smell: "不确定", soak: "否" }); return r.outcome === "unknown" && r.ruleCode === "R-03"; })());
check("久泡不确定 → unknown / R-03", (() => { const r = judge({ tags: ["uniform_powder"], risk_flags: [], smell: "无", soak: "不确定" }); return r.outcome === "unknown" && r.ruleCode === "R-03"; })());
check("不确定优先于局部褐变（② 在 ③ 前）", judge({ tags: ["enzymatic_browning"], risk_flags: [], smell: "无", soak: "不确定" }).outcome === "unknown");
check("局部褐变同时有 uniform_powder → 先 trim_then_eat", judge({ tags: ["uniform_powder", "enzymatic_browning"], risk_flags: [], smell: "无", soak: "否" }).outcome === "trim_then_eat");
check("uniform_powder + other → unknown，不猜可以吃", judge({ tags: ["uniform_powder", "other"], risk_flags: [], smell: "无", soak: "否" }).outcome === "unknown");
check("空标签且气味/久泡正常 → unknown", judge({ tags: [], risk_flags: [], smell: "无", soak: "否" }).outcome === "unknown");
check("BYOK 自定义图默认 smell/soak=不确定：即使有 uniform_powder 也先出 unknown", judge({ tags: ["uniform_powder"], risk_flags: [], smell: "不确定", soak: "不确定" }).outcome === "unknown");
check("BYOK 人工确认气味/久泡后，uniform_powder 可判 can_eat", judge({ tags: ["uniform_powder"], risk_flags: [], smell: "无", soak: "否" }).outcome === "can_eat");

/* ---------- 3. discard 依据分支 ---------- */
const dBranch = discardBasis({ tags: ["long_soak", "slimy"], risk_flags: [], smell: "无", soak: "是" });
check("discard 依据：久泡/浸泡久 → R-02 木耳久泡原文", dBranch.code === "R-02" && dBranch.name === RESCUE_RULES["R-02"].name && /米酵菌酸/.test(dBranch.basis) && /「没有异味」不能作为安全依据/.test(dBranch.basis));
const dBranchB = discardBasis({ tags: [], risk_flags: ["mold_fuzzy"], smell: "无", soak: "否" });
check("discard 依据：霉斑/异味 → R-02b「霉斑与异味红线」独立文案", dBranchB.code === "R-02b" && dBranchB.name === "霉斑与异味红线" && /霉菌毒素/.test(dBranchB.basis));
const dBranchB2 = discardBasis({ tags: ["slimy"], risk_flags: [], smell: "有", soak: "否" });
check("discard 依据：smell=有 优先取 R-02b（不是通用文案）", dBranchB2.code === "R-02b");
const dBranchC = discardBasis({ tags: ["slimy"], risk_flags: [], smell: "无", soak: "否" });
check("discard 依据：其余（仅 slimy）→ R-01 通用高风险文案", dBranchC.code === "R-01" && dBranchC.name === RESCUE_RULES["R-01"].name && /高风险信号/.test(dBranchC.basis));

/* ---------- 4. 模型字段过滤 ---------- */
const filtered = filterModelObservation({
  observation: " 表面有局部白霜 ",
  tags: ["uniform_powder", "off_odor", "heat_stable_toxin_risk", "not_real"],
  risk_flags: ["mold_fuzzy", "fake_flag"],
  outcome: "can_eat",
  decision: "可以吃"
});
check("模型输出只保留合法标签 / risk_flags，禁用与编造标签被过滤",
  filtered.observation === "表面有局部白霜"
  && filtered.tags.join(",") === "uniform_powder"
  && filtered.risk_flags.join(",") === "mold_fuzzy"
  && !("outcome" in filtered) && !("decision" in filtered));

/* ---------- 5. 卡片文案与合规 ---------- */
const cardChoc = buildRescueCard({ ...jChoc, scenario: choc, observation: choc.observation, source: RESCUE_SOURCES.preset });
check("卡片包含大字 / 3 条行动 / 观察摘要 / 规则编号与名 / 依据 / 标语 / 底部两行小字",
  !!cardChoc.big && cardChoc.actions.length === 3 && cardChoc.observation === choc.observation
  && cardChoc.ruleCode === "R-05" && !!cardChoc.ruleName && !!cardChoc.basis
  && !!cardChoc.slogan && cardChoc.footerLines.length === 2);
const txt = buildRescueCardText(cardChoc);
check("复制文本包含规则与来源，且不含 Key/照片字段", /R-05/.test(txt) && /来源：/.test(txt) && !/apiKey|dataURL|sk-/.test(txt));
check("四种来源标注齐全", ["preset", "byokOk", "byokFail", "manual"].every(k => !!RESCUE_SOURCES[k]));

/* ---------- 6. BYOK 默认值与实测口径 ---------- */
check("BYOK 默认 Base URL / 模型 / 20s / 标题与示例",
  RESCUE_BYOK.defaultBaseUrl === "https://api.openai.com/v1"
  && RESCUE_BYOK.defaultModel === "gpt-4o-mini"
  && RESCUE_BYOK.timeoutMs === 20000
  && RESCUE_BYOK.title === "可选实验：自带 API Key 直连模型 · 因浏览器 CORS 或网络可能失败，失败可降级手动核对"
  && RESCUE_BYOK.examples.length === 3
  && RESCUE_BYOK.examples.some(e => e.url === "https://ark.cn-beijing.volces.com/api/v3")
  && RESCUE_BYOK.examples.some(e => e.url === "https://dashscope.aliyuncs.com/compatible-mode/v1")
  && RESCUE_BYOK.examples.some(e => e.url === "https://api.openai.com/v1"));
check("实测口径为待录入，不编数字", RESCUE_MEASURED.planned === "2 场 × 15 人" && RESCUE_MEASURED.status === "待录入");
check("公益边界声明固定且含非医疗声明", /公益/.test(RESCUE_BOUNDARY) && /不构成食品安全或医疗建议/.test(RESCUE_BOUNDARY));

/* ---------- 7. 独立存储与隔离 ---------- */
raw.clear(); writes.length = 0;
saveRescue({
  scenarioId: "white_chocolate",
  tags: ["uniform_powder"],
  risk_flags: [],
  smell: "无",
  soak: "否",
  source: "preset",
  byok: { baseUrl: "https://example.test/v1", model: "vision-x" },
  lastCard: { outcome: "can_eat", ruleCode: "R-05", ruleName: "均匀白霜 · 不是发霉" },
  apiKey: "sk-secret-should-not-store",
  photoDataUrl: "data:image/png;base64,SHOULD_NOT_STORE",
  image: "data:image/png;base64,SHOULD_NOT_STORE"
});
check("只写 qcr_rescue_v1 一个键", [...raw.keys()].join(",") === RESCUE_STORAGE_KEY && RESCUE_STORAGE_KEY === "qcr_rescue_v1" && writes.every(k => k === "qcr_rescue_v1"));
const storedRaw = raw.get("qcr_rescue_v1") || "";
check("持久化内容不含 API Key / 照片 dataURL", !/sk-secret|SHOULD_NOT_STORE|data:image|apiKey|photoDataUrl/.test(storedRaw));
const loaded = loadRescue();
check("读取恢复进度与非敏感 byok 配置", loaded.scenarioId === "white_chocolate" && loaded.tags.join(",") === "uniform_powder" && loaded.byok.baseUrl === "https://example.test/v1" && loaded.byok.model === "vision-x");
raw.set("qcr_rescue_v1", "{broken");
check("损坏 JSON 按默认态处理，不抛错", loadRescue().scenarioId === "white_chocolate" && loadRescue().tags.length === 0 && loadRescue().smell === "无");
clearRescue();
check("清除只删除 qcr_rescue_v1", !raw.has("qcr_rescue_v1"));
const clean = sanitizeRescueState({ scenarioId: "custom", apiKey: "x", photoDataUrl: "data:image/png;base64,y", byok: { baseUrl: "u", model: "m", apiKey: "z" } });
check("sanitize 丢弃 custom / Key / 照片，只保留白名单", clean.scenarioId === "custom" && !("apiKey" in clean) && !("photoDataUrl" in clean) && !("apiKey" in clean.byok));

const gameSrc = fs.readFileSync(path.resolve("src/game/rescue.js"), "utf8");
check("rescue.js 不引用既有业务存储/会话/课堂模块与键", !/qcr_foodclass_v1|qcr_foodclass_run_v1|qcr_familycard_v1|qcr_familycard_run_v1|qcr_save_v3|qcr_history|qcr_trial_done/.test(gameSrc.replace(/\/\*[\s\S]*?\*\//g, ""))
  && !/from\s+["'][^"']*(foodclass|family|session|trial|progress)/.test(gameSrc)
  && !/loadStore|saveStore|loadRun|saveRun|clearRun|upsertRecord|LocalAdapter/.test(gameSrc.replace(/\/\*[\s\S]*?\*\//g, "")));

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
