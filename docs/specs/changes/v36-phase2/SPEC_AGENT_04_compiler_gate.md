# SPEC_AGENT_04_compiler_gate — 编译器零特判泛化、双旗舰基建、架构守卫与 Phase 2 门禁

> **施工分支**：`p2-compiler-gate`（Sub-wave B 并发三路之一，基于已合入 `#1` 的 `ctrl-v36-phase2` 分支，与 `#2`、`#3` 同步并发；在集成合入 `#3` 后完成联调实测）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_VERIFY_GATE.md)

---

## 1. 任务目标与背景

1. **彻底清零 `@kaiwu/compiler` 中 15 处单旗舰/WebGL 硬编码特判**，全部改为消费 `@kaiwu/registry` 在 `SPEC_00` §2.5 冻结的通用元数据 API（`SHELL_STYLE_BUNDLES`、`SELF_CONTAINED_SHELL_IDS`、`getShellStyleBundle` 与 `manifest.spatialTier`），使未来新增任意第 3、第 N 套 `v36-dual` 旗舰零编译器改动；
2. 升级 `manifest.json` 将 `flagship-talmo-studio` 升格为第 2 套 `v36-dual` 旗舰；
3. 升级 `scripts/sign-manifest-witnesses.ts`、`scripts/benchmark-dual-export.ts`、`scripts/check-architecture.ts` 支撑多旗舰自动签发、双旗舰基准对比与“零模板特判”架构守卫；
4. 适配历史回归门禁 `tests/verify_v36_wave12_gate.ts` 与 `tests/verify_v36_wave34_gate.ts` 中写死 `legacy === 31` 的两处旧断言（升级为支持 ≥2 套 `v36-dual`）；
5. 编写全新全动态端口 Phase 2 总门禁 `tests/verify_v36_phase2_gate.ts`（`VG-P2-01` ~ `VG-P2-10`）。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `packages/compiler/**`
  - `apps/workbench/templates/v34/manifest.json`
  - `apps/workbench/server/**`（仅在需要泛化双旗舰版本/健康统计或修复跨旗舰预览适配时修改，无需求则保持克制）
  - `apps/workbench/src/**`（仅在需要适配 20 枚组件/双旗舰 UI 提示时极小调整，无需求则不动）
  - `scripts/**`
  - `tests/**`
- **绝对禁止触碰**：
  - `packages/theme-engine/**`、`packages/layout-engine/**`、`packages/core-contracts/**`、`packages/kernel/**`、`packages/domains/**`、`packages/verifier/**`、`packages/registry/**`
  - `apps/workbench/templates/v34/flagship-talmo-studio/contract.json`（由 Agent 03 独占）
  - `apps/workbench/templates/v34/flagship-talmo-studio/template.html`、`apps/workbench/templates/v34/flagship-veltrix-revenue/template.html`
  - 根 `package.json`、`pnpm-lock.yaml`（由 `ctrl-v36-phase2` 合入后统一更新）
  - 任何只读旧仓

---

## 3. 详细技术规格（零省略）

### 3.1 彻底泛化 `packages/compiler`（0 模板硬编码特判）

> **并行协作注意**：由于本分支与 Agent 03 (`p2-registry-talmo`) 同步并发，本分支当前工作树中的 `packages/registry` 尚处于 Phase 1 状态（未含 `getShellStyleBundle` / `SELF_CONTAINED_SHELL_IDS`）。请严格按照 `SPEC_00_MASTER_CONTRACT.md` §2.5 冻结的精确签名消费 `@kaiwu/registry`（如 `import { ART_DIRECTION_RECIPES, COMPONENT_EXPORTS, SELF_CONTAINED_SHELL_IDS, generateRecipeCss, getComponentManifest, getShellStyleBundle } from '@kaiwu/registry'`），并注意 `packages/compiler/package.json` 版本同步至 `"3.6.0-phase2"`；在 `ctrl-v36-phase2` 合入 `#3` 后会立刻无缝联调编译通过！
> **局部验证技巧**：在 `#3` 合入前写代码时，对照 `SPEC_00` §2.5 逐字符核对函数名、参数与返回字段，严禁在 `packages/compiler/src/**` 中出现任何 `veltrix`、`talmo`、`VELTRIX`、`TALMO`、`WEBGL_REGISTRY_IDS` 字符串！

