import { VERSION } from "../config.js";
import { SEASONS } from "../data/copy.js";
import { TRUTH_LABEL } from "../data/items.js";
import { ending } from "./ending.js";
import { hist } from "./progress.js";
import { actionLabel } from "./rules.js";
import { readSave } from "./session.js";
import { S } from "./state.js";

function currentLog(){
  if(S && Array.isArray(S.log)) return S.log;
  const d = readSave();
  return d && Array.isArray(d.log) ? d.log : null;
}
function logMeta(){
  if(S) return { season:S.season, ending:(S.screen === "ending" || S.over) ? ending().title : "进行中", day:S.day };
  const r = hist()[0];
  return r ? { season:r.season, ending:r.ending || "已结束", day:r.day } : { season:"autumn", ending:"—", day:0 };
}
function logLoss(x){
  const a = [];
  if(x.delta && x.delta.h) a.push("健康 " + x.delta.h);
  if(x.delta && x.delta.t) a.push("信任 " + x.delta.t);
  if(x.delta && x.delta.p) a.push("利润 " + x.delta.p);
  if(x.delayed) a.push("挂账 " + x.delayed + " 笔");
  return a.length ? a.join(" · ") : "无直接数值损失";
}
function logPayload(log, meta){
  return { game:"七日菜店", version:VERSION, exportedAt:new Date().toISOString(),
    season:meta.season, ending:meta.ending, day:meta.day, count:log.length, log };
}
function logToText(log, meta){
  const lines = ["《七日菜店》决策日志", "版本：" + VERSION, "季节：" + (SEASONS[meta.season] ? SEASONS[meta.season].name : meta.season), "结局：" + meta.ending, "判断数：" + log.length, ""];
  log.forEach((x, i) => {
    lines.push(`#${String(i + 1).padStart(2, "0")} 第${x.day}天 · ${x.id}${x.carried ? "（昨日存货）" : ""}`);
    lines.push(`  情报：${x.intel.length ? x.intel.join(" / ") : "未使用"}`);
    lines.push(`  选择：${actionLabel(x.action)}`);
    lines.push(`  真实状态：${TRUTH_LABEL[x.truth] || x.truth}`);
    if(x.overnightDir) lines.push(`  过夜方向：${x.overnightDir}`);
    if(x.basisLabel) lines.push(`  判断依据：${x.basisLabel}（${x.basisCorrect ? "依据对" : "依据不对"}）${x.guessedRight ? " · 蒙对" : ""}`);
    lines.push(`  判定：${x.correct ? "正确" : "错误"}${x.waste ? " · 误扔好货" : ""}${x.guessedRight ? " · 蒙对" : ""}`);
    lines.push(`  损失：${logLoss(x)}`);
    lines.push(`  知识点：${x.agent || "—"}${x.source ? " · " + x.source : ""}`);
    lines.push(`  结果：${x.result || "—"}`);
    lines.push("");
  });
  lines.push("本作品为科普演示，不构成食品安全或医疗建议。");
  return lines.join("\n");
}

export { currentLog, logMeta, logLoss, logPayload, logToText };
