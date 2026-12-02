# SPEC_AGENT_01_engines_contracts — 独立主题/布局引擎包与核心契约分级

> **施工分支**：`p2-engines-contracts`（Sub-wave A，优先合入 `ctrl-v36-phase2`）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标与背景

将 Phase 1 暂存于 `packages/registry/src/internal/` 中的主题引擎与布局引擎抽炼升格为两个 **零模板特判、零第三方运行时依赖的独立 workspace 包**：`@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`；同时升级 `@kaiwu/core-contracts`（版本 `3.6.0-phase2`、`ComponentManifest.shellMeta`、`SpatialContract.renderBudgetTier`、`KaiwuPolicy.spatialBudgetsByTier`）与 `@kaiwu/kernel`（`admit.ts` 支持按 `renderBudgetTier` 为 `S3D-02` 注入分级阈值，同时 100% 兼容既有单测）。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `packages/theme-engine/**`（全新包）
  - `packages/layout-engine/**`（全新包）
  - `packages/core-contracts/**`
  - `packages/kernel/**`
- **绝对禁止触碰**：
  - 根 `package.json`、`pnpm-lock.yaml`（由管控总管合入后统一执行 `pnpm install --offline` 更新）
  - `packages/registry/**`、`packages/compiler/**`、`packages/domains/**`、`packages/verifier/**`、`apps/**`、`scripts/**`、`tests/**`
  - 任何旧仓路径（`D:\orca库\开物v3.5\开物v3.5`、`D:\gemini库\开物v3.3`、`D:\gemini库\开物v3.2代码审查`）

## 3. 详细技术规格（零省略）

### 3.1 新建独立包 `packages/theme-engine`（`@kaiwu/theme-engine`）

1. **`packages/theme-engine/package.json`**：
   ```json
   {
     "name": "@kaiwu/theme-engine",
     "version": "3.6.0-phase2",
     "private": true,
     "type": "module",
     "exports": {
       ".": "./src/index.ts"
     },
     "scripts": {
       "typecheck": "tsc -p tsconfig.json --noEmit",
       "test": "vitest run"
     }
   }
   ```
   （无任何运行时 `dependencies`，彻底零外部依赖！）
2. **`packages/theme-engine/tsconfig.json`**：
   ```json
   {
     "extends": "../../tsconfig.base.json",
     "include": ["src/**/*.ts", "tests/**/*.ts"]
   }
   ```
3. **`packages/theme-engine/src/index.ts`**（**必须为单文件自包含纯 TS，≤380 行，无任何相对子文件 import，且严禁出现 `veltrix`/`talmo`/`--vx-`/`--tm-` 字面量**）：
   - 完整实现 `SPEC_00_MASTER_CONTRACT.md` §2.2 冻结的全部类型与导出函数：
     - `ThemeMode`、`ThemeColorPropertyDef`、`ThemePaletteDefinition`、`ThemeCompoundOverride`、`ThemeConfig`、`DocumentThemePatch`
     - `isThemeMode(value)`
     - `isPaletteInConfig(config, value)`
     - `buildThemeCss(config)`：
       - 严格校验并输出 `@property <name> { syntax: "<color>"; inherits: <boolean>; initial-value: <val>; }`；
       - `:root` 输出 `color-scheme`、`modes[defaultMode]`、默认调色板 tokens、`staticTokens`、`transition-property`（仅当 `colorProperties.length > 0`）、`transition-duration`、`transition-timing-function`；
       - 输出非默认模式块 `html[<themeAttr>="<altMode>"] { color-scheme: <altMode>; ... }`；
       - 按 `paletteOrder ?? Object.keys(palettes)` 输出每个 `html[<paletteAttr>="<id>"] { ... }`；
       - 输出每个 `compoundOverrides` 选择器与声明块；
       - 默认包含减动效双守卫：`@media (prefers-reduced-motion: reduce) { :root { transition-duration: 0.01ms; } }` 与 `html[<reducedMotionAttr>="true"] { transition-duration: 0.01ms; }`，**绝对不使用 `!important`**；
       - `wrapInTokensLayer !== false` 时将全部内容包裹于 `@layer tokens { ... }`。
     - `applyDocumentThemeState(doc, patch)`：在 `doc?.documentElement` 存在时安全写入 `data-theme` / `data-palette` / `data-layout` / `data-reduced-motion` 及 `patch.attrs`（如 `data-view`、`data-board-mode`）；SSR 下安全空返。
     - `readDocumentThemeState(doc, defaults)`：读取 `documentElement` 当前 dataset/attributes 并按 `defaults` 回退。
