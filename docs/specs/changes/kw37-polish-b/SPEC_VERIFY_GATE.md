# 方案 B 三层流水线验收门禁（`kw37-polish-b`）

Status: Done · 2026-12-13 · 共享缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37` · `CARGO_BUILD_JOBS=4` · Tier 0/1 实机验收通过（冷开 141/138/356 ms，4 场景单画布零报错零溢出）

## Tier 0（随到随检 · 每路合入即跑，严控 ≤ 60 秒）

| 施工分支 | 专属 Tier 0 增量快检命令（在 `ctrl-kw37` 仓根执行） | 通过判据 |
| :--- | :--- | :--- |
| `kw37b-ui` | `pnpm --filter @kaiwu/workbench typecheck` + `pnpm --filter @kaiwu/workbench build` | 两者退出 `0`，`dist/index.html` 标题含 `开物 v3.7` |
| `kw37b-perf-arch` | `$env:CARGO_TARGET_DIR='D:\orca库\.shared-target-kw37'; $env:CARGO_BUILD_JOBS='4'; cargo check --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --tests -p kaiwu-server` + `pnpm exec vitest run apps/workbench/tests/server-security.test.ts` + `node scripts/v37/boundaries/check.mjs` | 全部退出 `0`；`apps/workbench/src/v37/studio/asset_tray.rs` 已删除且 `rust/crates/kaiwu-cli/src/asset_tray.rs` 存在；`main.rs` 无跨前端 `#[path]` |
| `kw37b-showcase` | `node --check scripts/v37/build-showcase.mjs` + `node scripts/v37/build-showcase.mjs --help` | 两者退出 `0` |

## Tier 1（终局快联调 · 3 路全部合入后仅跑 1 次，目标 ≤ 5 分钟）

所有长日志重定向至 `$env:ORCA_CHAT_SCRATCH_DIR\logs\*.log`，仅读退出码与最后 40 行/报错行；修错后**只复测失败项**：

1. **统一构建**：
   - `pnpm --filter @kaiwu/workbench typecheck` & `pnpm --filter @kaiwu/workbench build`（退出 `0`）
   - `$env:CARGO_TARGET_DIR='D:\orca库\.shared-target-kw37'; $env:CARGO_BUILD_JOBS='4'; cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu`（退出 `0`）
2. **架构与迁移单测**：
   - `node scripts/v37/boundaries/check.mjs`（退出 `0`，`denied: []`）
   - `pnpm check:arch`（退出 `0`）
   - `pnpm exec vitest run apps/workbench/tests/server-security.test.ts`（12/12 退出 `0`）
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu b06_cases:: -- --nocapture --test-threads=1`（退出 `0`）
3. **既有核心 E2E 零破坏复核（不放宽超时！）**：
   - `node tests/v37/C08/trial.mjs`（退出 `0`）
   - `node tests/v37/STANDARD/channels.mjs`（**不设 `KW37_SLOW_NAVIGATION=1`**，验证默认 5s 导航一次通过，退出 `0`！）
   - `node tests/v37/KBWIRE/workbench.mjs`（退出 `0`）
4. **真图展示包构建与实机 4 场景验收**：
   - `node scripts/v37/build-showcase.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Showcase"`（退出 `0`）
   - 核对 `showcase-report.json`：
     - 4 场景 `checkExitCode === 0`、`consoleErrors.length === 0`、`pageErrors.length === 0`、`externalRequests.length === 0`、`horizontalOverflowPx === 0`、`visibleCanvases === 1`；
     - `coldStartMs.rootNavigation < 3500`（目标 `< 1500`）、`coldStartMs.studioDirectLamp < 3000`、`coldStartMs.standardOpen < 3500`；
     - 4 张真机预览图（`Preview-Lamp.png`、`Preview-Channels.png`、`Preview-Edited.png`、`Preview-Notebook.png`）全部存在且非空。
5. **历史冻结证据零污染复核**：
   - `python -B -X utf8 tests/v37/F08/review.py --trial D:/kw37-build/ctrl-resume-ed29eb2`（退出 `0`）

## Tier 2（发版重门禁 · 本轮默认跳过）
- `pnpm verify:gate` 全量 19 项、F05 全仓历史回归、Release 打包与升版 `bump:version` 3.7.0 均留待后续专项或封板阶段，本轮不执行。
