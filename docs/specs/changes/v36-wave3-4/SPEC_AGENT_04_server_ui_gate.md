# SPEC_AGENT_04 — `v36-dual` 服务端分流、V-Gate 签收 API/UI、性能基准脚本与终极门禁

- **Branch Name**: `w34-server-ui-gate`
- **Agent**: Codex (`gpt-6.2-sol`, `effort: max`)
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

打通全链路应用层与 Wave 3-4 终极验收体系：
1. 在 `apps/workbench` 与 `packages/mcp-server` 接入第 5 个规则域 **`@kaiwu/domain-visual`**（20 规则总注册）；
2. 在 `apps/workbench/server/` 实现 **`format === 'v36-dual'` 路线 B 统一分流**（预览、验证、React 源码导出、离线单文件 HTML 导出全走 `@kaiwu/compiler`；其余 31 套 `legacy-html` 零影响），并将 `manifest.json` 中 `flagship-veltrix-revenue` 升级为 `format: 'v36-dual'`；
3. 新增 **`POST /api/v1/projects/:id/visual-review`** 视觉签收 API 与前端 `InspectorGatesTab.tsx` 视觉签收操作面板（展示 V-01/02/03、支持提交 `SIGNED_OFF / REJECTED` 实时更新两轴状态与只读许可）；
4. 落盘 3 个核心工程脚本与终极门禁：
   - `scripts/benchmark-dual-export.ts`（同机实测对比 `legacy-vanilla` vs `v36-react-csr` vs `v36-react-prerender` 字节、首帧、首交互与 FLIP 帧耗时）；
   - `scripts/sign-manifest-witnesses.ts`（解决 `manifest.json` 自引用：先对双产物全量 Tier 2 取证签发并持久化 `witness.json`，最后回写 `manifest.json` 的 `witnessFile`）；
   - `tests/verify_v36_wave34_gate.ts`（全动态端口 `port: 0`，12 项终极门禁覆盖全部 Wave 3-4 新增反向拒绝用例、双产物断网等价、V-Gate L0/L1/L2 与 Tier 1 对照证伪 0 假阴性！）；
   - 同步维护 `tests/verify_v36_wave12_gate.ts`（更新规则总数断言 `17 → 20` 及兼容 `flagship-veltrix-revenue` 升级为 `v36-dual` 后的验证，严禁削弱任何已有检查！）。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave3-4/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/v36-wave3-4/SPEC_AGENT_01_contracts_kernel.md`
  - `docs/specs/changes/v36-wave3-4/SPEC_AGENT_02_visual_verifier.md`
  - `docs/specs/changes/v36-wave3-4/SPEC_AGENT_03_veltrix_compiler.md`
  - `docs/specs/changes/v36-wave3-4/SPEC_VERIFY_GATE.md`
  - `apps/workbench/server/{index,real-backend,runtime-bridge,v34-templates,template-store}.ts`
  - `apps/workbench/src/{App.tsx,lib/api-client.ts,components/InspectorGatesTab.tsx,components/RightInspector.tsx}`
  - `packages/mcp-server/src/{runtime,live-runtime,server,witness-runtime}.ts`
  - `tests/verify_v36_wave12_gate.ts`, `scripts/check-architecture.ts`
- **独占写白名单**：
  - `apps/workbench/server/**`
  - `apps/workbench/src/**`
  - `apps/workbench/package.json`
  - `apps/workbench/templates/v34/manifest.json`
  - `packages/mcp-server/**`
  - `scripts/**`
  - `tests/**`
- **严禁触碰黑名单**：
  - `packages/core-contracts/**`, `packages/kernel/**`, `packages/domains/**`, `packages/verifier/**`, `packages/registry/**`, `packages/compiler/**`, `apps/workbench/templates/v34/flagship-veltrix-revenue/**`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `apps/workbench/package.json#L13-28` & `packages/mcp-server/package.json`：仅挂载 4 域包，需新增 `"@kaiwu/domain-visual": "workspace:*"`。
2. `apps/workbench/server/real-backend.ts#L76-141, L268-362`：
   - `renderAndHashProject` / `runRealVerify` / `exportArtifact` / `renderPreviewHtml` 均未按 `manifestEntry.format === 'v36-dual'` 分流至 `@kaiwu/compiler`；
   - `patchProject` 需在应用 `stylePatches` 后透传 `scopedPatchCss` 给渲染/沙盒验证，并在沙盒检测到 `LOCKED_GEOMETRY_DRIFT` 时拒绝并回滚！
3. `apps/workbench/server/index.ts#L249-358`：项目正则为 `/^\/api\/v1\/projects\/([^/]+)(?:\/(patch|verify|assumptions))?$/`，需扩展支持 `visual-review`（`POST /api/v1/projects/:id/visual-review`）！
4. `apps/workbench/templates/v34/manifest.json#L39-55`：`flagship-veltrix-revenue` 当前为 `format: "legacy-html"`、`passedRules: 8`、`totalRules: 8`，需更新为 `format: "v36-dual"`、`passedRules: 12`、`totalRules: 12`（含 5 general + 4 uiux + 3 visual）。
5. `apps/workbench/src/lib/api-client.ts#L191-374` & `InspectorGatesTab.tsx#L103-329`：缺 `submitVisualReview` 客户端方法与视觉签收面板。
6. `packages/mcp-server/src/live-runtime.ts`：需注册 `createVisualDomainPack()`，并在 `contractPatch` 中默认锁定 `actorRole: 'patch_agent'`（物理封堵 MCP 外部修补 Agent 自改断言！）。
7. `tests/verify_v36_wave12_gate.ts#L122`：断言 `totalRules === 17`，接入 `domain-visual` 后应同步调整为 `20`（并确保 `v34-defined-aurora` 与 `flagship-veltrix-revenue` 回归全绿）。

---

## 4. 精确接口与行为契约（零省略）

### 4.1 `apps/workbench/server` 升级（保持所有重构模块 `<= 550L`）
1. **`createRealWorkbenchBackend`** (`real-backend.ts` + 可选拆辅助模块 `dual-project-runner.ts` 保持单文件 `<= 550L`！)：
   - 挂载 5 域：`createUiuxDomainPack()`, `createWebDomainPack()`, `create3dDomainPack()`, `createKitDomainPack()`, `createVisualDomainPack()`；
   - 对 `format === 'v36-dual'` 的项目（首例：`flagship-veltrix-revenue`）：
     - **预览（`renderPreviewHtml`）**：调用 `compiler.buildSingleFileHtml({ contract, mode, fontMode: 'link', includeBridge: true, controlOrigin, scopedPatchCss })`；
     - **隔离验证（`runRealVerify`）**：调用 `compiler.buildSingleFileHtml({ contract, fontMode: 'inline', includeBridge: false, scopedPatchCss })` 写出临时目录 `index.html`，调用 `verifier.runIsolated({ contract, artifactDir, sourceDir: artifactDir, artifactHash, trustRootDir, shotsDir? })`；
     - **单文件导出（`exportArtifact` `single-file-html`）**：调用 `compiler.buildSingleFileHtml({ contract, fontMode: 'inline', includeBridge: false, scopedPatchCss })`；
     - **React 源码导出（`exportArtifact` `react-source`）**：调用 `compiler.compileProjectScaffold(contract, { includeBridge: false, scopedPatchCss })`；
   - 新增方法 `submitVisualReview(projectId, { expectedRevision, status, reviewer, notes })`：
     - 绑定当前 `artifactHash` 与 `visualContractHash` 构造 `VisualReviewRecord`，调用 `store.updateVisualReviewAtomic` + Tier 0 重裁返回新 `witness` 与派生 `permissions`；
   - `server/index.ts`：扩展项目路由正则支持 `visual-review`，校验 `VisualReviewBodySchema = z.object({ expectedRevision: z.string().min(1), status: z.enum(['SIGNED_OFF', 'REJECTED']), reviewer: z.string().min(1).max(64), notes: z.string().max(500).default('') }).strict()`。

### 4.2 `apps/workbench/src/` 视觉签收 UI（保持克制、工业工具美学与浅/深高对比度）
- `lib/api-client.ts`：新增 `'visualReview'` lane 与 `submitVisualReview(projectId, body)` 方法；
- `components/InspectorGatesTab.tsx` + `RightInspector.tsx` + `App.tsx`：
  - 在 `InspectorGatesTab` 新增 **`[data-testid="kw-visual-signoff-panel"]`**（视觉审图签收区）：
    - 展示当前 `visual` 状态（`PENDING / SIGNED_OFF / REJECTED`）、若已有 `latestWitness.visualReview` 展示 `reviewer` / `reviewedAt` / `notes`；
    - 显式提示：“工程门禁（`ENG`）与视觉签收（`VIS`）彼此独立，视觉签收永不替代工程实测”；
    - 提供审核备注输入框与两个克制按钮：`[data-testid="kw-visual-signoff-approve"]`（签收通过 `SIGNED_OFF`）与 `[data-testid="kw-visual-signoff-reject"]`（打回精修 `REJECTED`），点击调用 `POST /api/v1/projects/:id/visual-review` 并即时刷新 `VIS` 徽章与 `permissions.productionExport`！

### 4.3 `packages/mcp-server` 升级
- `package.json` 新增 `@kaiwu/domain-visual`；
- `live-runtime.ts` 注册 `createVisualDomainPack()`；`contractPatch` 强制覆写 `actorRole: 'patch_agent'`，彻底封死外部修补 Agent 经 MCP 篡改断言；`witness-runtime.ts` 保持与 5 域同步。

### 4.4 三大核心工程脚本与终极 12 项门禁
1. **`scripts/benchmark-dual-export.ts`**（`pnpm bench:dual`）：
   - 读取 `flagship-veltrix-revenue` 的 `contract.json` 与只读 `template.html`（作为 `legacy-vanilla`），分别产出 `legacy-vanilla`（内联字体）、`v36-react-csr`（`renderMode: 'csr', fontMode: 'inline', includeBridge: false`）、`v36-react-prerender`（`renderMode: 'prerender', fontMode: 'inline', includeBridge: false`）；
   - 在同机本地动态端口 `127.0.0.1:0` 下，用 Playwright Chromium（`DPR=1`, `1440×900`）对三种构建跑同一条交互轨迹（加载→首屏可见→点击 `7D` 切换→打开 Customize→切 `Spotlight` FLIP→切 `Analyst` FLIP），测量并打印对比表：`rawBytes`, `gzipBytes`, `firstPaintMs`, `firstInteractiveMs`, `flipP95FrameMs`, `consoleErrors`；
   - 断言：`v36-react-csr` 0 控制台错误、0 外部请求、首交互与 FLIP 帧时在合理预算内（并落盘报告到 `.kaiwu-data/benchmarks/veltrix-dual-bench.json` 供门禁核验）。
2. **`scripts/sign-manifest-witnesses.ts`**（`pnpm sign:manifest`）：
   - 对 `manifest.json` 中所有 `format === 'v36-dual'` 项目（`flagship-veltrix-revenue`）：
     1. 先生成离线单文件 HTML 并跑 **Tier 2 全量隔离取证** + `verifyWitness()` 验签通过；
     2. 再把 `compileProjectScaffold` 导出的 React 工程在临时目录运行 `vite build`（复用 workspace 依赖软链免重复下载）生成生产 dist 并跑 **同一套 Tier 2 全量隔离取证**；
     3. 确认双产物均 `engineering === 'PASS'` 且回放结果等价后，将签名 Witness 持久化至 `apps/workbench/templates/v34/<projectId>/witness.json`，最后回写 `manifest.json` 的 `witnessFile: "witness.json"`（彻底解决清单自引用！）。
3. **`tests/verify_v36_wave34_gate.ts`**（`pnpm verify:gate`，严格对齐 `SPEC_VERIFY_GATE.md` 的 **12 项门禁 `VG-W34-01` .. `VG-W34-12`**，全动态端口 `port: 0`！）。
4. 同步检查 `scripts/check-architecture.ts`（确保 `real-backend.ts` 等均 `<= 550L`，若新增辅助文件如 `dual-project-runner.ts` 也纳入 `<= 550L` 守卫）与 `tests/verify_v36_wave12_gate.ts`（同步 20 规则与 `v36-dual` 兼容）。

---

## 5. 逐步施工步骤

1. 更新 `apps/workbench/package.json` 与 `packages/mcp-server/package.json` 引入 `@kaiwu/domain-visual`。
2. 升级 `packages/mcp-server/src/{live-runtime,witness-runtime}.ts`（注册 `domain-visual` + `contractPatch` 锁定 `actorRole: 'patch_agent'`）。
3. 升级 `apps/workbench/server/{real-backend,runtime-bridge,index,v34-templates}.ts`（支持 `v36-dual` 分流、`POST /visual-review`、受限 `stylePatches` 与 `LOCKED` 漂移回滚；保持单文件 `<= 550L`）与 `manifest.json`。
4. 升级 `apps/workbench/src/{lib/api-client,App,components/RightInspector,components/InspectorGatesTab}.tsx` 落地视觉签收面板。
5. 编写 `scripts/benchmark-dual-export.ts`、`scripts/sign-manifest-witnesses.ts`、`tests/verify_v36_wave34_gate.ts`，并同步更新 `tests/verify_v36_wave12_gate.ts` 与 `scripts/check-architecture.ts`。

---

## 6. 边界条件与严禁事项

- 严禁触碰白名单外文件（特别是 `packages/registry/**`、`packages/compiler/**`、`flagship-veltrix-revenue/template.html`、`flagship-veltrix-revenue/contract.json`）；
- `apps/workbench/server/real-backend.ts` 及所有新拆服务模块必须保持 `<= 550L`；
- 所有测试与基准脚本 HTTP 服务强制 `port: 0` 动态分配，绝不硬占 `4350/4351` 或 `4360/4361`；
- **免跑重验收**：严禁跑 Playwright 或 `pnpm verify:gate`（由管控总管合入 4 路后统一跑）。

---

## 7. 秒级自检指令

```powershell
git status --short
git diff --stat
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w34-server-ui-gate` 分支，向管控总管发送 `worker_done`，3~5 行汇报分支名、commit SHA、改动文件列表与自检结果。
