# SPEC_CTRL_INTEGRATOR — `v36-mcp-builtin` 管控与验收总管指令

> **角色**：`ctrl-v36-mcp-sync`（Antigravity 管控与验收总管）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-mcp-builtin/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-mcp-builtin/SPEC_VERIFY_GATE.md)

---

## 0. 总管硬性纪律

1. 严格通过单条 PowerShell `Start-Process` **同时并发拉起 2 路互斥施工分支**（`mcp-01-server-tools` 与 `mcp-02-builtin-sync`，均为 Codex `gpt-6.2-sol max`），起单后**立刻结束回合等待 Orca 自动唤醒**，绝不轮询。
2. 严禁手搓 `git worktree add`、严禁无头 `codex exec`、严禁修改三处只读旧仓与两份原始基准 `template.html`。
3. **保护常驻 4360/4361 与用户真实 `$HOME` 配置**：所有自动化门禁与沙箱同步验证仅在动态端口与临时目录进行，**不要在本 child worktree 中写入用户真实的 `C:\Users\admin\.gemini\` 或 `C:\Users\admin\.codex\`**（真实宿主同步将在 Master 合入 `master` 后由 Master 在主仓库路径 `D:\orca库\开物v3.6` 上执行，确保注册的路径指向 `D:\orca库\开物v3.6` 而不是临时子工作树！）。

---

## 1. 并发派发 2 路施工分支命令（立即执行）

```powershell
$wt = (Get-Location).Path
$specs = Join-Path $wt "docs\specs\changes\v36-mcp-builtin"
$jobs = @(
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","mcp-01-server-tools","--task-title","MCP-#1: 升级 @kaiwu/mcp-server 至 10 个全功能 v3.6 工具","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_01_mcp_server.md"),"--json"),
  @("orchestration","worker-start","--environment","local","--worktree","new-child","--name","mcp-02-builtin-sync","--task-title","MCP-#2: 内置 Skill、版本升级器、宿主同步与 MCP 门禁","--agent","codex","--model","gpt-6.2-sol","--effort","max","--spec-file",(Join-Path $specs "SPEC_AGENT_02_builtin_sync.md"),"--json")
)
$procs = foreach ($argList in $jobs) {
  Start-Process -FilePath "orca" -ArgumentList $argList -NoNewWindow -PassThru
}
$procs | Wait-Process
```

确认两路均已启动后**立刻结束回合**。

---

## 2. 收口集成与全量验收步骤

两路回报 `worker_done` 后：
1. 核查两路 `git diff --name-only` 100% 落在白名单内；
2. 依次 `--no-ff` 合入 `#1 mcp-01-server-tools` 与 `#2 mcp-02-builtin-sync`；
3. 更新根 `package.json` 的 `scripts`：
   - 新增 `"bump:version": "tsx scripts/bump-version.ts"`
   - 新增 `"sync:integrations": "tsx scripts/sync-host-integrations.ts"`
   - 新增 `"verify:gate:mcp": "tsx tests/verify_v36_mcp_gate.ts"`
4. 运行 `pnpm bump:version 3.6.0-phase2` 将全仓 16 个包（含原先停留在 `3.5.0-phase1` / `3.6.0-phase1` 的旧包）、`KAIWU_VERSION` 与 `skills/kaiwu-workbench/SKILL.md` 版本锚点 100% 对齐至 `3.6.0-phase2`，随后跑 `pnpm bump:version --check` 验真；
5. 按 `SPEC_VERIFY_GATE.md` 跑通全部 9 条全量门禁命令（`typecheck`、`test`、`build`、`check:arch`、`bump:version --check`、`verify:gate:mcp`、`verify:gate:w12`、`verify:gate:w34`、`verify:gate`）；
6. 如有集成微调，在本集成分支就地修复并提交干净 commit（**严禁提交 `.kaiwu-data/` 临时产物**）；
7. 释放并删除两个下级施工分支（`orca orchestration worker-release` + `orca worktree rm --worktree <id> --force` + `git branch -d`），核实 `git status --short` 完全干净；
8. 通过 `orca orchestration worker-done` 向 Master 汇报实测数据、commit hash 与旧仓零污染证明。
