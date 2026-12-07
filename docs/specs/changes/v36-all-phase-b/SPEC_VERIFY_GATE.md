# SPEC_VERIFY_GATE · Phase B 分层验收门禁清单（`v36-all-phase-b`）

> 严格执行新版**分层验收与防爆纪律**：
> - **Tier 1（增量快门禁 · 本轮默认必跑，目标 ≤ 5~8 分钟）**：验证全部 9 套新旗舰与核心红线，修错后**只复测失败项**，长输出重定向至临时日志文件只读最后 40 行/报错行；
> - **Tier 2（全仓发版重门禁 · 本轮默认跳过）**：留待 Phase C 达成 32/32 终极封板时统一执行一次。

## Tier 1 · 增量快门禁（本轮默认必跑，全部必须退出码 0）

| 编号 | 验收项 | 精确命令 / 判定方式 | 通过断言 |
|---|---|---|---|
| **T1-B01** | 红线零污染核验 | `git diff --name-only main..HEAD -- '**/template.html' 'apps/workbench/server/**' '.kaiwu-data/**'` | 输出为空（0 `template.html`、0 服务端文件、0 `.kaiwu-data`） |
| **T1-B02** | 编译、Registry 单测与构建 | `pnpm typecheck`、`pnpm --filter @kaiwu/registry test`、`pnpm build`（输出重定向日志文件只看退出码与尾行） | 全部退出码 0（43 组件 / 24 壳层全绿） |
| **T1-B03** | 全仓语义与 19 项架构硬守卫 | `pnpm audit:semantics` + `pnpm check:arch` | 全部 **24/24** `v36-dual` 均为 **100/100 Pass**；**19/19** 架构守卫全绿 |
| **T1-B04** | 新 9 套双产物 Ed25519 Tier 2 增量签发 | `pnpm sign:manifest --project v34-linear-workspace,v34-screen-studio,v34-family-fluid,v34-poolsuite-os,v34-axiom-hud,v34-resend-dev,v34-raycast-cmd,v34-nothing-dot,v34-rauno-craft` | 退出码 0，9/9 `[PASS]`（离线 HTML + 脱壳 React 19 双产物均过 12/12 Tier 2 规则与等价因果回放！），新 9 份 `witness.json` + `manifest.json` 已干净 commit |
| **T1-B05** | 动态端口工作台实机验真 + 肉眼审图（绝不碰 `4360/4361`） | 动态端口起服，Playwright 依次切至新 9 套模板并截图；实测 4 套带侧栏模板（Linear/Screen Studio/Family/Poolsuite）点击侧栏路由图标精准选中左树对应独立 L4 节点；用 `read_file` 逐张审阅 9 张实拍 PNG 后关闭服务并删临时图 | 9/9 HTTP 200、0 console/page 报错、0 错级红标、0 裸名、4/4 侧栏 L4 路由联动精准命中、肉眼审图 0 白屏/错位/溢出/对比度缺陷 |
| **T1-B06** | 仓库洁净与下级分支清理 | `git status --short` + 确认 4 个下级分支与 worktree 全部释放清除 | 工作区完全干净，无遗留进程与孤儿分支 |

## Tier 2 · 全仓发版重门禁（Phase B 默认跳过，Phase C 32/32 终极封板统一执行）
- `pnpm test` 全仓 15 包、`pnpm bench:dual`（32/32 同 `runId`）、`pnpm verify:gate:w12 / w34 / p2 / mcp` 与 `pnpm verify:gate` 全仓大回归。
