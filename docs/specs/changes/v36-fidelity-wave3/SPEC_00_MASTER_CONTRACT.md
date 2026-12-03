# SPEC_00 · 开物 v3.6 高保真视觉复原 Wave 3 收官总契约（`v36-fidelity-wave3`）

- **Status**: `Done`（终局验收 `ALL PASS` · QA HEAD `474e7e3` · 已合入 `main` · 全仓 32/32 满贯封板）
- **Completed At**: `2026-12-03`（`fid3-04=161d2b2`, `fid3-03=4aa294c`, `fid3-02=b1acd90`, `fid3-01=d7a4bbc`, 10 套重签与目录同步 `474e7e3`）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（保持 20 处 TS/Skill/Rust 版本标记一致）
- **Git Baseline**: `main`（承接 Wave 1 + Wave 2 全部 19 套 P0/P1 高保真与工作台去漂白终局基线）
- **Execution Architecture**: **扁平满编 5 分支（4 路互斥施工 × 共 10 套 = 最后 9 套 P1/P2 + 1 套 S 档顶栏补洞 + 1 路专职审图与全仓收官验收官 `qa-v36-fidelity-wave3` 做完就验）**。

---

## 1. 核心目标与 Wave 3 四路分组矩阵（收清全仓 32 / 32 高保真满贯）

Wave 3 彻底扫清全仓最后 9 套 P1/P2 视觉与配色偏差，并顺手净化 S 档 `flagship-spatial-editorial` 顶栏残留的 7 枚侵入图标钮，达成 **全仓 32 / 32 套零侵入顶栏、零默认漂白、零调试标泄露、100% 离线高保真满贯**。

| 分支名 | Agent / 模型 / 强度 | 负责旗舰 | 独占白名单 | 严禁触碰黑名单 |
| :--- | :--- | :--- | :--- | :--- |
| `fid3-01-rauno-resend-raycast` | `codex / gpt-6.2-sol / max` | `v34-rauno-craft` (P1)<br>`v34-resend-dev` (P1)<br>`v34-raycast-cmd` (P2) | `packages/registry/src/components/rauno-craft-lab/**`<br>`packages/registry/src/components/resend-dev-console/**`<br>`packages/registry/src/components/raycast-command-hud/**`<br>`apps/workbench/templates/v34/v34-rauno-craft/contract.json`<br>`apps/workbench/templates/v34/v34-resend-dev/contract.json`<br>`apps/workbench/templates/v34/v34-raycast-cmd/contract.json` | 32 份 `template.html`、所有 `witness.json`、`manifest.json`、其他组件目录、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**` |
| `fid3-02-nothing-fluxbeam-aether` | `codex / gpt-6.2-sol / high` | `v34-nothing-dot` (P2)<br>`fluxbeam-kinetix` (P2)<br>`flagship-spatial-editorial` (S 顶栏补洞) | `packages/registry/src/components/nothing-dot-hud/**`<br>`packages/registry/src/components/fluxbeam-kinetix-workspace/**`<br>`packages/registry/src/components/aether-spatial-editorial/**`<br>`apps/workbench/templates/v34/v34-nothing-dot/contract.json`<br>`apps/workbench/templates/v34/fluxbeam-kinetix/contract.json`<br>`apps/workbench/templates/v34/flagship-spatial-editorial/contract.json` | 同上 |
| `fid3-03-family-amie` | `codex / gpt-6.2-sol / high` | `v34-family-fluid` (P2)<br>`v34-amie-collab` (P2) | `packages/registry/src/components/family-wallet-workspace/**`<br>`packages/registry/src/components/amie-collab-workspace/**`<br>`apps/workbench/templates/v34/v34-family-fluid/contract.json`<br>`apps/workbench/templates/v34/v34-amie-collab/contract.json` | 同上 |
| `fid3-04-weeksync-daylight` | `codex / gpt-6.2-sol / high` | `v34-weeksync-paper` (P2)<br>`v34-daylight-eink` (P2) | `packages/registry/src/components/weeksync-paper-workspace/**`<br>`packages/registry/src/components/daylight-eink-workspace/**`<br>`apps/workbench/templates/v34/v34-weeksync-paper/contract.json`<br>`apps/workbench/templates/v34/v34-daylight-eink/contract.json` | 同上 |
| `qa-v36-fidelity-wave3` | `antigravity`（`--keep-open`） | 滚动审查合入 4 路 + 同步 Rust 目录 + 重签 10 套 `witness.json` + **10 套实拍肉眼对照审图 + 全仓 32/32 终局门禁与 MCP 8/8 验证** | 4 路合并结果 + `rust/assets/registry-catalog.json` + 10 份 `witness.json`（及合理同步的 `manifest.json`） | 32 份 `template.html`、`apps/workbench/server/**`、`rust/crates/**` |

---

## 2. 全局不可违背红线（Wave 1 & Wave 2 实战铁律固化）

1. **全仓 32 份 `apps/workbench/templates/v34/*/template.html` 零字节不可修改**。
2. **外观控件 `<Appearance>` 必须完整下沉至页面最底部低存在感尾条，绝不可裸删 DOM！**
   - 原因：`tests/v36-rebirth-browser.ts` 强映射 `#fm/rs/ry/nd/rn/am/ws/dl/fb/ae-theme-toggle`，`scripts/dual-export-probes.ts` 强依赖 `button[data-layout-choice="<layout>"]`；
   - 因此严禁删除这些按钮的 DOM，而是将其从 `<header>` / 首屏 intro 移至页面最底部的低存在感 `<footer>` / 尾条中（离开首屏 `1440×900` 构图），同时 100% 保持 props / `SET_PARAMS` 实时联动与双主题/三色板零 WCAG V-02 违规；
   - 若 `<Appearance>` 挂载了正式 EU（如 `eu_L3_rn_appearance`, `eu_L2_rs_appearance`, `eu_L3_ry_appearance`, `eu_L3_nd_appearance`），必须同步校正对应 `contract.json` 中的 `parentId` 与连续 `L0→L5` 层级，保持 `auditContractSemantics(strict=true) === 100/100`。
3. **严格维持每套 Token 数量零变化（全部 9 套 P1/P2 必须严格保持 `20` 枚注册 Token，满足 `packages/registry/tests/registry.test.ts:497` 强断言！）**，`flagship-spatial-editorial` 亦维持其原有注册 Token 数量零增删。
4. **FLIP 与过渡动画性能防线（防 SwiftShader `UI-03` 1200ms 超时）**：
   - 将 9 套中现有的 `durationMs: 460` 统一收敛至 `180ms~210ms`；
   - 严禁新增大面积全视口重度 `backdrop-filter`；严格遵守 `prefers-reduced-motion: reduce` 零 rAF；
   - 100% 离线零外链 `http(s)://`（`GN-05`）。
5. **施工分支严禁提交 `witness.json`、`manifest.json` 或 `rust/assets/registry-catalog.json`**（本地用 `pnpm sign:manifest -- --project ...` 实测完毕后务必用 `git checkout -- apps/workbench/templates/v34/` 还原 `witness.json` 与 `manifest.json`，由 `qa-v36-fidelity-wave3` 在终局统一同步与重签）。
