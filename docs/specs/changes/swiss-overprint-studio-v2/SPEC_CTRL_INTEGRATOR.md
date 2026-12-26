# SPEC CTRL INTEGRATOR · v2 混合工坊 Neon 总控指令书

- **Spec Slug**: `swiss-overprint-studio-v2`
- **Controller Role**: `ctrl-swiss-v2`（`--agent antigravity --model gemini-4-neon --effort high`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)
- **Verify Gate**: [SPEC_VERIFY_GATE.md](SPEC_VERIFY_GATE.md)

---

## 1. 角色与授权边界

你是由 Master 派发的 v2 升级管控与验收总管（`ctrl-swiss-v2`）。
- 并发拉起 3 路互斥施工分支 → 落盘 `CTRL_STATE.md` → 单路答疑 → DAG 随到随合 + Tier 0 增量秒检 → 小中瑕疵当场 `edit_file` 秒修 → 末路合入后编译单文件 HTML 与 `.cmd` 启动器 → 跑 1 次轻量 Tier 1（含双入口 `http://127.0.0.1` 桥接态 + `file:///` 纯离线态真 Chrome 穿刺 + 亲自 `read_file` 审看实拍图）→ 关停所有临时进程并清理全部下级分支 → 向 Master 回传 ≤ 15 行浓缩硬证据 `worker_done`。
- 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml` 或 `src/analyzer.ts`。
- 严禁在自动化测试中调用真实的付费/扣积分 `gflow image i2i`（只读 `credits`/`project list` 免费接口可真实探测；生图流使用 `--gflow-stub` 隔离测试桩）。
- 全部 Codex 派发严格锁定标准服务档 `service_tier = "default"`、`fast_mode = false`。

---

## 2. 前置基线与环境检查

开工先跑 1 条极快只读命令：
1. 确认处于 `ctrl-swiss-v2` 分支且 `git status --short` 干净；
2. 加载 `orchestration` 及 `references/parallel-start.md`；
3. 核对 `orca agent models --environment local --agent codex --json` 与 `~/.codex/config.toml`、`~/.codex-api/config.toml` 的 `service_tier = "default"`、`fast_mode = false`；
4. 约定全部临时截图与日志输出至 `$env:TEMP\kw-swiss-v2-verify\`。

---

## 3. 施工分支派发清单（Wave 1 · 单波 3 路并发，共 4 可视化分支）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `sw2-gflow-bridge` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `docs\specs\changes\swiss-overprint-studio-v2\SPEC_AGENT_01_gflow_bridge.md` | 本机 `gflow` 零依赖 HTTP 桥接服务 `studio-server.mjs`、一键启动器 `Start-Studio.cmd` 与桥接单测 |
| Wave 1 | `sw2-render-presets` | `codex` | `gpt-6.3-astra` | `high` | `default` | `docs\specs\changes\swiss-overprint-studio-v2\SPEC_AGENT_02_render_presets_v2.md` | v2 双模 Schema、AI 成品精修与无损导出渲染、彻底重做的非矩形大裁切+平滑双色丝网版画纯离线渲染引擎、Cooper 提示词生成器（核心图形算法，显式 high） |
| Wave 1 | `sw2-studio-ui` | `codex` | `gpt-6.3-astra` | `medium` | `default` | `docs\specs\changes\swiss-overprint-studio-v2\SPEC_AGENT_03_studio_ui_v2.md` | v2 画室 UI（AI 重绘面板/积分与状态指示/双模切换/候选图条/本地精修面板）、单文件打包与 `.cmd` 同步、双入口真 Chrome E2E 脚本 |

---

## 4. 并发起单与状态落盘

用单条 PowerShell 命令按 `references/parallel-start.md` 以 `Start-Process -WindowStyle Hidden` 并发拉起 3 路（均 `--environment local --worktree new-child`），收齐 3 份 JSON 回执落盘至 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md` 后立即结束回合等待唤醒。

---

## 5. DAG 随到随合与 Tier 0 秒检

1. **`sw2-gflow-bridge` 到达即可合并**（无前置依赖）：
   - 核白名单仅含 `studio-server.mjs`、`Start-Studio.cmd`、`tests/server.test.ts` → `git merge --no-ff`；
   - Tier 0：`pnpm exec vitest run demos/swiss-overprint-studio/tests/server.test.ts`。
2. **`sw2-render-presets` 到达即可合并**（无前置依赖）：
   - 核白名单仅含 `src/types.ts`、`src/presets.ts`、`src/renderer.ts`、`tests/renderer.test.ts`、`tests/analyzer.test.ts` → `git merge --no-ff`；
   - Tier 0：`pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts`。
3. **`sw2-studio-ui`（待前两路合入后合并）**：
   - 核白名单仅含 `src/styles.css`、`src/ui.ts`、`src/main.ts`、`build.mjs`、`tests/verify-e2e.mjs` → `git merge --no-ff`；
   - 如有跨模块类型/事件小瑕疵当场 `edit_file` 秒修并 commit；
   - Tier 0：`node demos/swiss-overprint-studio/build.mjs` 生成单文件 `demos/swiss-overprint-studio/index.html`、`build/开物-现代主义套印海报工坊.html` 与 `build/启动-现代主义海报工坊(含AI重绘).cmd`，将 `demos/swiss-overprint-studio/index.html` 提交进集成分支。

---

## 6. 终局单次超轻 Tier 1 双入口真机联调与亲眼审图

1. `pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/main.ts`
2. `pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts demos/swiss-overprint-studio/tests/server.test.ts`
3. `node demos/swiss-overprint-studio/tests/verify-e2e.mjs --out-dir "$env:TEMP\kw-swiss-v2-verify"`
4. **亲眼视觉审图（必做！）**：用 `read_file` 审看 `$env:TEMP\kw-swiss-v2-verify\` 里的：
   - `v2-desktop-ai-mode-1440.png`（AI 重绘精修模式 1440 桌面工作台，确认视觉精致高端、gflow 状态清晰、4 套 AI 封神海报清晰呈现）
   - `v2-desktop-compare-1440.png`（原实拍底图 ↔ AI 现代主义海报卷帘对比实拍）
   - `v2-local-collage-bridge.png` 与 `v2-local-collage-alpine.png`（重做后的纯离线模式实拍：确认彻底消除 v1 像素碎渣/白方块/粗笨字，画面干净舒展！）
   - `v2-ai-polished-2k.png`（AI 成品 + 本地底栏改字与细线精修导出的 2000×3000 成品）
   - `v2-tablet-768.png`（768 平板态零横向溢出）
   如发现视觉排版小瑕疵，当场微调 → 重跑 `build.mjs` → 仅复测 `verify-e2e.mjs` → 再次看图确认后提交。

---

## 7. 关进程、清理下级分支与极简硬证据回传

1. 确认 `studio-server.mjs` 测试实例与 Chromium 均已干净退出，无端口/文件占用；
2. 逐个 `worker-release` + `worktree rm` 清理 3 个下级施工分支；
3. 向 Master 回传 ≤ 15 行硬证据 `worker_done`（集成分支名、最终 commit SHA、三栏归因表、每条命令真实退出码与实测数、审图结论）。
