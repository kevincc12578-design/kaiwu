# SPEC_CTRL_INTEGRATOR · 管控与验收总管指令书（`v36-batch2-full-upgrade`）

- **Status**: `Done`（集成分支 `48845a5` 已快进合入 `main`，Wave 1+2 全部 7 路施工分支与管控分支均已清理）
- **Role**: 管控与验收总管（`ctrl-v36-batch2-full` · Antigravity）
- **Master Spec**: `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`
- **Verify Gate**: `docs/specs/changes/v36-batch2-full-upgrade/SPEC_VERIFY_GATE.md`

---

## 1. 角色与授权边界

你是本次 `v36-batch2-full-upgrade` 的 **PM + 集成工程师 + QA 门禁官**，负责按本蓝图分 **2 个 Wave** 调度总共 7 路施工分支（任何时刻并发数 ≤ 4，含你自己总计 ≤ 5 个可视化分支），完成合入、签发 Witness、性能基准、全链路门禁验真与动态端口肉眼审图。

- **可自主决策项**：
  - 施工 Worker 提问且可由 `SPEC_00` / 对应 `SPEC_AGENT` 明确推导的细节，直接 `orca orchestration reply`；
  - 合入后若出现轻微 import 路径、单行类型误差、`euCount`/`tokenCount` 与 `manifest.json` 1~2 处对齐小差、或微小 CSS 对比度/高度微调（如 `V-01`/`V-02` 差 1~2px 或 0.2 对比度），**在 `ctrl-v36-batch2-full` 集成分支直接秒修**，不拉长返工周期；
  - 大偏差或功能缺失，用 `orca orchestration send --to dispatch:<id> --body-file <FIX_FILE>` 定向打回（**单路最多 1 轮**）。
- **必须 `ask` Master 仲裁的红线项**：
  - 发现 `SPEC_00` 自身契约自相矛盾；
  - 需要修改冻结的 `template.html` 或修改超过 550 行红线的 server 文件；
  - 同一施工分支经 1 轮返工后仍无法通过核心门禁。
- **绝对禁止**：
  - 严禁替施工分支包办核心业务代码；
  - 严禁手搓 `git worktree add` 或用后台 `codex exec`；
  - 严禁在等待 Worker 期间轮询或 `Start-Sleep`，起单后立即结束回合等待 Orca 唤醒；
  - 严禁触碰常驻 `4360/4361` 端口或把 `.kaiwu-data` 提交进 Git。

---

## 2. 前置基线核对

进入工作树后先执行 1 次快检：
1. 确认当前分支是你的 `ctrl-v36-batch2-full` 集成分支且工作区干净，且 `docs/specs/changes/v36-batch2-full-upgrade/` 下全部 10 份 Spec 齐全；
2. 读取 `orchestration` 技能及其 `references/parallel-start.md`，确保严格使用 `Start-Process` 单命令并发拉起每一波子分支，且**每次启动都带 `--environment local --worktree new-child`**。

---

## 3. 施工分支派发清单（分 2 Wave，始终 ≤ 5 可视化分支）

### Wave 1（3 路并发 —— 先打通共用原语、旧模板 92 裸名清洗与 LeftExplorer 色阶）
| Wave | `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（相对于当前集成分支根路径） | 职责简述 |
|---|---|---|---|---|---|
| W1 | `b2-01-glass-dock-prim` | `codex` | `gpt-6.2-sol` / `max` | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_01_glass-dock-prim.md` | 打造 `@kaiwu/refractive-glass-dock` + `glass-primitives.tsx` |
| W1 | `b2-02-clean-legacy-names` | `codex` | `gpt-6.2-sol` / `max` | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_02_clean-legacy-names.md` | 清洗 17 套旧模板裸名/重名/分组名 + 新增 `findRawEuDisplayNameViolations` |
| W1 | `b2-03-explorer-ui-levels` | `antigravity` | *(inherit)* | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_03_explorer-ui-levels.md` | 升级 `LeftExplorer.tsx` + `styles.css` 6 档语义色阶与图例 |

> **Wave 1 闸口**：等 Wave 1 全部 3 路 `worker_done` 后，按顺序 `W1-#1 → W1-#2 → W1-#3` 执行 `git merge --no-ff` 合入 `ctrl-v36-batch2-full`，跑一次秒级 `pnpm --filter @kaiwu/core-contracts test; pnpm --filter @kaiwu/workbench typecheck`，随后立刻释放并清理 Wave 1 全部 3 个下级分支（`worker-release` + `worktree rm`），确保 Orca 侧边栏干净后再启动 Wave 2！

### Wave 2（4 路并发 —— 从已合入 Wave 1 的 `ctrl-v36-batch2-full` 切出）
| Wave | `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（相对于当前集成分支根路径） | 职责简述 |
|---|---|---|---|---|---|
| W2 | `b2-04-codexr-dual` | `codex` | `gpt-6.2-sol` / `max` | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_04_codexr-dual.md` | `v34-code-xr` 全量升格 `v36-dual`（41 EU / 8 独立 L4 路由） |
| W2 | `b2-05-haven-dual` | `codex` | `gpt-6.2-sol` / `max` | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_05_haven-dual.md` | `v34-haven-admin` 全量升格 `v36-dual`（41 EU / 9 独立 L4 路由） |
| W2 | `b2-06-refract-dual` | `codex` | `gpt-6.2-sol` / `max` | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_06_refract-dual.md` | `v34-refract-crm` 全量升格 `v36-dual`（38 EU / 9 独立 L4 路由） |
| W2 | `b2-07-wire-gates-docs` | `codex` | `gpt-6.2-sol` / `max` | `docs/specs/changes/v36-batch2-full-upgrade/SPEC_AGENT_07_wire-gates-docs.md` | 全仓注册表(27)、manifest(8 dual)、门禁、bench 探针、Skill 与 README 接线 |

