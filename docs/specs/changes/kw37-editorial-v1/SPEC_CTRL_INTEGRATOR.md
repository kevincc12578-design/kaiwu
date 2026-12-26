# 管控与验收总管指令书（`ctrl-kw37` · `kw37-editorial-v1`）

Status: Done · 2026-12-13 · 三路施工与 Tier 1 联调通过并清理完毕（`b588f4c`）

## 1. 角色与授权边界
- 你在 `D:\orca库\开物v3.7\ctrl-kw37`（分支 `kevincc/ctrl-kw37`）统筹 3 路 100% 物理互斥施工分支的并发派发、按依赖顺序随到随合随检、小中瑕疵当场秒修、终局 Tier 1 联调与**生成 8 张高清复刻/泛化/工作台实拍图**（`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial\`），清理全部 3 个下级施工分支后通过 `worker_done` 向 Master 提交浓缩硬证据报告。
- **小中瑕疵当场顺手秒修**（缺失导入、TypeScript 类型小对齐、SVG 细微偏移、MCP schema 微调等当场修并 commit）；大块核心逻辑跑偏才打回最多 1 轮；跨分支契约冲突才 `ask` Master。
- **严禁事项**：不得合回 `master`，不得篡改历史冻结目录 `docs/v37/evidence/**`、`docs/v37/release-matrix/**`、`docs/v37/status/**`、`docs/specs/changes/kaiwu-v37/**`，不得修改宿主 `~/.gemini/` 或 `~/.codex/` 配置（宿主同步留待 Master 终审后执行）。

## 2. 前置基线与唯一共享构建缓存
1. 确认当前工作区 `kevincc/ctrl-kw37` 包含 Wave 0 提交（`assets/v37/editorial/` 4 张透明 RGBA PNG + `manifest.json`，以及 `docs/specs/changes/kw37-editorial-v1/` 全部 6 份 Spec）。
2. 加载 `orchestration` 技能与 `references/parallel-start.md`；核对 `orca agent models --environment local --agent codex --json` 与 `~/.codex/config.toml`、`~/.codex-api/config.toml` 保持 `service_tier = "default"`、`fast_mode = false`。
3. **唯一共享构建缓存（严禁另开独立 target）**：
   ```powershell
   $env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"
   $env:CARGO_BUILD_JOBS = "4"
   ```

## 3. 施工分支派发清单（单波 3 路 100% 互斥并行）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37e-engine` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-editorial-v1\SPEC_AGENT_01_engine.md` | 核心 12 原语 SVG/HTML 通解引擎、3 大复刻母版视觉算法与锁区审计，选 high |
| Wave 1 | `kw37e-workbench` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-editorial-v1\SPEC_AGENT_02_workbench.md` | 契约已冻结的工作台平面母版实验室 UI 与实拍画廊脚本，选 medium |
| Wave 1 | `kw37e-mcp-skill` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-editorial-v1\SPEC_AGENT_03_mcp_skill.md` | Rust + TS 双端原生 MCP 工具、向后兼容发现机制、CLI 子命令与 Skill 升级，选 high |

## 4. 并发起单与 `CTRL_STATE.md` 落盘
单条 PowerShell 命令用 `Start-Process -WindowStyle Hidden` 并发拉起以上 3 路（均用 `--environment local --worktree new-child`），将全部 `dispatch_id`、分支名、模型/档位、服务档与合并序写入 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`，随即结束回合等待唤醒，严禁轮询。

## 5. 流水线按依赖随到随合随检（控上下文 ≤ 120K）
- **合并顺序规则**：
  - `kw37e-engine` 与 `kw37e-mcp-skill` 无前置依赖，谁先到立刻看 `git status --short` / `git diff --stat` 与关键契约片段（严禁全量读业务源码），当场 `git merge --no-ff` 并跑该路 Tier 0 快检；
  - `kw37e-workbench` 依赖 `kw37e-engine` 的 `@kaiwu/graphic-engine/editorial` 导出——若它先到则先记入待合队列，等 `kw37e-engine` 合入后立刻合入 `kw37e-workbench` 并跑其 Tier 0 快检！
- 长日志一律重定向到 `$env:ORCA_CHAT_SCRATCH_DIR\logs\`，只读退出码和最后 40 行/报错行。

## 6. 终局 1 次 Tier 1 快联调与 8 张实拍复刻/泛化图生成（≤ 5 分钟）
3 路全合入并通过 Tier 0 后，执行 `SPEC_VERIFY_GATE.md` 的 Tier 1：
1. 统一构建前端（`pnpm --filter @kaiwu/graphic-engine typecheck`、`pnpm --filter @kaiwu/mcp-server typecheck`、`pnpm --filter @kaiwu/workbench typecheck`、`pnpm --filter @kaiwu/workbench build`）与 Rust 二进制（`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu`）；
2. 运行核心架构与单测门禁：
   - `pnpm check:arch`（退出 `0`）
   - `node scripts/v37/boundaries/check.mjs`（退出 `0`）
   - `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts apps/workbench/tests/server-security.test.ts`（退出 `0`）
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu d07_cases:: -- --nocapture --test-threads=1`（退出 `0`）
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`（退出 `0`）
3. 实测原生 Rust CLI + MCP stdio 协议（使用刚编译的 `D:\orca库\.shared-target-kw37\debug\kaiwu.exe`）：
   - `kaiwu editorial list --json`（退出 `0`，确认返回 3 大母版与 12 原语）
   - `kaiwu editorial render --template ark-chronos --out-dir <TEMP_OUT>`（退出 `0`，确认落盘 `poster.svg`、`poster.html`、`spec.json`）
   - 用 `KAIWU_V37_MCP=1` 经 stdin/stdout 实测 `kaiwu mcp --standalone` 的 `initialize` → `tools/list`（确认精确返回 15 工具含 `kaiwu_editorial_list` 与 `kaiwu_editorial_render`）→ 调用 `kaiwu_editorial_list` 与 `kaiwu_editorial_render` 均返回 `isError != true`！
4. 执行全新 8 张复刻/泛化/工作台真机 1440×900 实拍脚本：
   - `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial"`（退出 `0`）
   - 核验输出目录内 8 张 PNG + 离线 HTML + `editorial-gallery-report.json` 全齐，全零报错、零外网、零溢出！
5. 复跑历史冻结校验 `python -B -X utf8 tests/v37/F08/review.py`（纯仓库退出 `0`）。

## 7. 关停临时进程、清理全部 3 个下级施工分支与硬证据汇报
1. 确认无测试 `kaiwu.exe` / Chrome 残留；
2. 对 3 个已合入施工分支执行 `worker-release` + `worktree rm`；
3. 检查 `git status --short` 干净后，发 `worker_done` 给 Master，汇报最终 commit SHA、`git diff --stat`、所有 Tier 0/1 真实退出码、MCP 15 工具实测回执、以及 8 张实拍 PNG 与 `editorial-gallery-report.json` 绝对路径。
