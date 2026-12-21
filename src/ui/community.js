/* v4.3 每日榜 + 课堂模式面板
   两个入口都不占首页主视觉，只在菜单与每日一局面板里出现。
   设计原则：
     - 服务端不在线时，面板如实写「本期榜单仅本机」，并显示本地这一局的成绩；
     - 除昵称外不收集任何个人信息；昵称只存在本机与榜单记录里；
     - 所有网络失败都落到人话提示，不抛异常、不影响静态游玩。 */

import { dailyRecord, shareText } from "../game/daily.js";
import {
  buildPayload, clearClass, errorText, getClass, getNickname, saveClass,
  setNickname, studentClassCode
} from "../game/online.js";
import { dateKey } from "../game/seed.js";
import { api, health } from "../services/api.js";
import { sfxPage, sfxTap } from "../services/sound.js";
import { closeAllDrawers, syncDrawerClose } from "./drawers.js";
import { esc } from "./dom.js";
import { icon } from "./icons.js";

const WRONG_LABELS = [
  ["microbe", "微生物型"],
  ["toxin", "毒素型"],
  ["lethal", "致命档"],
  ["borderline", "临界货"],
  ["waste", "误扔好货"],
  ["other", "其他"]
];

/* ---------- 通用 ---------- */
function copyText(text){
  const fallback = () => {
    try{
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }catch(e){ return false; }
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    return navigator.clipboard.writeText(text).then(() => true).catch(fallback);
  }
  return Promise.resolve(fallback());
}
function panel(title, sub, body, cls){
  closeAllDrawers();
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="drawer-mask"></div>
  <div class="drawer ${cls || ""}">
    <h2>${esc(title)}</h2>
    <p class="sub">${sub}</p>
    <div class="mod-body">${body}</div>
    <p class="disclaimer">只收集昵称与成绩，不收集真实姓名、手机号或学校。本作品为科普演示，不构成食品安全建议。</p>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector(".drawer-mask").onclick = closeAllDrawers;
  syncDrawerClose();
  return wrap;
}
function statusHTML(state){
  if(!state) return `<p class="cm-status"><span class="cm-dot"></span>正在连接服务端…</p>`;
  if(!state.online){
    return `<p class="cm-status off" id="cmStatus"><span class="cm-dot"></span>未连接服务端 · <b>本期榜单仅本机</b></p>`;
  }
  if(!state.persistent){
    return `<p class="cm-status unavailable" id="cmStatus"><span class="cm-dot"></span><b>数据不持久 · 榜单不可用</b> · 服务端未配置外部 REST KV，已禁用提交</p>`;
  }
  return `<p class="cm-status on" id="cmStatus"><span class="cm-dot"></span>已连接服务端 · 每天 0 点（UTC+8）换榜</p>`;
}
function gradeText(g){ return g == null || g === "" ? "—" : String(g); }

