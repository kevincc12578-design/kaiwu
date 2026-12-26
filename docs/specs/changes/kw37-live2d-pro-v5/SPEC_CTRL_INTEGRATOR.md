# 管控与验收总管指令书（`ctrl-kw37` · `kw37-live2d-pro-v5`）

Status: Done · 2026-12-13 · 集成提交 `03a65ae`

> **仓库高优规则覆盖声明**：依据仓根目录 `AGENTS.md`，本仓内全部 Spec Flow 管控与施工统一使用 `codex` / `gpt-6.3-astra`（管控与核心 `high`、UI `medium`），严格锁定标准服务档 `{"id":"serviceTier","value":"default"}`、`service_tier = "default"`、`fast_mode = false`，禁加速、禁回退其他模型。

## 1. 角色与授权边界
- 在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`）统筹 3 路物理互斥分支按 **Wave 1（2 路并发）→ Wave 2（1 路工作室集成与实拍）** 施工、随到随合、小中错秒修、终局轻量 Tier 1 联调与真 Chrome WebGL2 多帧 + PSD 导入实拍，释放清理全部 3 路施工分支后向 Master 发 ≤ 15 行浓缩硬证据。
- **严禁事项**：不得合回 `master`；不得触碰冻结目录与宿主配置；不得触碰用户已有 Colab 会话（如 `letter-26dc41778027`）；唯一共享 Rust 缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`。

## 2. 派发清单（Wave 1 两路并发 → Wave 2 单路集成）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37v5-colab-seethrough` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-live2d-pro-v5\SPEC_AGENT_01_colab_seethrough.md` | Colab GPU `See-Through` 自动拆层 CLI + Rust/TS MCP 18 工具升级，选 high |
| Wave 1 | `kw37v5-webgl-mesh-live2d` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-live2d-pro-v5\SPEC_AGENT_02_webgl_mesh_live2d.md` | WebGL2 32×32 高清原画网格形变引擎 + 零依赖 PSD 解析绑骨 + 替换厚涂原画 + 枯枝去白洞，选 high |
| Wave 2 | `kw37v5-studio-upgrade` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-live2d-pro-v5\SPEC_AGENT_03_studio_upgrade.md` | 工作室接入 WebGL2 高清原画 Live2D 舞台、PSD/单图拖入、单文件 HTML 重编与真机实拍，选 medium |

## 3. 并发起单、随到随合与上下文瘦身
1. Wave 1 两路用 `Start-Process -WindowStyle Hidden` 并发拉起，状态落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒；
2. 收到任一路 `worker_done`，只审 `git status --short`、`git diff --stat` 与关键契约片段（控上下文 ≤ 120K），合并进 `ctrl-kw37` 并跑该路 Tier 0 秒检（≤ 45s，日志重定向 `$env:TEMP\kw37v5-logs` 只读尾 30 行）；
3. Wave 1 两路均绿后派发 Wave 2 `kw37v5-studio-upgrade`；合入后跑 1 次轻量 Tier 1 联调（仅按 `SPEC_VERIFY_GATE.md` 4 条命令），重装最新 `rust/bin/kaiwu.exe`，刷新 `D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html` 与实拍图，释放清理全部 3 路分支后汇报 ≤ 15 行结果表。
