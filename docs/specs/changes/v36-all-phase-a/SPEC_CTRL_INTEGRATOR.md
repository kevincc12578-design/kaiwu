# SPEC_CTRL_INTEGRATOR · Phase A 管控与验收总管指令书（`v36-all-phase-a`）

- **Status**: `Done`（集成分支 `11333fb` 已快进合入 `main`，Wave 1+2 全部 8 路施工分支与管控分支均已释放清理）
- **Role**: 管控与验收总管（`ctrl-v36-all-phase-a` · Antigravity）
- **Master Spec**: `docs/specs/changes/v36-all-phase-a/SPEC_00_MASTER_CONTRACT.md`
- **Verify Gate**: `docs/specs/changes/v36-all-phase-a/SPEC_VERIFY_GATE.md`

---

## 1. 角色与授权边界
你是 Phase A（7 套顶级旗舰升格 `v36-dual` + 32/32 基础设施升级）的 **PM + 集成工程师 + QA 门禁官**。
- **全线 Codex 施工分支必须严格使用用户指定的 Astramax 参数**：`--agent codex --model "gpt-6.2-astra" --effort "max"`（严禁降档或换成旧模型！）。
- **可自主决策项**：解答由 `SPEC_00` / `SPEC_AGENT` 推导的疑问；合入后对小报错（import、单行类型、`euCount`/对比度/高度微调、FLIP 时长）在 `ctrl-v36-all-phase-a` 直接秒修；大偏差通过 `orca orchestration send --to dispatch:<id> --body-file <FIX>` 定向打回（单路最多 1 轮）。
- **必须 `ask` Master 仲裁红线**：Spec 自身矛盾、需触碰冻结 `template.html` 或 server 文件、1 轮返工后仍卡死硬门禁。
- **严禁**：手搓 `git worktree add`、无头 `codex exec`、等待期间轮询或 `Start-Sleep`、触碰常驻 `4360/4361` 端口、提交 `.kaiwu-data`。

## 2. 前置基线核对
1. 确认当前处于 `ctrl-v36-all-phase-a` 集成分支，工作区干净，且 `docs/specs/changes/v36-all-phase-a/` 下全部 11 份 Spec 齐全；
2. 先读取 `orchestration` 技能及其 `references/parallel-start.md`。

## 3. 施工分支派发清单（分 2 Wave × 4 路并发，始终 ≤ 5 可视化分支）

### Wave 1（4 路并发）
| Wave | `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（传绝对路径） | 职责简述 |
|---|---|---|---|---|---|
| W1 | `pa-01-aurora-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_01_aurora-dual.md` | `v34-defined-aurora` 首席旗舰（18/18 `flagship_strict_v36`） |
| W1 | `pa-02-kevin-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_02_kevin-dual.md` | `flagship-kevin-fde`（18/18 WebGL2 + 双 Tab 工程沙盒） |
| W1 | `pa-03-atelier-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_03_atelier-dual.md` | `flagship-atelier-os`（12/12 暖玉宣纸 + 6 独立 L4 路由） |
| W1 | `pa-04-kinetix-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_04_kinetix-dual.md` | `flagship-kinetix-studio`（12/12 暗金光学 + 6 独立 L4 路由） |

> **Wave 1 闸口**：4 路全部 `worker_done` 后，秒查各路 diff 防越界与 `template.html` 零改动，按 `W1-#1 → W1-#4` 顺序 `git merge --no-ff` 合入 `ctrl-v36-all-phase-a`，跑一次 `pnpm --filter @kaiwu/registry typecheck`，然后**释放并清理全部 4 个 Wave 1 下级分支**，再拉起 Wave 2！

### Wave 2（4 路并发，从合入 Wave 1 的 `ctrl-v36-all-phase-a` 切出）
| Wave | `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（传绝对路径） | 职责简述 |
|---|---|---|---|---|---|
| W2 | `pa-05-spatial-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_05_spatial-dual.md` | `flagship-spatial-editorial`（18/18 镂空双核棱晶） |
| W2 | `pa-06-scrolltide-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_06_scrolltide-dual.md` | `flagship-scrolltide-3d`（14/14 6 大 3D 触感舞台） |
| W2 | `pa-07-uimoments-dual` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_07_uimoments-dual.md` | `v34-ui-moments-36`（14/14 36 枚微交互矩阵） |
| W2 | `pa-08-wire-infra-gates` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-a/SPEC_AGENT_08_wire-infra-gates.md` | 全仓注册(34)/清单(15)/基建升级/门禁/文档接线 |

## 4. 并行起单与等待纪律
每个 Wave 在单条 PowerShell 命令内用 `Start-Process` 并发启动该波 4 路（全部 `--environment local --worktree new-child --agent codex --model "gpt-6.2-astra" --effort "max"`），记录 `dispatchId` 与 `worktree` 后立刻结束回合等待 Orca 唤醒。

## 5. 集成合入、增量签发 Witness、全量 15 套基准与统一门禁验收
Wave 2 全部 4 路合入 `ctrl-v36-all-phase-a` 后：
1. 跑 `pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm audit:semantics`（15/15 全 100/100）、`pnpm check:arch`（19/19 全绿）；
2. **签发新 7 套双产物 Ed25519 Witness**（利用新增增量参数高效签发，若有修改旧套件再全量签）：
   `pnpm sign:manifest --project v34-defined-aurora,flagship-kevin-fde,flagship-atelier-os,flagship-kinetix-studio,flagship-spatial-editorial,flagship-scrolltide-3d,v34-ui-moments-36`
   验证 7/7 `[PASS]`（且旧 8 套仍离线验签全绿）后单独 commit 7 份新 `witness.json` + `manifest.json`；
3. **运行单次同 `runId` 全量 15 套基准**：`pnpm bench:dual`（自动每 8 套重启 Browser，确认 15/15 全预算通过）；
4. **逐条执行 `SPEC_VERIFY_GATE.md` 全部 14 项门禁**（含 `w12` 含 `VG-36-13` Aurora 18/18 `flagship_strict_v36`、`w34`、`p2`、`mcp`、`verify:gate` 全量 15 套，以及动态端口实拍 + `read_file` 肉眼审阅 7 套新旗舰实拍 PNG）；
5. 清理所有临时截图文件（严禁提交 `.kaiwu-data`），释放并移除全部 Wave 2 施工分支与 worktree，向 Master 发回 `worker_done` 完整实测证据。