/* ================================================================
   每日榜
================================================================ */
function openBoard(opts){
  sfxPage();
  const key = (opts && opts.key) || dateKey();
  const rec = dailyRecord(key);
  const wrap = panel("每日榜（需服务端）", "需服务端：按日期种子提交成绩，同一天所有人同一批货，比谁判得准。", `<div id="cmBody"></div>`, "mod-drawer cm-drawer");
  const body = wrap.querySelector("#cmBody");
  let nick = getNickname();
  let flash = "";
  let retryNote = "";
  let manualRetry = false;

  const localRow = rec => `<div class="cm-row me">
    <span class="cm-rank">1</span>
    <span class="cm-name">${esc(nick || "本机玩家")}<em>本机</em></span>
    <span class="cm-score">${rec.correct}/${rec.total}</span>
    <span class="cm-grade">${esc(gradeText(rec.grade))}</span>
  </div>`;

  const renderOffline = state => {
    body.innerHTML = `
      ${statusHTML(state)}
      ${!state.online
        ? `<p class="cm-note">没有连上 <code>/api</code>：静态站点可以完整游玩，成绩与档案都在本机。部署 <code>server/</code> 之后，这个面板才会出现全服前 20 与你的名次。</p>`
        : `<p class="cm-note warn"><b>数据不持久 · 榜单不可用</b>：服务端没有接外部 REST KV，提交已禁用，也不会假装保存。</p>`}
      ${retryNote ? `<p class="cm-msg" id="cmRetryNote" role="status">${esc(retryNote)}</p>` : ""}
      <div class="cm-me">
        <div><span class="cm-k">我的今日</span><b>${rec ? `${rec.correct}/${rec.total}` : "未完成"}</b></div>
        <div><span class="cm-k">评级</span><b>${rec ? esc(gradeText(rec.grade)) : "—"}</b></div>
        <div><span class="cm-k">本机名次</span><b>${rec ? "第 1 名" : "—"}</b></div>
      </div>
      <h3 class="m-h">${icon("trophy")} 本机榜单</h3>
      ${rec ? localRow(rec) : `<p class="cm-empty">今天还没有完成的每日一局。</p>`}
      <div class="cm-actions">
        <button class="btn ghost" id="cmRetry">重试连接</button>
        ${rec ? `<button class="btn ghost" id="cmCopyLocal">${icon("copy")} 复制本局战绩</button>` : ``}
      </div>
      <p class="cm-note">昵称只存在这台设备；没有服务端就不会上传任何内容。</p>`;
    const retry = body.querySelector("#cmRetry");
    if(retry) retry.onclick = () => { sfxTap(); manualRetry = true; retryNote = "正在重试连接…"; renderOffline(state); load(true); };
    const cp = body.querySelector("#cmCopyLocal");
    if(cp && rec) cp.onclick = () => {
      copyText(shareText(rec)).then(ok => {
        cp.innerHTML = ok ? `${icon("check")} 已复制` : `${icon("copy")} 复制失败`;
      });
    };
  };

  const renderOnline = (state, board) => {
    const top = Array.isArray(board.top) ? board.top : [];
    const mine = board.me || null;
    const todayRec = rec && rec.key === key;
    body.innerHTML = `
      ${statusHTML(state)}
      <div class="cm-nickrow">
        <input id="cmNick" maxlength="16" placeholder="昵称（1–16 字，可随时改）" value="${esc(nick)}" aria-label="昵称">
        <button class="btn cm-save" id="cmSaveNick">保存</button>
      </div>
      ${flash ? `<p class="cm-msg">${esc(flash)}</p>` : ``}
      <div class="cm-me">
        <div><span class="cm-k">我的今日</span><b>${rec ? `${rec.correct}/${rec.total}` : "未完成"}</b></div>
        <div><span class="cm-k">评级</span><b>${rec ? esc(gradeText(rec.grade)) : "—"}</b></div>
        <div><span class="cm-k">我的名次</span><b>${mine ? `第 ${mine.rank} 名` : "还未上榜"}</b></div>
      </div>
      ${todayRec
        ? `<div class="cm-actions"><button class="btn" id="cmSubmit">${mine ? "更新今日成绩" : "提交到今日榜"}</button></div>`
        : rec
          ? `<p class="cm-note warn">这一局是 ${esc(rec.key)} 的；今天已换题，只能上 ${esc(rec.key)} 当天的榜。</p>`
          : `<p class="cm-note">今天还没打完每日一局。打完一局后回来提交。</p>`}
      <h3 class="m-h">${icon("trophy")} 今日前 20 <span class="cm-count">${board.total || 0} 人提交</span></h3>
      ${top.length ? `<div class="cm-board">${top.map(r => `
        <div class="cm-row ${mine && r.nickname === nick ? "me" : ""}">
          <span class="cm-rank">${r.rank}</span>
          <span class="cm-name">${esc(r.nickname)}${mine && r.nickname === nick ? "<em>我</em>" : ""}</span>
          <span class="cm-score">${r.correct}/${r.total}</span>
          <span class="cm-grade">${esc(gradeText(r.grade))}</span>
        </div>`).join("")}</div>`
        : `<p class="cm-empty">今天还没有人提交。你可以是第一个。</p>`}
      ${mine && mine.rank > 20 ? `<div class="cm-board"><div class="cm-row me">
        <span class="cm-rank">${mine.rank}</span>
        <span class="cm-name">${esc(mine.nickname)}<em>我</em></span>
        <span class="cm-score">${mine.correct}/${mine.total}</span>
        <span class="cm-grade">${esc(gradeText(mine.grade))}</span>
      </div></div>` : ``}
      ${studentClassCode() ? `<p class="cm-note">已加入班级 <b>${esc(studentClassCode())}</b>：这次提交会自动计入班级完成率。</p>` : ``}
      <p class="cm-note">只公开昵称、分数与评级；同昵称同日只保留最好一次。服务端会校验日期、种子与分数上下界，改请求体过不了。</p>`;
    const save = body.querySelector("#cmSaveNick");
    if(save) save.onclick = () => {
      const input = body.querySelector("#cmNick");
      const v = input ? input.value : "";
      if(!v.trim() || [...v.trim()].length > 16){ flash = "昵称需为 1–16 个字符。"; renderOnline(state, board); return; }
      nick = setNickname(v);
      flash = "昵称已保存。";
      sfxTap();
      load(true);
    };
    const submit = body.querySelector("#cmSubmit");
    if(submit) submit.onclick = async () => {
      if(!nick){ flash = "先填一个昵称，再提交。"; renderOnline(state, board); return; }
      const payload = buildPayload(dailyRecord(key), nick, studentClassCode());
      if(!payload){ flash = "这一局还没有可提交的成绩。"; renderOnline(state, board); return; }
      submit.disabled = true;
      submit.textContent = "正在提交…";
      try{
        const res = await api.submitDaily(payload);
        flash = res.kept
          ? `已提交，但没有超过你当天最好的成绩；榜单保留 ${res.best.correct}/${res.best.total}。`
          : `已上榜：第 ${res.rank} 名 · ${res.best.score} 分。`;
      }catch(e){
        flash = errorText(e);
        if(e.code === "network"){
          const st = await health(true);
          if(!st.online){ renderOffline(st); return; }
        }
      }
      load(true);
    };
  };

  async function load(force){
    body.innerHTML = manualRetry ? `<p class="cm-loading">正在重试连接…</p>` : `<p class="cm-loading">正在读取榜单…</p>`;
    const state = await health(!!force);
    if(!state.online || !state.persistent){
      if(manualRetry) retryNote = `已重试：仍未连接服务端（${new Date().toLocaleTimeString("zh-CN", { hour12:false })}）`;
      manualRetry = false;
      renderOffline(state);
      return;
    }
    manualRetry = false; retryNote = "";
    try{
      const board = await api.dailyBoard(key, nick || undefined);
      renderOnline(state, board);
    }catch(e){
      const st = await health(true);
      if(!st.online){ renderOffline(st); return; }
      body.innerHTML = `${statusHTML(st)}
        <p class="cm-msg bad">${esc(errorText(e))}</p>
        <div class="cm-actions"><button class="btn ghost" id="cmRetry">重试</button></div>`;
      const b = body.querySelector("#cmRetry");
      if(b) b.onclick = () => { sfxTap(); manualRetry = true; load(true); };
    }
  }
  load(true);
}

