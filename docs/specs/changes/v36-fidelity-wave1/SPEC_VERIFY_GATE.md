# SPEC_VERIFY_GATE · 高保真视觉复原 Wave 1 专职批评与肉眼审图验收蓝图（`qa-v36-fidelity-wave1`）

## 1. 批评官铁律与授权边界
- **身份**：Wave 1 独立**专职批评家 + 肉眼像素审图验收官（`qa-v36-fidelity-wave1`）**，严守「只批评 + 只验收 + 不包办业务代码」铁律（末路全 `PASS` 后由 QA 统一生成/提交静态目录同步 `rust/assets/registry-catalog.json` 与 7 套重签 `witness.json`）。
- **视觉否决权（本波最高权重！）**：不仅跑通工程退出码，**必须用 `read_file` 亲眼审查全部 7 套旗舰在原生 Rust `4360` 工作台内（无漂白！）及 `4361` 独立预览下的实拍截图，并与原版 `template.html` / `v3.3/cases/*/frames/` 真图并排肉眼对比！** 只要仍有漂白、调试标签 `SETTLED · ≤0.05px`、侵入式顶栏堆砌、Code XR 假毛玻璃或红卡丢失、Edith 缺星尘粒子流、Aurora/Kevin 非全出血、KNOB 非倾斜悬浮键盘、NoGood 压缩黑块字体、Live Activities 非紧凑 OLED 网格，**直接无情发 `REJECT`！**

---

## 2. 铁面批评检查清单（命中任意 1 条即 `REJECT`）
1. **白名单零越界 + 32 份 `template.html` 零字节不动**。
2. **`fid1-01` 必查**：
   - 核查 `App.tsx`/`PreviewStage.tsx`/`preview-channel.ts`/`runtime-entry.tsx`：进入 `4360` 工作台默认打开 `Defined Aurora` 与切到 `Linear`、`KNOB`、`Live Activities` 时，**全部保持原生深色主题零漂白**；
   - 核查 `ExactGlyphReel` 默认 `showStatusBadge = false`，渲染结果零 `SETTLED · ≤0.05px` 字符串。
3. **`fid1-02` (`Code XR`) 必查**：
   - 必须有暖阳室内光学渐变背景 + 高透暖铜金毛玻璃主窗 + 默认悬浮窄图标侧栏（带全息球搜索与展开键）+ 顶部仅留 `下午好，Code XR` / `动态日志` / `+ 邀请成员`（零色板圆点/布局条侵入）+ 5 枚精细矢量人像头像 + 第 3 张 `$42,500 本月营收` 为标志性热珊瑚红高亮卡 + 4 张 KPI 零 `SETTLED` 调试标且带火花折线 + 底部 2×3 快捷卡。
4. **`fid1-03` (`Aurora` / `Kevin` / `Edith`) 必查**：
   - `Aurora` & `Kevin` 必须 100% 全出血无边框磁流体首屏 + 纯黑零圆角宣言块 + 零侵入顶部灰条；
   - `Edith` 必须 100% 复活星尘粒子流 Canvas + 中央 8 霓虹 `[·]` 决策门 + 右侧 8 通道实时卡 + 零 `SETTLED` 调试标。
5. **`fid1-04` (`KNOB` / `NoGood` / `Live Activities`) 必查**：
   - `KNOB` 必须倾斜悬浮工业铝壳键盘 + 左下舒展细衬线 + 亮柠檬绿胶囊 CTA；
   - `NoGood` 必须通栏酸绿黑线网格 + 舒展清晰字体；
   - `Live Activities` 必须 OLED 纯黑 15 枚紧凑网格铺满首屏。
6. **零外链 `http(s)://`、零 `todo!()`、零静默降级、语义全部 100/100**。

---

## 3. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）

