# SPEC_VERIFY_GATE · 高保真视觉复原 Wave 2 专职批评与肉眼审图验收蓝图（`qa-v36-fidelity-wave2`）

## 1. 批评官铁律与授权边界
- **身份**：Wave 2 独立**专职批评家 + 肉眼像素审图验收官（`qa-v36-fidelity-wave2`）**，严守「只批评 + 只验收 + 不包办业务代码」铁律（末路全 `PASS` 后由 QA 统一同步 `rust/assets/registry-catalog.json` 并重签全部 12 套新版 `witness.json`）。
- **视觉否决权（本波最高权重）**：不仅核对退出码，**必须用 `read_file` 亲眼审阅全部 12 套旗舰在动态端口原生 Rust `4461` 独立预览（`1440×900`）与 `4460` 工作台（验证零漂白与 `ENG: PASS`）下的实拍截图，并与 `C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\audit32\orig-*.png` 逐套并排肉眼对比！** 只要任意一套仍存在侵入式顶栏切换条、失真分栏、丢毛玻璃/辉光/3D 景深、丢关键元素或 `UI-03` 稳定超时，**无情发 `REJECT` 并给精确到文件:行号的返工清单！**

---

## 2. 铁面批评检查清单（命中任意 1 条即 `REJECT`）
1. **白名单零越界 + 全部 32 份 `template.html` / `apps/workbench/server/**` / `rust/crates/**` 零字节不动**。
2. **`fid2-01` 必查**：
   - `v34-screen-studio`：单列大宽幅暗紫 macOS 预览窗（无右侧分栏挤窄）+ 窗下水平条 + 通栏 3 轨时间轴 + 无顶栏外观切换条；
   - `v34-poolsuite-os`：复古 2px 黑边硬阴影悬浮菜单栏（含原版 3 主题文字 Tab）、无巨型斜体标题压扁、3 列等高齐平 Mac 9 窗口、底栏 **4 列横向频道卡片**；
   - `v34-data-charts-12`：极简单行顶栏、纯深黑 `#050508` **全宽居中霓虹辉光 Hero 主图**（带 `#heroGlow` 发光、无左 1/3 黑框挤压）+ 3×4 矩阵。
3. **`fid2-02` 必查**：
   - `v34-haven-admin`：暖灰景深 + 高透暖灰大圆角主窗、极简无侵入顶栏、左下 **Quarterly Target 4 枚圆形 `Metric` 键**、右下渐变蓝波形 + 纯白大圆播放键、内层卡片零嵌套 `backdrop-filter`；
   - `v34-refract-crm`：暖棕百叶窗暖光 + 色散液态玻璃、`Good morning, Leah` 极简顶栏（无侵入切换条）、拨号台金棕圆头像 + **居中通话 3 圆键**、折叠动画 `<= 210ms` 零超时；
   - `flagship-atelier-os`：宣纸暖阳底图 + 朱漆毛玻璃边栏 + `25px` 暖玉半透明大玻璃托盘、`上午好，沈砚` 与朱漆 `新建委任` 极简顶栏、层次饱满的暖棕朱漆渐变主卡与陶土强调 KPI 卡。
4. **`fid2-03` 必查**：
   - `v34-linear-workspace`：全高贴边 `78px` 左窄栏、极黑 `#08090a` 配色、纯净顶栏、**底部全宽通栏左右分栏 `Interactive Code Diff`**；
   - `v34-axiom-hud`：56×56px 深黑坐标网格、透明无边框营销顶栏、大号左对齐 Hero（双 CTA）、一体化单外壳通栏 `.query-hud`（**通栏 APL 编辑器 + 通栏 16 柱橙色直方图** + 通栏日志表）；
   - `flagship-kinetix-studio`：独立 `64px` 简洁暗黑控制平面顶栏（`控制平面 / 总览` + `8/8 节点在线` + 仅 3 业务钮）、暖琥珀/冰蓝光晕与点阵、`1.7fr:1fr` / `1.55fr:1fr` 比例、底栏推理队列双大号预测格。
