# SPEC_VERIFY_GATE — `v36-flagship-semantics-rebirth` 全量验收与新旧同屏审美标准

> **执行者**：`ctrl-v36-flagship-rebirth`（管控与验收总管）  
> **通过门槛**：全部 12 条自动化命令退出 0 + 3 套重做旗舰新旧同屏肉眼审图确认“显著更优” + Veltrix & Talmo 零回归 + 三处只读旧仓与 5 份原始 `template.html` 零字节改动。

---

## 1. 全量自动化命令清单（12 条全绿）

| 序号 | 命令 | 必达验收标准 |
| --- | --- | --- |
| 1 | `pnpm typecheck` | 全仓 16/16 包 0 Error |
| 2 | `pnpm test` | 全仓 15/15 测试包 0 失败（含 23 枚组件、语义本体校验、契约内容透传与 MCP `semanticHealth`） |
| 3 | `pnpm build` | 工作台构建退出 0，0 `node:*` 泄漏 |
| 4 | `pnpm bump:version --check` | 全仓 18 处版本标记严格等于 `3.6.0-phase3` |
| 5 | `pnpm audit:semantics` | 全部 5 套 `v36-dual` 旗舰语义健康分 **100/100 PASS**（0 违规方言、100% `contentBrief`、`LOCKED` 全具 `lockRationale`、≥3 条可执行 `replayPlan`、3D 节点全具 `renderBudgetTier`） |
| 6 | `pnpm check:arch` | 全量架构守卫全绿（含版本一致、10 MCP 工具、编译器/引擎 0 模板特判、语义审计守卫） |
| 7 | `pnpm sign:manifest` | 5 套 `v36-dual` 旗舰（Veltrix、Talmo、Edith、Quadrupole、Kinetic Loaders 18）全部双产物 Tier 2 Ed25519 签发并离线验签通过 |
| 8 | `pnpm bench:dual` | 5 套旗舰全部完成 `legacy-vanilla` vs `v36-react-csr` vs `v36-react-prerender` 同机 3 轮基准，0 console error、0 外链、FP ≤ 2000ms、FI ≤ 2500ms、FLIP p95 ≤ 40ms |
| 9 | `pnpm verify:gate:w12` | Wave 1-2 门禁 **14/14 PASSED** |
| 10 | `pnpm verify:gate:w34` | Wave 3-4 门禁 **12/12 PASSED** |
| 11 | `pnpm verify:gate:p2` & `pnpm verify:gate:mcp` | Phase 2 门禁 **10/10 PASSED** + MCP 门禁 **8/8 PASSED** |
| 12 | `pnpm verify:gate` | 全新重生总门禁 `tests/verify_v36_rebirth_gate.ts` **10/10 PASSED**（详列 §2） |

---

## 2. `tests/verify_v36_rebirth_gate.ts` 10 项必验条款（`VG-RB-01` ~ `VG-RB-10`）

