/* v4.7 AI 情报开关：默认关闭（不写入键即为关闭）。
   关闭时入口隐藏、不扣钱、不发起任何请求；打开后对当前这一局立即生效。 */
import { getRaw, removeKey, setRaw } from "../services/storage.js";

const AI_INTEL_SETTING_KEY = "qcr_ai_intel_on";

function aiIntelEnabled(){
  try{ return getRaw(AI_INTEL_SETTING_KEY) === "1"; }catch(e){ return false; }
}
function setAiIntelEnabled(v){
  try{
    if(v) setRaw(AI_INTEL_SETTING_KEY, "1");
    else removeKey(AI_INTEL_SETTING_KEY);
  }catch(e){}
}

export { AI_INTEL_SETTING_KEY, aiIntelEnabled, setAiIntelEnabled };
