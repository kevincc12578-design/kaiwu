# SPEC_AGENT_06 · `flagship-scrolltide-3d` 升格 `v36-dual`（Wave 2 · 14/14 6 大 3D 触感交互舞台）

## 1. 任务唯一目标
将经典旗舰 `flagship-scrolltide-3d`（Scrolltide 6 大 3D 触感交互工作台）重做为 **14/14 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/scrolltide-tactile-studio/` 打造 `@kaiwu/scrolltide-tactile-studio`（导出 `ScrolltideTactileStudio`），完整重构全部 6 大 CSS 3D 触感交互舞台（01 Card-Folder、02 Card-Bookmark、03 Arc Focus Carousel、04 Circular UI Slider 炙铜环、05 Spotlight Carousel 天青光束、06 Image Carousel Ring 三维画廊环），每舞台配独立 3 滑块实时物理参数面板、`Reset`/`Replay`/`Copy JSX` 按钮及源码检查弹窗，同时在 `registryDependencies` 与 `slotComposition` 组合关联 `@kaiwu/magnetic-folder-card`、`@kaiwu/lifting-bookmark-deck`、`@kaiwu/cylinder-3d-carousel`；
2. 将 `apps/workbench/templates/v34/flagship-scrolltide-3d/contract.json` 重写为 **18 节点、20 `--st-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约（`primaryBranch: "NARRATIVE_SITE"`, `activeDomains: ["uiux", "web", "visual"]`）；
3. 严守 `apps/workbench/templates/v34/flagship-scrolltide-3d/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/flagship-scrolltide-3d/template.html`（只读！）
  - `packages/registry/src/components/magnetic-folder-card/index.tsx`, `lifting-bookmark-deck/index.tsx`, `cylinder-3d-carousel/index.tsx`（了解是否含 `lucide-react` 等依赖——注意如果它们依赖 `lucide-react`，在 `manifest.ts` 的 `dependencies` 保持声明一致或仅用纯 React 编写舞台交互，避免脱壳构建漏依赖！请先只读检查那 3 个原语的 `manifest.ts`！）
- **独占白名单**：
  - `packages/registry/src/components/scrolltide-tactile-studio/manifest.ts`
  - `packages/registry/src/components/scrolltide-tactile-studio/scrolltide-theme.ts`
  - `packages/registry/src/components/scrolltide-tactile-studio/scrolltide-data.ts`
  - `packages/registry/src/components/scrolltide-tactile-studio/styles.ts`
  - `packages/registry/src/components/scrolltide-tactile-studio/index.tsx`
  - `apps/workbench/templates/v34/flagship-scrolltide-3d/contract.json`
- **严禁触碰黑名单**：严禁改动 `flagship-scrolltide-3d/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节）
1. **`manifest.ts`**：导出 `SCROLLTIDE_TOKENS_REQUIRED`（20 个 `--st-*`）与 `scrolltideTactileStudioManifest`：`id: '@kaiwu/scrolltide-tactile-studio'`, `slug: 'scrolltide-tactile-studio'`, `category: 'shell-patterns'`, `spatialTier: 'CSS_3D'`, `registryDependencies: ['@kaiwu/magnetic-folder-card', '@kaiwu/lifting-bookmark-deck', '@kaiwu/cylinder-3d-carousel']`（先核查这 3 个原语的 `dependencies`，将所需 npm 依赖并集写入 `dependencies` 确保脱壳 `tsc`/`vite` 零缺失！）, `controls: theme(['dark','light']), palette(['studio-slate','copper-forge','alabaster-craft']), layout(['gallery','focus','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-scrolltide-styles', styleFilename: 'scrolltide.css', layered: true, htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'studio-slate', 'data-layout': 'gallery' } }`。
2. **6 大 3D 交互舞台完整还原**：
   - 顶栏：`#st-studio-title`（读 `st.narrative.studio_title`）、副标题（读 `st.narrative.craft_summary`）、`#st-theme-toggle`、3 色板、3 布局 `button[data-layout-choice="gallery"|"focus"|"compact"]`（驱动 `[data-eu-id="eu_L1_st_stage"]` WAAPI FLIP `duration: 460`）、`#st-jsx-trigger`（查看全套 JSX 源码弹窗）；
   - 6 大 CSS 3D 舞台（全部保留冷灰瓷 `.light` / 纯白 `.white` / 炙铜 `.copper` 三种经典展台材质，所有纯 SVG 矢量配图 0 外部 URL、0 位图，每个舞台右侧 3 枚实时 `<input type="range">` 滑块 + `Reset` + `Replay` + `Copy JSX`，且 `reducedMotion` 时停动画保留精准 3D 静姿）；
   - 常驻 `<dialog data-eu-id="eu_L1_st_dialog" data-state={open ? 'open' : 'closed'}>`：展示单舞台或全套 JSX 源码、复制按钮，带 Tab 焦点陷阱 + `Escape` 焦点归还；常驻 `<div data-eu-id="eu_L1_st_toast">`。
3. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "flagship-scrolltide-3d"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "web", "visual"]`, `primaryBranch: "NARRATIVE_SITE"`, `rootId: "eu_L0_st_studio"`；**精确 18 节点**（L0–L3 连续、全部 `rendered: true`、出度 `<= 7`、0 裸名）、**20 `--st-*` Token**、2 锁区（`eu_L2_st_folder`, `eu_L2_st_slider` 无 `position: fixed`）、**5 条可回放因果边**（文件夹展开切换、弧形轮播步进、滑块复位、打开 JSX 弹窗、Escape 归还焦点）。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/flagship-scrolltide-3d/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 18 || tok !== 20) process.exit(1);"
```
通过后 `git commit -m "feat(flagship): upgrade flagship-scrolltide-3d to v36-dual (14/14)"`，回报 `worker_done`。
