# SPEC_VERIFY_GATE — 开物 v3.6 首批（Wave 1 + Wave 2）自动化验收门禁清单

- **Change Slug**: `v36-wave1-2`
- **Status**: `Done`（全绿实测：`typecheck` 0 错、`test` 157/157、`build` 1631 modules、`check:arch` 10/10、`verify:gate` 14/14 PASSED、`4360/4361` 常驻入口核验通过）
- **执行主体**：管控与验收总管 `ctrl-v36-wave1-2` 在集成分支合入全部 4 路施工分支后**统一执行一次**，留存真实命令输出作为向 Master 汇报的唯一准入证据。

---

## 一、全仓静态与构建门禁（必须 0 错）

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm check:arch
```

- 断言 1：`pnpm typecheck` 退出码 `0`（全部 workspace 包 + `apps/workbench` TypeScript 严格模式 0 错误）。
- 断言 2：`pnpm test` 退出码 `0`（全部 Vitest 单元测试 0 失败）。
- 断言 3：`pnpm build` 退出码 `0`（`@kaiwu/workbench` Vite 浏览器生产构建成功，证明无 `node:*` 泄漏进浏览器包）。
- 断言 4：`pnpm check:arch` 退出码 `0`（`manifest.json` 与 32 个模板目录 1:1 一致；无硬编码 `FLAGSHIP_ORDER` / `ORIGINAL_FLAGSHIP_IDS` / `CLASSIC_FLAGSHIP_IDS`；拆解后的 `preview/*.ts` 均 `<= 550L`）。

---

## 二、全动态端口实机隔离门禁（`pnpm verify:gate` → `tests/verify_v36_wave12_gate.ts`）

> 强制使用 **`port: 0` 动态空闲端口**，绝不抢占 `4350/4351` 或 `4360/4361`；Chrome 路径优先读取 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 或 `resolveLocalChromiumPath()`。

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
pnpm verify:gate
```

必须全部 **14/14 PASSED**：

| 门禁编号 | 检查域 | 精确机器判定断言 |
| :--- | :--- | :--- |
| `VG-36-01` | 历史只读旧仓零污染守卫 | `D:\gemini库\开物v3.3` HEAD=`2557835e...`、`Scrolltide3DComponents.tsx` SHA256 不变、`D:\orca库\开物v3.5\开物v3.5` HEAD=`bfc3736d...` 且 `git status --porcelain` 与迁移前一致零写入 |
| `VG-36-02` | 规则完整性与零隐式 PASS | `kernel.assertIntegrity()` 通过（`totalRules === 17`，含 `GN-05`）；无观测或未知规则返回 `engineering: 'UNKNOWN'`, `admission: 'BLOCKED'`, `permissions.productionExport: false` |
| `VG-36-03` | `EUContractGraph` 编译期 `superRefine` | 分别传入 ① `DRIVES_SCROLL_PROGRESS` 挂 FSM、② 出度 `8 > 7`、③ 悬空边、④ `atomRefs/usedBy` 失配，均在 `EUContractGraphSchema.parse()` 期直接抛 `ZodError` |
| `VG-36-04` | **反向拒绝 #1：离线验签防“改观测+重算全裸哈希”与防手改权限** | 1) 取合法签名 Witness + Observation，篡改观测数据并重新计算 `observationHash` 与 `witnessId` → `verifyWitness()` 必返回 `ok: false` 且含 `INVALID_COLLECTOR_SIGNATURE`；<br>2) 手工将 `BLOCKED` Witness 的 `permissions.productionExport` 改为 `true` 或 `admission` 改为 `RELEASE_READY` → `verifyWitness()` 必返回 `ok: false` 且含 `VERDICT_OR_PERMISSION_MISMATCH`；<br>3) 同步执行 `pnpm verify:witness` CLI 实测合法束退出 `0`、篡改束退出非 `0` |
| `VG-36-05` | **反向拒绝 #2：AI 臆测升格拦截（`GN-03`）与安全死代码接通（`GN-05`）** | 1) 构造 `origin: 'inferred', validation: 'pending'` 且无 `AssumptionRecord` 的渲染节点 → `GN-03` 必 `FAIL`（`input_assumption`）→ `BLOCKED`；<br>2) 构造注入 `__KAIWU_PROBE__` 伪造或 `postMessage('*')` 的产物（即使不传 `sourceDir` 也自动扫 `artifactDir`）→ `GN-05` 必 `FAIL` → `BLOCKED` |
| `VG-36-06` | **反向拒绝 #3：堵死假 3D / 0 边空壳逃逸（`P0-3`）** | 1) 构造 `primaryBranch: 'SPATIAL_3D'` 但仅含 `CSS_3D`（0 WebGL 上下文）产物 → `S3D-01` 必 `FAIL` → `BLOCKED`；<br>2) 构造 0 因果边产物在 `flagship_strict_v36` 策略下验证 → `UI-03` 必 `FAIL` → `BLOCKED`；<br>3) `CSS_3D` `softwareOnly` 产物缺 `reduced-motion` → `S3D-04` 不跳过且判 `FAIL` |
| `VG-36-07` | `UI-02` CSS 简写双扫精准验证 | 构造使用 `border: 1px solid var(--kw-border)`、`border-radius: var(--kw-radius)`、`background: var(--kw-bg)` 简写引用的产物 → 3 项均实测 `referenced: true` 且 `UI-02` `PASS`；移除声明或使其未生效时 `UI-02` 仍 `FAIL` |
| `VG-36-08` | `UI-03` 声明式 `replayPlan` 真机回放 | 构造带 `replayPlan`（含 `click` + `expectAttr` 与 `input` + `expectTextDelta`）的因果边产物，独立 Chromium 真机回放 `executed: true, passed: true` 且 `UI-03` `PASS` |
| `VG-36-09` | **Tier 0 审批重新裁决（`< 50ms` 消除倒退 `BLOCKED`）** | 对带未确认假设的项目完成实机证伪拿到 `PROVISIONAL`（`stagingShare: true, productionExport: false`）后，执行 `manageAssumptions(confirm_all)`：实测耗时 `< 50ms`、0 次 Chromium 启动，立即产出 `adjudicationTier: 'tier0_readjudicate'` 新 Witness、`verifyWitness()` 通过、`admission: 'RELEASE_READY'`、`permissions.productionExport: true` |
| `VG-36-10` | 单一注册源 + 内容哈希热更新 + 旧 Witness 自动作废 | 模拟修改临时模板 `template.html` 内容（保持 `revision/title/nodes.length` 不变），重载后端后实测 `contentDigest` 变化、缓存刷新且旧 Witness 自动作废（`latestWitness === null`） |
| `VG-36-11` | 三域安全隔离（`port: 0` 动态端口） | 确认服务绑定随机空闲端口（不占 `4350/4351`、`4360/4361`）；CORS=`null`、无 Session=`401`、伪造 Origin=`403`、Preview `/api/*`=`404`、CSP 含 `connect-src 'none'` 与精确 `frame-ancestors` |
| `VG-36-12` | 工作台 v3.6 真浏览器端到端联调 | 无头 Chromium 打开 `1440×900` 工作台：0 控制台错、iframe `sandbox` 不含 `allow-same-origin`、项目列表动态渲染 32 套分组（首项为 `v34-defined-aurora`）、可见 `kw-engineering-badge`/`kw-visual-badge`/`kw-perm-preview`/`kw-perm-staging`/`kw-perm-export`/`kw-policy-select`、验证与假设签认闭环通过 |
| `VG-36-13` | 旗舰真机回归与 0 外链单文件导出 | 对 `v34-defined-aurora`（走 `flagship_strict_v36` 15/15 PASS）与 `flagship-veltrix-revenue`（9/9 PASS）跑真实隔离门禁全绿，单文件离线 HTML 导出 0 外链、0 控制台错误 |
| `VG-36-14` | Stdio MCP Server 闭环与零临时目录泄漏 | 启动 Stdio MCP Server，调用 `kaiwu_registry_search`、`kaiwu_verify_run`、`kaiwu_assumptions_manage` 验证通过（确认 `assumptionsManage` 无 Witness 时诚实返回 `BLOCKED`），且验证临时目录已清理 |

---

## 三、真实用户入口在线核验（`4360 / 4361`）

在 `ctrl-v36-wave1-2` 临时启动一次真实工作台服务 `pnpm workbench`（默认 `127.0.0.1:4360` 与 `127.0.0.1:4361`）：
1. 请求 `GET http://127.0.0.1:4360/api/v1/health` → `HTTP 200`，验证 `version === "3.6.0-wave12"`、`controlPort === 4360`、`previewOrigin === "http://127.0.0.1:4361"`、`trustRootKeyId` 非空；
2. 请求 `GET http://127.0.0.1:4361/preview/flagship-veltrix-revenue` → `HTTP 200`，且返回头带 `X-Kaiwu-Artifact-Hash` 与 `Content-Security-Policy`；
3. 验证完毕立即停止临时工作台进程，保持端口与进程表干净。
