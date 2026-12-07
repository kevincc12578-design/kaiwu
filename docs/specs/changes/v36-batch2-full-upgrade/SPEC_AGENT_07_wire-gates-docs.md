# SPEC_AGENT_07 · 全仓注册表(27)、清单(8 dual)、守卫、门禁与文档统一接线（Wave 2）

## 1. 任务唯一目标
按照 `SPEC_00_MASTER_CONTRACT.md` 冻结契约，统一完成 Batch 2 全量升级的全局注册、模板清单、架构守卫、零特判正则、性能基准探针、Rebirth 门禁、单测、内置 Skill 与根目录 `README.md` 接线。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`（全文精读，特别是第 1.3、3.3、4 节精确常量与 SHA-256！）
  - 以下全部白名单文件的现行内容
- **独占白名单（仅允许修改以下 12 个文件）**：
  1. `packages/registry/src/runtime.ts`
  2. `packages/registry/tests/registry.test.ts`
  3. `apps/workbench/templates/v34/manifest.json`
  4. `scripts/check-architecture.ts`
  5. `scripts/template-agnostic.ts`
  6. `scripts/dual-export-probes.ts`
  7. `tests/v36-rebirth-flagships.ts`
  8. `tests/v36-rebirth-browser.ts`
  9. `tests/verify_v36_rebirth_gate.ts`
  10. `skills/kaiwu-workbench/SKILL.md`
  11. `skills/kaiwu-workbench/references/cli-and-rules.md`
  12. `README.md`
- **严禁触碰黑名单**：
  - 严禁修改任何 `packages/registry/src/components/*` 目录；
  - 严禁修改任何 `apps/workbench/templates/v34/*/contract.json` 或 `template.html` 或 `witness.json`；
  - 严禁修改 `apps/workbench/server/*`、`packages/compiler/*`、`packages/core-contracts/*`；
  - 严禁改变任何版本号标记（保持 `3.6.0-phase3`）。

## 3. 现状与精确代码锚点
- `packages/registry/src/runtime.ts`: 当前注册 23 枚组件、5 项 `SHELL_STYLE_BUNDLES`；
- `packages/registry/tests/registry.test.ts` L66–L90, L213–L216, L258, L277–L325: 断言 23 枚组件与 5 项壳层；
- `apps/workbench/templates/v34/manifest.json`: `v34-code-xr` / `v34-haven-admin` / `v34-refract-crm` 当前为 `legacy-html`、`passedRules: 8`、`totalRules: 8`、`witnessFile: null`；
- `scripts/check-architecture.ts`: 当前 18 项检查，缺少「32 模板 0 裸 `eu_L*_` 展示名」守卫；
- `scripts/template-agnostic.ts` L5–L6: 尚未包含 `code[-_]?xr|haven|refract` 与 `--(?:cx|hv|rf)-`；
- `scripts/dual-export-probes.ts` L49–L172: 当前只有 5 套 `flagshipProbes`；
- `tests/v36-rebirth-flagships.ts` / `tests/v36-rebirth-browser.ts` / `tests/verify_v36_rebirth_gate.ts`: 当前断言 23 枚组件与 5 套 `v36-dual`。

## 4. 精确接线契约（逐文件零省略）

1. **`packages/registry/src/runtime.ts`**：
   - 导入并注册 4 枚新组件：`@kaiwu/refractive-glass-dock`（`RefractiveGlassDock`, `refractiveGlassDockManifest`, `REFRACTIVE_GLASS_DOCK_CSS`, `useGlassSheen`, `SlidingSegmentedControl`, `OrbitProgressArc`）、`@kaiwu/code-xr-workspace`（`CodeXrWorkspace`, `codeXrWorkspaceManifest`, `CODE_XR_TOKENS_REQUIRED`, `CODE_XR_STYLES_CSS`）、`@kaiwu/haven-admin-workspace`（`HavenAdminWorkspace`, `havenAdminWorkspaceManifest`, `HAVEN_TOKENS_REQUIRED`, `HAVEN_STYLES_CSS`）、`@kaiwu/refract-crm-workspace`（`RefractCrmWorkspace`, `refractCrmWorkspaceManifest`, `REFRACT_TOKENS_REQUIRED`, `REFRACT_STYLES_CSS`）；
   - `export *` 导出 3 套的 `*-theme.js` 与 `*-data.js`；
   - `REGISTRY_MANIFESTS` 扩至 27 项，`COMPONENT_EXPORTS` 扩至 27 项，`SHELL_STYLE_BUNDLES` 扩至 8 项，全部组件命名重导出。
2. **`packages/registry/tests/registry.test.ts`**：
   - 将 `EXPECTED_IDS` 扩充至 27 项，更新长度断言 `23 → 27`；
   - 将 `SELF_CONTAINED_SHELL_IDS` 与 `SHELL_STYLE_BUNDLES` 断言扩充至 8 项，逐一断言新增 3 套的 `getShellStyleBundle`（`styleId`, `styleFilename`, `htmlLang`, `defaultHtmlAttrs` 与 `SPEC_00` 第 3.3 节 100% 一致）。
3. **`apps/workbench/templates/v34/manifest.json`**：
   - 保持 `count: 32` 与 `sortOrder: 1..32` 连续不变；
   - 更新这 3 项的元数据（保持 `witnessFile: null`，后续由管控 AGY 跑 `pnpm sign:manifest` 自动签发写回 `'witness.json'`）：
     - `v34-code-xr`: `format: "v36-dual"`, `passedRules: 12`, `totalRules: 12`, `euCount: 41`, `tokenCount: 20`
     - `v34-haven-admin`: `format: "v36-dual"`, `passedRules: 12`, `totalRules: 12`, `euCount: 41`, `tokenCount: 20`
     - `v34-refract-crm`: `format: "v36-dual"`, `passedRules: 12`, `totalRules: 12`, `euCount: 38`, `tokenCount: 20`
4. **`scripts/check-architecture.ts`**：
   - 导入 `findRawEuDisplayNameViolations` from `'../packages/core-contracts/src/index.js'`；
   - 新增 `async function checkTemplateEuDisplayNames()` 并加入底部检查数组：遍历全部 32 套模板的 `contract.json`，收集所有 `findRawEuDisplayNameViolations(graph)` 违规并断言 `violations.length === 0`，打印 `[PASS] All ${entries.length} templates use human-readable EU display names (0 raw eu_L* identifiers)`。
5. **`scripts/template-agnostic.ts`**：
   - 扩展 `compilerTemplateIdentifiers` 加入 `code[-_]?xr|haven|refract`；
   - 扩展 `engineTemplateIdentifiers` 加入 `code[-_]?xr|haven|refract` 与 `--(?:cx|hv|rf)-`。
6. **`scripts/dual-export-probes.ts`**：
   - 严格按 `SPEC_00` 第 3.3 节为 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 新增 3 组 `flagshipProbes`（均 `legacyFlip: false`）：
     - `v34-code-xr`: `reportFile: 'code-xr-dual-bench.json'`, `anchor: '#cx-greeting-title'`, `legacy: { anchor: '#workspace', interact: 点 .rail-toggle 折叠 }`, `interact`: 点击 `[data-eu-id="eu_L4_cx_route_team"]` 并等待 `[data-eu-id="eu_L4_cx_route_team"][aria-current="page"]` 可见响应, `flipSteps`: `['focus', 'compact', 'studio']` 切 `button[data-layout-choice=...]` on `[data-eu-id="eu_L1_cx_stage"]` (`attribute: 'data-layout'`, `stateScope: '[data-eu-id="eu_L1_cx_stage"]'`)；
     - `v34-haven-admin`: `reportFile: 'haven-dual-bench.json'`, `anchor: '#hv-stage-title'`, `legacy: { anchor: '.hv-rail', interact: 点 [data-route="orders"] }`, `interact`: 点击 `[data-eu-id="eu_L4_hv_route_orders"]` 并等待 `[data-eu-id="eu_L4_hv_route_orders"][aria-current="page"]`, `flipSteps`: `['focus', 'ops', 'bento']` on `[data-eu-id="eu_L1_hv_stage"]` (`attribute: 'data-layout'`, `stateScope: '[data-eu-id="eu_L1_hv_stage"]'`)；
     - `v34-refract-crm`: `reportFile: 'refract-dual-bench.json'`, `anchor: '#rf-stage-title'`, `legacy: { anchor: '.sidebar', interact: 点 [data-route="pipeline"] }`, `interact`: 点击 `[data-eu-id="eu_L4_rf_route_pipeline"]` 并等待 `[data-eu-id="eu_L4_rf_route_pipeline"][aria-current="page"]`, `flipSteps`: `['focus', 'compact', 'pipeline']` on `[data-eu-id="eu_L1_rf_stage"]` (`attribute: 'data-layout'`, `stateScope: '[data-eu-id="eu_L1_rf_stage"]'`)。
7. **`tests/v36-rebirth-flagships.ts`**：
   - 导出 `codeXrId = 'v34-code-xr'`, `havenId = 'v34-haven-admin'`, `refractId = 'v34-refract-crm'`、`batch2FlagshipIds = [codeXrId, havenId, refractId] as const`、`allFlagshipIds = [...flagshipIds, ...rebuiltFlagshipIds, ...batch2FlagshipIds] as const`（8 套）；
   - `ruleCounts` 增加 3 套均为 `12`；放宽 `checkFlagshipPair` 与 `checkPublishedWitnesses` 的 `id` 类型为 `FlagshipId`（支持全部新旗舰）。
8. **`tests/v36-rebirth-browser.ts`**：
   - 在 `themeSelectors` 增加：`[codeXrId]: '#cx-theme-toggle'`, `[havenId]: '#hv-theme-toggle'`, `[refractId]: '#rf-theme-toggle'`；
   - 在 `interactiveShot` 增加 3 套的弹窗打开分支（严格用 `SPEC_00` 第 3.3 节的触发器与 `dialog[data-eu-id="..."][open]`）；
   - 新增并导出 `checkCodeXrInteractions`、`checkHavenInteractions`、`checkRefractInteractions`：分别实测侧栏每个 `L4` 路由按钮点击切换激活态（含 `Code XR` 第 3 个 `eu_L4_cx_route_team` 等全部 8 个、`Haven` 全部 9 个、`Refract` 全部 9 个）、`measureFlagshipFlip` 布局重排、以及弹窗打开 + `checkEscapeFocus` 焦点陷阱与归还！
9. **`tests/verify_v36_rebirth_gate.ts`**：
   - `frozenTemplateSha256` 扩充至全部 8 套（逐字使用 `SPEC_00` 第 1.3 节的规范化 LF SHA-256！）；
   - `checkSemantics`：`dual.length` 从 `5` 更新为 `8`，同时校验全仓 32 套 `findRawEuDisplayNameViolations(graph).length === 0`；
   - `checkNarrative`：增加第 3 组用例 `[codeXrId, 'cx.narrative.greeting_title', 'cx.narrative.sprint_summary', 'Refractive studio brief', 'Sprint 24 closed ahead of forecast']`，实证 Batch 2 旗舰改契约实时驱动双轨生成内容变化；
   - 新增 `VG-RB-11`、`VG-RB-12`、`VG-RB-13`（或并入 gate 循环，确保总门禁数与最终 `passed === total` 自洽一致）完整检验 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 的双产物 Tier 2 验真、侧栏全 L4 交互、锁区漂移 422 拒收与已签发 Ed25519 Witness 验签；
   - `checkMcp`：组件数断言 `23 → 27`，`v36-dual` 模板数断言 `5 → 8`，并校验全部 `batch2FlagshipIds` 的注册壳层和 8/8 `project_inspect`；
   - `VG-RB-09` & `VG-RB-10` 自动遍历全部 8 套 `allFlagshipIds`（8 份同 `runId` benchmark 报告与 8 套五态实拍截图）。
10. **`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md` 与 `README.md`**：
    - 保持顶部版本标记 `<!-- kaiwu-version: 3.6.0-phase3 -->` 与 `4360`/`4361`/`kaiwu-mcp` 标记完整；
    - 同步更新活体组件总数为 **27 枚**（补齐 `@kaiwu/edith-swarm-monitor`、`@kaiwu/quadrupole-field-stage`、`@kaiwu/kinetic-loaders-gallery`、`@kaiwu/refractive-glass-dock`、`@kaiwu/code-xr-workspace`、`@kaiwu/haven-admin-workspace`、`@kaiwu/refract-crm-workspace`）、`v36-dual` 双轨旗舰矩阵为 **8 套**（原 5 + Batch 2 三套折光玻璃旗舰）、架构守卫为 **19 项**（含 32 模板 0 裸 ID 展示名）。

## 5. 逐步施工步骤
1. 按第 4 节逐一修改 12 个白名单文件；
2. 特别注意：因为本分支与 Worker 4/5/6 同波并发，当前分支里尚不存在 `code-xr-workspace/`、`haven-admin-workspace/`、`refract-crm-workspace/` 目录，所以**不要在本分支跑 `pnpm typecheck`**（会因尚未合入 4/5/6 而报缺模块）；只需核对 JSON 合法性、正则与语法零低级错误！

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改版本号 `3.6.0-phase3`；
- 严禁把任何 `witnessFile` 提前写成 `'witness.json'`（必须保留 `null` 让管控 AGY 跑 `pnpm sign:manifest` 真实签发）；
- 严禁修改任何 `template.html` 或 `contract.json`；免跑全量构建与重门禁。

## 7. 秒级自检指令
```powershell
node -e "const m = JSON.parse(require('fs').readFileSync('apps/workbench/templates/v34/manifest.json','utf8')); const dual = m.templates.filter(t => t.format === 'v36-dual'); console.log({ total: m.templates.length, countField: m.count, dualCount: dual.length, dualIds: dual.map(t => t.projectId) }); if (m.templates.length !== 32 || m.count !== 32 || dual.length !== 8) process.exit(1);"
```

## 8. 极简完工回执格式
完工后在当前子分支将 12 个白名单文件 `git add` & `git commit -m "chore(batch2): wire 27 registry components, 8 v36-dual flagships, gates and docs"`，确认 `git status --short` 干净，向管控 AGY 发 `worker_done`（3~5 行：分支名、commit SHA、12 个文件更新确认与 manifest JSON 自检结果）。
