# SPEC_AGENT_02 · 51 组件静态目录导出、Rust 本地字体引擎与预览桥接渲染器（`rs1-02-catalog-fonts`）

## 1. 任务唯一目标
交付 3 项零 Node 运行时依赖的 Rust 基础能力：
1. 导出脚本 `scripts/export-rust-catalog.ts` 及生成的确定性静态资产 `rust/assets/registry-catalog.json`（完整包含 51 枚 `ComponentManifest`、2 份 `ArtDirectionRecipe`、32 套 `SHELL_STYLE_BUNDLES` 与 `selfContainedShellIds`）；
2. `rust/crates/kaiwu-fonts`：纯 Rust 本地字体目录、`/fonts/kaiwu-fonts.css` 与 `.woff2` 防穿越静态解析器、HTML 字体引用检测与内联 base64 `<style data-kaiwu-fonts="inline">` / `<link data-kaiwu-fonts="link">` 注入器；
3. `rust/crates/kaiwu-preview`：纯 Rust 预览渲染器（`token-css`、`bridge`、`shell-renderer`、`spatial-renderer`、`legacy`），100% 兼容 `apps/workbench/server/preview/**` 与 `v34-templates.ts` 的 `kaiwu-3.6` 双向 MessageChannel 协议与无 `allow-same-origin` 沙箱握手。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-foundation/SPEC_00_MASTER_CONTRACT.md`
  - `rust/Cargo.toml`、`rust/crates/kaiwu-fonts/Cargo.toml`、`rust/crates/kaiwu-preview/Cargo.toml`
  - `packages/registry/src/runtime.ts`、`packages/registry/src/recipes.ts`
  - `packages/fonts/src/catalog.ts`、`packages/fonts/src/css.ts`、`packages/fonts/src/subset.ts`
  - `apps/workbench/server/preview/token-css.ts`、`bridge-injector.ts`、`shell-renderer.ts`、`spatial-renderer.ts`
  - `apps/workbench/server/preview-renderer.ts`、`apps/workbench/server/v34-templates.ts`
- **独占白名单（仅允许创建/修改）**：
  - `scripts/export-rust-catalog.ts`
  - `rust/assets/registry-catalog.json`
  - `rust/crates/kaiwu-fonts/src/**`、`rust/crates/kaiwu-fonts/tests/**`
  - `rust/crates/kaiwu-preview/src/**`、`rust/crates/kaiwu-preview/tests/**`
- **严禁触碰黑名单**：
  - `rust/Cargo.toml`、`rust/crates/kaiwu-fonts/Cargo.toml`、`rust/crates/kaiwu-preview/Cargo.toml`
  - `rust/crates/kaiwu-contracts/**`
  - `packages/**`、`apps/**`、`tests/**`、`package.json`

## 3. 现状与精确代码锚点
- `packages/registry/src/runtime.ts:L401-L592` 导出 `REGISTRY_MANIFESTS`（51 项）、`SHELL_STYLE_BUNDLES`（32 项）、`SELF_CONTAINED_SHELL_IDS`（32 项）；`packages/registry/src/recipes.ts` 导出 `ART_DIRECTION_RECIPES`（`pro-workbench`, `tactile-editorial`）。
- 6 组本地字体位于 `node_modules/@fontsource-variable/*` 和 `node_modules/@fontsource/instrument-serif`（在 pnpm 结构下可通过 `node_modules/@fontsource*` 或 `packages/fonts/node_modules/@fontsource*` 及 `node_modules/.pnpm/` 解析真实目录）。
- 全部 32 份模板位于 `apps/workbench/templates/v34/<projectId>/template.html`。

## 4. 精确接口与数据契约（零省略）

### 4.1 `scripts/export-rust-catalog.ts` 与 `rust/assets/registry-catalog.json`
- 运行 `pnpm exec tsx scripts/export-rust-catalog.ts` 生成 `rust/assets/registry-catalog.json`（UTF-8 LF，2 空格格式化，对象键确定排序，重复执行字节级幂等）。
- 支持 `--check` 参数：若现有 `rust/assets/registry-catalog.json` 与当前 TS 注册表导出结果不一致，输出精确差异并以非 0 退出码退出（供后续架构守卫集成）。
- JSON 顶层结构严格对齐 `SPEC_00` §3.4：`schemaVersion: "3.6.0"`, `kaiwuVersion: "3.6.0-phase3"`, `componentCount: 51`, `recipeCount: 2`, `shellStyleCount: 32`, `components`, `recipes`, `shellStyleBundles`, `selfContainedShellIds`。

### 4.2 `rust/crates/kaiwu-fonts`（模块化 `catalog.rs` / `css.rs` / `inline.rs` / `lib.rs`）
1. **`catalog.rs`**：
   - `KaiwuFontId` 枚举：`Inter` (`"inter"`), `SpaceGrotesk` (`"space-grotesk"`), `InstrumentSerif` (`"instrument-serif"`), `JetBrainsMono` (`"jetbrains-mono"`), `NotoSansSc` (`"noto-sans-sc"`), `NotoSerifSc` (`"noto-serif-sc"`)。
   - 完整保留 `packages/fonts/src/catalog.ts` 全部元数据（family、displayName、packageName、category、script、license="SIL OFL 1.1"、weights、variable、cssEntries）。
2. **`css.rs`**：
   - `FontRegistry::from_repo_root(repo_root: &Path) -> Result<Self, FontError>`：自动定位 6 个 `@fontsource*` 包的真实物理目录（兼容 pnpm 符号链接 / `packages/fonts/node_modules` / `node_modules/.pnpm`）。
   - `get_font_faces(&self, font_id: KaiwuFontId) -> Result<&[FontFace], FontError>`：解析各包 `cssEntries` 中的 `@font-face`（`src: url(./files/<file>.woff2) format('woff2'|'woff2-variations')`, `font-style`, `font-weight`, `unicode-range`）。
   - `get_fonts_css(&self, base_path: &str) -> Result<String, FontError>`：校验 `base_path` 不以 `//` 开头且仅含 `[a-zA-Z0-9._/%~-]`，输出与 `packages/fonts/src/css.ts:L68-L91` 完全一致的 `@font-face` CSS。
   - `resolve_font_asset(&self, request_pathname: &str) -> Option<ResolvedFontAsset>`：
     - `"/fonts/kaiwu-fonts.css"` -> `content_type: "text/css; charset=utf-8"`, `cache_control: "public, max-age=86400"`；
     - `^/fonts/([a-z0-9-]+)/([a-z0-9._-]+\.woff2)$` -> 严格 canonicalize 路径校验防止 `..` 与符号链接目录穿越，仅允许 `.woff2` 常规文件，返回 `content_type: "font/woff2"`, `cache_control: "public, max-age=31536000, immutable"`。
3. **`inline.rs`**：
   - 常量 `KAIWU_FONTS_ANCHOR = "<!-- KAIWU_V35_FONTS -->"`。
   - `detect_referenced_font_ids(html: &str) -> Vec<KaiwuFontId>`（完全对齐 `subset.ts:L50-L57`：正则匹配 6 族名，空时回落 `['inter', 'jetbrains-mono']`，含 `\u4e00-\u9fff` 且未指定中文字体时追加 `noto-sans-sc`）。
   - `parse_unicode_ranges` + `intersect_code_points`（按 HTML 实际码点与 `engineeringPunctuation` + ASCII `0x20..0x7E` 过滤只内联命中的 unicode-range 分片，大幅缩小内联体积！）。
   - `build_inline_fonts_style_tag(&self, html: &str, families: Option<&[KaiwuFontId]>) -> Result<InlineFontsResult, FontError>`：输出 `<style data-kaiwu-fonts="inline">...</style>`，使用 `data:font/woff2;base64,...`；带 LRU/容量 32 内存缓存。
   - `inject_fonts_link(html: &str, href: &str) -> Result<String, FontError>`（拒绝含协议头/`//`/`\`/控制字符的 href，替换 `KAIWU_FONTS_ANCHOR` 或插入 `</head>` 前）。
   - `inject_inline_fonts(&self, html: &str, families: Option<&[KaiwuFontId]>) -> Result<(String, InlineFontsResult), FontError>`。

### 4.3 `rust/crates/kaiwu-preview`（纯 Rust，零 React SSR，仅依赖 `serde_json` + `kaiwu-fonts`）
参考 `apps/workbench/server/preview/{token-css,bridge-injector,shell-renderer,spatial-renderer}.ts`、`preview-renderer.ts` 与 `v34-templates.ts` 完整移植：
1. **`token_css.rs`**：`build_token_css(contract: &serde_json::Value, mode: &str) -> String` 与 `build_recipe_css(recipe: &serde_json::Value, mode: &str) -> String`（根据 `contract.atoms` 的 `cssVar`/`value`/`unit` 与 recipe `modes.light|dark` 生成 `:root` CSS 变量）。
2. **`bridge.rs`**：
   - `BridgeMode { Full, Template }`；
   - `build_sandbox_bridge_script(revision: &str, control_origin: &str, mode: BridgeMode) -> String`：
     - 100% 复现 `bridge-injector.ts` 协议（`proto: "kaiwu-3.6"`, `rev`, 普通异源握手 + `window.origin === 'null'` 子页主动 `MessageChannel` 握手并向精确 `controlOrigin` 发 `HANDSHAKE_ACK` 最多重试 5 次、`HIGHLIGHT_EU` / `SET_PARAMS` / `SET_SIMULATION` / `SELECT_EU` / `RUNTIME_TELEMETRY`）；
     - 严禁出现 `postMessage(..., '*')`！
3. **`shell_renderer.rs` & `spatial_renderer.rs`**：
   - `render_component_preview_html(component_manifest: &serde_json::Value, recipe: &serde_json::Value, control_origin: &str, mode: &str, param_overrides: Option<&serde_json::Map<String, serde_json::Value>>) -> String`（供 4361 `/preview/comp-<slug>` 与工作台单组件预览使用，含滑块参数展示、亮/暗主题与 `kaiwu-3.6` 桥接脚本）；
   - `render_contract_preview_html(contract: &serde_json::Value, recipe: &serde_json::Value, control_origin: &str, mode: &str, scoped_patch_css: Option<&str>) -> String`（通用/合成契约兜底预览渲染，含 EU 节点 `data-eu-id` 树结构、spatial 3D/2D 舞台画布占位与 `Full` 桥接脚本）。
4. **`legacy.rs`**：
   - `render_legacy_template_html(template_html: &str, revision: &str, control_origin: &str, scoped_patch_css: Option<&str>, fonts: Option<&FontRegistry>) -> Result<String, PreviewError>`：替换 `<!-- KAIWU_V35_BRIDGE_SCRIPT -->`（无锚点则插在 `</body>` 前），注入 `/fonts/kaiwu-fonts.css`（按需）与可选 `<style id="kaiwu-patch-eu">` 样式，**不修改磁盘原始 `template.html`**。

- **契约冲突熔断条款**：若在解析 `@fontsource` 目录结构或现有 TS `preview/*.ts` 细节时发现与本 Spec 冲突，立刻通过 `orca orchestration ask` 请示 Master，严禁猜写。

## 5. 逐步施工步骤
1. 读取 `packages/registry/src/{runtime,recipes}.ts`、`packages/fonts/src/**`、`apps/workbench/server/preview/**` 与 `v34-templates.ts`。
2. 编写 `scripts/export-rust-catalog.ts` 并运行生成 `rust/assets/registry-catalog.json`，验证 `--check` 通过且 51 组件 / 2 配方 / 32 壳 CSS 全部无损导出。
3. 实现 `rust/crates/kaiwu-fonts` 全模块，并编写针对本仓库真实 `node_modules` 的集成测试（验证 `/fonts/kaiwu-fonts.css` 非空含 6 族字体、6 组 `.woff2` 均可解析、路径穿越 `/fonts/inter/../../package.json` 必须返回 `None`、中英文 HTML 字体检测与内联 base64 生成有效）。
4. 实现 `rust/crates/kaiwu-preview` 全模块，并编写集成测试（验证 `build_sandbox_bridge_script` 含 `kaiwu-3.6` 且零 `postMessage(..., '*')`、单组件预览覆盖 51 枚组件无报错、读取 `rust/assets/registry-catalog.json` 校验通过、legacy 注入测试不改原文件）。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `rust/Cargo.toml`、`packages/**`、`apps/**`、`package.json` 或任何历史 `template.html`。
- 严禁在生成的 JS Bridge 中写入 `postMessage(..., '*')` 或 `Access-Control-Allow-Origin: *` 以外的违禁模式（遵守 `GN-05` 静态安全审计红线）。
- 严禁启动常驻服务或占用端口。
- 所有 Cargo 命令必须设置共享缓存：
  ```powershell
  $env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
  $env:CARGO_BUILD_JOBS = "4"
  ```

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm exec tsx scripts/export-rust-catalog.ts --check
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-fonts -p kaiwu-preview
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
将所有白名单改动干净 `git commit` 到当前子分支，发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、`registry-catalog.json` 计数与两个 Rust crate 单测通过数）。
