/* v4.8 每日挑战面板：按日期确定性出题，独立短局，不动 7 天正式存档。
   离线也能完整游玩；提交与班级榜入口在 v4.8 班级异步榜中补齐。 */
import { buildChallenge, challengeRecord, saveChallengeResult } from "../game/challenge.js";
import { dateKey, dateLabel } from "../game/seed.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";

function panel(title, sub, body, cls){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer ${cls || ""}">
    <h2>${esc(title)}</h2>
    <p class="sub">${sub}</p>
    <div class="mod-body">${body}</div>
    <p class="disclaimer">本作品为科普演示，不构成食品安全建议。每日挑战不写入 7 天正式存档。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  return wrap;
}

function openChallenge(opts){
  sfxPage();
  const key = (opts && opts.key) || dateKey();
  const challenge = buildChallenge(key);
  const wrap = panel("每日挑战 · " + dateLabel(key),
    "同一天所有人同一题面：5 题独立短局，不计入 7 天正式营业，也不写正式存档键。",
    `<div id="chBody"></div>`, "mod-drawer ch-drawer");
  const body = wrap.querySelector("#chBody");
  const state = { idx:0, picked:null, correct:0, finished:false };

  const record = () => challengeRecord(key);
  const bestLine = () => {
    const rec = record();
    return rec ? `<p class="ch-best">今日本机最佳：<b>${rec.correct}/${rec.total}</b> · ${rec.score} 分</p>` : "";
  };

  const renderStart = () => {
    state.idx = 0; state.picked = null; state.correct = 0; state.finished = false;
    body.innerHTML = `
      <div class="m-paper ch-card">
        <div class="ch-head">
          <b>${esc(dateLabel(key))} 每日挑战</b>
          <span>${challenge.total} 题短局</span>
        </div>
        <p class="ch-sub">种子由日期决定：${esc(String(challenge.seed))}。同一天重复进入题面一致，跨天自动换题。</p>
        <p class="ch-sub">玩法：看题面与已知信息，在三个处置里选一个；独立短局，不影响 7 天正式流程。</p>
        ${bestLine()}
        <div class="m-actions">
          <button class="btn" id="chStart">${icon("target")} ${record() ? "再挑战一次（同日同题）" : "开始今日挑战"}</button>
        </div>
        <p class="ch-note">离线也能完整游玩；没有连上服务端时不提交分数，也不会假装保存到榜单。</p>
      </div>`;
    body.querySelector("#chStart").onclick = () => { sfxTap(); renderQ(); };
  };

  const renderQ = () => {
    const q = challenge.questions[state.idx];
    if(!q){ renderEnd(); return; }
    body.innerHTML = `
      <div class="ch-progress"><span>第 ${state.idx + 1} / ${challenge.total} 题</span><i style="width:${Math.round(state.idx / challenge.total * 100)}%"></i></div>
      <div class="m-paper ch-card ch-q">
        <b class="ch-name">${esc(q.name)}</b>
        <p class="ch-prompt">${esc(q.prompt)}</p>
        <div class="ch-info">${q.info.map(t => `<span>${esc(t)}</span>`).join("")}</div>
        <div class="ch-opts">
          ${q.options.map(o => `<button class="ch-opt" data-a="${o.k}">${esc(o.label)}</button>`).join("")}
        </div>
        <div id="chRes"></div>
      </div>`;
    body.querySelectorAll(".ch-opt").forEach(btn => {
      btn.onclick = () => {
        if(state.picked) return;
        state.picked = btn.dataset.a;
        const ok = state.picked === q.answer;
        if(ok) state.correct++;
        body.querySelectorAll(".ch-opt").forEach(x => {
          x.disabled = true;
          if(x.dataset.a === q.answer) x.classList.add("right");
          else if(x.dataset.a === state.picked) x.classList.add("wrong");
        });
        const res = body.querySelector("#chRes");
        res.innerHTML = `<b class="${ok ? "good" : "bad"}">${ok ? "✓ 判断正确" : "✗ 判断偏了"}</b>
          <p>${esc(q.explain)}</p>
          <button class="btn" id="chNext">${state.idx + 1 >= challenge.total ? "看结果" : "下一题"}</button>`;
        res.querySelector("#chNext").onclick = () => {
          sfxTap(); state.idx++; state.picked = null;
          if(state.idx >= challenge.total) renderEnd(); else renderQ();
        };
      };
    });
  };

  const renderEnd = () => {
    const total = challenge.total;
    const correct = state.correct;
    const score = Math.round(correct / total * 100);
    const saved = saveChallengeResult({ key, seed:challenge.seed, correct, total, score, done:true });
    const rec = record() || saved;
    const rate = score;
    body.innerHTML = `
      <div class="m-paper ch-card ch-end">
        <div class="ch-head"><b>今日挑战完成</b><span>${esc(dateLabel(key))}</span></div>
        <div class="ch-score"><b>${correct}/${total}</b><span>${score} 分 · ${rate >= 80 ? "手感很稳" : rate >= 60 ? "还能再准一点" : "明天再来一局"}</span></div>
        <p class="ch-sub">今日本机最佳：${rec ? `${rec.correct}/${rec.total} · ${rec.score} 分` : `${correct}/${total} · ${score} 分`}</p>
        <p class="ch-note">成绩只记录在本机 <code>qcr_challenge_v48</code>；没有写入 7 天正式存档。离线游玩不提交分数。</p>
        <div class="m-actions">
          <button class="btn ghost" id="chAgain">同日再挑战</button>
          <button class="btn ghost" id="chClose">关闭</button>
        </div>
      </div>`;
    body.querySelector("#chAgain").onclick = () => { sfxTap(); renderQ(); };
    body.querySelector("#chClose").onclick = () => { sfxTap(); closeAllDrawers(); };
  };

  renderStart();
}

export { openChallenge };
