# SPEC_VERIFY_GATE · 专职批评与验收官 `qa-v36-all-phase-c` 执行蓝图（三层流水线）

> 本文件专供独立专职批评验收官 **`qa-v36-all-phase-c`**（`--worktree new-child --keep-open --agent antigravity`）执行。

---

## 1. 批评官铁律与授权边界
1. **只批评、只实测，不包办大段代码**：发现逻辑缺陷、视觉缺失、外链/位图/禁词/对比度超标或契约漂移时，严禁替施工分支重写大段代码，直接给出冷血、可复现的 `REJECT` 批评清单（精确到 `文件:行号 + 违背条款 + 失败命令/报错 + 整改要求`）发回 Master 打回原施工分支返工（每路最多 1 轮）；仅允许顺手秒修极微小 1~3 行拼写/缺 import/单个数字对齐。
2. **长日志截断控上下文（≤ 100K）**：所有重构建/测试/签发命令重定向至 `$env:TEMP\qa-pc-*.log`，只读退出码与最后 40 行/报错行。
3. **只复测失败项**：返工复检或修小错后只重跑上次失败的那 1 条命令（如某 1 套模板 `sign:manifest --project <id>`），严禁重跑已绿门禁。
4. **唯一独占资源执行者**：动态端口起服与 Playwright 审图全部在 `qa-v36-all-phase-c` 单线程执行，绝不碰常驻 `4360/4361`，验完立刻关停临时进程并删临时图。

---

## 2. 铁面批评检查清单（每路 `git merge` 前后必查）
- [ ] 白名单零越界（`git diff --name-only HEAD..<branch>`）
- [ ] `template.html` 零改动、`apps/workbench/server/**` 零改动、`.kaiwu-data/**` 零入库
- [ ] 源码零 `https?://` 外链（除 SVG `xmlns`，**重点严查 `fluxbeam-kinetix`！**）
- [ ] 零位图贴皮、零面向用户禁词、CSS 零 `!important`、零锁区 `position: fixed`
- [ ] `data-charts-12` 与 `live-activities` 未误启 `kit` 域且 `reducedMotion` 停用 `rAF`
- [ ] 严格贴合 `SPEC_00` 第 2 节全部符号名、`euCount`、`tokenCount`、锚点与选择器

---

## 3. Tier 0 · 随到随检（每路合入 `qa-v36-all-phase-c` 即跑，严控 ≤ 60 秒）

| 施工分支 | 合入条件 | Tier 0 命令（≤ 60 秒） | 判定 |
|---|---|---|---|
| `pc-01-collab-triad` | 无前置，先到先合 | 核白名单 + `git merge --no-ff` + 校验 `v34-amie-collab`(22)/`v34-weeksync-paper`(22)/`v34-daylight-eink`(22) `auditContractSemantics === 100/100` & 0 裸名 & 0 外链 + `pnpm --filter @kaiwu/registry typecheck` | PASS / REJECT |
| `pc-02-brand-optics` | 无前置，先到先合 | 核白名单 + `git merge --no-ff` + 校验 `v34-knob-hardware`(18)/`v34-nogood-brutal`(18)/`fluxbeam-kinetix`(20) `auditContractSemantics === 100/100` & 0 裸名 & **0 `https?://` 外链** + `pnpm --filter @kaiwu/registry typecheck` | PASS / REJECT |
| `pc-03-matrix-galleries` | 无前置，先到先合 | 核白名单 + `git merge --no-ff` + 校验 `v34-data-charts-12`(18)/`v34-live-activities`(18) `auditContractSemantics === 100/100` & 无 `kit` 域 & 0 裸名 & 0 外链 + `pnpm --filter @kaiwu/registry typecheck` | PASS / REJECT |
| `pc-04-wire-32-full` | **须待 1/2/3 全部 PASS 并合入后再合入** | 核白名单 + `git merge --no-ff` + 校验 `manifest.json` 32/32 `v36-dual` & 0 `legacy-html` + `pnpm --filter @kaiwu/registry typecheck` | PASS / REJECT |

---

## 4. Tier 1 · 终局跨模块联调与最后 8 套签发实拍（仅末路 `pc-04-wire-32-full` PASS 后跑 1 次）

| 编号 | 验收项 | 精确命令 / 方式 | 必须通过断言 |
|---|---|---|---|
| **T1-C01** | 全仓红线零污染 | `git diff --name-only main..HEAD -- '**/template.html' 'apps/workbench/server/**' '.kaiwu-data/**'` | 输出为空 |
| **T1-C02** | 编译、全仓单测与构建 | `pnpm typecheck`、`pnpm test`（含 51 组件 / 32 壳层 `registry.test.ts` 与 `mcp.test.ts` 自建 legacy fixture）、`pnpm build` | 全部退出码 0 |
| **T1-C03** | 全仓 32/32 语义与 19 项架构硬守卫 | `pnpm audit:semantics` + `pnpm check:arch` | **32 / 32 全部 100/100 Pass**；**19 / 19 架构守卫全绿** |
| **T1-C04** | 最后 8 套双产物 Ed25519 Tier 2 签发 | `pnpm sign:manifest --project v34-amie-collab,v34-weeksync-paper,v34-daylight-eink,v34-knob-hardware,v34-nogood-brutal,fluxbeam-kinetix,v34-data-charts-12,v34-live-activities` | 8/8 `[PASS]`（离线 HTML + 脱壳 React 19 双产物全过 Tier 2 与等价因果回放），提交 8 份 `witness.json` + `manifest.json` |
| **T1-C05** | MCP 10 工具协议与 32/32 清单验真 | `pnpm verify:gate:mcp` + 快速 Stdio 校验 `kaiwu_templates_list(format:'v36-dual') === 32` 且 `legacy-html === 0`、51 枚组件、32/32 离线验签全绿 | 退出码 0 |
| **T1-C06** | 动态端口工作台实机验真 + 8 张肉眼审图 | 动态端口 `0` 起服（绝不碰 `4360/4361`），Playwright 依次切至最后 8 套并截图，实测 3 套协作侧栏 + FluxBeam 路由点击精准选中左树 L4 节点；`read_file` 逐张审阅 8 张 PNG 后关停进程并删临时图 | 8/8 HTTP 200、0 报错、0 错级、0 裸名、0 白屏/截断/溢出/低对比 |

---

## 5. Tier 2 · 全仓 32/32 历史回归门禁（按封板需求决定是否加跑）
- 历史核心回归：`pnpm verify:gate:w12`、`pnpm verify:gate:w34`、`pnpm verify:gate:p2`（验证 32/32 零 `legacy-html` 下所有历史门禁零回归，预计 ~3 分钟，**本轮为 32/32 最终封板，Tier 1 全绿后顺手跑这 3 条历史回归即可！** 至于耗时 20+ 分钟的 32 套全量 `bench:dual` 与 `verify:gate` 全量 160 张截图，因新 8 套已由 `T1-C04` 双产物 Tier 2 实测 + `T1-C06` 动态端口全套实拍覆盖，可留待用户显式点名再跑，不阻塞封板！）。

---

## 6. 二元裁决输出格式
- 单分支裁决：`[VERDICT: PASS | <branch> | merge=<sha> | Tier0 exit=0]` + 3 行摘要；或 `[VERDICT: REJECT | <branch>]` + 逐条 `文件:行号 | 违背条款 | 报错 | 整改要求`。
- 终局放行：`[VERDICT: ALL PASS | qa-v36-all-phase-c | HEAD=<sha>]` + 4 路合入记录 + T1-C01~C06 及 w12/w34/p2 真实退出码与实测摘要（确认已关停临时进程且 `git status --short` 干净）。
