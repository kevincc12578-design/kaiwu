# SPEC AGENT 06 · Live2D 统一导出、MCP 19/10 守恒扩展与工作台 Pro UI 集成

- **Worker Branch**: `p5-mcp-workbench`（基准：Wave 1A 合入后的 `kevincc/ctrl-kw37`，合并排在 `Agent 05` 之后）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（接口汇总、MCP 参数扩展与工作台 React UI；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

打通 Phase 5 全部新引擎能力到开物 v3.7 公共导出、MCP 工具链与 React 工作台的“最后一公里”，同时**死守 MCP 工具数 Full = 19 / Legacy = 10 红线**：
1. 更新 `packages/live2d-runtime/src/index.ts`：统一导出 `Agent 01 / 02 / 05` 的全部新增公开 API（`SkullSurface`, `head9Axis`, `bezierFfd`, `body6Dof`, `physics3Chains`, `arkitFaceTracker`, `oneEuroFilter`, `lipSyncFormant`, `holoCard*`）；
2. 扩展既有 `packages/mcp-server/src/server.ts` 与 Rust `rust/crates/kaiwu-cli/src/mcp_tools.rs`（**工具总数保持 19/10 严格零新增！**）：
   - `kaiwu_live2d_decompose` 新增可选参数 `backend: 'gflow-nb3-layers' | 'colab-see-through'`（默认 `'gflow-nb3-layers'`，指向 `scripts/v37/motion/nb3-gflow-split.py` 0 积分本机拆件 + SIFT QA）、`autoRegisterSift: boolean`（默认 `true`）、`noRearHair: boolean`；
   - `kaiwu_scene_motion_render` 新增 `provider: 'gflow-nano3'` 与 `action: 'rig-qa-matrix' | 'pet-dry-run'`；
3. 在 `apps/workbench/src/v37/editorial/` 新增专业精简控制组件 `Live2DProPanel.tsx` 并接入 `EditorialStudio.tsx` / `LayerCanvasStage.tsx` / `LayerInspectorPanel.tsx`，让设计师在工作台内一键操控：
   - `SkullSurface` 颅面转头 & 9 轴头转开关 + `chinHeight` / 透眉 68% / 透睫 28% / 刘海投影滑杆；
   - 本地 ARKit 52 隐私面捕开关（默认隐私点云模式，缺模型权重显式提示 `MEDIAPIPE_MODEL_MISSING` 与放置指引）；
   - AIUEO 六口型快速测试胶囊（`REST / A / I / U / E / O`）+ Physics3 多段摆锤预设；
   - 「✦ 本机 gflow 0 积分 NB3 四轮拆件」与「导出全息闪卡 HTML / 启动原生透明桌宠」入口。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - Wave 1A + `Agent 05` 新增的 `packages/live2d-runtime/src/*.ts`
  - 既有：`packages/mcp-server/src/server.ts`（L155–220, L334–350）、`rust/crates/kaiwu-cli/src/mcp_tools.rs`（L288–320）、`apps/workbench/src/v37/editorial/*`
