# 管控与验收总管指令书（`ctrl-kw37` · `kw37-headrig-skull-nb3-p5a`）

Status: Done · 已验收归档 @ 7efa96a · 2026-12-14

> **仓规锁定声明**：严格遵守仓根目录 `AGENTS.md`，全部 Spec Flow 管控与施工统一 `codex / gpt-6.3-astra`（管控与 Wave 1 核心三路 `high`、Wave 2 UI/QA `medium`），严格锁定标准服务档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority` 或回退其他模型。

---

## 1. 角色与授权边界
- 运行在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`），统筹 4 路 100% 物理互斥分支按 **Wave 1（01/02/03 三路并发）→ 随到随合跑 Tier 0 → Wave 2（04 工坊升级、5×5 Rig QA 实拍与 Skill）→ 终局单次轻量 Tier 1 联调** 闭环执行。
- **严禁事项**：不得改动主仓 `master`（含 `demos/swiss-overprint-studio`）、`开物v3.7_知识与错题本_种子库.json`、`physics-spring.ts` / `physics_spring.hpp`、v3.6 冻结区、宿主配置 `~/.gemini` / `~/.codex`、用户既有 Colab 会话与用户真实 Windows 桌面；严禁复制第三方受版权限制角色素材或视频进仓库。

## 2. 前置基线与共享缓存
- 核对位于 `kevincc/ctrl-kw37` 且 Wave 0 基线已提交；
- 核对双端 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 锁定 `service_tier = "default"`、`fast_mode = false`；
- 共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`；临时日志与录屏外置 `$env:TEMP\kw37p5a-verify\`（完工前清空）。

## 3. 施工分支派发清单

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p5a-skull-headrig-dual` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-headrig-skull-nb3-p5a\SPEC_AGENT_01_skull_headrig_dual.md` | WebGL2 + C++20 双端同源 SkullSurface 15 行颅面重塑、贴缘弯曲抗锯齿睫毛、透刘海三件套与 6DoF 身体联动，选 high |
| Wave 1 | `kw37p5a-physics3-lip-filter` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-headrig-skull-nb3-p5a\SPEC_AGENT_02_physics3_lip_filter.md` | 240Hz 可 Seek 14 链 Physics3、One-Euro 分级防抖与 FFT 5 频段 AIUEO 擦音口型（不碰已 0 误差壁纸弹簧），选 high |
| Wave 1 | `kw37p5a-nb3-split-nano3-mcp` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-headrig-skull-nb3-p5a\SPEC_AGENT_03_nb3_split_nano3_mcp.md` | 0 积分 `gflow image layers` 4 轮拆件 + 6000 点 SIFT 配准 + 脸后破洞阻断 + `nano3` 迁移 + MCP 19/10/10 守恒扩展，选 high |
| Wave 2 | `kw37p5a-studio-rigqa-skill` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-headrig-skull-nb3-p5a\SPEC_AGENT_04_studio_rigqa_skill.md` | 统一导出 + HeadRig 工坊 UI（透刘海/AIUEO/防抖/Physics3）+ 5×5 `rig-qa-matrix.mjs` 量化实拍 + Skill SOP，选 medium |

## 4. 并发起单、随到随合与终局收口
1. Wave 1 三路按 `orca skills get orchestration --reference references/parallel-start.md` 单条 PowerShell 用 `Start-Process -WindowStyle Hidden` 并发拉起，落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒；
2. 每收到 1 路 `worker_done`，只审 `git status --short`、`git diff --stat`、契约片段与重定向日志最后 30 行（控上下文 ≤ 120K）→ `git merge --no-ff` → 立即跑该路 Tier 0 秒检（≤ 60s）；小中错当场秒修，大偏差最多打回 1 轮，契约冲突立刻 `ask` Master；
3. Wave 1 三路全部合绿后派发 Wave 2 `kw37p5a-studio-rigqa-skill`；
4. Wave 2 合入后执行 1 次 `SPEC_VERIFY_GATE.md` 的 Tier 1 四组轻量联调，亲自用 `read_file` 审看 `qa-matrix-5x5.png`、`qa-expressions-strip.png`、`p5a_headrig_cpp_audit.png`、`p5a_headrig_web_audit.png`、`p5a_layered_skull_audit.png`、`rear_hair.png`，并确认 `rig-qa-silver/p5a_live2d_5chapter_showcase.mp4` 60fps 解码通过；刷新 `build/Kaiwu-Motion-Engine-P1/`、`rust/bin/kaiwu.exe`、`build/开物v3.7-平面与Live2D创作工作室.html` 与 `build/Kaiwu-v3.7-SkullNB3-P5A/`，关停临时进程、清空临时帧并彻底释放删除全部 4 个子分支与工作树，回传 ≤ 15 行三栏硬证据。