1. **`packages/compiler/src/scaffold.ts`**：
   - 删除 `VELTRIX_REGISTRY_ID` 与本地硬编码 `SELF_CONTAINED_SHELL_IDS`；改为从 `@kaiwu/registry` 导入 `SELF_CONTAINED_SHELL_IDS` 与 `getShellStyleBundle`；
   - 收集所有 `componentIds` 中命中的 `shellBundles = componentIds.map(getShellStyleBundle).filter(Boolean)`；判定 `hasSelfContainedShell = shellBundles.some(b => b.layered)` 或 `Boolean(rootShellBundle)`（其中 `rootShellBundle = rootNode.componentRef ? getShellStyleBundle(rootNode.componentRef.registryId) : undefined`）；
   - `buildAppSource` 参数将 `hasVeltrix` 泛化为 `isFullBleed: boolean`（`Boolean(rootShellBundle)`）；
   - `mainStyleImports` 动态导入所有 `shellBundles` 的 `import './styles/${bundle.styleFilename}';`（并把 `bundle.css + '\n'` 写入 `src/styles/${bundle.styleFilename}`）；
   - `htmlTag` 由 `rootShellBundle` 驱动：
     - 若存在 `rootShellBundle`，从 `rootShellBundle.defaultHtmlAttrs` 起步，遍历 `rootShellBundle.htmlAttrMap`（`[paramKey, attrName]`），若 `rootParams[paramKey]` 为非空字符串或 `paramKey === 'theme'` 则覆写对应属性，生成 `<html lang="${escapeHtmlAttr(rootShellBundle.htmlLang)}" ...attrs>`；
     - 否则保持 `<html lang="zh-CN">`；
   - `tokensCss`：若 `shellBundles.some(b => b.layered)` 则调用 `buildLayeredRecipeTokensCss` + `collectContractCssVars(contract, true)`，否则沿用 `generateRecipeCss` + `collectContractCssVars(contract, false)`；
   - 保留 `manifest.ts` 过滤逻辑（`/^components\/[^/]+\/manifest\.ts$/`），同时支持 `installed.files` 中由 Agent 03 产出的 `engines/theme-engine.ts` 与 `engines/layout-engine.ts` 顺滑写入 `src/engines/*.ts`。

2. **`packages/compiler/src/single-file.ts`**：
   - 删除 `VELTRIX_REGISTRY_ID`、`VELTRIX_STYLES_CSS` 导入与硬编码 `WEBGL_REGISTRY_IDS`；
   - `buildRegistrySubsetModule(componentIds)`：
     - 自动递归展开 `manifest.registryDependencies`（确保如 Veltrix 依赖的子组件与 Talmo 依赖的 `dependency-gantt-board` 都被正确纳入 bundle 解析，虽然 React 内部相对 import 也会被 esbuild 打包，但 `needsWebgl` 与 `SELF_CONTAINED_SHELL_IDS` 必须遍历展开后的完整集合！）；
     - `needsWebgl` 直接按 `manifest.spatialTier === 'DOM_SYNCED_3D' || manifest.spatialTier === 'SCROLL_STAGE_3D'` 自动判定；
     - 虚拟模块 `kaiwu-registry-subset` 额外导出 `export const SELF_CONTAINED_SHELL_IDS = new Set(${JSON.stringify(selfContainedIds)});` 供 `runtime-entry.tsx` 消费！
   - `buildSingleFileHtml`：
     - 对所有命中的 `shellBundles`，分别输出 `<style id="${escapeHtmlAttr(bundle.styleId)}">...</style>`，且当任一 bundle `layered === true` 时附加 `@layer tokens` 包装的 recipe 与 contract atoms（保持 Veltrix 仍输出 `<style id="kaiwu-veltrix-styles">`、Talmo 输出 `<style id="kaiwu-talmo-styles">`）；
     - `htmlOpenTag` 通用从 `rootShellBundle`（`htmlLang`、`defaultHtmlAttrs`、`htmlAttrMap` + `data-kw-mode="${resolvedMode}"`）拼接生成。

