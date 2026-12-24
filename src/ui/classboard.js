/* v4.8 班级异步榜 + 每日挑战榜面板
   规则：
     - 班级码 + 昵称，不收集真实身份；榜单只显示昵称与分数；
     - 数据全部走服务端 REST KV，按日期分键，保留 14 天；
     - 未配置 KV（或离线）时明确显示「数据不持久 · 榜单不可用」，禁用提交，不假装保存。 */
import { dateKey, dateLabel } from "../game/seed.js";
import { challengeRecord } from "../game/challenge.js";
import {
  buildChallengePayload, classCodeForChallenge, clearClass, errorText, getClass,
  getNickname, saveClass, setNickname
} from "../game/online.js";
import { api, health } from "../services/api.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";

const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

function recentDates(today, n = 14){
  const out = [];
  const base = Date.parse(today + "T00:00:00Z");
  for(let i = 0; i < n; i++){
    const t = new Date(base - i * 86400000);
    const p = v => v < 10 ? "0" + v : String(v);
    out.push(`${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`);
  }
  return out;
}

function panel(title, sub, body){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer mod-drawer cm-drawer cb-drawer">
    <h2>${esc(title)}</h2>
    <p class="sub">${sub}</p>
    <div class="mod-body">${body}</div>
    <p class="disclaimer">只收集昵称与班级码，不收集真实姓名、手机号或学校；榜单只显示昵称与分数。本作品为科普演示，不构成食品安全建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  return wrap;
}

function statusHTML(state){
  if(!state) return `<p class="cm-status"><span class="cm-dot"></span>正在检查服务端与 KV…</p>`;
  if(!state.online){
    return `<p class="cm-status unavailable" id="cbStatus"><span class="cm-dot"></span><b>数据不持久 · 榜单不可用</b> · 未连接服务端；离线仍可玩每日挑战，但不提交分数</p>`;
  }
  if(!state.persistent){
    return `<p class="cm-status unavailable" id="cbStatus"><span class="cm-dot"></span><b>数据不持久 · 榜单不可用</b> · 服务端未配置外部 REST KV，提交已禁用</p>`;
  }
  return `<p class="cm-status on" id="cbStatus"><span class="cm-dot"></span>已连接外部 REST KV · 按日期分键 · 保留 14 天</p>`;
}

function boardRowsHTML(board, nick){
  const top = board && Array.isArray(board.top) ? board.top : [];
  const mine = board && board.me ? board.me : null;
  if(!top.length) return `<p class="cm-empty">这个日期还没有人提交。</p>`;
  const rows = top.map(r => `<div class="cb-row ${mine && r.nickname === mine.nickname ? "me" : ""}">
    <span class="cb-rank">${r.rank}</span>
    <span class="cb-name">${esc(r.nickname)}</span>
    <span class="cb-score">${r.score} 分</span>
  </div>`).join("");
  const extra = mine && mine.rank > 20 ? `<div class="cb-row me">
    <span class="cb-rank">${mine.rank}</span>
    <span class="cb-name">${esc(mine.nickname)}</span>
    <span class="cb-score">${mine.score} 分</span>
  </div>` : "";
  return `<div class="cb-board">${rows}${extra}</div>`;
}

