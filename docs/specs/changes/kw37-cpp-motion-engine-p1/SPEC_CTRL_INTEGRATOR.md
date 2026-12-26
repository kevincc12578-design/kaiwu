# 管控与验收总管指令书（`ctrl-kw37` · `kw37-cpp-motion-engine-p1`）

Status: Done · 2026-12-13 · 集成提交 `fb4cbee`

> **仓库高优规则覆盖声明**：依据仓根目录 `AGENTS.md`，本仓内全部 Spec Flow 管控、施工、重试及接管统一使用 `codex` / `gpt-6.3-astra`（管控与 C++ 图形/系统核心均选 `high`），严格锁定标准服务档 `{"id":"serviceTier","value":"default"}`、`service_tier = "default"`、`fast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority` 或回退其他模型。

---

## 1. 角色与授权边界
- 在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`）统筹 2 路 100% 物理互斥 C++20 分支并发施工、随到随合、小中错当场秒修、终局单次轻量 Tier 1 实机编译与 GPU 渲染出片验收，清理全部 2 路施工分支后向 Master 发 ≤ 15 行浓缩硬证据 `worker_done`。
- **严禁事项**：不得合回主仓 `master`；不得触碰 `packages/**`、`apps/**`、`rust/**`、冻结目录与宿主配置；不得触碰用户已有 Colab 会话；不得实际改动用户当前 Windows 桌面壁纸（验证 `wallpaper` 仅走 `--dry-run`！）。

## 2. 前置基线与临时产物外置
- 核验位于 `D:\orca库\开物v3.7\ctrl-kw37` 且 `HEAD` 为 Master 提交的 Wave 0 基线 SHA（含 `assets/v37/editorial/scene-motion/` 完稿主画、深度图、4 通道遮罩与范例工程 JSON）。
- 编译中间 `.obj`/`.pdb` 输出至 `$env:TEMP\kw37p1-obj`（不污染 Git 工作区！）；最终二进制输出至 `native/kaiwu-motion-engine/bin/{kaiwu_motion.dll,kaiwu_motion.exe}`（或交付至 `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\`）；长日志写 `$env:TEMP\kw37p1-logs` 仅读最后 30 行，严控上下文 ≤ 120K。

## 3. 施工分支派发清单（Wave 1 两路并发）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p1-cpp-d3d11-core` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-cpp-motion-engine-p1\SPEC_AGENT_01_cpp_d3d11_core.md` | C++20 零依赖 JSON/WIC + HLSL 5.0 2.5D 动态壁纸完整渲染核 + `kaiwu_motion.dll` C ABI，图形/内存/FFI 核心选 high |
| Wave 1 | `kw37p1-cpp-host-cli` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-cpp-motion-engine-p1\SPEC_AGENT_02_cpp_host_cli.md` | Win32 60fps 预览窗 + `WorkerW` 真桌面壁纸宿主 + CLI/FFmpeg 极速出片 + MSVC 构建/验证脚本与单测，系统/Win32 边界选 high |

## 4. 并发起单与状态落盘
1. 派发前核对 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 均为 `service_tier = "default"`、`fast_mode = false`；
2. 按 Orca `parallel-start` 规范使用 `Start-Process -WindowStyle Hidden` 并发拉起 Wave 1 两路，收齐 `dispatchId` 与就绪回执写入 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`（请求值与实测值分列），随即结束回合等待唤醒。

## 5. 随到随合与小中错秒修
- 收到任一路 `worker_done` 仅查 `git status --short`、`git diff --stat` 与关键契约片段并立即 `git merge --no-ff`；
- 待 01 路与 02 路均合入 `ctrl-kw37` 后，立即跑 `native/kaiwu-motion-engine/scripts/build.ps1`（Tier 0 秒编 ≤ 20s）：若两路间出现极细微头文件字段名/类型签名微差，总控当场 `edit_file` 秒修并 commit；仅遇大块图形逻辑跑偏定向打回 1 轮。

## 6. 终局单次轻量 Tier 1 实机验收
- 仅执行 1 次 `SPEC_VERIFY_GATE.md` 列明的 3 条现成命令（`build.ps1`、`verify.ps1`、冻结/既有目录零差异检查），实机产出 `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\` 下的全部实拍 PNG 关键帧、左右深度视差对比帧、遮罩热图、无缝循环首尾差值报告以及 `60fps` MP4/WebM 视频；遇错 Fail-Fast，修错只复测失败项。

## 7. 清理与浓缩回报
- 确认无遗留预览窗/ffmpeg 测试进程、工作区干净（`.obj`/临时产物绝不留在仓内）；
- 释放并删除全部 2 路施工分支与 worktree，向 Master 发 ≤ 15 行浓缩硬证据（commit SHA、变更文件数、GPU 型号、单帧耗时、视差与无缝循环实测值、MP4/WebM ffprobe 数据与交付目录路径）。
