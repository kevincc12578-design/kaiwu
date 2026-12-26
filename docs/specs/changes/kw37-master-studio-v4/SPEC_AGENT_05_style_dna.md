# 施工单 05：12 维风格 DNA 识别再创造引擎 + Rust/TS MCP 17 工具升级（`kw37v4-style-dna`）

## 1. 任务目标与模型约束
- **唯一目标**：兑现「后面还得识别风格进行创造」核心愿景——构建零外网、确定性 **12 维风格 DNA 提取器 (`analyzeReferenceStyle`)** 与 **多变体可编辑再创造合成器 (`composeFromStyleDna`)**，并在 Rust 原生 `kaiwu-cli` 与 TS `@kaiwu/mcp-server` 双端同步新增 `kaiwu_style_analyze` 与 `kaiwu_style_create`（完整模式 17 工具，v3.6 legacy 严格保持 10 工具兼容）。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`packages/graphic-engine/src/editorial/{matting.ts,doc-schema.ts}`、`rust/crates/kaiwu-cli/src/{editorial.rs,mcp_tools.rs,mcp.rs,main.rs}`、`packages/mcp-server/src/{server.ts,index.ts}`、`scripts/check-architecture.ts`、`tests/v37/D07/tools.rs`
- **独占写入白名单**：
  - `packages/graphic-engine/src/editorial/style-dna.ts`（新建）
  - `packages/graphic-engine/src/editorial/style-composer.ts`（新建）
  - `rust/crates/kaiwu-cli/src/editorial_v2.rs`（新建）
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`
  - `rust/crates/kaiwu-cli/src/mcp.rs`
  - `rust/crates/kaiwu-cli/src/main.rs`
  - `packages/mcp-server/src/server.ts`
  - `packages/mcp-server/src/index.ts`
  - `tests/v37/EDITORIAL/style-dna.test.ts`（新建）
  - `tests/v37/D07/tools.rs`
- **严禁触碰**：`packages/graphic-engine/src/editorial/packs/**`、`packages/live2d-runtime/**`、`apps/workbench/**`、`scripts/check-architecture.ts`、冻结目录。

## 3. 精确算法与契约实现

### A. 12 维风格 DNA 纯算法提取器（`style-dna.ts`，零外网、零单案硬编码）
1. **色板聚类（K-Means++ 确定性种子，k=6）**：
   - 将下采样至最长边 `<= 160px` 的参考图按像素聚类，提取占比最高的主底色 `dominantBackdrop`、次底色 `secondaryBackdrop`、饱和度最高的高冲突撞色 `primaryAccent`、次高饱和点缀色 `secondaryAccent`、自动计算高对比文字色 `ink`（确保对比度 `>= 4.5:1`），输出 `polarity`（底色亮度 > 0.65 判 `inverted`，底色饱和度 > 0.45 或撞色面积 > 0.25 判 `vivid`，否则 `dark`）。
2. **构图骨架检测（`composition`）**：
   - 左右镜像结构相关性计算 `symmetryScore`（`0..1`）；
   - Sobel 梯度方向直方图（水平/垂直 vs ±30°~60° 斜向 vs 中心径向放射）计算 `diagonalEnergy`、放射度与 `gridLineScore`；
   - 水平带状行方差突变检测是否属于 `band-collage`（多联横幅分栏）；
   - 四周低梯度均质像素面积估算 `whitespaceRatio`（留白比）与能量质心 `focalPoint {x, y}`；
   - 规则评分综合判定最精确的 `CompositionSkeleton`（6 种骨架之一）。
3. **纹理指纹检测（`texture`）**：
   - 局部高频交替翻转率估算 `halftoneScore`（半调网点特征）；
   - 水平相邻行像素平移互相关估算 `glitchRowVariance`（扫描线/故障切片特征）；
   - 正交直线投影峰度估算 `gridLineScore`（舟式/坐标细网格特征）。
4. **可解释相似度匹配与原语推荐（`synthesis`）**：
   - 预置 16 套母版家族的 12 维特征向量原型库，计算余弦相似度输出 `topMatches`（Top-3，每条附可读简体中文匹配理由，如「极简白底高留白 + 克莱因蓝高亮撞色 + 细线网格特征，最接近《舟式·拾贝》构图语言」）；
   - 根据高反差底面自动推荐 `recommendedBlendMode`（如黑灰二分高对比推荐 `'difference'`，深黑暗底高饱和光晕推荐 `'screen'`，极简白底推荐 `'normal'`）与推荐 `LayerKind[]`。

### B. 风格 DNA 自动再创造合成器（`style-composer.ts`）
- `composeFromStyleDna(dna, input)`：
  1. 若用户提供 `subjectDataUri` 且 `autoMatte !== false`，先自动调用 `autoMattePngDataUri` 彻底去背（杜绝贴膏药！）；
  2. 基于 `dna.synthesis.topMatches[0]` 对应的构图骨架与 `dna.palette` / `dna.synthesis.recommendedBlendMode` / `dna.synthesis.recommendedPrimitives` **重新装配一份全新的可编辑 `EditorialLayerDocV2`**（`templateId: 'custom-style-created'`，保留 `sourceStyleDna: dna`）；
  3. 注入用户 `title`、`subtitle`、`backdropWord` 与去背主体；
  4. 当用户改变 `seed`（例如 1、2、3）时，确定性地裂变出 3 套差异化的构图布局（调换色块角位、字体排布节奏、粒子疏密与装饰原语组合），每份都 100% 通过 `auditEditorialDocV2` 且全图层可二次精修！

### C. Rust CLI & 双端 MCP 17 工具扩展（兼容红线铁律！）
- **`scripts/check-architecture.ts` 兼容铁律**：
  - `packages/mcp-server/src/index.ts` 中的 `KAIWU_MCP_TOOL_NAMES` 必须**原样保持 10 个 v3.6 工具名**！新增的 2 枚风格工具名放进 `KAIWU_V37_EDITORIAL_TOOL_NAMES`（或新增 `KAIWU_V37_STYLE_TOOL_NAMES`）。
  - `rust/crates/kaiwu-cli/src/mcp.rs` 的 `discovery(true)`（legacy）必须**严格过滤掉全部 7 个 v3.7 工具，精确返回 10 个旧工具**；`discovery(false)` 返回完整 **17** 工具（同步更新 `tests/v37/D07/tools.rs` 期望值为 17）；
- **新增 2 枚一级 MCP 工具 & CLI 子命令**：
  - `kaiwu_style_analyze` / `kaiwu editorial analyze-style --image <PATH> [--json]`
  - `kaiwu_style_create` / `kaiwu editorial create-from-style --reference <PATH> --title <TEXT> --out-dir <DIR> [--subject <PATH>] [--seed <N>] [--json]`
  - Rust 端 `editorial_v2.rs` 完整复用已有 `png`/`image` 依赖，禁止拉取任何外网 crate！

## 4. 极轻自检（≤ 30 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/style-dna.test.ts`（正向跨风格对照：合成暗黑高饱和蓝黑网格图 vs 极简白底蓝块图，必须准确区分 `polarity` 与 Top-1 骨架；不同 `seed` 产出的再创造文档图层坐标/布局必不同；负测：传入损坏字节或非图像路径必须显式返回错误码不静默回退）
2. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`
3. `pnpm check:arch`
