# SPEC_AGENT_02 · `flagship-kevin-fde` 升格 `v36-dual`（Wave 1 · 18/18 3D+Visual）

## 1. 任务唯一目标
将原创旗舰 `flagship-kevin-fde`（王凯诚 FDE 个人主页与项目集）重做为 **18/18 规则、100/100 语义健康度 `v36-dual` 双轨空间旗舰**：
1. 在 `packages/registry/src/components/kevin-fde-chronicle/` 打造 `@kaiwu/kevin-fde-chronicle`（导出 `KevinFdeChronicle`），通过 `shared/webgl-singleton.ts`（`CustomStageBinding`）运行单 Pass WebGL2 全屏三角形工程场着色器（冲压磁流体 + 半调溶解 + 3D Ω 抱箍回弹成形曲面 + 八角扭力管公差分析仪，`1 draw call / 1 tri`），完整保留**双 Tab 交互式工程沙盒**（冲压回弹滑块实时联动 3D Ω 曲面 + 模具三层台账防呆审计）、5 大战报筛选、华科→上海毅赫→江苏国强→FDE 编年履历、`@kaiwu/exact-glyph-reel` 滚轮与 `<20ms` SVG 降级；
2. 将 `apps/workbench/templates/v34/flagship-kevin-fde/contract.json` 重写为 **24 节点、20 `--kf-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/flagship-kevin-fde/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/flagship-kevin-fde/template.html`（只读！还原其曜金深蓝等 4 套 8 色通道预设、Ω 抱箍与八角管 SDF、双 Tab 工程沙盒与履历战报）
  - `packages/registry/src/components/quadrupole-field-stage/{manifest.ts,quadrupole-webgl.ts,index.tsx}`
- **独占白名单**：
  - `packages/registry/src/components/kevin-fde-chronicle/manifest.ts`
  - `packages/registry/src/components/kevin-fde-chronicle/kevin-theme.ts`
  - `packages/registry/src/components/kevin-fde-chronicle/kevin-data.ts`
  - `packages/registry/src/components/kevin-fde-chronicle/kevin-webgl.ts`
  - `packages/registry/src/components/kevin-fde-chronicle/KevinVectorFallback.tsx`
  - `packages/registry/src/components/kevin-fde-chronicle/styles.ts`
  - `packages/registry/src/components/kevin-fde-chronicle/index.tsx`
  - `apps/workbench/templates/v34/flagship-kevin-fde/contract.json`
- **严禁触碰黑名单**：严禁改动 `flagship-kevin-fde/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节）
1. **`manifest.ts`**：导出 `KEVIN_TOKENS_REQUIRED`（20 个 `--kf-*`）与 `kevinFdeChronicleManifest`：`id: '@kaiwu/kevin-fde-chronicle'`, `slug: 'kevin-fde-chronicle'`, `category: 'tactile-3d'`, `spatialTier: 'DOM_SYNCED_3D'`, `dependencies: ['react']`, `registryDependencies: ['@kaiwu/exact-glyph-reel']`, `controls: theme(['dark','light']), palette(['cobalt-gold','obsidian-cyan','warm-copper','midnight-indigo']), layout(['chronicle','matrix','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-kevin-styles', styleFilename: 'kevin.css', layered: true, htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'cobalt-gold', 'data-layout': 'chronicle' } }`。
2. **WebGL2 与 3D 探针硬指标**：单 Pass 全屏大三角形（`1 draw call / 1 tri`），3 个 3D EU（主工程场 `SCROLL_STAGE_3D` + Ω 冲压回弹曲面 `DOM_SYNCED_3D` + 八角管公差仪 `DOM_SYNCED_3D`）均声明 `renderBudgetTier: "shader_single_pass"`，同步写 `data-3d-projected-rect`（误差 `<= 1px`），隐藏停绘、释放零泄漏、`<20ms` 同步切换 `KevinVectorFallback` SVG 工程剖面与线框图。
3. **完整交互与双模**：
   - 顶栏含 `#kf-theme-toggle`（暗黑铸锻 ↔ 清爽工程白蓝纸浅色模式，双模正文对比度 `>= 5.0:1`）、4 套色板切换、3 布局 `button[data-layout-choice="chronicle"|"matrix"|"compact"]`（驱动 `[data-eu-id="eu_L1_kf_stage"]` WAAPI FLIP `duration: 460`）、`#kf-lab-trigger` 打开 Visual Lab / 履历弹窗；
   - 叙事直驱：`#kf-hero-title` 读 `kf.narrative.hero_title`，首屏摘要读 `kf.narrative.mission_summary`；
   - 5 个 `data-scroll-chapter` 章节：Hero 个人简介 → 5 大工程战报筛选 + `ExactGlyphReel` 指标（`4.7 min` / `58+` / `84%` / `148`）→ 编年履历与 4 项工程原则 → **双 Tab 交互式工程沙盒**（Tab 1 冲压回弹 3 预设 + 压边力/屈服强度/模具补偿角 3 滑块联动 3D Ω 曲面与公差结论；Tab 2 模具三层台账 4 防呆按钮 + 实时审计流水）→ 3D 工程装置与 3 维能力切换；
   - 常驻 `<dialog data-eu-id="eu_L1_kf_dialog" data-state={open ? 'open' : 'closed'}>`（Visual Lab + `#kf-gpu-toggle` + 完整履历导出 Markdown/JSON）带 Tab 焦点陷阱与 `Escape` 焦点归还；常驻 `<div data-eu-id="eu_L1_kf_toast">`。
   - **零外链注意**：联系方式中的 GitHub / 邮箱不要写 `https://` 字面量（采用无协议文本展示与本地剪贴板复制提示），0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`。
4. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "flagship-kevin-fde"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "web", "3d", "visual"]`, `primaryBranch: "NARRATIVE_SITE"`, `rootId: "eu_L0_kf_site"`；**精确 24 节点**、**20 `--kf-*` Token**、2 锁区（`eu_L2_kf_hero`, `eu_L2_kf_sandbox`）、**5 条可回放因果边**（战报筛选、沙盒 Tab 切换与防呆校验、Visual Lab 打开、模拟 GPU 失联、Escape 归还焦点）。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/flagship-kevin-fde/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 24 || tok !== 20) process.exit(1);"
```
通过后 `git commit -m "feat(flagship): upgrade flagship-kevin-fde to v36-dual (18/18 3D+Visual)"`，回报 `worker_done`。
