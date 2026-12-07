# SPEC_AGENT_03 — 服务端巨石拆解、单源 Manifest、MCP 止血与全动态端口门禁

- **Branch Name**: `w12-server-mcp-gate`
- **Agent**: Codex (`gpt-6.2-sol`, `effort: max`)
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

完成服务端与门禁层全面升级：**拆解 1,763 行 `preview-renderer.ts` 为 4 个职责清晰模块、将 32 套存量模板迁入单一注册源 `manifest.json`（含 `tier/sortOrder/format:'legacy-html'`）并删除 `real-backend.ts` 的 `FLAGSHIP_ORDER`、落地内容哈希热更新与旧 Witness 作废、全链路强传 `sourceDir` 并透传 `forceRebuild`/`policyId`、打通 `real-backend` 与 `mcp-server/live-runtime` 的 Tier 0 `<50ms` 审批重新裁决与临时目录清理、落盘 `scripts/verify-witness.ts` + `scripts/check-architecture.ts` + 全动态端口（`port: 0`）的 `tests/verify_v36_wave12_gate.ts`（14 项含全部反向拒绝用例）**。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/v36-wave1-2/SPEC_AGENT_01_contracts_kernel.md`
  - `docs/specs/changes/v36-wave1-2/SPEC_VERIFY_GATE.md`
  - `apps/workbench/server/**`, `packages/mcp-server/src/**`, `apps/workbench/templates/v34/manifest.json`, `scripts/verify-flagship-template.ts`, `tests/verify_v35_phase1_gate.ts`
- **独占写白名单（仅允许创建/修改此范围内文件）**：
  - `apps/workbench/server/**`
  - `packages/mcp-server/**`
  - `apps/workbench/templates/v34/manifest.json`
  - `scripts/**`
  - `tests/**`
- **严禁触碰黑名单**：
  - `packages/core-contracts/**`, `packages/kernel/**`, `packages/domains/**`, `packages/verifier/**`, `apps/workbench/src/**`, `apps/workbench/index.html`, `apps/workbench/vite.config.ts`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `apps/workbench/server/preview-renderer.ts`（1,763 行）：单文件巨石，内含 Token CSS（L12-L66）、3 类 Body + 12 组件 Playground（L80-L530）、全量样式与 WebGL/微交互/MessageChannel 桥接（L639-L1763）；且与 `v34-templates.ts`（L39-L181）双写桥接脚本。
2. `apps/workbench/server/real-backend.ts`：
   - L67-L83：`FLAGSHIP_ORDER` 15 项硬编码排序（须删除）；
   - L84-L116：`SEED_REVISION_PATTERN = /^v3[45]-\d{4}$/` 仅按 `revision/title/nodes.length` 判重，同修订号精修 HTML 不刷新缓存；
   - L152-L158：`verifier.runIsolated(...)` **漏传 `sourceDir`**；
   - L232-L255：`manageAssumptions` 若之前有 witness 会重跑完整 Chromium（15~45s），未走 Tier 0 `<50ms` 重新裁决！
3. `apps/workbench/server/index.ts`：L302 校验了 `VerifyBodySchema` 的 `forceRebuild` 但**未传给 `deps.verifyProject`**；L440 正则 `{1,63}` 与 `security.ts` L5 `{1,47}` 不一致。
4. `packages/mcp-server/src/live-runtime.ts`：
   - L38-L45：`resolveProject` 漏传 `sourceDir` 且未清理 `mkdtemp` 临时目录；
   - L126-L139：`assumptionsManage` 在 `witness === null` 且 `openCount > 0` 时错返 `'PROVISIONAL'`，且确认假设后未跑 Tier 0 重新裁决！
5. `packages/mcp-server/src/cli.ts#L57-L64`：`verify` 命令缺 `--source <dir>` 参数。
6. `tests/verify_v35_phase1_gate.ts#L284, L351, L381, L491-L496, L524`：硬绑定 `4350/4351` 导致与常驻工作台冲突报 `EADDRINUSE`。

---

## 4. 精确接口与改造契约（零省略）

### 4.1 拆解 `preview-renderer.ts`（每模块严格 `<= 550L`）
在 `apps/workbench/server/preview/` 下拆分：
1. `preview/token-css.ts`：`formatAtomCssValue`, `recipeVarsCss`, 公共基础样式片断；
2. `preview/shell-renderer.ts`：`getNodeParams`, `renderProWorkbenchBody`, `renderGenericContractBody`, `renderComponentShowcaseMarkup`, Pro/Component 样式；
3. `preview/spatial-renderer.ts`：`renderSpatialShowcaseBody`, Spatial 样式, 内联单 WebGL2 八面体渲染器脚本片段；
4. `preview/bridge-injector.ts`：统一的 `buildSandboxBridgeScript(options: { controlOrigin, revision, mode: 'full' | 'template' })`（由 `preview-renderer.ts` 与 `v34-templates.ts` 共同复用，消除桥接双写！）；
5. `apps/workbench/server/preview-renderer.ts`（`<= 150L`）：保持原有导出签名 `renderComponentPreviewHtml`、`renderContractPreviewHtml` 100% 向后兼容。

### 4.2 单一注册源 `manifest.json` & `v34-templates.ts` & `real-backend.ts`
- 更新 `apps/workbench/templates/v34/manifest.json`：
  - `schemaVersion: "3.6.0"`；
  - 按原 `FLAGSHIP_ORDER`（1~14）与 `ORIGINAL_FLAGSHIP_IDS` / `CLASSIC_FLAGSHIP_IDS` 为全部 31 条补全：
    - `v34-defined-aurora`: `tier: "chief_flagship"`, `sortOrder: 1`
    - 原其余 8 套原创旗舰（`flagship-veltrix-revenue` .. `flagship-spatial-editorial`）: `tier: "original_flagship"`, `sortOrder: 2..9`
    - 原 5 套经典旗舰（`v34-code-xr`, `v34-haven-admin`, `v34-refract-crm`, `flagship-scrolltide-3d`, `v34-ui-moments-36`）: `tier: "classic_flagship"`, `sortOrder: 10..14`
    - 其余 17 套样板（含 `fluxbeam-kinetix`）: `tier: "sample"`, `sortOrder: 15..31`
    - 全部 31 条标注 `"format": "legacy-html"`, `"witnessFile": null`。
- `v34-templates.ts`：
  - 导出 `loadTemplateManifestEntries(): TemplateManifestEntry[]`、`getTemplateManifestEntry(projectId)`、`computeTemplateContentDigest(projectId): string`（`sha256(contract.json + '\n' + template.html)`，每次读取可实时感知磁盘内容变更！）；
  - 复用 `preview/bridge-injector.ts`。
- `real-backend.ts` & `runtime-bridge.ts` & `server/index.ts` & `security.ts`：
  - 删除 `FLAGSHIP_ORDER` 与 `SEED_REVISION_PATTERN` 粗糙判重；
  - `ensureSeeded` 改为比对 `contentDigest`：若模板磁盘 `contentDigest` 与 store 记录的 `summary.contentDigest` 不一致，自动原子刷新契约并调用 `store.invalidateWitnessAtomic(projectId, 'content_digest_changed')` 作废旧 Witness！
  - `runRealVerify(contract, { policyId, trustRootDir })`：强制传递 `sourceDir: tempDir` 与 `trustRootDir` 给 `verifier.runIsolated(...)`；保存不可变观测快照 `store.saveObservationAtomic(projectId, observation)`；调用 `kernel.admit(...)`（传入 Node 签名与公钥验签绑定）；立即用 `verifyWitness(...)` 自检并返回 `witnessVerifiedOffline: true`；
  - `manageAssumptions`：调用 `store.updateAssumptionsAtomic` 并传入 Tier 0 `reAdjudicate` 回调——当 `prevWitness` 存在且 `prevWitness.visualContractHash === computeVisualContractHash(nextContract)` 且 `store.readObservationByHash(projectId, prevWitness.observationHash)` 存在时，**不启动 Chromium（`< 50ms`）** 直接以该已签名观测包重新调用 `kernel.admit({ ..., adjudicationTier: 'tier0_readjudicate', reusedObservationFromRev: prevWitness.snapshotRevision })`，原子保存新 Witness！
  - `server/index.ts`：`VerifyBodySchema` 支持 `{ forceRebuild?: boolean, policyId?: PolicyId }` 并真实透传 `deps.verifyProject(projectId, parsed.data)`；`GET /api/v1/projects` / `GET /api/v1/projects/:id` / `GET /api/v1/health` 完整返回 `SPEC_00` §4.2 新增字段；`security.ts` 与 `server/index.ts` 统一 `PROJECT_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,63}$/`。

### 4.3 `packages/mcp-server` 止血修复
- `live-runtime.ts`：
  - `resolveProject` 强传 `sourceDir: artifactDir` 且在 `verifyRun` `finally` 中安全 `rm(artifactDir, { recursive: true, force: true })` 彻底消除临时目录泄漏；
  - 保存不可变观测快照，并在 `assumptionsManage` 接入与 `real-backend.ts` 完全同源的 Tier 0 重新裁决逻辑；当无有效 Witness 时，诚实返回 `admission: 'BLOCKED'`（**彻底消灭无 Witness 返回 `PROVISIONAL` 的漏洞！**）；
- `cli.ts`：`verify` 命令支持可选 `--source <dir>` 传参，未传则默认回退 `--artifact` 目录。

### 4.4 新工具脚本与 14 项全动态端口门禁（`scripts/**` & `tests/**`）
1. `scripts/verify-witness.ts`（`pnpm verify:witness <bundle.json>`）：读取 `{ witness, contract, artifactHash, observation? }` JSON 束，读取写域外信任根公钥，调用 `verifyWitness()` 打印逐条验签结果，失败时退出码非 0。
2. `scripts/check-architecture.ts`（`pnpm check:arch`）：
   - 校验 `apps/workbench/templates/v34/manifest.json` 与磁盘模板目录 1:1 严格一致；
   - 校验 `real-backend.ts` 与 `TopBar.tsx` 零硬编码 `FLAGSHIP_ORDER` / `ORIGINAL_FLAGSHIP_IDS` / `CLASSIC_FLAGSHIP_IDS`；
   - 扫描核心重构模块（如 `apps/workbench/server/preview/*.ts`）行号上限 `<= 550L`（作为维护守卫输出报告，对白名单旧 fixture 豁免）。
3. `tests/verify_v36_wave12_gate.ts`（`pnpm verify:gate`）：
   - **全部 HTTP 服务一律 `port: 0` 动态端口**（`controlPort: 0, previewPort: 0`），绝不硬绑 `4350/4351` 或 `4360/4361`；
   - 精确落实 `SPEC_VERIFY_GATE.md` 规定的 **14 项门禁（`VG-36-01` .. `VG-36-14`）**，含：
     - 3 个历史只读旧仓零改动守卫；
     - **反向拒绝 #1**：篡改 `observation.json` 并重算全部裸哈希 → 离线 `verifyWitness()` 100% 拦截 `INVALID_COLLECTOR_SIGNATURE`；同时测试手改 `permissions.productionExport: true` 被拦截；
     - **反向拒绝 #2**：未挂假设 AI `inferred` 节点（`GN-03` FAIL）+ 注入 `__KAIWU_PROBE__` 伪造与 `postMessage('*')`（`GN-05` FAIL）→ `BLOCKED`；
     - **反向拒绝 #3**：0 WebGL 空壳 `SPATIAL_3D`（`S3D-01` FAIL）+ 0 因果边旗舰走 `flagship_strict_v36`（`UI-03` FAIL）→ `BLOCKED`；
     - `UI-02` CSS 简写（`border: 1px solid var(--kw-accent)` / `border-radius: var(--kw-radius)`）100% 识别 `referenced: true`，未声明/未生效仍 `FAIL`；
     - `UI-03` 声明式 `replayPlan` 真机回放 + `superRefine` 编译期拦截；
     - Tier 0 审批重新裁决（确认最后一条假设 `< 50ms` 0 次 Chromium 直接由 `PROVISIONAL → RELEASE_READY`，`productionExport: true`）；
     - 内容哈希热刷新与旧 Witness 自动作废；
     - 三域安全隔离（`port: 0` 动态端口）、真浏览器工作台联调、离线单文件 0 外链导出与 Stdio MCP 闭环。

---

## 5. 逐步施工步骤

1. 拆解 `apps/workbench/server/preview-renderer.ts` 至 `apps/workbench/server/preview/{token-css,shell-renderer,spatial-renderer,bridge-injector}.ts`，更新 `preview-renderer.ts` 与 `v34-templates.ts`。
2. 升级 `apps/workbench/templates/v34/manifest.json` 补全 `tier / sortOrder / format / witnessFile`；升级 `security.ts`、`runtime-bridge.ts`、`real-backend.ts`、`server/index.ts`。
3. 升级 `packages/mcp-server/src/{cli,runtime,live-runtime}.ts`。
4. 编写 `scripts/verify-witness.ts`、`scripts/check-architecture.ts`，更新 `scripts/verify-flagship-template.ts`。
5. 编写全动态端口 `tests/verify_v36_wave12_gate.ts`。

---

## 6. 边界条件与严禁事项（Don'ts）

- 严格遵守独占白名单，严禁改 `packages/core-contracts`、`packages/kernel`、`packages/domains`、`packages/verifier`、`apps/workbench/src`；
- 跨包 import 严格对齐 `SPEC_00_MASTER_CONTRACT.md` 与 `SPEC_AGENT_01` 冻结符号（Node 侧签名从 `@kaiwu/core-contracts/node-signing` 导入）；
- **免跑重验收**：严禁在子分支跑 `pnpm verify:gate` 或 Playwright（由管控总管合入 4 路后统一跑）。

---

## 7. 秒级自检指令

```powershell
git status --short
git diff --stat
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w12-server-mcp-gate` 分支，向管控总管发送 `worker_done`，3~5 行汇报：分支名、commit SHA、改动文件列表与自检结果。
