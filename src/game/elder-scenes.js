/* v4.25 大字版额外场景纯判定（隔夜米饭 / 变色花生）
   只读 ELDER_EXTRA_SCENES 做纯计算：
   - 不读写本机存储、不联网、不调用 judgeTrial；
   - 界面判「处置是否合适」用 actionStatus === "合适"。 */
import { ELDER_EXTRA_SCENES } from "../data/elder.js";

function judgeElderExtra(sceneId, basisId, actionId){
  const scene = ELDER_EXTRA_SCENES.find(s => s.id === sceneId) || null;
  if(!scene){
    return { basisOk:false, actionOk:false, actionStatus:"", basisText:"", actionText:"" };
  }
  const basisOk = Array.isArray(scene.altBases) && scene.altBases.includes(basisId);
  const actionFb = scene.actionFb && scene.actionFb[actionId] ? scene.actionFb[actionId] : null;
  const actionStatus = actionFb ? String(actionFb.status || "") : "";
  return {
    basisOk,
    actionOk: actionStatus === "合适",
    actionStatus,
    basisText: (scene.basisFb && scene.basisFb[basisId]) || "",
    actionText: actionFb ? String(actionFb.text || "") : ""
  };
}

export { judgeElderExtra };
