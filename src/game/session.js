import { ACHIEVEMENTS } from "../data/achievements.js";
import { SEASONS, SUPPLIERS } from "../data/copy.js";
import { DAY_SIZES, POOL } from "../data/days.js";
import { ENDINGS } from "../data/endings.js";
import { ITEMS } from "../data/items.js";
import { SPEECH } from "../data/sources.js";
import { sfxBad, sfxChop, sfxPage, sfxPaper, sfxResult, sfxRing, sfxSell, sfxTap, sfxTest, sfxTrash, sfxUnbox, sfxWrong } from "../services/sound.js";
import { STORAGE_VERSION, getRaw, setRaw, removeKey, migrate } from "../services/storage.js";
import { hooks } from "./hooks.js";
import { checkAchievements } from "./achievements.js";
import { ending } from "./ending.js";
import { calcIntelCost, calcSellPrice, pickSupplier, risk, seasonAdjust, supplierLieProb } from "./pricing.js";
import { AI_INTEL_MAX_PER_RUN, aiIntelVerdict } from "./ai-intel.js";
import { aiIntelEnabled } from "./ai-intel-settings.js";
import { unlockDossier } from "./progress.js";
import { buildNotice } from "./notes.js";
import { rnd, say, seedRng, shuffle } from "./random.js";
import { dateKey, dailySeed, hashStr } from "./seed.js";
import { actionLabel, clampStats, degrade, overnightDirection } from "./rules.js";
import { triggerSeasonEvent } from "./season.js";
import { effectiveTrust, recordSupplierAsk, recordSupplierReturn } from "./suppliers.js";
import { S, setS } from "./state.js";
import { seasonForSeed } from "./share.js";
import { V410 } from "./v410.js";
import { BASIS_IDS, basisLabel, isAcceptableBasis } from "./v411.js";

function buildDays(seasonKey, seed){
  seedRng(seed == null ? null : hashStr(seed + ":goods"));
  const src = (POOL[seasonKey] || POOL.autumn).concat(POOL.any);
  const used = new Set(), days = [];
  DAY_SIZES.forEach((n, d) => {
    const picks = d === 0 ? ["apple1","flour1"] : [];
    picks.forEach(id => used.add(id));
    while(picks.length < n){
      let cand = src.filter(id => !used.has(id) && picks.indexOf(id) < 0);
      if(!cand.length) cand = src.filter(id => picks.indexOf(id) < 0);
      if(!cand.length) cand = src.slice();
      const id = cand[Math.floor(rnd() * cand.length)];
      picks.push(id); used.add(id);
    }
    days.push(picks);
  });
  return days;
}

function newGame(season, opts){
  const o = opts || {};
  const mode = o.mode === "daily" ? "daily" : o.mode === "lesson" ? "lesson" : "free";
  const key = mode === "daily" ? (o.dateKey || dateKey()) : null;
  const seed = mode === "daily" ? (o.seed || dailySeed(key)) : mode === "lesson" ? (o.seed || "foodclass-2026-16") : null;
  /* 每日一局的季节也由日期种子决定：换设备、换浏览器，同一天拿到的是同一批货 */
  const dailySeason = mode === "daily" ? seasonForSeed(seed) : null;
  setS({
    screen:"game", phase:"morning", day:1, queue:[], qi:0, days:[],
    mode, seed, dateKey:key,
    runId:"r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    season: mode === "lesson" ? "autumn" : (SEASONS[dailySeason] ? dailySeason : (SEASONS[season] ? season : "autumn")),
    fromShare:!!o.fromShare,
    H:70, P:50, T:60,
    pending:[], carried:[],
    intel:{}, outcome:null, morningFx:[], night:null,
    flourAction:null, flourIdentified:false,
    journal:[], over:null,
    log:[],
    stats:{ intel:0, wasteSafe:0, accidents:0, kept:0 },
    ledger:{ sold:0, dumped:0, intelSpent:0 },
    mistakes:[], identified:[], dailyLimit:0, testedToday:0, aiIntelUsed:0, inspected:false,
    lethalHit:false, lethalInfo:null,
    seasonEvents:[],
    lethalManualSeen:false, lethalDiscardedThisRun:false, regularCalls:0,
    supplier:null, priceMod:1, priceHistory:[], inspected:false,
    notice:null, dailySaved:false,
    basisPick:null
  });
  S.days = buildDays(S.season, seed);
  startDay();
  S.phase = "day";   // 第一天跳过清晨页，开张即进货
}

