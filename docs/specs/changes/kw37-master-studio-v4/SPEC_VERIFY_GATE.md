# 三层超轻量门禁与反假绿验收清单（`kw37-master-studio-v4`）

Status: Done · 2026-12-13 · Tier 0/1、Vitest 95/95、Rust 16+7、MCP 17/10、16 套 181 层 + Live2D + 风格 DNA 穿刺实证完成

## 1. Tier 0（每路合入由总管秒跑，≤ 45 秒/路，长日志重定向 `$env:TEMP\kw37v4-logs`）

| 合入路 | 靶向命令（必须退出 `0`） |
| :--- | :--- |
| `01: layer-kernel` | `pnpm --filter @kaiwu/graphic-engine typecheck` && `pnpm exec vitest run tests/v37/EDITORIAL/doc-kernel.test.ts tests/v37/EDITORIAL/engine.test.ts` |
| `02: ark-pack` | `pnpm exec vitest run tests/v37/EDITORIAL/ark-pack.test.ts` |
| `03: collage-pack` | `pnpm exec vitest run tests/v37/EDITORIAL/collage-pack.test.ts` |
| `04: live2d-engine` | `pnpm --filter @kaiwu/live2d-runtime typecheck` && `pnpm exec vitest run tests/v37/EDITORIAL/live2d-rig.test.ts` |
| `05: style-dna` | `pnpm exec vitest run tests/v37/EDITORIAL/style-dna.test.ts` && `pnpm check:arch` && `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1` |
| `06: studio-html` | `pnpm --filter @kaiwu/workbench typecheck` && `pnpm --filter @kaiwu/workbench build` && `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html"` |

*(注：在 Windows PowerShell 5.1 中执行上述组合命令时用 `;` 分隔并逐条检查 `$LASTEXITCODE -eq 0`，严禁使用 `&&`。)*

## 2. Tier 1（终局单次跨模块超轻联调，≤ 3 分钟，仅 4 条现成靶向命令）
1. **全量类型、架构、边界与 TS 单测**：
   - `pnpm --filter @kaiwu/graphic-engine typecheck`、`pnpm --filter @kaiwu/live2d-runtime typecheck`、`pnpm --filter @kaiwu/mcp-server typecheck`、`pnpm --filter @kaiwu/workbench typecheck`、`pnpm check:arch`、`node scripts/v37/boundaries/check.mjs`、`pnpm exec vitest run tests/v37/EDITORIAL/ apps/workbench/tests/server-security.test.ts`
2. **Rust 17 工具 MCP + Legacy 10 工具回归 + 二进制原子安装**：
   - `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; $env:D07_REPO="D:\orca库\开物v3.7\ctrl-kw37"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu d07_cases:: -- --nocapture --test-threads=1`
   - `node scripts/build-rust-bin.mjs --debug`（原子安装并实测 `kaiwu editorial analyze-style` & stdio `tools/list` 返回 17/10）
3. **单文件离线 HTML 编译与零外网静态门禁**：
   - `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html"`
4. **真 Chrome `file://` 3 点高杠杆穿刺实拍**：
   - `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial-V4" --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html"`

## 3. 3 点高杠杆穿刺与合成负测表（反假绿铁律）

| 类别 | 穿刺/负测项 | 硬通过判定 |
| :--- | :--- | :--- |
| **穿刺 1（真机双击入口）** | 断网 Chrome 通过 `file://` 打开 `开物v3.7-平面与Live2D创作工作室.html`，切换 3 个家族、**鼠标真实拖拽移动一个非锁图层并把 `ark-chronos` 钟表混合模式切换验证**，导出离线 HTML 重开 | `externalRequests=[]`、`consoleErrors=[]`、`horizontalOverflowPx=0`、拖拽后 SVG `transform` 坐标真实变更 |
| **穿刺 2（真 Live2D 动效）** | 在 `live2d-cherry-kiss` 舞台采样 `t=0.14s`、`t=2.85s`、`t=5.70s` 三帧并独立解码 PNG | 三帧 PNG SHA-256 **两两互异**（证明实时骨骼/嘴型/眼瞳/心形确实在动），且鼠标移动触发真实视差偏移 |
| **穿刺 3（风格 DNA 识别再创造）** | 在断网单文件 HTML 中分别传入暗黑高对比参考图与极简白底参考图，提取 12 维 DNA → 结合未去背工业品点击「按此风格再创造」→ 刷新种子裂变第 2 版 | 暗黑/白底极性准确识别；未去背工业品自动去背 `borderTransparencyRatio >= 0.95`；两版变体图层坐标/构图 SHA-256 互异且均可再编辑 |
| **合成负测（防门禁放行）** | ① 传入含 `https://evil.test/x.js` 的图层文档；② 传入损坏非 PNG 字节调 `kaiwu_style_analyze`；③ 传入越界 `opacity: 5` 或非法 `blendMode` | 全部必须返回明确错误码（`EXTERNAL_URL` / `INVALID_IMAGE` / `INVALID_LAYER`），严禁静默降级或返回 `ok: true` |
| **冻结红线核验** | 检查 `docs/v37/{evidence,release-matrix,status}`、`docs/specs/changes/kaiwu-v37`、`apps/workbench/templates/v34` | `git diff` 严格为 0 行；用户全局 `%APPDATA%` / `~/.gemini` / `~/.codex` 零测试污染 |

## 4. Tier 2（默认永久跳过，仅封板或用户显式点名时执行）
- 全仓 31 套 v3.6 模板全量回归、`pnpm build:rust` Release 打包与主仓 `master` 合入。

## 5. 诚实分栏报告输出模板（禁止混写总分）
验收报告必须独立分列三栏：
1. **客观实测事实**：16 套母版逐项尺寸/图层数/退出码、Live2D 3 帧 SHA-256、风格 DNA 实测指标、`file://` 冷开 ms；
2. **经验与视觉提示**：非阻断 `OPAQUE_SUBJECT_BOX` / 低对比提醒 / 人工目审差异点（Master 逐张肉眼审图）；
3. **系统与协议状态**：MCP 17/10 工具发现实测、原图版权零入库确认、待人工视觉签收与合入 `master` 状态。
