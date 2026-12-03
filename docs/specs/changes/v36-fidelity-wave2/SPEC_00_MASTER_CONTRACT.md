# SPEC_00 · 开物 v3.6 高保真视觉复原 Wave 2 总契约（`v36-fidelity-wave2`）

- **Status**: `Done`（终局验收 `ALL PASS` · QA HEAD `69c3bf8` · 已合入 `main`）
- **Completed At**: `2026-12-03`（`fid2-03=f3d088e`, `fid2-04=2769a30`, `fid2-01=e2e1ddc`, `fid2-02=844f01e+c78e6d1`, 12 套重签与目录同步 `69c3bf8`）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（保持 20 处 TS/Skill/Rust 版本标记一致）
- **Git Baseline**: `main`（承接 Wave 1 终局基线 `a7e288d`，工作台去漂白与 `ExactGlyphReel` 默认隐藏调试徽章已落地）
- **Execution Architecture**: **扁平满编 5 分支（4 路互斥施工 × 每路 3 套 = 12 套 + 1 路专职批评与肉眼审图验收官 `qa-v36-fidelity-wave2` 做完就验）**。

---

## 1. 核心目标与 Wave 2 四路分组矩阵

Wave 2 一次性清零全仓**剩余全部 3 套 P0 重灾区 + 9 套核心 P1 旗舰（合计 12 套）**，每套必须严格以零字节未改动的原版 `apps/workbench/templates/v34/<id>/template.html` 以及 `D:\gemini库\开物v3.3\cases\*\frames\` / `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-*.png` 为像素级真源，100% 恢复原版构图、玻璃/暗黑/霓虹/3D 材质与排版呼吸感。

| 分支名 | Agent / 模型 / 强度 | 负责 3 套旗舰 | 独占白名单 | 严禁触碰黑名单 |
| :--- | :--- | :--- | :--- | :--- |
| `fid2-01-screen-pool-charts` | `codex / gpt-6.2-sol / max` | `v34-screen-studio` (P0)<br>`v34-poolsuite-os` (P0)<br>`v34-data-charts-12` (P0) | `packages/registry/src/components/screen-studio-editor/**`<br>`packages/registry/src/components/poolsuite-retro-desktop/**`<br>`packages/registry/src/components/data-charts-gallery/**`<br>`apps/workbench/templates/v34/v34-screen-studio/contract.json`<br>`apps/workbench/templates/v34/v34-poolsuite-os/contract.json`<br>`apps/workbench/templates/v34/v34-data-charts-12/contract.json` | 32 份 `template.html`、所有 `witness.json`、其他组件目录、`apps/workbench/src/**`、`apps/workbench/server/**`、`rust/**` |
| `fid2-02-haven-refract-atelier` | `codex / gpt-6.2-sol / max` | `v34-haven-admin` (P1)<br>`v34-refract-crm` (P1)<br>`flagship-atelier-os` (P1) | `packages/registry/src/components/haven-admin-workspace/**`<br>`packages/registry/src/components/refract-crm-workspace/**`<br>`packages/registry/src/components/atelier-os-workspace/**`<br>`apps/workbench/templates/v34/v34-haven-admin/contract.json`<br>`apps/workbench/templates/v34/v34-refract-crm/contract.json`<br>`apps/workbench/templates/v34/flagship-atelier-os/contract.json` | 同上 |
| `fid2-03-linear-axiom-kinetix` | `codex / gpt-6.2-sol / max` | `v34-linear-workspace` (P1)<br>`v34-axiom-hud` (P1)<br>`flagship-kinetix-studio` (P1) | `packages/registry/src/components/linear-issue-workspace/**`<br>`packages/registry/src/components/axiom-telemetry-hud/**`<br>`packages/registry/src/components/kinetix-compute-studio/**`<br>`apps/workbench/templates/v34/v34-linear-workspace/contract.json`<br>`apps/workbench/templates/v34/v34-axiom-hud/contract.json`<br>`apps/workbench/templates/v34/flagship-kinetix-studio/contract.json` | 同上 |
| `fid2-04-loaders-moments-scrolltide` | `codex / gpt-6.2-sol / max` | `flagship-kinetic-loaders-18` (P1)<br>`v34-ui-moments-36` (P1)<br>`flagship-scrolltide-3d` (P1) | `packages/registry/src/components/kinetic-loaders-gallery/**`<br>`packages/registry/src/components/ui-moments-matrix/**`<br>`packages/registry/src/components/scrolltide-tactile-studio/**`<br>`apps/workbench/templates/v34/flagship-kinetic-loaders-18/contract.json`<br>`apps/workbench/templates/v34/v34-ui-moments-36/contract.json`<br>`apps/workbench/templates/v34/flagship-scrolltide-3d/contract.json` | 同上（及 `industrial-kinetic-loaders/**` 共享原语非必要不动） |
| `qa-v36-fidelity-wave2` | `antigravity`（`--keep-open`） | 滚动审查合入 4 路 + 统一重建/同步 Rust 目录 + 重签 12 套 `witness.json` + **动态端口原生 Rust 工作台 12 套实拍肉眼对照审图** | 4 路合并结果 + `rust/assets/registry-catalog.json` + 12 份 `witness.json` | 32 份 `template.html`、`apps/workbench/server/**`、`rust/crates/**` |

---

## 2. 全局不可违背红线（命中任意 1 条即 QA `REJECT`）

1. **全仓 32 份历史 `apps/workbench/templates/v34/*/template.html` 零字节不可修改**。
2. **彻底清除侵入式顶栏外观控件条，同时 100% 保留 `SET_PARAMS` 实时联动**：
   - 严禁在原版极简/玻璃/深色顶栏硬塞明暗切换钮 + 色板圆点/下拉 + 布局分段条破坏构图（唯 `v34-poolsuite-os` 原版菜单栏本身即含 `Malibu Peach / Tokyo Mint / Platinum 9` 复古文字 Tab，须 1:1 复原该复古 Tab）；
   - 所有组件仍须通过 props（`theme` / `palette` / `layout`）100% 响应工作台右侧检查器 `SET_PARAMS` 实时切换，且三套色板 × 双明暗模式无 WCAG V-02 对比度违规；
   - 若某旗舰需在页面内保留外观调节入口，一律移至页面最底部低存在感尾条或既有设置抽屉/弹窗内，严禁污染首屏 `1440×900` 构图。
3. **100% 离线零外链（`GN-05`）**：严禁引入任何 `http://` / `https://` 外部图床、字体或脚本链接。
4. **SwiftShader 性能与 `UI-03` 稳定防线（承接 Wave 1 经验）**：
   - 毛玻璃系列（Haven / Refract / Atelier OS）仅外层壳体/侧栏与主玻璃窗使用 `backdrop-filter`，严禁给内层多张子卡片重复嵌套 `backdrop-filter`；
   - 折叠侧栏与切换过渡动画时长收敛至 `180ms~220ms`，滚轮/微动效收敛至 `<= 300ms` 且遵守 `prefers-reduced-motion: reduce` 零 rAF，防止 `UI-03` 因果回放稳定判定超时。
5. **保持全部契约、语义与双产物门禁零退化**：
   - 所有改动旗舰 `auditContractSemantics(strict=true) === 100/100`，零裸 `eu_L*` 名称、严格 `L0→L5` 连续层级、全部 `data-eu-id` 唯一可见挂载、全部 `replayPlan` 因果边 100% 通过、三断点（`1440×900` / `768×1024` / `390×844`）零横向溢出；
   - **施工分支严禁提交 `witness.json` 或 `rust/assets/registry-catalog.json`**（本地若用 `pnpm sign:manifest -- --project ...` 实测，测完务必 `git checkout -- apps/workbench/templates/v34/*/witness.json`，由 `qa-v36-fidelity-wave2` 在集成分支统一同步与重签）。
