/* 存储层：Storage 接口 + LocalAdapter + schemaVersion + migrate。
   以后要换 IndexedDB / Supabase / 自建 Node，只要再实现一遍 StorageLike 并替换 storage 实例。
   页面里的键名与数据结构保持 v2.x 兼容：qcr_save_v3 / qcr_ach / qcr_ach_per / qcr_endings /
   qcr_dossier / qcr_history / qcr_mute / qcr_guide。 */

export const STORAGE_VERSION = 4;

/* ---------- 接口 ---------- */
/* StorageLike: get(key): string|null, set(key, value): void, remove(key): void, keys(): string[] */

export class LocalAdapter {
  constructor(prefix = ""){ this.prefix = prefix; }
  get(key){
    try{ return localStorage.getItem(this.prefix + key); }catch(e){ return null; }
  }
  set(key, value){
    try{ localStorage.setItem(this.prefix + key, value); }catch(e){}
  }
  remove(key){
    try{ localStorage.removeItem(this.prefix + key); }catch(e){}
  }
  clear(){
    try{ localStorage.clear(); }catch(e){}
  }
  keys(){
    const out = [];
    try{
      for(let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i));
    }catch(e){}
    return out;
  }
}

/* 空实现：给不支持 localStorage 的环境（如 SSR、隐私模式）兜底，接口一致 */
export class MemoryAdapter {
  constructor(){ this.map = new Map(); }
  get(k){ return this.map.has(k) ? this.map.get(k) : null; }
  set(k, v){ this.map.set(k, String(v)); }
  remove(k){ this.map.delete(k); }
  clear(){ this.map.clear(); }
  keys(){ return [...this.map.keys()]; }
}

function createStorage(){
  try{
    const probe = "__qcr_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return new LocalAdapter();
  }catch(e){
    return new MemoryAdapter();
  }
}

export const storage = createStorage();

/* ---------- JSON / 原始读写 ---------- */
export function getJSON(key, fallback){
  try{
    const raw = storage.get(key);
    return raw == null ? fallback : (JSON.parse(raw) ?? fallback);
  }catch(e){ return fallback; }
}
export function setJSON(key, value){
  try{ storage.set(key, JSON.stringify(value)); }catch(e){}
}
export function getRaw(key){ return storage.get(key); }
export function setRaw(key, value){ storage.set(key, value); }
export function removeKey(key){ storage.remove(key); }

/* v4.22 只读账本用：需要区分「没有记录」与「本机存储不可用 / JSON 损坏」，
   不让底层 catch 吞掉异常；不写任何键。 */
export function readRawStrict(key){
  try{
    if(typeof localStorage === "undefined") return { ok:false };
    return { ok:true, raw: localStorage.getItem(key) };
  }catch(e){ return { ok:false }; }
}
export function readJSONStrict(key){
  const r = readRawStrict(key);
  if(!r.ok) return { ok:false };
  if(r.raw == null) return { ok:true, value:null };
  try{ return { ok:true, value: JSON.parse(r.raw) }; }
  catch(e){ return { ok:false }; }
}

/* ---------- schemaVersion 与迁移 ---------- */
/* 迁移步骤表：键为「从哪个版本升」，值为函数 (data) => data。
   旧存档没有 __v 字段，一律视为 v2，先补到 v3，再走 v4。
   v4.1 只新增字段（每日一局的模式/种子/日期、逐日菜价、今日便条），不改任何既有字段，
   因此 v2 / v3 的存档都能原样继续，不会丢档。 */
export const MIGRATIONS = {
  2: data => Object.assign({}, data, { __v: 3 }),
  3: data => Object.assign({}, data, {
    __v: 4,
    mode: data.mode === "daily" ? "daily" : data.mode === "lesson" ? "lesson" : "free",
    seed: data.seed == null ? null : data.seed,
    dateKey: data.dateKey || null,
    priceHistory: Array.isArray(data.priceHistory)
      ? data.priceHistory
      : (typeof data.priceMod === "number" ? [{ day: data.day || 1, mod: data.priceMod }] : []),
    notice: data.notice || null
  })
};

export function migrate(raw){
  if(!raw || typeof raw !== "object") return raw;
  let data = raw;
  let v = typeof data.__v === "number" ? data.__v : 2;
  if(v > STORAGE_VERSION) return data;           // 未来版本：原样交回，避免写坏
  while(v < STORAGE_VERSION){
    const step = MIGRATIONS[v];
    if(!step) break;
    data = step(data);
    v = data.__v || v + 1;
  }
  data.__v = STORAGE_VERSION;
  return data;
}
