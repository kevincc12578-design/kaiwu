# 验收门禁与放行标准（`kw37-html-studio-v2`）

## Tier 0（每路合入后秒检，≤ 60 秒）
1. `kw37h-matting` 合入后：
   - `pnpm --filter @kaiwu/graphic-engine typecheck` → exit `0`
   - `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts tests/v37/EDITORIAL/matting.test.ts` → exit `0`
   - `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37` 下 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1` → exit `0`
2. `kw37h-html-studio` 合入后：
   - `pnpm --filter @kaiwu/workbench typecheck` → exit `0`
   - `pnpm --filter @kaiwu/workbench build` → exit `0`
   - `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"` → exit `0`

## Tier 1（终局跨模块实机联调，全部必须退出 `0`）
1. **原生二进制安装与双击防闪退实测**：
   - `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37 node scripts/build-rust-bin.mjs --debug` → exit `0`
   - 隔离数据目录下设置 `KAIWU_NO_BROWSER=1` 无参数执行 `rust/bin/kaiwu.exe`，验证正常拉起控制服务（不退出 2 闪退）、返回 HTTP 200，随即干净终止。
2. **架构、边界与全量单测**：
   - `pnpm check:arch` → exit `0`
   - `node scripts/v37/boundaries/check.mjs` → exit `0`
   - `pnpm exec vitest run tests/v37/EDITORIAL/ apps/workbench/tests/server-security.test.ts` → exit `0`
   - `D07_REPO=D:\orca库\开物v3.7\ctrl-kw37` 下 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu d07_cases:: -- --nocapture --test-threads=1` → exit `0`
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1` → exit `0`
3. **9 图真 Chrome 实机验收（含去背修复 + 双击 `file://` 单文件 HTML 实测）**：
   - `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial" --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面母版工作室.html"` → exit `0`
   - 核对 `editorial-gallery-report.json`：
     - 全部 9 项 `ok: true`、`consoleErrors: []`、`pageErrors: []`、`externalRequests: []`、`horizontalOverflowPx: 0`；
     - `01_ark_chronos_generalized` 的 `assetAlphaAudit.ok === true` 且 `borderTransparencyRatio >= 0.95`；
     - `05_standalone_html_studio` 在纯 `file://` 协议下双击打开并现场上传未去背的 `industrial-hero.png` 自动抠图成功！
4. **Master 人工肉眼审图签收（由 Master 亲自 `read_file` 审查）**：
   - 重点复看 `01_ark_chronos_replica.png`（确认 `+000°/+180°` 零重叠）、`01_ark_chronos_generalized.png`（确认谐波减速器彻底去背悬浮在星盘中央、无灰白方框、无白边、无天文穿帮文案）、`05_standalone_html_studio.png`（确认双击离线单文件 HTML 界面与实时自动去背效果完美）。