3. **`packages/compiler/src/runtime-entry.tsx`**：
   - 删除第 25 行本地硬编码 `const SELF_CONTAINED_SHELL_IDS = new Set(['@kaiwu/veltrix-revenue-dashboard']);`；
   - 改为从 `'@kaiwu/registry'` 直接导入 `SELF_CONTAINED_SHELL_IDS`；
   - 其余渲染、桥接与 `theme` 同步逻辑完全保持通用。

4. **`packages/compiler/src/installer.ts`**：
   - 核查 `installComponents` 对递归 `registryDependencies` 与 `engines/*.ts` 文件的透传与安全路径检查，确保所有相对路径合规且不漏文件。

5. **`packages/compiler/tests/compiler.test.ts`**：
   - 保留现有 Veltrix 双产物断言；
   - 新增断言：
     - 扫描 `packages/compiler/src/*.{ts,tsx}` 确认不含任何 `veltrix` / `talmo` / `WEBGL_REGISTRY_IDS` 字符串；
     - 断言 Veltrix 与 Talmo 脱壳导出产物中均含 `src/engines/theme-engine.ts`、`src/engines/layout-engine.ts` 且 **0 处 `from '@kaiwu/'` 残留**；
     - 新增对 `flagship-talmo-studio` 的完整双产物单测（React 源码工程 `src/styles/talmo.css` + 离线 CSR/Prerender HTML 含 `id="kaiwu-talmo-styles"`、14 个 `data-eu-id`、2 个 `LOCKED` 节点、内联 WOFF2 字体、0 外链、0 `!important`）。

### 3.2 升级 `apps/workbench/templates/v34/manifest.json` 与后端/前端微调

1. **`apps/workbench/templates/v34/manifest.json`**：
   - 将 `flagship-talmo-studio`（原第 57-72 行）更新为：
     - `"format": "v36-dual"`
     - `"passedRules": 12`, `"totalRules": 12`（开启 `uiux` + `visual` 后总活跃规则与 Veltrix 一致，5 general + 4 uiux + 3 visual = 12 条；具体以实机运行为准）
     - `"witnessFile": null`（先设为 `null`，由 `ctrl-v36-phase2` 集成运行 `pnpm sign:manifest` 自动签发并回写 `"witness.json"`）
   - 保持其余 30 套 `legacy-html` 与 `flagship-veltrix-revenue` 的顺序与字段完全不变（总计 `count: 32`，其中 2 套 `v36-dual` + 30 套 `legacy-html`）。
2. **`apps/workbench/server/real-backend.ts`（如需要）**：
   - 快速核查 `health` 响应与 `v36-dual` 分发逻辑是否已经完全按 `entry.format === 'v36-dual'` 通用驱动（不硬编码 `veltrix`）；若有残留特判则顺手泛化，确保 `flagship-talmo-studio` 在预览面、校验面、补丁锁区保护与导出面开箱即用。

### 3.3 升级脚本集（`scripts/**`）

1. **`scripts/check-architecture.ts`**：
   - 保留现有 3 大检查（`checkManifest`、`checkRegistryConsumers`、`checkModuleSizes`）；
   - 新增 2 条 Phase 2 永久架构守卫：
     - `checkCompilerTemplateAgnostic()`：递归扫描 `packages/compiler/src/**`，禁止出现 `/\b(?:veltrix|talmo|VELTRIX_REGISTRY_ID|WEBGL_REGISTRY_IDS)\b/i`；
     - `checkEnginesTemplateAgnostic()`：扫描 `packages/theme-engine/src/**` 与 `packages/layout-engine/src/**`，禁止出现 `/\b(?:veltrix|talmo)\b|--(?:vx|tm)-/i`。
