# SPEC_AGENT_04_manifest_bench_gate — 5 套 `v36-dual` 清单升级、多旗舰基准探针、架构语义守卫与重生总门禁

> **施工分支**：`rb-04-manifest-bench-gate`（Sub-wave B 并发三路之一，基于已合入 `#1` 的集成分支，与 `#2`、`#3` 同步并发）  
> **推荐代理**：Codex (`gpt-6.2-sol`, effort `max`)  
> **上位契约**：[SPEC_00_MASTER_CONTRACT.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_00_MASTER_CONTRACT.md)  
> **验收清单**：[SPEC_VERIFY_GATE.md](file:///D:/orca库/开物v3.6/docs/specs/changes/v36-flagship-semantics-rebirth/SPEC_VERIFY_GATE.md)

---

## 1. 任务目标

1. 升级 `apps/workbench/templates/v34/manifest.json`，将 `flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18` 一并升格为 `v36-dual`（与 Veltrix、Talmo 组成 **5 套异构 `v36-dual` 旗舰矩阵**）；
2. 扩展 `scripts/benchmark-dual-export.ts` 与 `scripts/dual-export-probes.ts` 覆盖全部 5 套 `v36-dual` 旗舰同机 3 轮基准；
3. 升级 `scripts/check-architecture.ts` 接入 `audit:semantics` 永久语义质量守卫（并更新编译器零特判守卫的禁用标识列表覆盖 `edith` / `quadrupole` / `kinetic-loaders`）；
4. 适配既有回归门禁（如 `verify_v36_phase2_gate.ts` 中若硬编码组件数 `=== 20` 或 `v36-dual === 2` 的地方升级为健康兼容断言，绝不弱化任何安全红线！）；
5. 编写全动态端口重生总门禁 `tests/verify_v36_rebirth_gate.ts`（`VG-RB-01` ~ `VG-RB-10`，含**旧版 `template.html` vs 新版 `v36-dual` 同屏对照实拍**与**契约修改实时驱动生成内容验真**！）。

## 2. 独占写白名单（越界 1 行即判违规）

- **允许新建与修改**：
  - `apps/workbench/templates/v34/manifest.json`
  - `scripts/check-architecture.ts`
  - `scripts/template-agnostic.ts`
  - `scripts/benchmark-dual-export.ts`
  - `scripts/dual-export-probes.ts`
  - `tests/**`
- **绝对禁止触碰**：`packages/**`、`apps/workbench/templates/v34/*/contract.json`、`apps/workbench/templates/v34/*/template.html`、`skills/**`、根 `package.json`、`scripts/audit-flagship-semantics.ts`、任何只读旧仓。

## 3. 详细技术规格（零省略）

1. **`apps/workbench/templates/v34/manifest.json`**：
   - 将以下 3 项的 `format` 升格为 `"v36-dual"`、`witnessFile` 先设为 `null`（由总管集成执行 `pnpm sign:manifest` 自动签发回写 `"witness.json"`），同步其规则数（Edith `12/12`、Quadrupole `18/18`、Kinetic Loaders 18 `14/14` 或按实际激活域规则数）；保持总计 `count: 32` 与 `sortOrder` 不变。
2. **`scripts/template-agnostic.ts` & `scripts/check-architecture.ts`**：
   - 扩充编译器/引擎零模板硬编码守卫正则，同时禁止 `edith` / `quadrupole` / `kinetic-loaders-gallery` 等任何单旗舰 ID 硬编码；
   - 在 `scripts/check-architecture.ts` 新增调用 `auditFlagshipSemantics()`（来自 `scripts/audit-flagship-semantics.ts`），强制全部 `v36-dual` 旗舰语义健康分 100/100 才允许架构检查通过！
3. **`scripts/dual-export-probes.ts` & `scripts/benchmark-dual-export.ts`**：
   - 为 `flagship-edith-monitor`、`flagship-quadrupole-field`、`flagship-kinetic-loaders-18` 分别补充精准的首屏锚点、真实交互响应探针与 FLIP 切换探针（输出 `edith-dual-bench.json`、`quadrupole-dual-bench.json`、`kinetic-loaders-dual-bench.json`），兼容 Veltrix & Talmo 原有基准报告格式。
4. **既有门禁健康兼容核查**：
   - 检查 `tests/verify_v36_phase2_gate.ts`、`tests/verify_v36_mcp_gate.ts`、`tests/v36-phase2-*.ts` 中任何写死 `components.length === 20` 或 `dual.length === 2` 的断言，平滑升级为 `>= 20` / `>= 2`（并在 `verify_v36_rebirth_gate.ts` 中精确断言 `components.length === 23` 与 `dual.length === 5`），保证历史回归 0 误杀、新门禁严丝合缝！
5. **新建 `tests/verify_v36_rebirth_gate.ts`**：
   - 完整实现 `SPEC_VERIFY_GATE.md` §2 的 **`VG-RB-01` ~ `VG-RB-10`** 全部 10 项全动态端口真机门禁，包括：
     - 契约 `atoms.narrative` 修改 → 重编离线 HTML 与 React 工程 → 真机验证新文案实时渲染（`VG-RB-03`）；
     - 3 套重做旗舰各自脱壳空白目录 `tsc --noEmit && vite build`（`VG-RB-04`）；
     - Edith、Quadrupole（含 Stage 0 & Stage 1 WebGL2 切换 + `<20ms` SVG 降级）、Kinetic Loaders 18 全链路双产物等价回放 + 锁区漂移拒收 + 离线验签（`VG-RB-05/06/07`）；
     - 旧版 `template.html` 的 `legacy_1440.png` 与新版 5 态高清 PNG 同目录落盘供总管与用户同屏肉眼对照（`VG-RB-10`）。

## 4. 局部自检命令

```powershell
git diff --stat
```

## 5. 完成交付标准

- 全部改动严格位于白名单内，零模板硬编码，提交干净 commit 后汇报 `orca orchestration worker-done`。
