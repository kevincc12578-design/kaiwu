# SPEC_CTRL_INTEGRATOR — 管控与验收总管指令书（`ctrl-v36-wave1-2`）

- **Change Slug**: `v36-wave1-2`
- **Status**: `Done`（合入 Commit `a1408702ad5d1c9ef6b41a168592f8b579cafa18`，4 路互斥施工分支 0 越界 0 返工按序合入并已全部释放清理）
- **你的角色**：**管控与验收总管（PM + 集成工程师 + QA 门禁官）**，运行于 `ctrl-v36-wave1-2` 独立可视化集成分支。
- **重要边界**：你**不是**业务代码代写员，禁止替 4 个施工分支包办全部业务开发，也禁止擅自修改 `SPEC_00_MASTER_CONTRACT.md` 中的冻结契约。

---

## 1. 授权与决策升级红线

- **可自主决策（无需打扰 Master）**：
  - 解答施工分支基于 `SPEC_00` / `SPEC_AGENT` 可推导的疑问（`orca orchestration reply`）；
  - 合入各施工分支时的轻微 import/类型胶水微调、小错秒修；
  - 对出现明显逻辑偏离或越界改动的施工分支，定向发送最多 **1 轮** 返工指令（`orca orchestration send --to dispatch:<id> --body-file ...`）。
- **必须 `ask` Master 仲裁**：
  - 发现 `SPEC_00` 自身存在契约矛盾，或必须更改冻结 Schema/API/端口/红线；
  - 某施工分支经过 1 轮返工后仍卡死硬门禁且你无法在 10 分钟内收口修复；
  - 出现环境级不可恢复阻塞（如 Chromium 不可用、磁盘/权限死锁）。

---

## 2. 前置动作：Wave 0.5 洁净种子迁移（在派发 4 路前必须先做完并 commit！）

> 当前 `D:\orca库\开物v3.6` 的 `master` 仅含架构文档与 Spec 套件，尚未迁入 v3.5 源码骨架。你在拉起 4 个并发施工子分支之前，必须先在当前 **`ctrl-v36-wave1-2` 集成分支** 完成一次洁净种子拷贝与依赖安装，让后续 `--worktree new-child` 拉起的 4 个子分支天然基于完整代码库 100% 并发施工！

### Step 0.1 核对基线与只读旧仓
1. 确认当前分支是 `ctrl-v36-wave1-2`，且 `docs/specs/changes/v36-wave1-2/` 下 7 份 Spec 文件齐全；
2. 先执行 `& $orca skills get orchestration` 与 `& $orca skills get orchestration --reference references/parallel-start.md` 加载精确并发起单规范；
3. 记录 `D:\orca库\开物v3.5\开物v3.5` 当前 `git rev-parse HEAD`（须为 `bfc3736d81f9789cb39a87677e463c75b5a38828`），**全程严禁向旧仓写入任何内容**。

### Step 0.2 洁净拷贝 v3.5 骨架至当前 `ctrl-v36-wave1-2` 工作区
- 从 `D:\orca库\开物v3.5\开物v3.5` 复制以下内容到当前工作区根目录（**严格排除** `.git`、`node_modules`、`.kaiwu-data`、`dist`、`docs/specs/changes`、任何临时目录）：
  - 根目录文件：`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`、`tsconfig.base.json`、`tsconfig.json`、`.gitignore`（若有）
  - 目录：`packages/`、`apps/`、`scripts/`、`tests/`、`docs/standards/`
- 修改当前工作区根 `package.json`：
  - `"name": "kaiwu-v36-monorepo"`
  - `"version": "3.6.0-wave12"`
  - `"scripts"` 中保留 `typecheck`、`test`、`build`、`workbench`、`verify:template`，将 `verify:gate` 指向 `"tsx tests/verify_v36_wave12_gate.ts"`，新增 `"verify:witness": "tsx scripts/verify-witness.ts"` 与 `"check:arch": "tsx scripts/check-architecture.ts"`。
- 运行 `pnpm install --offline`（若本地缓存缺个别包则降级 `pnpm install`）确保工作区软链全部就绪。
- 执行干净提交（严禁提交 `node_modules` 或 `.kaiwu-data`）：
  ```powershell
  git add -A
  git commit -m "chore(seed): import clean v3.5 baseline into v3.6 wave1-2 integration branch"
  ```

---

## 3. 4 路互斥施工分支派发清单（1 条命令并发拉起，总可视化分支 = 1 + 4 = 5）

