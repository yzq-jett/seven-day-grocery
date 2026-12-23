/* v4.24.0 · 复核台纯规则（不碰 DOM / 网络 / 存储，不读模型文本结论）
   顺序：
   ① 危险一票否决 → discard（soak=是 / long_soak → R-02；mold_fuzzy / smell=有 → R-02b；其余 → R-01）
   ② smell 或 soak = 不确定 → unknown
   ③ tags 含 enzymatic_browning → trim_then_eat
   ④ tags 含 uniform_powder（且未标记 other）→ can_eat
   ⑤ 其余 → unknown */
import {
  RESCUE_TAGS,
  RESCUE_RISK_FLAGS,
  RESCUE_FORBIDDEN_TAGS,
  RESCUE_RULES,
  detectDiscardBasisCode
} from "../data/rescue.js";

function toList(v){
  return Array.isArray(v) ? v : [];
}

function cleanTags(tags){
  const list = toList(tags).filter(t => RESCUE_TAGS.includes(t));
  return [...new Set(list)];
}

function cleanRiskFlags(flags){
  return [...new Set(toList(flags).filter(f => RESCUE_RISK_FLAGS.includes(f)))];
}

function make(outcome, code){
  const rule = RESCUE_RULES[code] || RESCUE_RULES["R-03"];
  return { outcome, ruleCode: rule.code, ruleName: rule.name };
}

export function judge({ tags, risk_flags, smell, soak } = {}){
  const T = cleanTags(tags);
  const R = cleanRiskFlags(risk_flags);
  if(soak === "是" || T.includes("long_soak")){
    return make("discard", "R-02");
  }
  if(R.includes("mold_fuzzy") || smell === "有"){
    return make("discard", "R-02b");
  }
  if(T.includes("slimy")){
    return make("discard", "R-01");
  }
  if(smell === "不确定" || soak === "不确定"){
    return make("unknown", "R-03");
  }
  if(T.includes("enzymatic_browning")){
    return make("trim_then_eat", "R-04");
  }
  if(T.includes("uniform_powder") && !T.includes("other")){
    return make("can_eat", "R-05");
  }
  return make("unknown", "R-03");
}

export function discardBasis({ tags, risk_flags, smell, soak } = {}){
  const T = cleanTags(tags);
  const R = cleanRiskFlags(risk_flags);
  const code = detectDiscardBasisCode(T, R, smell, soak);
  const rule = RESCUE_RULES[code] || RESCUE_RULES["R-01"];
  return { code: rule.code, name: rule.name, basis: rule.basis };
}

export function filterModelObservation(raw){
  const data = raw && typeof raw === "object" ? raw : {};
  const observation = typeof data.observation === "string" ? data.observation.trim() : "";
  const tags = cleanTags(data.tags);
  const risk_flags = cleanRiskFlags(data.risk_flags);
  return { observation, tags, risk_flags };
}

export {
  RESCUE_TAGS,
  RESCUE_RISK_FLAGS,
  RESCUE_FORBIDDEN_TAGS
};
