# SPEC_VERIFY_GATE — `v36-eu-level-integrity` 全量验收标准

> **执行者**：`ctrl-v36-eu-level-fix`（管控与验收总管）  
> **通过门槛**：全部 10 条自动化命令退出 `0` + 全部 32 份 `template.html` 零字节改动 + 三处旧仓零改动 + 动态端口实拍确认 `v34-code-xr`、`v34-poolsuite-os`、`flagship-edith-monitor` 左侧 EU 树等级严格连续递增。

| 序号 | 命令 | 必达验收标准 |
| --- | --- | --- |
| 1 | `pnpm typecheck` | 全仓 16/16 包 0 Error |
| 2 | `pnpm test` | 全仓 15/15 测试包 0 失败（含 `core-contracts`、`kernel`、`compiler`、`mcp-server`、`workbench` 等新增 EU 等级跳级/同级/倒挂反例单测） |
| 3 | `pnpm build` | 前端工作台构建退出 0 |
| 4 | `pnpm audit:semantics` | 全部 5 套 `v36-dual` 旗舰 100/100 PASS（含新增 `levelContinuity` 满分检查） |
| 5 | `pnpm check:arch` | 全部架构守卫全绿，含新增 **`[PASS] All 32 templates satisfy strict EU level continuity (L0 -> L1 -> ... <= L5)`** |
| 6 | `pnpm sign:manifest` | 5 套 `v36-dual` 旗舰（含层级校正后的 `flagship-edith-monitor`）全部双产物 Tier 2 Ed25519 签发并离线验签通过 |
| 7 | `pnpm verify:gate:w12` | Wave 1-2 门禁 **14/14 PASSED**（含 `VG-36-03` 覆盖非法层级跳级/倒挂拦截） |
| 8 | `pnpm verify:gate:w34` | Wave 3-4 门禁 **12/12 PASSED** |
| 9 | `pnpm verify:gate:p2` & `pnpm verify:gate:mcp` | Phase 2 门禁 **10/10 PASSED** + MCP 门禁 **8/8 PASSED** |
| 10 | `pnpm verify:gate` | Rebirth 总门禁 **10/10 PASSED**（含全部 5 份原始 `template.html` 与三处旧仓零改动验证） |
