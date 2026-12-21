/* v4.3 存储适配器（v4.6.1 起区分「本实例临时存储」与「外部 REST KV 持久存储」）
   三种实现，接口一致：read() 取整份数据，mutate(fn) 读改写（单进程内串行）：
     - FileStore   默认：本地 JSON 文件（临时文件 + fsync + rename 原子替换）；
                   FunctionWeb 容器无持久磁盘，重新部署即清空，因此 persistent=false；
     - KvStore     环境变量接外部 REST KV（Upstash / Vercel KV 等兼容协议），persistent=true；
     - MemoryStore 没有可写目录或 QCR_STORE=memory 时的兜底（进程退出即丢），persistent=false。
   数据只有昵称、成绩与班级码，不存 IP、不存真实姓名、不存联系方式。 */

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

function emptyData(){
  return { v:1, createdAt:Date.now(), classes:{}, members:{}, scores:{} };
}
function clone(v){ return JSON.parse(JSON.stringify(v)); }
function normalize(raw){
  if(!raw || typeof raw !== "object") return emptyData();
  return Object.assign(emptyData(), raw, {
    classes: raw.classes && typeof raw.classes === "object" ? raw.classes : {},
    members: raw.members && typeof raw.members === "object" ? raw.members : {},
    scores: raw.scores && typeof raw.scores === "object" ? raw.scores : {}
  });
}

/* 串行队列：同一实例内的读改写不并发，避免丢更新 */
function enqueue(store, fn){
  const run = store._chain.then(fn, fn);
  store._chain = run.catch(() => {});
  return run;
}

export class MemoryStore {
  constructor(){
    this.kind = "memory";
    this.persistent = false;
    this._data = emptyData();
    this._chain = Promise.resolve();
  }
  async read(){ return enqueue(this, async () => clone(this._data)); }
  async mutate(fn){
    return enqueue(this, async () => {
      const data = clone(this._data);
      const out = await fn(data);
      this._data = data;
      return out;
    });
  }
  async close(){}
}

