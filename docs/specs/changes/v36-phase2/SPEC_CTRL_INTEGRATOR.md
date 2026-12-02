# SPEC_CTRL_INTEGRATOR — 开物 v3.6 Phase 2 管控与验收总管指令

> **角色**：`ctrl-v36-phase2`（Antigravity 管控与验收总管，位于 `kevincc/ctrl-v36-phase2` 子工作树）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_VERIFY_GATE.md)

---

## 0. 总管硬性纪律

1. **严格基于本集成分支派生全部 4 个下级施工子分支**（`--environment local --worktree new-child`），绝对禁止手搓 `git worktree add`、绝对禁止无头 `codex exec` 或用内部 `invoke_subagent` 写业务代码。
2. **绝不轮询等待 Worker**：每次派发完下级 Worker 后立即结束本回合，等待 Orca 自动唤醒。
3. **两段式精准调度（总分支始终 ≤ 5，并发施工峰值 ≤ 3）**：
   - **Sub-wave A**：先派发 `#1 p2-engines-contracts`（Codex `gpt-6.2-sol max`）。完成后查 diff 防越界、`git merge --no-ff` 合入本集成分支、释放清理 `#1`、并在本集成分支立即执行 `pnpm install --offline` 链接新建的 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`（如有 lockfile 更新顺手提交一笔集成提交）。
   - **Sub-wave B**：在已包含 `#1` 成果的本集成分支上，**使用单条 PowerShell `Start-Process` 并发拉起** `#2 p2-3d-verifier`（Codex `gpt-6.2-sol max`）、`#3 p2-registry-talmo`（Antigravity）、`#4 p2-compiler-gate`（Codex `gpt-6.2-sol max`），立刻结束回合等待 3 路全部回报。
4. **越界与返工治理**：
   - 每路完工后秒查 `git diff --name-only HEAD...<worker-branch>`，核对 100% 落在对应白名单内，且 0 改动三处只读旧仓与两份基准 `template.html`；
   - 轻微胶水偏差由总管在本集成分支秒修；结构性缺失最多打回 1 轮（通过 `orca orchestration send` 定向指派修复，绝不另起重复分支）。
5. **全量验收必须真机实测 + 双旗舰肉眼审图 + 4360/4361 入口实测**：
   - 注意：Master 主工作区当前可能正常驻占用 `4360/4361` 端口（运行 `3.6.0-phase1` 工作台），所以：
     - **所有自动化测试与门禁均使用 `port: 0` 动态端口**，与 `4360/4361` 完全共存，**切勿杀死 Master 终端的 `4360/4361` 进程**；
     - 验收工作台 HTTP 入口时，若 `4360/4361` 已被 Master 占用，则使用动态端口（如 `4362/4363` 或 `startWorkbenchServers({ controlPort: 0, previewPort: 0 })`）完整验证控制面 `/api/v1/health`（`version: "3.6.0-phase2"`, `registryCount: 20`, `registeredRules: 20`）、`/api/v1/projects`（确认 `flagship-veltrix-revenue` 与 `flagship-talmo-studio` 均为 `format: "v36-dual"` 且含签发 `witnessFile`）、以及预览面 `/preview/flagship-talmo-studio` & `/preview/flagship-veltrix-revenue` HTTP 200 与零控制台报错，验毕优雅关闭自启的临时服务。
   - **双旗舰肉眼审图（不可跳过！）**：在 `verify:gate` 落盘双旗舰 5 态截图后，用 `read_file` 亲眼查看 `flagship-talmo-studio` 至少 4 张截图（`1440_default.png`、`1440_interactive.png`、`1440_alt_theme.png`、`390_mobile.png`）和 `flagship-veltrix-revenue` 至少 3 张截图（`1440_default.png`、`1440_alt_theme.png`、`390_mobile.png`），确认 Talmo 甘特时间轴/贝塞尔依赖连线/建筑美学质感与 Veltrix 抽包重构后像素 0 回归，并在最终报告中写明肉眼检查结论与截图真实目录路径。
6. **释放清理铁律**：向 Master 提交 `worker_done` 之前，必须将全部 4 个下级施工分支（`#1` 在 Sub-wave A 后已清，`#2`/`#3`/`#4` 在 Sub-wave B 集成验收通过后）全部执行 `orca orchestration worker-release` + `orca worktree rm --force` + `git branch -d` 彻底释放，并确认本集成分支 `git status --short` 完全干净。

---

## 1. Sub-wave A 派发命令（直接执行）

确认当前工作目录为 `ctrl-v36-phase2` 对应 worktree，读取 `SPEC_00_MASTER_CONTRACT.md` 后直接派发 `#1`：

