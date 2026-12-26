# 开物 v3.7 · 三大母版真实图层穿插修正 + 交互式图层面板总契约（`kw37-layers-fix-v3`）

Status: Done · Verified · 2026-12-13 · 合入 `kevincc/ctrl-kw37 @ 3b00375`（右上角卡片零穿模 + 飞鸟避让 + 双层心形景深 + PS 顶→底交互图层面板）

## 1. 核心目标（对照三组高清原图彻底修复图层错位）

1. **彻底根治 `ark-chronos` 右上角蓝色/电青卡片一刀切穿模 BUG（TS + Rust 双端同步）**：
   - 原问题：`render.ts` 与 `editorial.rs` 将右上角倾斜色块劈成两半（`plate(c, false)` 放主体后、`plate(c, true)` 用硬斜线 `M122 0H316V170H86Z` 切开压在主体前），导致天使右翅被生硬斜直线劈断穿模、谐波减速器右上缘被割切。
   - 修复：彻底删除半切斜线逻辑！`plate(c)` 必须作为**一整块完整无接缝的倾斜卡片**单独位于 `bgTypography`（默认在主体**后方**，同时定位在右上安全区 `x = w - e * 0.355` 附近微调，使卡片主体文字区位于羽翼/减速器外侧 100% 清晰可读，仅左下边角自然被羽翼尖端优雅压住——**严禁任何切割主体的硬斜线！**）。若用户在图层面板将 `bgTypography` 上移至 `midSubject` 之前，整块完整卡片可整体平滑浮到主体前方。
2. **修复三套母版前景/后景装饰穿插（对照原生高清原图）**：
   - **`ark-chronos` 飞鸟避让主体核心**：`LuminousStickerField` 的飞鸟与菱星避开中央主体核心椭圆（`rx = 0.28 * w`, `ry = 0.29 * h`, `cy = 0.51 * h`），绝不再将小白鸟直接粘在减速器金属正脸或天使脸部上。
   - **`anime-duality` 双层心形景深（对照 `3456×1936` 原图）**：
     - 后景心形渲染在 `bgTypography` 层（角色背后、与 `チュッ` 巨字穿插）：约 60% 的心形渲染为暖棕/焦糖/奶白质感硬影心（`depth: 'back'`）；
     - 前景心形渲染在 `fgAccent` 层（角色之前）：仅保留手势中心主发光粉心 + 外围 4~5 颗精致果冻高光心（`depth: 'front'`），严禁再把 15 颗亮心全堆到最前景糊满字和额头。
   - **`kinetic-collage` 粒子避开雕塑五官**：前景细碎故障饰条避开石膏像面部中心区域。
3. **新增可选图层顺序与显隐契约（向后兼容 100%）**：
   - 在 `EditorialPosterSpecV1` 增加两个**可选**字段：
     ```ts
     layerOrder?: Role[];    // 默认 ['backdrop', 'bgTypography', 'midSubject', 'fgAccent', 'fgTypography']（从底到顶绘制顺序）
     hiddenLayers?: Role[];  // 默认 []；仅允许隐藏非 LOCKED 层（midSubject 永远不可隐藏）
     ```
   - `DepthStack(layers, order?, hidden?)` 严格按 `order` 从底到顶渲染，跳过 `hidden` 中非 `midSubject` 的层。
   - `auditEditorialSpec` 校验：若提供 `layerOrder`，必须是 `roles` 的合法 5 元全排列（无重复、无遗漏）；若提供 `hiddenLayers`，不得包含 `'midSubject'`（否则报错 `LOCKED_LAYER_HIDDEN`）。
4. **工作台 & 单文件离线 HTML 左侧图层面板全面升级（PS / Figma 标准顺序）**：
   - 展示顺序严格**顶层在上、底层在下**（即 `layerOrder` 的逆序！最前景文字排第一行，底色背景排最后一行）；
   - 显示按母版定制的真实业务中文图层名（废除无意义的 `L2 xxx内容` 重复嵌套）：
     - `ark-chronos`：`backdrop`="暗底与天文星盘"、`bgTypography`="倾斜色块卡片"、`midSubject`="透明主体锁区"、`fgAccent`="飞鸟与星芒装饰"、`fgTypography`="前景标尺与竖排字"；
     - `kinetic-collage`：`backdrop`="撞色网点与黑胶底"、`bgTypography`="后景穿插巨字"、`midSubject`="透明主体锁区"、`fgAccent`="毛玻璃卡与故障饰件"、`fgTypography`="前景大字与条码"；
     - `anime-duality`：`backdrop`="暖晕纹理与光环底"、`bgTypography`="后景描边巨字与暗心"、`midSubject`="双态角色锁区"、`fgAccent`="前景发光果冻心"、`fgTypography`="衬线主标与手写副标"；
   - 每行提供直观按钮：**上移一层（↑）**、**下移一层（↓）**、**眼睛显隐开关**（锁区层显示 🔒 不可隐藏但允许其他层自由跨过它调整在主体前/后！），以及右上角「重置图层」小按钮。

## 2. 物理互斥表（2 路并行，先合 01 后合 02）

| 分支 | 档位 | 独占文件 |
| :--- | :--- | :--- |
| `kw37l-layers-engine` | `codex` / `gpt-6.3-astra` / `high` / `default` | `packages/graphic-engine/src/editorial/**`, `rust/crates/kaiwu-cli/src/editorial.rs`, `tests/v37/EDITORIAL/**` |
| `kw37l-layers-ui` | `codex` / `gpt-6.3-astra` / `medium` / `default` | `apps/workbench/src/v37/editorial/**`, `scripts/v37/render-editorial-gallery.mjs`, `skills/kaiwu-workbench/references/editorial-poster-sop.md` |

## 3. 绝对红线
- 零外网、零外部请求、不改冻结目录、不改 `master`、不碰宿主配置、共享缓存 `CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、双配置保持 `service_tier = "default"`、`fast_mode = false`。
