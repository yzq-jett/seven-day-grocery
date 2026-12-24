/* v4.26：AI 店长入口开关拆成轻量模块，首页首屏无需加载整个店长界面 */
import { getRaw, removeKey, setRaw } from "./storage.js";

const AI_ENTRY_HIDDEN_KEY = "qcr_ai_entry_hidden";

function aiEntryHidden(){
  try{ return getRaw(AI_ENTRY_HIDDEN_KEY) === "1"; }catch(e){ return false; }
}
function setAiEntryHidden(v){
  try{ if(v) setRaw(AI_ENTRY_HIDDEN_KEY, "1"); else removeKey(AI_ENTRY_HIDDEN_KEY); }catch(e){}
}

export { AI_ENTRY_HIDDEN_KEY, aiEntryHidden, setAiEntryHidden };
