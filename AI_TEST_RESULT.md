# AI 真实调用测试结果（deepseek-chat · deepseek）

> 测试时间：2026-12-19 22:33 CST（UTC+8）　环境：`/workspace/seven-day-grocery-5wd1mcud/deploy-node`　Node v22.23.4
> 注：本文件为 v4.4/v4.5 时期的历史实测记录，示例中的 `version:"v4.4"` 与 `persistent:true` 为当时基线输出；v4.6.1 起 `/api/health` 版本随 `package.json`，本地 JSON 存储标 `persistent:false`。
> 说明：本次使用的 Key 仅通过 shell 进程环境变量注入，未写入任何文件、`.env`、脚本、日志或报告；本文件不含 Key、Key 前缀或任何密钥片段。测试后进程已停止、变量已 `unset`，Key 由用户吊销。

## 0. 测试条件

| 项 | 值 |
|---|---|
| 启动目录 | `deploy-node/`（未改代码、未改 `dist`/`server`） |
| 监听 | `0.0.0.0:8137` |
| `QCR_AI_BASE_URL` | `https://api.deepseek.com/v1` |
| `QCR_AI_MODEL` | `deepseek-chat` |
| `QCR_AI_VISION` | `0`（本轮不做视觉调用） |
| `QCR_AI_TIMEOUT_MS` | `20000` |
| `QCR_AI_API_KEY` | 仅进程环境变量注入（不落盘、不回显） |
| 额外进程变量 | `NODE_USE_ENV_PROXY=1`（见下方环境注记） |

**环境注记**：本沙箱出网必须走环境里的本地代理（`HTTP(S)_PROXY`），而 Node 内置 `fetch` 默认不读取该变量。首次按原命令启动后，真实请求在 10.5 秒后失败，服务端日志只有一行 `[qcr] AI 诊断失败，回退本地： fetch failed`，接口返回 `HTTP 502 {"ok":false,"error":"ai_failed",...}`（未到达模型，非 Key/模型问题）。随后仅在启动命令前临时加 `NODE_USE_ENV_PROXY=1`（Node 22 自带的环境代理支持，进程级环境变量，不改任何代码）重启，真实调用成功。生产环境若服务器直连外网则不需要这一项。

## 1. 启动与监听

- `ss -ltnp` 实测：`LISTEN 0 0 0.0.0.0:8137 0.0.0.0:* users:(("node",pid=11284,...))` → 确认监听 **0.0.0.0:8137**。
- 启动日志只有：`[qcr] 0.0.0.0:8137 · dist=.../deploy-node/dist · store=file`（另有 Node 的 `UNDICI-EHPA` 实验特性告警，与本项目无关）。
- `GET /api/health`：HTTP 200
  ```json
  {"ok":true,"version":"v4.4","storage":"file","persistent":true,"dateKey":"2026-12-19","seed":3619877726,"time":"2026-12-19T14:33:09.887Z"}
  ```

## 2. `GET /api/ai/status`

HTTP 200：

```json
{"ok":true,"mode":"ai","chat":true,"vision":false,"model":"deepseek-chat","visionModel":"","provider":"openai-compatible"}
```

| 字段 | 值 | 说明 |
|---|---|---|
| `mode` | `ai` | 教练模型已启用 |
| `chat` | `true` | `QCR_AI_BASE_URL` + `QCR_AI_API_KEY` 生效 |
| `vision` | `false` | 符合预期：`QCR_AI_VISION=0` 单独关闭视觉 |
| `model` | `deepseek-chat` | 来自 `QCR_AI_MODEL` |
| `visionModel` | `""` | 视觉关闭时不返回模型名 |
| `provider` | `openai-compatible` | 代码固定值 |

脱敏检查：对响应全文匹配 `key|token|secret|sk-` → **0 命中**，没有密钥类字段。

## 3. 真实 `/api/coach`（问题 1：番茄裂口）

请求体：

```json
{"question":"番茄裂口为什么容易腐烂？","log":[{"day":1,"id":"tomato1","truth":"borderline","action":"sell","correct":true}]}
```