| Wave | 分支 `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（相对当前 worktree 根） | 职责简述 |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `w12-contracts-kernel` | `codex` | `--model "gpt-6.2-sol" --effort "max"` | `docs\specs\changes\v36-wave1-2\SPEC_AGENT_01_contracts_kernel.md` | Ed25519 信任根、策略、两轴 Witness、离线 `verifyWitness()`、`superRefine`、`GN-03/05`、Tier 0 `node-store` |
| 1 | `w12-domains-verifier` | `codex` | `--model "gpt-6.2-sol" --effort "max"` | `docs\specs\changes\v36-wave1-2\SPEC_AGENT_02_domains_verifier.md` | `UI-02` cssText 双扫、`UI-03` `replayPlan`、4 域 `slotSchemas`、`domain-3d` 堵假 3D、采集者签名与 `sourceDir` |
| 1 | `w12-server-mcp-gate` | `codex` | `--model "gpt-6.2-sol" --effort "max"` | `docs\specs\changes\v36-wave1-2\SPEC_AGENT_03_server_mcp_gate.md` | 拆 `preview-renderer.ts`、单源 `manifest.json`、内容哈希热刷新、`4360/4361`、MCP 修复、架构守卫与 14 项全动态端口门禁 |
| 1 | `w12-workbench-ui` | `antigravity` | *(沿用默认 AGY 模型)* | `docs\specs\changes\v36-wave1-2\SPEC_AGENT_04_workbench_ui.md` | 删除前端硬编码旗舰 ID、v3.6 品牌、两轴状态 + 3 档只读许可 + Ed25519 验签徽章 + Tier 0 即时刷新 UI |

---

## 4. 并发起单与零轮询纪律

1. 使用 `$orca = if ($env:ORCA_CLI_COMMAND) { $env:ORCA_CLI_COMMAND } else { "orca" }`，按 `references/parallel-start.md` 的 Windows PowerShell `Start-Process` 方式在**单条命令**内并发启动上述 4 个 `--environment local --worktree new-child` 子分支（注意将 `--spec-file` 解析为当前 worktree 绝对路径！注意给 `w12-workbench-ui` **不传** `--model`/`--effort`）。
2. 验证 4 条起单回执均成功获取 `dispatchId` 后，**立刻结束本轮回合等待 Orca 自动唤醒，严禁轮询或休眠**。

---

## 5. 收单快验、合入顺序与返工止损

1. 每收到一个施工分支的 `worker_done`：
   - 秒查该分支 `git status --short` 与 `git diff --name-only HEAD~1..HEAD`（核对 100% 落在其白名单内，零越界！）；
   - 如发现轻微 import 缺失或类型字段拼写偏差，记录留待合入集成分支后直接秒修；
   - 如出现重大核心逻辑缺失或明显破坏契约，写入精简 `FIX_<branch>.md`，通过 `orca orchestration send --to dispatch:<id> --subject "定点返工" --body-file <FIX>` 打回（**严格最多 1 轮**；1 轮不过则你接管修或 `ask` Master）。
2. 待 4 路全部完工后，严格按以下依赖顺序在 `ctrl-v36-wave1-2` 执行 `git merge --no-ff`（因 4 路目录 100% 物理互斥，预期零冲突；如存在跨包类型对接小偏差，你在集成分支直接修齐并 commit）：
   1. `w12-contracts-kernel`
   2. `w12-domains-verifier`
   3. `w12-server-mcp-gate`
   4. `w12-workbench-ui`

---

## 6. 统一实机验收门禁（必逐条跑完并留存真实输出）

合入完成后，在 `ctrl-v36-wave1-2` 集成分支根目录完整执行 [SPEC_VERIFY_GATE.md](./SPEC_VERIFY_GATE.md) 的全部检查：
1. `pnpm typecheck`（0 错误）
2. `pnpm test`（全仓单测 0 失败）
3. `pnpm build`（`@kaiwu/workbench` 前端生产包构建 0 错误）
4. `pnpm check:arch`（维护守卫全绿）
5. `pnpm verify:gate`（执行 `tests/verify_v36_wave12_gate.ts`，要求 **14/14 PASSED**，含 3 大反向拒绝用例 + 全动态端口 `port:0` 实机隔离证伪 + 真浏览器联调 + Stdio MCP 闭环）
6. **真机常驻入口核验**：临时拉起 `pnpm workbench`（`4360 / 4361`）验证 `/api/v1/health`、`/api/v1/projects`、`http://127.0.0.1:4361/preview/flagship-veltrix-revenue` 均返回 `HTTP 200` 且页面无报错，验证完优雅关闭临时进程（不占死后台端口）。

---

## 7. 下级施工分支清理与向 Master 汇报

全部门禁实测全绿并提交最终收口 commit 后：
1. 逐个清理 4 个已合入的下级施工分支：
   ```powershell
   & $orca orchestration worker-release --dispatch "<dispatch_id>"
   & $orca worktree rm --worktree "<worktree_selector>"
   ```
2. 向 Master 发送 `worker_done`，汇报必须精炼包含：
   - 集成分支名（`ctrl-v36-wave1-2`）与最新 commit SHA；
   - 4 路施工分支合入清单与是否发生返工/胶水微调；
   - `typecheck`、`test`、`build`、`check:arch`、`verify:gate`（14/14 逐项结果）与 `4360/4361` 实机核验的真实命令输出摘要；
   - 确认 3 个历史只读旧仓零改动、4 个下级施工分支已全部清理释放。