5. **`fid2-04` 必查**：
   - `flagship-kinetic-loaders-18`：单行 `86px` `.masthead`（零双层白盒/色板/布局条）、瑞士暖纸 `#EAEAE5` + 朱红 `#FF4F17`、无外框 **3 列等宽 `aspect-ratio: 1` 大呼吸感正方形画廊**；
   - `v34-ui-moments-36`：极简单行 `.um-topbar`（拆掉 72px 巨型头部）、OLED 纯黑 `#000000`、6×6 高密矩阵首屏完整露 4 行以上卡片；
   - `flagship-scrolltide-3d`：深蓝灰 `#0f172a` 极简顶栏、深黑 `#07080c` 高对比画布、`270px` + `perspective: 900px` 展台与 6 组 3D 纵深光影（背面模糊压暗、阶梯透明度、彩色辉光）。
6. **零 `http(s)://` 外链、零 `SETTLED` 调试标、零静默降级、语义全仓 32/32 100/100**。

---

## 3. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）
每收到 1 路施工分支：
1. 核对白名单与铁面逐行审查（查外链、侵入顶栏、嵌套 `backdrop-filter`、构图与 EU 契约）；
2. 无问题则 `git merge --no-ff kevincc/<branch>`；
3. 运行：
   - `pnpm --filter @kaiwu/registry typecheck`
   - `pnpm audit:semantics`（确认 32/32 `100/100`）
4. 输出 `[VERDICT: PASS | <branch> | merge=<sha> | Tier0 exit=0]` 并保持 `--keep-open` 待命。

---

## 4. Tier 1 + 终局实拍肉眼审图与 12 套重签（4 路全部 `PASS` 后执行 1 次）
1. **T1-F201 红线零污染**：核验基线至 `HEAD` 中全部 32 份 `template.html`、`apps/workbench/server/**`、`rust/crates/**` 为 0 处改动；
2. **T1-F202 重建 + 同步 Rust 目录 + 全仓类型与单测**：
   ```powershell
   pnpm build
   pnpm exec tsx scripts/export-rust-catalog.ts
   pnpm exec tsx scripts/export-rust-catalog.ts --check
   pnpm typecheck
   pnpm --filter @kaiwu/registry test
   ```
3. **T1-F203 批量重签全部 12 套双产物 Ed25519 Tier 2 Witness**：
   ```powershell
   pnpm sign:manifest -- --project v34-screen-studio,v34-poolsuite-os,v34-data-charts-12,v34-haven-admin,v34-refract-crm,flagship-atelier-os,v34-linear-workspace,v34-axiom-hud,flagship-kinetix-studio,flagship-kinetic-loaders-18,v34-ui-moments-36,flagship-scrolltide-3d
   ```
   确认全部 12 套双产物门禁全绿（9 套 12/12 + 3 套 14/14，零 `UI-03` 超时），提交更新后的 `rust/assets/registry-catalog.json` + 12 份新版 `witness.json` 到 `qa-v36-fidelity-wave2` 分支！
4. **T1-F204 动态端口 `4460/4461` 原生 Rust 工作台 12 套实拍 + 强制肉眼对照审图**：
   - 清空 QA worktree 下 `.kaiwu-data/bundle-cache`；
   - 启动 `D:\orca库\开物v3.6\rust\bin\kaiwu.exe workbench --control-port 4460 --preview-port 4461 --repo-root <qa_worktree>`（记录 PID，严禁触碰 4360）；
   - 将截图保存至 `D:\Temp\qa-fid2-shots\`（严禁放入 git worktree）：
     - 全部 12 套在 `4461` 下的 `1440×900` 截图；
     - 抽拍 4 套典型（`v34-screen-studio`, `v34-haven-admin`, `v34-linear-workspace`, `flagship-kinetic-loaders-18`）在 `4460` 工作台整页图验证零漂白与 `ENG: PASS`；
   - **必须调用 `read_file` 亲眼逐套审阅全部 12 套新图并与 `orig-*.png` 对照**；发现明显失真立即无情发 `REJECT` 并按 PID 关停临时进程回退！
   - 全部过关后按 PID 精准关停临时 `4460/4461` 进程；
5. **T1-F205 全仓语义与架构守卫 + 洁净确认**：
   - `pnpm audit:semantics`（32/32 100/100）
   - `pnpm check:arch`（20/20 PASS）
   - 确认 `git status` 完全洁净，输出 `[VERDICT: ALL PASS | qa-v36-fidelity-wave2 | HEAD=<short_sha>]` 与逐套肉眼审图记录。