function startDay(){
  /* 每日一局：当天的货况、供货商、菜价、季节事件都按 seed+day 重播，
     刷新页面不会换题，别人同一天进来看到的是同一批货。 */
  sfxUnbox();
  if((S.mode === "daily" || S.mode === "lesson") && S.seed != null) seedRng(hashStr(S.seed + ":day" + S.day));
  // 隔夜腐坏：存货降级一档，并记录次日只展示的方向
  S.carried = S.carried.map(c => {
    const before = c.truth;
    const after = degrade(before);
    return { id:c.id, truth:after, overnightDir:overnightDirection(before, after) };
  });
  const today = shuffle(S.days[S.day-1].map(id => ({ id, truth:seasonAdjust(id, ITEMS[id].truth) })));
  if(S.day === 1){
    const i = today.findIndex(x => x.id === "apple1");
    if(i > 0){ const a = today.splice(i, 1)[0]; today.unshift(a); }
  }
  S.queue = S.carried.map(c => ({ id:c.id, truth:c.truth, carried:true, overnightDir:c.overnightDir })).concat(today);
  S.carried = [];
  S.qi = 0; S.outcome = null; S.basisPick = null;
  S.dailyLimit = 0; /* v4.28：第 6 天 5 件货也一天处理完，不再拆两批 */
  S.testedToday = 0;
  /* v4.1 今日小报：每天一张便条，指向当天的某一件货，但不点破状态 */
  S.notice = buildNotice(S.queue);
  // 晨间结算
  S.morningFx = [];
  // ---- 季节专属事件 ----
  const seasonEvents = triggerSeasonEvent(S, today);
  seasonEvents.forEach(e => S.morningFx.push({ h:0, t:0, p:0, seasonEv:true, text:e.text }));

  // ---- 熟客系统：信任 ≥75 时，30% 概率有熟客给线索 ----
  if(S.T >= 75 && rnd() < 0.30){
    const callers = ["楼下张阿姨","退休的老李","开水果摊的王姐","每周来两次的那对老夫妻"];
    const caller = callers[Math.floor(rnd()*callers.length)];
    const targetIdx = Math.floor(rnd()*today.length);
    const it = today[targetIdx];
    const item = ITEMS[it.id];
    // 60% 概率说真话
    const truthful = rnd() < 0.60;
    const truthNow = item.truth;
    let hint;
    if(truthNow === "safe"){
      hint = truthful ? `${caller}路过：「${item.name}我上周也买过，没事」` : `${caller}路过：「${item.name}这次看着不太对，你小心点」`;
    } else if(truthNow === "lethal"){
      hint = truthful ? `${caller}犹豫了下：「${item.name}我之前听人说过……不对」` : `${caller}笑着说：「${item.name}放心，我家常吃」`;
    } else if(truthNow === "microbe"){
      hint = truthful ? `${caller}：「${item.name}放太久了吧？还是煮熟点」` : `${caller}：「${item.name}新鲜得很，生吃都没事」`;
    } else if(truthNow === "toxin"){
      hint = truthful ? `${caller}压低声音：「${item.name}别乱卖，有风险」` : `${caller}：「${item.name}我家天天用，放心」`;
    } else {
      hint = truthful ? `${caller}：「${item.name}今天不吃的话，赶紧扔」` : `${caller}：「${item.name}放两天也没事」`;
    }
    // 把线索挂到货品上，也加到 morningFx 让玩家知道熟客来了
    it.regularHint = hint;
    S.morningFx.push({ h:0, t:0, p:0, regularEv:true, text:hint });
    S.regularCalls = (S.regularCalls || 0) + 1;
  }
  const due = S.pending.filter(e => e.due <= S.day);
  S.pending = S.pending.filter(e => e.due > S.day);
  due.forEach(e => {
    const h = Number(e.h) || 0, t = Number(e.t) || 0;
    S.H += h; S.T += t;
    // 旧存档里的延迟事件可能没有 text，补一句兜底，避免清晨页出现 undefined
    S.morningFx.push({ h, t, text:e.text || "那份货出了事，找上门来了" });
    if(h < 0) S.stats.accidents++;
  });
  S.ledger = { sold:0, dumped:0, intelSpent:0 };

  // ---- 每天选供货商 ----
  S.supplier = pickSupplier();
  /* 课堂模式：不读取正式存档里的供货商履约罚分，保证同班同一局面 */
  if(S.mode === "lesson"){
    const baseSup = SUPPLIERS.find(x => x.id === S.supplier.id);
    if(baseSup) S.supplier.trust = baseSup.trust;
  }

  // ---- 每天价格浮动 0.85 ~ 1.15 ----
  S.priceMod = 0.85 + rnd() * 0.3;
  const priceDisplay = Math.round(S.priceMod * 100);
  S.morningFx.push({ h:0, t:0, p:0, priceEv:true,
    text:`今日菜价 × ${priceDisplay}%${S.priceMod > 1.05 ? "（街坊舍得花钱）" : S.priceMod < 0.95 ? "（今天卖不上价）" : ""}` });
  /* v4.1 行情面板：逐日留下菜价，用来画 sparkline 与「今日涨跌」 */
  S.priceHistory = (Array.isArray(S.priceHistory) ? S.priceHistory : []).filter(x => x && x.day !== S.day);
  S.priceHistory.push({ day:S.day, mod:S.priceMod });
  S.priceHistory.sort((a, b) => a.day - b.day);

  // ---- 信任展示供货商信誉 ----
  const sup = SUPPLIERS.find(x => x.id === (S.supplier && S.supplier.id)) || S.supplier;
  const supLine = (sup.lines && sup.lines.length) ? sup.lines[Math.floor(rnd() * sup.lines.length)] : "";
  S.morningFx.push({ h:0, t:0, p:0, supplierEv:true,
    text: supLine ? `${sup.name}把货卸在门口：「${supLine}」` : `今天送货的是${sup.name}——${sup.desc}` });

  // ---- 抽检机制替换：信任 < 50 时每天 5% 概率被查 ----
  if(S.T < 50 && rnd() < 0.05){
    S.inspected = true;
    /* 清晨抽检时当天还没开始卖货，S.queue 上也没有 action；
       读取上一日已结算的错误售出记录：优先 S.mistakes（resolve 只记错误售出），
       旧存档缺 mistakes 时回退到 S.log 用同一套判定，不新增随机数调用。 */
    const prevDay = S.day - 1;
    const isBadSoldLog = x => x && (x.action === "sell" || x.action === "process") && (
      (x.truth === "microbe" && x.action === "sell") ||
      ((x.truth === "toxin" || x.truth === "lethal") && (x.action === "sell" || x.action === "process")) ||
      (x.truth === "borderline" && x.action === "sell")
    );
    const mistakes = Array.isArray(S.mistakes) ? S.mistakes : [];
    const logs = Array.isArray(S.log) ? S.log : [];
    const badSoldToday = mistakes.some(m => m && m.day === prevDay)
      || logs.some(x => x && x.day === prevDay && isBadSoldLog(x));
    if(badSoldToday){
      S.T = Math.max(0, S.T - 15);
      S.morningFx.push({ h:0, t:-15, p:0, inspectEv:true,
        text:"市场监管例行抽检——刚好抽到你今天刚卖出去的那份有问题的货。直接封店。" });
      S.lethalHit = false; S.over = { kind:"inspect_close", grade:"F", title:"被查封" };
    } else {
      // 没抓到现行 → 罚款+警告，信任掉
      S.P -= 15; S.T -= 8;
      S.morningFx.push({ h:0, t:-8, p:-15, inspectEv:true,
        text:"市场监管例行抽检，虽然没抓到现行，但街坊已经不太敢来了。罚款 15，信任 -8。" });
    }
    S.journal.push("第" + S.day + "天 · 被监管抽检");
  }
  clampStats();
  S.phase = "morning";
  checkFail();
}