2. **`scripts/sign-manifest-witnesses.ts`**：
   - 确认自动遍历所有 `entry.format === 'v36-dual'`（Veltrix + Talmo）；
   - 按策略对齐：`const policyId = entry.tier === 'chief_flagship' ? 'flagship_strict_v36' : 'standard_v36';`，并将 `policyId` 透传给 `collectArtifactProof`（若 `dual-artifact-evidence.ts` 需支持 `policyId` 参数则一并扩展，默认 `'standard_v36'`）。
3. **`scripts/benchmark-dual-export.ts`**：
   - 泛化重构，支持通过 CLI 参数指定项目 ID（如 `--project flagship-talmo-studio`），默认无参数时依次基准全部 `v36-dual` 旗舰（`flagship-veltrix-revenue` 与 `flagship-talmo-studio`）！
   - 为两套旗舰各自声明精准的交互与 FLIP 探针配置表：
     - `flagship-veltrix-revenue` -> 输出 `.kaiwu-data/benchmarks/veltrix-dual-bench.json`（保持与 `verify_v36_wave34_gate.ts#L227` 100% 兼容！）；
     - `flagship-talmo-studio` -> 输出 `.kaiwu-data/benchmarks/talmo-dual-bench.json`：
       - 首屏锚点：`[data-eu-id="eu_L2_tm_planner_board"]`；
       - 交互响应测试：点击视图标签或搜索/切换主题验证真实 DOM 变化；
       - FLIP 动画测量：对 `v36-react-csr` 与 `v36-react-prerender` 在切换 `Studio -> Planner -> Reports`（或 `Timeline -> Agenda`）时捕获 WAAPI `transform` 动画帧（注意 `legacy-vanilla` 版 Talmo 若原生模板未采用 WAAPI FLIP，则对 `legacy-vanilla` 合理记录切换帧耗时或标记 `flipSupported: false` 不误杀 `legacy-vanilla`，但对 `v36-react-csr` 与 `v36-react-prerender` **必须严格捕获 ≥3 帧真实 WAAPI FLIP 且 `flipP95FrameMs <= 40`**！）。

### 3.4 适配历史回归门禁 + 新建 Phase 2 总门禁（`tests/**`）

1. **历史门禁 2 处极小兼容适配（绝不弱化任何安全断言！）**：
   - `tests/verify_v36_wave12_gate.ts#L279-286`：将 `legacy = manifest.filter(e => e.projectId !== veltrix.projectId)` 改为 `const dual = manifest.filter(e => e.format === 'v36-dual'); const legacy = manifest.filter(e => e.format === 'legacy-html');`，断言 `dual.some(e => e.projectId === 'flagship-veltrix-revenue')`、`dual.length >= 2`、`dual.length + legacy.length === 32` 且所有 `legacy` 项 `witnessFile === null`；
   - `tests/verify_v36_wave34_gate.ts#L379`：将 `assert.equal(manifest.filter(({ format }) => format === 'legacy-html').length, 31);` 改为验证 `dual.length >= 1 && dual.length + legacy.length === 32` 且所有 `legacy` 项保持 `legacy-html`。
