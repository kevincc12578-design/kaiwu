# SPEC_CTRL_INTEGRATOR — `v36-eu-level-integrity` 管控与验收总管指令

> **角色**：`ctrl-v36-eu-level-fix`（Antigravity 管控与验收总管）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-eu-level-integrity/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-eu-level-integrity/SPEC_VERIFY_GATE.md)

---

## 0. 总管硬性纪律

1. 3 路施工分支 100% 物理目录互斥，**全部派发 Codex (`gpt-6.2-sol`, effort `max`)**，使用单条 PowerShell `Start-Process` **同时并发拉起 3 路**，派发完成后立刻结束回合等待 Orca 唤醒，严禁轮询。
2. 严禁触碰三处只读旧仓、任何模板的 `template.html`、常驻 `4360/4361` 端口进程以及用户真实 `$HOME` 配置。

---

## 1. 并发派发 3 路 Codex 命令（立即执行）

```powershell
$wt = (Get-Location).Path
$specs = Join-Path $wt "docs\specs\changes\v36-eu-level-integrity"
$jobs = @(
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","eu-01-contracts-kernel","--task-title","EU-#1: 封堵 Schema/GN-01/语义审计 EU 等级硬防线","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_01_contracts_kernel.md"),"--json"),
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","eu-02-templates-norm","--task-title","EU-#2: 全仓 32 套模板契约 EU 层级严格校正","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_02_templates_norm.md"),"--json"),
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","eu-03-ui-arch-gates","--task-title","EU-#3: 工作台 EU 树展示、架构守卫与门禁反例验真","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_03_ui_arch_gates.md"),"--json")
)
$procs = foreach ($argList in $jobs) {
  Start-Process -FilePath "orca" -ArgumentList $argList -NoNewWindow -PassThru
}
$procs | Wait-Process
```

确认 3 路 Codex 均已启动后**立刻结束回合等待唤醒**。

---

## 2. 收口集成与全量验收步骤

3 路全部回报 `worker_done` 后：
1. 核查每路 `git diff --name-only` 100% 落在白名单内，且 **0 份 `template.html` 被修改**；
2. 依次 `--no-ff` 合入 `#1 eu-01-contracts-kernel` → `#2 eu-02-templates-norm` → `#3 eu-03-ui-arch-gates`；
3. 因 `flagship-edith-monitor/contract.json` 校正了 4 处节点 `level`（改变了 `contractHash`/`visualContractHash`），在集成分支执行 `pnpm sign:manifest` 重新签发所有 `v36-dual` `witness.json`（确认全部 5 套离线验签通过）；
4. 执行 `SPEC_VERIFY_GATE.md` 全部 10 条自动化门禁命令（`typecheck`、`test`、`build`、`audit:semantics`、`check:arch`、`verify:gate:w12`、`verify:gate:w34`、`verify:gate:p2`、`verify:gate:mcp`、`verify:gate`）；
5. 临时用动态端口拉起工作台并用 Playwright 截图核验 `v34-code-xr`、`v34-poolsuite-os` 与 `flagship-edith-monitor` 左侧 EU 树展示（用 `read_file` 亲眼确认 `L0→L1→L2→L3→L4` 严格递增、无任何跳级/错级告警红标）；
6. 提交干净的集成收口 commit（**绝不提交 `.kaiwu-data/` 临时产物**）；
7. 释放清理全部 3 个下级施工分支（`worker-release` + `worktree rm --worktree <id> --force` + `git branch -d`），核验 `git status --short` 干净；
8. 通过 `orca orchestration worker-done` 向 Master 汇报实测数据、commit hash 与旧仓/HTML 零污染证明。
