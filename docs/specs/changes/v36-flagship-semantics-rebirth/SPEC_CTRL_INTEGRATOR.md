# SPEC_CTRL_INTEGRATOR — `v36-flagship-semantics-rebirth` 管控与验收总管指令

> **角色**：`ctrl-v36-flagship-rebirth`（Antigravity 管控与验收总管）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_VERIFY_GATE.md)

---

## 0. 总管调度纪律

1. **两段式并发（总可视化分支数严格 ≤ 5，峰值并发施工 ≤ 3）**：
   - **Sub-wave A**：先派发 `#1 rb-01-semantics-compiler`（Codex `gpt-6.2-sol max`）。完成后核查 diff 白名单、`git merge --no-ff` 合入本集成分支、释放清理 `#1` 并跑局部核心冒烟（`core-contracts`/`compiler`/`mcp-server`）；
   - **Sub-wave B**：基于已含新语义本体与 `semanticContent` 透传的本集成分支，用单条 PowerShell `Start-Process` **同时并发拉起 3 路**：
     - `#2 rb-02-edith-kinetic`（Antigravity）
     - `#3 rb-03-quadrupole-3d`（Antigravity）
     - `#4 rb-04-manifest-bench-gate`（Codex `gpt-6.2-sol max`）
     立即结束回合等待 3 路全部回报。
2. **禁止手搓 `git worktree add`、禁止无头 `codex exec`、禁止触碰三处只读旧仓、全部 5 份原始基准 `template.html` 以及用户真实 `$HOME` 配置**。
3. **集中注册收口（彻底消灭并行合入冲突）**：
   - 合入 `#2` 与 `#3` 后，由总管在 `packages/registry/src/runtime.ts` 注册 3 枚新壳层旗舰组件（`@kaiwu/edith-swarm-monitor`、`@kaiwu/quadrupole-field-stage`、`@kaiwu/kinetic-loaders-gallery`，组件总数 `20 → 23`）及其 `SHELL_STYLE_BUNDLES`，并在 `packages/registry/tests/registry.test.ts` 补齐 23 枚组件断言；
   - 随后合入 `#4 rb-04-manifest-bench-gate`；
   - 更新根 `package.json`（新增 `"audit:semantics": "tsx scripts/audit-flagship-semantics.ts"`、`"verify:gate:p2": "tsx tests/verify_v36_phase2_gate.ts"`、`"verify:gate": "tsx tests/verify_v36_rebirth_gate.ts"`），并执行 `pnpm bump:version 3.6.0-phase3`（仅同步仓内 18 处版本标记，**不要在子工作树执行 `--sync`**，真实宿主同步留待 Master 合入 `master` 后执行！）；
   - 执行 `pnpm sign:manifest` 为全部 5 套 `v36-dual` 旗舰签发 Tier 2 Ed25519 `witness.json`；
   - 执行 `pnpm bench:dual` 跑完 5 套旗舰同机基准对比；
   - 跑通 `SPEC_VERIFY_GATE.md` 全部 12 条自动化门禁命令；
   - **必做新旧同屏肉眼审美终审**：用 `read_file` 亲眼对比 3 套新重做旗舰（`flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18`）的 **旧版 `legacy_1440.png` vs 新版 `1440_default.png` / `1440_interactive.png` / `1440_alt_theme.png` / `390_mobile.png`**（以及 Veltrix & Talmo 零回归截图），确认新生成内容在层次、排版、交互深度与视觉完成度上全面胜出且零裁剪/零错位，再清理全部 3 个下级施工分支并向 Master 提交 `worker_done`。
