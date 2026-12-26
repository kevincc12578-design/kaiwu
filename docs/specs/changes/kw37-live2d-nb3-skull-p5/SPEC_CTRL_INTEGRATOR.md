# SPEC CTRL INTEGRATOR · Phase 5 双波 Neon 总控调度与流水线验收蓝图

- **Spec Slug**: `kw37-live2d-nb3-skull-p5`
- **Controller Role**:
  - **Mega-Wave 1 总控**：`ctrl-kw37-p5-w1`（`--agent antigravity --model gemini-4-neon --effort high`，于 `ctrl-kw37` 切出；`Agent 04` 在主仓 `master` 下独立合入，不交叉污染）
  - **Mega-Wave 2 总控**：`ctrl-kw37-p5-w2`（`--agent antigravity --model gemini-4-neon --effort high`，于 Mega-Wave 1 合入后的 `ctrl-kw37` 切出）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)
- **Verify Gate**: [SPEC_VERIFY_GATE.md](SPEC_VERIFY_GATE.md)

---

## 1. 角色边界与绝对红线

1. **严禁越界包办与爆上下文**：总控专职并发起单、一跳答疑、DAG 随到随合（Rolling Merge）、Tier 0 秒检、小中瑕疵当场秒修、末路 1 次超轻 Tier 1 联调与实拍审图、清理下级分支；收单仅扫 `git status --short`、`git diff --stat`、共享契约片段与日志尾 30 行，严控上下文 `≤ 120K`。
2. **双基线隔离红线**：
   - `Agent 01 / 02 / 03 / 05 / 06 / 07` 仅在 `ctrl-kw37` 体系施工与合入；
   - `Agent 04`（现代主义海报工坊 v2.5）仅在主仓 `master` 独立 `ctrl-poster-v25`（或由 Master 直接派发单路管控）落地，严禁把 `demos/swiss-overprint-studio` 与 `ctrl-kw37` 混分支合并！
3. **全局标准服务硬锁定**：全部 Codex 施工分支一律 `--agent codex --model gpt-6.3-astra --effort <medium|high>`，派发前核验 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 保持 `service_tier = "default"`、`fast_mode = false`，严禁开启 `fast`/`ultrafast`/`priority`。
4. **共享构建缓存**：
   - Rust 增量编校复用仓级共享目录：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`，`$env:CARGO_BUILD_JOBS = "4"`；
   - 临时测试产物与实拍图一律外置 `$env:TEMP\kw37-p5-verify\`，严禁落入仓库；
   - C++ D3D11 仅在 `Agent 05` 合入后由总控单线程运行 1 次 `native/kaiwu-motion-engine/scripts/build.ps1` 与 `engine_tests.exe`。

---

## 2. 两波派发清单（单波 ≤ 4 路并发，严守 ≤ 5 可视化分支）

### Mega-Wave 1A · `ctrl-kw37` 核心引擎 3 路（总控 `ctrl-kw37-p5-w1`）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1A | `p5-skull-webgl2` | `codex` | `gpt-6.3-astra` | `high` | `default` | `SPEC_AGENT_01_skull_surface_webgl2.md` | 颅面轮廓投影、4×4 Bezier FFD、9 轴网格与 WebGL2 FBO 软裁（核心图形几何） |
| Wave 1A | `p5-physics-track-lip` | `codex` | `gpt-6.3-astra` | `high` | `default` | `SPEC_AGENT_02_physics3_tracking_lipsync.md` | 可 Seek 耦合多段摆锤 ODE、ARKit 52 6DoF + One-Euro 与 FFT 共振峰口型（核心物理与信号算法） |
| Wave 1A | `p5-gflow-nb3-split` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `SPEC_AGENT_03_gflow_layers_sift_split.md` | `gflow image layers` 四轮编排、OpenCV SIFT 配准与遮挡洞检查脚本（清晰适配管道） |

### Mega-Wave 1B · 主仓 `master` 海报工坊 v2.5 独立 1 路（总控 `ctrl-poster-v25`，可与 Wave 1A 错峰或独立启动）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1B | `p5-poster-v25` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `SPEC_AGENT_04_poster_studio_v25_nano3_svg.md` | 海报工坊升级 `nano3` + 原生 `2:3` + `gflow image svg` 分层编辑 |

### Mega-Wave 2 · `ctrl-kw37` 原生桌宠、MCP/UI 与 Rig QA 闭环 3 路（待 Wave 1A 合入后起单，总控 `ctrl-kw37-p5-w2`）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 2 | `p5-native-pet-holo` | `codex` | `gpt-6.3-astra` | `high` | `default` | `SPEC_AGENT_05_native_pet_holocard.md` | C++20 Win32/DComp 透明置顶桌宠 + WebGL2 离线全息/SAR 闪卡（原生 C++ + 图形） |
| Wave 2 | `p5-mcp-workbench` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `SPEC_AGENT_06_mcp_workbench_ui.md` | Live2D 统一导出、MCP 19/10 工具守恒扩展、Rust 同步与工作台 UI |
| Wave 2 | `p5-rig-qa-skill` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `SPEC_AGENT_07_rig_qa_loop_and_skill.md` | Playwright + Chrome + ffmpeg 自动化 5×5 视觉量化闭环脚本与 Skill SOP 沉淀 |

---

## 3. 并发起单与 `CTRL_STATE.md` 落盘

每波总控开工先加载 `orchestration` 与 `references/parallel-start.md`，核对 `codex` 模型与标准服务档后，单条 PowerShell 命令用 `Start-Process -WindowStyle Hidden` 并发拉起本波全部施工分支，收齐回执并落盘至 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`（逐路分列请求值与实测回显），随即结束回合等待唤醒。

