# SPEC_AGENT_04 · 全仓 32/32 `v36-dual` 满贯接线（51 组件 / 32 壳层 / 探针 / 门禁 / Skill / README）

## 1. 任务唯一目标
按 `SPEC_00_MASTER_CONTRACT.md` 冻结表，完成全仓终极收官接线：将注册表扩至 **51 枚活体组件 / 32 枚自包含壳层**、`manifest.json` 达成 **32 / 32 套 100% `v36-dual`（0 套 `legacy-html` 残留！）**、补齐最后 8 套探针/正则/SHA-256 门禁，并同步更新内置 `skills/kaiwu-workbench/*` 与根目录 `README.md`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`docs/specs/changes/v36-all-phase-c/SPEC_00_MASTER_CONTRACT.md`（逐字核对第 1.2 & 2 节全部符号、选择器与 8 个 LF SHA-256！）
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
   - 注册全部 8 枚 Phase C 新壳层组件（严格对齐 `SPEC_00` 第 2 节精确符号名），`REGISTRY_MANIFESTS` 扩至 **51**、`COMPONENT_EXPORTS` 扩至 **51**、`SHELL_STYLE_BUNDLES` 扩至 **32**、`SELF_CONTAINED_SHELL_IDS.size` 变为 **32**；重导出 8 套 `*-theme.js`、`*-data.js`、`*_TOKENS_REQUIRED`、`*_STYLES_CSS` 与组件；
   - `registry.test.ts`：`EXPECTED_IDS` 扩至 **51**、壳层断言扩至 **32**（`tactile-3d` 保持 10、`DOM_SYNCED_3D` 保持 6），SSR 遍历测试超时调为 `45_000`。
2. **`apps/workbench/templates/v34/manifest.json`**：
   - 保持 `count: 32`、`sortOrder: 1..32` 与 `v34-defined-aurora` 在第 1 位；
   - 将最后 8 套全部更新为 `format: "v36-dual"`, `witnessFile: null`（留给 `qa-v36-all-phase-c` 签写），`tokenCount: 20`，精确规则数与 `euCount` 按 `SPEC_00` 第 2 节：
     - `v34-amie-collab`: `APP_WORKBENCH`, `12/12`, `euCount: 22`
     - `v34-weeksync-paper`: `APP_WORKBENCH`, `12/12`, `euCount: 22`
     - `v34-daylight-eink`: `APP_WORKBENCH`, `12/12`, `euCount: 22`
     - `v34-knob-hardware`: `NARRATIVE_SITE`, `14/14`, `euCount: 18`
     - `v34-nogood-brutal`: `NARRATIVE_SITE`, `14/14`, `euCount: 18`
     - `fluxbeam-kinetix`: `APP_WORKBENCH`, `12/12`, `euCount: 20`
     - `v34-data-charts-12`: `NARRATIVE_SITE`, `14/14`, `euCount: 18`
     - `v34-live-activities`: `NARRATIVE_SITE`, `14/14`, `euCount: 18`
3. **`scripts/template-agnostic.ts`**：
   - 追加 `amie[-_]?collab|weeksync[-_]?paper|daylight[-_]?eink|knob[-_]?hardware|nogood[-_]?brutal|fluxbeam[-_]?kinetix|data[-_]?charts|live[-_]?activities` 与 `--(?:am|ws|dl|kb|ng|fb|dc|la)-`。
4. **`scripts/dual-export-probes.ts`**：
   - 严格按 `SPEC_00` 第 2 节为最后 8 套新增 `flagshipProbes`（全部 32/32 覆盖！每套含 `reportFile`, `anchor`, `legacyFlip: false`, 弹窗触发 `interact` 与 2 步 `flipSteps` on `[data-eu-id="eu_L1_<xx>_stage"]` `attribute: 'data-layout'`）。
5. **`tests/v36-rebirth-flagships.ts` / `tests/v36-rebirth-browser.ts` / `tests/verify_v36_rebirth_gate.ts`**：
   - `v36-rebirth-flagships.ts`：新增 `phaseCFlagshipIds`（8 套），`allFlagshipIds` 扩至 **32** 套（全仓满贯！），`ruleCounts` 补齐 8 套精确规则数（`12/12/12/14/14/12/14/14`）；
   - `v36-rebirth-browser.ts`：补齐最后 8 套 `themeSelectors` 与 `interactiveShot`；
   - `verify_v36_rebirth_gate.ts`：`frozenTemplateSha256` 扩充至全部 **32 套**（逐字使用 `SPEC_00` 第 1.2 节 64 位 LF SHA-256），`checkSemantics` 更新 `dual.length === 32`，`checkMcp` 更新组件数 `43 → 51` 与 `v36-dual` 模板数 `24 → 32`！
6. **`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md` 与 `README.md`**：
   - 保持 `3.6.0-phase3` 版本标记与 `4360`/`4361`/`kaiwu-mcp` 标记；全面更新为 **32 / 32 套全仓 `v36-dual` 双轨全语义旗舰（零 `HTML-only` 残留）** 与 **51 枚活体组件库**（在 `cli-and-rules.md` 完整列出全部 51 枚组件 ID）。

## 4. 轻量自检（同波并发，勿在本分支跑 `pnpm typecheck`！）与完工提交
```powershell
node -e "const m = JSON.parse(require('fs').readFileSync('apps/workbench/templates/v34/manifest.json','utf8')); const dual = m.templates.filter(t => t.format === 'v36-dual'); const legacy = m.templates.filter(t => t.format === 'legacy-html'); console.log({ total: m.templates.length, count: m.count, dualCount: dual.length, legacyCount: legacy.length }); if (m.templates.length !== 32 || m.count !== 32 || dual.length !== 32 || legacy.length !== 0) process.exit(1);"
```
通过后 `git commit -m "chore(phase-c): wire 51 registry components and full 32/32 v36-dual flagship matrix"`，向 Master 回报 `worker_done`。
