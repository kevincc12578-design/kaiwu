# 管控与验收总管指令书（`ctrl-kw37` · `kw37-motion-physics-eye-cam-p3`）

Status: Done · 三路已合入 `750f813`、全部子分支已清理、Tier 1 门禁通过并经 Master 终审 · 2026-12-14

> **仓库高优规则覆盖声明**：依据仓根目录 `AGENTS.md`，本仓内全部 Spec Flow 管控、施工、重试及接管统一使用 `codex` / `gpt-6.3-astra`（管控与复杂核心 `high`、UI 集成 `medium`），严格锁定标准服务档 `{"id":"serviceTier","value":"default"}`、`service_tier = "default"`、`fast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority` 或回退其他模型。

---

## 1. 角色与授权边界
- 在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`）统筹 3 路 100% 物理互斥分支按 **Wave 1（2 路并发）→ Wave 2（1 路工坊交互与真机实拍）** 施工、随到随合、小中错当场秒修、终局轻量 Tier 1 联调，清理全部 3 路施工分支后向 Master 发 ≤ 15 行浓缩硬证据。
- **严禁事项**：不得合回主仓 `master`；不得触碰冻结目录、宿主配置、用户既有 Colab 会话与用户真实 Windows 桌面；共享 Rust 缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`，C++ 临时 `.obj` 写 `$env:TEMP\kw37p3-obj`。

## 2. 派发清单（Wave 1 两路并发 → Wave 2 单路集成）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p3-cpp-physics-audit` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-motion-physics-eye-cam-p3\SPEC_AGENT_01_cpp_physics_audit.md` | C++20 二阶物理滞后 + 4 层 Eye Kit HLSL + `audit-sheet` 子命令 & MCP + 原画回填审计脚本，选 high |
| Wave 1 | `kw37p3-webgl-physics-cam` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-motion-physics-eye-cam-p3\SPEC_AGENT_02_webgl_physics_cam.md` | WebGL2 同源二阶物理滞后 + 4 层 Eye Kit 裁切眼神追随 + 零外链本地摄像头头部追踪器，选 high |
| Wave 2 | `kw37p3-studio-ux-qa` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-motion-physics-eye-cam-p3\SPEC_AGENT_03_studio_ux_qa.md` | 工坊摄像头视差/居中/物理惯性/眼神开关/质检表导出 UI + 单文件离线 HTML 重编 + 真机实拍与 Skill，选 medium |

## 3. 并发起单、随到随合与终局联调
1. 核对双端 Codex 配置锁定 `service_tier = "default"`、`fast_mode = false`；
2. Wave 1 两路按 Orca `parallel-start` 用 `Start-Process -WindowStyle Hidden` 并发拉起，落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒；
3. 收到任一路 `worker_done`，只审 `git status --short`、`git diff --stat` 与契约片段（控上下文 ≤ 120K）→ `git merge --no-ff` → 跑该路 Tier 0 秒检（≤ 45s，长日志写 `$env:TEMP\kw37p3-logs` 仅读尾 30 行），小中错当场秒修；
4. Wave 1 两路均绿后派发 Wave 2 `kw37p3-studio-ux-qa`；合入后跑 1 次轻量 Tier 1（`SPEC_VERIFY_GATE.md` 4 条命令），刷新 `build/Kaiwu-Motion-Engine-P1/` 二进制、`rust/bin/kaiwu.exe`、`build/开物v3.7-平面与Live2D创作工作室.html` 与 `build/Kaiwu-v3.7-Motion-P3/` 实拍及 `audit-sheet.png`，彻底释放删除 3 路分支与临时进程，回传 ≤ 15 行硬证据。
