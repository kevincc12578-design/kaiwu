# SPEC_AGENT_02 — `@kaiwu/domain-visual`（V-Gate L0/L1/L2）与 Verifier 构图/对比度/锁区哨兵/Tier 1 探针

- **Branch Name**: `w34-visual-verifier`
- **Agent**: Codex (`gpt-6.2-sol`, `effort: max`)
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

新建工作区规则包 **`packages/domains/domain-visual`（`@kaiwu/domain-visual`，实现 `V-01 / V-02 / V-03` 确定性视觉构图与对比度硬门禁）**，并升级 `@kaiwu/verifier`：**新增 `visual-composition`、`visual-contrast`、`locked-geometry` 浏览器探针、支持多态实拍矩阵与 `visual-report.json` 输出（L2 独立于 `admit()`），以及支持按 `selectedProbes` + `baseObservation` 执行受控 Tier 1 局部重跑与哨兵零漂移校验**。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/v36-wave3-4/SPEC_AGENT_01_contracts_kernel.md`（严格对齐新增 Schema、字段名与类型）
  - `packages/domains/domain-uiux/{package.json,tsconfig.json,src/index.ts}`（参考包模板）
  - `packages/verifier/src/{index,observation,browser-probe,phase-probes,worker-entry}.ts`
- **独占写白名单**：
  - `packages/domains/**`（含新建 `packages/domains/domain-visual/**`）
  - `packages/verifier/**`
- **严禁触碰黑名单**：
  - `packages/core-contracts/**`, `packages/kernel/**`, `packages/registry/**`, `packages/compiler/**`, `packages/mcp-server/**`, `apps/**`, `scripts/**`, `tests/**`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `packages/domains/` 当前仅有 `domain-uiux`, `domain-web`, `domain-3d`, `domain-kit` 4 个包。
2. `packages/verifier/src/browser-probe.ts#L17-516`：被 `worker-entry.ts:L33-41` 通过 `ts.transpileModule` 直接编译为独立 IIFE 注入浏览器（**严禁引入任何运行期模块 `import`**！）。
3. `packages/verifier/src/observation.ts#L5, L30-37`：`VERIFIER_REV = 'kaiwu-verifier@3.6.0-w12'`；`runtimeCapabilities()` 返回 8 项常驻探针 + 可选 `kit-extremes`。
4. `packages/verifier/src/index.ts#L18-32`：`VerifyRunOptions` 尚无 `shotsDir?: string`、`selectedProbes?: ProbeCapability[]`、`baseObservation?: RuntimeObservation | null`；`observeChild` 需兼容 `tier1_partial` 复用观测段。
5. `packages/verifier/src/worker-entry.ts#L76-244`：`exerciseBrowser` 始终执行全量探针，无视觉构图/对比度/锁区哨兵采集、无多态截图矩阵输出、无 `selectedProbes` 跳过机制。

---

## 4. 精确接口与行为契约（零省略）

### 4.1 新建 `packages/domains/domain-visual/`（`@kaiwu/domain-visual`）
- `package.json`：`"name": "@kaiwu/domain-visual"`, `"version": "3.6.0-phase1"`, `"type": "module"`, `"exports": { ".": "./src/index.ts" }`, `"scripts": { "typecheck": "tsc --noEmit", "test": "vitest run" }`, `"dependencies": { "@kaiwu/core-contracts": "workspace:*" }`。
- `src/index.ts` 导出 `createVisualDomainPack(): DomainPack`：
  - `id: 'visual'`, `name: 'Visual Composition & Contrast Gate (V-Gate L0/L1)'`, `branch: 'APP_WORKBENCH'`, `version: '3.6.0-phase1'`, `atomSectionsRequired: ['surface', 'typography', 'layout']`, `slotSchemas: []`, `requiredProbes: ['visual-composition', 'visual-contrast']`。
  - **3 条规则（必须全部遵守 `integrity.ts` 纪律：函数开头先读取全部 `thresholds` 键，再判 `observation === null`！）**：
    1. **`V-01`（`compositionBudget` — L1 按 Branch 冻结构图约束）**：
       - `requiresRuntimeObservation: true`, `requiredProbes: ['visual-composition']`
       - `thresholds: { max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.45 }`
       - `declaredThresholdKeys: ['max_header_ratio', 'max_first_fold_doc_ratio']`
       - 逻辑：先读取 `maxHeaderRatio` 与 `maxFirstFoldRatio`（实际值会由 `admit.ts` 按 `policy.visualBudgetsByBranch[contract.primaryBranch]` 覆盖传入！）；缺 `observation` 或缺 `'1440x900'` 构图测量 → `UNKNOWN`；检查桌面 `1440x900` 样本的 `headerRatio <= maxHeaderRatio` 且 `firstFoldDocRatio <= maxFirstFoldRatio`，越界判 `FAIL`（`falsificationTarget: 'implementation_conformance'`）。
    2. **`V-02`（`textContrastCheck` — L0 文本/表面对比度核查，严禁虚称完整 WCAG AA）**：
       - `requiresRuntimeObservation: true`, `requiredProbes: ['visual-contrast']`
       - `thresholds: { min_normal_text_contrast: 4.5, min_large_text_contrast: 3.0, max_contrast_violations: 0 }`
       - `declaredThresholdKeys: ['min_normal_text_contrast', 'min_large_text_contrast', 'max_contrast_violations']`
       - 逻辑：先读取 3 个阈值；缺 `observation` 或 `observation.visualContrast == null` → `UNKNOWN`；重算违规数（对 `violations` 中 `isLargeText ? ratio < minLarge : ratio < minNormal` 计数），若 `> maxViolations` → `FAIL`（列出违规 `euId` 与实测比值）。
    3. **`V-03`（`clippingAndVisibility` — L0 裁切截断与零尺寸控件零容忍）**：
       - `requiresRuntimeObservation: true`, `requiredProbes: ['visual-composition']`
       - `thresholds: { max_clipped_text_elements: 0, max_zero_size_interactive_controls: 0 }`
       - `declaredThresholdKeys: ['max_clipped_text_elements', 'max_zero_size_interactive_controls']`
       - 逻辑：先读取 2 个阈值；缺 `observation` 或缺 `visualComposition` → `UNKNOWN`；检查所有视口的 `clippedTextEuIds.length <= maxClipped` 且 `zeroSizeInteractiveCount <= maxZeroInteractive`，越界判 `FAIL`。

### 4.2 `packages/verifier/src/browser-probe.ts` 新增 3 项浏览器探针（纯自包含，0 外部 import）
在 `BrowserProbe` 接口及 `window.__KAIWU_PROBE__` 上新增：
1. `measureVisualComposition(viewport: ViewportMeasurement['viewport']): VisualCompositionProbe`：
   - 测量 `viewportHeight = window.innerHeight`、`docHeight = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0)`；
   - 查找顶栏元素：优先 `document.querySelector('header, [role="banner"], [data-eu-role="banner"]')`，计算其 `getBoundingClientRect().height`（不可见则 0），`headerRatio = headerHeight / viewportHeight`；`firstFoldDocRatio = docHeight / viewportHeight`；
   - 扫描带可见文本的 `[data-eu-id]`（或其直接含文本子节点且 `overflow-x/y` 为 `hidden | clip` 的容器）：跳过 `text-overflow: ellipsis`、`aria-hidden="true"`、`sr-only`（宽/高 `<= 1px`）；若 `el.scrollHeight > el.clientHeight + 2` 或 `el.scrollWidth > el.clientWidth + 2`，记入 `clippedTextEuIds`；
   - 扫描可见交互控件（`button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"]`）：若未设 `hidden`/`display:none`/`visibility:hidden`/`inert` 且祖先无 `hidden`/`inert` 但 `rect.width === 0 || rect.height === 0`，计入 `zeroSizeInteractiveCount`。
2. `measureVisualContrast(): VisualContrastProbe`：
   - 纯函数实现 sRGB 相对亮度 `L = 0.2126*R + 0.7152*G + 0.0722*B` 与对比度 `(L1 + 0.05) / (L2 + 0.05)`，支持解析 `rgb()/rgba()` 并逐层向上合成半透明背景到页面底色（默认兜底 `#ffffff` 或 `body` 背景）；
   - 遍历可见文本节点（最多抽检前 250 个非空可见文本节点，跳过 `opacity < 0.05`、渐变底图上的装饰微字或 `aria-hidden="true"`），按 `fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700)` 区分 `isLargeText`，阈值 `3.0` / `4.5`，违规记入 `violations`（最多保留前 25 条详单）。
3. `measureLockedGeometry(viewport: ViewportMeasurement['viewport'], lockedEuIds: string[]): LockedGeometrySnapshot`：
   - 测量 `docWidth`, `docHeight`；
   - 对每个 `euId` in `lockedEuIds`：定位 `[data-eu-id="${euId}"]`，记录精确 `rect (x, y, width, height)`（保留 2 位小数）、关键计算样式签名（`color|backgroundColor|fontSize|lineHeight|fontWeight|display|visibility|opacity|zIndex`），用中心点 `document.elementsFromPoint(cx, cy)` 验证自身或其后代可命中（`hitTestable`）；
   - 同步采集全部 `[data-scroll-chapter]` 锚点 `(id, top, height)` 与 `[data-eu-3d-proxy]` 矩形；
   - *(注：`sentinelDigest` 在 Node 侧 `worker-entry.ts` 用 `hashCanonical` 计算补全，不在浏览器内做加密！)*。

### 4.3 `packages/verifier/src/{index,observation,worker-entry}.ts` 升级
- `observation.ts`：`VERIFIER_REV = 'kaiwu-verifier@3.6.0-p1'`；`runtimeCapabilities(options)` 默认包含新增的 `'visual-composition'`, `'visual-contrast'`, `'locked-geometry'`（总 11 项 + 可选 `kit-extremes`）。
- `index.ts`：`VerifyRunOptions` 新增：
  - `shotsDir?: string`（若传入且目录可写，则在独立子进程加 `--allow-fs-write=<shotsDir>` 产出 5 态截图矩阵 + `visual-report.json`！）
  - `selectedProbes?: ProbeCapability[]`（Tier 1 局部重跑白名单）
  - `baseObservation?: RuntimeObservation | null`（Tier 1 时传入上一次经信任根验签通过的父观测包）
- `worker-entry.ts`：
  - 每个视口采集 `measureVisualComposition`、`measureLockedGeometry`（传入契约中全部 `mutable === 'LOCKED'` 的节点 ID），桌面 `1440x900` 采集 `measureVisualContrast`；在 Node 侧为每个 `LockedGeometrySnapshot` 补算 `sentinelDigest = hashCanonical(...)`；
  - 若指定 `shotsDir`：在 `1440x900` 截 `1440_default.png`，尝试点击交互控件或切换布局截 `1440_interactive.png`，切换 `data-theme="light"` 截 `1440_alt_theme.png`，在 `768x1024` 截 `768_tablet.png`，在 `390x844` 截 `390_mobile.png`，写入 `visual-report.json` 并把每张图的 `{ label, file, sha256 }` 填入 `observation.visualShots`；
  - **受控 Tier 1 拼接机制**：当传入 `selectedProbes` 且 `baseObservation` 存在并先经公钥验签通过时：
    - 只运行 `selectedProbes` 包含的探针；
    - 校验本次 `lockedGeometry` 的 `docWidth/docHeight`、`lockedNodes`、`scrollAnchors`、`proxies` 与 `baseObservation.lockedGeometry` **0 漂移**；
    - 若哨兵零漂移，安全合并 `baseObservation` 中的 `interactions / scroll / webgl` 观测段，并写入 `reusedProbes` 与 `reusedFromObservationHash = baseObservation.observationHash`；
    - **若哨兵发生漂移，自动无缝升级跑完剩余全量探针**（绝不返回脏复用结果！）；
    - 最后统一重新计算 `observationHash` 并用写域外信任根私钥签发新 `collectorAttestation`！

---

## 5. 逐步施工步骤

1. 创建 `packages/domains/domain-visual/{package.json,tsconfig.json,src/index.ts,tests/visual.test.ts}`，实现 `V-01/V-02/V-03` 规则与单测。
2. 升级 `packages/verifier/src/browser-probe.ts`（新增 3 项探针，0 外部运行期 import）。
3. 升级 `packages/verifier/src/{observation,index,worker-entry}.ts`（新增 3 探针执行、`shotsDir` 多态矩阵 + `visual-report.json`、`selectedProbes` + 哨兵零漂移 Tier 1 拼接与签名）。
4. 补充 `packages/verifier/tests/` 单元测试用例。

---

## 6. 边界条件与严禁事项

- 仅修改 `packages/domains/**` 与 `packages/verifier/**`；
- `browser-probe.ts` 必须是纯自包含脚本（`worker-entry.ts` 直接用 `ts.transpileModule` 打包注入页面），**严禁**在其中调用 Node 模块或外部 npm 包；
- `V-01/02/03` 必须在 `evaluate()` 最顶部读取全部 `thresholds` 键以满足 `integrity.ts`；
- **免跑重验收**：严禁跑全量 `pnpm verify:gate` 或耗时 Playwright 套件（由管控总管合入 4 路后统一跑）。

---

## 7. 秒级自检指令

```powershell
git status --short
git diff --stat
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w34-visual-verifier` 分支，向管控总管发送 `worker_done`，3~5 行汇报分支名、commit SHA、改动文件列表与自检结果。
