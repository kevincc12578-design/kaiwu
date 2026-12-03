# SPEC_VERIFY_GATE · 高保真视觉复原 Wave 3 收官验收与全仓 32/32 终局门禁（`qa-v36-fidelity-wave3`）

## 1. 批评官铁律与授权边界
- **身份**：Wave 3 收官独立**专职批评家 + 肉眼像素审图验收官（`qa-v36-fidelity-wave3`）**，严守「只批评 + 只验收 + 不包办业务代码」铁律（末路全 `PASS` 后由 QA 统一同步 `rust/assets/registry-catalog.json` 并重签全部 10 套新版 `witness.json`）。
- **视觉否决权（最高权重）**：必须调用 `read_file` 亲眼审阅全部 10 套旗舰在动态端口 `4461`（`1440×900`）与抽样 `4460` 工作台（验证零漂白与 `ENG: PASS`）下的实拍截图，并与 `orig-*.png` 并排对照；只要仍有顶栏侵入切换条、失真配色、丢失标志细节或 `UI-03` 稳定超时，直接无情发 `REJECT` 并给精确到文件:行号的返工清单！

---

## 2. 铁面批评检查清单（命中任意 1 条即 `REJECT`）
1. **白名单零越界 + 全部 32 份 `template.html` / `apps/workbench/server/**` / `rust/crates/**` 零字节不动**。
2. **外观控件完整下沉校验**：全部 10 套首屏顶栏零侵入式主题/色板/布局切换条，同时页尾保留 `#*-theme-toggle` 与 `data-layout-choice` DOM（兼容 `v36-rebirth-browser.ts` 与 `dual-export-probes.ts`），每套注册 Token 数量严格无增删（9 套均为 20 枚，`registry test 10/10` 全绿）。
3. **逐套视觉核查**：
   - `v34-rauno-craft`：悬浮圆角顶栏、深黑 `#0b0b0c` + 琥珀辉光、柔光悬浮 8 药丸径向菜单；
   - `v34-resend-dev`：居中渐变大标题 Hero、纯黑 OLED `#000000` + `#10b981`、暗色邮件预览、纯净顶栏；
   - `v34-raycast-cmd`：居中双行 Hero、悬浮圆角顶栏、深邃 `#070709` + 火焰红 `#ff6363`；
   - `v34-nothing-dot`：悬浮圆角顶栏、`999px` 胶囊 3 模式条、紧凑 3×2 卡片直达首屏、纯黑点阵 + `#262626` 细边；
   - `fluxbeam-kinetix`：无缝贴边框架、`1fr auto 1fr` 70px 对称顶栏、低亮度暗金 `#101110/#363833`；
   - `flagship-spatial-editorial`：顶栏右侧恢复仅 `速览 ⌘ K` 1 键、7 图标钮下沉至 `<footer>`、3D 舞台零退化；
   - `v34-family-fluid`：柔和灰底 `#f2f4f7` + 亮天蓝 + 标志性 `28px` 陶瓷大圆角 + 全高左栏 + `Slide to Send`；
   - `v34-amie-collab`：清爽冷白纸底 `#fcfcfd` + 鲜珊瑚红 + 轻盈 `999px` 胶囊钮（彻底消除发黄酒红）；
   - `v34-weeksync-paper`：去除练习本横线与 2px 粗底线，恢复燕麦桌垫 `#d7d4cb` + 奶油纸板 `#f8f7f3` + `A paper-calm workspace` 衬线头；
   - `v34-daylight-eink`：恢复 `#efe9dc`/`#e5bc75` 全局 LivePaper 琥珀过渡、`1.5px` 墨水边框、琥珀选中暖底与 28 天编号格。
4. **零 `http(s)://` 外链、零 `SETTLED` 调试标、零静默降级、语义全仓 32/32 100/100**。

---

## 3. Tier 0（随到随检 · 每路合入后 ≤ 60 秒）
每路合入后执行：
- `pnpm --filter @kaiwu/registry typecheck`
- `pnpm --filter @kaiwu/registry test`（10/10 全绿）
- `pnpm audit:semantics`（32/32 100/100）

---

## 4. Tier 1 + 全仓 32/32 收官终局门禁（4 路全 `PASS` 后执行 1 次）
1. **T1-F301 红线零污染**：确认 32 份 `template.html`、`apps/workbench/server/**`、`rust/crates/**` 为 0 处改动；
2. **T1-F302 全仓重建 + 同步 Rust 目录 + 全仓类型与单测**：
   ```powershell
   pnpm build
   pnpm exec tsx scripts/export-rust-catalog.ts
   pnpm exec tsx scripts/export-rust-catalog.ts --check
   pnpm typecheck
   pnpm --filter @kaiwu/registry test
   ```
3. **T1-F303 批量重签 Wave 3 全部 10 套双产物 Ed25519 Tier 2 Witness**：
   ```powershell
   pnpm sign:manifest -- --project v34-rauno-craft,v34-resend-dev,v34-raycast-cmd,v34-nothing-dot,fluxbeam-kinetix,flagship-spatial-editorial,v34-family-fluid,v34-amie-collab,v34-weeksync-paper,v34-daylight-eink
   ```
   确认全部 10 套双产物全绿零超时，并提交更新后的 `rust/assets/registry-catalog.json` + 10 份新版 `witness.json`（及合理同步的 `apps/workbench/templates/v34/manifest.json`）；
4. **T1-F304 动态端口 `4460/4461` 原生 Rust 工作台 10 套实拍 + 强制肉眼对照审图**：
   - 清空 QA worktree 下 `.kaiwu-data/bundle-cache`，启动动态端口 `4460/4461` 原生 `kaiwu.exe workbench`（记录 PID，绝不触碰 4360）；
   - 将全部 10 套 `4461` 独立预览截图（`1440×900`）+ 4 套典型 `4460` 工作台整页图（`v34-resend-dev`, `v34-amie-collab`, `v34-daylight-eink`, `flagship-spatial-editorial`）保存至 `D:\Temp\qa-fid3-shots\`；
   - **必须调用 `read_file` 亲眼逐套审阅全部 10 套新图并与 `orig-*.png` 对照**；过关后按 PID 精准关停临时进程；
5. **T1-F305 全仓 32/32 封板终局门禁**：
   - `pnpm audit:semantics`（32/32 100/100）
   - `pnpm check:arch`（20/20 PASS）
   - `pnpm verify:gate:mcp`（原生 Rust MCP 8/8 PASS）
   - 确认 `git status` 完全洁净，输出 `[VERDICT: ALL PASS | qa-v36-fidelity-wave3 | HEAD=<short_sha>]` 与逐套审图结论。
