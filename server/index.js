/* v4.3 服务入口：一个进程、一个端口，同时托管 dist 与 /api。
   启动：npm run build && npm start        （默认 http://127.0.0.1:8080）
   环境变量：
     PORT                 端口，默认 8080
     HOST                 监听地址，默认 0.0.0.0
     QCR_DIST             静态目录，默认 ./dist
     QCR_DATA_DIR         JSON 存档目录，默认 ./data
     QCR_DATA_FILE        直接指定 JSON 存档文件（优先于 QCR_DATA_DIR）
     QCR_STORE=memory     强制内存存储（重启即清空，界面会提示「本期榜单仅本机」）
     QCR_KV_REST_URL      Upstash / Vercel KV 等 REST 型 KV 地址
     QCR_KV_REST_TOKEN    KV 令牌
     QCR_KV_KEY           KV 里的键名，默认 qcr:v43:data
     QCR_TRUST_PROXY=1    在反向代理后取 X-Forwarded-For 做限流
     QCR_AI_BASE_URL      v4.4 可选：OpenAI 兼容接口地址（如 https://api.openai.com/v1）
     QCR_AI_API_KEY       模型密钥，只在服务端使用，不返回前端
     QCR_AI_MODEL         教练 / 店长 / 复盘模型名，默认 gpt-4o-mini
     QCR_AI_VISION_MODEL  视觉模型名，默认同 QCR_AI_MODEL
     QCR_AI_VISION=0      单独关闭视觉识别
     QCR_AI_TIMEOUT_MS    模型请求超时，默认 20000
   密钥只从环境变量读，仓库里不写任何令牌；可参考根目录 .env.example（仅变量名与说明）。 */

import http from "node:http";
import path from "node:path";
import { createApp } from "./app.js";
import { createStore } from "./store.js";

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const distDir = path.resolve(process.env.QCR_DIST || "dist");
const store = await createStore(process.env);
const server = http.createServer(createApp({ distDir, store }));

server.listen(PORT, HOST, () => {
  console.log(`[qcr] ${HOST}:${PORT} · dist=${distDir} · store=${store.kind}${store.persistent ? "" : "（非持久，重新部署即清空）"}`);
});

function shutdown(sig){
  console.log(`[qcr] 收到 ${sig}，正在关闭`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
