# SPEC_VERIFY_GATE · 统一自动化与实机验收门禁清单（`v36-batch2-full-upgrade`）

> 由管控与验收 AGY（`ctrl-v36-batch2-full`）在 Wave 1 + Wave 2 全部 7 路施工分支合入集成分支后，**统一执行一次并逐条记录实测结果**。全部 14 项必须 **100% PASS（退出码 0）** 才允许汇报 Master 合入 `main`。

| 门禁编号 | 验收项 | 精确执行命令 / 判定方式 | 必须满足的客观通过断言 |
|---|---|---|---|
| **VG-01** | 三处只读旧仓 & 全部 32 份 `template.html` 零污染 | `git diff --name-only main..HEAD -- '**/template.html'` + 核对 8 套 `v36-dual` `template.html` 规范化 LF SHA-256 + 核对 `v3.3` / `v3.5` / `Scrolltide` 基线 | 输出为空（0 份 `template.html` 改动）；全部 8 个冻结 SHA-256 与 3 处旧仓基线 100% 匹配 |
| **VG-02** | 全仓 TypeScript 编译 | `pnpm typecheck` | 退出码 0，16/16 包零错误 |
| **VG-03** | 全仓单元测试 | `pnpm test` | 退出码 0，含 `registry.test.ts`（27 组件 / 8 壳层）、`core-contracts`（裸名校验）、`workbench`（6 档色阶）全绿 |
| **VG-04** | 全仓构建 | `pnpm build` | 退出码 0，零报错 |
| **VG-05** | 8 套 `v36-dual` 语义审计 | `pnpm audit:semantics` | 退出码 0，全部 **8/8** `v36-dual` 旗舰（含 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm`）均为 **100/100 Pass** |
| **VG-06** | 全仓 19 项架构硬守卫 | `pnpm check:arch` | 退出码 0，全部 19/19 `[PASS]`：含 32 目录对齐、32 模板 EU 严格连续性、**32 模板 0 裸 `eu_L*_` 展示名**、所有 server 模块行数 ≤ 上限、compiler/engine 零特判（含 `code-xr/haven/refract`）、18 处版本标记全一致、10 MCP 工具、8 套 `v36-dual` 100/100 |
| **VG-07** | 8 套 `v36-dual` 双产物 Ed25519 签发与离线验签 | `pnpm sign:manifest` | 退出码 0，8/8 `[PASS]` 均生成含 offline + react 双 Tier 2 离线验签的 `witness.json`，且变更已干净 commit |
| **VG-08** | 8 套同 `runId` 双轨性能基准 | `pnpm bench:dual` | 退出码 0，单次调用生成全部 8 份报告且所有 FLIP / 首帧 / 首交互预算全绿 |
| **VG-09** | Wave 1-2 / Wave 3-4 / Phase 2 历史门禁全回归 | `pnpm verify:gate:w12`、`pnpm verify:gate:w34`、`pnpm verify:gate:p2` | 全部退出码 0，零回归 |
| **VG-10** | MCP 10 工具 Stdio 协议门禁 | `pnpm verify:gate:mcp` | 退出码 0，8/8 全绿 |
| **VG-11** | Rebirth + Batch 2 主门禁 | `pnpm verify:gate` | 退出码 0，全部门禁全绿：覆盖 27 组件、8 套 `v36-dual`、3 套 Batch 2 旗舰双产物 Tier 2 验真 + 侧栏全 L4 路由点击 + 锁区漂移 422 拒收 + `v34-code-xr` 叙事直驱 + 8 套同 `runId` 基准 + 8 套五态实拍 |
| **VG-12** | 动态端口工作台实机交互与 L4 侧栏联动验真 | 启动动态端口（`controlPort: 0, previewPort: 0`，绝不碰 `4360/4361`）工作台，Playwright 打开控制域页面，依次切至 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 与 `v34-ui-moments-36` | 1. 左侧 EU 树 0 处 `eu_L*_` 裸名、0 错级红标、0 同级模糊重名、L0–L5 图例及 6 档色阶渲染正常；2. 在 `v34-code-xr` 预览 iframe 内实机点击第 3 个侧栏图标（`👥 团队成员`）以及其余路由图标，左侧 EU 树 `aria-selected="true"` 精准命中 `eu_L4_cx_route_team`（`L4 团队成员`）等对应独立 `L4` 节点；3. 在 `v34-haven-admin` 与 `v34-refract-crm` 同理验证任意侧栏图标点击精准命中对应独立 `L4` 节点；4. 0 控制台报错、0 页面未捕获异常、0 HTTP >= 400 |
| **VG-13** | 肉眼审图签核 | 使用 `read_file` 亲自逐张查看动态端口实拍截图（`v34-code-xr` 桌面/点中团队路由态、`v34-haven-admin`、`v34-refract-crm`、`v34-ui-moments-36`）与 `verify:gate` 产出的 Batch 2 五态实拍截图 | 确认 6 档 EU 色阶肉眼辨识清晰、折光玻璃视觉质感精致、文字对比度清晰、0 截断/0 重叠/0 水平溢出、无白屏/坏图 |
| **VG-14** | 仓库洁净与工作树纪律 | `git status --short` + 检查未追踪 `.kaiwu-data` | 工作区完全干净，未提交任何 `.kaiwu-data`、截图或临时脚本，且全部 Wave 1/2 下级施工分支与 worktree 已释放清理 |