function pend(delay, h, t, text){
  // text 兜底：部分货品没有 hurt 文案，旧存档也可能缺字段
  S.pending.push({ due:S.day + delay, h, t, text:text || "那份货出了事，找上门来了" });
}
function cur(){ return S.queue[S.qi]; }
function curItem(){ return ITEMS[cur().id]; }
function intelKey(){ return S.day + "_" + S.qi; }
function getIntel(){
  const k = intelKey();
  if(!S.intel[k]) S.intel[k] = { test:null, ask:null, manual:null, ai:null, last:null };
  return S.intel[k];
}

function checkFail(){
  if(S.H <= 0) S.over = "health";
  else if(S.P <= 0) S.over = "profit";
  else if(S.T <= 0) S.over = "trust";
  if(S.over) S.screen = "ending";
}

function buyInfo(kind){
  const it = curItem(), st = getIntel();
  if(S.mode === "lesson" && kind === "ai"){ sfxBad(); return; }
  if((S.mode === "daily" || S.mode === "lesson") && S.seed != null) seedRng(hashStr(S.seed + ":i" + S.day + ":" + S.qi));

  if(kind === "test"){
    if(st.test){ st.last = "test"; sfxTap(); save(); return; }
    if(st.testing) return;
    if(S.testedToday >= 1){ sfxBad(); return; }
    if(S.P < 10){ sfxBad(); return; }
    S.P = Math.max(1, S.P - 10); S.ledger.intelSpent += 10; S.stats.intel++; S.testedToday++;
    st.testing = true; st.last = null;
    const key = intelKey(), truthNow = cur().truth, itNow = it, isFlour = cur().id === "flour1";
    sfxTest(); clampStats(); checkFail(); save();
    setTimeout(() => {
      if(!S || S.screen === "ending") return;
      const st2 = S.intel[key];
      if(!st2 || !st2.testing) return;
      st2.testing = false;
      st2.test = { truth:truthNow, text:itNow.reason };
      st2.last = "test";
      if(isFlour) S.flourIdentified = true;
      if(!S.identified.some(x => x.name === itNow.name)){
        S.identified.push({ name:itNow.name, agent:itNow.agent, source:itNow.source });
        // lethalMet：第一次识别到致命货时触发
        if(S.mode !== "lesson" && truthNow === "lethal"){
          const got = checkAchievements("lethalMet", { name:itNow.name });
          if(got && got.length) hooks.toast(got);
        }
      }
      if(S.mode !== "lesson") unlockDossier(itNow);
      sfxResult(); save(); hooks.route();
      hooks.shake(".intel-item", "t" + key);
      // intelDone：任何送检完成都触发（first_test 成就）
      if(S.mode !== "lesson"){
        const newIntel = checkAchievements("intelDone", S);
        if(newIntel && newIntel.length) hooks.toast(newIntel);
      }
    }, 1250);
    return;
  }
  else if(kind === "ask"){
    if(st.ask){ st.last = "ask"; sfxTap(); save(); return; }
    let text = "", lied = false;
    if(it.supplier == null){
      text = "自家经手的东西，问不着别人。";
    }else if(S.day >= 7){
      text = "供货商的电话停机了。你盯着屏幕看了十秒钟，没再拨第四遍。";
    }else if(cur().truth !== "safe" && it.lie && rnd() < supplierLieProb(S.supplier)){
      text = it.lie; lied = true;
    }else{
      text = it.supplier;
    }
    /* v4.1 供货商档案：把每一次问答记进履约历史（课堂不写正式档案） */
    if(S.mode !== "lesson") recordSupplierAsk(S.supplier && S.supplier.id, lied);
    st.ask = { text, lied, supplier:S.supplier && S.supplier.name };
    st.last = "ask"; S.stats.intel++;
    sfxRing();
  }
  else if(kind === "manual"){
    if(st.manual){ st.last = "manual"; sfxTap(); save(); return; }
    st.manual = { opts: it.manual.slice().sort(() => rnd() - .5) };
    // 致命档伏笔：如果手册选项带 ⚠，记录玩家见过
    if(it.manual.some(m => m.indexOf("⚠") >= 0)) S.lethalManualSeen = true;
    st.last = "manual"; S.stats.intel++;
    sfxPaper();
  }
  else if(kind === "ai"){
    /* v4.7 AI 情报第 4 渠道：默认关闭时直接返回，不扣钱、不产生任何请求 */
    if(!aiIntelEnabled()){ sfxBad(); return; }
    if(st.ai){ st.last = "ai"; sfxTap(); save(); return; }
    const cost = calcIntelCost();
    if((S.aiIntelUsed || 0) >= AI_INTEL_MAX_PER_RUN || S.P < cost){ sfxBad(); return; }
    S.P -= cost;
    S.ledger.intelSpent += cost;
    S.stats.intel++;
    S.aiIntelUsed = (S.aiIntelUsed || 0) + 1;
    const verdict = aiIntelVerdict(cur().truth);
    st.ai = {
      range:verdict.range, low:verdict.low, high:verdict.high,
      risk:verdict.risk, hint:verdict.hint,
      confidence:verdict.confidence,
      wrong:verdict.wrong,
      cost, day:S.day, item:cur().id
    };
    st.last = "ai";
    sfxTap();
  }

  clampStats(); checkFail(); save();
}