2. **新建 `tests/verify_v36_phase2_gate.ts`**（严格遵守全动态 `port: 0`、退出前清理临时目录、覆盖 `SPEC_VERIFY_GATE.md` §2 的 **`VG-P2-01` ~ `VG-P2-10`** 全部 10 项）：
   - **`VG-P2-01`**：三处历史只读旧仓（复用 `legacyState()`）+ `flagship-veltrix-revenue/template.html` 与 `flagship-talmo-studio/template.html` SHA-256 首尾零改动；
   - **`VG-P2-02`**：静态验证 `theme-engine`/`layout-engine` 0 模板特判 + 真机加载 Veltrix 与 Talmo 验证双旗舰均通过同一双引擎完成色板/双模切换与 WAAPI 布局过渡；
   - **`VG-P2-03`**：静态验证 `packages/compiler/src/**` 0 模板硬编码 + 分别将 Veltrix 与 Talmo 经 `compileProjectScaffold` 导出至空白临时目录，断言 0 条 `from '@kaiwu/` 导入并真机执行 `tsc --noEmit && vite build` 均退出 0；
   - **`VG-P2-04`**：断言 `REGISTRY_MANIFESTS.length === 20`，用真实 Chromium 对 6 枚新增旗舰原语逐一跑 `min/default/max` 参数极值与 `390×844` 视口测量，断言 0 水平溢出、0 console error、0 外链、0 禁用文案、0 全局样式泄漏；
   - **`VG-P2-05`**：真机编译渲染 `@kaiwu/exact-glyph-reel`，调用 `window.__KAIWU_PROBE__.measureGlyphStability()` 在切换数字前后实测 `dW / dH / dX / dY <= 0.05` 且 `extraTextNodes === 0`，并在 `emulateMedia({ reducedMotion: 'reduce' })` 下验证零运行动画即时落定；
   - **`VG-P2-06`**：真机编译渲染 `@kaiwu/industrial-kinetic-loaders`，核实 18 个 `viewBox="0 0 96 72"` SVG 全部可见、0 外链、导出 64 帧纯 CSS `@keyframes` 有效，并在 `reducedMotion: 'reduce'` 下全部切换为 `data-loader-mode="still"` 且 `document.getAnimations()` 零运行动画；
   - **`VG-P2-07`**：真机运行 `@kaiwu/single-pass-webgl2-stage` 分别测 `shader_single_pass` 与 `instanced_mesh` 两档契约：
     - 验证 `S3D-01` (`activeContexts === 1`)、`S3D-02` (`pausedWhenHidden === true`, `undisposedResourcesDelta === 0`)、`S3D-03`、`S3D-04` (`contextLostFallbackVisible === true`, `contextLostFallbackMs <= 50`) 全绿；
     - 注入超限反例证伪：`shader_single_pass` 档超 4 draw calls 必 `FAIL`，`instanced_mesh` 档合法 8 draw calls 必 `PASS`、超 24 draw calls（`flagship_strict_v36`）必 `FAIL`；
   - **`VG-P2-08`**：`flagship-talmo-studio` 双产物（React 独立构建 + 单文件离线 HTML 含内联 WOFF2 0 外链）等价 Tier 2 因果回放 + `witness.json` 离线验签通过 + 核验 `.kaiwu-data/benchmarks/talmo-dual-bench.json` 与 `veltrix-dual-bench.json`；
   - **`VG-P2-09`**：对 `flagship-talmo-studio` 测试合法 `@scope` 局部样式补丁不穿透 `LOCKED` 节点 `eu_L2_tm_kpi_strip` 与 `eu_L2_tm_next_up`，以及破坏锁区几何的补丁被后端 `422 LOCKED_GEOMETRY_DRIFT` 拒收并保持原修订；
   - **`VG-P2-10`**：落盘并校验 `flagship-talmo-studio`（`.kaiwu-data/visual-review/flagship-talmo-studio/phase2-<id>/`）与 `flagship-veltrix-revenue`（`.kaiwu-data/visual-review/flagship-veltrix-revenue/phase2-<id>/`）各 5 态高清 PNG 与 `visual-report.json`（文件头、分辨率、SHA-256 及 5 态差异均通过）。

## 4. 局部自检命令（禁止跑全仓重构建）

> 注意：因本分支与 `#3` 并发，若此时 `#3` 尚未合入导致 `@kaiwu/registry` 暂缺新增导出，请以静态语法检查、白名单脚本检查与 diff 审阅为主，切勿为了迁就旧版 `registry` 而去修改 `packages/registry/**`！在 `ctrl-v36-phase2` 合入 `#3` 后会立即跑全仓 `typecheck` + `test` + `verify:gate`。

```powershell
git diff --stat
```

## 5. 完成交付标准

- 全部改动严格位于独占白名单内，0 模板硬编码特判，提交干净 commit 后通过 `orca orchestration worker-done` 汇报 commit hash、新增/修改文件清单及集成联调注意项。
