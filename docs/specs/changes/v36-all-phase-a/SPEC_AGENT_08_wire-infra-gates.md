# SPEC_AGENT_08 · Phase A 注册表(34)、清单(15)、32/32 基础设施升级与门禁文档接线（Wave 2）

## 1. 任务唯一目标
1. 完成 32/32 全量升格必备的 **4 项基础设施升级**（`mcp.test.ts` fixture 解耦、`sign-manifest-witnesses.ts` `--project` 增量签发、`benchmark-dual-export.ts` 每 8 套分批重启 Browser 防 OOM、`v36-gate-entrypoints.ts` Aurora 规则数 `15→18`）；
2. 完成 Phase A 全部 **7 套新 `v36-dual` 旗舰**的全局注册表（`27 → 34` 组件、`8 → 15` 壳层）、模板清单（`manifest.json` 15 套 `v36-dual`）、零特判正则、`bench:dual` 探针、Rebirth 门禁、单测、内置 Skill 与 `README.md` 接线。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`（逐字核对第 1.2 & 2 节全部常量、SHA-256 与选择器！）
- **独占白名单（仅允许修改以下 15 个文件）**：
  1. `packages/registry/src/runtime.ts`
  2. `packages/registry/tests/registry.test.ts`
  3. `packages/mcp-server/tests/mcp.test.ts`
  4. `apps/workbench/templates/v34/manifest.json`
  5. `scripts/sign-manifest-witnesses.ts`
  6. `scripts/benchmark-dual-export.ts`
  7. `scripts/dual-export-probes.ts`
  8. `scripts/template-agnostic.ts`
  9. `tests/v36-gate-entrypoints.ts`
  10. `tests/v36-rebirth-flagships.ts`
  11. `tests/v36-rebirth-browser.ts`
  12. `tests/verify_v36_rebirth_gate.ts`
  13. `skills/kaiwu-workbench/SKILL.md`
  14. `skills/kaiwu-workbench/references/cli-and-rules.md`
  15. `README.md`
- **严禁触碰黑名单**：严禁修改任何 `components/*`、`templates/*/contract.json`、`templates/*/template.html`、`apps/workbench/server/*`、版本号 `3.6.0-phase3`。

## 3. 精确接线契约（逐项零省略）

1. **`packages/mcp-server/tests/mcp.test.ts`（L392–411 解耦 `legacy-html` 样本）**：
   - 将 `'preserves the authored legacy HTML when applying a scoped style'` 测试改造为在临时 `scratch` 目录创建 1 条目的合成 `legacy-html` 模板 fixture（含 `manifest.json`、`contract.json`、`template.html`，不依赖真实仓内任何 `v34-*` 模板），将其路径传入 `templatesRoot`，验证 `format: 'legacy-html'`、`@scope` 样式注入与 `single-file-html` 保留原 HTML，彻底解耦对真实 32 套模板的依赖！
2. **`scripts/sign-manifest-witnesses.ts`（新增可选 `--project` 增量签发）**：
   - 解析 CLI 参数 `--project <id1,id2,...>`（使用 `node:util` `parseArgs`）；
   - 未传 `--project` 时保持全量签发全部 `format === 'v36-dual'` 模板；
   - 传入 `--project` 时按逗号拆分并校验每个 ID 存在且为 `v36-dual`，仅对指定子集执行双产物构建 + Tier 2 签发 + 写入各自 `witness.json` 并更新 `manifest.json` 中对应项的 `witnessFile = 'witness.json'`。
3. **`scripts/benchmark-dual-export.ts`（防 SwiftShader GPU OOM 分批重启 Browser）**：
   - 保持整次运行生成唯一共享的 `benchmarkRunId`（满足 `VG-RB-09` `runIds.size === 1`）；
   - 每完成 8 套模板后，主动关闭当前 `browser` 并重新 `chromium.launch(...)` 启动干净实例，防止 15~32 套累计 288 个 Context 导致 SwiftShader 内存耗尽。
4. **`tests/v36-gate-entrypoints.ts` L155**：
   - 将 `['v34-defined-aurora', 'flagship_strict_v36', 15]` 更新为 `['v34-defined-aurora', 'flagship_strict_v36', 18]`。
5. **`packages/registry/src/runtime.ts` & `packages/registry/tests/registry.test.ts`**：
   - 注册全部 7 枚 Phase A 新壳层组件（按 `SPEC_00` 第 2 节精确符号名），`REGISTRY_MANIFESTS` 扩至 **34**，`COMPONENT_EXPORTS` 扩至 **34**，`SHELL_STYLE_BUNDLES` 扩至 **15**，`SELF_CONTAINED_SHELL_IDS.size` 变为 **15**；重导出 7 套 `*-theme.js`、`*-data.js`、`*_TOKENS_REQUIRED`、`*_STYLES_CSS` 与组件；
   - `registry.test.ts`：`EXPECTED_IDS` 扩至 **34**、壳层断言扩至 **15**、`tactile-3d` 扩至 **10**（原 7 + Aurora/Kevin/Aether）、`DOM_SYNCED_3D` 扩至 **6**（原 3 + Aurora/Kevin/Aether），并为全量 `REGISTRY_MANIFESTS × 3 presets` 的 SSR 遍历测试显式传超时 `25_000`！
6. **`apps/workbench/templates/v34/manifest.json`**：
   - 保持 `count: 32`、`sortOrder: 1..32` 与 `v34-defined-aurora` 在第 1 位（`tier: "chief_flagship"`）；
   - 将 Phase A 7 套更新为 `format: "v36-dual"`、`witnessFile: null`（留给管控 AGY 跑 `sign:manifest` 签写），精确填写规则数与计数：
     - `v34-defined-aurora`: `primaryBranch: "NARRATIVE_SITE"`, `passedRules: 18`, `totalRules: 18`, `euCount: 24`, `tokenCount: 20`
     - `flagship-kevin-fde`: `primaryBranch: "NARRATIVE_SITE"`, `passedRules: 18`, `totalRules: 18`, `euCount: 24`, `tokenCount: 20`
     - `flagship-atelier-os`: `primaryBranch: "APP_WORKBENCH"`, `passedRules: 12`, `totalRules: 12`, `euCount: 22`, `tokenCount: 20`
     - `flagship-kinetix-studio`: `primaryBranch: "APP_WORKBENCH"`, `passedRules: 12`, `totalRules: 12`, `euCount: 24`, `tokenCount: 20`
     - `flagship-spatial-editorial`: `primaryBranch: "NARRATIVE_SITE"`, `passedRules: 18`, `totalRules: 18`, `euCount: 24`, `tokenCount: 20`
     - `flagship-scrolltide-3d`: `primaryBranch: "NARRATIVE_SITE"`, `passedRules: 14`, `totalRules: 14`, `euCount: 18`, `tokenCount: 20`
     - `v34-ui-moments-36`: `primaryBranch: "NARRATIVE_SITE"`, `passedRules: 14`, `totalRules: 14`, `euCount: 18`, `tokenCount: 20`
7. **`scripts/template-agnostic.ts`**：
   - 同步扩展 `compilerTemplateIdentifiers` 与 `engineTemplateIdentifiers`，追加 `defined[-_]?aurora|kevin[-_]?fde|atelier[-_]?os|kinetix[-_]?compute|aether[-_]?spatial|scrolltide|ui[-_]?moments` 与 `--(?:df|kf|at|kx|ae|st|um)-`。
8. **`scripts/dual-export-probes.ts`**：
   - 严格按 `SPEC_00` 第 2 节为全部 7 套新增 `flagshipProbes`（每套均含 `reportFile`, `anchor`, `legacyFlip: false`, 对应有效 `interact` 与 2~3 步 `flipSteps` on `[data-eu-id="eu_L1_<xx>_stage"]` `attribute: 'data-layout'`）。
9. **`tests/v36-rebirth-flagships.ts` / `tests/v36-rebirth-browser.ts` / `tests/verify_v36_rebirth_gate.ts`**：
   - `v36-rebirth-flagships.ts`：新增 `phaseAFlagshipIds`（7 套），`allFlagshipIds` 扩至 **15** 套，`ruleCounts` 补齐 7 套精确规则数（`18/18/12/12/18/14/14`）；
   - `v36-rebirth-browser.ts`：补齐 7 套 `themeSelectors` 与 `interactiveShot`（打开对应弹窗并等待 `open`），新增并导出 `checkPhaseAInteraction(id, ...)` 验证 7 套真实交互（含 Atelier/Kinetix 6 路由点击、Aurora/Kevin/Aether GPU 降级与 FLIP、Scrolltide/UiMoments 交互 + 弹窗焦点陷阱与 Escape 归还）；
   - `verify_v36_rebirth_gate.ts`：
     - `frozenTemplateSha256` 扩充至全部 **15 套**（逐字用 `SPEC_00` 第 1.2 节 LF SHA-256）；
     - `checkSemantics`：`dual.length === 15`，校验 32 套 0 裸名 & 0 层级违规 & 15 套 100/100；
     - `checkNarrative`：追加验证 `v34-defined-aurora`（`df.narrative.hero_title` + `df.narrative.thesis_summary`）叙事直驱；
     - `checkMcp`：组件数 `27 → 34`，`v36-dual` 模板数 `8 → 15`，校验 15/15 `project_inspect` 均为 `100/100` + Tier 2 离线验签通过；
     - 为 Phase A 新增 7 套旗舰增加双产物 Tier 2 验真 + 交互 + 锁区漂移 422 拒收 + Witness 验签门禁（确保门禁计数与退出判定完全自洽！）。
10. **`skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md` 与 `README.md`**：
    - 保持版本号 `3.6.0-phase3` 不变，更新组件数 `27 → 34`、`v36-dual` 旗舰数 `8 → 15`（注明首席旗舰 `v34-defined-aurora` 等全部 15 套旗舰均已升格 `v36-dual`）。

## 4. 秒级自检与完工提交
（注意本分支与 5/6/7 同波并发，勿在本分支跑 `pnpm typecheck`，只需验证 manifest JSON 与静态语法！）
```powershell
node -e "const m = JSON.parse(require('fs').readFileSync('apps/workbench/templates/v34/manifest.json','utf8')); const dual = m.templates.filter(t => t.format === 'v36-dual'); console.log({ total: m.templates.length, count: m.count, dualCount: dual.length }); if (m.templates.length !== 32 || m.count !== 32 || dual.length !== 15) process.exit(1);"
```
通过后 `git commit -m "chore(phase-a): wire 34 registry components, 15 v36-dual flagships, infra upgrades and docs"`，回报 `worker_done`。
