/* 版本号：首页角标、更新日志、决策日志导出都会用到。
   单一来源：直接读根目录 package.json 的 version（4.6.1 → v4.6.1），
   与 server/app.js 的 /api/health 同源，不在代码里再写第二份版本号。 */
import pkg from "../package.json";

if(!pkg || !pkg.version) throw new Error("package.json 缺少 version");
const VERSION = "v" + pkg.version;

export { VERSION };