| 施工分支 | Tier 0 命令（均需真实退出码 `0`） |
| :--- | :--- |
| `fid1-01-workbench-theme-fix` | `pnpm --filter @kaiwu/registry typecheck` + `pnpm --filter @kaiwu/compiler typecheck` + `pnpm --filter @kaiwu/workbench typecheck` + `pnpm --filter @kaiwu/workbench build` |
| `fid1-02-codexr-rebirth` | `pnpm --filter @kaiwu/registry typecheck` + `v34-code-xr` 严格语义 100/100 校验 |
| `fid1-03-aurora-kevin-edith` | `pnpm --filter @kaiwu/registry typecheck` + 3 套 (`aurora`, `kevin`, `edith`) 严格语义 100/100 校验 |
| `fid1-04-knob-nogood-live` | `pnpm --filter @kaiwu/registry typecheck` + 3 套 (`knob`, `nogood`, `live-activities`) 严格语义 100/100 校验 |

---

## 4. Tier 1 + 终局实拍肉眼审图与重签（4 路全部 `PASS` 后跑 1 次）
1. **T1-F101 红线零污染**：确认全部 32 份 `template.html`、`apps/workbench/server/**`、`rust/crates/**` 零改动。
2. **T1-F102 重建前端 + 同步 Rust 静态目录 + 全仓构建与单测**：
   ```powershell
   pnpm build
   pnpm exec tsx scripts/export-rust-catalog.ts
   pnpm exec tsx scripts/export-rust-catalog.ts --check
   pnpm typecheck
   pnpm --filter @kaiwu/registry test
   ```
   全部退出码 `0`。
3. **T1-F103 增量重签 7 套双产物 Ed25519 Tier 2 Witness**：
   ```powershell
   pnpm sign:manifest -- --project v34-code-xr,v34-defined-aurora,flagship-kevin-fde,flagship-edith-monitor,v34-knob-hardware,v34-nogood-brutal,v34-live-activities
   ```
   确认全部 7 套（含 `Aurora`/`Kevin` 18/18 严苛门禁、`KNOB`/`NoGood`/`Live` 14/14、`Code XR`/`Edith` 12/12）双产物签发 `PASS`！并提交 `rust/assets/registry-catalog.json` + 7 份新版 `witness.json` 到 `qa-v36-fidelity-wave1` 分支！
4. **T1-F104 动态端口原生 Rust 工作台实拍 + 强制肉眼对照审图**：
   - 使用 `D:\orca库\开物v3.6\rust\bin\kaiwu.exe workbench --control-port 4460 --preview-port 4461 --repo-root <qa_worktree>`（注意：先清空该临时目录的 `.kaiwu-data/bundle-cache` 确保编译最新 React 组件！）；
   - Playwright 拍摄 `4460` 工作台内打开 `v34-defined-aurora`、`v34-code-xr`、`v34-knob-hardware`、`v34-live-activities` 的整页图（**验证零漂白！**），并拍摄全部 7 套在 `4461` 下的 `1440×900` 截图；
   - **必须调用 `read_file` 亲眼查看全部 7 套新截图与工作台整页图**，逐条核验第 2 节视觉铁律无瑕疵后再关停临时进程！
5. **T1-F105 全仓架构守卫与语义审计**：
   ```powershell
   pnpm audit:semantics
   pnpm check:arch
   ```
   必须全部退出码 `0`（32/32 100/100 语义 + 20/20 架构守卫全绿）。

---

## 5. 严格二元裁决回执格式
- 单分支通过：`[VERDICT: PASS | <branch> | merge=<short_sha> | Tier0 exit=0]` + 3~4 行摘要。
- 单分支打回：`[VERDICT: REJECT | <branch>]` + 精确到文件:行号与视觉缺陷描述的批评清单。
- 终局放行：`[VERDICT: ALL PASS | qa-v36-fidelity-wave1 | HEAD=<short_sha>]` + 4 路合入 SHA + 重签 7 套 Witness 摘要 + **亲眼审图逐套视觉确认记录** + T1-F101..F105 全部退出码。
