/* 全局对局状态：唯一可变绑定点。
   读：import { S } from "./state.js"（ESM 活绑定，永远拿到最新对象）
   写：只能调用 setS()，避免各模块各自持有副本。 */
let S = null;

export function setS(next){ S = next; }
export { S };
