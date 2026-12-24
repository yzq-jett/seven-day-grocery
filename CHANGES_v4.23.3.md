# CHANGES_v4.23.3 · 收口版（版本 / 文档 / 测试 / 遗留）

- 分支：`feature/v4.23-depth`（基线 `5efe9b5`，未合并 `main`、未改 tag、未 push）
- 日期：2026-12-23
- 版本：`4.23.3`
- 详细记录：`docs/releases/v4.23.3.md`

## 一、版本与文档

- `package.json` / `package-lock.json` → `4.23.3`；`/api/health` 单一来源读取实测 `v4.23.3`。
- `tools/validate.js` 版本守卫 `4.12.1` → `4.23.3`，并新增 v4.23.3 模块 / 测试 / 文档 / CI 守卫。
- `src/data/changelog.js` 补齐 v4.14–v4.23.3（每版 1 条、3–6 个要点；首条 `v4.23.3`）。
- README / SUBMISSION_KIT / DEV_GUIDE / DEPLOY_SERVER / ARCHITECTURE / API / AI_RUNBOOK / `tools/deploy-node-README.md` 当前版本与测试数字全部对齐。
- 全局 grep `4.12.1|4.22|4.23.2` 剩余命中均属历史发布记录、changelog 旧条目、历史回归守卫、功能注释或历史表说明（详见发布记录第 2 节）；当前生效版本口径 0 残留。

## 二、v4.23.1 五条遗留结论

| # | 建议 | 结论 |
|---|---|---|
| 1 | 版本号未对齐 | 已修（版本 / changelog / 文档三项 commit） |
| 2 | M6 未记录 | 已修（试吃关记录当次选择并派生，旧档 / 旧回执兼容） |
| 3 | 390 四列换行 | 已修（≤480px 误区地图逐行卡片 + `data-label`，390/1440 冒烟） |
| 4 | 雷达总分混淆 | 已修（改「已出分项均分」，说明不是总分 / 排名，画布改「均分参考」） |
| 5 | egg 默认流程覆盖 | **登记到下一版**（本版不改玩法；先确认是流程缺陷还是测试缺口） |

## 三、新增测试与真实通过数

- 新增：`tools/test-foodclass.js`（16/16）、`tools/test-family-ledger.js`（23/23）、`tools/test-elder.js`（22/22）、`tools/test-depth.js`（22/22），合计 **83/83**。
- `tools/smoke.js` 新增 11 条 v4.23 关键 UI 断言：**233 → 242/242**。
- CI 增加：`test:v410` / `test:v411` / `test:foodclass` / `test:family-ledger` / `test:elder` / `test:depth`、`test:api`、`test:degrade`、`test:smoke`。
- 全量结果：`validate` 0（通过）、`test:smoke` 242/242、`test:api` 137/137、`test:degrade` 44/44、`test:v410` 19/19、`test:v411` 27/27、`test:foodclass` 16/16、`test:family-ledger` 23/23、`test:elder` 22/22、`test:depth` 22/22、`build` 0（93 modules / dist 22 文件 / 1,094,006 字节）、`build:single` 0（1,022,998 字节）、`check:deploy-deps` 0（13 模块）。

## 四、M6 修复

- 试吃关 / 大字版完成时写入既有 `qcr_trial_done`：`{"v":1,"done":true,"seen":1,"itemId":"apple1","basis":"...","action":"...","wrong":0|1,"at":...}`；旧值 `"1"` 仍可读（视为已完成、未记录选择）。
- 试吃关揭晓页显示「已记录本次判断」与 M6 提示；课堂记录 / 可选 `FC1-` 回执字段 `m6ts/m6tw` 携带 M6 观察；教师报告 M6 可显示试吃关来源，旧记录缺字段仍显示「未记录」不补 0。
- 证据：smoke 试吃关 M6 断言（`action:"discard", wrong:1`）、`test-foodclass`（回执校验 / 合并 / 报告）、`test-depth`（来源计数）、`test-elder`（新旧存储兼容）。

## 五、产物重建与 health

- `sh build.sh` → `deploy-node/` 46 文件 / 1,311,260 字节；`npm run check:deploy` 通过；`dist` 与 `deploy-node/dist` 逐文件一致。
- `sh run.sh`（无 KV / 无 Key）实跑 `/api/health`：

```json
{"ok":true,"version":"v4.23.3","storage":"file","persistent":false,"aiCache":"memory","aiCachePersistent":false,"dateKey":"2026-12-23","seed":3586469583,"time":"2026-12-23T14:27:02.419Z"}
```

- 产物哈希：
  - `dist-single/index.html`：`f132dd9da9e6e5cb28111d169a233167acb13c069af313f4bc5b0a409df2d921`
  - `deploy-node/package.json`：`93443b9a94b4b7981f90771b87862a226d884cb5ff0f5d2b5bf1ae58040f1392`
  - `deploy-node/server/index.js`：`1b26d17325ff5ad8a85985e48435d7d921fc06cfddf2e880853da56753268218`
  - `deploy-node/dist/index.html`：`753ea8326e409998bae955a3ed39262e99176c884a02528c86297c8c4f7affd9`

## 六、Commit 拆分（可单独 revert）

- `5f0973f` 版本：package / lock / validate 版本守卫
- `4e997ff` 文档：changelog 补齐 v4.14–v4.23.3
- `c2dd56e` 文档：README / SUBMISSION_KIT / 部署与开发文档对齐
- `48403e1` M6：试吃关记录 + M6 派生 + 兼容 + 四列 `data-label`
- `19d72d3` UI：390 四列折叠 + 雷达均分文案
- `0e7cbe1` 测试：4 个模块测试 + validate 新守卫 + v411 旧断言修正
- `0416cea` 冒烟：smoke v4.23 关键路径与 M6 断言
- `3c61bc3` CI：smoke / api / degrade / 模块测试步骤
- 本记录提交：发布记录、CHANGES 与产物哈希留痕

## 七、未做 / 下一版

- 不改新玩法、不改 AI 模型与提示词、不做视觉重做、不部署、不合并 `main`。
- egg 默认流程覆盖：登记下一版（需先确认流程缺陷 / 测试缺口）。