- **独占写入白名单（严禁触碰其他文件）**：
  - `packages/live2d-runtime/src/index.ts`
  - `packages/mcp-server/src/server.ts`
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`
  - `apps/workbench/src/v37/editorial/Live2DProPanel.tsx`
  - `apps/workbench/src/v37/editorial/EditorialStudio.tsx`
  - `apps/workbench/src/v37/editorial/LayerCanvasStage.tsx`
  - `apps/workbench/src/v37/editorial/LayerInspectorPanel.tsx`
  - `apps/workbench/src/v37/editorial/editorial.css`
- **严禁触碰黑名单**：
  - 严禁新增第 20 个 MCP 工具或改动 `KAIWU_MCP_TOOL_NAMES` 列表长度；
  - 严禁修改 `scripts/v37/motion/*`、`native/*`、`demos/*`、`skills/*` 或任何 v3.6 31 套双轨模板。

---

## 3. 现状与已实核源码锚点

- `packages/mcp-server/src/server.ts` L155–166：`motionInput` 当前 `action` 枚举含 9 项，`provider` 枚举含 `'auto' | 'gflow-nano-pro' | 'offline-local'`；L334–342 注册 `kaiwu_scene_motion_render` 与 `kaiwu_live2d_decompose`。
- `packages/live2d-runtime/src/index.ts` L1–29：已导出旧版 Live2D、SceneMotion 与 HeadRig。

---

## 4. 零省略接口与 UI 契约

1. **`packages/live2d-runtime/src/index.ts`**：保留全部既有导出零破坏，新增 re-export `bezier-ffd.js`、`head9axis.js`、`skull-surface.js`、`body-6dof.js`、`physics3-chains.js`、`one-euro-filter.js`、`arkit-face-tracker.js`、`lip-sync-formant.js`、`holo-card-schema.js`、`holo-card-renderer.js`、`holo-card-export.js`。
2. **`packages/mcp-server/src/server.ts` & `rust/crates/kaiwu-cli/src/mcp_tools.rs`**：
   - `kaiwu_live2d_decompose`：
     - 当 `backend === 'gflow-nb3-layers'`（且 `dryRun` 为 true/false），安全 `execFile('python', ['-B', 'scripts/v37/motion/nb3-gflow-split.py', ...])` 并透传结构化回执/错误码（`REAR_HAIR_GAP_BLOCKED` / `GFLOW_AUTH_EXPIRED`）；
     - 保留 `backend === 'colab-see-through'` 原有逻辑零破坏；
   - `kaiwu_scene_motion_render`：
     - `provider` 枚举扩展加入 `'gflow-nano3'`；
     - `action` 枚举扩展加入 `'rig-qa-matrix'`（调用 `node scripts/v37/motion/rig-qa-matrix.mjs`）与 `'pet-dry-run'`（调用 `kaiwu_motion.exe pet --project ... --dry-run`）；
   - 同步更新 Rust `mcp_tools.rs` 中这两枚工具的 JSON Schema 枚举字段，保持 TS 与 Rust 契约 100% 一致，**工具总数严格保持 Full = 19 / Legacy = 10**。
3. **`Live2DProPanel.tsx` & 工作台 UI 锚点**：
   - 遵循开物瑞士极简克制美学（零花哨装饰点、零冗长技术副标题、零 `transition: all`）；
   - 提供稳定测试锚点：
     - `[data-testid="live2d-skull-toggle"]`（SkullSurface 颅面转头开关）
     - `[data-testid="live2d-head9axis-toggle"]`（9 轴头转开关）
     - `[data-testid="live2d-privacy-tracker-btn"]`（本地 ARKit 52 隐私点云面捕按钮）
     - `[data-testid="live2d-viseme-bar"]`（REST / A / I / U / E / O 6 枚口型测试胶囊）
     - `[data-testid="live2d-holocard-export-btn"]`（导出零外网全息闪卡 HTML 按钮）
     - `[data-testid="live2d-tracker-status"]`（显式展示 `MEDIAPIPE_MODEL_MISSING` 等状态码，绝不静默吞错）。

---

## 5. 逐步施工步骤

1. 更新 `packages/live2d-runtime/src/index.ts` 汇总导出全部新模块。
2. 扩展 `packages/mcp-server/src/server.ts` 与 `rust/crates/kaiwu-cli/src/mcp_tools.rs` 枚举与执行分派，核对工具总数守恒。
3. 实现 `apps/workbench/src/v37/editorial/Live2DProPanel.tsx` 并接入 `EditorialStudio.tsx`、`LayerCanvasStage.tsx`、`LayerInspectorPanel.tsx` 与 `editorial.css`。

---

## 6. 严禁事项（Don'ts）

- 严禁新增额外 MCP 工具破坏 Full=19 / Legacy=10 门禁。
- 严禁编写 `transition: all` 或对布局属性（`width`/`height`/`top`/`left`）做动画（遵守开物 Motion Craft M-01..M-04 铁律）。
- 严禁在前端吞掉 `MEDIAPIPE_MODEL_MISSING` 或 `GFLOW_AUTH_EXPIRED` 报错。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
pnpm --filter @kaiwu/live2d-runtime typecheck
pnpm --filter @kaiwu/mcp-server typecheck
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 8 文件，向 `ctrl-kw37-p5-w2` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、2 条 typecheck 退出码、风险提示（无则 `None`）。
