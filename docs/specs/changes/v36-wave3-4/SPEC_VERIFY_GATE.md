# SPEC_VERIFY_GATE — 开物 v3.6 第二批（Wave 3 + Wave 4）自动化验收与实拍门禁清单

- **Change Slug**: `v36-wave3-4`
- **Status**: `Done`（全绿实测：`typecheck` 14/14、`test` 13/13、`build` 1.40s、`check:arch` 0 错、`sign:manifest` 通过、`bench:dual` 通过、`verify:gate:w12` 14/14、`verify:gate` 12/12 PASSED、Master & 管控总管双人肉眼审图通过、`4360/4361` 常驻入口核验通过）
- **执行主体**：管控与验收总管 `ctrl-v36-wave3-4` 在集成分支合入全部 4 路并更新根 `package.json` + `pnpm install` 后**统一执行一次**，留存真实命令输出与 Veltrix 多态截图审图结论回报 Master。

---

## 一、全仓编译、单测、架构与回归门禁（必须全部退出码 0）

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm check:arch
pnpm sign:manifest
pnpm bench:dual
pnpm verify:gate:w12
```

- 断言 1：`pnpm typecheck` 0 错（含新建 `@kaiwu/domain-visual` 在内全部 14 包全过）。
- 断言 2：`pnpm test` 0 失败（全部 workspace 单测含新加的 AST CSS 守卫、防自改卷子、熔断器、保守 Tier 1 规划、V-Gate、Veltrix 组件单测全绿）。
- 断言 3：`pnpm build` 0 错（`@kaiwu/workbench` 浏览器生产包 0 `node:*` 泄漏）。
- 断言 4：`pnpm check:arch` 0 错（单源 `manifest.json` 1:1、零硬编码、`<=550L` 维护守卫全绿）。
- 断言 5：`pnpm sign:manifest` 0 错（`flagship-veltrix-revenue` 双产物先全量 Tier 2 取证签发 `witness.json` 并经 `verifyWitness()` 通过，再写入 `manifest.json`）。
- 断言 6：`pnpm bench:dual` 0 错（同机产出 `legacy-vanilla` vs `v36-react-csr` vs `v36-react-prerender` 真实字节/首帧/首交互/FLIP p95 帧耗对比数据，`v36-react-csr` 0 错 0 外链达标）。
- 断言 7：`pnpm verify:gate:w12` **14/14 PASSED**（Wave 1-2 全量基线零回退）。

---

## 二、Wave 3-4 终极 12 项实机门禁（`pnpm verify:gate` → `tests/verify_v36_wave34_gate.ts`）

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
pnpm verify:gate
```

全部 HTTP 服务强制 **`port: 0` 动态端口**，必须 **12/12 PASSED**：

