# SPEC CTRL INTEGRATOR · Neon 总控调度与流水线验收指令书

- **Spec Slug**: `swiss-overprint-studio`
- **Controller Role**: `ctrl-swiss-overprint`（`--agent antigravity --model gemini-4-neon --effort high`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)
- **Verify Gate**: [SPEC_VERIFY_GATE.md](SPEC_VERIFY_GATE.md)

---

## 1. 角色与授权边界

你是由 Master 派发的**管控与流水线验收总管（`ctrl-swiss-overprint`）**。
- **全权负责**：单波并发拉起 3 路互斥施工分支 → 落盘 `CTRL_STATE.md` → 直接答疑（单分支细节无需打扰 Master）→ 按 DAG 随到随合（Rolling Merge）+ 每路跑 Tier 0 增量秒检 → 小中瑕疵当场 `edit_file` 秒修并 commit → 末路合入后执行 `build.mjs` 生成单文件离线 HTML 并跑 1 次轻量 Tier 1 真机联调 + 亲自审看 4 套实拍海报图 → 关停临时进程并清理全部下级施工分支 → 向 Master 回传 ≤ 15 行硬证据 `worker_done`。
- **绝对红线**：
  1. 严禁替施工分支包办整块业务实现；
  2. 严禁把 3 路全量源码塞进自身上下文（只审 `git status --short`、`git diff --stat`、共享契约片段与日志尾 30 行，死控上下文 ≤ 120K）；
  3. 仅遇跨分支共享契约冲突、假 API 熔断或 1 轮定向返工后仍卡死 P0 红线时，才向 Master 发 `ask`；
  4. 严禁修改 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json` 或 `pnpm-lock.yaml`；
  5. **全局标准服务禁令**：全部 Codex 派发严格锁定 `service_tier = "default"`、`fast_mode = false`，严禁开启 `fast` / `ultrafast` / `priority`。

---

## 2. 前置基线与环境核对

开工第一时间先运行 1 条极快只读命令：
1. 确认当前处于 `ctrl-swiss-overprint` 分支且 `git status --short` 干净；
2. 加载 `orchestration` 技能及 `references/parallel-start.md`；
3. 核验 `orca agent models --environment local --agent codex --json` 存在 `gpt-6.3-astra` 与 `medium` / `high`，且 `~/.codex/config.toml` 与 `~/.codex-api/config.toml` 保持 `service_tier = "default"`、`fast_mode = false`；
4. 约定所有大体积临时输出与截图写入 `$env:TEMP\kw-swiss-overprint-verify\`，绝不污染工作区。

---

## 3. 施工分支派发清单（Wave 1 · 单波 3 路并发，共 4 可视化分支）

| 批次 | 分支 `--name` | `--agent` | `--model` | `--effort` | 服务档 | `--spec-file` | 职责与选档依据 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wave 1 | `sw-core-analyzer` | `codex` | `gpt-6.3-astra` | `medium` | `default` (标准档) | `docs\specs\changes\swiss-overprint-studio\SPEC_AGENT_01_core_analyzer.md` | 冻结类型、OKLab 5色油墨提取、边缘/留白分析、4内置精调配方与6大拓扑、单测（边界清晰常规模块） |
| Wave 1 | `sw-render-engine` | `codex` | `gpt-6.3-astra` | `high` | `default` (标准档) | `docs\specs\changes\swiss-overprint-studio\SPEC_AGENT_02_render_engine.md` | Canvas2D 像素级跨边界材质突变、背景键控分层、真实印刷套印混合、精密几何细线、棉纸纤维纹与2000×3000导出内核（核心图形像素算法，显式 high） |
| Wave 1 | `sw-studio-ui` | `codex` | `gpt-6.3-astra` | `medium` | `default` (标准档) | `docs\specs\changes\swiss-overprint-studio\SPEC_AGENT_03_studio_ui.md` | 开物瑞士画室 UI、画布直接拖拽/吸管/卷帘对比、面板交互、离线单文件 `build.mjs` 与 Playwright 真 Chrome E2E 脚本（前端 UI 与打包脚本） |

---

## 4. 并发起单与状态落盘（防孤儿分支）

按照 `orchestration` 的 `references/parallel-start.md`，在**单条 PowerShell 命令**中使用 `Start-Process -WindowStyle Hidden` 并发拉起上述 3 路施工分支（均使用 `--environment local --worktree new-child`），`WaitForExit` 收齐全部 3 份 JSON 回执并核验 `ok: true` 后，将全部 `dispatch_id`、分支名、worktree 路径、请求的模型/档位/服务档与实测回显落盘至：
`$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`

落盘完成后，**立刻结束回合等待 Orca 唤醒**，严禁轮询或休眠等待。

---

## 5. 流水线随到随合（DAG Rolling Merge）与 Tier 0 秒检

按 DAG 顺序合并（若后置分支早于前置分支到达，先记入 `CTRL_STATE.md` 为 `WAITING_PREDECESSOR`，待前置合入后立即接续合并）：

1. **合入 `sw-core-analyzer`（前置首位）**：
   - 检查白名单仅触碰 `src/types.ts`、`src/analyzer.ts`、`src/presets.ts`、`tests/analyzer.test.ts`；
   - `git merge --no-ff <branch>` 进 `ctrl-swiss-overprint`；
   - 跑 Tier 0 秒检：`pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts`（≤ 30s）；
   - 更新 `CTRL_STATE.md`。
2. **合入 `sw-render-engine`（依赖 Worker 1）**：
   - 检查白名单仅触碰 `src/renderer.ts`、`tests/renderer.test.ts`；
   - `git merge --no-ff <branch>` 进 `ctrl-swiss-overprint`；
   - 若存在微小导入路径或字段拼写差异，由你当场 `edit_file` 秒修并 commit；
   - 跑 Tier 0 秒检：`pnpm exec vitest run demos/swiss-overprint-studio/tests/renderer.test.ts`（≤ 30s）；
   - 更新 `CTRL_STATE.md`。
3. **合入 `sw-studio-ui`（依赖 Worker 1 + Worker 2）**：
   - 检查白名单仅触碰 `src/styles.css`、`src/ui.ts`、`src/main.ts`、`build.mjs`、`tests/verify-e2e.mjs`；
   - `git merge --no-ff <branch>` 进 `ctrl-swiss-overprint`；
   - 若联调发现 TypeScript 类型/事件对接小瑕疵，由你当场 `edit_file` 秒修并 commit（仅大块功能缺失才定向返工原会话，最多 1 轮）；
   - 跑 Tier 0 编译：`node demos/swiss-overprint-studio/build.mjs` 生成单文件离线 `demos/swiss-overprint-studio/index.html` 与 `build/开物-现代主义套印海报工坊.html`；
   - 若编出产物干净，commit `demos/swiss-overprint-studio/index.html`。

---

## 6. 终局单次超轻 Tier 1 真机联调与实拍审图

全部 3 路合入且 `build.mjs` 产出离线 `index.html` 后，**由 Neon 总控直接执行** `SPEC_VERIFY_GATE.md` 的 Tier 1（无需额外拉起慢 Codex 验收分支，总时长控制在 ≤ 2 分钟）：
1. **静态类型 + 引擎单测**：
   - `pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/main.ts`
   - `pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts`
2. **真 Chrome 无外网 E2E 穿刺与实拍**：
   - `node demos/swiss-overprint-studio/tests/verify-e2e.mjs --out-dir "$env:TEMP\kw-swiss-overprint-verify"`
   - 确认退出码为 `0`，校验 0 console error / 0 pageerror / 0 外部网络请求 / 4 套内置样片切换渲染 / 上传全新合成异构测试图通用能力 / 卷帘对比 / 标题修改 / 2000×3000 高清 PNG 导出真实解码尺寸 / 非法文件与非法 JSON 负测报错码。
3. **亲眼视觉审图（不可跳过！）**：
   - 用 `read_file` 逐张查看 `$env:TEMP\kw-swiss-overprint-verify\` 中的 `studio-desktop-1440.png`、`studio-tablet-768.png` 及 4 套导出海报缩略/原图（`poster-bridge-maples.png`、`poster-window-cat.png`、`poster-ginkgo-eaves.png`、`poster-alpine-steeple.png`、`poster-custom-upload.png`）；
   - 核查：**画布清晰锐利无文字重叠、4 张海报的几何色块/跨界纸白剪影/精密细线/英文大标题均达到瑞士现代主义艺术海报质感、黑猫面部/建筑主体清晰可辨、暖纸留白均衡干净**；
   - 若发现明显视觉排版或跨界阈值瑕疵，由你当场微调 `presets.ts`/`renderer.ts`/`styles.css` → 重跑 `build.mjs` → **仅复测 `verify-e2e.mjs`** 并再次看图确认，提交最终 commit。

---

## 7. 关进程、清下级分支与极简硬证据回报

1. 确认没有遗留 Chromium / Node 临时进程占用文件；
2. 确认 `git status --short` 干净（仅改动 `demos/swiss-overprint-studio/` 预期文件，无临时截图残留仓内）；
3. 逐个释放并清理全部 3 个已合入的下级施工分支：
   ```powershell
   $orca = if ($env:ORCA_CLI_COMMAND) { $env:ORCA_CLI_COMMAND } else { "orca" }
   & $orca orchestration worker-release --dispatch "<dispatch_id>"
   & $orca worktree rm --worktree "<worktree_selector>"
   ```
4. 向 Master 发送 `worker_done`，回执严格控制在 **≤ 15 行浓缩硬证据表**，包含：
   - 集成分支名与最终 commit SHA
   - 3 路合入与自修摘要
   - 每条门禁命令真实退出码与关键实测数（单测通过数、离线 HTML 体积、0 外链核验、导出 PNG 精确尺寸、负测错误码、亲眼审图结论）
   - 三栏归因摘要（① 实测事实 ② 视觉提示 ③ 报错码）
