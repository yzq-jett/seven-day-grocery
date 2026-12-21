/* v4.3 联网相关的小状态：昵称、班级身份、提交载荷、错误文案。
   全部落在 localStorage，只存昵称、班级码与教师密钥；不碰真实姓名 / 手机号 / 学校。 */

import { getJSON, setJSON, removeKey } from "../services/storage.js";
import { dailyRecord } from "./daily.js";

const NICK_KEY = "qcr_nick";
const CLASS_KEY = "qcr_class";

function getNickname(){
  const v = getJSON(NICK_KEY, "");
  return typeof v === "string" ? v : "";
}
function setNickname(value){
  const s = String(value == null ? "" : value).trim().slice(0, 16);
  if(s) setJSON(NICK_KEY, s);
  else removeKey(NICK_KEY);
  return s;
}

/* { role:"teacher", code, teacherKey, name } 或 { role:"student", code, name, nickname } */
function getClass(){
  const v = getJSON(CLASS_KEY, null);
  if(!v || typeof v !== "object" || !v.code) return null;
  if(v.role !== "teacher" && v.role !== "student") return null;
  if(v.role === "teacher" && !v.teacherKey) return null;
  return v;
}
function saveClass(value){
  if(!value || !value.code) return null;
  setJSON(CLASS_KEY, value);
  return value;
}
function clearClass(){ removeKey(CLASS_KEY); }
function studentClassCode(){
  const c = getClass();
  return c && c.role === "student" ? c.code : null;
}

/* 把 qcr_daily 里的一局转成提交载荷：种子、日期、分数与错判明细都来自本地记录 */
function buildPayload(rec, nickname, classCode){
  if(!rec) return null;
  return {
    dateKey:rec.key,
    seed:rec.seed,
    nickname,
    correct:rec.correct,
    total:rec.total,
    grade:rec.grade,
    wrong:rec.wrong || {},
    stuck:rec.stuck || [],
    classCode:classCode || undefined
  };
}
function payloadForDate(key, nickname, classCode){
  return buildPayload(dailyRecord(key), nickname, classCode);
}

/* v4.8 每日挑战提交载荷：只带日期、日期种子、昵称、答对数与班级码 */
function buildChallengePayload(rec, nickname, classCode){
  if(!rec) return null;
  return {
    dateKey:rec.key,
    seed:rec.seed,
    nickname,
    correct:rec.correct,
    total:rec.total,
    classCode:classCode || undefined
  };
}
function classCodeForChallenge(){
  const c = getClass();
  return c && c.code ? c.code : null;
}

/* 把服务端错误码翻成人话；未覆盖的走服务端 message */
function errorText(e){
  const code = e && e.code;
  const map = {
    network:"连不上服务端，本期榜单仅本机；等接口恢复后再试。",
    not_configured:"没有配置服务端地址。",
    rate_limited:"请求太频繁，等一分钟再试。",
    date_not_today:"只有今天的对局能上今天的榜；旧局可以玩，但不能上榜。",
    seed_mismatch:"种子和日期对不上，服务端拒绝了这次提交。",
    correct_invalid:"成绩不在有效范围内，服务端拒绝了这次提交。",
    total_invalid:"判断总数不在有效范围内，服务端拒绝了这次提交。",
    grade_invalid:"评级不在允许范围内，服务端拒绝了这次提交。",
    wrong_range:"错判数量之和超过了本局判断数，服务端拒绝了这次提交。",
    nickname_invalid:"昵称需为 1–16 个字符，且不能含 < > &。",
    class_not_found:"班级码不存在，或班级已被删除。",
    class_closed:"这个班级已经结束，不再收新的成绩。",
    class_invalid:"班级码是 6 位字母数字（不含 I/O/0/1）。",
    class_name_invalid:"班级名最多 24 个字，且不能含 < > &。",
    teacher_key_invalid:"教师密钥不对。只有创建这个班的浏览器能看统计。",
    body_too_large:"提交内容太大，服务端拒收。",
    ai_not_configured:"接口已接好，当前未配置模型，已自动使用本地检索。",
    ai_failed:"AI 暂不可用，已回退本地检索。",
    vision_not_configured:"未配置视觉模型 · 手动兜底（服务端未配置视觉模型）。",
    vision_failed:"视觉模型服务异常，已回退手动选择。",
    vision_rate_limited:"视觉模型请求太频繁（429），已回退手动选择。",
    vision_timeout:"视觉模型超时，已回退手动选择。",
    image_invalid:"只支持 JPEG / PNG / WebP 图片。",
    image_too_large:"图片不能超过 4 MB。",
    question_invalid:"问题不能为空，且不超过 200 字。",
    storage_unavailable:"数据不持久 · 榜单不可用（服务端未配置外部 REST KV）。",
    http_error:"服务端返回了错误。"
  };
  return map[code] || (e && e.message) || "出错了。";
}

export {
  NICK_KEY, CLASS_KEY,
  getNickname, setNickname,
  getClass, saveClass, clearClass, studentClassCode,
  buildPayload, payloadForDate, buildChallengePayload, classCodeForChallenge, errorText
};