function resolve(action, basisArg){
  const c = cur(), it = curItem(), truth = c.truth;
  if((S.mode === "daily" || S.mode === "lesson") && S.seed != null) seedRng(hashStr(S.seed + ":q" + S.day + ":" + S.qi));
  /* v4.11 证据链：依据与处置分开记，依据不参与 P/H/T 与事故判定 */
  const rawBasis = basisArg != null ? basisArg : S.basisPick;
  const basis = BASIS_IDS.includes(rawBasis) ? rawBasis : null;
  const basisCorrect = basis ? isAcceptableBasis(c.id, truth, basis) : null;
  const fx = []; let text = "";
  const add = (k, v, d) => fx.push({ k, v, d: !!d });

  if(action === "sell"){
    const price = calcSellPrice();
    S.P += price; add("P", price); S.ledger.sold++;
    if(truth === "safe"){ S.T += 3; add("T", +3); text = say(SPEECH.safe, it); }
    else if(truth === "borderline"){
      if(rnd() < Math.min(0.7, 0.3 * risk())){ const d = 1 + Math.floor(rnd()*2); pend(d, -8, -5, it.hurt || "卖出去的货出了问题"); add("H", -8, 1); add("T", -5, 1); text = say(SPEECH.borderlineBad, it); }
      else text = say(SPEECH.borderlineOk, it);
    }
    else if(truth === "microbe"){ pend(1, -12, -8, it.hurt); add("H", -12, 1); add("T", -8, 1); text = say(SPEECH.microbe, it); }
    else if(truth === "lethal"){
      S.lethalHit = true; S.lethalInfo = { name:it.name, agent:it.agent };
      pend(1, -100, -20, it.hurt || "这一份，本不该卖"); add("H", -100, 1); add("T", -20, 1);
      text = say(SPEECH.lethalSell, it); sfxWrong();
    }
    else { pend(2 + Math.floor(rnd()*2), -20, -10, it.hurt); add("H", -20, 1); add("T", -10, 1); text = say(SPEECH.toxin, it); }
    sfxSell();
  }
  else if(action === "process"){
    S.P += 6; add("P", +6); S.ledger.sold++;
    if(truth === "safe") text = say(SPEECH.processSafe, it);
    else if(truth === "borderline"){
      if(rnd() < 0.3){ S.H -= 3; add("H", -3); text = "加工时尝了一口，半夜胃里不太舒服。"; }
      else text = "加工后当天就卖完了，没出事。";
    }
    else if(truth === "microbe"){ text = say(SPEECH.processMicrobe, it); }
    else if(truth === "lethal"){
      S.lethalHit = true; S.lethalInfo = { name:it.name, agent:it.agent };
      pend(1, -100, 0, it.hurt || "这一份，本不该加工"); add("H", -100, 1);
      text = say(SPEECH.lethalProcess, it); sfxWrong();
    }
    else { pend(1 + Math.floor(rnd()*2), -15, 0, it.hurt); add("H", -15, 1); text = say(SPEECH.processToxin, it); }
    sfxChop();
  }
  else if(action === "discard"){
    S.P -= 8; add("P", -8); S.ledger.dumped++;
    if(truth === "safe"){ S.T -= 4; add("T", -4); S.stats.wasteSafe++; text = say(SPEECH.discardSafe, it); sfxWrong(); }
    else if(truth === "borderline"){ text = "扔了一份也许还能吃的货。稳妥，但成本是真的。"; sfxTrash(); }
    else { text = say(SPEECH.discardRight, it); sfxTrash(); }
  }
  else if(action === "ret"){
    S.P -= V410.RETURN_COST; add("P", -V410.RETURN_COST); S.ledger.dumped++;
    let trustNote = "";
    if(S.supplier && S.supplier.id){
      const before = S.supplier.trust;
      if(S.mode === "lesson"){
        S.supplier = Object.assign({}, S.supplier, { trust:Math.max(0, before - V410.RETURN_TRUST_PENALTY) });
      }else{
        recordSupplierReturn(S.supplier.id);
        S.supplier = Object.assign({}, S.supplier, { trust:effectiveTrust(S.supplier) });
      }
      trustNote = `供货商信誉 ${before} → ${S.supplier.trust}`;
    }
    text = say(SPEECH.ret, it) + (trustNote ? `（${trustNote}）` : "");
    sfxTap();
  }
  else if(action === "keep"){
    if(S.day >= 7) return;
    S.carried.push({ id:c.id, truth:truth }); S.stats.kept++;
    text = say(SPEECH.keep, it);
    sfxTap();
  }

  if(c.id === "flour1"){
    S.flourAction = action;
    if(action === "discard" || action === "ret") S.flourIdentified = true;
  }
  /* v4.17：只记错误售出——微生物型「加工出售」是正确处理，不算放出去的坏货；临界货卖出同样算错售 */
  const soldMistake = (action === "sell" || action === "process") && (
    (truth === "microbe" && action === "sell") ||
    ((truth === "toxin" || truth === "lethal") && (action === "sell" || action === "process")) ||
    (truth === "borderline" && action === "sell")
  );
  if(soldMistake){
    S.mistakes.push({ day:S.day, name:it.name, truth:truth, action:action });
  }
  S.journal.push("第" + S.day + "天 · " + it.name + "：" + actionLabel(action));
  clampStats();

  // --- 成就触发：扔了致命档（悬崖勒马） ---
  if(action === "discard" && truth === "lethal"){
    // 致命档伏笔联动：玩家翻手册见过 ⚠ 并且这次没卖
    if(S.lethalManualSeen) S.lethalDiscardedThisRun = true;
    if(S.mode !== "lesson"){
      const got = checkAchievements("lethalDiscard", { name:it.name });
      if(got && got.length) hooks.toast(got);
    }
  }

  const entry = logDecision(action, truth, it, fx, text, { basis, basisCorrect });
  S.outcome = {
    fx, text, basis: it.reason,
    pickBasis: basis, pickBasisLabel: basis ? basisLabel(basis) : null,
    basisCorrect, guessedRight: !!(entry && entry.guessedRight)
  };
  S.basisPick = null;
  S.lastDelta = {};
  fx.filter(f => !f.d).forEach(f => { S.lastDelta[f.k] = (S.lastDelta[f.k] || 0) + f.v; });
  checkFail();
  save();
}

