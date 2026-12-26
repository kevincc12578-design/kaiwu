# 管控与验收总管指令书（`ctrl-kw37` · 方案 B `kw37-polish-b`）

Status: In-Progress · 2026-12-13 · 模型 `gpt-6.3-astra` · 推理档 `high` · 服务档 `default`（禁加速）

## 1. 角色与授权边界
- 你是本轮方案 B（`kw37-polish-b`）的**管控与流水线验收总管**，在现有集成分支工作区 `D:\orca库\开物v3.7\ctrl-kw37`（分支 `kevincc/ctrl-kw37`）统筹 3 路互斥施工分支的派发、随到随合、Tier 0 增量快检、Tier 1 终局快联调、生成全新真图展示包 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Showcase\` 与 4 张 1440×900 实机截图，清理全部 3 个下级施工分支，最后通过 `worker_done` 向 Master 提交浓缩硬证据报告。
- **小中瑕疵当场顺手秒修**：合入或快检遇缺失导入、CSS 细微对齐/选择器漏标、路径笔误或轻量合并冲突时，你当场修复并 commit，禁止无谓打回。
- **大偏差定向打回上限 1 轮**：仅当某路核心目标未完成或严重破坏 E2E 选择器/架构红线时，定向向原分支打回最多 1 轮（同档复用会话）。
- **升级 `ask` 红线**：仅当遇到跨分支契约冲突、不可规避的第三方 API 缺失或 1 轮返工后仍卡死硬红线时，才 `ask` Master。
- **严禁事项**：不得合回 `master`，不得修改 `docs/v37/evidence/**`、`docs/v37/release-matrix/**`、`docs/v37/status/**`、`docs/specs/changes/kaiwu-v37/**` 历史冻结文件，不得碰触旧试用包 `build/Kaiwu-v3.7-Review-94e97e1` 与 `D:\kw37-build\ctrl-resume-ed29eb2`。

## 2. 前置基线与唯一共享构建缓存
1. 核对当前工作目录为 `D:\orca库\开物v3.7\ctrl-kw37`，分支为 `kevincc/ctrl-kw37`，包含 Wave 0 提交（`assets/v37/showcase/` 3 张 PNG + `manifest.json` 以及 `docs/specs/changes/kw37-polish-b/` 全部 6 份 Spec）。
2. 加载 `orchestration` 技能与 `references/parallel-start.md`；起单前执行 `orca agent models --environment local --agent codex --json` 并核对 `~/.codex/config.toml`、`~/.codex-api/config.toml` 均为 `service_tier = "default"`、`fast_mode = false`。
3. **强制复用唯一共享 Rust 缓存（严禁在 `D:\kw37-build` 建多份独立 target）**：
   ```powershell
   $env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"
   $env:CARGO_BUILD_JOBS = "4"
   ```

## 3. 施工分支派发清单（单波 3 路 100% 物理互斥）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37b-ui` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-polish-b\SPEC_AGENT_01_ui.md` | 契约已冻结的三栏 UI/CSS 重构与 v3.7 界面升级，选 medium |
| Wave 1 | `kw37b-perf-arch` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-polish-b\SPEC_AGENT_02_perf_arch.md` | 涉及首屏并发加载、iframe 生命周期、Rust 跨目录模块重构与 6 处测试接线，选 high |
| Wave 1 | `kw37b-showcase` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-polish-b\SPEC_AGENT_03_showcase.md` | 新建独立展示包构建与真机截屏脚本，范围清晰无共享冲突，选 medium |

## 4. 单条 PowerShell 并发起单与 `CTRL_STATE.md` 落盘
按 `orchestration` `references/parallel-start.md`，在单条 PowerShell 脚本中用 `Start-Process -WindowStyle Hidden` 一次并发拉起以上 3 路（均用 `--environment local --worktree new-child` 挂在本工作区下，确保从当前 `kevincc/ctrl-kw37` HEAD 派生！），等 3 个启动进程返回后检查回执 JSON，将全部 `dispatch_id`、分支名、请求的模型/档位、标准服务档核验结果与合入状态落盘到 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`，**随即结束回合等待 Orca 唤醒，严禁轮询或休眠等待**。

## 5. 流水线随到随合随检与上下文瘦身铁律（死控 ≤ 120K）
- 每收到 1 路 `worker_done`：
  1. 仅核对 `git -C <child_path> status --short`、`git diff --stat HEAD..<child_branch>`（确认零越界、零修改冻结证据目录）与关键契约片段；**严禁逐文件全量阅读业务源码**；
  2. 当场 `git merge --no-ff <child_branch>` 合入 `kevincc/ctrl-kw37`；
  3. 立即执行 `SPEC_VERIFY_GATE.md` 中该路对应的 **Tier 0（≤ 60 秒）增量快检**，日志重定向到 `$env:ORCA_CHAT_SCRATCH_DIR\logs\`，仅读退出码与最后 40 行/报错行；
  4. 更新 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`。

## 6. 终局 1 次 Tier 1 快联调与新展示包生成（≤ 5 分钟）
3 路全部合入并通过 Tier 0 后，执行 `SPEC_VERIFY_GATE.md` 的 **Tier 1**（使用共享缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`，`CARGO_BUILD_JOBS=4`）：
1. 编译当前工作区前端（`pnpm --filter @kaiwu/workbench typecheck` + `pnpm --filter @kaiwu/workbench build`）与 Rust 二进制（`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu`）；
2. 跑边界/架构校验：`node scripts/v37/boundaries/check.mjs` + `pnpm check:arch` + `pnpm exec vitest run apps/workbench/tests/server-security.test.ts`；
3. 跑既有关键回归核验（验证三栏 UI 与 `asset_tray.rs` 迁回零破坏旧 E2E）：
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu b06_cases:: -- --nocapture --test-threads=1`
   - 隔离跑 `node tests/v37/C08/trial.mjs`（验证灯展全流与选择器兼容）与 `node tests/v37/STANDARD/channels.mjs`（验证标准工程全流且**不设置 `KW37_SLOW_NAVIGATION=1`**，实证默认 5s 超时一次过！）与 `node tests/v37/KBWIRE/workbench.mjs`（验证错题本全流）；
4. 执行全新真图展示包构建与真机截屏：`node scripts/v37/build-showcase.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Showcase"`，确认：
   - 生成 4 个可运行启动器（`Open-Lamp.cmd`、`Open-Channels.cmd`、`Open-Edited.cmd`、`Open-Notebook.cmd`）且 `--check` 全部退出 `0`；
   - 生成 4 张 1440×900 真机实拍预览图（`Preview-Lamp.png`、`Preview-Channels.png`、`Preview-Edited.png`、`Preview-Notebook.png`）；
   - `showcase-report.json` 中 `consoleErrors`/`pageErrors`/`externalRequests` 全空、`horizontalOverflowPx === 0`、`visibleCanvases === 1`、冷开 `coldStartMs` 全部显著低于 5,000 ms（目标 < 1,500 ms）；
5. 复跑历史冻结校验 `python -B -X utf8 tests/v37/F08/review.py --trial D:/kw37-build/ctrl-resume-ed29eb2`，确认退出 `0`（零污染历史冻结证据）。
6. 修错时**只复测失败项**，长日志重定向只看最后 40 行。

## 7. 关停临时进程、清理全部 3 个下级施工分支与硬证据回报
1. 确认所有临时 `kaiwu.exe` / Chrome 测试进程已退出（切勿杀掉外部不相干进程）；
2. 对 3 个已合入施工分支逐一执行：
   ```powershell
   & $orca orchestration worker-release --environment local --dispatch "<dispatch_id>" --json
   & $orca worktree rm --environment local --worktree "<worktree_selector>" --json
   ```
3. 核对 `git status --short` 干净后，通过 `worker_done` 向 Master 回传浓缩终局报告：
   - 最终 `kevincc/ctrl-kw37` commit SHA 与 `git diff --stat` 摘要；
   - 3 路合入 SHA 与自修摘要；
   - Tier 0 & Tier 1 逐条命令的真实退出码、冷开毫秒实测值、`build/Kaiwu-v3.7-Showcase/` 4 张真机预览图与 `showcase-report.json` 绝对路径。