/* ================================================================
   班级异步榜
================================================================ */
function openClassBoard(opts){
  sfxPage();
  const wrap = panel("联网班级榜（需服务端）",
    "需服务端：班级码创建 / 加入，提交当日挑战分数，按日期查看班级榜；保留最近 14 天。",
    `<div id="cbBody"></div>`);
  const body = wrap.querySelector("#cbBody");
  let state = null;
  let date = (opts && opts.date) || dateKey();
  let board = null;
  let flash = "";
  let flashBad = false;

  const available = () => !!(state && state.online && state.persistent);
  const nickNow = () => getNickname();

  async function loadBoard(){
    const cls = getClass();
    if(!available() || !cls || !cls.code){ board = null; return; }
    try{
      board = await api.challengeClassBoard(cls.code, date, nickNow() || undefined);
      flash = "";
    }catch(e){
      board = null;
      flash = errorText(e);
      flashBad = true;
      if(e.code === "network" || e.code === "storage_unavailable"){
        state = await health(true);
      }
    }
  }

  const render = () => {
    const cls = getClass();
    const rec = challengeRecord(dateKey());
    const nick = nickNow();
    const dates = (board && Array.isArray(board.dates) && board.dates.length ? board.dates : recentDates(dateKey(), 14));
    const today = dateKey();
    body.innerHTML = `
      ${statusHTML(state)}
      ${flash ? `<p class="cm-msg ${flashBad ? "bad" : ""}">${esc(flash)}</p>` : ``}
      <div class="cm-nickrow">
        <input id="cbNick" maxlength="16" placeholder="昵称（1–16 字）" value="${esc(nick)}" aria-label="昵称" ${!available() ? "disabled" : ""}>
        <button class="btn cm-save" id="cbSaveNick" ${!available() ? "disabled" : ""}>保存</button>
      </div>
      ${!available()
        ? `<div class="cb-section">
            <p class="cm-note warn">未配置外部 REST KV 或服务端不可达：<b>数据不持久 · 榜单不可用</b>，创建、加入与提交均已禁用。</p>
            <p class="cm-note">${rec ? `本机今日挑战已完成：${rec.correct}/${rec.total} · ${rec.score} 分（只留在本机，不会上传）。` : "离线仍可打开首页「每日挑战」完整游玩 5 题短局。"}</p>
            <div class="cm-actions"><button class="btn ghost" id="cbRetry">重试连接</button></div>
          </div>`
        : cls
          ? `<div class="cb-section">
              <div class="cm-joined">已加入 <b>${esc(cls.code)}</b>${cls.name ? ` · ${esc(cls.name)}` : ""}
                <button class="btn ghost" id="cbLeave">退出班级</button></div>
              <div class="cm-actions">
                <button class="btn" id="cbSubmit" ${!rec || !nick ? "disabled" : ""}>${rec ? `提交今日挑战分数（${rec.correct}/${rec.total} · ${rec.score} 分）` : "先完成每日挑战"}</button>
                <button class="btn ghost" id="cbRefresh">刷新</button>
              </div>
              ${!rec ? `<p class="cm-note">今日还没有完成每日挑战；回首页打开「每日挑战」后再来提交。</p>` : ``}
              <h3 class="m-h">${icon("calendar")} 选择日期（最近 14 天）</h3>
              <div class="cb-date">${dates.map(d => `<button class="cb-day ${d === date ? "on" : ""}" data-d="${d}">${esc(dateLabel(d))}</button>`).join("")}</div>
              <h3 class="m-h">${icon("trophy")} 班级榜 · ${esc(dateLabel(date))}
                <span class="cm-count">${board && board.total ? board.total + " 人" : "0 人"}</span></h3>
              ${board ? boardRowsHTML(board, nick) : `<p class="cm-empty">正在读取班级榜…</p>`}
              <p class="cm-note">榜单只显示昵称与分数；同昵称同日只保留最好一次；按日期分键，保留 14 天。</p>
            </div>`
          : `<div class="cb-section">
              <h3 class="m-h">${icon("target")} 学生加入</h3>
              <div class="cm-field"><label for="cbCode">班级码</label>
                <input id="cbCode" maxlength="6" inputmode="latin" autocapitalize="characters" spellcheck="false" placeholder="6 位，如 K7MA2Q"></div>
              <div class="cm-actions"><button class="btn" id="cbJoin" ${!nick ? "disabled" : ""}>加入班级</button></div>
              <h3 class="m-h">${icon("trophy")} 创建班级</h3>
              <div class="cm-field"><label for="cbName">班级名（可不填）</label>
                <input id="cbName" maxlength="24" placeholder="如 高一一班 · 食品科学"></div>
              <div class="cm-actions"><button class="btn ghost" id="cbCreate">创建班级码</button></div>
              <p class="cm-note">只存昵称、班级码与成绩；不需要账号密码，也不收集真实身份。今日挑战完成 ${rec ? `${rec.correct}/${rec.total} · ${rec.score} 分` : "未完成"}。</p>
            </div>`}
      <div class="cm-actions"><button class="btn ghost" id="cbGlobal">${icon("trophy")} 看全服今日挑战榜</button></div>`;
    bind();
  };

  function bind(){
    const on = (id, fn) => { const b = body.querySelector(id); if(b) b.onclick = fn; };
    const saveNick = () => {
      if(!available()){ flash = "未连接服务端：昵称保存已禁用。"; flashBad = true; render(); return; }
      const input = body.querySelector("#cbNick");
      const v = (input ? input.value : "").trim();
      if(!v || [...v].length > 16){ flash = "昵称需为 1–16 个字符。"; flashBad = true; render(); return; }
      setNickname(v); flash = "昵称已保存。"; flashBad = false; sfxTap();
      refresh();
    };
    on("#cbSaveNick", saveNick);
    const nickInput = body.querySelector("#cbNick");
    if(nickInput) nickInput.addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); saveNick(); } });
    on("#cbRetry", () => { sfxTap(); boot(true, { manual:true }); });
    on("#cbRefresh", () => refresh(true));
    on("#cbGlobal", () => { closeAllDrawers(); openChallengeBoard({ date }); });
    on("#cbLeave", () => {
      if(!window.confirm("退出班级后，之后的挑战分数不再计入这个班。确定吗？")) return;
      clearClass(); flash = "已退出班级。"; flashBad = false; board = null; render();
    });
    on("#cbJoin", async () => {
      const codeEl = body.querySelector("#cbCode");
      const code = (codeEl && codeEl.value || "").trim().toUpperCase();
      const nick = nickNow();
      if(!CODE_RE.test(code)){ flash = "班级码是 6 位字母数字（不含 I/O/0/1）。"; flashBad = true; render(); return; }
      if(!nick){ flash = "先填昵称再加入。"; flashBad = true; render(); return; }
      const btn = body.querySelector("#cbJoin"); if(btn) btn.disabled = true;
      try{
        const res = await api.joinChallengeClass(code, nick);
        saveClass({ role:"student", code:res.code, name:res.name || "", nickname:nick });
        flash = `已加入 ${res.code}${res.name ? " · " + res.name : ""}，班级里已有 ${res.members} 人。`; flashBad = false;
        sfxTap();
        await loadBoard();
      }catch(e){
        flash = errorText(e); flashBad = true;
        if(e.code === "network" || e.code === "storage_unavailable") state = await health(true);
      }
      render();
    });
    on("#cbCreate", async () => {
      const nameEl = body.querySelector("#cbName");
      const name = (nameEl && nameEl.value || "").trim();
      const btn = body.querySelector("#cbCreate"); if(btn) btn.disabled = true;
      try{
        const res = await api.createChallengeClass(name);
        saveClass({ role:"teacher", code:res.code, teacherKey:res.teacherKey, name:res.name || "", nickname:nickNow() });
        flash = `班级已创建：${res.code}${res.name ? " · " + res.name : ""}。把班级码发给同学即可加入。`; flashBad = false;
        sfxTap();
        await loadBoard();
      }catch(e){
        flash = errorText(e); flashBad = true;
        if(e.code === "network" || e.code === "storage_unavailable") state = await health(true);
      }
      render();
    });
    on("#cbSubmit", async () => {
      const cls = getClass();
      const nick = nickNow();
      const rec = challengeRecord(dateKey());
      if(!cls || !nick || !rec){ flash = "需要昵称、班级与今日挑战成绩。"; flashBad = true; render(); return; }
      const btn = body.querySelector("#cbSubmit"); if(btn) btn.disabled = true;
      try{
        const res = await api.submitChallenge(buildChallengePayload(rec, nick, cls.code));
        flash = res.kept
          ? `已提交：保留你今日最好的 ${res.best.score} 分（榜上第 ${res.rank} 名）。`
          : `已上榜：${res.score} 分${res.classRank ? ` · 班内第 ${res.classRank} 名` : ` · 第 ${res.rank} 名`}。`;
        flashBad = false;
        sfxTap();
        await loadBoard();
      }catch(e){
        flash = errorText(e); flashBad = true;
        if(e.code === "network" || e.code === "storage_unavailable") state = await health(true);
        board = null;
      }
      render();
    });
    body.querySelectorAll(".cb-day").forEach(b => {
      b.onclick = async () => { date = b.dataset.d; sfxTap(); await loadBoard(); render(); };
    });
  }

  async function refresh(force){
    if(force) state = await health(true);
    await loadBoard();
    render();
  }
  async function boot(force, opts){
    const manual = !!(opts && opts.manual);
    body.innerHTML = `<p class="cm-loading">${manual ? "正在重试连接…" : "正在检查服务端与 KV…"}</p>`;
    state = await health(!!force);
    if(state.online && state.persistent) await loadBoard();
    if(manual && !(state.online && state.persistent)){
      flash = `已重试：仍未连接服务端（${new Date().toLocaleTimeString("zh-CN", { hour12:false })}）`;
      flashBad = true;
    }
    render();
  }
  boot(true);
}

