# 管控与验收总管指令书（`ctrl-kw37` · `kw37-gflow-layered-pipeline-p7a`）

Status: In-Progress · 用户已审批开工 · 2026-12-15

> **仓规锁定声明**：严格遵守仓根目录 `AGENTS.md` 与全局标准服务档禁令，管控与全部 2 路施工统一 `--agent codex --model gpt-6.3-astra`（管控与 Wave 1 核心拆图管线 `high`、Wave 2 运行时与隔离 CI `medium`），双端 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 全程锁定 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`，严禁开启 `fast` / `ultrafast` / `priority` 或回退其他模型。

## 1. 两波派发清单（Wave 1 拆图补底流水线 → Wave 2 独立图层渲染与隔离 CI）

| 波次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p7a-gflow-layered-pipeline` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-gflow-layered-pipeline-p7a\SPEC_AGENT_01_gflow_layered_pipeline.md` |
| Wave 2 | `kw37p7a-layered-runtime-ci` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-gflow-layered-pipeline-p7a\SPEC_AGENT_02_layered_runtime_ci.md` |

## 2. 执行流、真机预检熔断铁律与收口要求
1. 核对 `kevincc/ctrl-kw37` 处于 Wave 0 基线且双端 Codex 配置锁定 `service_tier = "default"`、`fast_mode = false`；落盘 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`；
2. 派发 Wave 1 `kw37p7a-gflow-layered-pipeline`（`--worktree new-child --base-branch kevincc/ctrl-kw37 --comment '{"id":"serviceTier","value":"default"}'`）后结束回合等待唤醒；
3. Wave 1 返回后审 `git status --short` / `git diff --stat` 与关键契约片段（控上下文 ≤ 120K）→ `git merge --no-ff` → 跑 Wave 1 Tier 0 秒检（`py_compile` + `gflow-layered-pipeline.test.ts` + 离线 `--gflow-stub` 全链路冒烟）→ 释放并删除 Wave 1 分支和工作树；
4. 派发 Wave 2 `kw37p7a-layered-runtime-ci`（`medium`）→ 返回后审查合并 → 跑 Wave 2 Tier 0 秒检（`typecheck` + `layered-isolation.test.ts` + 离线 stub 单部件隔离 CI）；
5. **端到端真机实跑（核心验证环节，严禁造假！）**：
   - 先运行 `gflow auth status` 预检登录态（profile `LOCAL_PROFILE`）；
   - **情况 A（Flow 登录态有效）**：直接执行 1 轮完整真机端到端流水线（复用已有 Flow 项目 `LOCAL_PROJECT` 或默认项目，强制串行 + 开启 `--resume` 断点缓存）：
     1. `gflow-layered-pipeline.py` 使用内置壁纸高危验证提示词调用 `gflow image t2i --model nano3 --aspect 16:9` 生成全新未调试测试原画；
     2. 串行执行 `gflow image layers`（Nano Banana 3 Image Extract，0 Veo credits）拆出干净背景、静体人物、带镂空发环的左右发束与左右独立耳坠，按质检阈值自动决定是否调用 `gflow image i2i --ref --model nano3` 补底，完成 SIFT 亚像素配准、发环孔洞拓扑检测与缺底限幅定级，生成 `layered-wallpaper.json` 与全层质检拼图 `p7a_pipeline_layers_sheet.png`；
     3. 调用 `build-layered-preview-html.mjs` 生成自包含离线可交互 HTML（支持按 `D` 显隐部件、看纯背景、只摆单件与 3× 放大）；
     4. 在真实 Chrome（RX 6800 XT 硬件 WebGL2）上运行 `verify-layered-isolation.mjs` 跑完 `L0–L3` 隔离门禁与 60fps 同轨对比视频录制 `p7a_isolation_compare_60fps.mp4`；
     5. **必须亲自逐层检查 `p7a_pipeline_layers_sheet.png`、发环透明图、补底背景与视频抽帧**，如实记录 Banana 3 自动拆图里哪些层达标、哪些层有碎边/误拆/配准偏差或需要 `i2i` 二次补底，输出诚实报告 `p7a-e2e-verification-report.json` 与交付索引 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-LayeredPipeline-P7A\index.html`！
   - **情况 B（预检或调用返回 `GFLOW_AUTH_EXPIRED`）**：
     - 严禁试图绕过登录、严禁用假图冒充真机！
     - 先用离线 `--gflow-stub` 跑通全部工程门禁与隔离 CI 产出离线验证证据，然后**立即调用 `orca orchestration ask` 暂停并向 Master 上报 `GFLOW_AUTH_EXPIRED`**（精确附上 `gflow auth login --profile LOCAL_PROFILE` 提示），待用户手动在可见浏览器完成登录并经 Master 回复后，立刻利用 `--resume` 从断点续跑完成真机端到端实测！
6. 全部验证收口后：确认保护区与 `master @ 1143d0e` 空 diff，确认 MCP `19/10/10`，清空临时验收目录并释放删除全部下级施工分支和工作树（`ctrl-kw37` 干净），回传 ≤ 15 行三栏诚实硬证据（① 端到端真机耗时/配准/孔洞/补底/零拉扯实测指标、② Banana 3 自动拆图真实优点与瓶颈清单、③ 交付物绝对路径与保护区状态）。