function logDecision(action, truth, it, fx, text, basisInfo){
  if(!Array.isArray(S.log)) S.log = [];
  const bi = basisInfo || {};
  const basis = BASIS_IDS.includes(bi.basis) ? bi.basis : null;
  const basisCorrect = basis ? (typeof bi.basisCorrect === "boolean" ? bi.basisCorrect : isAcceptableBasis(cur() && cur().id, truth, basis)) : null;
  const st = getIntel() || {};
  const intel = [];
  if(st.test) intel.push("送检");
  if(st.ask) intel.push(st.ask.lied ? "问供货商（被骗）" : "问供货商");
  if(st.manual) intel.push("翻手册");
  if(st.ai) intel.push("AI 情报（可信度" + st.ai.confidence + "）");
  let correct = true, waste = false, note = "";
  if(truth === "safe"){
    correct = action !== "discard";
    waste = action === "discard";
    note = waste ? "好货被扔，利润与信任都受损" : "安全货正常流通";
  }else if(truth === "borderline"){
    correct = action !== "sell" && action !== "keep";
    note = correct ? "临界货没有继续流通" : "临界货被卖出/留存，赌的是当天不出事";
  }else if(truth === "microbe"){
    correct = action === "process" || action === "discard" || action === "ret";
    note = correct ? "加热或丢弃切断了活菌" : "微生物型被直接卖出/留存";
  }else if(truth === "toxin"){
    correct = action === "discard" || action === "ret";
    note = correct ? "毒素型没有进入餐桌" : "毒素耐热，加工/出售都救不回来";
  }else{
    correct = action === "discard";
    note = correct ? "致命货被拦下" : "致命货进入餐桌，直接终局";
  }
  if(action === "ret"){
    note = (note ? note + "；" : "") + `退货：利润 −${V410.RETURN_COST}、供货商信誉 −${V410.RETURN_TRUST_PENALTY}`;
  }
  const guessedRight = !!(correct && basis && basisCorrect === false);
  if(basis){
    const basisNote = correct && basisCorrect === false
      ? "处置对但依据不对，记为蒙对"
      : !correct && basisCorrect
        ? "依据对但处置不对"
        : correct && basisCorrect
          ? "依据与处置都对"
          : "依据与处置都不对";
    note = (note ? note + "；" : "") + basisNote;
  }
  const sum = k => fx.filter(f => f.k === k && f.v < 0).reduce((a, b) => a + b.v, 0);
  const entry = {
    day:S.day, idx:S.qi + 1, id:it.name, truth,
    intel, action, correct, waste,
    basis: basis || null,
    basisLabel: basis ? basisLabel(basis) : null,
    basisCorrect: typeof basisCorrect === "boolean" ? basisCorrect : null,
    guessedRight,
    aiIntel: st.ai ? { cost:st.ai.cost, confidence:st.ai.confidence, wrong:!!st.ai.wrong, range:st.ai.range } : null,
    delta:{ h:sum("H"), t:sum("T"), p:sum("P") },
    delayed:fx.filter(f => f.d).length,
    note, agent:it.agent, source:it.source,
    result:(text || "").slice(0, 160),
    carried:!!cur().carried,
    overnightDir:cur().overnightDir || null
  };
  S.log.push(entry);
  return entry;
}
function nextGoods(){
  S.qi++; S.outcome = null; S.basisPick = null;
  if(S.dailyLimit && S.qi >= S.dailyLimit && S.qi < S.queue.length){
    for(let i = S.qi; i < S.queue.length; i++) S.carried.push({ id:S.queue[i].id, truth:S.queue[i].truth });
    S.qi = S.queue.length;
    buildNight(); S.phase = "night"; save(); return;
  }
  if(S.qi >= S.queue.length){ buildNight(); S.phase = "night"; }
  save();
}

