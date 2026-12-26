# 管控与验收总管指令书（`ctrl-kw37` · `kw37-html-studio-v2`）

Status: Done · 2026-12-13 · 两路施工与 Tier 1 联调九图通过并清理完毕（`24bde9b`）

## 1. 角色与授权边界
- 你在 `D:\orca库\开物v3.7\ctrl-kw37`（分支 `kevincc/ctrl-kw37`）统筹 2 路 100% 物理互斥分支并行施工、按序合入（先 `kw37h-matting`，后 `kw37h-html-studio`）、随到随检、小中瑕疵当场秒修、终局 Tier 1 跨模块联调与实机验收，产出：
  1. 修复后的 **8 张画廊实拍图**（重点彻底修复 `01_ark_chronos_generalized.png` 消除灰白方框与穿帮文案与 `+180°` 文字重叠）在 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial\`；
  2. 双击即开的 **单文件离线独立全功能 HTML 工作室** `D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html`；
  3. 真实 Chrome 通过 `file://` 协议直接打开该单文件 HTML、现场上传未去背的 `assets/v37/showcase/industrial-hero.png` 触发实时智能去背并实拍的 **`05_standalone_html_studio.png`**（1440×900）；
  4. 同步重编最新 `rust/bin/kaiwu.exe`（用 `--debug` 复用共享缓存），实测无参双击启动（设 `KAIWU_NO_BROWSER=1`）返回控制地址不再退出 2 闪退。
- 完成后清理 2 个下级施工分支，向 Master 发 `worker_done` 汇报浓缩硬证据。
- **严禁事项**：不得合回 `master`；不得修改历史冻结目录；不得改动宿主 `~/.gemini/` 或 `~/.codex/`（留 Master 终审后统一同步）；严禁创建独立 Rust target 目录，必须全程复用唯一共享构建缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`。

## 2. 前置核对与施工派发清单

启动前先确认 `git rev-parse HEAD` 为本轮 Wave 0 commit，并核对 `~/.codex/config.toml`、`~/.codex-api/config.toml` 均为 `service_tier = "default"`、`fast_mode = false`。

| 批次 | `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `kw37h-matting` | `codex` | `gpt-6.3-astra` | `high` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-html-studio-v2\SPEC_AGENT_01_matting_cli.md` |
| Wave 1 | `kw37h-html-studio` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `D:\orca库\开物v3.7\ctrl-kw37\docs\specs\changes\kw37-html-studio-v2\SPEC_AGENT_02_html_studio.md` |

## 3. 流水线随到随合随检（控上下文 ≤ 120K，严禁全量读业务代码）
- **先合 `kw37h-matting`**：
  - 核对 `git diff --stat`，合并进 `kevincc/ctrl-kw37`；
  - Tier 0 秒检：
    - `pnpm --filter @kaiwu/graphic-engine typecheck`
    - `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts tests/v37/EDITORIAL/matting.test.ts`
    - `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`
- **再合 `kw37h-html-studio`**（必须等 `kw37h-matting` 合入后再合入联调）：
  - 核对 `git diff --stat`，合并进 `kevincc/ctrl-kw37`；
  - 若有导入或类型小偏差当场秒修；
  - Tier 0 秒检：
    - `pnpm --filter @kaiwu/workbench typecheck`
    - `pnpm --filter @kaiwu/workbench build`
    - `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`

## 4. 终局 Tier 1 联调验收（按 `SPEC_VERIFY_GATE.md` 全过退出 `0`）
1. 重装最新原生二进制：`CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37 node scripts/build-rust-bin.mjs --debug`；
2. 跑 `pnpm check:arch`、`node scripts/v37/boundaries/check.mjs`、`pnpm exec vitest run tests/v37/EDITORIAL/`、Rust `editorial::` 与 `d07_cases::`（设 `D07_REPO`）；
3. 实测 `KAIWU_NO_BROWSER=1` 下无参数运行 `rust/bin/kaiwu.exe`（启动隔离临时数据目录），核验打印 `Control Server: http://127.0.0.1:...` 且 200 响应不闪退，随后干净 kill；
4. 运行 `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`；
5. 运行 `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial" --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`，核验 `editorial-gallery-report.json` 全部 **9 项（含 `01_ark_chronos_generalized` 透明通道达标 + `05_standalone_html_studio` `file://` 双击打开并上传实测去背）** `ok: true`、`externalRequests: []`、`consoleErrors: []`、`horizontalOverflowPx: 0`；
6. 更新 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial.html` 索引页链接至单文件工作室与 9 张新图；
7. 释放删除 2 个施工 worktree 与分支，确保零残留测试进程、冻结目录零 diff，发 `worker_done` 报告。