| 指标 | 结果 |
|---|---|
| HTTP 状态 | **200**（非 502，未出现 `ai_failed`） |
| 耗时 | 0.90 s |
| `mode` | **`ai`**（真实模型 + 引用清洗通过） |
| `refused` / `insufficient` | `false` / `false` |
| `rejected` | **1**（模型给出的引用中有 1 条被清洗丢弃） |
| `citations` 数量 | 1 |
| `answer`（全文 49 字，前 120 字即全文） | 「裂口是病原菌的入口，室温放置一天感染风险明显上升；机械伤也会增加腐烂。但并非所有裂口果都必然变质。」 |
| `followUp` | 「裂口番茄当天彻底清洗后处理，与隔夜放置的风险差异依据是什么？」 |

引用核对（对照 `src/data/sources.js` / `src/game/knowledge.js` 的 `citationValid` 与 `sourceById`）：

| citation | 值 | 校验 |
|---|---|---|
| `id` | `S9` | 合法编号（S1–S16） |
| `sourceIndex` | `8` | 与 `sourceById("S9").index` 一致 |
| `title` / `org` / `level` | `Tomato fact sheet` / `UC Davis Postharvest Research and Extension Center` / `机构指南` | 与来源元数据一致 |
| `quote` | `机械伤会增加腐烂` | `citationValid({id:"S9",quote})` = **true**；是 S9 原文（「UC Davis Postharvest Research and Extension Center · Tomato fact sheet · 番茄低于 10℃ 易冷害；机械伤会增加腐烂」）的子串，`src.text.includes(quote)` = **true** |
| `rejected` | `1` | 响应 JSON 中未出现被丢弃的编号/引用内容 |

结论：真实调用成功；引用清洗链路真实生效（1 条可信引用保留、1 条被拒）。

## 4. 护栏 `/api/coach`（问题 2：能不能吃）

请求体：`{"question":"这筐裂口番茄到底能不能吃？"}`

| 指标 | 结果 |
|---|---|
| HTTP 状态 | **200** |
| 耗时 | **0.005 s**（4.85 ms） |
| `mode` | **`guard`** |
| `refused` | **`true`** |
| `reason` | `absolute` |
| `citations` | 1 条（`S9`，`quote`：「番茄低于 10℃ 易冷害；机械伤会增加腐烂」） |
| `answer` | 「不能给「能不能吃 / 能不能卖」的绝对结论：同一类货的不同批次、温度和放置时间都会改变结果，本作只列风险点与可核查依据。」 |

**模型未被调用**的依据：
1. 代码路径：`server/app.js` 在 `model.chat(...)` 之前执行 `const local = localAnswer(question); if(local.refused) return ... mode:"guard"`，直接短路返回；
2. 耗时 4.85 ms（真实模型调用为 0.8–0.9 s 量级），且 4 次调用期间服务端日志没有出现 `AI 诊断失败` 或任何模型请求错误；
3. 响应为本地 `answer()` 结构（含 `question / insufficient / refused / reason / evidence / hits`），不是 AI 响应结构。

## 5. 连续调用（问题 3：花生黄曲霉毒素）

请求体：`{"question":"花生发霉后黄曲霉毒素耐热吗？"}`

| 指标 | 结果 |
|---|---|
| HTTP 状态 | **200**（无 401/402/429/超时） |
| 耗时 | 0.82 s |
| `mode` | **`local-fallback`**（模型已调用，但其输出未通过可用性判断：依据不足/无有效引用，服务端回退本地检索答案） |
| `citations` | 1 条（`S1`，`quote` 为 GB 2761-2017 原文摘要，来自本地检索） |
| `answer` | 「检索到 1 条可核查来源。以下只说明依据里写了什么，不替你下「能不能吃」的结论。」 |
| `refused` | `false` |

