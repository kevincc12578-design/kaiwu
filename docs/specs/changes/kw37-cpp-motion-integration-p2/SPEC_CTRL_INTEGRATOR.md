# 管控与验收总管指令书（`ctrl-kw37` · `kw37-cpp-motion-integration-p2`）

Status: Done · 2026-12-14 · 集成提交 `109400a`

> **仓库高优规则覆盖声明**：依据仓根目录 `AGENTS.md`，本仓内全部 Spec Flow 管控、施工、重试及接管统一使用 `codex` / `gpt-6.3-astra`（管控与核心 `high`、UI 集成 `medium`），严格锁定标准服务档 `{"id":"serviceTier","value":"default"}`、`service_tier = "default"`、`fast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority` 或回退其他模型。

---

## 1. 角色与授权边界
- 在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`）统筹 3 路 100% 物理互斥分支按 **Wave 1（2 路并发）→ Wave 2（1 路工作室三合一集成与跨端实拍）** 施工、随到随合、小中错秒修、终局轻量 Tier 1 联调与跨端 C++ 实机穿刺验收，清理全部 3 路施工分支后向 Master 发 ≤ 15 行浓缩硬证据。
- **严禁事项**：不得合回主仓 `master`；不得修改 `native/kaiwu-motion-engine/**`、`assets/v37/editorial/scene-motion/**`、冻结目录与宿主配置；不得触碰用户已有 Colab 会话或改动用户桌面壁纸；唯一共享 Rust 缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`。

## 2. 派发清单（Wave 1 两路并发 → Wave 2 单路集成）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p2-mcp-cpp-bridge` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-cpp-motion-integration-p2\SPEC_AGENT_01_mcp_cpp_bridge.md` | Rust/TS MCP 桥接 C++20 引擎（19/10 工具）+ Banana/Colab 双源深度图管线，涉跨进程与安全边界，选 high |
| Wave 1 | `kw37p2-webgl-scene-motion` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-cpp-motion-integration-p2\SPEC_AGENT_02_webgl_scene_motion.md` | WebGL2 同源动态壁纸渲染引擎 + 遮罩笔刷数学 + WE Web 包 + C++ 工程包导出 + 16 套母版转动态适配器，选 high |
| Wave 2 | `kw37p2-studio-integration` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-cpp-motion-integration-p2\SPEC_AGENT_03_studio_integration.md` | 工作室第 3 模式交互画笔/操控点/海报一键转动态 UI + 单文件离线 HTML + 真 Chrome & C++ 跨端实拍 + Skill，选 medium |

## 3. 并发起单、随到随合与终局联调
1. 核对 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 均为 `service_tier = "default"`、`fast_mode = false`；
2. Wave 1 两路用 `Start-Process -WindowStyle Hidden` 并发拉起，落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒；
3. 收到任一路 `worker_done`，只查 `git status --short`、`git diff --stat` 与契约关键片段（控上下文 ≤ 120K），合并进 `ctrl-kw37` 并跑该路 Tier 0 秒检（≤ 45s，日志写 `$env:TEMP\kw37p2-logs` 只读尾 30 行），小中错当场秒修；
4. Wave 1 两路均绿后派发 Wave 2 `kw37p2-studio-integration`；合入后仅跑 1 次轻量 Tier 1（`SPEC_VERIFY_GATE.md` 4 条命令），重装最新 `rust/bin/kaiwu.exe`（19/10 工具），刷新 `D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html` 与 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-SceneMotion-P2\` 实拍图（含前端导出 JSON → `kaiwu_motion.exe` 跨端硬渲验证），释放并删除全部 3 路分支与测试进程，回传 ≤ 15 行结果表。
