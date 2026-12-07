# SPEC_VERIFY_GATE · BenjaminUIX Top-4 演示三层流水线验收门禁（`ctrl-benjamin-demos`）

## 1. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）
每收到 1 路施工分支 `worker_done` 并完成白名单核查与 `--no-ff` 合入后，仅执行该路 1 条秒级快检（全部需退出码 `0`）：
- 核对 `git diff --name-only HEAD~1..HEAD` 仅包含该路独占的 1 个 `demos/<slug>/index.html`；
- 正则核查该文件 `http://` / `https://` 命中数为 `0`；
- 抽提内联 `<script>` 过 `node --check` 零语法报错；
- 确认文件包含 `__DEMO_DEBUG__` 与 `prefers-reduced-motion`。

## 2. Tier 1（终局快联调与实拍肉眼审图 · 4 路全合入后仅跑 1 次，目标 ≤ 3~5 分钟）
1. **T1-B01 红线零污染**：`git diff --name-only main..HEAD` 严格只含以下 4 个新增文件（0 处既有文件修改）：
   - `demos/liquid-intelligence/index.html`
   - `demos/hut-blueprint-home/index.html`
   - `demos/aurora-minds-move/index.html`
   - `demos/cyber-defense-canyon/index.html`
2. **T1-B02 单脚本无头 Chromium 4 套实机联验（端口 `4498` + `file:///`）**：
   - 使用单个脚本启动一次性静态 HTTP 服务（端口 `4498`，结束自动退出零残留），遍历全部 4 套页面：
     - **HTTP & `file:///` 双入口**：0 console error、0 pageerror、0 外部网络请求、`window.__DEMO_DEBUG__.ready === true`；
     - **断点零溢出**：`1440×900` 与 `390×844` 均满足 `document.documentElement.scrollWidth <= window.innerWidth`；
     - **核心真实交互**：
       - `liquid-intelligence`：点击 `Book Demo` 打开预约弹窗、`Esc` 关闭、鼠标横扫棱镜区无报错；
       - `hut-blueprint-home`：点击 `Explore Our Plans` 打开户型抽屉并加入购物车使计数变化；
       - `aurora-minds-move`：点击右下 `Recent Work` 堆叠卡轮换作品、点击底部 `Services` 导航生效；
       - `cyber-defense-canyon`：点击 `SEE THE DASHBOARD` 滑出威胁拦截 HUD 并触发一次模拟拦截；
     - **保存截图到 `D:\Temp\benjamin-top4-verify\`**：
       - `d1_liquid_1440.png`、`d1_liquid_390.png`
       - `d2_hut_1440.png`、`d2_hut_390.png`
       - `d3_aurora_1440.png`、`d3_aurora_390.png`
       - `d4_cyber_1440.png`、`d4_cyber_390.png`
3. **T1-B03 强制肉眼对照原视频审图**：
   - 调用 `read_file` 亲眼查看上述 4 张 `1440` 桌面实拍图，并与 `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\{v1,v2,v3,v4}\frame_01.png` 并排对照；
   - 若某套存在小中瑕疵由 `ctrl-benjamin-demos` 当场微修并**仅复测失败的那 1 套**；若核心特效大块缺位则打回原分支最多 1 轮。
4. **T1-B04 全仓架构守卫零回归**：
   - 执行 `pnpm check:arch`（重定向日志只看退出码与汇总），必须 **20/20 PASS（exit 0）**。

## 3. Tier 2（发版重门禁 · 默认跳过）
- 本任务不改动开物 32 套模板与 Rust Crate，故跳过全仓 `sign:manifest` 与 Cargo 全量回归。
