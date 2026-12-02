# SPEC_CTRL_INTEGRATOR — 管控与验收总管指令书（`ctrl-v36-wave3-4`）

- **Change Slug**: `v36-wave3-4`
- **Status**: `Done`（合入 Commit `dba808bb144ba424f270e97ac589b41fb292aa90`，4 路互斥分支零冲突合入并全部释放清理）
- **你的角色**：**管控与验收总管（PM + 集成工程师 + QA 门禁官）**，运行于 `ctrl-v36-wave3-4` 独立可视化集成分支。
- **核心边界**：你不代写 4 路主体业务代码，不擅自修改 `SPEC_00_MASTER_CONTRACT.md` 冻结契约；专职并发调度、快验防越界、按序合入、解决少量跨包胶水、跑完完整 `SPEC_VERIFY_GATE.md`（含实拍视觉检查 Veltrix 路线 B 双产物截图！）并清理下级分支后回报 Master。

---

## 1. 前置准备（在起单前执行）

1. 确认当前分支是 `ctrl-v36-wave3-4`，且 `docs/specs/changes/v36-wave3-4/` 7 份 Spec 文件齐全；
2. 加载精确并发起单规范：
   ```powershell
   $orca = if ($env:ORCA_CLI_COMMAND) { $env:ORCA_CLI_COMMAND } else { "orca" }
   & $orca skills get orchestration
   & $orca skills get orchestration --reference references/parallel-start.md
   ```
3. **检查工作区 `node_modules`**：若当前 worktree 尚无 `node_modules`（因 `master` 不跟踪 `node_modules`），先不急着 install，4 路子分支完工合入后再在集成分支统一跑 `pnpm install --offline`（因为 `w34-visual-verifier` 会新建 `packages/domains/domain-visual`、`w34-veltrix-compiler` 会给 `compiler` 加 `@kaiwu/fonts` 依赖、`w34-server-ui-gate` 会给 `workbench`/`mcp-server` 加 `@kaiwu/domain-visual` 依赖，合入后一次性 `pnpm install --offline` 最干净！）。

---

## 2. 4 路互斥施工分支派发清单（1 条命令并发拉起，总可视化分支 = 1 + 4 = 5）

