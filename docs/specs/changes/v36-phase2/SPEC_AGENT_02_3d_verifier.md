# SPEC_AGENT_02_3d_verifier — 3D 预算分级与 WebGL2/字形/组件探针升级

> **施工分支**：`p2-3d-verifier`（Sub-wave B 并发三路之一，基于已合入 `#1` 的 `ctrl-v36-phase2` 分支）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-phase2/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标与背景

在单活跃 WebGL Context 铁律（`S3D-01 = 1`）不变的前提下，完成 `@kaiwu/domain-3d` 对 `spatial.renderBudgetTier`（`'shader_single_pass' | 'instanced_mesh'`）的显式分级指标汇报与严格预算评估，并升级 `@kaiwu/verifier` 浏览器探针：
1. 补齐 WebGL2 `drawRangeElements` 绘制拦截与 `VertexArray` / `Framebuffer` / `Renderbuffer` 完整资源创建/销毁追踪（严守 `browser-probe.ts` 零运行期外部 import 约束，因 `worker-entry.ts` 通过 `ts.transpileModule` 直接注入页面！）；
2. 新增纯浏览器侧 `measureGlyphStability()` 辅助接口与 `verifier` 侧导出辅助函数，供门禁真机测量 `@kaiwu/exact-glyph-reel` 的 `document.createRange()` 字形几何偏差（`dW/dH/dX/dY <= 0.05px`）；
3. 确保 `@kaiwu/verifier` 的 `kit-extremes` 探针对 20 枚组件均能可靠工作并零泄漏。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许修改**：
  - `packages/domains/**`（重点：`packages/domains/domain-3d/**`）
  - `packages/verifier/**`
- **绝对禁止触碰**：
  - `packages/theme-engine/**`、`packages/layout-engine/**`、`packages/core-contracts/**`、`packages/kernel/**`
  - `packages/registry/**`、`packages/compiler/**`、`apps/**`、`scripts/**`、`tests/**`、根 `package.json`
  - 任何只读旧仓

## 3. 详细技术规格（零省略）

### 3.1 升级 `packages/domains/domain-3d/src/index.ts`

1. **`S3D-02`（`frameBudget`）显式分级诊断与不变量**：
   - **关键红线（`packages/kernel/src/integrity.ts#L79-97`）**：`S3D-02` 的 `thresholds` 声明的全部键（`max_draw_calls`、`max_triangles`、`max_undisposed_resources_delta`、`require_pause_when_hidden`）必须在 `frameBudget()` 最顶部、早于 `if (softwareOnly(context))` 与 `if (!measured ...)` 之前无条件全部读取！严禁新增任何不被函数顶部无条件读取的 threshold 键，否则 `kernel.assertIntegrity()` 立刻抛 `has unconsumed thresholds`。
   - 新增辅助函数 `resolveDeclaredBudgetTier(contract)`：检查所有已渲染的 `DOM_SYNCED_3D` / `SCROLL_STAGE_3D` 节点是否声明了 `spatial.renderBudgetTier`；若含 `'instanced_mesh'` 返回 `'instanced_mesh'`，若全部为 `'shader_single_pass'` 返回 `'shader_single_pass'`，未声明则返回 `'default'`。
   - 保持 `maxDrawCalls` 与 `maxTriangles` 按 `Math.min(Number(thresholds.max_*), ...node.spatial?.max*)` 取最严约束；
   - 在 `metric` 输出串中携带清晰的档位标识，例如：
     `tier=${tier}, draw_calls=${measured.maxDrawCallsPerFrame}/${maxDrawCalls}, triangles=${measured.maxTrianglesPerFrame}/${maxTriangles}, resources_delta=${measured.undisposedResourcesDelta}, paused=${measured.pausedWhenHidden}`
     使下游证伪报告和审计日志一眼分辨本次适用的是 `shader_single_pass` 还是 `instanced_mesh` 预算档。
   - **严禁放松 `S3D-01` 单活跃 Context 铁律**与 `S3D-04` 降级/减动效铁律。

2. **核查并扩展 `packages/domains/domain-3d` 单测**：
   - 确认 `packages/domains/domain-3d/package.json` 如有测试脚本则新增/扩充单测文件（例如 `packages/domains/domain-3d/tests/domain-3d.test.ts`；若该包尚无 `test` 脚本，可核对其他 domain 包风格决定是否补齐 `vitest run`）。测试覆盖：
     - `shader_single_pass` 与 `instanced_mesh` 在不同 draw_calls / triangles / undisposedResourcesDelta / pausedWhenHidden 下的 `PASS` / `FAIL` / `UNKNOWN` / `NOT_APPLICABLE` 行为；
     - 与 `createKernel([create3dDomainPack()])` 联测确认 `assertIntegrity()` 全绿无 unconsumed thresholds。

### 3.2 升级 `packages/verifier/src/browser-probe.ts`

> **铁律**：`browser-probe.ts` 仅允许 `import type ... from '@kaiwu/core-contracts'`，**禁止任何运行时 `import`**！函数体 `installBrowserProbe()` 内部所有辅助逻辑必须完全自包含。

