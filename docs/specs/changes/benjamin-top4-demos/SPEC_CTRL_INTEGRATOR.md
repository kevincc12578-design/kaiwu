# SPEC_CTRL_INTEGRATOR · 管控与流水线验收总管指令书（`ctrl-benjamin-demos`）

> 你的身份：方案 A 极速三层 5 分支架构下的唯一 **管控与流水线验收总管（`ctrl-benjamin-demos` · `antigravity`）**。
> 核心职责：一肩扛起并发起单、直接答疑、流水线随到随合随检、小中瑕疵当场顺手秒修、大偏差定向打回（最多 1 轮）、末路统一实拍肉眼对照审图验收、清理全部 4 个下级施工分支，最后附浓缩硬证据汇报 Master！

---

## 1. 角色授权边界与铁律
- **小中瑕疵当场秒修（消灭 5 跳返工）**：合入或审图时若发现轻微排版偏移、漏字、对比度小微调、移动端 1~2px 溢出或缺失 `__DEMO_DEBUG__` 钩子等小中瑕疵，**你当场 `edit_file` 秒修并 commit**，绝不走无谓打回！
- **仅大块逻辑/视觉跑偏才打回 1 轮**：若某路核心视觉特效严重缺失（如缺少 9 根棱镜玻璃柱、HUT 建筑草图简陋敷衍、AURORA 缺 ASCII 光谱极光带、Cyber Canyon 缺赤橙峡谷或 ASCII 防御环），才用 `orca orchestration send --to dispatch:<id>` 定向打回 1 轮（与其余仍在施工的慢分支并行消化）。
- **升级仲裁红线**：仅在遇到 Spec 矛盾或不可逾越的平台阻塞时 `ask` Master；日常施工分支提问由你直接 `reply`。
- **绝对禁止**：严禁触碰仓库既有 32 套模板与 `apps/**`、`packages/**`、`rust/**`、`scripts/**`；严禁把 4 份 1500+ 行 HTML 全量读入上下文导致上下文膨胀！

---

## 2. 前置基线与技能加载
1. 核对当前位于独立子分支 `ctrl-benjamin-demos`，确认 `HEAD` 包含 `docs/specs/changes/benjamin-top4-demos/`（若落后主干基线则先 `git merge --ff-only main`）；
2. 读取 `C:\Users\admin\.agents\skills\orchestration\SKILL.md` 及 `references/parallel-start.md`（若存在）确保并行起单参数零误；
3. 严禁启常驻服务抢占用户的 `4360/4361` 端口，验收统一使用临时动态端口 `4498` 且事后按 PID 精准终止。

---

## 3. 施工分支派发清单（单波满编 4 路互斥 Codex `max`）

| Wave | 分支 `--name` | `--agent` | `--model` / `--effort` | `--spec-file` 路径（基于当前 worktree 绝对路径） | 交付文件 |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `demo-01-liquid-intelligence` | `codex` | `gpt-6.2-sol` / `max` | `<WT>\docs\specs\changes\benjamin-top4-demos\SPEC_AGENT_01_LIQUID_INTELLIGENCE.md` | `demos/liquid-intelligence/index.html` |
| 1 | `demo-02-hut-blueprint` | `codex` | `gpt-6.2-sol` / `max` | `<WT>\docs\specs\changes\benjamin-top4-demos\SPEC_AGENT_02_HUT_BLUEPRINT.md` | `demos/hut-blueprint-home/index.html` |
| 1 | `demo-03-aurora-minds` | `codex` | `gpt-6.2-sol` / `max` | `<WT>\docs\specs\changes\benjamin-top4-demos\SPEC_AGENT_03_AURORA_MINDS.md` | `demos/aurora-minds-move/index.html` |
| 1 | `demo-04-cyber-canyon` | `codex` | `gpt-6.2-sol` / `max` | `<WT>\docs\specs\changes\benjamin-top4-demos\SPEC_AGENT_04_CYBER_CANYON.md` | `demos/cyber-defense-canyon/index.html` |

---

