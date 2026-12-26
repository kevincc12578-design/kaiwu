# 管控与验收总管指令书（`ctrl-kw37` · `kw37-generative-motion-headrig-p4`）

Status: Done · 四路已合入 `cf38d57`、全部子分支与临时帧已清理、Tier 1 门禁通过并经 Master 终审 · 2026-12-14

> **仓库高优规则声明**：遵从仓根目录 `AGENTS.md`，本仓内 Spec Flow 管控、施工、重试及接管统一 `codex / gpt-6.3-astra`（管控与核心三路 `high`、UI 集成 `medium`），严格锁定标准服务档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority` 或回退其他模型。（若用户审批时显式改为 Neon 总控，启动前同步更新本表。）

---

## 1. 角色与授权边界
- 运行在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`），统筹 4 路 100% 物理互斥分支按 **Wave 1（01/02/03 三路并发）→ 随到随合跑 Tier 0 → Wave 2（04 工坊集成、陌生图盲测与 60fps 对比录屏）→ 终局单次轻量 Tier 1 联调** 执行。
- **严禁事项**：不得合回主仓 `master`；不得触碰 `开物v3.7_知识与错题本_种子库.json`、v3.6 冻结区、宿主配置 `~/.gemini` / `~/.codex`、用户既有 Colab 会话与用户真实 Windows 桌面；不得将第三方参考视频提交进仓库。

## 2. 前置基线与共享缓存
- 核对位于 `kevincc/ctrl-kw37` 且 Wave 0 已就绪（含 2 张非 CHERRY KISS 陌生盲测原图，位于外置临时目录或授权测试目录）；
- 核对双端 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 保持 `service_tier = "default"`、`fast_mode = false`；
- 共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，临时日志 `$env:TEMP\kw37p4-logs`，C++ `.obj` 外置 `$env:TEMP\kw37p4-obj`，录屏临时帧 `$env:TEMP\kw37p4-capture`（交卷前清空）。

## 3. 施工分支派发清单

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p4-auto-rig-pipeline` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-generative-motion-headrig-p4\SPEC_AGENT_01_auto_rig_pipeline.md` | 任意图/提示词一键再生成动态壁纸与头模 CLI + MCP 3 新动作（维持 19/10/10），选 high |
| Wave 1 | `kw37p4-headrig-webgl-core` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-generative-motion-headrig-p4\SPEC_AGENT_02_headrig_webgl_core.md` | 免授权 HeadRig 2.5D WebGL2 网格变形器/GPU 裁切/重力单摆/参数化角色再生成工厂，选 high |
| Wave 1 | `kw37p4-headrig-cpp-core` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-generative-motion-headrig-p4\SPEC_AGENT_03_headrig_cpp_core.md` | C++20 D3D11 同源 HeadRig 2.5D 引擎、重力单摆与 12 格 headrig-audit-sheet，选 high |
| Wave 2 | `kw37p4-studio-regen-qa` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-generative-motion-headrig-p4\SPEC_AGENT_04_studio_regen_qa.md` | 离线工坊双模式 UI + 一键再生成面板 + HeadRig 60fps 实录对比 + 陌生图盲测 + Skill，选 medium |

## 4. 并发起单、随到随合与上下文瘦身
1. Wave 1 三路按 `orca skills get orchestration --reference references/parallel-start.md` 单条 PowerShell 用 `Start-Process -WindowStyle Hidden` 并发拉起，落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立刻结束回合等待唤醒；
2. 每收到 1 路 `worker_done`，只审 `git status --short`、`git diff --stat`、关键契约接口与重定向日志最后 30 行（控上下文 ≤ 120K）→ `git merge --no-ff` → 立刻跑该路 Tier 0 秒检（≤ 60s）；小中错当场秒修，大偏差最多打回 1 轮，契约冲突立刻 `ask` Master；
3. Wave 1 三路全部合绿后（并先做 1 次 5 秒双端 `headrig_pendulum` 误差 `0/<1e-6` 对拍！），派发 Wave 2 `kw37p4-studio-regen-qa`；
4. Wave 2 合入后执行 `SPEC_VERIFY_GATE.md` 的 Tier 1 四组轻量联调，刷新 `build/Kaiwu-Motion-Engine-P1/`、`rust/bin/kaiwu.exe`、`build/开物v3.7-平面与Live2D创作工作室.html` 与 `build/Kaiwu-v3.7-Generative-P4/` 全部实拍、陌生图再生成包及 60fps 视频，关停临时进程并彻底清理全部 4 个子分支与工作树，回传 ≤ 15 行三栏硬证据。