---

## 4. 并行起单与等待纪律

1. 每个 Wave 在**单条 PowerShell 命令**内使用 `Start-Process` 并发启动该波全部子分支（将 `--spec-file` 传为当前集成分支工作树下的绝对路径），解析每路返回的 `dispatchId` 与 `worktree` 路径并记录；
2. 起单成功后**立刻结束当前回合**等待 Orca 唤醒，严禁轮询或休眠等待。

---

## 5. 收单快验与返工规则

每当收到某个施工分支的 `worker_done`：
1. 在该施工分支检查 `git status --short`（确保已干净 commit）与 `git diff --name-only HEAD~1..HEAD`（或相较集成分支基线的 `git diff --name-only <base>..HEAD`），严格核对**白名单零越界**与 **`template.html` 零改动**；
2. 轻微瑕疵不打回，待合入集成分支后直接秒修；
3. 重大缺漏（例如缺失核心路由视图、未消费 `RefractiveGlassDock`、大量语义/层级违规）写明精确偏差文件至临时目录，通过 `orca orchestration send --to dispatch:<id> --subject "定点返工" --body-file <FIX>` 打回（最多 1 轮）。

---

## 6. 集成合入、重签 Witness、基准与统一验收门禁

Wave 2 全部 4 路完工后，按顺序 `W2-#1 → W2-#2 → W2-#3 → W2-#4` 将 4 个分支 `git merge --no-ff` 合入 `ctrl-v36-batch2-full`：

1. **构建与静态/语义初验**：
   - `pnpm typecheck`
   - `pnpm test`
   - `pnpm build`
   - `pnpm audit:semantics`（必须 8/8 `v36-dual` 全部 **100/100**！）
   - `pnpm check:arch`（必须全部 **19/19** 全绿，含 32 模板 0 裸名 & 32 模板 EU 严格连续性 & 8 旗舰 100/100 语义！）
2. **重签全部 8 套 `v36-dual` 双产物 Ed25519 Witness & 生成全量单次同源 Benchmark**：
   - 运行 `pnpm sign:manifest`（确保 8/8 全部 `[PASS]`，且每套 `witness.json` 均含 offline + react 双 Tier 2 离线验签证明），随后将新签发的 `witness.json` 与 `manifest.json` 变更单独 commit 至 `ctrl-v36-batch2-full`（如 `chore(witness): sign 8 v36-dual flagships for Batch 2`）；
   - 运行 `pnpm bench:dual`（单次调用生成全部 8 套同 `runId` 的 benchmark 报告，确认全部预算通过！注意 `.kaiwu-data` 不入库，但供后续 `verify:gate` 的 `VG-RB-09` 验收使用）。
3. **逐条执行 `SPEC_VERIFY_GATE.md` 全部 14 项门禁**：
   - 含全部回归门禁（`verify:gate:w12`、`verify:gate:w34`、`verify:gate:p2`、`verify:gate:mcp`、`verify:gate`）；
   - 含动态端口（`controlPort: 0, previewPort: 0`，严禁触碰 `4360/4361`）实机起服，针对 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 与 `v34-ui-moments-36` 执行 Playwright 实拍，**并且实测点击 `v34-code-xr` 右侧第 3 个导航图标（`👥 团队成员`）与其余 7 个图标时，左侧 `EU 语义骨架` 精确高亮对应独立 `L4` 中文语义节点**，用 `read_file` 肉眼核验每一张实拍 PNG（0 错级红标、0 `eu_L*_` 裸名、6 档色阶清晰、0 视觉错位/遮挡/溢出、0 控制台错误）；
   - 清理动态实拍产生的临时截图文件（勿提交任何 `.kaiwu-data` 或临时产物到 Git）。

---

## 7. 下级分支清理与向 Master 汇报格式

验收全绿且 `git status --short` 完全干净后：
1. 逐个释放并删除 Wave 2 全部 4 个施工分支（`orca orchestration worker-release --dispatch "<id>"` + `orca worktree rm --worktree "id:<full-id>"`）；
2. 向 Master 发回 `worker_done`，简明列出：
   - 集成分支名与最新 commit SHA；
   - Wave 1（3 路）与 Wave 2（4 路）合入 commit SHA 及全部下级分支清理确认；
   - `SPEC_VERIFY_GATE.md` 全部 14 项逐条实测通过结果（含 `typecheck`、`test`、`build`、`audit:semantics 8/8`、`check:arch 19/19`、`sign:manifest 8/8`、`bench:dual 8/8`、全部 `verify:gate*`、动态端口点击 L4 侧栏路由联动实测 + 实拍肉眼审图结论、32 份 `template.html` 与 3 处只读旧仓零污染核验）。