export class FileStore {
  constructor(file){
    this.kind = "file";
    /* 本地文件只保证当前实例内可读；容器重建 / 重新部署后磁盘清空，不能声称已持久化 */
    this.persistent = false;
    this.file = file;
    this._data = null;
    this._chain = Promise.resolve();
  }
  async init(){
    await fs.mkdir(path.dirname(this.file), { recursive:true });
    await this._load();
    return this;
  }
  async _load(){
    if(this._data) return this._data;
    try{
      const raw = await fs.readFile(this.file, "utf8");
      this._data = normalize(JSON.parse(raw));
    }catch(e){
      if(e && e.code !== "ENOENT") console.warn("[qcr] 存档文件读取失败，按空库启动：", e.message);
      this._data = emptyData();
    }
    return this._data;
  }
  async _save(){
    const body = JSON.stringify(this._data);
    const tmp = `${this.file}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
    const fh = await fs.open(tmp, "w");
    try{
      await fh.writeFile(body, "utf8");
      await fh.sync();
    }finally{
      await fh.close();
    }
    await fs.rename(tmp, this.file); // 同目录 rename 是原子的：读者要么看到旧档，要么看到新档
  }
  async read(){ return enqueue(this, async () => clone(await this._load())); }
  async mutate(fn){
    return enqueue(this, async () => {
      const data = clone(await this._load());
      const out = await fn(data);
      this._data = data;
      await this._save();
      return out;
    });
  }
  async close(){}
}

/* REST 型 KV：Upstash / Vercel KV 的命令式接口
   GET  {url}/get/{key}  → { result: "<json 字符串>" | null }
   POST {url}  body ["SET", key, value] → { result: "OK" } */
export class KvStore {
  constructor({ url, token, key }){
    this.kind = "kv";
    this.persistent = true;
    this.url = String(url).replace(/\/+$/, "");
    this.token = token || "";
    this.key = key || "qcr:v43:data";
    this._data = null;
    this._chain = Promise.resolve();
  }
  _headers(){
    const h = { "content-type":"application/json" };
    if(this.token) h.authorization = `Bearer ${this.token}`;
    return h;
  }
  async _cmd(args){
    const res = await fetch(this.url, {
      method:"POST",
      headers:this._headers(),
      body:JSON.stringify(args),
      signal:AbortSignal.timeout(8000)
    });
    if(!res.ok) throw new Error(`KV 命令失败：HTTP ${res.status}`);
    const data = await res.json();
    return data ? data.result : null;
  }
  async _load(){
    if(this._data) return this._data;
    let raw = null;
    try{
      const res = await fetch(`${this.url}/get/${encodeURIComponent(this.key)}`, {
        headers:this._headers(), signal:AbortSignal.timeout(8000)
      });
      if(res.ok){
        const data = await res.json();
        raw = data ? data.result : null;
      }else{
        raw = await this._cmd(["GET", this.key]);
      }
    }catch(e){
      raw = await this._cmd(["GET", this.key]);
    }
    try{ this._data = raw ? normalize(JSON.parse(raw)) : emptyData(); }
    catch(e){ this._data = emptyData(); }
    return this._data;
  }
  async _save(){
    await this._cmd(["SET", this.key, JSON.stringify(this._data)]);
  }
  async read(){ return enqueue(this, async () => clone(await this._load())); }
  async mutate(fn){
    return enqueue(this, async () => {
      const data = clone(await this._load());
      const out = await fn(data);
      this._data = data;
      await this._save();
      return out;
    });
  }
  async close(){}
  /* v4.8 多键 REST KV：榜单按日期分键、班级元数据、AI 缓存各自独立键。
     只有真正的 REST KV 才有这三项能力；FileStore / MemoryStore 不提供。 */
  async kvGet(key){
    let raw = null;
    try{
      const res = await fetch(`${this.url}/get/${encodeURIComponent(key)}`, {
        headers:this._headers(), signal:AbortSignal.timeout(8000)
      });
      if(res.ok){
        const data = await res.json();
        raw = data ? data.result : null;
      }else{
        raw = await this._cmd(["GET", key]);
      }
    }catch(e){
      raw = await this._cmd(["GET", key]);
    }
    if(raw == null || raw === "") return null;
    if(typeof raw === "object") return clone(raw);
    try{ return clone(JSON.parse(raw)); }
    catch(e){ return raw; }
  }
  async kvSet(key, value, ttlSeconds){
    const val = typeof value === "string" ? value : JSON.stringify(value);
    const args = ["SET", key, val];
    if(ttlSeconds && ttlSeconds > 0) args.push("EX", String(Math.floor(ttlSeconds)));
    await this._cmd(args);
    return true;
  }
  async kvDel(key){
    await this._cmd(["DEL", key]);
    return true;
  }
}

/* 工厂：QCR_STORE=memory 强制内存；有 KV REST 地址走外部 KV（唯一 persistent=true）；
   否则本地 JSON 文件（重新部署即清空，persistent=false）。
   文件目录不可写时退到内存，并在启动日志里说明——界面会据此提示「本期榜单仅本机」。 */
export async function createStore(env = process.env){
  const kvUrl = env.QCR_KV_REST_URL || env.QCR_KV_URL;
  const kvToken = env.QCR_KV_REST_TOKEN || env.QCR_KV_TOKEN;
  if(env.QCR_STORE === "memory") return new MemoryStore();
  if(kvUrl) return new KvStore({ url:kvUrl, token:kvToken, key:env.QCR_KV_KEY });
  const dir = env.QCR_DATA_DIR || path.resolve("data");
  const file = env.QCR_DATA_FILE || path.join(dir, "store.json");
  try{
    return await new FileStore(file).init();
  }catch(e){
    console.warn("[qcr] 数据目录不可写，退回内存存储（重启即清空）：", e.message);
    return new MemoryStore();
  }
}
