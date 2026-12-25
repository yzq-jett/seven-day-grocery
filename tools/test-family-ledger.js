/* v4.23.3 家庭卡 / 账本最小测试（npm run test:family-ledger）
   覆盖：FM1- 回执与校验 / 与 FC1- 隔离 / 按 rid 去重 / 参与计数 /
        账本 X/Y/Z 只计误扔好货 / 空态·无判断·读取失败·旧记录兼容。 */
const raw = new Map();
globalThis.localStorage = {
  getItem: k => raw.has(k) ? raw.get(k) : null,
  setItem: (k, v) => { raw.set(k, String(v)); },
  removeItem: k => { raw.delete(k); },
  clear: () => { raw.clear(); },
  key: i => [...raw.keys()][i] ?? null,
  get length(){ return raw.size; }
};

const { FAMILY, FAMILY_QUESTIONS, FAMILY_CARD } = await import("../src/data/family.js");
const family = await import("../src/game/family.js");
const ledger = await import("../src/game/ledger.js");
const { setS } = await import("../src/game/state.js");
const { FC } = await import("../src/data/foodclass.js");

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ---------- 1. 家庭卡答案与 FM1- 回执 ---------- */
const answers = {};
FAMILY_QUESTIONS.forEach(q => { answers[q.itemId] = [q.basis, q.action]; });
check("家庭卡：3 景答案完整", Object.keys(answers).length === 3 && family.answersComplete(answers));
check("家庭卡 v4.29：每景有背面记忆句与 A5 版式文案字段",
  FAMILY_QUESTIONS.every(q => typeof q.memory === "string" && q.memory.trim().length >= 10)
  && FAMILY_CARD.previewHeadLeft && FAMILY_CARD.stampLanding && FAMILY_CARD.stampFront
  && FAMILY_CARD.memoryTitle && FAMILY_CARD.previewFoot && Array.isArray(FAMILY_CARD.howto) && FAMILY_CARD.howto.length === 3);
const made = family.createReceipt(answers);
check("家庭卡：生成 FM1- 回执并解析成功",
  !!made && made.code.startsWith("FM1-") && family.parseReceipt(made.code).ok
  && family.parseReceipt(made.code).payload.rid === made.rid);
const fcLike = FC.receiptPrefix + "AAAA";
check("家庭卡：拒绝 FC1- 课堂回执", family.parseReceipt(fcLike).ok === false && /课堂回执/.test(family.parseReceipt(fcLike).reason));
check("家庭卡：非法选项码被拒绝", !family.validPair(["smell", "not-action"]) && family.parseReceipt(made.code.slice(0, 10)).ok === false);
check("家庭卡：只读 rid 去重存储，不保存答案",
  (() => {
    const st = family.defaultStore();
    const a = family.importReceipts(made.code + "\n" + made.code, st);
    return a.added === 1 && a.duplicate === 1 && a.store.rids.length === 1
      && !Object.prototype.hasOwnProperty.call(a.store, "answers")
      && family.counts(a.store).online === 1 && family.counts(a.store).total === null;
  })());
const st2 = family.normalizeStore({ v:1, rids:[made.rid], paperCount:3 });
check("家庭卡：纸质卡计数与合计", family.counts(st2).paper === 3 && family.counts(st2).total === 4);
check("家庭卡：批量超上限只处理前 200 条", (() => {
  const lines = Array.from({ length: 205 }, (_, i) => {
    const rid = "fm" + String(i).padStart(10, "0");
    return family.buildReceipt(rid, answers);
  }).join("\n");
  const r = family.importReceipts(lines, family.defaultStore());
  return r.added === 200 && r.invalid.some(x => /200/.test(x.reason));
})());

/* ---------- 2. 草稿 / 旧存档兼容 ---------- */
family.clearRun();
check("家庭卡：无草稿返回 null", family.loadRun() === null);
const draft = family.newDraftRun();
draft.answers = { peanut1: ["mold", "discard"] };
check("家庭卡：保存并读取草稿", family.saveRun(draft) && family.loadRun().answers.peanut1[0] === "mold");
raw.set(FAMILY.runKey, "{bad json");
check("家庭卡：损坏草稿不抛错按无草稿处理", family.loadRun() === null);
raw.set(FAMILY.runKey, JSON.stringify({ v:1, stage:"submitted", receipt:"FM1-bad" }));
check("家庭卡：旧/损坏已提交记录按无草稿处理", family.loadRun() === null);
family.saveStore({ v:1, rids:[made.rid], paperCount:2 });
check("家庭卡：存储键独立于正式存档与课堂", raw.has(FAMILY.storeKey) && !raw.has("qcr_save_v3") && !raw.has("qcr_foodclass_v1"));

/* ---------- 3. 账本 X/Y/Z 口径 ---------- */
const l1 = ledger.ledgerFromLogs([
  { action: "discard", waste: true },
  { action: "discard", waste: false },
  { action: "ret", waste: false },
  { action: "sell", waste: false },
  { action: "discard", waste: true }
]);
check("账本：X 只计误扔好货（discard 且 waste=true）",
  l1.X === 2 && l1.Y === 1 && l1.Z === 2.5 && l1.legacy === false,
  `X=${l1.X} Y=${l1.Y} Z=${l1.Z}`);
const l0 = ledger.ledgerFromLogs([]);
check("账本：空日志 X/Y/Z=0", l0.X === 0 && l0.Y === 0 && l0.Z === 0 && l0.legacy === false);
const oldLog = ledger.ledgerFromLogs([{ id: "磕碰苹果" }]);
check("账本：旧日志缺 action/waste 只标记 legacy，不猜测补算",
  oldLog.X === 0 && oldLog.legacy === true);
check("账本：0.5 kg/份 与 2.5 kg CO₂e/kg 口径来自 impact 假设",
  ledger.IMPACT_ASSUMPTIONS.weightKgPerPortion === 0.5 && ledger.IMPACT_ASSUMPTIONS.carbonKgPerKg === 2.5);

/* ---------- 4. ledgerData 读取顺序与状态 ---------- */
raw.clear(); setS(null);
check("账本：无对局无记录为空态", ledger.ledgerData().state === "empty");
setS({ day: 3, screen: "game", log: [{ action: "discard", waste: true }] });
const active = ledger.ledgerData();
check("账本：内存当前对局优先，进行中状态", active.state === "active" && active.X === 1 && /第 3 天/.test(active.statusLabel));
setS({ day: 7, screen: "ending", over: true, log: [{ action: "discard", waste: true }, { action: "discard", waste: true }] });
check("账本：已结束对局标 ended", ledger.ledgerData().state === "ended" && ledger.ledgerData().X === 2);
setS({ day: 1, screen: "game", log: [] });
check("账本：已开局但无判断 → startedEmpty", ledger.ledgerData().state === "startedEmpty");
setS(null);
raw.set("qcr_save_v3", JSON.stringify({ day: 2, screen: "game", log: [{ action: "discard", waste: true }] }));
check("账本：读取 qcr_save_v3 存档日志", ledger.ledgerData().state === "active" && ledger.ledgerData().X === 1);
raw.clear();
raw.set("qcr_save_v3", "{not json");
check("账本：存档 JSON 损坏返回 error，不清空原记录",
  ledger.ledgerData().state === "error" && raw.get("qcr_save_v3") === "{not json");
raw.clear();
raw.set("qcr_history", JSON.stringify([{ day: 7, log: [{ action: "discard", waste: true }, { action: "discard", waste: true }] }]));
const recent = ledger.ledgerData();
check("账本：无当前局时回退最近一局历史", recent.state === "recent" && recent.recent === true && recent.X === 2);

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
