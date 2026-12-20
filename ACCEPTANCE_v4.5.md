# v4.5 验收清单 · 可上线收口

> 日期：2026-12-19
> 环境：Linux · Node v22.23.4（兼容 Node 20+）· 无头 Chrome 157
> 默认无 AI 环境变量（AI 路径用 `fakeAI` 桩验证；另有一次 `deepseek-chat` 真实调用记录，见 `AI_TEST_RESULT.md`，Key 未落盘）。
> 基线：v4.4 可正常游玩；本轮不改玩法、不改存档键，升级替换文件即可。

## 一、桌面首页构图（P0）

- [x] 纸签宽度改为 `clamp(440px, 32vw, 580px)`：1920×1080 实测 584.3×504.2（30.4% 视口宽，原 22.6%）
- [x] 1440×900 纸签 465.1×497.5（32.3% 宽）；1280×720 矮屏收敛 442.2×257.2（34.5% 宽）
- [x] 桌面栅格：`≥1024px` 底层整屏主视觉 + 左下纸签/木牌列 + 右下快捷入口/任务卡
- [x] 任务卡进首屏：1920 y 748–989、1440 y 568–809、1280 y 391–641（均 ≤ 视口高）
- [x] 开张木牌在首屏且可点：1920 953–1043、1440 774–863、1280 618–698；`elementFromPoint` 命中 `#startBtn`
- [x] 菜单键可点、未被遮挡；`elementFromPoint` 命中 `#homeMenuBtn`
- [x] 四尺寸无重叠：纸签/木牌/任务卡/顶栏 9 组矩形相交检测全 false
- [x] 四尺寸无横向滚动；文档高 1080 / 900 / 720 / 1375
- [x] 矮屏兜底：`≥1024 且 max-height:760` 收敛纸签与季节四列；`max-height:640` 隐藏页脚说明
- [x] 主视觉 1600×900（16:9）：黑板 y=110.9（1920）/ 92.4（1440）/ 73.9（1280），均低于顶栏底 68，未被裁切、不与菜单键相交
- [x] 手机 390×844 未回退：纸签 366×260.1、y 497.9，木牌 763–832，与 v4.4 基线一致
- [x] 手机矮屏修补：390×667 / 360×640 / 320×568 纸签与木牌无重叠（原 4.8px 重叠）
- [x] 抽查 1024×768、1366×768、768×1024、414×896 无重叠、无横向滚动
- [x] 首页截图与量测：`audit/v45/home-1920x1080.png`、`home-1440x900.png`、`home-1280x720.png`、`home-390x844.png`、`measure.json`

## 二、AI 文案降级与真实调用

- [x] 未配置模型且服务端可达：教练徽标与说明显示「接口已接好，当前未配置模型」，不暗示真实模型已上线
- [x] 拍照辅助同样显示「接口已接好，当前未配置模型」，摘要写明不会假装识别成功
- [x] 仅配对话模型未配视觉模型：显示「当前未配置视觉模型 · 手动兜底」
- [x] 离线 / 断 API：显示「本地检索 · 离线」/「未连接服务端 · 手动兜底」，手动兜底可用
- [x] 截图：`audit/v45/coach-no-model.png`、`audit/v45/photo-no-model.png`
- [x] 真实调用一次（`deepseek-chat`）：`/api/ai/status` → `mode:"ai", chat:true, vision:false, model:"deepseek-chat"`，响应无 key/token/secret 字段
- [x] 真实 `/api/coach`（番茄裂口）：HTTP 200、`mode:"ai"`、0.90s、引用 `S9` 的 `quote` 与 `src/data/sources.js` 原文一致、`rejected:1`
- [x] 真实护栏（这筐裂口番茄到底能不能吃？）：HTTP 200、`mode:"guard"`、`refused:true`、4.85ms，模型未被调用
- [x] 连续第二问（花生黄曲霉毒素）：HTTP 200、`mode:"local-fallback"`（模型输出未被采纳，回退本地）；无 401/402/429/超时
- [x] 测试期间 `deploy-node/data/` 为空（无图片、无问答落盘）；日志与响应不含 Key（Key 仅进程环境变量，测试后停进程并 `unset`）
- [x] 真实调用说明：`AI_RUNBOOK.md`；实测记录：`AI_TEST_RESULT.md`

## 三、服务端修正