| Wave | 分支 `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（解析为当前 worktree 绝对路径） | 职责简述 |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `w34-contracts-kernel` | `codex` | `--model "gpt-6.2-sol" --effort "max"` | `docs\specs\changes\v36-wave3-4\SPEC_AGENT_01_contracts_kernel.md` | `visual` 域/探针/策略 Schema、AST CSS 守卫、防自改卷子、锁区漂移评估、3 轮熔断、保守 Tier 1 规划、视觉签收持久化 |
| 1 | `w34-visual-verifier` | `codex` | `--model "gpt-6.2-sol" --effort "max"` | `docs\specs\changes\v36-wave3-4\SPEC_AGENT_02_visual_verifier.md` | 新建 `packages/domains/domain-visual`（V-01/02/03）、`browser-probe` 构图/对比度/锁区哨兵、多态截图矩阵、`selectedProbes` Tier 1 支持 |
| 1 | `w34-veltrix-compiler` | `antigravity` | *(沿用默认 AGY 模型)* | `docs\specs\changes\v36-wave3-4\SPEC_AGENT_03_veltrix_compiler.md` | Veltrix 纯 TS 内部引擎（theme/FLIP/metrics）+ React 19 唯一视图层（`@layer` 修正顺序 + LOCKED 节点）+ `@kaiwu/compiler` 双目标（React 源码工程 + 离线 CSR/预渲染 HTML + 内联字体） |
| 1 | `w34-server-ui-gate` | `codex` | `--model "gpt-6.2-sol" --effort "max"` | `docs\specs\changes\v36-wave3-4\SPEC_AGENT_04_server_ui_gate.md` | `v36-dual` 服务端分流、`POST /visual-review`、Inspector 视觉签收 UI、性能基准脚本、Witness 签发脚本与终极门禁 `tests/verify_v36_wave34_gate.ts` |

---

## 3. 并发起单与零轮询纪律

- 用单条 PowerShell 命令通过 `Start-Process` 并发拉起以上 4 路 `--environment local --worktree new-child` 子分支（`w34-veltrix-compiler` 不传 `--model`/`--effort`）。
- 收集到 4 个 `dispatchId` 后，**立刻结束本轮回合等待 Orca 自动唤醒，严禁轮询**。

---

## 4. 收单快验、合入顺序与根 `package.json` 收口

1. 收到每个子分支 `worker_done` 后，秒查其 `git status --short` 与 `git diff --name-only` 确认 100% 落在白名单内；小问题留合入后秒修，大偏差最多发 1 轮 `orca orchestration send` 返工。
2. 4 路全部完工后，严格按依赖顺序在 `ctrl-v36-wave3-4` 执行 `git merge --no-ff`：
   1. `w34-contracts-kernel`
   2. `w34-visual-verifier`
   3. `w34-veltrix-compiler`
   4. `w34-server-ui-gate`
3. 合入后，由你在 `ctrl-v36-wave3-4` 更新根 `package.json`：
   - `"version": "3.6.0-phase1"`
   - `"scripts"` 新增：
     - `"verify:gate:w12": "tsx tests/verify_v36_wave12_gate.ts"`
     - `"verify:gate": "tsx tests/verify_v36_wave34_gate.ts"`
     - `"bench:dual": "tsx scripts/benchmark-dual-export.ts"`
     - `"sign:manifest": "tsx scripts/sign-manifest-witnesses.ts"`
   - 运行 `pnpm install --offline`（缺缓存时降级 `pnpm install`）刷新 workspace 软链（把 `@kaiwu/domain-visual` 与 `@kaiwu/fonts` 链接生效！）。

---

## 5. 全量实机门禁验收（逐条执行并保留真实输出 + 肉眼审图！）

严格按 [SPEC_VERIFY_GATE.md](./SPEC_VERIFY_GATE.md) 执行：
1. `pnpm typecheck`（0 错）
2. `pnpm test`（全仓单测 0 失败）
3. `pnpm build`（`@kaiwu/workbench` 前端构建 0 错）
4. `pnpm check:arch`（架构维护守卫全绿）
5. `pnpm sign:manifest`（先对 `flagship-veltrix-revenue` 双产物全量 Tier 2 取证签发 `witness.json`，再写入 `manifest.json` 解决清单自引用！）
6. `pnpm bench:dual`（实跑同机 Vanilla vs React CSR vs React 预渲染性能基准，记录真实字节/首帧/首交互/帧耗时数据！）
7. `pnpm verify:gate:w12`（回归 Wave 1-2 全量门禁全绿，零回退！）
8. `pnpm verify:gate`（运行 `tests/verify_v36_wave34_gate.ts`，要求 **12/12 PASSED**，覆盖全部 3 个新增反向拒绝用例 + 双产物同探针断网等价 + V-Gate L0/L1/L2 + Tier 1 vs Tier 2 对照证伪 0 假阴性！）
9. **肉眼审图终审（AGY 美学直觉必做！）**：调用 `read_file` 亲眼审阅 `flagship-veltrix-revenue`（`v36-dual` React 路线 B 构建）在 `1440_default`、`1440_interactive`（Spotlight/Analyst FLIP 布局）、`1440_alt_theme`（浅色或 Glacier 色板）、`390_mobile` 下的真实多态截图，确认顶栏克制、三列齐底、半圆弧仪表与圆角堆叠柱还原精准、0 裁切 0 溢出！
10. 临时拉起 `pnpm workbench` 验证 `4360/4361` 常驻入口加载 `flagship-veltrix-revenue`（`format: 'v36-dual'`）与 `POST /visual-review` 签收生效后优雅关闭进程。

---

## 6. 清理下级分支与向 Master 汇报

全部门禁实测全绿并提交收口 commit 后：
1. 逐个释放并删除 4 个下级施工分支（`worker-release` + `worktree rm`）；
2. 向 Master 发送 `worker_done`，汇报：集成分支名与最新 commit SHA、4 路合入摘要、全部 8 条命令真实通过数据、性能基准 3 构建对比数字、肉眼审图结论、3 处旧仓零改动与下级分支已清理确认。
