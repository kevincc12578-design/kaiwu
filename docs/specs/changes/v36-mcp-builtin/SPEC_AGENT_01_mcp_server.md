# SPEC_AGENT_01_mcp_server — 升级 `@kaiwu/mcp-server` 为 10 工具全功能 v3.6 MCP 引擎

> **施工分支**：`mcp-01-server-tools`（并发两路之一）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-mcp-builtin/SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务目标与背景

将 `packages/mcp-server` 全面升级到 `3.6.0-phase2`，保留原 6 个工具 100% 向后兼容的同时，扩充为完整的 **10 个标准化 v3.6 MCP 工具**，补齐 32 套单源模板清单、项目巡检、作用域 CSS 补丁 + 锁区几何漂移检测 + 熔断器、5 态截图采集 + 视觉审图签收（Tier 0 重裁）以及离线 Ed25519 Witness 验签。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：`packages/mcp-server/**`
- **绝对禁止触碰**：`skills/**`、`scripts/**`、`tests/**`、`apps/**`、其他 `packages/**`、根 `package.json`、`pnpm-lock.yaml`、任何只读旧仓。

## 3. 详细技术规格（零省略）

### 3.1 `packages/mcp-server/package.json`
- 更新 `"version": "3.6.0-phase2"`；
- 检查依赖：如需内联字体处理 `legacy-html` 模板离线导出，可新增 `"@kaiwu/fonts": "workspace:*"`（若仅在 `v36-dual` 经 `@kaiwu/compiler` 导出且 `legacy-html` 只需去除桥接占位符/内联字体，注意 `packages/fonts` 已在 workspace 中，尽量检查是否需要额外依赖；若不想改动 `pnpm-lock.yaml`，注意在 workspace 内引用已有依赖或用 `@kaiwu/compiler` — 如果新增 `@kaiwu/fonts` 依赖记得报告总管跑一次 `pnpm install --offline`）。优先检查：其实 `@kaiwu/compiler` 已经依赖 `@kaiwu/fonts`，但为 TypeScript 严格导入规范，如果 `mcp-server` 直接 import `@kaiwu/fonts`，需在 `packages/mcp-server/package.json` 声明 `"@kaiwu/fonts": "workspace:*"`，总管集成时会执行 `pnpm install --offline` 链接。

### 3.2 模板单源与作用域 CSS 模块（新建 `packages/mcp-server/src/templates-support.ts` 与 `scoped-patch.ts`，保持单文件清晰 ≤450L）

1. **`packages/mcp-server/src/templates-support.ts`**（零硬编码模板名，直接读取单源 `manifest.json`）：
   - `resolveTemplatesRoot(override?: string): string`：优先级 `override` -> `process.env.KAIWU_TEMPLATES_ROOT` -> `path.resolve(mcpServerSrcDir, '../../../apps/workbench/templates/v34')`；
   - 使用 Zod Schema 校验读取 `manifest.json`（与 `apps/workbench/server/v34-templates.ts` 保持字段完全一致：`projectId`, `sourceCase`, `title`, `group`, `tier`, `sortOrder`, `format`, `primaryBranch`, `recipeId`, `admission`, `passedRules`, `totalRules`, `euCount`, `tokenCount`, `witnessFile`）；
   - 若指定的 `templatesRoot` 不存在（例如外部调用方独立沙箱中未传模板目录），`listTemplates()` 安全返回空数组而不是崩溃（但当存在 `manifest.json` 时严格校验）；
   - 提供 `loadTemplateContract(projectId, templatesRoot)`、`readTemplateContentDigest(entry, templatesRoot)`、`renderLegacyTemplateStandalone(projectId, revision, templatesRoot)`（移除 `<!-- KAIWU_V35_BRIDGE_SCRIPT -->` 与 `<!-- KAIWU_FONTS_ANCHOR -->` 或保留字体内联，确保 0 外链）、以及 `readTemplateWitnessBundle(entry, templatesRoot)`（读取同目录 `witness.json`）。

