/* v4.1 顾客留言 / 今日小报
   1) 每天一条便条，指向当天队列里的某一件货；
   2) 只写「看得见的迹象 / 来路 / 用途」，不写真实状态，也不写「这货坏了」；
   3) 模板与口吻来自 data/notes.js，不按第几天写死。 */
import { ITEMS } from "../data/items.js";
import { TEMPLATES, VOICES } from "../data/notes.js";
import { rnd } from "./random.js";

/* 线索指向哪一件：七成落在非安全货上，但文案不点破 */
function pickTarget(queue){
  const risky = queue.filter(x => x.truth !== "safe");
  const pool = (risky.length && rnd() < 0.7) ? risky : queue;
  return pool[Math.floor(rnd() * pool.length)];
}

function buildNotice(queue){
  if(!Array.isArray(queue) || !queue.length) return null;
  const t = pickTarget(queue);
  const it = ITEMS[t.id];
  if(!it) return null;
  const who = VOICES[Math.floor(rnd() * VOICES.length)];
  const tpl = TEMPLATES[Math.floor(rnd() * TEMPLATES.length)];
  const info = (it.info && it.info[0]) || "看着还行";
  return {
    name:it.name,
    who,
    sig:who,
    text:tpl(who, it.name, info),
    ask:"翻到这一件时，多留一个心眼。"
  };
}

export { buildNotice };
