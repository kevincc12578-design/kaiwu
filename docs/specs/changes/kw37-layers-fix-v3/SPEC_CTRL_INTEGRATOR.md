# 管控与验收总管指令书（`ctrl-kw37` · `kw37-layers-fix-v3`）

Status: Done · 2026-12-13 · 两路施工与 9 图 + 1:1 局部放大核验通过并清理完毕（`3b00375`）

## 1. 任务目标与边界
在 `D:\orca库\开物v3.7\ctrl-kw37`（`kevincc/ctrl-kw37`）统筹 2 路互斥施工（先合 `kw37l-layers-engine`，再合 `kw37l-layers-ui`），完成 Tier 0/1 全部门禁、重装最新 debug `rust/bin/kaiwu.exe`（若文件被旧 MCP 进程锁定按原子换名策略处理）、重编单文件离线 HTML `D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html`、重拍全部 9 张高清实拍图 + 1 张 `01_ark_chronos_replica` 右上角卡片穿插局部放大核验图 `01_ark_plate_closeup.png`，清理 2 路分支后发 `worker_done`。

- 唯一共享 Rust 缓存：`CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`。
- 严禁合回 `master`、严禁改冻结目录、严禁改宿主配置。

## 2. 派发清单（单波 2 路 100% 互斥并行）

| 批次 | `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37l-layers-engine` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-layers-fix-v3\SPEC_AGENT_01_layers_engine.md` |
| Wave 1 | `kw37l-layers-ui` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-layers-fix-v3\SPEC_AGENT_02_layers_ui.md` |

## 3. 终局 Tier 1 验收（全部必须退出 `0`）
1. `pnpm --filter @kaiwu/graphic-engine typecheck`、`pnpm --filter @kaiwu/workbench typecheck`、`pnpm --filter @kaiwu/workbench build`、`pnpm check:arch`、`node scripts/v37/boundaries/check.mjs`；
2. `pnpm exec vitest run tests/v37/EDITORIAL/ apps/workbench/tests/server-security.test.ts`；
3. Rust `editorial::` 与 `d07_cases::`（设 `D07_REPO` 与 `KAIWU_STUDIO_BIN`）全过，重装 `rust/bin/kaiwu.exe`；
4. `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`；
5. `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial" --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`；
   - 核验 `editorial-gallery-report.json` 全部通过（零外链、零报错、零溢出），包含 `05_standalone_html_studio.png`（实测验证新 PS 倒序图层面板可点击上移/下移图层与显隐切换！）；
   - 额外导出 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial\01_ark_plate_closeup.png`（裁剪 `01_ark_chronos_replica.png` 右上角 480×360 区域便于 Master 肉眼零穿模验收）并同步刷新 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial.html`；
6. 清理 2 路施工分支与 worktree，确保零残留测试进程后向 Master 发 `worker_done`。