/* v4.28 批量结算：三张卡各自记下依据与处置，一次同时结算。
   内部仍逐件调用既有 resolve()，判定 / 随机数 / 日志 / 成就逻辑完全不变。 */
function resolveBatch(picks){
  const list = Array.isArray(picks) ? picks : [];
  const limit = S.queue.length;
  const acc = {};
  let ended = false;
  for(let i = 0; i < limit; i++){
    const p = list[i] || {};
    S.qi = i;
    resolve(p.action, p.basis);
    if(S.lastDelta){
      Object.keys(S.lastDelta).forEach(k => { acc[k] = (acc[k] || 0) + S.lastDelta[k]; });
    }
    if(S.over || S.screen === "ending"){ ended = true; break; }
  }
  if(!ended){
    S.qi = S.queue.length;
    S.outcome = null;
    S.basisPick = null;
    buildNight();
    S.phase = "night";
  }
  S.lastDelta = Object.keys(acc).length ? acc : null;
  save();
  return { ended, total: limit };
}

function buildNight(){
  const d = S.day, fx = [];
  const flourBad = S.flourAction === "sell" || S.flourAction === "process";
  let title = "", paras = [];

  if(d === 1){
    title = "第一天 · 晚饭";
    if(S.flourAction === "process") paras = ["你用那袋便宜面粉蒸了馒头。孩子说有点苦，你说新面就是这个味儿。", "半夜你刷手机，刷到一条“呕吐毒素”的科普，心里咯噔了一下。"];
    else if(S.flourAction === "sell") paras = ["那袋便宜面粉卖出去了。收摊时你数了数钱，挺高兴。", "可躺到床上你想起来：买它的，好像是街口那家天天蒸馒头的早餐摊。"];
    else if(S.flourAction === "keep") paras = ["那袋结块面粉还立在墙角。你打算明天再说。", "可你知道，“明天再说”本身就是一种决定。"];
    else paras = ["你把那袋结块面粉处理掉了。妈说你糟蹋东西，你没吭声。", "有些东西，不能赌。"];
  }else if(d === 2){
    title = "第二天 · 老主顾";
    if(flourBad){ paras = ["老顾客王姨来买葱，顺口问了一句：“前儿买的面，蒸出来有点苦？”", "你笑着岔开了话题。她没追问，但你看见她把挑好的馒头又放下了。"]; S.T -= 3; fx.push({t:"信任 −3", bad:true}); }
    else paras = ["王姨来买葱，临走说：“你们家菜吃着不烧心，我在这买了三年了。”", "你把这句话记在了心里。"];
  }else if(d === 3){
    title = "第三天 · 半夜";
    const hasPending = S.pending.some(e => e.h < 0);
    if(hasPending || flourBad) paras = ["孩子半夜喊肚子疼，折腾到两点才睡。", "你坐在客厅，把这几天经手的东西在脑子里过了一遍。是哪一样？你想不明白。"];
    else paras = ["难得平静的一晚。你把手册翻出来，又读了一遍。", "手册边角已经被你翻毛了。"];
  }else if(d === 4){
    title = "第四天 · 手册";
    if(S.flourIdentified) paras = ["你在手册里查到：赤霉病麦的呕吐毒素（DON）耐热，蒸煮不分解。", "你想起第一天那袋面粉——幸好，你当时没赌。"];
    else paras = ["你在手册里查到：赤霉病麦的呕吐毒素（DON）耐热，蒸煮不分解。", "你想起第一天那袋结块的便宜面粉。后背有点发凉。"];
  }else if(d === 5){
    title = "第五天 · 评价";
    if(flourBad){ paras = ["外卖平台上多了一条差评：“面食有股味儿。”", "你盯着那条评价看了很久。你知道它说的是什么。"]; S.T -= 5; fx.push({t:"信任 −5", bad:true}); }
    else{ paras = ["有顾客专门留言：“这家店的东西，吃着不烧心。”", "这条留言你截图存了下来。"]; S.T += 3; fx.push({t:"信任 +3", bad:false}); }
  }else if(d === 6){
    title = "第六天 · 失联";
    paras = ["你想打电话问问那批面粉的来源。", "供货商的电话停机了。你拨了三遍，都是一样的忙音。", "人跑了，货还得卖。明天的主意，得你自己拿。"];
    if(S.carried.length) paras.push(`后仓还堆着 ${S.carried.length} 份没来得及处理的货。今晚，它们要在那儿过一夜。`);
  }else{
    title = "第七天 · 打烊";
    paras = ["最后一天。你拉下卷帘门，站在门口抽了口气。", "七天，主打一个如履薄冰。该结算了。"];
  }
  clampStats();
  S.night = { title, paras, fx };
  checkFail();
}