4. **`packages/theme-engine/tests/theme-engine.test.ts`**：
   - 验证两套完全不同命名空间的模拟主题配置（例如 `--alpha-*` 暗色默认与 `--beta-*` 浅色默认）均能正确生成 `@layer tokens`、`@property`、双模覆盖、复合覆盖、减动效双守卫（0 `!important`）；
   - 验证 `applyDocumentThemeState` / `readDocumentThemeState` 在真实模拟 DOM 与 `null/undefined`（SSR）下的行为；
   - 静态断言 `src/index.ts` 不含 `veltrix` / `talmo` / `--vx-` / `--tm-`。

### 3.2 新建独立包 `packages/layout-engine`（`@kaiwu/layout-engine`）

1. **`packages/layout-engine/package.json`**：
   ```json
   {
     "name": "@kaiwu/layout-engine",
     "version": "3.6.0-phase2",
     "private": true,
     "type": "module",
     "exports": {
       ".": "./src/index.ts"
     },
     "scripts": {
       "typecheck": "tsc -p tsconfig.json --noEmit",
       "test": "vitest run"
     }
   }
   ```
2. **`packages/layout-engine/tsconfig.json`**：同 `theme-engine`。
3. **`packages/layout-engine/src/index.ts`**（**单文件自包含纯 TS，≤280 行，无外部 import，严禁硬编码 `--vx-ease` 或任何模板标识**）：
   - 完整实现 `SPEC_00_MASTER_CONTRACT.md` §2.3 冻结的全部类型与导出函数：
     - `ContainerBreakpoint`、`BreakpointThresholds`、`LayoutPresetOption`、`FlipPlaybackOptions`
     - `resolveContainerBreakpoint(widthPx, thresholds)`：`<= compactMaxPx(640)` -> `'compact'`，`<= mediumMaxPx(1080)` -> `'medium'`，否则 `'wide'`；
     - `observeContainerBreakpoint(container, onChange, thresholds)`：首次按 `getBoundingClientRect().width` 回调，若环境支持 `ResizeObserver` 则订阅并在变更时回调，返回幂等 `dispose` 函数；SSR 安全无操作；
     - `isLayoutPresetId(presets, value)`；
     - `cancelFlipAnimations(container)`（`WeakMap<HTMLElement, Animation[]>` 托管，安全取消并移除）；
     - `captureChildRects(container, keyAttribute?)`（按 `keyAttribute -> data-eu-id -> data-flip-id -> id -> child-<index>` 解析唯一 key）；
     - `playFlipFromRects(container, firstRects, options)`：
       - 先 `cancelFlipAnimations(container)`；
       - `reducedMotion === true || firstRects.size === 0` 时直接返回 `0`；
       - 缓动解析顺序：`options.easing` -> (`options.easingCssVar` 从 `documentElement` 读取) -> `--kw-ease-standard` 从 `documentElement` 读取 -> `options.fallbackEasing ?? 'cubic-bezier(0.22, 1, 0.36, 1)'`；
       - 严格仅通过 WAAPI `child.animate(keyframes, { duration, easing, fill: 'none' })` 驱动，零 inline style 污染，返回实际启动的动画数量。
4. **`packages/layout-engine/tests/layout-engine.test.ts`**：
   - 验证 `resolveContainerBreakpoint` 边界值与自定义阈值；
   - 验证 `playFlipFromRects` 在 `reducedMotion: true` 下不调用 `animate` 且返回 `0`；在几何发生位移/缩放时以 `fill: 'none'` 调用 WAAPI 并支持 `easingCssVar` -> `--kw-ease-standard` -> `fallbackEasing` 回退链；在微小抖动（`< 0.5px` 且 scale 差 `< 0.01`）下跳过动画；以及连续触发时先取消前序动画；
   - 静态断言 `src/index.ts` 不含 `veltrix` / `talmo` / `--vx-`。

### 3.3 升级 `packages/core-contracts`

1. **`packages/core-contracts/src/protocol.ts`**：
   - 将 `KAIWU_VERSION` 更新为 `'3.6.0-phase2'`。
2. **`packages/core-contracts/src/contract.ts`**：
   - 新增导出 `RenderBudgetTierSchema = z.enum(['shader_single_pass', 'instanced_mesh'])` 与 `type RenderBudgetTier`；
   - 在 `SpatialContractSchema`（第 63-76 行）追加可选字段 `renderBudgetTier: RenderBudgetTierSchema.optional()`。
