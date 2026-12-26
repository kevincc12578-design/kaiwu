# 管控与验收总管指令书（`ctrl-kw37` · `kw37-surface-bound-npr-p6`）

Status: Done · Phase 6 工程验收通过 (a62dd0c) · 2026-12-15

> **仓规锁定声明**：严格遵守仓根目录 `AGENTS.md`，全部 Spec Flow 管控与 3 路施工统一 `codex / gpt-6.3-astra`（管控与 Wave 1 两路核心 `high`、Wave 2 接驳与 CI `medium`），双端锁定标准服务档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`，严禁开启 `fast` / `ultrafast` / `priority` 或回退其他模型。

## 1. 两波派发清单（Wave 1 并发核心底座 → Wave 2 接驳工坊与 6 道反假绿 CI）

| 波次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p6-ccs-surface-dual` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-surface-bound-npr-p6\SPEC_AGENT_01_ccs_surface_dual.md` |
| Wave 1 | `kw37p6-motion-chain-kernel` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-surface-bound-npr-p6\SPEC_AGENT_02_motion_chain_kernel.md` |
| Wave 2 | `kw37p6-studio-antifake-ci` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-surface-bound-npr-p6\SPEC_AGENT_03_studio_antifake_ci.md` |

## 2. 执行流、静态裸审铁律与收口要求
1. 核对 `kevincc/ctrl-kw37` 处于 Wave 0 基线且双端 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 保持 `service_tier = "default"`、`fast_mode = false`；
2. Wave 1 两路按 `orca skills get orchestration --reference references/parallel-start.md` 单条 PowerShell 用 `Start-Process -WindowStyle Hidden` 并发拉起，写 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒；
3. 随到随审 `git status --short` / `git diff --stat` 与关键契约片段（严禁全量通读全部业务源码，控上下文 ≤ 120K）→ `git merge --no-ff` → 跑该路 Tier 0 秒检（≤ 60s）；小中错当场秒修，大偏差最多打回 1 轮，契约冲突立刻 `ask` Master；
4. Wave 1 两路合绿后派发 Wave 2 `kw37p6-studio-antifake-ci`（`medium`）；
5. Wave 2 合入后执行 1 次 `SPEC_VERIFY_GATE.md` 的 Tier 1 全量联调与真机实拍，**务必遵守「先关动效审静态转头」铁律**：
   - 先亲自查验 **静态裸转头逐角度 2× 对照图 `p6_static_yaw_sweep_2x.png`**（`0° / +10° / +15° / +20° / +25° / +30° / +35°`，关掉一切呼吸与发丝摆动！）：若 25° 静态仍有明显换脸、远眼挤扁或卡死，当场打磨曲面参数至肉眼自然为止，绝不靠摆头发遮丑！
   - 再查验 **跨画幅对照图 `p6_cross_aspect_compare.png`**（`1280×720` vs `1279×720` vs `1024×1024` vs `720×1280` 同一动作同方向！）与 **`G0–G4` + 4 项变异攻击全绿报告 `p6-antifake-report.json`**；
   - 最后查验动态 60fps 5 章节视频（重点核实鼠标移出停留平滑回正零瞬移与五级主次相位序！）与双端 12 格（WebGL2 vs RX 6800 XT C++20）；
6. 刷新 `rust/bin/kaiwu.exe`、`build/Kaiwu-Motion-Engine-P1/`、`build/开物v3.7-平面与Live2D创作工作室.html` 与 `build/Kaiwu-v3.7-SurfaceNPR-P6/`，关停临时进程、清空 `$env:TEMP\kw37p6-verify\`，释放并删除全部 3 个子分支与工作树（保持 `ctrl-kw37` 干净、`master` 未动），回传 ≤ 15 行三栏硬证据与实拍绝对路径。
