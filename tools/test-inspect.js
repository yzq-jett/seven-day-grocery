/* v4.26 监管抽检「被查封」回归测试（npm run test:inspect）
   复现：抽检在清晨执行，当天尚未卖货，旧实现读取 S.queue.action 恒为空，
   导致 inspect_close 永远不可达。现在读取上一日已结算的错误售出记录。 */
import { newGame, startDay } from "../src/game/session.js";
import { S } from "../src/game/state.js";

const results = [];
function check(name, ok, detail = ""){
  results.push({ name, ok:!!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  · " + detail : ""}`);
}

function resetForDay2(overrides){
  newGame("autumn");
  S.day = 2;
  S.phase = "morning";
  S.screen = "game";
  S.over = null;
  S.inspected = false;
  S.H = 70; S.P = 50; S.T = 40;
  S.pending = [];
  S.carried = [];
  S.morningFx = [];
  S.log = [];
  S.mistakes = [];
  Object.assign(S, overrides || {});
}

const realRandom = Math.random;
try{
  /* 1) 昨天错误卖出微生物型坏货 → 清晨抽检命中，直接查封 */
  resetForDay2({
    mistakes: [{ day:1, name:"结块面粉", truth:"toxin", action:"sell" }],
    log: [{ day:1, id:"结块面粉", truth:"toxin", action:"sell", correct:false }]
  });
  Math.random = () => 0; // 信任 40 < 50，rnd() < 0.05 必中
  startDay();
  const closeFx = S.morningFx.find(x => x && x.inspectEv);
  check("v4.26 抽检可触发被查封（昨日有错误售出）",
    S.inspected === true && !!S.over && S.over.kind === "inspect_close"
      && S.over.title === "被查封" && S.T === 25 && !!closeFx && /封店/.test(closeFx.text),
    `over=${S.over && S.over.kind} T=${S.T} fx=${closeFx && closeFx.text}`);

  /* 2) 昨天只卖安全货 → 抽检只罚款警告，不查封 */
  resetForDay2({
    mistakes: [],
    log: [{ day:1, id:"磕碰苹果", truth:"safe", action:"sell", correct:true }]
  });
  Math.random = () => 0;
  startDay();
  const fineFx = S.morningFx.find(x => x && x.inspectEv);
  check("v4.26 昨日无错误售出时抽检只罚款不查封",
    S.inspected === true && !S.over && S.P === 35 && S.T === 32 && !!fineFx && /罚款/.test(fineFx.text),
    `over=${S.over && S.over.kind} P=${S.P} T=${S.T}`);

  /* 3) 旧存档缺 S.mistakes：回退 S.log 同样能命中 */
  resetForDay2({
    mistakes: [],
    log: [{ day:1, id:"隔夜凉菜", truth:"microbe", action:"sell", correct:false }]
  });
  Math.random = () => 0;
  startDay();
  check("v4.26 旧存档回退 S.log：错误售出同样触发查封",
    S.inspected === true && !!S.over && S.over.kind === "inspect_close",
    `over=${S.over && S.over.kind}`);

  /* 4) 错误售出不在上一日（更早的记录）→ 不追查封店 */
  resetForDay2({
    mistakes: [{ day:0, name:"结块面粉", truth:"toxin", action:"sell" }],
    log: [{ day:0, id:"结块面粉", truth:"toxin", action:"sell", correct:false }]
  });
  Math.random = () => 0;
  startDay();
  check("v4.26 只认上一日记录：更早的错误售出不触发查封",
    S.inspected === true && !S.over,
    `over=${S.over && S.over.kind}`);

  /* 5) 未抽中（rnd >= 0.05）→ 不进入抽检分支 */
  resetForDay2({
    mistakes: [{ day:1, name:"结块面粉", truth:"toxin", action:"sell" }],
    log: [{ day:1, id:"结块面粉", truth:"toxin", action:"sell", correct:false }]
  });
  Math.random = () => 0.9;
  startDay();
  check("v4.26 未抽中时抽检分支不改变概率结构",
    S.inspected === false && !S.over && S.P === 50 && S.T === 40,
    `inspected=${S.inspected} P=${S.P} T=${S.T}`);
}finally{
  Math.random = realRandom;
}

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if(failed.length){ console.log("失败项：" + failed.map(f => f.name).join("、")); process.exit(1); }