- **`VG-RB-01`（红线零污染）**：三处只读旧仓（v3.3、v3.5、Scrolltide）与全部 5 份原始旗舰 `template.html` SHA-256 首尾零改动。
- **`VG-RB-02`（语义本体与反例拦截）**：实测 `EUContractGraphSchema` 接受 5 套升级旗舰契约；注入 4 类非法语义反例（`LOCKED` 缺 `lockRationale`、空泛方言 `region.semantic`、`slotComposition` 悬空 EU ID、3D 节点缺 `renderBudgetTier`）均被精确拦截。
- **`VG-RB-03`（真·契约驱动内容生成闭环）**：修改 `flagship-edith-monitor` 与 `flagship-veltrix-revenue` 契约的 `atoms.narrative`（不改一行组件代码！）→ 分别编译为离线 HTML 与 React 工程 → 真机打开断言页面真实渲染出修改后的新标题与领域洞察文案，彻底证伪“契约与页面两张皮”！
- **`VG-RB-04`（编译器零特判与 5 旗舰脱壳独立编译）**：静态扫描 `packages/compiler/src/**` 无任何 5 套旗舰 ID 字面量；对 3 套新重做旗舰（Edith、Quadrupole、Kinetic Loaders 18）分别执行 `compileProjectScaffold` 导出至空白临时目录，断言 0 条 `from '@kaiwu/'` 残留并脱离 monorepo 真机执行 `tsc --noEmit && vite build` 全绿。
- **`VG-RB-05`（`flagship-edith-monitor` 全链路真机证伪）**：双产物等价 Tier 2 回放（流暂停/恢复、置信度筛选、Hall/Trace/Matrix FLIP 切换、Trace Inspector 焦点陷阱 + `Escape` 还原）、锁区漂移拒收（`LOCKED_GEOMETRY_DRIFT`）、`witness.json` 离线验签通过。
- **`VG-RB-06`（`flagship-quadrupole-field` 3D+Visual 18 规则真机证伪）**：单活跃 WebGL2 Context（`activeContexts === 1`）、Stage 0 `shader_single_pass` 与实时切换 Stage 1 `instanced_mesh` 均过 `S3D-02` 预算且 `undisposedResourcesDelta === 0`、隐藏停绘 `pausedWhenHidden === true`、`DOM_SYNCED_3D` 投影漂移 `<= 1px`、`<20ms` 等势线 SVG 降级、`V-01/02/03` 全过、`witness.json` 离线验签通过。
- **`VG-RB-07`（`flagship-kinetic-loaders-18` 全链路真机证伪）**：18 款 SVG 标本完整渲染、0 `region.semantic` 残留、Matrix/Compare/Blueprint FLIP 切换、点击标本打开代码抽屉验证 64 帧纯 CSS `@keyframes` 与 React 源码导出非空有效、`reduced-motion` 全切 `still` 静帧、`witness.json` 离线验签通过。
- **`VG-RB-08`（MCP `semanticHealth` 实机回查）**：经 Stdio 启动 `kaiwu-mcp` 调用 `kaiwu_project_inspect` 核验全部 5 套 `v36-dual` 旗舰均返回 `semanticHealth.score === 100`、`witnessVerifiedOffline === true`，且 `kaiwu_registry_search` 返回 23 枚组件。
- **`VG-RB-09`（5 旗舰性能基准达标）**：核验 `.kaiwu-data/benchmarks/` 下全部 5 份 `*-dual-bench.json`，0 报错、0 外链，全部满足 FP/FI/FLIP 预算。
- **`VG-RB-10`（新旧同屏对照 + 5 态高清截图落盘）**：为 3 套重做旗舰（Edith、Quadrupole、Kinetic Loaders 18）各落盘 **`legacy_1440.png`（旧版只读 HTML 基线实拍）** + 新版 5 态 PNG（`1440_default`、`1440_interactive`、`1440_alt_theme`、`768_tablet`、`390_mobile`）+ `visual-report.json`，并为 Veltrix & Talmo 落盘 5 态回归截图，全部 PNG 校验头/尺寸/SHA-256 与彼此差异均通过。

---

## 3. 新旧同屏肉眼审美终审清单（`ctrl-v36-flagship-rebirth` 必查）

1. **`flagship-edith-monitor`**（对比 `legacy_1440.png` vs 新版 4 态）：确认信息层次更锐利、多 Agent 因果轨迹图与 Token/Tool-Call 火焰条可读性极强、Exact-Glyph 延迟数字零抖动、深浅双模对比度清透、390px 移动端 0 挤压。
2. **`flagship-quadrupole-field`**（对比 `legacy_1440.png` vs 新版 4 态 + Low GPU）：确认实时四极场着色器光感与物理等势张力超越旧版、实时调谐台克制不遮挡画面、DOM 探针读数精准贴合、SVG 降级画质高级、390px 移动端优雅收束。
3. **`flagship-kinetic-loaders-18`**（对比 `legacy_1440.png` vs 新版 4 态）：确认 18 款工业物理标本排版具有 Dieter Rams / 瑞士仪器图谱质感、代码检视抽屉与 4 套工业色板切换惊艳、390px 两列自适应零裁剪。
4. **`flagship-veltrix-revenue` & `flagship-talmo-studio`**：确认补齐深语义与 `semanticContent` 透传后像素 0 回归。