1. **WebGL2 绘制拦截补齐**（原第 119-142 行）：
   - 在已有 `drawArrays`、`drawElements`、`drawArraysInstanced`、`drawElementsInstanced` 基础上，为 `WebGL2RenderingContext.prototype`（当其存在时）追加 `drawRangeElements` 拦截：
     - `gl.drawRangeElements(mode, start, end, count, type, offset)` 的 `count` 位于参数索引 **`3`**（`countDraw('drawRangeElements', 3)`），严禁写错索引！
   - 注意兼容仅支持 WebGL1 或无 `WebGL2RenderingContext` 的环境，按 `[WebGLRenderingContext?.prototype, typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext.prototype : undefined].filter(Boolean)` 安全遍历。
2. **WebGL / WebGL2 全资源生命周期泄漏追踪**（原第 143-158 行）：
   - 将追踪的资源种类从 `['Buffer', 'Texture']` 扩展为完整 5 类：
     - WebGL1 & WebGL2 共有：`Buffer`、`Texture`、`Framebuffer`、`Renderbuffer`；
     - WebGL2 专有（及 `OES_vertex_array_object` 常见）：`VertexArray`（`createVertexArray` / `deleteVertexArray`）。
   - `wrap()` 内部已经安全检查 `typeof descriptor?.value !== 'function'` 时跳过，因此对 WebGL1 原型不存在 `createVertexArray` 不会报错，而对 `WebGL2RenderingContext.prototype` 将精准追踪 `VertexArray` 的创建与销毁，杜绝 VAO/FBO/RBO 泄漏逃逸！
   - 为避免同名对象重复删除导致负计数，保持现有 `resources.get(value)` 校验逻辑，并确保 `record.resources` 永不为负（`Math.max(0, resource.owner.resources - 1)`）。
3. **新增 `measureGlyphStability(selector?: string)` 浏览器探针方法**：
   - 在 `BrowserProbe` 接口及 `window.__KAIWU_PROBE__` 冻结对象上新增方法：
     ```ts
     export interface GlyphStabilitySample {
       readonly id: string;
       readonly baselineWidth: number;
       readonly baselineHeight: number;
       readonly currentWidth: number;
       readonly currentHeight: number;
       readonly deltaW: number;
       readonly deltaH: number;
       readonly deltaX: number;
       readonly deltaY: number;
       readonly extraTextNodes: number;
       readonly reducedMotion: boolean;
     }
     ```
     `measureGlyphStability(selector?: string): GlyphStabilitySample[]`：
     - 查找 `document.querySelectorAll(selector || '[data-kaiwu-glyph-reel]')`；
     - 对每个节点，读取其 `data-glyph-baseline-rect`（JSON `{ x, y, width, height }`，若未设则使用其当前首个可见字形字符的 `document.createRange()` `getBoundingClientRect()` 作为基线），并用 `document.createRange()` 实测当前主可见数字字符节点的精确 `DOMRect`，计算 `deltaW`, `deltaH`, `deltaX`, `deltaY`（均 `Math.abs(...)` 保留 4 位小数）；
     - 同时统计该滚轮单元格内直接文本节点数（用于验证 `span::before` 伪元素零多余文本节点，合法滚轮单槽内文本节点数应 `<= 1` 且无多余滚动克隆文本节点）；
     - 该方法纯只读、无副作用、兼容既有探针接口，不改变任何现有 `RuntimeObservation` schema 结构。

### 3.3 升级 `packages/verifier` 测试与运行稳定性检查

1. 检查 `packages/verifier/src/worker-entry.ts` 与 `packages/verifier/src/index.ts`：
   - 确认 `browser-probe.ts` 扩展后的 `BrowserProbe` 接口经 `ts.transpileModule` 编译注入 Chromium 无语法/运行时异常；
   - 核查 `webgl-context-loss` 与 `webgl-budget` 在 WebGL2 `VertexArray` / `Framebuffer` / `drawArraysInstanced` / `drawRangeElements` 真实页面下的采集准确性。
2. 在 `packages/verifier/tests/verifier.test.ts`（或新增 `packages/verifier/tests/webgl2-budget.test.ts`）中补充真实 Chromium 集成测试：
   - 构造最小 WebGL2 HTML 页面，分别实测：
     - `createVertexArray` + `createFramebuffer` + `createRenderbuffer` + `drawArraysInstanced` + `drawRangeElements` 后完整 `delete*` -> `undisposedResourcesDelta === 0` 且 `maxDrawCallsPerFrame` 与 `maxTrianglesPerFrame` 精确捕获实例化三角形数；
     - 故意泄漏 1 个 `VertexArray` 或 `Framebuffer`（不调用 `deleteVertexArray` / `deleteFramebuffer`）在卸载时 -> 实测 `undisposedResourcesDelta > 0` 被准确抓出！
     - 验证 `window.__KAIWU_PROBE__.measureGlyphStability()` 返回精确数值。

## 4. 局部自检命令（禁止跑全仓重构建）

```powershell
pnpm --filter @kaiwu/domain-3d typecheck
pnpm --filter @kaiwu/verifier typecheck
pnpm --filter @kaiwu/verifier test
```
（如为 `domain-3d` 新增了单测，同时执行 `pnpm --filter @kaiwu/domain-3d test`。）

## 5. 完成交付标准

- 全部修改位于 `packages/domains/**` 与 `packages/verifier/**` 内，无任何越界文件；
- 真实 Chromium WebGL2 探针单测全绿，提交干净 commit 后通过 `orca orchestration worker-done` 汇报 commit hash、修改文件清单与实测数据。
