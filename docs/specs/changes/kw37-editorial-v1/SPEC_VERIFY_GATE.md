# `kw37-editorial-v1` 三层流水线验收门禁

Status: In-Progress · 2026-12-13 · 共享缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37` · `CARGO_BUILD_JOBS=4`

## Tier 0（随到随检 · 每路合入即跑，严控 ≤ 60 秒）

| 施工分支 | 合并顺序 | 专属 Tier 0 快检命令 | 通过判据 |
| :--- | :---: | :--- | :--- |
| `kw37e-engine` | 1 | `pnpm --filter @kaiwu/graphic-engine typecheck` + `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts` | 全部退出 `0`，3 母版复刻+泛化+锁区单测全绿 |
| `kw37e-workbench` | 2（待 1 合入） | `pnpm --filter @kaiwu/workbench typecheck` + `pnpm --filter @kaiwu/workbench build` + `node --check scripts/v37/render-editorial-gallery.mjs` | 全部退出 `0` |
| `kw37e-mcp-skill` | 任意 | `$env:CARGO_TARGET_DIR='D:\orca库\.shared-target-kw37'; $env:CARGO_BUILD_JOBS='4'; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial::` + `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu d07_cases::` + `pnpm --filter @kaiwu/mcp-server typecheck` + `pnpm check:arch` | 全部退出 `0`，legacy=10、v37=15、Skill 校验绿灯 |

## Tier 1（终局快联调 · 3 路全合入后仅跑 1 次，目标 ≤ 5 分钟）

1. **统一构建**：
   - `pnpm --filter @kaiwu/graphic-engine typecheck`、`pnpm --filter @kaiwu/mcp-server typecheck`、`pnpm --filter @kaiwu/workbench typecheck`、`pnpm --filter @kaiwu/workbench build`（均退出 `0`）
   - `$env:CARGO_TARGET_DIR='D:\orca库\.shared-target-kw37'; $env:CARGO_BUILD_JOBS='4'; cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu`（退出 `0`）
2. **架构、单测与历史冻结零污染**：
   - `pnpm check:arch`（退出 `0`）
   - `node scripts/v37/boundaries/check.mjs`（退出 `0`）
   - `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts apps/workbench/tests/server-security.test.ts`（退出 `0`）
   - `python -B -X utf8 tests/v37/F08/review.py`（纯仓库退出 `0`）
3. **原生 Rust CLI & MCP 实机协议联调**：
   - `D:\orca库\.shared-target-kw37\debug\kaiwu.exe editorial list --json`（退出 `0`，3 母版 12 原语）
   - `D:\orca库\.shared-target-kw37\debug\kaiwu.exe editorial render --template ark-chronos --out-dir <TEMP_DIR> --json`（退出 `0`，落盘 3 文件且 `externalUrlCount=0`）
   - `KAIWU_V37_MCP=1` 经 stdio 实测 `kaiwu.exe mcp --standalone`：`tools/list` 返回 15 工具；`tools/call` 实调 `kaiwu_editorial_list` 与 `kaiwu_editorial_render` 均成功无错！
4. **8 张复刻/换料泛化/工作台真机 1440×900 实拍**：
   - `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial"`（退出 `0`）
   - 校验 `editorial-gallery-report.json`：8 张 PNG 全部存在非空、全部 `consoleErrors=[]`、`pageErrors=[]`、`externalRequests=[]`、`horizontalOverflowPx===0`。

## Tier 2（发版重门禁 · 默认跳过）
- 全仓 19 项旧回归与全仓版本 bump 留待封板。
