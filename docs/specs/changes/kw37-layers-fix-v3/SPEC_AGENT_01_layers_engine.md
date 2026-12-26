# 施工单 01：三套母版真实图层穿插修正与动态层序/显隐引擎（`kw37l-layers-engine`）

- **分支名**：`kw37l-layers-engine`（`codex` / `gpt-6.3-astra` / `high` / `default`）
- **总契约**：[SPEC_00_MASTER_CONTRACT.md](./SPEC_00_MASTER_CONTRACT.md)

## 1. 独占修改边界
- `packages/graphic-engine/src/editorial/schema.ts`
- `packages/graphic-engine/src/editorial/primitives.ts`
- `packages/graphic-engine/src/editorial/render.ts`
- `packages/graphic-engine/src/editorial/templates.ts`
- `rust/crates/kaiwu-cli/src/editorial.rs`
- `tests/v37/EDITORIAL/engine.test.ts`

## 2. 精确修改要求

### A. 彻底根治 `ark-chronos` 右上角蓝色/电青卡片穿模（TS `render.ts` + Rust `editorial.rs`）
1. **彻底移除 `plate(c, front)` 的前后硬劈逻辑**：
   - 删除 `M${inner} 0H316V170H${Math.max(0, inner - 36)}Z` 这条一刀把翅膀斜劈的假折叠路径；
   - `plate(c)` 变为单一、完整、利落的倾斜卡片函数（只渲染一次！）：
     - 矩形尺寸约 `288×158`（或自适应 `scale(e / 900)`），定位在右上安全区（如 `translate(w - e * (wide ? 0.38 : 0.355), h * 0.118) rotate(-8)`），完整包含背景色块、顶部 `stampCode`、右上斜箭标、分隔线和 `microNote`；
     - 放进 **`bgTypography`** 层（在 `midSubject` **后方**！）；
     - 卡片内文字左内边距适度右移避开左下可能与翅尖轻触的极小边角（例如 `x = 24` 起排、卡片整体靠右上定位），使得：
       - 在 `01_ark_chronos_replica` 中，天使右翼尖端极其自然、完整、一气呵成地压过蓝色卡片的左下外缘，**0 处斜切穿模断口**，且卡片内的 `ARK-01 // 05.30` 与正文 100% 清晰可读不被翅尖挡字！
       - 在 `01_ark_chronos_generalized` 中，电青卡片完整位于减速器后方右上安全角，金属减速器圆弧外缘完整压在最前，无割切、无接缝！
2. **修复 `ark-chronos` 飞鸟避让主体核心（TS `primitives.ts` + Rust `editorial.rs`）**：
   - 在 `LuminousStickerField` 生成 `ark-chronos` 飞鸟/菱星时，增加**中心主体核心安全椭圆排斥检测**：`cx = w * 0.50, cy = h * 0.51, rx = w * 0.285, ry = h * 0.285`（在 `01_ark_chronos_generalized` 中减速器居中在此椭圆内！），任何落在该核心区内的粒子重新采样到左上天际、右侧外环（`x > 0.78 * w`）或左下外环，确保**绝不再把白色飞鸟贴在谐波减速器金属正脸或天使脸部上！**

### B. 升级 `anime-duality` 双层心形景深（TS + Rust 同步）
对照 `3456×1936` 超清原图 `s3_duality_03.webp`：
1. 将 `hearts(c, rand, depth: 'back' | 'front')` 拆成真实前后两层：
   - **`bgTypography` 层** = `StrokedBackdropType(c) + LuminousStickerField(c, 'back')`：绘制约 `Math.max(0, Math.round(stickerCount * 0.62))` 颗**后景质感心形**（暖棕/焦糖/半透奶白填色 + 硬偏移投影，分布在角色外围与后景巨字周边），被中景少女发丝与肩膀自然压住！
   - **`fgAccent` 层** = `LuminousStickerField(c, 'front')`：绘制**前景高光果冻粉心**（索引 0 锁定在双手比心手势中心 `gesture` + 仅 3~5 颗精选近景高光心点缀在脸颊外侧/发梢边缘，避开人物五官、避开大字核心笔画），不再满屏堆叠 15 颗亮心！
2. `kinetic-collage` 前景饰条同样避开石膏像面部核心区（`Math.hypot((x - w*0.44)/(w*0.18), (y - h*0.44)/(h*0.18)) < 1` 重采样）。

### C. 动态 `layerOrder` 与 `hiddenLayers` 支持（TS + Rust 同步）
1. `schema.ts`：
   - `EditorialPosterSpecV1` 新增可选字段：`layerOrder?: Role[]`、`hiddenLayers?: Role[]`；
   - 导出每个母版的真实业务图层显示名映射 `EDITORIAL_LAYER_LABELS: Record<EditorialTemplateId, Record<Role, string>>`（见 `SPEC_00` 第 1.4 节，同步从 `editorial.ts` 导出！）；
   - `auditEditorialSpec`：
     - 若 `spec.layerOrder !== undefined`，校验必须长度等于 5 且为 `roles` 全排列，否则报 `INVALID_LAYER_ORDER`；
     - 若 `spec.hiddenLayers !== undefined`，校验各项均属于 `roles` 且不得包含 `'midSubject'`，否则报 `LOCKED_LAYER_HIDDEN`。
2. `primitives.ts` & `render.ts`：
   - `DepthStack(layers, order = roles, hidden = [])` 按 `order` 顺序输出各层 `<g data-eu-id=...>`，跳过 `hidden` 中非 `midSubject` 的层；
   - `scene()` 传入 `spec.layerOrder` 与 `spec.hiddenLayers`。
3. `rust/crates/kaiwu-cli/src/editorial.rs`：
   - 同步支持 `layerOrder` / `hiddenLayers`、`plate` 完整单层不穿模、飞鸟主体避让、`anime-duality` 双层心形景深。

### D. 单元测试（`tests/v37/EDITORIAL/engine.test.ts`）
新增断言：
- `ark-chronos` 渲染出的 SVG 中，`eu_L1_fgAccent` **不再包含** `plate` 色块矩形/斜切多边形（确保零双层穿模！），完整 `plate` 位于 `eu_L1_bgTypography`；
- 自定义 `layerOrder` 将 `bgTypography` 移到 `midSubject` 之后时，SVG DOM 顺序真实变化；
- `hiddenLayers: ['fgAccent']` 时 `eu_L1_fgAccent` 不渲染；`hiddenLayers: ['midSubject']` 时 `auditEditorialSpec` 返回 `ok: false` 且报 `LOCKED_LAYER_HIDDEN`；
- `anime-duality` 的 `eu_L1_bgTypography` 与 `eu_L1_fgAccent` 均含各自层级的心形节点。

## 3. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/graphic-engine typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts tests/v37/EDITORIAL/matting.test.ts`
3. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`
