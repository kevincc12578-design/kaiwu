# 验收门禁（`kw37-layers-fix-v3`）

## 必过门禁（全部退出 `0`）
1. `pnpm --filter @kaiwu/graphic-engine typecheck` & `pnpm --filter @kaiwu/workbench typecheck` & `pnpm --filter @kaiwu/workbench build`
2. `pnpm check:arch` & `node scripts/v37/boundaries/check.mjs`
3. `pnpm exec vitest run tests/v37/EDITORIAL/ apps/workbench/tests/server-security.test.ts`
4. `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37` 下 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1` 与 `d07_cases::`
5. `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`
6. `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial" --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"`
7. Master 亲自 `read_file` 目审：
   - `01_ark_plate_closeup.png`（确认右上角蓝色卡片 100% 完整无斜切刀口、天使翅膀自然完整压过左下角零穿模）
   - `01_ark_chronos_generalized.png`（确认电青卡片无穿模、飞鸟零压减速器金属面）
   - `03_anime_duality_sweet.png` & `03_anime_duality_obsess.png`（确认后景暖棕暗心 + 前景手势/近景发光果冻心双层纵深）
   - `05_standalone_html_studio.png`（确认左栏 PS 顶→底真实交互图层面板清晰可用）
