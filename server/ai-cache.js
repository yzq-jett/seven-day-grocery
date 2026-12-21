/* v4.8 AI 缓存：店长问答与日终复盘按「当天 + 局面摘要 + 归一化问题」缓存。
   - 配置外部 REST KV 时写入 KV（TTL 24 小时），进程重建后仍可命中；
   - 未配置 KV 时只放当前进程内存，进程退出 / 重建即失效，并通过 /api/ai/status 如实标注；
   - 键只含规范化问题摘要与上下文摘要，不保存原文日志或密钥。 */
import crypto from "node:crypto";

const CACHE_TTL_SECONDS = 24 * 3600;

function sha256(s){
  return crypto.createHash("sha256").update(String(s)).digest("hex");
}

function normalizeQuestion(q){
  return String(q == null ? "" : q)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000]+/g, " ")
    .trim()
    .replace(/[?？!！。.,，、;；:：'"“”‘’()（）\[\]【】{}<>《》]/g, "")
    .trim();
}

function stableValue(v){
  if(Array.isArray(v)) return v.map(stableValue);
  if(v && typeof v === "object"){
    const out = {};
    for(const k of Object.keys(v).sort()) out[k] = stableValue(v[k]);
    return out;
  }
  return v;
}
function contextDigest(ctx){
  return sha256(JSON.stringify(stableValue(ctx || {})));
}
function cacheKey(kind, todayKey, ctx, question){
  const day = ctx && typeof ctx.day === "number" ? ctx.day : 0;
  const q = kind === "manager" ? normalizeQuestion(question) : "review";
  return `qcr:v48:aicache:${kind}:${todayKey}:${day}:${contextDigest(ctx)}:${sha256(q)}`;
}

function createAICache({ store, ttlSeconds = CACHE_TTL_SECONDS } = {}){
  const kv = (store && store.kind === "kv" && store.persistent && typeof store.kvGet === "function") ? store : null;
  const memory = new Map();
  return {
    mode: kv ? "kv" : "memory",
    persistent: !!kv,
    ttlSeconds,
    note: kv ? "AI 缓存写入外部 REST KV，进程重建后仍可命中。" : "未配置外部 REST KV：AI 缓存只在当前进程内存中，服务重启即失效。",
    async get(key){
      if(kv){
        try{
          const v = await kv.kvGet(key);
          if(v && typeof v === "object") return v;
        }catch(e){ /* KV 失败时退回进程内缓存 */ }
      }
      const v = memory.get(key);
      return v ? JSON.parse(JSON.stringify(v)) : null;
    },
    async set(key, value){
      memory.set(key, JSON.parse(JSON.stringify(value)));
      if(kv){
        try{
          await kv.kvSet(key, value, ttlSeconds);
          return "kv";
        }catch(e){
          console.warn("[qcr] AI 缓存写入 KV 失败，保留进程内缓存：", e && e.message);
        }
      }
      return "memory";
    }
  };
}

export { CACHE_TTL_SECONDS, normalizeQuestion, contextDigest, cacheKey, createAICache };
