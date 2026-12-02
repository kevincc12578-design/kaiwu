# SPEC_AGENT_03_quadrupole_3d — 重做全仓首套 3D+Visual 复合 `v36-dual` 旗舰：`flagship-quadrupole-field`

> **施工分支**：`rb-03-quadrupole-3d`（Sub-wave B 并发三路之一，基于已合入 `#1` 的集成分支）  
> **执行代理**：Antigravity（3D 空间美学 + GLSL 物理场精雕主场）  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标与美学标准

打造开物 v3.6 **全仓第一套同时通过 `uiux + web + 3d + visual`（18 规则）的 `v36-dual` 空间旗舰** —— `@kaiwu/quadrupole-field-stage` + `flagship-quadrupole-field/contract.json`：
- 证明单 WebGL2 Context 预算分级（Stage 0 `shader_single_pass` ↔ Stage 1 `instanced_mesh`）在真实叙事旗舰中不仅“合规”，而且能产出令人惊叹的深科技电磁场光学质感与可交互物理实验体验！

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `packages/registry/src/components/quadrupole-field-stage/**`（全新组件）
  - `apps/workbench/templates/v34/flagship-quadrupole-field/contract.json`
- **绝对禁止触碰**：
  - **`apps/workbench/templates/v34/flagship-quadrupole-field/template.html`**（只读历史基准，严禁改动 1 字节！）
  - `packages/registry/src/runtime.ts`、`packages/registry/tests/registry.test.ts`（由总管统一接线）
  - 其他任何目录与文件。

---

## 3. 详细空间物理与视觉美学规格（零省略）

> 先只读研读 `apps/workbench/templates/v34/flagship-quadrupole-field/template.html` 与 `packages/registry/src/components/single-pass-webgl2-stage/index.tsx`。

1. **一画布 · 一 Context · 双预算分级实时切换（`S3D-01..04` 满分标杆）**：
   - 底层固定全屏/视口单 WebGL2 画布通过 `getSharedWebGLManager()` 登记唯一 Context（`activeContexts === 1`）；
   - **Stage 0（默认 `shader_single_pass`）**：全屏大三角形（1 drawCall、1 triangle）GLSL 300 es 实时四极电磁场（Quadrupole Magnetic Trap）场强等势线、微光干涉波纹与指针/滚动耦合畸变着色器；
   - **Stage 1（一键切 `instanced_mesh`）**：在同一 WebGL2 Context 下无缝释放旧 VAO/Buffer 并重建实例化磁偶极矢量针阵列（`createVertexArray` + `drawArraysInstanced`，`<= 4` draw calls，≤ 20,000 triangles，严守 `spatialBudgetsByTier.instanced_mesh` 与 `undisposedResourcesDelta === 0`！）；
   - **四大保命守卫 100% 实装**：
     1. 隐藏停绘（`document.hidden` / `IntersectionObserver` / `display: none` 立即零 `gl.draw*`）；
     2. `webglcontextlost`（`preventDefault()`）或 `lowGpu === true` 时 **`< 20ms` 瞬切精密矢量等势线 SVG 降级层 `[data-kaiwu-fallback="true"]`**（四极场双曲线场线 + 焦点环 + 坐标刻度，本身就具有出版级科学插画美感！）；
     3. `prefers-reduced-motion: reduce` / `html[data-reduced-motion="true"]` 绘制单帧静态高对比四极场构图后立刻停 rAF；
     4. 卸载与切档时完整 `deleteVertexArray / deleteBuffer / deleteProgram / deleteShader`，`undisposedResourcesDelta === 0`。
2. **4 幕空间叙事与 `DOM_SYNCED_3D` 精准探针投影（`WB-01/02` + `S3D-03`）**：
   - 4 个单调递进滚动章节（`data-scroll-chapter="ch-01..ch-04"`）：
     1. *Hero · Quadrupole Singularity*（全屏通透四极场视窗 + 主标题 + 磁通实时读数）；
     2. *Harmonic Field Tuning*（交互式参数调谐台：实时调整场强 `fluxGain`、谐波阶数 `harmonics`、渲染档位 `Stage 0 Shader / Stage 1 Instanced`、光谱色板）；
     3. *Magnetic Proxy Calibration*（带 `data-eu-3d-proxy` 与实时同步 `data-3d-projected-rect` 的 3D 焦点对齐视窗，投影漂移 `<= 0.5px`，零文本遮挡，集成 `@kaiwu/exact-glyph-reel` 展示实时场强 Tesla 读数与漂移精度）；
     4. *Vector Fallback & Field Monograph*（工程规格矩阵 + 打开完整参数规格弹窗 `eu_L1_qp_spec_dialog`，含 Tab 焦点陷阱与 `Escape` 焦点还原）。
   - 滚动进度公式严格满足 `scrollRatio = 1` 时全部 4 幕 `progress === 1.000`（稳过 `WB-01`！）。
3. **独立引擎接入与契约内容驱动**：
   - 接入 `@kaiwu/theme-engine`（4 套深科技光谱色板：`auroral-cyan`、`plasma-amber`、`cobalt-vacuum`、`alabaster-lab` 浅色实验室模式 + 深浅双模，WCAG AA 全过 `V-02`）；
   - 接入 `@kaiwu/layout-engine`（参数台/规格矩阵视图切换 FLIP 过渡）；
   - 消费 `semanticContent.narrativeAtoms` 驱动主标题、章节标题与实验摘要；
   - `1440×900` 顶栏高度 `<= 70px`，`390×844` 移动端零水平溢出、零控件零尺寸、零裁剪文本（稳过 `V-01/02/03`）；
   - `manifest.ts` 声明 `spatialTier: 'DOM_SYNCED_3D'`、`registryDependencies: ['@kaiwu/exact-glyph-reel']`、`shellMeta`（`styleId: 'kaiwu-quadrupole-styles'`, `styleFilename: 'quadrupole.css'`, `layered: true`, `selfContained: true`）。
4. **重做 `flagship-quadrupole-field/contract.json`（语义健康分 100/100）**：
   - `schemaVersion: '3.6.0'`, `revision: 'v36-0001'`, `activeDomains: ['uiux', 'web', '3d', 'visual']`；
   - 全节点标准化 `nodeKind`、100% `contentBrief`、完整 `flagshipSemantics`（`slotComposition` 显式关联 `@kaiwu/exact-glyph-reel`）；
   - 所有 3D 节点显式声明 `spatial.renderBudgetTier: 'shader_single_pass'`；
   - 2 处 `LOCKED` 核心区（主四极场空间幕 + 焦点探针校准区）附 `lockRationale`；
   - 4+ 条可执行 `replayPlan`（切换 Stage 0/Stage 1 档位、切换光谱/主题、打开规格弹窗、Escape 还原焦点）。

## 4. 局部自检命令

```powershell
npx tsx scripts/audit-flagship-semantics.ts --project flagship-quadrupole-field
```

## 5. 完成交付标准

- 全部改动位于白名单内，契约语义健康分 100/100，原始 `template.html` 零字节改动；
- 提交干净 commit 后汇报 `orca orchestration worker-done`。
