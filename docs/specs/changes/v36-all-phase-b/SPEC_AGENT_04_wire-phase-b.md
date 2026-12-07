# SPEC_AGENT_04 · Phase B 全仓注册(43)、清单(24)、探针、门禁与文档统一接线

## 1. 任务唯一目标
按 `SPEC_00_MASTER_CONTRACT.md` 冻结表，完成 Phase B 全部 9 套新 `v36-dual` 旗舰的全局注册表（`34 → 43` 组件、`15 → 24` 壳层）、模板清单（`manifest.json` 24 套 `v36-dual`）、零特判正则、`bench:dual` 探针、Rebirth 门禁元数据、单测、内置 Skill 与 `README.md` 接线。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`docs/specs/changes/v36-all-phase-b/SPEC_00_MASTER_CONTRACT.md`（逐字核对第 1.2 & 2 节全部符号、选择器与 SHA-256！）
- **独占白名单（仅允许修改以下 11 个文件）**：
  1. `packages/registry/src/runtime.ts`
  2. `packages/registry/tests/registry.test.ts`
  3. `apps/workbench/templates/v34/manifest.json`
  4. `scripts/dual-export-probes.ts`
  5. `scripts/template-agnostic.ts`
  6. `tests/v36-rebirth-flagships.ts`
  7. `tests/v36-rebirth-browser.ts`
  8. `tests/verify_v36_rebirth_gate.ts`
  9. `skills/kaiwu-workbench/SKILL.md`
  10. `skills/kaiwu-workbench/references/cli-and-rules.md`
  11. `README.md`
- **严禁触碰黑名单**：严禁改动任何 `components/*`、`contract.json`、`template.html`、`apps/workbench/server/*`、版本号 `3.6.0-phase3`。

## 3. 精确接线契约（逐项零省略）
1. **`packages/registry/src/runtime.ts` & `packages/registry/tests/registry.test.ts`**：
   - 导入注册全部 9 枚 Phase B 新壳层组件（逐字对齐 `SPEC_00` 第 2 节符号名），`REGISTRY_MANIFESTS` 扩至 **43**、`COMPONENT_EXPORTS` 扩至 **43**、`SHELL_STYLE_BUNDLES` 扩至 **24**、`SELF_CONTAINED_SHELL_IDS.size` 变为 **24**；重导出 9 套 `*-theme.js`、`*-data.js`、`*_TOKENS_REQUIRED`、`*_STYLES_CSS` 与组件；
   - `registry.test.ts`：`EXPECTED_IDS` 扩至 **43**、壳层断言扩至 **24**（`tactile-3d` 保持 10、`DOM_SYNCED_3D` 保持 6），SSR 遍历测试超时调为 `35_000` 防 Vitest 超时。
2. **`apps/workbench/templates/v34/manifest.json`**：
   - 保持 `count: 32`、`sortOrder: 1..32` 不变；将 Phase B 9 套全部更新为 `format: "v36-dual"`, `witnessFile: null`, `primaryBranch: "APP_WORKBENCH"`, `passedRules: 12`, `totalRules: 12`, `tokenCount: 20`，`euCount` 严格按 `SPEC_00` 第 2 节填写（`linear: 24, screen-studio: 24, family-fluid: 24, poolsuite: 22, axiom: 20, resend: 20, raycast: 20, nothing: 22, rauno: 20`）。
3. **`scripts/template-agnostic.ts`**：
   - 扩展 `compilerTemplateIdentifiers` 与 `engineTemplateIdentifiers`，追加 `linear[-_]?issue|screen[-_]?studio|family[-_]?wallet|poolsuite|axiom[-_]?telemetry|resend[-_]?dev|raycast[-_]?command|nothing[-_]?dot|rauno[-_]?craft` 与 `--(?:ln|ss|fm|ps|ax|rs|ry|nd|rn)-`。
4. **`scripts/dual-export-probes.ts`**：
   - 严格按 `SPEC_00` 第 2 节为全部 9 套新增 `flagshipProbes`（每套含 `reportFile`, `anchor`, `legacyFlip: false`, 弹窗点击触发的 `interact` 与 2 步 `flipSteps` on `[data-eu-id="eu_L1_<xx>_stage"]` `attribute: 'data-layout'`）。
5. **`tests/v36-rebirth-flagships.ts` / `tests/v36-rebirth-browser.ts` / `tests/verify_v36_rebirth_gate.ts`**：
   - `v36-rebirth-flagships.ts`：新增 `phaseBFlagshipIds`（9 套），`allFlagshipIds` 扩至 **24** 套，`ruleCounts` 补齐 9 套均为 `12`；
   - `v36-rebirth-browser.ts`：补齐 9 套 `themeSelectors` 与 `interactiveShot`（点击弹窗触发器并等待 `dialog[data-eu-id="eu_L1_<xx>_dialog"][open]`）；
   - `verify_v36_rebirth_gate.ts`：`frozenTemplateSha256` 扩充至全部 **24 套**（逐字使用 `SPEC_00` 第 1.2 节 LF SHA-256），`checkSemantics` 更新 `dual.length === 24`，`checkMcp` 更新组件数 `34 → 43` 与 `v36-dual` 模板数 `15 → 24`。
6. **`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md` 与 `README.md`**：
   - 保持版本号 `3.6.0-phase3` 不变，更新组件总数 `34 → 43`、`v36-dual` 旗舰数 `15 → 24`。

## 4. 秒级自检与完工提交（同波并发，勿在本分支跑 `pnpm typecheck`！）
```powershell
node -e "const m = JSON.parse(require('fs').readFileSync('apps/workbench/templates/v34/manifest.json','utf8')); const dual = m.templates.filter(t => t.format === 'v36-dual'); console.log({ total: m.templates.length, count: m.count, dualCount: dual.length }); if (m.templates.length !== 32 || m.count !== 32 || dual.length !== 24) process.exit(1);"
```
通过后 `git commit -m "chore(phase-b): wire 43 registry components, 24 v36-dual flagships, probes and docs"`，向管控 AGY 回报 `worker_done`。
