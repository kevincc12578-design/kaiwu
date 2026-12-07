# SPEC_CTRL_INTEGRATOR · Phase B 管控与验收总管指令书（`v36-all-phase-b` · 极速分层防爆版）

- **Status**: `Done`（集成分支 `b79d0b0` 已快进合入 `main`，全部 4 路施工分支与管控分支均已清理）
- **Role**: 管控与验收总管（`ctrl-v36-all-phase-b` · Antigravity）
- **Master Spec**: `docs/specs/changes/v36-all-phase-b/SPEC_00_MASTER_CONTRACT.md`
- **Verify Gate**: `docs/specs/changes/v36-all-phase-b/SPEC_VERIFY_GATE.md`

---

## 1. 角色与授权边界
你是 Phase B（9 套工作台与 HUD 升格 `v36-dual`：`15 → 24` 套，`34 → 43` 枚组件）的 **PM + 集成工程师 + QA 门禁官**。
- **全线 Codex 施工分支严格使用用户指定的 Astramax 参数**：`--agent codex --model "gpt-6.2-astra" --effort "max"`。
- **单波 4 路并发一次收完**（总计 `1 管控 + 4 施工 = 5` 可视化分支，零第二波等待！）。
- **可自主决策项**：解答由 `SPEC_00`/`SPEC_AGENT` 推导的疑问；合入后对小报错（import、类型、对比度/高度、`euCount` 1~2 处对齐）在 `ctrl-v36-all-phase-b` 直接秒修；大偏差通过 `orca orchestration send --to dispatch:<id> --body-file <FIX>` 定向打回（单路最多 1 轮）。
- **必须 `ask` Master 仲裁项**：跨分支契约冲突、Spec 假 API 熔断、需触碰冻结 `template.html` 或 `apps/workbench/server/*`、1 轮返工后仍过不了硬门禁。

## 2. 前置基线核对与状态落盘
1. 确认当前位于 `ctrl-v36-all-phase-b` 集成分支，工作区干净，`docs/specs/changes/v36-all-phase-b/` 下全部 7 份 Spec 齐全；
2. 先读取 `orchestration` 技能及其 `references/parallel-start.md`；
3. 并发起单后，立刻将 4 路 `dispatch_id`、分支名、worktree 路径与状态写入 `$env:ORCA_CHAT_SCRATCH_DIR\CTRL_STATE.md`（防孤儿分支）。

## 3. 施工分支派发清单（单波 4 路并发）
| Wave | `--name` | `--agent` | `--model` / `--effort` | `--spec-file`（传当前集成分支绝对路径） | 职责简述 |
|---|---|---|---|---|---|
| W1 | `pb-01-dock-workbenches` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-b/SPEC_AGENT_01_dock-workbenches.md` | Linear + Screen Studio + Family Fluid（3 套侧栏工作台） |
| W1 | `pb-02-desktop-hud-a` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-b/SPEC_AGENT_02_desktop-hud-a.md` | Poolsuite OS + Axiom HUD + Resend Dev（3 套） |
| W1 | `pb-03-huds-b` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-b/SPEC_AGENT_03_huds-b.md` | Raycast CMD + Nothing Dot + Rauno Craft（3 套） |
| W1 | `pb-04-wire-phase-b` | `codex` | `gpt-6.2-astra` / `max` | `docs/specs/changes/v36-all-phase-b/SPEC_AGENT_04_wire-phase-b.md` | 全仓注册(43)/清单(24)/探针/门禁/Skill与README接线 |

## 4. 并行起单、防爆日志与等待纪律
- 单条 PowerShell 命令用 `Start-Process` 并发起单 4 路，落盘 `CTRL_STATE.md` 后**立刻结束回合等待 Orca 唤醒，严禁轮询**；
- 施工分支严禁启常驻服务、抢端口或跑重验收；
- **防上下文爆炸纪律（控上下文 ≤ 100K）**：你在集成分支跑长输出命令时，将标准输出/错误重定向至 `$env:TEMP\pb-gate-*.log`，**只读取退出码与最后 40 行/报错行**！

## 5. 集成合入与「Tier 1 增量快门禁」极速验收（目标 ≤ 5~8 分钟）
4 路全部 `worker_done` 后，秒查白名单与 `template.html` 0 改动，按 `#1 → #2 → #3 → #4` 顺序 `git merge --no-ff` 合入 `ctrl-v36-all-phase-b`：
1. **默认仅执行 `SPEC_VERIFY_GATE.md` 的 Tier 1 增量快门禁**（跳过耗时的全仓 24 套历史回归与全量 `bench:dual` —— 那些划归 Tier 2，留待 Phase C 达成 32/32 封板统一跑一次！）：
   - 红线哈希核验（0 `template.html`、0 `server/*`、0 `.kaiwu-data`）；
   - `pnpm typecheck` + `pnpm --filter @kaiwu/registry test` + `pnpm build`；
   - `pnpm audit:semantics`（24/24 全部 100/100）+ `pnpm check:arch`（19/19 全绿）；
   - **仅增量签发新 9 套双产物 Ed25519 Witness**：
     `pnpm sign:manifest --project v34-linear-workspace,v34-screen-studio,v34-family-fluid,v34-poolsuite-os,v34-axiom-hud,v34-resend-dev,v34-raycast-cmd,v34-nothing-dot,v34-rauno-craft`
     （9/9 `[PASS]` 即已实测双产物离线 HTML + 脱壳 React 19 全部 12/12 Tier 2 规则与等价因果回放！签完单独 commit 9 份 `witness.json` + `manifest.json`）；
   - **动态端口工作台实机快验 + 肉眼审图**（动态端口 `0`，严禁碰 `4360/4361`）：Playwright 遍历新 9 套加载 HTTP 200 + 0 console/page 错 + 4 套侧栏（Linear/Screen Studio/Family/Poolsuite）真实点击验证 L4 路由精准选中 + 截屏并用 `read_file` 肉眼抽检/全检 PNG 确认无白屏/错位/对比度问题，随即关闭临时服务并删临时图！
2. **「只复测失败项」铁律**：若某项失败，修复后**只复测失败的那 1 项**（例如某 1 套模板 `sign:manifest` 失败，修完只传 `--project <该1套>` 重签），严禁重跑前面已绿的门禁！

## 6. 关进程、清下级分支与硬证据汇报
先确认动态测试进程已退出（防 Windows 文件锁），逐个 `worker-release` + `worktree rm` 清理全部 4 个下级施工分支并更新 `CTRL_STATE.md`，核对 `git status --short` 干净，向 Master 发送 `worker_done` 汇报集成分支名、最新 commit SHA、合入清单与 Tier 1 全部门禁真实退出码及实测摘要。
