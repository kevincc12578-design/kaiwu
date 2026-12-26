# 管控与验收总管指令书（`ctrl-kw37` · `kw37-p5a-fix-flow-geometry`）

Status: Done · 已 2× 高倍特写复审归档 @ b05bd94 · 2026-12-15

> **仓规锁定声明**：严格遵守仓根目录 `AGENTS.md`，全部管控与 2 路施工统一 `codex / gpt-6.3-astra / high`，双端锁定标准服务档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`，严禁加速或回退其他模型。

## 1. 派发清单（单波 2 路 100% 物理互斥并发）

| 分支 `--name` | `--agent` | `--model` | `--effort` | `--spec-file` |
| :--- | :--- | :--- | :--- | :--- |
| `kw37p5a1-skull-body-hair-fix` | `codex` | `gpt-6.3-astra` | `high` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-p5a-fix-flow-geometry\SPEC_AGENT_01_skull_body_hair_fix.md` |
| `kw37p5a1-nb3-mcp-qa-flow-fix` | `codex` | `gpt-6.3-astra` | `high` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-p5a-fix-flow-geometry\SPEC_AGENT_02_nb3_mcp_qa_flow_fix.md` |

## 2. 执行流与收口硬要求
1. 复核 `kevincc/ctrl-kw37` 处于 Wave 0 基线且双端 Codex 配置锁定 `default / fast_mode=false`；
2. 按 `orca skills get orchestration --reference references/parallel-start.md` 单条 PowerShell 用 `Start-Process -WindowStyle Hidden` 并发拉起上述 2 路子分支，写 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒；
3. 随到随审 `git status --short` / `git diff --stat` → `git merge --no-ff` → 跑该路 Tier 0 秒检；
4. 2 路全部合入后，执行 1 次 `SPEC_VERIFY_GATE.md` 的 Tier 1 全量联调与真机实拍，**务必亲自用 `read_file` 审看 2× 高倍特写图 `rig-qa-silver/qa-closeup-2x.png`、`rig-qa-bald/qa-closeup-2x.png`、`p5a_layered_skull_audit.png` 与 `rig-qa-silver/qa-matrix-5x5.png`**——若肉眼仍看到鞋拔子下巴、锥子脸、楼梯锯齿刘海、粉红月牙肉边或歪头底边黑角，当场修到肉眼完全干净为止！
5. 刷新 `rust/bin/kaiwu.exe`、`build/Kaiwu-Motion-Engine-P1/`、`build/开物v3.7-平面与Live2D创作工作室.html` 与 `build/Kaiwu-v3.7-SkullNB3-P5A/`，关停临时进程、清空 `$env:TEMP\kw37p5a1-verify\`，释放并删除 2 个子分支与工作树（`ctrl-kw37` 工作树干净、`master` 未动），回传 ≤ 15 行三栏硬证据。
