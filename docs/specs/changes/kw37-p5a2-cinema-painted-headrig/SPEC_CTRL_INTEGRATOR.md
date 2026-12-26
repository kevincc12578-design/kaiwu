# 管控与验收总管指令书（`ctrl-kw37` · `kw37-p5a2-cinema-painted-headrig`）

Status: Done · 已 2× 高倍特写复审归档 @ ace1eed · 2026-12-15

> **仓规锁定声明**：严格遵守仓根目录 `AGENTS.md`，全部管控与 2 路施工统一 `codex / gpt-6.3-astra / high`，双端锁定标准服务档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`。

## 1. 两波派发清单（Wave 1 先生成真机配准 16 层厚涂包 → Wave 2 升级双端电影级厚涂渲染与工坊首屏）

| 波次 | 分支 `--name` | `--agent` | `--model` | `--effort` | `--spec-file` |
| :-: | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37p5a2-nb3-jpg-autofill-pack` | `codex` | `gpt-6.3-astra` | `high` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-p5a2-cinema-painted-headrig\SPEC_AGENT_01_nb3_jpg_autofill_pack.md` |
| Wave 2 | `kw37p5a2-cinema-painted-dual` | `codex` | `gpt-6.3-astra` | `high` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-p5a2-cinema-painted-headrig\SPEC_AGENT_02_cinema_painted_dual.md` |

## 2. 执行与严审闭环
1. 启动 Wave 1 路 01，落盘 `CTRL_STATE.md` 等待唤醒；
2. 路 01 完工后审 diff → `git merge --no-ff` → 跑 Tier 0，**并亲自用原图核验 `assets/v37/editorial/headrig-cyber/qa/compare.jpg` 与 `rear_hair.png`**（确认 6000 点 SIFT 对齐清晰零重影、脸后暗发补底严密零破洞、16 层 PNG 资产体积可控）→ 立刻派发 Wave 2 路 02；
3. 路 02 完工后审 diff → `git merge --no-ff` → 跑 Tier 1 全量联调与真机实拍，**务必逐张严审 2× 高倍特写 `cyber-cinema-qa/qa-closeup-2x.png`、工坊首屏 `p5a2_studio_cyber_cinema.png`、双端 12 格 `p5a2_cyber_cpp_audit.png` vs `p5a2_cyber_web_audit.png` 及 5 章节 60fps 演出视频抽帧**——若出现塑料嘴线、闭眼残影、脸后漏底、白边黑角或画质发糊，当场修到电影级干净后再交卷！
4. 刷新 `build/开物v3.7-平面与Live2D创作工作室.html`、`build/Kaiwu-Motion-Engine-P1/`、`build/Kaiwu-v3.7-SkullNB3-P5A/`，清空临时目录，释放删除全部 2 个子分支与工作树（保持 `ctrl-kw37` 干净、`master` 未动），回传 ≤ 15 行三栏硬证据与实拍图/视频绝对路径。
