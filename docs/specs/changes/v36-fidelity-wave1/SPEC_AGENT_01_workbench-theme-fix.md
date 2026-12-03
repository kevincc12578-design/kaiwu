# SPEC_AGENT_01 · 根治工作台默认强漂白 Bug 与隐藏 ExactGlyphReel 调试徽章（`fid1-01-workbench-theme-fix`）

## 1. 任务唯一目标
1. 彻底根治开物工作台打开/切换任意项目时将 20+ 套深色旗舰强行漂白为 `light`（宣纸）模式的致命 Bug：让工作台外壳主题与预览画布默认主题完全解耦，项目一加载 **100% 保持该旗舰自身的原生默认明/暗主题**；
2. 将 `ExactGlyphReel` 的内部开发状态标签 `SETTLED · ≤0.05px` 默认隐藏（仅显式传 `showStatusBadge={true}` 时显示），彻底消除 `Code XR`、`Edith-1.1` 等业务卡片上的调试文字污染。

## 2. 文件边界
- **必读上下文（只读参考源）**：
  - `docs/specs/changes/v36-fidelity-wave1/SPEC_00_MASTER_CONTRACT.md`
  - `apps/workbench/src/App.tsx`、`components/TopBar.tsx`、`components/PreviewStage.tsx`、`lib/preview-channel.ts`
  - `packages/compiler/src/runtime-entry.tsx`、`packages/compiler/src/shell-styles.ts`
  - `packages/registry/src/components/exact-glyph-reel/index.tsx`、`manifest.ts`
- **独占白名单**：
  - `apps/workbench/src/App.tsx`
  - `apps/workbench/src/components/TopBar.tsx`
  - `apps/workbench/src/components/PreviewStage.tsx`
  - `apps/workbench/src/lib/preview-channel.ts`
  - `packages/compiler/src/runtime-entry.tsx`
  - `packages/registry/src/components/exact-glyph-reel/index.tsx`
  - `packages/registry/src/components/exact-glyph-reel/manifest.ts`
- **严禁触碰黑名单**：其他任何组件目录、所有 `templates/**`、`rust/**`、`apps/workbench/server/**`、`packages/core-contracts/**`。

## 3. 现状与精确代码锚点
- `apps/workbench/src/App.tsx:L76`：`const [theme, setTheme] = useState<'light' | 'dark'>('light');` —— 此前同时控制工作台外壳 `document.documentElement[data-theme]` 和发给 iframe 的 `simulation.theme`。
- `apps/workbench/src/components/PreviewStage.tsx:L94-L96`：`useEffect(() => { bridgeRef.current?.setSimulation(simulation); }, [simulation]);` + `preview-channel.ts` 握手成功后立即把缓存的 `pendingSimulation`（含 `theme: 'light'`！）发送给 iframe。
- `packages/compiler/src/runtime-entry.tsx:L172-L179, L220-L227`：收到 `SET_SIMULATION` 后无条件把 `simThemeChangedRef.current = true; setTheme(msg.theme);`，从而在页面刚加载完 1 毫秒内就把深色旗舰的 `data-theme="dark"` 覆盖成了 `data-theme="light"`！
- `packages/registry/src/components/exact-glyph-reel/index.tsx`：默认把 `SETTLED · ≤0.05px` 渲染在组件顶部/内部，导致业务 KPI 卡片出现难看的内部工程调试字样。

## 4. 精确改动契约（零省略）

### 4.1 工作台外壳主题与预览画布主题彻底解耦（保持 `kaiwu-3.6` 协议 100% 向后兼容！）
1. **推断项目原生默认主题**：在 `App.tsx` 中新增 `resolveProjectNativeTheme(contract, components)`：
   - 优先从 `contract` 根节点（`rootId`）或首个绑定 `componentRef` 节点的 `paramOverrides.theme` 读取（`'light'` | `'dark'`）；
   - 其次从对应 `ComponentManifest.shellMeta?.defaultHtmlAttrs?.['data-theme']` 读取；
   - 其次从 `contract.recipeId === 'tactile-editorial' ? 'dark' : 'light'` 推导；