2. **`packages/mcp-server/src/scoped-patch.ts`**（复用 `@kaiwu/kernel` 的 `evaluateLockedGeometryDrift`、`createPatchCircuitBreaker`、`recordPatchVerificationAttempt`）：
   - 实现与 `apps/workbench/server/dual-project-runner.ts` 等价的 `.scoped-css` 内容寻址读写（通过 `contract.atoms.evidence['kaiwu-workbench-scoped-css']` 强绑定摘要，避免循环依赖 `apps/workbench`！）；
   - 实现 `createMcpPatchCircuit()`：按 `projectId` + `base.revision` 维护 3 轮最大次数 / 2 轮同签名熔断状态；
   - 实现 `renderDualStandaloneForMcp(contract, scopedPatchCss?, options?)`：通过 `@kaiwu/compiler` 的 `buildSingleFileHtml` 以 `revision: computeVisualContractHash(contract)` & `assumptions: []` 编译（确保与 `dual-project-runner.ts` 字节 100% 对齐，Tier 0 重裁不漂移 `artifactHash`！）。

### 3.3 升级 `packages/mcp-server/src/runtime.ts` 与 `server.ts`

1. **导出精确常量**：
   ```ts
   export const KAIWU_MCP_TOOL_NAMES = [
     'kaiwu_artifact_export',
     'kaiwu_assumptions_manage',
     'kaiwu_contract_lift',
     'kaiwu_contract_patch',
     'kaiwu_project_inspect',
     'kaiwu_registry_search',
     'kaiwu_templates_list',
     'kaiwu_verify_run',
     'kaiwu_visual_review_signoff',
     'kaiwu_witness_verify',
   ] as const;
   ```
2. **新增 4 个工具的严格 Zod Input / Output Schema**：
   - `TemplatesListInputSchema` / `TemplatesListResultSchema`
   - `ProjectInspectInputSchema` / `ProjectInspectResultSchema`
   - `WitnessVerifyInputSchema` / `WitnessVerifyToolSchema` / `WitnessVerifyResultSchema`（同样像 `VerifyRunToolSchema` 一样，对外发布单一 `z.object(...)` 供 MCP `tools/list` 属性发现，内部派发前用 `WitnessVerifyInputSchema` 严格校验 `bundlePath` 与内联 `{ witness, contract, ... }` 互斥！）
   - `VisualReviewSignoffInputSchema` / `VisualReviewSignoffResultSchema`
3. **升级已有工具 Schema（100% 向后兼容）**：
   - `ArtifactExportInputSchema` 追加可选 `renderMode: z.enum(['csr', 'prerender']).optional()` 与 `fontMode: z.enum(['inline', 'link', 'none']).optional()`；
   - `VerifyRunInputSchema` / `VerifyRunToolSchema` 的两种形态均追加可选 `shotsDir: nonempty.optional()`；
   - `ContractPatchResultSchema`：保持 `SparseDeltaLedgerSchema` 原有全部必选字段（**切勿删除或改名任何原有字段**！），额外追加可选字段：
     - `scopedPatchDigest: nonempty.optional()`
     - `lockedGeometryVerified: z.boolean().optional()`
     - `circuitBreakerHalted: z.boolean().optional()`
4. **更新 `KaiwuRuntimeDeps` 接口与 `createKaiwuRuntimeDeps()`**：
   - 新增 4 个方法：`templatesList`、`projectInspect`、`witnessVerify`、`visualReviewSignoff`；
   - 保持未配置时抛出 `KaiwuRuntimeError('RUNTIME_UNCONFIGURED', ...)`；
   - `server.ts` 注册全部 10 个工具，保持 `new McpServer({ name: 'kaiwu', version: KAIWU_VERSION })`，给所有只读工具（`kaiwu_registry_search`、`kaiwu_templates_list`、`kaiwu_project_inspect`、`kaiwu_witness_verify`）标注 `annotations: { readOnlyHint: true }`。
5. **CLI 小增强（`packages/mcp-server/src/cli.ts`）**：
   - 保留原有 `registry list`、`add`、`verify`、`mcp` 命令 100% 不变；
   - 新增 `kaiwu templates list` 快捷输出单源模板清单。