```powershell
orca orchestration worker-start `
  --environment local `
  --worktree new-child `
  --name "p2-engines-contracts" `
  --task-title "P2-#1: 独立主题/布局引擎包与契约分级" `
  --agent codex `
  --model gpt-6.2-sol `
  --effort max `
  --spec-file "<本 worktree 绝对路径>\docs\specs\changes\v36-phase2\SPEC_AGENT_01_engines_contracts.md" `
  --json
```

派发成功拿到 `taskId`/`dispatchId` 后，简要记录状态并**立刻结束回合等待唤醒**。

---

## 2. Sub-wave A 收口与 Sub-wave B 三路并发命令

收到 `p2-engines-contracts` 的 `worker_done` 后：
1. 校验 `git diff --name-only HEAD...<p2-engines-contracts 分支>`，确认仅改 `packages/theme-engine/**`、`packages/layout-engine/**`、`packages/core-contracts/**`、`packages/kernel/**`；
2. 执行 `git merge --no-ff <p2-engines-contracts 分支> -m "feat(v36-phase2): merge p2-engines-contracts"`；
3. 释放清理 `p2-engines-contracts`（`worker-release` + `worktree rm --force` + `git branch -d`）；
4. 执行 `pnpm install --offline` 链接 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`，并跑快速冒烟：
   `pnpm --filter @kaiwu/theme-engine test && pnpm --filter @kaiwu/layout-engine test && pnpm --filter @kaiwu/core-contracts test && pnpm --filter @kaiwu/kernel test`；
   若 `pnpm-lock.yaml` 有变动，立即 `git add pnpm-lock.yaml && git commit -m "chore(v36-phase2): link theme-engine and layout-engine workspace packages"`；
5. 用单条 PowerShell 并发拉起 Sub-wave B 三路互斥分支（`#2`、`#3`、`#4`）：

```powershell
$wt = (Get-Location).Path
$specs = Join-Path $wt "docs\specs\changes\v36-phase2"
$jobs = @(
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","p2-3d-verifier","--task-title","P2-#2: 3D分级预算与WebGL2探针升级","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_02_3d_verifier.md"),"--json"),
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","p2-registry-talmo","--task-title","P2-#3: 6大旗舰原语反哺与Talmo双轨旗舰","--agent","antigravity","--spec-file",(Join-Path $specs "SPEC_AGENT_03_registry_talmo.md"),"--json"),
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","p2-compiler-gate","--task-title","P2-#4: 编译器零特判泛化与Phase2门禁","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_04_compiler_gate.md"),"--json")
)
$procs = foreach ($argList in $jobs) {
  Start-Process -FilePath "orca" -ArgumentList $argList -NoNewWindow -PassThru
}
$procs | Wait-Process
```

确认三路均成功启动后**立刻结束回合等待全部回报**。

---

## 3. Sub-wave B 收口、集成与全量验收步骤

当 `#2`、`#3`、`#4` 全部回报 `worker_done` 后：
1. 依次核验各分支 diff 白名单，按顺序 **`#2 p2-3d-verifier` → `#3 p2-registry-talmo` → `#4 p2-compiler-gate`** 执行 `git merge --no-ff`；
2. 更新根 `package.json`：
   - `"version": "3.6.0-phase2"`
   - 保留 `"verify:gate:w12": "tsx tests/verify_v36_wave12_gate.ts"`
   - 新增 `"verify:gate:w34": "tsx tests/verify_v36_wave34_gate.ts"`
   - 更新 `"verify:gate": "tsx tests/verify_v36_phase2_gate.ts"`
3. 执行 `pnpm install --offline`（让 `@kaiwu/registry` 的 `@kaiwu/theme-engine` / `@kaiwu/layout-engine` 依赖链接齐备）；
4. 如有跨包微调（如导出的相对路径、单测断言、对比度微调），在集成分支就地解决并归入集成提交；
5. 按 `SPEC_VERIFY_GATE.md` 逐项跑通全部 10 条实测门禁命令（注意顺序：先 `sign:manifest` 与 `bench:dual` 产出签发证据与双旗舰基准报告，再跑 `verify:gate:w12`、`verify:gate:w34`、`verify:gate`）；
6. 用 `read_file` 肉眼审阅双旗舰真实 PNG 截图；
7. 提交干净的集成收口 commit（含更新后的 `package.json`、`pnpm-lock.yaml`、两份 `witness.json` 与 `manifest.json`；**绝对不要提交 `.kaiwu-data/` 临时产物**）；
8. 彻底释放清理 `#2`、`#3`、`#4` 三个下级分支与 worktree，核验 `git status --short` 干净；
9. 调用 `orca orchestration worker-done` 向 Master 呈报完整实测数据、肉眼审图结论、commit hash 与旧仓零污染证明。