---

## 4. 流水线随到随合（Rolling Merge）与 Tier 0 秒检

- **Wave 1A 随到随合**（3 路完全无前置依赖，先到先 `git merge --no-ff` + 跑对应 Tier 0 秒检 ≤ 45 秒）：
  - `p5-skull-webgl2` → `pnpm exec vitest run tests/v37/EDITORIAL/skull-surface-webgl2.test.ts`
  - `p5-physics-track-lip` → `pnpm exec vitest run tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts`
  - `p5-gflow-nb3-split` → `pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts`
- **Wave 2 随到随合**（`p5-native-pet-holo` 优先合入以供 `p5-mcp-workbench` 与 `p5-rig-qa-skill` 复用导出）：
  - `p5-native-pet-holo` → `native/kaiwu-motion-engine/scripts/build.ps1` + `engine_tests.exe` + `vitest run tests/v37/EDITORIAL/holo-card-pet.test.ts`
  - `p5-mcp-workbench` → `pnpm --filter @kaiwu/live2d-runtime typecheck` + `pnpm --filter @kaiwu/mcp-server typecheck` + MCP 19/10 工具数守恒断言
  - `p5-rig-qa-skill` → `pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts`

---

## 5. 终局超轻 Tier 1 联调、亲眼审图与整洁收口

- 每波末路合入后仅执行 1 次 `SPEC_VERIFY_GATE.md` 对应的 Tier 1 靶向命令（≤ 2 分钟，修错只复测失败项）；
- 总控必须亲自用 `read_file` 审看：
  - Wave 1B：`demos/swiss-overprint-studio` 的 SVG 分层编辑与 2:3 导出实拍；
  - Wave 2：`qa-matrix-5x5.png`、`qa-expressions-strip.png`、全息闪卡离线 HTML 实拍与 `rear_hair.png` 质检卡；
- 验收全绿后关停全部临时测试进程 → 核查无未提交孤本 → 逐个 `worker-release` + `worktree rm` 清理全部下级分支 → 向 Master 回传 ≤ 15 行三栏归因硬证据 `worker_done`。