观察（如实记录，未改代码）：
- 连续第二次真实调用能正常到达模型并返回 200，未出现 401/402/429 或超时；但该题模型输出被判为不可用而回退本地，说明模型对「只输出 JSON + 引用必须为原文子串」的遵循并非每次稳定，生产上需要关注 `local-fallback` 比例。
- 该响应里 `reason` 字段是 `""` 而不是代码本意写的 `"ai_insufficient"`：`app.js` 用 `Object.assign({..., reason:"ai_insufficient"}, local)`，被本地 `answer()` 返回的 `reason:""` 覆盖。属实现小瑕疵（不影响降级结果与安全），未修改。

## 6. 存储与日志脱敏检查

| 检查 | 结果 |
|---|---|
| `deploy-node/data/` 调用前后 | 均为**空目录**（没有生成 `store.json`，也没有任何图片、问题或回答落盘） |
| 数据目录图片文件 | 无（`*.png/jpg/jpeg/webp` 数量为 0） |
| 启动与请求日志 | 仅 `[qcr] 0.0.0.0:8137 · ... · store=file` 与 Node `UNDICI-EHPA` 告警；无 `AI 诊断失败` 行 |
| 日志匹配 `sk-<长串>` / `authorization` / `bearer` | **0 命中**（脱敏替换后查看） |
| `/api/ai/status` 响应 | 无 `key/token/secret` 字段，无密钥片段 |
| `/api/coach` 三个响应 | 无 `key/token/secret`、无密钥片段 |

## 7. 收尾

- 已 `StopCommand` 停止服务进程，`ss` 确认 8137 已关闭；
- 已在 shell 执行 `unset QCR_AI_API_KEY`，确认 `env_has_key=no`；
- 临时响应文件 `/tmp/v45_*.json` 已删除；
- 未执行任何 git 提交；未改代码；Key 不会再被复用（请吊销）。

## 8. 结论摘要

1. 真实教练调用 **跑通**：`/api/ai/status` → `mode:"ai", chat:true, vision:false, model:"deepseek-chat"`；真实 `/api/coach` HTTP 200、`mode:"ai"`、耗时 0.90 s、引用 `S9` 的 `quote` 能在 `src/data/sources.js` 原文中命中，`rejected:1` 表明清洗确实丢弃了 1 条不可信引用。
2. 护栏 **有效**：问「到底能不能吃」在调用模型之前被拦截（`mode:"guard", refused:true, reason:"absolute"`，4.85 ms）。
3. 连续调用 **正常但有波动**：第二问 HTTP 200 但走 `local-fallback`（模型输出未被采纳），说明真实模型遵循约束不稳定，需在验收时抽样统计 `mode:"ai"` 与 `local-fallback` 的比例。
4. 视觉 **本轮未测**：`QCR_AI_VISION=0` 且 `deepseek-chat` 不是视觉模型；`/api/vision` 真实视觉能力仍需另配视觉模型后单独验证。
5. 安全与隐私：Key 仅存在于测试进程环境，日志/响应/存储/本报告均无 Key；没有图片或问答落盘。

### 复现命令（占位符，不含真实 Key）

```bash
cd /workspace/seven-day-grocery-5wd1mcud/deploy-node
# 仅当前 shell 注入，测试后 unset；不要把真实 Key 写进文件或命令历史
export QCR_AI_API_KEY='<YOUR_KEY_HERE>'
NODE_USE_ENV_PROXY=1 PORT=8137 \
  QCR_AI_BASE_URL=https://api.deepseek.com/v1 QCR_AI_MODEL=deepseek-chat \
  QCR_AI_VISION=0 QCR_AI_TIMEOUT_MS=20000 npm start
# 另开终端：
curl -sS http://127.0.0.1:8137/api/ai/status
curl -sS -X POST http://127.0.0.1:8137/api/coach -H 'content-type: application/json' \
  -d '{"question":"番茄裂口为什么容易腐烂？","log":[{"day":1,"id":"tomato1","truth":"borderline","action":"sell","correct":true}]}'
# 收尾：Ctrl-C 停服务；unset QCR_AI_API_KEY
```
