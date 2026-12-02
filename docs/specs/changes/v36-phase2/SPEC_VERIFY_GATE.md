# SPEC_VERIFY_GATE — 开物 v3.6 Phase 2 全量验收与双旗舰审美审图清单

> **执行者**：`ctrl-v36-phase2`（管控与验收总管）  
> **通过门槛**：以下全部 10 条自动化命令退出码均为 `0` + 双旗舰肉眼审图通过 + 临时工作台真实 HTTP 入口实测通过 + 三处只读旧仓零改动。

---

## 1. 全量自动化验证命令（严格按顺序执行）

| 序号 | 命令 | 必达验收标准 |
| --- | --- | --- |
| 1 | `pnpm typecheck` | 全仓 **16/16 包**（原 14 包 + `@kaiwu/theme-engine` + `@kaiwu/layout-engine`）0 Error |
| 2 | `pnpm test` | 全仓所有测试包 0 失败（含 `theme-engine`、`layout-engine`、`core-contracts`、`kernel`、`domain-3d`、`verifier`、`registry` 20 组件、`compiler` 双旗舰与零特判等） |
| 3 | `pnpm build` | 前端工作台构建退出 0，无 `node:*` 泄漏 |
| 4 | `pnpm check:arch` | 全部架构守卫通过：32 模板 1:1、模块行数 ≤550L、新增 **`packages/compiler/src/**` 0 模板/旗舰硬编码特判守卫**通过、`theme-engine`/`layout-engine` 0 模板特判守卫通过 |
| 5 | `pnpm sign:manifest` | 同时签发 `flagship-veltrix-revenue/witness.json` 与 `flagship-talmo-studio/witness.json`（每套含 standalone + react 两份 Tier 2 Ed25519 证据，离线验签通过，trustRootKeyId 一致） |
| 6 | `pnpm bench:dual` | 同时完成 `flagship-veltrix-revenue` 与 `flagship-talmo-studio` 两套迥异旗舰的 `legacy-vanilla` vs `v36-react-csr` vs `v36-react-prerender` 同机 3 轮交错实测，0 控制台错、0 外链请求，FP ≤ 2000ms、FI ≤ 2500ms、FLIP p95 ≤ 40ms，且分别写入 `.kaiwu-data/benchmarks/veltrix-dual-bench.json` 与 `.kaiwu-data/benchmarks/talmo-dual-bench.json` |
| 7 | `pnpm verify:gate:w12` | 历史 Wave 1-2 门禁 **14/14 PASSED**（0 回归） |
| 8 | `pnpm verify:gate:w34` | 历史 Wave 3-4 门禁 **12/12 PASSED**（0 回归） |
| 9 | `pnpm verify:gate` | Phase 2 专属门禁 `tests/verify_v36_phase2_gate.ts` **10/10 PASSED**（详列见 §2） |
| 10 | 真实 HTTP 入口实测 | 在动态端口（不干扰常驻 4360/4361）拉起真实 `startWorkbenchServers`，实测 `/api/v1/health` 返回 `version: "3.6.0-phase2"`、`registeredRules: 20`、`registryCount: 20`，`/api/v1/projects` 返回 32 套（其中 `flagship-veltrix-revenue` 与 `flagship-talmo-studio` 均为 `v36-dual` + `witness.json`），`/preview/flagship-talmo-studio` 与 `/preview/flagship-veltrix-revenue` 均为 HTTP 200、严格 CSP、0 console error，随后优雅停服 |

---

## 2. Phase 2 专属门禁明细（`tests/verify_v36_phase2_gate.ts` · `VG-P2-01` ~ `VG-P2-10`）

