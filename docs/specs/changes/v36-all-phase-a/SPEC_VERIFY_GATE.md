# SPEC_VERIFY_GATE · Phase A 统一自动化与实机验收门禁清单（`v36-all-phase-a`）

> 由管控与验收 AGY（`ctrl-v36-all-phase-a`）在 Wave 1 + Wave 2 全部 8 路施工分支合入集成分支后统一执行。全部 14 项必须 **100% PASS（退出码 0）**。

| 门禁编号 | 验收项 | 精确执行命令 / 判定方式 | 必须满足的客观通过断言 |
|---|---|---|---|
| **VG-A01** | 三处只读旧仓 & 全部 32 份 `template.html` 零污染 | `git diff --name-only main..HEAD -- '**/template.html'` + 15 套 LF SHA-256 核对 + 3 处旧仓基线 | 0 份 `template.html` 改动，0 个 `apps/workbench/server/*` 改动，全部基线 SHA 100% 匹配 |
| **VG-A02** | 全仓 TypeScript 编译 | `pnpm typecheck` | 退出码 0，16/16 包零错误 |
| **VG-A03** | 全仓单元测试 | `pnpm test` | 退出码 0，含 `registry.test.ts`（34 组件 / 15 壳层 / 10 tactile-3d / 6 DOM_SYNCED_3D）与 `mcp.test.ts`（自建 legacy fixture）全绿 |
| **VG-A04** | 全仓构建 | `pnpm build` | 退出码 0，零报错 |
| **VG-A05** | 15 套 `v36-dual` 语义审计 | `pnpm audit:semantics` | 退出码 0，全部 **15/15** `v36-dual` 旗舰均为 **100/100 Pass** |
| **VG-A06** | 全仓 19 项架构硬守卫 | `pnpm check:arch` | 退出码 0，全部 19/19 `[PASS]`（含 32 模板连续层级 & 0 裸名、零特判含 Phase A 7 套、15 旗舰 100/100） |
| **VG-A07** | 新 7 套 `v36-dual` 双产物 Ed25519 签发（含首席旗舰 `flagship_strict_v36`） | `pnpm sign:manifest --project v34-defined-aurora,flagship-kevin-fde,flagship-atelier-os,flagship-kinetix-studio,flagship-spatial-editorial,flagship-scrolltide-3d,v34-ui-moments-36` | 退出码 0，7/7 `[PASS]`（含 `v34-defined-aurora` 严苛 `flagship_strict_v36` 18/18 双 Tier 2 离线验签通过），已干净 commit |
| **VG-A08** | 15 套同 `runId` 双轨性能基准 | `pnpm bench:dual` | 退出码 0，单次调用输出全部 15 份同 `runId` 报告，每 8 套平滑重启 Browser，全部 FLIP / 首帧 / 首交互预算全绿 |
| **VG-A09** | 历史全门禁零回归（含 `VG-36-13` Aurora 18/18 strict） | `pnpm verify:gate:w12`、`pnpm verify:gate:w34`、`pnpm verify:gate:p2` | 全部退出码 0，零回归 |
| **VG-A10** | MCP 10 工具 Stdio 协议门禁 | `pnpm verify:gate:mcp` | 退出码 0，8/8 全绿 |
| **VG-A11** | Rebirth + Phase A 主门禁 | `pnpm verify:gate` | 退出码 0，覆盖 34 组件、15 套 `v36-dual`、全部 7 套新旗舰双产物 Tier 2 + 交互 + 锁区漂移 422 拒收 + Aurora 叙事直驱 + 15 套基准与五态实拍 |
| **VG-A12** | 动态端口工作台实机验真（绝不碰 `4360/4361`） | 动态端口启动工作台，Playwright 打开控制域依次切至 Phase A 全部 7 套旗舰 | 全部 7 套加载 HTTP 200、0 控制台/页面报错、0 错级红标、0 裸名、侧栏 6 路由点击（Atelier / Kinetix）精准选中对应独立 `L4` 中文语义节点 |
| **VG-A13** | 肉眼审图签核 | 使用 `read_file` 亲自逐张审阅 Phase A 7 套旗舰的动态端口实拍截图与五态实拍截图 | 确认 3 套 WebGL2 空间画面（极光磁流体 / Ω 冲压场 / 镂空棱晶）、暖玉宣纸、暗金光学、6 大 3D 舞台与 36 微交互矩阵质感精致、对比度清晰、0 截断/重叠/白屏/溢出 |
| **VG-A14** | 仓库洁净与下级分支清理 | `git status --short` + 检查未追踪 `.kaiwu-data` | 工作区完全干净，0 `.kaiwu-data` 入库，Wave 1+2 全部 8 个下级施工分支与 worktree 均已彻底释放清理 |