### 3.4 升级 `packages/mcp-server/src/live-runtime.ts`

`createLiveKaiwuRuntimeDeps(options?: { dataDir?: string; trustRootDir?: string; templatesRoot?: string })`：
1. **统一项目解析（`stored` 优先，其次自动识别 32 套内置模板）**：
   - `templatesList(input)`：从 `templatesRoot` 读取单源 `manifest.json`，支持按 `format` / `tier` / `primaryBranch` / `query` 筛选，返回 `{ version: KAIWU_VERSION, totalCount, templates }`；
   - `projectInspect({ projectId })`：
     - 若已在 `store` 中有记录，读取最新 `contract` + `witness` 并调用 `authority.readVerified(store, current)` 验签；
     - 否则查找内置模板：读取 `contract.json`、`contentDigest`，若模板有 `witnessFile`（如 Veltrix/Talmo 的 `witness.json`），读取并调用 `authority.verify(...)` 验签；
     - 返回 `version: KAIWU_VERSION`、`source`、`projectId`、`revision`、`format`、`title`、`primaryBranch`、`activeDomains`、`lockedEuIds`、`euCount`、`openAssumptionsCount`、`contentDigest`、`latestWitness`、`witnessVerifiedOffline`、`permissions`、`capabilities: { totalRules, registryCount, supportsScopedCssPatch: true, supportsVisualReviewSignoff: true }`；
   - 写操作（`contractPatch`、`assumptionsManage`、`visualReviewSignoff`、`verifyRun`）遇未落盘于 `store` 的内置模板时，先通过辅助方法 `ensureProjectLoaded(projectId)` 自动将该模板的 `contract`（及若存在的已签 `witness` + `observation`）原子写入 `store`，随后再执行后续逻辑！
2. **打通 `contractPatch` 的作用域 CSS 补丁 + 锁区几何漂移对比 + 熔断器**：
   - 先执行 `circuit.check(current.contract)`（若已熔断直接抛 `KaiwuRuntimeError(haltReason, ...)`）；
   - 执行 `kernel.patch({ baseContract: current.contract, change: { ...input, actorRole: input.actorRole ?? 'patch_agent' } })`；
   - 若 `!patched.ok`：对 `STYLE_PATCH_FORBIDDEN` 等规则违例直接抛 `KaiwuRuntimeError(patched.code, patched.message, { violatedIds: patched.violatedIds })`；
   - 若包含 `patched.scopedPatchCss`：
     - 将其与基线 CSS 合并 `staged = scopedStyles.stage(patched.nextContract, baselineCss, patched.scopedPatchCss)`；
     - 若契约中存在 `LOCKED` 节点（`lockedIds.length > 0`）：
       - 分别获取基线 `lockedGeometry`（若 `store` 中已有最新已验 `observation` 且含完整 3 断点 `lockedGeometry` 则直接复用，否则对基线做一次隔离真机测绘）与候选补丁构建产物的隔离真机 `lockedGeometry`（临时目录 `try/finally` 必清！）；
       - 调用 `evaluateLockedGeometryDrift(baselineLocked, candidateLocked)`；
       - 若漂移不通过：记录失败入熔断器 `circuit.fail(current.contract, ...)`（连续 2 次同签名或 3 轮不同签名直接触发 `CIRCUIT_BREAKER_REPEATED_SIGNATURE` / `CIRCUIT_BREAKER_MAX_ROUNDS` 并保留原修订！），抛 `KaiwuRuntimeError('LOCKED_GEOMETRY_DRIFT' | haltReason, ...)`，**绝不落盘破坏性修订**！
       - 若通过：`await staged.persist()`，`await store.saveContractAtomic(staged.contract, current.contract.revision)`，`circuit.clear(...)`，返回 `deltaLedger` + `{ scopedPatchDigest, lockedGeometryVerified: true }`！
     - 若契约无 `LOCKED` 节点：同样先 `staged.persist()` 再原子保存契约返回 `deltaLedger` + `{ scopedPatchDigest }`。
