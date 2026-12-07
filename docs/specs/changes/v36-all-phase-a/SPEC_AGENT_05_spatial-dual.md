# SPEC_AGENT_05 · `flagship-spatial-editorial` 升格 `v36-dual`（Wave 2 · 18/18 3D 建筑棱晶官网）

## 1. 任务唯一目标
将原创旗舰 `flagship-spatial-editorial`（Aether Spatial 空间叙事 3D 官网）重做为 **18/18 规则、100/100 语义健康度 `v36-dual` 双轨空间旗舰**：
1. 在 `packages/registry/src/components/aether-spatial-editorial/` 打造 `@kaiwu/aether-spatial-editorial`（导出 `AetherSpatialEditorial`），经 `shared/webgl-singleton.ts`（`CustomStageBinding`）封装零依赖单 Draw Call（`1 draw call / 132 triangles`）镂空双核建筑棱晶 WebGL2 着色器（含重心坐标蓝图线框、4 建筑材质预设与 5 实时物理滑块 `speed/metal/roughness/lightAngle/temperature`），配建筑剖面精密 SVG 矢量降级、4 分类+实时搜索 6 大建筑空间案例与委托书表单；
2. 将 `apps/workbench/templates/v34/flagship-spatial-editorial/contract.json` 重写为 **24 节点、20 `--ae-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/flagship-spatial-editorial/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/flagship-spatial-editorial/template.html`（只读！）
  - `packages/registry/src/components/quadrupole-field-stage/{manifest.ts,quadrupole-webgl.ts,index.tsx}`
- **独占白名单**：
  - `packages/registry/src/components/aether-spatial-editorial/manifest.ts`
  - `packages/registry/src/components/aether-spatial-editorial/aether-theme.ts`
  - `packages/registry/src/components/aether-spatial-editorial/aether-data.ts`
  - `packages/registry/src/components/aether-spatial-editorial/aether-webgl.ts`
  - `packages/registry/src/components/aether-spatial-editorial/AetherVectorFallback.tsx`
  - `packages/registry/src/components/aether-spatial-editorial/styles.ts`
  - `packages/registry/src/components/aether-spatial-editorial/index.tsx`
  - `apps/workbench/templates/v34/flagship-spatial-editorial/contract.json`
- **严禁触碰黑名单**：严禁改动 `flagship-spatial-editorial/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节）
1. **`manifest.ts`**：导出 `AETHER_TOKENS_REQUIRED`（20 个 `--ae-*`）与 `aetherSpatialEditorialManifest`：`id: '@kaiwu/aether-spatial-editorial'`, `slug: 'aether-spatial-editorial'`, `category: 'tactile-3d'`, `spatialTier: 'DOM_SYNCED_3D'`, `dependencies: ['react']`, `registryDependencies: ['@kaiwu/exact-glyph-reel']`, `controls: theme(['dark','light']), palette(['obsidian-titanium','brushed-brass','frosted-silica','blueprint-grid']), layout(['monograph','matrix','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-aether-styles', styleFilename: 'aether.css', layered: true, htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'obsidian-titanium', 'data-layout': 'monograph' } }`。
2. **WebGL2 与 3D 探针硬指标**：单 Buffer 单 Draw Call（`1 draw call / 132 tris <= 4`），`eu_L3_ae_prism_canvas` 标 `DOM_SYNCED_3D` + `renderBudgetTier: "shader_single_pass"`，实时写 `data-3d-projected-rect`（误差 `<= 1px`），鼠标拖拽与键盘方向键旋转，隐藏停绘、释放零泄漏、`<20ms` 同步切换 `AetherVectorFallback` 建筑剖面矢量图（支持 `#ae-gpu-toggle` 模拟 GPU 失联）。
3. **完整内容与交互**：
   - 顶栏含 4 幕章节锚点、`#ae-theme-toggle`、4 材质色板、3 布局 `button[data-layout-choice="monograph"|"matrix"|"compact"]`（驱动 `[data-eu-id="eu_L1_ae_stage"]` WAAPI FLIP `duration: 460`）、`#ae-cmd-trigger`（速览 `⌘K`）；
   - 叙事直驱：`#ae-hero-title` 读 `ae.narrative.hero_title`，副标题读 `ae.narrative.manifesto_summary`；
   - 4 个 `data-scroll-chapter` 章节：Hero 首幕（光学指标 `ExactGlyphReel` + 阅读进度条）→ 3D 镂空棱晶舞台与材质实验室（4 预设 + 5 物理滑块 + `#ae-gpu-toggle`）→ 空间作品画廊（4 分类筛选 + 实时搜索 + 6 建筑空间案例点开详情）→ 建筑工程流程与委托书生成表单；
   - 常驻 `<dialog data-eu-id="eu_L1_ae_dialog" data-state={open ? 'open' : 'closed'}>`（速览 `⌘K` / 案例深度规格弹窗，Tab 焦点陷阱 + `Escape` 焦点归还）；常驻 `<div data-eu-id="eu_L1_ae_toast">`。
4. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "flagship-spatial-editorial"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "web", "3d", "visual"]`, `primaryBranch: "NARRATIVE_SITE"`, `rootId: "eu_L0_ae_site"`；**精确 24 节点**、**20 `--ae-*` Token**、2 锁区（`eu_L2_ae_sculpture`, `eu_L2_ae_gallery` 无 `position: fixed`）、**5 条可回放因果边**（材质预设切换、模拟 GPU 失联、画廊分类筛选、打开速览弹窗、Escape 归还焦点）。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/flagship-spatial-editorial/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 24 || tok !== 20) process.exit(1);"
```
通过后 `git commit -m "feat(flagship): upgrade flagship-spatial-editorial to v36-dual (18/18 3D+Visual)"`，回报 `worker_done`。