| 门禁编号 | 检查域 | 精确机器判定断言 |
| :--- | :--- | :--- |
| `VG-W34-01` | 3 处只读旧仓零污染 + 20 规则完整度 | 旧仓 HEAD/SHA256 零变动；`kernel.assertIntegrity().totalRules === 20`（含 `V-01/02/03`） |
| `VG-W34-02` | **V-Gate L0/L1 反作弊拦截** | 故意构造 ① `APP_WORKBENCH` 顶栏占 `22% > 10%`（`V-01 FAIL`）、② 同页改 `NARRATIVE_SITE` 放行 `22% <= 25%` 证明按分支参数化不误杀、③ 低对比度 `#777` on `#888` 文本（`V-02 FAIL`）、④ `overflow:hidden` 裁切文本（`V-03 FAIL`）→ 坏产物 100% `BLOCKED` |
| `VG-W34-03` | **V-Gate L2 签收与双轴分离** | 验证 `flagship-veltrix-revenue` 在 `engineering: 'PASS'` 且 `visual: 'PENDING'` 态下，当策略开启 `requireVisualSignoffForExport: true` 时 `permissions.productionExport === false`；提交 `visual-review(REJECTED)` 阻断导出；提交绑定当前哈希的 `visual-review(SIGNED_OFF)` 后 `permissions.productionExport === true`（且确认 `visual-review` 绝不能把 `engineering: 'FAIL'` 改成 `PASS`！） |
| `VG-W34-04` | **反向拒绝 #4（锁区几何位移拒收）** | 在 `flagship-veltrix-revenue`（含 `LOCKED` 节点 `eu_L2_vx_hero_mrr` / `eu_L2_vx_pipeline`）中，仅修改同 Grid 可编辑兄弟卡片（`OPEN`）文本/高度使其撑高挤压锁区位移（锁区源码一字未改！）→ 沙盒 `locked-geometry` 探针检出 `LOCKED_RECT_DRIFT` → **拒收并自动回滚** |
| `VG-W34-05` | **反向拒绝 #5（防“自改卷子”权限隔离）** | 以默认 `actorRole: 'patch_agent'`（及经由 MCP `kaiwu_contract_patch`）试图删除/削弱 `assertions` 或删除/篡改 `edges[].replayPlan` → 100% 返回 `ASSERTION_TAMPER_FORBIDDEN` 阻断 |
| `VG-W34-06` | **AST CSS 禁改黑名单 + 修正 `@layer`/`@scope`** | 分别注入含 `:root`、`@property`、`!important`、`--vx-accent:` 覆写、外链 `url(https://...)` 的 `stylePatches` → 100% 拦截 `STYLE_PATCH_FORBIDDEN`；合法局部 Patch 自动封装于 `@layer patch-eu { @scope ([data-eu-id="..."]) to ([data-eu-mutable="LOCKED"]) }` 且不覆盖 `locked-eu-guard` |
| `VG-W34-07` | **Patch ↔ Verify 熔断器（3 轮 / 同签名 2 轮）** | 模拟 ① 同一失败签名连续 2 轮 → 第 2 轮即刻熔断 `CIRCUIT_BREAKER_REPEATED_SIGNATURE` 并回滚至 `lastPassedContract`；② 3 轮不同失败签名 → 第 3 轮熔断 `CIRCUIT_BREAKER_MAX_ROUNDS` 并回滚 |
| `VG-W34-08` | **反向拒绝 #6（热更新冒用旧 Witness）** | 对 `v36-dual` 产物改写内容后尝试携带旧 `witness.json` 过 `verifyWitness()` → 100% 返回 `ok: false`（`ARTIFACT_HASH_MISMATCH` / `VISUAL_CONTRACT_HASH_MISMATCH`） |
| `VG-W34-09` | **路线 B 双目标构建独立断网等价回放** | 从 `flagship-veltrix-revenue` 单一 React 19 真源同时构建：① 空白临时目录编译 React 源码工程（`tsc --noEmit` + `vite build` 0 错，确认 0 编辑器/IR/门禁源码污染）；② 离线单文件 HTML（`csr` + 内联字体）；两份最终产物在断网隔离 Chromium 下执行**同一套 Playwright 交互与 V-Gate 回放**，双双 `engineering: 'PASS'`、0 外部请求、0 控制台错误、`replayPlan` 结果 100% 等价 |
| `VG-W34-10` | **保守 Tier 1 增量复用 vs Tier 2 对照证伪** | ① 改 `typography` Atom 或阴影 `surface` Atom → `planVerificationTier` 强制返回 `tier2_full`；② 改与锁区/FSM/3D 不相交的隔离纯色 `surface` Atom → 返回 `tier1_partial`，执行 Tier 1 并与 Tier 2 全量逐条比对所有规则裁决 100% 一致（0 假阴性漏报），且 `tier1_partial` 下 `permissions.productionExport === false`；③ 设 `isProductionExport: true` 强制走 `tier2_full` |
| `VG-W34-11` | **多态实拍矩阵归档与 `manifest.json` 验签绑定** | 验证 `flagship-veltrix-revenue` 自动产出 5 态截图（`1440_default`, `1440_interactive`, `1440_alt_theme`, `768_tablet`, `390_mobile`）与 `visual-report.json`；校验 `manifest.json` 中 `flagship-veltrix-revenue.witnessFile` 指向真实 `witness.json` 且离线 `verifyWitness()` 100% 通过 |
| `VG-W34-12` | **工作台 v3.6 双导出 + 视觉签收真机联调** | 动态端口启工作台，Chromium 加载 `flagship-veltrix-revenue`（确认无 `HTML-only` 误标）、点击「实机证伪」通过、在 `kw-visual-signoff-panel` 提交 `SIGNED_OFF` 验证 `VIS: SIGNED_OFF` 即时刷新、导出 `react-source` 与 `single-file-html` 均成功、0 控制台错误 |

---

## 三、AGY 肉眼审图与 `4360 / 4361` 真实入口核验

1. **多态实拍肉眼审图**：管控总管必须调用 `read_file` 亲眼检查 `flagship-veltrix-revenue`（`v36-dual` React 路线 B 构建）产出的 `1440_default.png`、`1440_interactive.png`、`1440_alt_theme.png`、`390_mobile.png` 四张真机截图，确认：
   - 顶栏克制单行无臃肿、Classic 三列齐底无错位；
   - Hero 杏白渐变、半圆弧 4 段仪表、圆角堆叠柱还原精准无裁切；
   - 浅模/换色板对比清晰、390px 移动单列 0 溢出。
2. **`4360 / 4361` 真实用户入口核验**：临时拉起 `pnpm workbench`，实测 `GET http://127.0.0.1:4360/api/v1/health`（`version: "3.6.0-phase1"`, `registeredRules: 20`）与 `GET http://127.0.0.1:4361/preview/flagship-veltrix-revenue` 返回 `HTTP 200`，随后优雅关闭释放端口。