- [x] `/api/coach` 在 `mode:"local-fallback"` 时返回 `reason:"ai_insufficient"`（不再被本地 `answer()` 的 `reason:""` 覆盖）
- [x] 测试断言：`fakeAI` 返回 `insufficient:true` → `mode === "local-fallback"` 且 `reason === "ai_insufficient"`
- [x] `/api/health` 的 `version` 读取 `package.json`（`4.5.0` → `"v4.5"`），不再写死
- [x] 前端 `VERSION` 同源读 `package.json`：首页角标、更新日志、决策日志显示 `v4.5`
- [x] 测试断言：`/api/health` → `version === "v4.5"`
- [x] 根 `package.json`、`package-lock.json`、`deploy-node/package.json` 版本统一为 `4.5.0`
- [x] 未改玩法、未改 `STORAGE_VERSION(4)` 与任何 localStorage / `data/store.json` 结构

## 四、一键部署包与同步脚本

- [x] `deploy-node/` 只含运行所需：`dist/`、`server/`、6 个运行时 `src` 模块、精简 `package.json`（仅 `start`、`engines.node >=20`、无 devDependencies）、`README.md`
- [x] 共 35 个文件 / 724,375 字节；`deploy-node/data/` 不随包分发
- [x] `tools/build-deploy-node.js` + `npm run build:deploy` 生成部署包；`npm run check:deploy` 校验通过（35 个文件）
- [x] 生成后 `diff -rq dist deploy-node/dist`、`diff -rq server deploy-node/server`、6 个 `src` 模块逐一比对一致
- [x] `deploy-node/README.md` 与根 `README.md` 写明 `npm run build:deploy` / `npm run check:deploy`
- [x] 部署包实测（`PORT=8124 npm start`）：`ss` 显示监听 `0.0.0.0:8124`；`/` 200、`/manifest.webmanifest` 200、`/sw.js` 200、`/api/health` 200、`/api/ai/status` 200
- [x] `/api/health` 返回 `{"ok":true,"version":"v4.5","storage":"file","persistent":true,...}`
- [x] `.gitignore`：`/data/`、`/deploy-node/data/` 生效；`src/data/` 与 `deploy-node/src/data/` 不被忽略；`!deploy-node/dist/` 生效

## 五、回归

| 项 | 命令 / 方式 | 结果 |
|---|---|---|
| 数据校验 | `npm run validate` | 通过（22 文件 / 596,100 字节；单文件 526,718 字节） |
| 平衡模拟 | `npm run simulate` | 通过 |
| 冒烟 | `npm run test:smoke` | **41/41**（含 1920/1440/1280 布局断言；控制台 0 错误） |
| API | `npm run test:api` | **63/63** |
| 断 API 降级 | `npm run test:degrade` | **25/25** |
| 教练评测 | `npm run eval:coach` | 31/31（引用 18/18、拒答 13/13、编造 0） |
| 桌面四尺寸 | Chrome headless 实测 | 无重叠、无横向滚动、开张木牌与任务卡首屏可见、控制台 0 错误 |
| 抽屉遮挡 / 判断路径 | `test:smoke` | 滚动后关闭键最上层、Esc 关闭、dialog/aria-modal、五个处置按钮 ≥44px 全 PASS |
| PWA 离线 | SW 接管后断网重载 | 首页正常、开张/菜单在、无横向滚动、控制台 0 错误 |
| 单文件 `file://` | `dist-single/index.html` | 首页渲染、点开张进入 5 个处置、控制台 0 错误 |

## 六、发布包与文档

- [x] `seven-day-grocery-v4.5.zip`：源码 + `dist/` + `dist-single/` + `deploy-node/` + 文档；不含 `node_modules/`、`.git/`、旧 zip
- [x] `seven-day-grocery-v4.5-deploy-node.zip`：只含 `deploy-node/` 内容（解压即部署包，不含 `data/` 与 `node_modules/`）
- [x] `UPDATE_v4.5.md`：v4.4→v4.5 差异、升级方式（替换文件即可、存档键不变）、回滚方式
- [x] `ACCEPTANCE_v4.5.md`：本文件
- [x] 未写参赛帖，未改 README / 文档中的赛道内容；未 push、未动 master

## 七、仍未解决（不阻断上线，已写入 UPDATE_v4.5.md）

- 真实模型对「只输出 JSON + 原文引用」的遵循不稳定（实测第二问回退 `local-fallback`），生产需抽样监控并另建真实模型评测集
- 视觉接口仍只跑过桩；拍照辅助不是疾病识别，无准确率数据
- 1024–1199 窄桌面快捷入口副标题折行；1440×900 案板右侧被纸卡部分遮挡
- 容器持久化（挂载 `data/` 或 KV）需在目标云平台确认
