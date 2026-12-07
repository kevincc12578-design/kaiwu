# SPEC_AGENT_04 · `flagship-kinetix-studio` 升格 `v36-dual`（Wave 1 · 12/12 暗金光学算力中枢）

## 1. 任务唯一目标
将原创旗舰 `flagship-kinetix-studio`（Kinetix 暗金光学 AI 算力中枢）重做为 **12/12 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. 在 `packages/registry/src/components/kinetix-compute-studio/` 打造 `@kaiwu/kinetix-compute-studio`（导出 `KinetixComputeStudio`），复用 `@kaiwu/refractive-glass-dock`（6 大算力路由全部独立 `L4` EU 节点 + `useGlassSheen` 指针琥珀光泽 + `SlidingSegmentedControl` + `OrbitProgressArc`）与 `@kaiwu/exact-glyph-reel`，还原暗金精密仪表面板并补齐浅色实验室双模、3 色板与 3 布局 WAAPI FLIP；
2. 将 `apps/workbench/templates/v34/flagship-kinetix-studio/contract.json` 重写为 **24 节点、20 `--kx-*` Token、5 条可回放因果边、2 锁区** 的 `3.6.0` 全语义契约；
3. 严守 `apps/workbench/templates/v34/flagship-kinetix-studio/template.html` **零字节不动**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/templates/v34/flagship-kinetix-studio/template.html`（只读！）
  - `packages/registry/src/components/refract-crm-workspace/{manifest.ts,index.tsx,styles.ts}`
- **独占白名单**：
  - `packages/registry/src/components/kinetix-compute-studio/manifest.ts`
  - `packages/registry/src/components/kinetix-compute-studio/kinetix-theme.ts`
  - `packages/registry/src/components/kinetix-compute-studio/kinetix-data.ts`
  - `packages/registry/src/components/kinetix-compute-studio/styles.ts`
  - `packages/registry/src/components/kinetix-compute-studio/index.tsx`
  - `apps/workbench/templates/v34/flagship-kinetix-studio/contract.json`
- **严禁触碰黑名单**：严禁改动 `flagship-kinetix-studio/template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（严格对齐 `SPEC_00` 第 2 节）
1. **`manifest.ts`**：导出 `KINETIX_TOKENS_REQUIRED`（20 个 `--kx-*`）与 `kinetixComputeStudioManifest`：`id: '@kaiwu/kinetix-compute-studio'`, `slug: 'kinetix-compute-studio'`, `category: 'shell-patterns'`, `spatialTier: '2D'`, `dependencies: ['react']`, `registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel']`, `controls: theme(['dark','light']), palette(['obsidian-amber','jade-cryo','ceramic-gold']), layout(['telemetry','focus','compact'])`, `shellMeta: { selfContained: true, styleId: 'kaiwu-kinetix-styles', styleFilename: 'kinetix.css', layered: true, htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' }, defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'obsidian-amber', 'data-layout': 'telemetry' } }`。
2. **左侧暗金精密控制导轨与 6 路由独立 L4**：
   - 使用 `<RefractiveGlassDock>`（`mode="collapsible-sidebar"`），2 个 `L3` 导航组（算力监测组：`telemetry` 算力总览 / `pipelines` 流水线编排 / `latency` 延迟分析；集群治理组：`nodes` 集群节点 / `logs` 审计日志 / `policy` 配额策略），6 枚路由均独立 `L4`（`eu_L4_kx_route_telemetry`..`eu_L4_kx_route_policy`），冒泡不拦截。
3. **主舞台与核心仪表面板（1440×900 顶栏 `<= 68px`，文档总高 `<= 1160px`）**：
   - 顶栏：`#kx-studio-title`（读 `kx.narrative.studio_title`）、副标题（读 `kx.narrative.cluster_summary`）、`#kx-theme-toggle`、3 色板、3 布局 `button[data-layout-choice="telemetry"|"focus"|"compact"]`（驱动 `[data-eu-id="eu_L1_kx_stage"]` WAAPI FLIP `duration: 460`）、`#kx-cmd-trigger`（命令盘 & 下发压测）；
   - 默认 `telemetry` 视图：全网 Token 吞吐量主卡（锁区 `eu_L3_kx_throughput_card`：3 档负载分段胶囊 + 4 算力节点交互拓扑 `Ingress / 张江 H200 / 前海 H100 / 东京 L40S` + `ExactGlyphReel`）+ 缓存与显存卡（`OrbitProgressArc` 刻度表盘 + 3 加速开关 `Speculative Decode / FP8 KV Cache / Prefix Sharing`）+ 推理健康 KPI 阵列 + 延迟频谱卡（`1H/24H/7D` 切换 + CSV 导出）+ 推理压测队列卡（并发配额滑块与压测任务状态）；其余 5 路由切换呈现真实交互视图；
   - 常驻 `<dialog data-eu-id="eu_L1_kx_dialog" data-state={open ? 'open' : 'closed'}>`（命令盘 / 下发压测配置表单 / 节点详情，Tab 焦点陷阱 + `Escape` 焦点归还）；常驻 `<div data-eu-id="eu_L1_kx_toast">`。
4. **`contract.json`**：`schemaVersion: "3.6.0"`, `projectId: "flagship-kinetix-studio"`, `revision: "v36-0001"`, `activeDomains: ["uiux", "visual"]`, `primaryBranch: "APP_WORKBENCH"`, `rootId: "eu_L0_kx_workspace"`；**精确 24 节点**（全部使用 `STANDARD_SEMANTIC_NODE_KINDS`，彻底淘汰旧 `product/territory/region/component/feature/atom`）、**20 `--kx-*` Token**、2 锁区（`eu_L2_kx_route_dock`, `eu_L3_kx_throughput_card` 无 `position: fixed`）、**5 条可回放因果边**（侧栏折叠、负载档位切换、加速开关切换、切 `nodes` 路由、命令盘打开与 Escape 归还焦点）。

## 4. 秒级自检与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/flagship-kinetix-studio/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log({ eu: c.nodes.length, tok, score: h.score, ok: h.ok, rawNames: findRawEuDisplayNameViolations(c).length, issues: h.issues }); if (!h.ok || h.score !== 100 || c.nodes.length !== 24 || tok !== 20) process.exit(1);"
```
通过后 `git commit -m "feat(flagship): upgrade flagship-kinetix-studio to v36-dual (12/12)"`，回报 `worker_done`。
