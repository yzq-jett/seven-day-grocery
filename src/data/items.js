/* 货品数据已外置到 items.json（v4.2）：
   - 运行时装进同一个对象，游戏逻辑拿到的仍是 { id: item }；
   - tools/check-content.js 在每次构建前校验字段、场景与来源；
   - tools/editor.html 是本地编辑器，改完下载 JSON 覆盖本文件即可。
   本文件只保留五档状态的中文标签与说明，避免文案散落在界面层。 */
import ITEMS from "./items.json" with { type: "json" };

const TRUTH_LABEL = {safe:"安全", borderline:"临界", microbe:"变质 · 微生物型", toxin:"变质 · 毒素型", lethal:"致命 · 无解药"};
const TRUTH_DESC = {
  safe:"状态正常。",
  borderline:"处于临界状态：时间与温度会放大风险。",
  microbe:"已变质，存在微生物繁殖；充分加热能灭活。",
  toxin:"已变质，已产生毒素；加热不能去除。",
  lethal:"致命风险：这类毒素没有解药。"
};

/* 科普依据数据见 sources.js（外置以控制体积，并纳入离线缓存） */

export { TRUTH_LABEL, TRUTH_DESC, ITEMS };