3. **`packages/core-contracts/src/registry.ts`**：
   - 新增导出 `ShellMetaSchema` 与 `type ShellMeta`（严格按 `SPEC_00_MASTER_CONTRACT.md` §2.4 字段定义）；
   - 在 `ComponentManifestSchema`（第 55-75 行）追加可选字段 `shellMeta: ShellMetaSchema.optional()`。
4. **`packages/core-contracts/src/policy.ts` & `packages/core-contracts/policies/kaiwu-policies.json`**：
   - 新增导出 `SpatialRenderBudgetSchema` 与 `type SpatialRenderBudget`；
   - 在 `KaiwuPolicySchema` 中新增 `spatialBudgetsByTier`（验证包含 `'shader_single_pass'` 与 `'instanced_mesh'` 两个键，并设合理 default 值以防自定义测试 JSON 缺省崩溃）；
   - 更新 `policies/kaiwu-policies.json` 为 `standard_v36` 与 `flagship_strict_v36` 填入精确的 `spatialBudgetsByTier`（`standard_v36`: `shader_single_pass` max_draw_calls 4 / `instanced_mesh` max_draw_calls 32；`flagship_strict_v36`: `shader_single_pass` max_draw_calls 4 / `instanced_mesh` max_draw_calls 24；两者 `max_triangles: 150000`, `max_undisposed_resources_delta: 0`, `require_pause_when_hidden: true`）；
   - 核对 `packages/core-contracts/tests/` 全部单测（如有断言旧版本串则同步更新，并新增 `RenderBudgetTierSchema`、`ShellMetaSchema`、`spatialBudgetsByTier` 单测）。

### 3.4 升级 `packages/kernel`

1. **`packages/kernel/src/operators/admit.ts`**（第 114-125 行附近）：
   - 新增纯辅助函数 `resolveSpatialBudgetTier(contract: EUContractGraph): RenderBudgetTier | null`：
     - 收集所有 `node.rendered && (node.spatial?.tier === 'DOM_SYNCED_3D' || node.spatial?.tier === 'SCROLL_STAGE_3D') && node.spatial.renderBudgetTier !== undefined` 的节点；
     - 若为空，返回 `null`（**极其关键**：未显式声明 `renderBudgetTier` 的旧契约完全维持原 `thresholdOverrides['S3D-02']` 与 `domain-3d` 默认值，保证既有 `kernel.test.ts` 中 `maxDrawCallsPerFrame = 61` 等断言 0 破坏！）；
     - 若存在任意 `'instanced_mesh'`，返回 `'instanced_mesh'`；否则返回 `'shader_single_pass'`。
   - 在 `evaluate(ruleId)` 中，当 `ruleId === 'S3D-02'` 时：
     ```ts
     if (ruleId === 'S3D-02') {
       const tier = resolveSpatialBudgetTier(contract);
       if (tier) {
         policyThresholds = { ...overrides, ...policy.policy.spatialBudgetsByTier[tier] };
       }
     }
     ```
2. **`packages/kernel/tests/`**：
   - 新增针对 `S3D-02` 分级阈值注入的单元测试：
     - 未声明 `renderBudgetTier` 时保持既有默认行为不变；
     - 声明 `renderBudgetTier: 'shader_single_pass'` 时，5 draw calls 在 `standard_v36` 与 `flagship_strict_v36` 下均被 `S3D-02` 判定 `FAIL`（`<= 4` 通过）；
     - 声明 `renderBudgetTier: 'instanced_mesh'` 时，16 draw calls 在两策略下均 `PASS`，25 draw calls 在 `flagship_strict_v36` 下 `FAIL`（`<= 24`）而在 `standard_v36` 下 `PASS`（`<= 32`），33 draw calls 在两策略下均 `FAIL`。

## 4. 局部自检命令（禁止跑全仓重构建）

仅在本白名单范围内执行：
```powershell
pnpm --filter @kaiwu/core-contracts typecheck
pnpm --filter @kaiwu/core-contracts test
pnpm --filter @kaiwu/kernel typecheck
pnpm --filter @kaiwu/kernel test
npx tsc -p packages/theme-engine/tsconfig.json --noEmit
npx vitest run packages/theme-engine/tests/theme-engine.test.ts
npx tsc -p packages/layout-engine/tsconfig.json --noEmit
npx vitest run packages/layout-engine/tests/layout-engine.test.ts
```

## 5. 完成交付标准

- 全部改动位于独占白名单内，代码提交到当前分支且 `git status --short` 干净；
- 提交后通过 `orca orchestration worker-done` 汇报 commit hash、新建/修改文件清单与局部自检实测输出。