3. **升级 `artifactExport`**：
   - 支持 `componentId`（20 枚组件，自动脱壳内联引擎包）；
   - 支持 `projectId`（先查 `store`，再查 32 套内置模板）：
     - 若为 `legacy-html` 模板且 `target === 'single-file-html'`，输出零外链离线 HTML；若为 `legacy-html` 且请求 `react-source`，按现有契约编译或抛清晰错误说明需先升级 `v36-dual`；
     - 若为 `v36-dual` 或已存储项目：支持透传 `scopedPatchCss`、`renderMode`（默认 `'csr'`）、`fontMode`（默认 `'inline'`）。
4. **升级 `verifyRun`**：
   - 支持 `shotsDir` 透传给 `verifier.runIsolated({ ..., shotsDir })`；
   - 解析 `projectId` 时优先读 `store`，其次读 32 套内置模板；对 `legacy-html` 模板用离线无外链 HTML 验证，对 `v36-dual`/存储项目用 `renderDualStandaloneForMcp(contract, scopedPatchCss)` 验证；
   - 校验通过后原子保存 `observation` + `witness` 并清零该项目当前修订的熔断状态；
   - **严格确保 `cleanup()` 在所有成功/失败路径均清理 `artifactDir`，0 临时目录泄漏！**
5. **实现 `witnessVerify`**：
   - 若传 `bundlePath`：校验为本地文件、读取 JSON 解析 `{ witness, contract, observation, artifactHash }`；
   - 若传内联对象：直接取 `{ witness, contract, observation, artifactHash, expectedPolicyId }`；
   - 调用 `authority.verify(...)`，返回 `{ ok, trustRootKeyId: authority.getKeyId(), witnessId, admission, permissions, errors }`。
6. **实现 `visualReviewSignoff`**：
   - 读取并验证 `projectId` 最新已签发 `witness` 与 `observation`（若尚无有效已验 Witness，抛 `KaiwuRuntimeError('WITNESS_REQUIRED', 'Run kaiwu_verify_run before visual review signoff.')`）；
   - 构造 `VisualReviewRecordSchema.parse({ reviewer, reviewedAt: new Date().toISOString(), decision, notes: notes ?? '', shotsChecked, artifactHash: checked.witness.artifactHash, visualContractHash: checked.witness.visualContractHash })`；
   - 调用 `authority.reAdjudicate(current.contract)(current.contract, checked.observation, checked.witness, visualReview)` 生成新 Tier 0 签发 Witness，原子持久化 `store.saveWitnessAtomic(nextWitness)`（同步保留契约，绝不重跑浏览器！）；
   - 返回 `{ visualReview, admission: nextWitness.admission, witness: nextWitness, witnessVerifiedOffline: true, permissions: nextWitness.permissions }`。

### 3.5 更新 `packages/mcp-server/tests/mcp.test.ts`

- 将 `tools` 断言更新为精确匹配 `KAIWU_MCP_TOOL_NAMES`（10 个工具）；
- 补齐 4 个新工具的畸形参数拦截测试与正常派发测试；
- 补充真实 `createLiveKaiwuRuntimeDeps` 集成测试（在临时 `dataDir` / `trustRootDir`）：
  - `templatesList` 返回 32 套且过滤出 2 套 `v36-dual`；
  - `projectInspect` 巡检 `flagship-talmo-studio` 与 `flagship-veltrix-revenue`；
  - `witnessVerify` 验签真实 `witness.json` 通过 & 篡改 1 字节失败；
  - `contractPatch` 拦截禁用 `stylePatches`（`STYLE_PATCH_FORBIDDEN`）。

## 4. 局部自检命令（禁止跑全仓重构建）

```powershell
pnpm --filter @kaiwu/mcp-server typecheck
pnpm --filter @kaiwu/mcp-server test
```

## 5. 完成交付标准

- 全部改动严格位于 `packages/mcp-server/**` 内；
- 如向 `packages/mcp-server/package.json` 新增了 workspace 依赖，在 `worker-done` 报告中明确说明以便总管跑 `pnpm install --offline`；
- 局部 `typecheck` + `test` 全绿、提交干净 commit 后汇报 `orca orchestration worker-done`。
