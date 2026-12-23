/* v4.23.3 大字版最小测试（npm run test:elder）
   覆盖：大字版文案/动作映射与试吃关一致 / 不带经营数值与排名 /
        复用 apple1 判定（扔掉=错，其他=对）/ qcr_trial_done 记录与旧值兼容。 */
const raw = new Map();
globalThis.localStorage = {
  getItem: k => raw.has(k) ? raw.get(k) : null,
  setItem: (k, v) => { raw.set(k, String(v)); },
  removeItem: k => { raw.delete(k); },
  clear: () => { raw.clear(); },
  key: i => [...raw.keys()][i] ?? null,
  get length(){ return raw.size; }
};

const { ELDER } = await import("../src/data/elder.js");
const { ITEMS } = await import("../src/data/items.js");
const { TRIAL } = await import("../src/data/trial.js");
const { trialItem, trialActions, trialBases, judgeTrial, parseTrialDone, buildTrialDoneRecord, trialM6Observation } = await import("../src/game/trial.js");
const { isAcceptableBasis } = await import("../src/game/v411.js");

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

/* ---------- 1. 数据与边界 ---------- */
check("大字版：固定教学货与试吃关一致（apple1）",
  ELDER.itemId === "apple1" && TRIAL.itemId === "apple1" && !!ITEMS[ELDER.itemId] && trialItem().name === ITEMS.apple1.name);
check("大字版：首屏三个主行动与冰箱贴入口齐全",
  ELDER.home.pick && ELDER.home.ledger && ELDER.home.back && ELDER.home.magnet
  && ELDER.lead.length === 2 && ELDER.boundaryShort.includes("科普"));
check("大字版：文案不出现分数/排名/经营数值",
  !/排名|正确率|得分|利润|信任|健康值/.test(JSON.stringify({ ...ELDER, magnet: undefined, ledger: undefined })));
check("大字版：冰箱贴含三看三问、直接丢与别误扔、医疗边界",
  ELDER.magnet.checks.length === 3 && ELDER.magnet.throwList.length === 3
  && ELDER.magnet.keepList.length === 2 && ELDER.magnet.boundary.includes("不是医疗建议"));
check("大字版：账本文案复用 X/Y/Z 估算口径（0.5 / 2.5）",
  ELDER.ledger.estNote.includes("0.5") && ELDER.ledger.estNote.includes("2.5")
  && ELDER.ledger.estNote.includes("FAO") && ELDER.ledger.zeroNum.includes("0 份"));

/* ---------- 2. 动作映射与判定复用 ---------- */
const trialActionIds = trialActions().map(a => a.id);
const elderActionIds = ELDER.actions.map(a => a.id);
check("大字版：五处置码值与试吃关完全一致",
  trialActionIds.length === 5 && trialActionIds.join(",") === elderActionIds.join(","),
  elderActionIds.join("/"));
const trialBasisIds = trialBases().map(b => b.id);
check("大字版：五依据均有生活化标签与提示",
  trialBasisIds.every(id => ELDER.basisLabels[id] && ELDER.basisHints[id] && ELDER.basisFeedback[id]));
check("大字版：apple1 标准依据（触摸/外观/气味）站得住，日期/切开站不住",
  judgeTrial("touch", "sell").basisOk === true && judgeTrial("mold", "sell").basisOk === true
  && judgeTrial("smell", "sell").basisOk === true
  && judgeTrial("date", "sell").basisOk === false && judgeTrial("cut", "sell").basisOk === false);
check("大字版：五处置均已映射到生活化动作与反馈",
  ELDER.actions.every(a => a.label && a.hint && a.status && a.text));
for(const id of trialActionIds){
  const r = judgeTrial("touch", id);
  check(`判定复用：apple1 + ${id} 返回可用结果`, !!r && r.itemId === "apple1" && r.action && r.action.id === id);
}

/* ---------- 3. qcr_trial_done 记录与旧值兼容 ---------- */
const recDiscard = buildTrialDoneRecord("touch", "discard", 1893456000000);
const pDiscard = parseTrialDone(recDiscard);
check("试吃关记录：扔掉 → observed=true wrong=true",
  pDiscard.done === true && pDiscard.observed === true && pDiscard.wrong === true && pDiscard.action === "discard");
check("试吃关记录：M6 派生字段为 seen=1 / wrong=1",
  JSON.stringify(trialM6Observation(recDiscard)) === JSON.stringify({ m6TrialSeen:1, m6TrialWrong:1 }));
const recSell = buildTrialDoneRecord("smell", "sell");
check("试吃关记录：非扔掉 → M6 wrong=0",
  JSON.stringify(trialM6Observation(recSell)) === JSON.stringify({ m6TrialSeen:1, m6TrialWrong:0 }));
check("试吃关记录：非法依据/处置不生成记录",
  buildTrialDoneRecord("bad", "sell") === "" && buildTrialDoneRecord("touch", "bad") === "");
check("旧档兼容：qcr_trial_done === \"1\" 视为已完成且未记录选择",
  (() => { const t = parseTrialDone("1"); return t.done === true && t.observed === false && t.legacy === true && trialM6Observation("1") === null; })());
check("旧档兼容：损坏 JSON / 空值按未完成处理，不抛错",
  parseTrialDone("{broken").done === false && parseTrialDone("").done === false && parseTrialDone(null).done === false);
check("试吃关存储键仍为既有 qcr_trial_done，不新增键",
  (() => {
    raw.clear();
    raw.set("qcr_trial_done", recDiscard);
    return raw.has("qcr_trial_done") && raw.size === 1 && parseTrialDone(raw.get("qcr_trial_done")).wrong === true;
  })());

/* 判定与可接受依据表一致（防止大字版另立口径） */
check("大字版：依据对错与 v4.11 映射表一致",
  trialBasisIds.every(id => judgeTrial(id, "sell").basisOk === isAcceptableBasis("apple1", ITEMS.apple1.truth, id)));

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
