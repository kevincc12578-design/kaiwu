# 管控与验收总管指令书（`ctrl-kw37` · `kw37-master-studio-v4`）

Status: Done · 2026-12-13 · 六路合入 `e0d77d9` 并全部释放清理（冷开 516ms 为 Advisory 记录）

> **仓库高优规则覆盖声明**：依据仓根目录 `AGENTS.md`（用户高优规则），本仓内所有 Spec Flow 派发、管控与验收统一使用 `codex` / `gpt-6.3-astra`（管控与复杂核心 `high`，常规 `medium`），并严格锁定标准服务档 `{"id":"serviceTier","value":"default"}`、`service_tier = "default"`、`fast_mode = false`，严禁加速或回退其他模型。

## 1. 角色与授权边界
- 你在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`）统筹 6 路 100% 物理互斥分支按 **Wave 1（5 路分两批 `3 + 2` 错峰起单）→ Wave 2（1 路 UI 与单文件 HTML 集成）** 顺序施工、随到随合、小中瑕疵当场秒修、终局轻量 Tier 1 联调与实拍取证，清理全部 6 个下级分支与临时进程后向 Master 回报 ≤ 15 行硬证据。
- **严禁事项**：不得合入 `master`；不得触碰冻结目录；不得改宿主 `~/.gemini/` 或 `~/.codex/`；严禁在任何子 worktree 创建独立 Cargo target 或复制整仓副本。

## 2. 前置基线与唯一共享缓存
1. 核验 `git rev-parse HEAD` 等于本轮 Wave 0 提交（含 `docs/specs/changes/kw37-master-studio-v4/` 与 `assets/v37/editorial/packs/`）。
2. 加载 `orchestration` 与 `references/parallel-start.md`；核对 `orca agent models --environment local --agent codex --json` 与 `~/.codex/config.toml`、`~/.codex-api/config.toml` 均为 `service_tier = "default"`、`fast_mode = false`。
3. 唯一共享 Rust 构建缓存与外置日志目录：
   ```powershell
   $env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"
   $env:CARGO_BUILD_JOBS = "4"
   $env:KW37_LOG_DIR = "$env:TEMP\kw37v4-logs"
   ```

## 3. 施工分支派发清单（DAG 2 波 · `3 + 2` + `1`）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1A | `kw37v4-layer-kernel` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-master-studio-v4\SPEC_AGENT_01_layer_kernel.md` | 核心多图层文档内核、24 原语与真实混合模式渲染器，选 high |
| Wave 1A | `kw37v4-ark-pack` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-master-studio-v4\SPEC_AGENT_02_ark_pack.md` | 样板 1 舟式美学全集 4 套高保真可编辑复刻，选 high |
| Wave 1A | `kw37v4-collage-pack` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-master-studio-v4\SPEC_AGENT_03_collage_pack.md` | 样板 2 概念构成拼贴全集 11 套高保真可编辑复刻，选 high |
| Wave 1B | `kw37v4-live2d-engine` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-master-studio-v4\SPEC_AGENT_04_live2d_engine.md` | 样板 3 Live2D 实时 60fps 骨骼/弹簧/视差引擎与 WebM 导出，选 high |
| Wave 1B | `kw37v4-style-dna` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-master-studio-v4\SPEC_AGENT_05_style_dna.md` | 12 维风格 DNA 纯算法提取、自动再创造与 Rust/TS MCP 17 工具升级，选 high |
| Wave 2 | `kw37v4-studio-html` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-master-studio-v4\SPEC_AGENT_06_studio_html.md` | 可编辑多图层画布交互编辑器 + Live2D 时间轴 + 风格 DNA 实验室 + 单文件 HTML 封装，待 Wave 1 全合入后派发，选 medium |

## 4. 错峰起单与状态落盘
- Wave 1A（3 路）用 `Start-Process -WindowStyle Hidden` 并发拉起 → `WaitForExit` 收齐 3 份 JSON 回执确认 `state: "ready"` → 立刻拉起 Wave 1B（2 路）并收齐回执；
- 将 5 路的分支名、`dispatch_id`、请求与实测模型/档位、DAG 依赖序全部落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`，随即结束回合等待唤醒。

## 5. 流水线随到随合与上下文瘦身（控上下文 ≤ 120K）
- **严格 DAG 合入序**：
  1. **必先合入 `kw37v4-layer-kernel`**（如 `02/03/04/05` 先完成，先记入 `CTRL_STATE.md` 等 `01` 合入后再依次合并，避免缺接口假红灯）；
  2. `01` 合入后跑 Tier 0 秒检（`graphic-engine typecheck` + `doc-kernel.test.ts`）；
  3. 随到随合 `02/03/04/05`，每合 1 路仅审 `git status --short`、`git diff --stat` 与共享导出接口，小中导入/类型瑕疵当场秒修并 commit，随即跑该路 Tier 0 单测（≤ 45s，长日志重定向 `$env:KW37_LOG_DIR` 只读最后 30 行）；
  4. 当 Wave 1 全部 5 路合入且 Tier 0 全绿后，立刻在最新 `ctrl-kw37` 基线上派发 **Wave 2 `kw37v4-studio-html`** 并结束回合等待唤醒。

## 6. 终局单次轻量 Tier 1 联调（仅 Wave 2 合入后跑 1 次）
严格执行 `SPEC_VERIFY_GATE.md` 的 4 条靶向命令（修错只复测失败项，严禁现造新验收工程、严禁跑 Tier 2 全仓重回归）：
1. 全量类型检查 + 架构/边界门禁 + Vitest `tests/v37/EDITORIAL/` 全部单测；
2. Rust `editorial::` + `d07_cases::` + 重装 debug `rust/bin/kaiwu.exe`；
3. 编译单文件离线 HTML 工作室至 `D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html`；
4. 实拍 16 套母版全集缩略画廊 + Live2D 3 个时间点真机微动帧（验证帧哈希互异）+ 风格 DNA 识别再创造实拍 + `file://` 双击单文件 HTML 拖拽移动图层实拍。

## 7. 清理收口与极简回执（≤ 15 行）
关停全部临时测试进程 → `worker-release` + `worktree rm` + `git branch -D` 清理全部 6 路下级分支 → 核验 `git status --short` 干净与冻结目录零 diff → 向 Master 回传 ≤ 15 行结果表（HEAD SHA、自修摘要、各门禁退出码、实拍与单文件 HTML 路径）。