function nextDay(){
  if(S.day >= 7){
    // 关店之后才到期的账，一起结清
    S.late = S.pending.length;
    S.pending.forEach(e => {
      S.H += e.h; S.T += e.t;
      if(e.h < 0) S.stats.accidents++;
    });
    S.pending = [];
    clampStats(); checkFail();
    S.screen = "ending"; save(); return;
  }
  S.day++; startDay(); save();
}

/* ENDINGS / ACHIEVEMENTS 数据见 sources.js（v2.4 外置以控制 index.html 体积） */

export { save, load, wipe, readSave, hasSave, buildDays, newGame, startDay, pend, cur, curItem, intelKey, getIntel, checkFail, buyInfo, resolve, resolveBatch, logDecision, nextGoods, buildNight, nextDay, resumeLesson };

/* ================================================================
   存档：键名与数据结构沿用 v2.x（qcr_save_v3），新增 __v 版本号
================================================================ */
const SAVE_KEY = "qcr_save_v3";
const LESSON_RUN_KEY = "qcr_foodclass_run_v1";

/* 课堂快照只写入 qcr_foodclass_run_v1.activeGame，绝不碰正式存档 */
function saveLessonGame(){
  try{
    const raw = getRaw(LESSON_RUN_KEY);
    let run = null;
    try{ run = raw ? JSON.parse(raw) : null; }catch(e){ run = null; }
    if(!run || typeof run !== "object"){
      run = { v:1, attemptId:(S && S.attemptId) || S.runId, anonCode:(S && S.anonCode) || "", stage:"game", activeGame:null };
    }
    if(S && S.attemptId && !run.attemptId) run.attemptId = S.attemptId;
    run.activeGame = JSON.parse(JSON.stringify(S));
    run.updatedAt = Date.now();
    setRaw(LESSON_RUN_KEY, JSON.stringify(run));
  }catch(e){}
}

