/* 游戏逻辑与界面之间的唯一反向通道。
   game/ 不 import ui/，需要界面反馈时调用这里注册的函数；
   由 main.js 在启动时注入（route / toast / shake），保持同步调用，行为与 v2.7 一致。
   以后接服务端时，也可以在这里挂「状态变更上报」而不污染规则层。 */
export const hooks = {
  route(){},
  toast(){},
  /* shake(selector, key)：由界面层查 DOM 并抖动 */
  shake(){}
};