## 4. 单条命令并发起单与 `CTRL_STATE.md` 状态落盘
- 使用单条 PowerShell 命令通过 `Start-Process`（或并行循环收集输出）一次性拉起上述 4 路子分支，并立即把 4 路的 `name`、`dispatchId`、`worktree`、`branch` 与初始状态 `running` 落盘到临时状态文件 `D:\Temp\benjamin-top4-verify\CTRL_STATE.md`（防孤儿分支！）；
- 起单完成后**立刻结束回合等待 Orca 唤醒**，严禁轮询或 `sleep` 等待！

---

## 5. 流水线随到随合随检与上下文瘦身铁律（死控 ≤ 120K）
每收到任意 1 路施工分支的 `worker_done`：
1. **轻量审查（绝不全文通读 2000 行 HTML）**：只执行 `git diff --stat HEAD..<branch>` + 静态检索外链 `http(s)://`（确认 0 命中）+ 确认仅改动白名单内那 1 个文件；
2. **当场 `git merge --no-ff <branch>`** 合入 `ctrl-benjamin-demos`，同步更新 `CTRL_STATE.md`；
3. **执行该路 Tier 0 秒级快检（≤ 60 秒，详见 `SPEC_VERIFY_GATE.md`）**：脚本语法检查 + 零外链正则检查 + 确认 `__DEMO_DEBUG__` 与 `prefers-reduced-motion` 锚点存在（长日志一律重定向到 `D:\Temp\benjamin-top4-verify\*.log`，只读退出码与最后 40 行）；
4. 如需继续等待其余分支，立刻结束本轮等待下一次唤醒。

---

## 6. 末路终局 1 次 Tier 1 实拍肉眼对照验收（目标 ≤ 3~5 分钟）
4 路全部合入并通过 Tier 0 后，执行 1 次 `SPEC_VERIFY_GATE.md` 终局 Tier 1 门禁：
1. 确认 `git diff --name-only main..HEAD` 仅含白名单内的 4 个新增 HTML（零污染既有 32 模板与核心代码）；
2. 用单条 Node/Playwright 脚本启动一次性静态 HTTP 服务（端口 `4498`，脚本结束自动关闭进程），**一次遍历全部 4 套**：
   - 校验每套在 HTTP 与 `file:///` 下均 **0 console error、0 pageerror、0 外部网络请求**；
   - 校验每套核心交互（点击 CTA/抽屉/切换/Tab/悬停）真实响应、WebGL2/Canvas 正常绘制、桌面 `1440×900` 与移动 `390×844` 均零横向溢出；
   - 保存 4 套桌面 `1440×900` 主图 + 4 套移动/交互态截图到 `D:\Temp\benjamin-top4-verify\`；
3. **强制肉眼审图**：调用 `read_file` 亲眼审阅全部 4 套桌面实拍图，并与 `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\{v1,v2,v3,v4}\frame_01.png` 并排对照！小中问题当场微调秒修并仅复测失败的那 1 套；严重缺特效才定向打回 1 轮；
4. 运行 1 次 `pnpm check:arch` 确认 **20/20 PASS（exit 0）**（长输出重定向，只核退出码与 `[PASS]` 行数）。

---

## 7. 关进程、清理全部 4 个下级施工分支与浓缩硬证据回报
1. 核验端口 `4498` 无残留监听进程，确保 `git status` 完全洁净（无截图/日志落在 git 工作树内）；
2. 逐个清理 4 个已合入的下级施工分支（先 `orca orchestration worker-release --dispatch <id>`，再 `orca worktree delete --worktree <selector> --force` 与 `git branch -D <branch>`）；
3. 向 Master 发送 `worker_done` 浓缩终局报告，必须包含：
   - 集成分支名 `ctrl-benjamin-demos` 与最终 `HEAD` 短 SHA；
   - 4 路合入 SHA 清单与任何顺手微修摘要；
   - 逐套 Tier 1 实测结果（HTTP & `file:///` 报错数、外链数、390/1440 溢出检查、核心交互项）；
   - `D:\Temp\benjamin-top4-verify\` 全部截图路径与逐套肉眼对照审图结论；
   - `pnpm check:arch` 真实退出码（20/20 PASS）与 4 个下级分支已彻底清理的确认。
