# SPEC_AGENT_01 · 首席旗舰 `v34-defined-aurora` 升格 `v36-dual`（Wave 1 · `flagship_strict_v36` 18/18）

## 1. 任务唯一目标
将全仓唯一首席旗舰 `v34-defined-aurora`（Defined Aurora 极光磁流体空间官网）重做为 **18/18 规则、100/100 语义健康度、严格通过 `flagship_strict_v36` 策略的 `v36-dual` 双轨空间旗舰**：
1. 在 `packages/registry/src/components/defined-aurora-stage/` 打造 `@kaiwu/defined-aurora-stage`（导出 `DefinedAuroraStage`），通过 `shared/webgl-singleton.ts`（`CustomStageBinding`）运行单 Pass 全屏三角形 WebGL2 GLSL 300 es 着色器（`1 draw call / 1 triangle <= 4`，复用原 `v34-defined-aurora/template.html` 极光磁流体 + 半调网点溶解 + 神经网络球 + 八芒星前沿罗盘视觉精髓），带 `<50ms` 同步 SVG 矢量降级与 `<= 1px` `DOM_SYNCED_3D` 投影同步；
2. 将 `apps/workbench/templates/v34/v34-defined-aurora/contract.json` 重写为 **24 节点、20 `--df-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/v34-defined-aurora/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/v34-defined-aurora/template.html`（只读！汲取其 GLSL 300 es 单 Pass 着色器、4 组光谱预设、8 家组合公司、4 投资原则、矢量网点与神经球/八芒星 SVG 降级）
  - `packages/registry/src/components/quadrupole-field-stage/{manifest.ts,quadrupole-webgl.ts,index.tsx}`（参照现有 18/18 3D+Visual 双轨旗舰范式）
  - `packages/registry/src/shared/webgl-singleton.ts`
- **独占白名单**：
  - `packages/registry/src/components/defined-aurora-stage/manifest.ts`
  - `packages/registry/src/components/defined-aurora-stage/aurora-theme.ts`
  - `packages/registry/src/components/defined-aurora-stage/aurora-data.ts`
  - `packages/registry/src/components/defined-aurora-stage/aurora-webgl.ts`
  - `packages/registry/src/components/defined-aurora-stage/AuroraVectorFallback.tsx`
  - `packages/registry/src/components/defined-aurora-stage/styles.ts`
  - `packages/registry/src/components/defined-aurora-stage/index.tsx`
  - `apps/workbench/templates/v34/v34-defined-aurora/contract.json`
- **严禁触碰黑名单**：严禁改动 `v34-defined-aurora/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节 + `flagship_strict_v36` 红线）
1. **`manifest.ts`**：导出 `AURORA_TOKENS_REQUIRED`（20 个 `--df-*`）与 `definedAuroraStageManifest`：`id: '@kaiwu/defined-aurora-stage'`, `slug: 'defined-aurora-stage'`, `category: 'tactile-3d'`, `spatialTier: 'DOM_SYNCED_3D'`, `dependencies: ['react']`, `registryDependencies: ['@kaiwu/exact-glyph-reel']`, `controls: theme(['dark','light']), palette(['magnetic-aurora','orchid-plasma','thermal-amber','glacial-ice']), layout(['editorial','matrix','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-aurora-styles', styleFilename: 'aurora.css', layered: true, htmlLang: 'en', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'magnetic-aurora', 'data-layout': 'editorial' } }`。
2. **WebGL2 `flagship_strict_v36` 硬指标**：
   - `aurora-webgl.ts`：单 Pass 全屏三角形 WebGL2（`gl.drawArrays(gl.TRIANGLES, 0, 3)` → 严格 `1 draw call / 1 tri`），在 `onDispose` 中 deleteProgram/deleteShader/deleteBuffer/deleteVertexArray 保证 `undisposedResourcesDelta === 0`；
   - `DOM_SYNCED_3D` 代理元素（`eu_L3_df_network_sphere`、`eu_L3_df_frontier_compass`）与主舞台 `eu_L3_df_ferro_stage` 均精准写入 `data-3d-projected-rect`（误差 `0px <= 1px`），且 `data-render-budget-tier="shader_single_pass"`；
   - GPU 失联 / `lowGpu` / 点击 `#df-gpu-toggle` 时**同步**切 `data-gpu-fallback="true"` 并立即展示 `AuroraVectorFallback` 彩色半调网点与神经球/八芒星精密 SVG（`< 15ms <= 50ms`）；
   - `reducedMotion` 时绘 1 帧静图后停止 `rAF`。
3. **完整内容与交互**：
   - 顶栏含品牌、`#df-theme-toggle`、4 光谱色板、3 布局 `button[data-layout-choice="editorial"|"matrix"|"compact"]`（驱动 `[data-eu-id="eu_L1_df_stage"]` WAAPI FLIP `duration: 460`）、`#df-lab-trigger` 打开 Field Lab + 导航抽屉弹窗；
   - 叙事直驱：`#df-hero-title` 读 `df.narrative.hero_title`，首屏摘要读 `df.narrative.thesis_summary`；
   - 5 个 `data-scroll-chapter` 叙事章节：Hero 磁流体切角卡 → 半调溶解宣言 → 8 家组合公司墙（5 行业筛选按钮 + `ExactGlyphReel` `40+` 里程碑）→ Frontier Builders（`$20B+` 滚轮 + 创始人引语轮播）→ 4 大投资原则切换罗盘 → Network 球与八芒星 3D 代理 + Insights 资讯与订阅；
   - 常驻 `<dialog data-eu-id="eu_L1_df_dialog" data-state={open ? 'open' : 'closed'}>`：含 Field Lab（4 光谱预设 + `viscosity/dotPitch/spectrum` 滑块 + `#df-gpu-toggle` 模拟 GPU 失联）与 Manifesto/Detail 视图，带 Tab/Shift+Tab 焦点陷阱 + `Escape` 关闭精确归还焦点至触发按钮；常驻 `<div data-eu-id="eu_L1_df_toast">`。
4. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "v34-defined-aurora"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "web", "3d", "visual"]`, `primaryBranch: "NARRATIVE_SITE"`, `rootId: "eu_L0_df_site"`；**精确 24 节点**（L0–L3 连续，出度 `<= 7`，全部 `rendered: true`，全部中文人类可读 `name`，标准 `nodeKind` + `contentBrief`；3 个 3D 节点 `eu_L3_df_ferro_stage` (`SCROLL_STAGE_3D`), `eu_L3_df_network_sphere` (`DOM_SYNCED_3D`), `eu_L3_df_frontier_compass` (`DOM_SYNCED_3D`) 均声明 `renderBudgetTier: "shader_single_pass"`；2 个锁区 `eu_L2_df_hero`、`eu_L2_df_network` 带 `lockRationale` 且绝无 `position: fixed`）；**精确 20 个 `--df-*` `cssVar` 原子**；**5 条可回放因果边**（行业筛选、原则切换、打开 Field Lab、模拟 GPU 失联降级、Escape 归还焦点）；`flagshipSemantics` 声明 `slotComposition` 复用 `@kaiwu/exact-glyph-reel`。
5. **浅/深对比度 & 零外链**：浅色模式为真正的清爽高对比白底/浅灰科研主题（非暗底冒充！正文 `>= 5.5:1`），0 `https?://` 外链，0 位图，0 禁词，0 `!important`。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/v34-defined-aurora/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 24 || tok !== 20) process.exit(1);"
```
通过后在当前子分支 `git commit -m "feat(flagship): upgrade chief flagship v34-defined-aurora to v36-dual (18/18 strict)"`，向管控 AGY 回报 `worker_done`。