function save(){
  try{
    if(S && S.mode === "lesson"){ saveLessonGame(); return; }
    if(S && !S.over){ S.__v = STORAGE_VERSION; setRaw(SAVE_KEY, JSON.stringify(S)); }
    else removeKey(SAVE_KEY);
  }catch(e){}
}

/* 课堂体验刷新/恢复：从 run.activeGame 还原对局 */
function resumeLesson(snapshot){
  if(!snapshot || typeof snapshot !== "object" || snapshot.mode !== "lesson") return false;
  const d = migrate(snapshot);
  if(!d || d.over) return false;
  setS(d);
  if(!S.stats) S.stats = { intel:0, wasteSafe:0, accidents:0, kept:0 };
  if(!S.ledger) S.ledger = { sold:0, dumped:0, intelSpent:0 };
  if(!Array.isArray(S.log)) S.log = [];
  if(!Array.isArray(S.queue)) S.queue = [];
  if(!Array.isArray(S.carried)) S.carried = [];
  if(!Array.isArray(S.pending)) S.pending = [];
  if(!Array.isArray(S.priceHistory)) S.priceHistory = [];
  if(!S.intel || typeof S.intel !== "object") S.intel = {};
  if(typeof S.day !== "number" || S.day < 1) S.day = 1;
  if(typeof S.qi !== "number" || S.qi < 0) S.qi = 0;
  if(S.screen !== "ending") S.screen = "game";
  return true;
}
function load(){
  try{
    const raw = getRaw(SAVE_KEY);
    if(!raw) return false;
    const rawObj = JSON.parse(raw);
    const d = migrate(rawObj);
    if(!d || d.over) return false;
    /* v4.1：迁移结果立刻落盘，旧档读一次就升级到当前 schema，后续写档不会来回跳版本 */
    if(d.__v !== rawObj.__v) setRaw(SAVE_KEY, JSON.stringify(d));
    setS(d);
    if(!S.stats) S.stats = { intel:0, wasteSafe:0, accidents:0, kept:0 };
    if(!S.ledger) S.ledger = { sold:0, dumped:0, intelSpent:0 };
    if(!S.mistakes) S.mistakes = [];
    if(!S.identified) S.identified = [];
    if(!S.season) S.season = "autumn";
    if(!S.mode) S.mode = "free";
    if(S.mode === "daily" && !S.seed) S.seed = dailySeed(S.dateKey || dateKey());
    if(!S.dateKey && S.mode === "daily") S.dateKey = dateKey();
    if(!S.runId) S.runId = "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    if(!Array.isArray(S.priceHistory)) S.priceHistory = [];
    if(S.mode !== "daily" && S.mode !== "lesson") seedRng(null);
    if(!S.days || S.days.length !== 7) S.days = buildDays(S.season, S.mode === "daily" ? S.seed : null);
    // ---- 旧存档兼容：补齐 v1.0/v1.2 可能缺失的字段 ----
    if(!Array.isArray(S.queue)) S.queue = [];
    if(!Array.isArray(S.carried)) S.carried = [];
    if(!Array.isArray(S.pending)) S.pending = [];
    if(!Array.isArray(S.morningFx)) S.morningFx = [];
    S.morningFx = S.morningFx.map(e => Object.assign({}, e, { text:(e && e.text) || "那份货出了事，找上门来了" }));
    if(!Array.isArray(S.seasonEvents)) S.seasonEvents = [];
    if(!Array.isArray(S.journal)) S.journal = [];
    if(!Array.isArray(S.log)) S.log = [];
    if(!S.intel || typeof S.intel !== "object") S.intel = {};
    if(!BASIS_IDS.includes(S.basisPick)) S.basisPick = null;
    if(typeof S.day !== "number" || S.day < 1) S.day = 1;
    if(typeof S.qi !== "number" || S.qi < 0) S.qi = 0;
    if(typeof S.dailyLimit !== "number" || S.day === 6) S.dailyLimit = 0;
    if(typeof S.testedToday !== "number") S.testedToday = 0;
    if(typeof S.aiIntelUsed !== "number" || S.aiIntelUsed < 0) S.aiIntelUsed = 0;
    if(typeof S.regularCalls !== "number") S.regularCalls = 0;
    if(typeof S.priceMod !== "number" || !isFinite(S.priceMod)) S.priceMod = 1;
    ["H","P","T"].forEach(k => { if(typeof S[k] !== "number" || !isFinite(S[k])) S[k] = k === "H" ? 70 : k === "P" ? 50 : 60; });
    if(!S.supplier || !S.supplier.name) S.supplier = pickSupplier();
    Object.keys(S.intel || {}).forEach(k => { if(S.intel[k]) S.intel[k].testing = false; });
    return true;
  }catch(e){ return false; }
}
function wipe(){ removeKey(SAVE_KEY); }
function readSave(){
  try{
    const d = JSON.parse(getRaw(SAVE_KEY) || "null");
    return d && !d.over ? d : null;
  }catch(e){ return null; }
}
function hasSave(){ return !!readSave(); }
