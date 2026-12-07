# SPEC_AGENT_02 · Rust 零 Node 编译器、51 组件/32 模板引擎与双轨单文件构建器（`rs2-02-compiler`）

## 1. 任务唯一目标
在 `rust/crates/kaiwu-compiler` 中实现 100% 脱离 Node.js 常驻运行时的开物 v3.6 编译与资产引擎：
1. 零 Node 加载 `rust/assets/registry-catalog.json`（51 组件 / 2 配方 / 32 壳 CSS）与 `apps/workbench/templates/v34/manifest.json`（32 套模板 + `contentDigest` 精确对齐）；
2. 纯 Rust 实现 `search_registry`、`templates_list`、`install_components` 与 `compile_project_scaffold`（`react-source` 完整源码项目导出，零 `@kaiwu/*` 导出依赖、`hashCanonical` 对齐）；
3. 原生 `build_single_file_html` 双轨构建器：内容寻址磁盘/内存 IIFE 缓存 + 缓存未命中时按需**直接调用本机静态 `esbuild.exe` 单次短生命周期子进程（零 Node、零 `tsx`、用完秒退）**，结合 `kaiwu-fonts` 完成 `inline`/`link`/`none` 字体注入与 `artifactContract` Tier 0 哈希稳定性保障。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-rust-engine/SPEC_00_MASTER_CONTRACT.md`
  - `rust/crates/kaiwu-contracts/src/**`、`rust/crates/kaiwu-fonts/src/**`、`rust/crates/kaiwu-preview/src/**`
  - `rust/assets/registry-catalog.json`
  - `packages/compiler/src/**`（重点：`index.ts`, `installer.ts`, `scaffold.ts`, `single-file.ts`, `shell-styles.ts`, `runtime-entry.tsx`）
  - `packages/registry/src/index.ts`（重点看 L77-L231 `getComponentSourceFiles` BFS 源码收集、内联 `theme-engine`/`layout-engine`/`SemanticContentPayload` 与导入路径重写！）
  - `packages/mcp-server/src/templates-support.ts`、`scoped-patch.ts`（L17-L25 `artifactContract` 规范化规则）
- **独占白名单**：`rust/crates/kaiwu-compiler/src/**`、`rust/crates/kaiwu-compiler/tests/**`
- **严禁触碰黑名单**：`rust/Cargo.toml`、`rust/Cargo.lock`、其他 6 个 crate、`packages/**`、`apps/**`。

## 3. 现状与精确代码锚点
- `rust/crates/kaiwu-compiler/Cargo.toml` 已冻结依赖：`kaiwu-contracts`, `kaiwu-fonts`, `kaiwu-preview`, `hex`, `regex`, `serde`, `serde_json`, `sha2`, `thiserror`, `walkdir` 及 dev 依赖 `tempfile`。
- 本机静态 `esbuild.exe` 位于仓库 `node_modules/.pnpm/@esbuild+win32-x64@*/node_modules/@esbuild/win32-x64/esbuild.exe`（优先读环境变量 `KAIWU_ESBUILD_PATH`，否则按版本降序自动在 `repo_root/node_modules` 与 `PATH` 中发现）。
- 若当前子分支 HEAD 未包含 Wave 2.0 基线提交，先执行 `git merge --ff-only main` 对齐基线再施工。

## 4. 精确接口与模块设计（零省略）
在 `rust/crates/kaiwu-compiler/src/` 中模块化实现并在 `lib.rs` 统一导出：
1. **`catalog.rs`**：
   - `CatalogLoader::from_repo_root(repo_root: &Path) -> Result<Self, CompilerError>`：从 `rust/assets/registry-catalog.json` 加载 `RegistryCatalogSnapshot`（校验 `component_count == 51`、`recipe_count == 2`、`shell_style_count == 32`）。
   - `search_registry(&self, category: Option<&str>, spatial_tier: Option<&str>, query: Option<&str>) -> RegistrySearchOutput`（严格复现 `packages/registry/src/runtime.ts:L577-L592` 精确匹配 + 小写子串匹配，附带 2 份 `ArtDirectionRecipe`）。
   - `get_component(&self, id_or_slug: &str) -> Option<&ComponentManifest>`、`get_shell_style(&self, id: &str) -> Option<&str>`、`is_self_contained_shell(&self, id: &str) -> bool`。
2. **`templates.rs`**：
   - `TemplateLoader::from_repo_root(repo_root: &Path) -> Result<Self, CompilerError>`：读取 `apps/workbench/templates/v34/manifest.json`（校验 32 项）。
   - `list_templates(&self, format: Option<&str>, tier: Option<&str>, primary_branch: Option<&str>, query: Option<&str>) -> TemplatesListOutput`。
   - `load_template_contract(&self, project_id: &str) -> Result<(TemplateManifestEntry, EUContractGraph, String /* raw_json */), CompilerError>`。
   - `load_template_html(&self, project_id: &str) -> Result<String, CompilerError>`（只读 `template.html`）。
   - `load_template_witness_bundle(&self, project_id: &str) -> Result<Option<serde_json::Value>, CompilerError>`（读 `witness.json`）。
   - `compute_template_content_digest(&self, entry: &TemplateManifestEntry) -> Result<String, CompilerError>`（严格对齐 `templates-support.ts:L79-L85`：`v36-dual` 为 `sha256("v36-dual\n" + contract.json)`；`legacy-html` 为 `sha256(contract.json + "\n" + template.html)`）。
3. **`source_collector.rs` & `installer.rs`**：
   - 纯 Rust 完整移植 `packages/registry/src/index.ts:L77-L231` 的 `collect_component_source_files(repo_root, catalog, id_or_slug)`：
     - BFS 收集目标组件 + `registryDependencies` + 源码内相对兄弟引用 `../<slug>`；
     - 收集各组件目录下 `.ts/.tsx/.css`（剔除 `manifest.ts`）；
     - 收集 `shared/hooks.ts`、按需 `shared/webgl-singleton.ts`、递归 `internal/*.ts`；
     - 内联 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine` 到 `src/engines/` 并重写所有相对导入路径与 `SemanticContentPayload` 内联文件；
     - **零 `@kaiwu/` import 残留断言**！
   - `install_components(repo_root, catalog, InstallOptions { component_ids, recipe_id, out_dir: Option<PathBuf>, param_overrides }) -> Result<ArtifactExportOutput, CompilerError>`：生成 `files: Vec<ExportedFile { path, content }>` + `artifact_hash = hash_canonical(&files)`，若提供 `out_dir` 则写盘（防路径穿越）。
4. **`scaffold.rs`**：
   - `compile_project_scaffold(repo_root, catalog, contract, ScaffoldOptions { scoped_patch_css, include_bridge, control_origin }) -> Result<ArtifactExportOutput, CompilerError>`：
     - 严格对齐 `packages/compiler/src/scaffold.ts:L350-L576` 生成全部工程文件（`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/kaiwu-tokens.css`, `src/styles/<shell>.css`, 可选 `src/styles/kaiwu-patch.css`, `src/lib/preview-bridge.ts`, `src/lib/semantic-content.ts`, `src/lib/semantic-content-payload.ts`, 以及所有收集的组件与内联引擎文件）；
     - `artifact_hash = hash_canonical({ "target": "react-source", "projectId": ..., "revision": ..., "files": ... })`；
     - 所有导出文件绝不含未解析的 `@kaiwu/*` 导入！
5. **`single_file.rs`（双轨 `v36-dual` 离线单文件 HTML 编译器）**：
   - `normalize_artifact_contract(contract: &EUContractGraph) -> Result<EUContractGraph, CompilerError>`：克隆并将 `revision = compute_visual_contract_hash(contract)`、`assumptions = vec![]`（对齐 `dual-project-runner.ts:L18-L24`，保证 Tier 0 revision 变动不改变 `artifactHash`！）。
   - `build_single_file_html(repo_root, catalog, fonts, contract, SingleFileOptions { font_mode, include_bridge, control_origin, scoped_patch_css, bundle_cache_dir }) -> Result<SingleFileOutput, CompilerError>`：
     - 提取合约用到的去重排序 `componentIds`；
     - 计算源码+组件集合的内容寻址缓存键 `bundle_key`，优先命中内存 `HashMap` 或磁盘 `<bundle_cache_dir>/<bundle_key>.js`；
     - 缓存未命中时：在临时目录生成极小虚拟入口文件（重导出 `packages/compiler/src/runtime-entry.tsx` + 最小子集组件注册表），直接通过 `std::process::Command::new(esbuild_exe)` 单次执行 `--bundle --format=iife --platform=browser --target=es2022 --minify --jsx=automatic`（不启动 Node、不启动 `tsx`、不常驻服务、执行完立即回收子进程！），写入内容寻址缓存；
     - 拼装与 `packages/compiler/src/single-file.ts:L242-L375` 一致的完整 HTML 文档：`<html lang=... data-theme=... data-palette=... data-layout=... data-kw-mode=...>`, 壳样式 `<style id=...>`, 分层/非分层 token CSS, 可选 `<style id="kaiwu-patch-eu">`, `<div id="root"></div>`, `<script id="kaiwu-bootstrap" type="application/json">...</script>`, 内联 IIFE `<script>...</script>`, 以及经 `kaiwu-fonts` 注入的 `inline` / `link` / `none` 字体标签；
     - 计算 `artifact_hash = hash_canonical({ "target": "single-file-html", "html": html })`（返回 `SingleFileOutput { html, artifact_hash, component_ids, from_cache }`）。

- **契约冲突熔断条款**：若静态 `esbuild.exe` 在打包 `runtime-entry.tsx` 时因 `node:*` 虚拟 stub 或 JSX/ESM 路径解析需要特殊命令行参数（如 `--alias:`），请基于 `packages/compiler/src/single-file.ts` 精确实现或立刻 `ask` Master，严禁回退调用 `node`/`tsx` 打包！

## 5. 逐步施工步骤
1. 通读 `packages/compiler/src/**` 与 `packages/registry/src/index.ts`。
2. 实现 `catalog.rs` 与 `templates.rs`，写单测验证 51 组件搜索、32 模板加载与 `contentDigest`。
3. 实现 `source_collector.rs`、`installer.rs`、`scaffold.rs`，对代表性旗舰（含 3D 旗舰 `v34-defined-aurora` + 经典工作台 `v34-amie-collab` + 单原语 `@kaiwu/exact-glyph-reel`）实测导出并断言 0 个 `@kaiwu/*` import 残留与有效 `artifactHash`。
4. 实现 `single_file.rs`，实测对 `v34-defined-aurora` 和 `v34-amie-collab` 调用本机 `esbuild.exe` 编译单文件 HTML（首次编译 + 二次缓存命中 `from_cache == true`），验证输出 HTML 完整含 `kaiwu-bootstrap`、壳样式、内联/链接字体、无外部 URL、且零常驻 `esbuild.exe` 残留！

## 6. 边界条件与严禁事项（Don'ts）
- **严禁调用 `node.exe` 或 `tsx`**：`build_single_file_html` 只能直接调用原生 `esbuild.exe` 一次性命令，绝不启 `--service` 常驻进程。
- 严禁修改黑名单内任何文件（`rust/Cargo.toml`、`packages/**`、`apps/**`、`templates/**`）。
- 共享缓存强制配置：`$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`, `$env:CARGO_BUILD_JOBS = "4"`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"
$env:CARGO_BUILD_JOBS = "4"
cargo test --manifest-path rust/Cargo.toml -p kaiwu-compiler
cargo clippy --manifest-path rust/Cargo.toml -p kaiwu-compiler --all-targets -- -D warnings
```
两条命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~6 行中文摘要：提交 SHA、变更文件数、单测通过数、`esbuild.exe` 零 Node 单文件编译与缓存命中实测结果）。
