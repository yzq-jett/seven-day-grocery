/* 版本号：首页角标、更新日志、决策日志导出都会用到。
   统一读根目录 package.json（4.5.1 → v4.5.1），与 server/app.js 的 /api/health 同源，升级不再漏改。 */
import pkg from "../package.json";

const VERSION = "v" + String(pkg.version || "4.5.1");

export { VERSION };