/* ================================================================
   课堂模式
================================================================ */
function openClassroom(prefill){
  sfxPage();
  const urlCode = String(prefill || new URLSearchParams(location.search).get("class") || "").toUpperCase();
  const wrap = panel("联网班级（需服务端）", "需服务端：需服务器与外部存储；教师开一个班级码，学生用昵称加入，不需要账号密码。", `<div id="cmClassBody"></div>`, "mod-drawer cm-drawer");
  const body = wrap.querySelector("#cmClassBody");
  let state = null;
  let mode = "join";
  let msg = "";
  let manualRetry = false;

  const entryHTML = () => `
    ${statusHTML(state)}
    ${msg ? `<p class="cm-msg ${state && state.online === false ? "bad" : ""}">${esc(msg)}</p>` : ``}
    <div class="cm-tabs" role="tablist">
      <button class="cm-tab ${mode === "join" ? "on" : ""}" data-tab="join">学生加入</button>
      <button class="cm-tab ${mode === "create" ? "on" : ""}" data-tab="create">教师开班级</button>
    </div>
    ${mode === "join" ? `
      <div class="cm-field"><label for="cmCode">班级码</label>
        <input id="cmCode" maxlength="6" inputmode="latin" autocapitalize="characters" spellcheck="false" placeholder="6 位，如 K7MA2Q" value="${esc(urlCode)}"></div>
      <div class="cm-field"><label for="cmJoinNick">昵称</label>
        <input id="cmJoinNick" maxlength="16" placeholder="1–16 个字符" value="${esc(getNickname())}"></div>
      <div class="cm-actions"><button class="btn" id="cmJoin" ${state && (state.online === false || state.persistent === false) ? "disabled" : ""}>加入班级</button>
        ${state && (state.online === false || state.persistent === false) ? `<button class="btn ghost" id="cmRetry">重试连接</button>` : ``}</div>
      <p class="cm-note">加入后提交的每日榜成绩会计入班级；老师能看到完成率、平均分、错判类型与常见卡点。只存昵称与成绩。</p>
    ` : `
      <div class="cm-field"><label for="cmName">班级名（可不填）</label>
        <input id="cmName" maxlength="24" placeholder="如 高一一班 · 食品科学"></div>
      <div class="cm-actions"><button class="btn" id="cmCreate" ${state && (state.online === false || state.persistent === false) ? "disabled" : ""}>创建班级码</button>
        ${state && (state.online === false || state.persistent === false) ? `<button class="btn ghost" id="cmRetry">重试连接</button>` : ``}</div>
      <p class="cm-note">教师密钥只保存在这台设备上；换设备就看不了统计。请在同一台设备管理班级。</p>
    `}
    ${(() => {
      const c = getClass();
      if(!c || c.role !== "student") return "";
      return `<div class="cm-joined">已加入 <b>${esc(c.code)}</b>${c.name ? ` · ${esc(c.name)}` : ""}；每日榜提交会自动带上班级码。
        <button class="btn ghost" id="cmLeave">退出班级</button></div>`;
    })()}`;

  const bindEntry = () => {
    body.querySelectorAll(".cm-tab").forEach(b => b.onclick = () => {
      mode = b.dataset.tab; msg = ""; sfxTap(); renderEntry();
    });
    const retry = body.querySelector("#cmRetry");
    if(retry) retry.onclick = () => { sfxTap(); manualRetry = true; msg = ""; boot(true); };
    const join = body.querySelector("#cmJoin");
    if(join) join.onclick = async () => {
      const codeEl = body.querySelector("#cmCode");
      const nickEl = body.querySelector("#cmJoinNick");
      const code = (codeEl && codeEl.value || "").trim().toUpperCase();
      const nickname = (nickEl && nickEl.value || "").trim();
      if(!/^[A-HJ-NP-Z2-9]{6}$/.test(code)){ msg = "班级码是 6 位字母数字（不含 I/O/0/1）。"; renderEntry(); return; }
      if(!nickname || [...nickname].length > 16){ msg = "昵称需为 1–16 个字符。"; renderEntry(); return; }
      join.disabled = true;
      try{
        const res = await api.joinClass(code, nickname);
        setNickname(nickname);
        saveClass({ role:"student", code:res.code, name:res.name || "", nickname });
        msg = `已加入 ${res.code}${res.name ? " · " + res.name : ""}。班级里已有 ${res.members} 人。`;
        sfxTap();
        renderEntry();
      }catch(e){
        msg = errorText(e);
        if(e.code === "network"){ state = await health(true); }
        renderEntry();
      }
    };
    const create = body.querySelector("#cmCreate");
    if(create) create.onclick = async () => {
      const nameEl = body.querySelector("#cmName");
      const name = (nameEl && nameEl.value || "").trim();
      create.disabled = true;
      try{
        const res = await api.createClass(name);
        saveClass({ role:"teacher", code:res.code, teacherKey:res.teacherKey, name:res.name || "" });
        msg = "";
        sfxTap();
        renderTeacherLoad();
      }catch(e){
        msg = errorText(e);
        if(e.code === "network") state = await health(true);
        renderEntry();
      }
    };
    const leave = body.querySelector("#cmLeave");
    if(leave) leave.onclick = () => {
      if(!window.confirm("退出班级后，之后的成绩不再计入这个班。确定吗？")) return;
      clearClass(); msg = "已退出班级。"; renderEntry();
    };
  };

  function renderEntry(){
    if(!state) body.innerHTML = `<p class="cm-loading">正在连接服务端…</p>`;
    else body.innerHTML = entryHTML();
    bindEntry();
  }

  const renderTeacher = stats => {
    const vals = WRONG_LABELS.map(([k]) => stats.wrongDist && stats.wrongDist[k] || 0);
    const max = Math.max(1, ...vals);
    const pct = Math.round((stats.completion || 0) * 100);
    body.innerHTML = `
      ${statusHTML(state)}
      ${msg ? `<p class="cm-msg">${esc(msg)}</p>` : ``}
      <div class="cm-class-head">
        <div><span class="cm-k">班级码</span><b class="cm-code">${esc(stats.code)}</b>${stats.name ? `<small>${esc(stats.name)}</small>` : ""}</div>
        <span class="cm-pill ${stats.status === "open" ? "on" : "off"}">${stats.status === "open" ? "进行中" : "已结束"}</span>
      </div>
      <p class="cm-note">统计日期 ${esc(stats.date || "—")}${stats.date && stats.date !== dateKey() ? "（今天还没有提交，显示最近一次）" : ""} · 完成率 = 已提交人数 ÷ 班级人数</p>
      <div class="cm-stats">
        <div class="cm-stat"><span>学生</span><b>${stats.members}</b><small>人</small></div>
        <div class="cm-stat"><span>完成率</span><b>${pct}%</b><small>${stats.submitted}/${stats.members}</small></div>
        <div class="cm-stat"><span>平均分</span><b>${stats.avgScore == null ? "—" : stats.avgScore}</b><small>满分 100</small></div>
        <div class="cm-stat"><span>已提交</span><b>${stats.submitted}</b><small>人</small></div>
      </div>
      <h3 class="m-h">${icon("chart")} 错判类型分布</h3>
      ${vals.some(v => v > 0) ? `<div class="cm-bars">${WRONG_LABELS.map(([k, label], i) => `
        <div class="cm-bar-row">
          <span class="cm-bar-label">${label}</span>
          <span class="cm-bar"><i style="width:${Math.round(vals[i] / max * 100)}%"></i></span>
          <b>${vals[i]}</b>
        </div>`).join("")}</div>` : `<p class="cm-note">还没有错判记录。</p>`}
      <h3 class="m-h">${icon("compass")} 常见卡点</h3>
      ${stats.stuck && stats.stuck.length
        ? `<div class="cm-stuck">${stats.stuck.map(s => `<span class="cm-chip">${esc(s.label)}<em>${s.count}</em></span>`).join("")}</div>`
        : `<p class="cm-note">还没有可归纳的卡点。</p>`}
      ${stats.missing && stats.missing.length ? `<h3 class="m-h">还没提交（${stats.missing.length}）</h3>
        <div class="cm-stuck">${stats.missing.map(n => `<span class="cm-chip ghost">${esc(n)}</span>`).join("")}</div>` : ``}
      ${stats.top && stats.top.length ? `<h3 class="m-h">${icon("trophy")} 班内前三</h3>
        <div class="cm-board">${stats.top.slice(0, 3).map((r, i) => `<div class="cm-row">
          <span class="cm-rank">${i + 1}</span>
          <span class="cm-name">${esc(r.nickname)}</span>
          <span class="cm-score">${r.correct}/${r.total}</span>
          <span class="cm-grade">${esc(gradeText(r.grade))}</span>
        </div>`).join("")}</div>` : ``}
      <div class="cm-actions">
        <button class="btn ghost" id="cmRefresh">刷新</button>
        <button class="btn ghost" id="cmCopyJoin">${icon("share")} 复制加入链接</button>
        ${stats.status === "open" ? `<button class="btn ghost" id="cmFinish">结束班级</button>` : ``}
        <button class="btn ghost danger" id="cmDelete">删除数据</button>
        <button class="btn ghost" id="cmSwitch">切换班级</button>
      </div>
      <p class="cm-note">结束班级后不再收新成绩、也不接受新成员；删除会一并清掉这个班的成员与成绩，无法恢复。</p>`;
    const on = (id, fn) => { const b = body.querySelector(id); if(b) b.onclick = fn; };
    on("#cmRefresh", () => { sfxTap(); renderTeacherLoad(); });
    on("#cmCopyJoin", () => {
      const link = location.protocol === "file:" ? stats.code : `${location.origin}${location.pathname}?class=${stats.code}`;
      copyText(link).then(ok => {
        const b = body.querySelector("#cmCopyJoin");
        if(b) b.innerHTML = ok ? `${icon("check")} 已复制` : `${icon("share")} 复制失败`;
      });
    });
    on("#cmFinish", async () => {
      if(!window.confirm("结束后学生不能再加入或提交成绩。确定结束这个班级吗？")) return;
      try{
        await api.finishClass(stats.code, getClass().teacherKey);
        msg = "班级已结束：不再收新成绩与新成员。";
        sfxTap();
      }catch(e){ msg = errorText(e); if(e.code === "network") state = await health(true); }
      renderTeacherLoad();
    });
    on("#cmDelete", async () => {
      if(!window.confirm(`删除 ${stats.code} 的成员与成绩？此操作不可恢复。`)) return;
      try{
        await api.deleteClass(stats.code, getClass().teacherKey);
        clearClass();
        msg = "班级数据已删除。";
        sfxTap();
        renderEntry();
      }catch(e){ msg = errorText(e); if(e.code === "network") state = await health(true); renderTeacherLoad(); }
    });
    on("#cmSwitch", () => {
      if(!window.confirm("切换班级只会清掉本机保存的教师密钥，不会删除服务端数据。继续吗？")) return;
      clearClass(); msg = ""; renderEntry();
    });
  };

  async function renderTeacherLoad(force){
    const cls = getClass();
    if(!cls || cls.role !== "teacher"){ renderEntry(); return; }
    body.innerHTML = `${statusHTML(state)}<p class="cm-loading">正在读取班级数据…</p>`;
    try{
      const stats = await api.classStats(cls.code, cls.teacherKey);
      renderTeacher(stats);
    }catch(e){
      if(e.code === "network"){
        state = await health(true);
        if(!state.online){
          const retryLine = manualRetry ? `<p class="cm-msg" role="status">已重试：仍未连接服务端（${new Date().toLocaleTimeString("zh-CN", { hour12:false })}）</p>` : "";
          manualRetry = false;
          body.innerHTML = `${statusHTML(state)}
            ${retryLine}
            <p class="cm-note">暂时连不上服务端：教师统计需要服务端。<b>本期榜单仅本机</b>，班级数据不会丢。</p>
            <div class="cm-actions"><button class="btn ghost" id="cmRetry">重试</button></div>`;
          const b = body.querySelector("#cmRetry");
          if(b) b.onclick = () => { sfxTap(); manualRetry = true; renderTeacherLoad(true); };
          return;
        }
      }
      if(e.code === "class_not_found" || e.code === "teacher_key_invalid"){
        body.innerHTML = `${statusHTML(state)}
          <p class="cm-msg bad">${esc(errorText(e))}</p>
          <div class="cm-actions">
            <button class="btn ghost" id="cmForget">清掉本机班级信息</button>
            <button class="btn ghost" id="cmRetry">重试</button>
          </div>`;
        const f = body.querySelector("#cmForget");
        if(f) f.onclick = () => { clearClass(); msg = ""; renderEntry(); };
        const r = body.querySelector("#cmRetry");
        if(r) r.onclick = () => { sfxTap(); manualRetry = true; renderTeacherLoad(true); };
        return;
      }
      body.innerHTML = `${statusHTML(state)}
        <p class="cm-msg bad">${esc(errorText(e))}</p>
        <div class="cm-actions"><button class="btn ghost" id="cmRetry">重试</button></div>`;
      const r = body.querySelector("#cmRetry");
      if(r) r.onclick = () => { sfxTap(); manualRetry = true; renderTeacherLoad(true); };
    }
  }

  async function boot(force){
    body.innerHTML = manualRetry ? `<p class="cm-loading">正在重试连接…</p>` : `<p class="cm-loading">正在连接服务端…</p>`;
    state = await health(!!force);
    if(manualRetry){
      if(!state.online || !state.persistent) msg = `已重试：仍未连接服务端（${new Date().toLocaleTimeString("zh-CN", { hour12:false })}）`;
      manualRetry = false;
    }
    const c = getClass();
    if(c && c.role === "teacher") renderTeacherLoad();
    else renderEntry();
  }
  boot(true);
}

export { openBoard, openClassroom, copyText as copyCommunityText };