/* ================================================================
   全服每日挑战榜
================================================================ */
function openChallengeBoard(opts){
  sfxPage();
  const wrap = panel("每日挑战榜",
    "同一天所有人同一题面；按日期查看前 20 与我的名次，只显示昵称与分数。",
    `<div id="gbBody"></div>`);
  const body = wrap.querySelector("#gbBody");
  let state = null;
  let date = (opts && opts.date) || dateKey();
  let board = null;
  let flash = "";
  let flashBad = false;

  const render = () => {
    const nick = getNickname();
    const dates = (board && Array.isArray(board.dates) && board.dates.length ? board.dates : recentDates(dateKey(), 14));
    const available = !!(state && state.online && state.persistent);
    body.innerHTML = `
      ${statusHTML(state)}
      ${flash ? `<p class="cm-msg ${flashBad ? "bad" : ""}">${esc(flash)}</p>` : ``}
      ${!available ? `<p class="cm-note warn">未配置外部 REST KV 或服务端不可达：<b>数据不持久 · 榜单不可用</b>，不会假装保存或展示假数据。</p>` : ``}
      <h3 class="m-h">${icon("calendar")} 选择日期（最近 14 天）</h3>
      <div class="cb-date">${dates.map(d => `<button class="cb-day ${d === date ? "on" : ""}" data-d="${d}">${esc(dateLabel(d))}</button>`).join("")}</div>
      <h3 class="m-h">${icon("trophy")} ${esc(dateLabel(date))} 前 20 <span class="cm-count">${board && board.total ? board.total + " 人" : "0 人"}</span></h3>
      ${available ? (board ? boardRowsHTML(board, nick) : `<p class="cm-empty">正在读取榜单…</p>`) : `<p class="cm-empty">榜单不可用</p>`}
      <div class="cm-actions">
        <button class="btn ghost" id="gbRetry">刷新</button>
      </div>
      <p class="cm-note">榜单只显示昵称与分数；成绩与班级数据全部走外部 REST KV，按日期分键，保留 14 天。</p>`;
    body.querySelectorAll(".cb-day").forEach(b => {
      b.onclick = async () => { date = b.dataset.d; sfxTap(); await load(); render(); };
    });
    const r = body.querySelector("#gbRetry");
    if(r) r.onclick = () => { sfxTap(); boot(true, { manual:true }); };
  };

  async function load(){
    if(!(state && state.online && state.persistent)){ board = null; return; }
    try{
      board = await api.challengeBoard(date, getNickname() || undefined);
      flash = ""; flashBad = false;
    }catch(e){
      board = null; flash = errorText(e); flashBad = true;
      if(e.code === "network" || e.code === "storage_unavailable") state = await health(true);
    }
  }
  async function boot(force, opts){
    const manual = !!(opts && opts.manual);
    body.innerHTML = `<p class="cm-loading">${manual ? "正在重试连接…" : "正在检查服务端与 KV…"}</p>`;
    state = await health(!!force);
    await load();
    if(manual && !(state.online && state.persistent)){
      flash = `已重试：仍未连接服务端（${new Date().toLocaleTimeString("zh-CN", { hour12:false })}）`;
      flashBad = true;
    }
    render();
  }
  boot(true);
}

export { openClassBoard, openChallengeBoard, statusHTML as boardStatusHTML };