2. **引入显式覆盖标志 `previewThemeOverride: 'light' | 'dark' | null`（默认 `null` = 跟随项目原生主题！）**：
   - `App.tsx` 保留 `theme` 控制工作台外壳（`document.documentElement.setAttribute('data-theme', theme)`）；
   - 切换任意项目或进入组件库时，自动重置 `previewThemeOverride = null`；
   - 传给 `PreviewStage` 的 `simulation` 中的 `theme` 值为 `previewThemeOverride ?? nativeProjectTheme`；
   - **更关键的双重保险**：在 `PreviewChannelBridge`（`preview-channel.ts`）与 `PreviewStage.tsx` 中，当 `previewThemeOverride === null && !reducedMotion && !lowGpu`（即用户未开启任何模拟覆盖）时，**握手后绝不向 iframe 主动发送 `SET_SIMULATION` 覆写项目默认状态**！只有当用户主动点击切换模拟开关（主题覆盖 / 减动效 / Low GPU）时才下发 `SET_SIMULATION`！
   - 顶栏 `TopBar.tsx`：
     - 保留「宣纸 / 墨夜」按钮切换工作台外壳（并且提示文案清晰）；若用户想强制覆盖预览明/暗，可在右侧属性检查器的 `明暗模式` 参数区直接切换（本身走 `SET_PARAMS` 精确同步 `theme` 状态，且不会和画布互相打架！），或在 `TopBar` 明确区分仅切换工作台外壳不粗暴漂白项目画布（若用户主动点击顶栏主题按钮，可只切换工作台自身宣纸/暗夜外观，不再篡改正在审阅的深色旗舰画布！）。
3. **`packages/compiler/src/runtime-entry.tsx` 防御性加固**：
   - 当 `SET_PARAMS` 收到 `theme` 参数变更时，同步更新 `document.documentElement.setAttribute('data-theme', nextTheme)` 与 `data-kw-mode`，确保右侧属性检查器切换 `light/dark` 100% 实时生效且不和内部 state 冲突；
   - `SET_SIMULATION` 仅在确实与当前主题不同时触发更新，初次渲染严格保留 `shell-styles.ts` 写入 `<html data-theme="...">` 的原生主题！

### 4.2 `ExactGlyphReel` 默认隐藏工程调试标签
- 检查 `packages/registry/src/components/exact-glyph-reel/index.tsx` 与 `manifest.ts`：
  - 新增可选 prop `showStatusBadge?: boolean`（默认 `false`！）；
  - 当 `showStatusBadge !== true` 时，**绝不渲染 `SETTLED · ≤0.05px`（或 `ROLLING` / `≤0.05px` 等工程调试徽章）**，保留干净纯粹的数字滚轮本体与 `data-eu-id` 绑定；
  - 保留全部既有导出符号、物理弹簧滚轮动画和对外接口向后兼容，确保所有引用 `ExactGlyphReel` 的组件零 TypeScript 报错！

## 5. 逐步施工步骤
1. 通读 7 个白名单文件，核实 `PreviewChannelBridge`、`TopBar`、`App`、`runtime-entry` 与 `ExactGlyphReel` 的全部单测与调用方。
2. 实施工作台解耦修复（`App.tsx` / `TopBar.tsx` / `PreviewStage.tsx` / `preview-channel.ts` / `runtime-entry.tsx`）。
3. 实施 `ExactGlyphReel` 默认隐藏 `SETTLED · ≤0.05px` 调试徽章修复。
4. 运行轻量自检确认 `pnpm --filter @kaiwu/workbench build`、`pnpm --filter @kaiwu/registry typecheck`、`pnpm --filter @kaiwu/compiler typecheck` 全部通过。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改 `packages/core-contracts/**`、`apps/workbench/server/**`、`rust/**` 或任何模板文件。
- 严禁破坏 `PreviewChannelBridge` 的 `MessageChannel` 严格沙箱握手（`window.origin === 'null'`）或 `HIGHLIGHT_EU` / `SET_PARAMS` / `SELECT_EU` / `RUNTIME_TELEMETRY`。

## 7. 轻量自检指令（≤ 60 秒）
```powershell
pnpm --filter @kaiwu/registry typecheck
pnpm --filter @kaiwu/compiler typecheck
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
```
全部命令真实退出码均必须为 `0`。

## 8. 极简完工回执格式
白名单改动干净 `git commit` 后发送 `worker_done`（3~5 行中文摘要：提交 SHA、变更文件数、去漂白链路与 `ExactGlyphReel` 调试标清理自检结论）。