- **`VG-P2-01`（旧仓与原始基准零污染）**：三处历史只读旧仓（v3.3 HEAD、v3.5 HEAD+status、Scrolltide SHA-256）及 `flagship-veltrix-revenue/template.html`、`flagship-talmo-studio/template.html` 哈希首尾完全一致。
- **`VG-P2-02`（独立引擎包零特判跨双旗舰复用）**：源码静态扫描确认 `packages/theme-engine/src/index.ts` 与 `packages/layout-engine/src/index.ts` 零模板专属标识符；实证 Veltrix 与 Talmo 均消费同一套 `@kaiwu/theme-engine`（`@property` 注册）与 `@kaiwu/layout-engine`（WAAPI FLIP），且两者在真实 Chromium 均可顺滑切换色板/双模与触发 WAAPI 布局过渡。
- **`VG-P2-03`（编译器零模板特判与脱壳独立编译）**：源码扫描确认 `packages/compiler/src/**` 无任何 `veltrix`/`talmo`/`WEBGL_REGISTRY_IDS` 硬编码；分别对 `flagship-veltrix-revenue` 与 `flagship-talmo-studio` 执行 `compileProjectScaffold`，导出至空白临时目录后不含任何 `from '@kaiwu/...'` 导入，且脱离 monorepo 独立执行 `tsc --noEmit && vite build` 均退出 0。
- **`VG-P2-04`（20 枚活体组件全量 390px + `KT-01/02` 门禁）**：验证 `@kaiwu/registry` 精确注册 20 枚组件（含 6 大反哺原语 + Talmo），对全部 6 枚新增原语在真实 Chromium 执行 min/default/max 参数极值与 390px 视口检测，0 水平溢出、0 控制台错误、0 禁用文案、0 外链请求、0 全局样式泄漏。
- **`VG-P2-05`（`Exact-Glyph-Rect` 零畸变真机实测）**：在真实 Chromium 渲染 `@kaiwu/exact-glyph-reel`，对滚动前后及数字切换态通过 `document.createRange()` 测量字形精确几何，实测宽度/高度/中心坐标偏差 `dW / dH / dX / dY <= 0.05px`，`span::before` 伪元素零多余文本节点，且 `prefers-reduced-motion: reduce` 下直接零动画落位。
- **`VG-P2-06`（18 款工业加载器 + 单 rAF + `still` 减动效真机实测）**：在真实 Chromium 渲染 `@kaiwu/industrial-kinetic-loaders`，核实 18 款独立 SVG（`viewBox="0 0 96 72"`）完整渲染、0 外链、切倍速/选中导出纯 CSS 64 帧字符串有效，且 `prefers-reduced-motion: reduce` 下立即切入 `still` 静态代表帧、无运行中动画。
- **`VG-P2-07`（单 WebGL2 预算分级 Stage 0 & Stage 1 + 探针资源追踪 + `<20ms` SVG 降级）**：
  - 使用 `@kaiwu/single-pass-webgl2-stage` 分别构建 `renderBudgetTier: 'shader_single_pass'` 与 `renderBudgetTier: 'instanced_mesh'` 契约并在真实 Chromium 跑 `verifier.runIsolated`；
  - 证实 `S3D-01` 均为单活跃 WebGL2 Context（`activeContexts === 1`）、隐藏停绘 `pausedWhenHidden === true`、`undisposedResourcesDelta === 0`（含 VAO/FBO/RBO/Buffer/Texture 追踪）、`contextLostFallbackVisible === true` 且 `contextLostFallbackMs <= 50`（组件目标 `<20ms` 瞬切 SVG 降级）；
  - 反例证伪：在 `shader_single_pass` 档注入超限绘制调用（如 `> 4` draw calls）被 `S3D-02` 精准 `FAIL` 阻断；同一绘制次数（如 `8` draw calls）在 `instanced_mesh` 档合法通过；在 `instanced_mesh` 档超限（`> 24` under `flagship_strict_v36`）被 `S3D-02` 精准 `FAIL` 阻断。
- **`VG-P2-08`（`flagship-talmo-studio` 双产物离线等价回放 + 签发验签 + 双旗舰基准核验）**：
  - `flagship-talmo-studio` 独立 `tsc/vite` React 构建与单文件离线 HTML（含内联 WOFF2、0 外链）通过完全等价的 Tier 2 因果回放（含主题切换、实时搜索筛选、新建排程弹窗打开与 `Escape` 焦点还原、任务拖拽/键盘调整与撤销）；
  - 离线校验 `apps/workbench/templates/v34/flagship-talmo-studio/witness.json` 与重编字节 100% 匹配并过 Ed25519 验签；
  - 核验 `.kaiwu-data/benchmarks/talmo-dual-bench.json` 与 `veltrix-dual-bench.json` 全部字段与性能预算。
- **`VG-P2-09`（Talmo 锁区几何漂移拒收与作用域 CSS 护栏）**：
  - 对 `flagship-talmo-studio` 开放区域打合法 `@scope` 样式补丁确认不穿透 `LOCKED` 节点 `eu_L2_tm_kpi_strip` 与 `eu_L2_tm_next_up`；
  - 模拟触碰锁区或引发锁区几何漂移的补丁被后端 `422 LOCKED_GEOMETRY_DRIFT` 拒收并保留原修订。
- **`VG-P2-10`（双旗舰 5 态高清截图落盘与摘要核验）**：
  - 自动采集并落盘 `flagship-talmo-studio`（`.kaiwu-data/visual-review/flagship-talmo-studio/phase2-<id>/`）与 `flagship-veltrix-revenue`（`.kaiwu-data/visual-review/flagship-veltrix-revenue/phase2-<id>/`）各 5 张哈希 PNG（`1440_default`、`1440_interactive`、`1440_alt_theme`、`768_tablet`、`390_mobile`）与 `visual-report.json`，全部 PNG 头、尺寸与 SHA-256 严格一致且 5 态画面彼此不重复。

---

## 3. 双旗舰肉眼审图清单（`ctrl-v36-phase2` 必须使用 `read_file` 亲眼核查）

1. **`flagship-talmo-studio`（建筑工作室排程台）**：
   - `1440_default.png`：浅色建筑纸张感（`#F4F3EF` 底色 + `#FFFFFF` 纯白卡片 + `#121212` 克制黑墨 + `#1F8A5B` 森林绿点缀），顶栏紧凑克制（≤10% 视口高），KPI 摘要条清晰，08:00–19:00 甘特时间轴 6 名成员排程泳道整齐不重叠，SVG 贝塞尔依赖连线优雅精准，右侧 Next Up 议程列表完整对齐；
   - `1440_interactive.png`：视图/搜索筛选或新建排程弹窗激活态清晰可读、无遮挡错位；
   - `1440_alt_theme.png`：深色模式（`#0E0F11` / `#16181C` / `#34D399`）质感锐利、文字与卡片对比度清透；
   - `390_mobile.png`：移动端垂直堆叠优雅，零水平裁剪、零按钮挤压。
2. **`flagship-veltrix-revenue`（抽包重接零回归核验）**：
   - `1440_default.png`、`1440_alt_theme.png`、`390_mobile.png`：确认抽离 `@kaiwu/theme-engine`、`@kaiwu/layout-engine`、`@kaiwu/segmented-arc-gauge` 与 `@kaiwu/rounded-stacked-bars` 后，三列齐底、分段弧形仪表、圆角堆叠柱状图、Ember 暖光 Hero 与浅色模式对比度与 Phase 1 相比 **零视觉回归**。
