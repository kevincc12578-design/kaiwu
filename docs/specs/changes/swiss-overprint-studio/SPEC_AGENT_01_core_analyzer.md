# SPEC AGENT 01 · 核心数据契约、OKLab 图像分析与瑞士构图预设

- **Worker Branch**: `sw-core-analyzer`
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

在 `demos/swiss-overprint-studio/` 中落地全量冻结类型与文档校验器（`src/types.ts`）、离线图像感知与 OKLab 5 色专色油墨提取/自动构图器（`src/analyzer.ts`）、4 套原创实拍精调配方 + 6 套瑞士现代主义构图拓扑 + Cooper AI 提示词生成器（`src/presets.ts`），并补齐离线核心单测（`tests/analyzer.test.ts`）。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/swiss-overprint-studio/SPEC_00_MASTER_CONTRACT.md`
  - 只读查看 `demos/swiss-overprint-studio/assets/` 下 4 张 JPG 的存在性（不要修改图片）
- **独占写入白名单（严禁写入其他任何文件）**：
  - `demos/swiss-overprint-studio/src/types.ts`
  - `demos/swiss-overprint-studio/src/analyzer.ts`
  - `demos/swiss-overprint-studio/src/presets.ts`
  - `demos/swiss-overprint-studio/tests/analyzer.test.ts`
- **严禁触碰黑名单**：
  - 严禁创建或修改 `src/renderer.ts`、`src/ui.ts`、`src/styles.css`、`src/main.ts`、`build.mjs`、`index.html`、`tests/renderer.test.ts`、`tests/verify-e2e.mjs`；
  - 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml` 或任何其他 `demos/` 目录。

---

## 3. 现状与已实核的依赖锚点

- 仓库根 `package.json` 已安装 `vitest` (`^3.0.8`, 实核 `3.2.7`) 与 `typescript` (`^5.8.2`, 实核 `5.9.3`)，根为 `"type": "module"`。
- `demos/swiss-overprint-studio/assets/` 已由 Wave 0 落盘 4 张 832×1248 2:3 实拍测试底图：`bridge-maples.jpg`、`window-cat.jpg`、`ginkgo-eaves.jpg`、`alpine-steeple.jpg`。
- 所有源码模块均为纯浏览器/Node 双兼容 TypeScript（零第三方运行期依赖、零 `node:*` 导入，确保可直接在浏览器与 Vitest 运行）。

---

## 4. 零省略契约与假 API 熔断条款

- `src/types.ts` 必须一字不差实现 `SPEC_00_MASTER_CONTRACT.md` 第 3 节列出的全部类型、常量（`PAPER_PRESETS`, `POSTER_ASPECT`, `SCHEMA_VERSION`）与函数：
  - `isValidHex(v: unknown): v is string`
  - `resolveInkColor(palette: PosterPalette, role: InkRole, customHex?: string): string`
  - `validatePosterDocument(input: unknown): ValidationResult`（硬错误拦截非法 `schemaVersion`、缺必填块、非法 `#RRGGBB`、NaN/越界缩放 `crop.scale < 0.5 || > 4`、非法 `opacity < 0 || > 1`；非阻断 `advisory` 提示长标题 > 26 字或零启用色块）
  - `clonePosterDocument(doc: PosterDocument): PosterDocument`
- `src/analyzer.ts` 必须严格按 `SPEC_00` 第 4.1 节导出全部函数：
  - 完整 Björn Ottosson OKLab 转换公式（sRGB linearize → LMS → cube root → Lab），严禁用 RGB 欧氏距离糊弄。
  - `analyzeImagePixels(rgba, width, height)`：
    - 校验 `width > 0 && height > 0 && rgba.length >= width * height * 4`，非法输入抛出显式 Error（`[ANALYZER_INVALID_INPUT]`）；
    - 自动等步长采样至约 ≤ 140×140 像素点，使用确定性初始化（非 `Math.random()`！）的 OKLab k-means++（k=8, 12 次迭代）提取主簇；
    - 从簇中心中分选彼此清晰可辨的 `primary`（高饱和印刷代表色，明度校正到舒适油墨区 L* ∈ [0.36, 0.72]）、`secondary`（与 primary OKLab 距离 ≥ 0.14 且色相最分离）、`accent`（明亮点缀色）、`deep`（L* 压深至 ≤ 0.24 的炭墨锚定色）、`paper`（默认 `#F3E7D1`）；若输入为纯灰/单色图片，补充克制的经典瑞士印刷互补色（如 `#B63A24` / `#2E5E63` / `#D59536`），严禁出现 `NaN` 或重复死色；
    - 3×3 Sobel 梯度统计主导边缘角度 `dominantAngleDeg`（0..180°）、显著焦点 `focalPoint`、低梯度留白区 `quietCorner`（在 `bottom-left` / `bottom-right` / `top-left` / `top-right` / `bottom-center` 间择优）、顶部 22% 天空/背景均质区 `skyBackdropHex` 与 `skyCoverage`（0..1）；
    - 根据 `skyCoverage`、`dominantAngleDeg` 与焦点位置合理推荐 `recommendedTopology`，并选出跨边界突变的推荐靶色 `suggestedBoundaryTargetHex` 与锚点 `suggestedBoundaryAnchor`。
  - `generateAutoPosterDocument(analysis, options)`：基于任意图像分析结果调用对应拓扑构造函数生成开箱即惊艳的完整 `PosterDocument`。
- `src/presets.ts` 必须严格按 `SPEC_00` 第 4.2 节导出 `BUILTIN_SAMPLES`、`TOPOLOGY_META`（6 大拓扑中文/英文名与简介）、`createBuiltinSampleDocument(sampleId)`（精确落实 4 套内置实拍图的精调默认坐标、色彩、跨界突变区、细线与标题！）、`applyTopologyToDocument(doc, topologyId, analysis)`（切换 6 大拓扑时保留当前 `palette` 与 `title.text`，无缝重构色块/跨界区/细线并适配 `analysis` 的天空键控与留白区！）、`generateCooperPrompt(doc, analysis)`（融合完整 Cooper 现代主义海报提示词 6 段精髓 + 自动注入当前海报的 5 色 Hex、构图方向、跨界突变形态与英文标题，方便用户一键发给 AI）。
- **假 API / 契约冲突熔断条款**：若发现 `SPEC_00` 类型与测试运行环境有任何冲突，立即通过 `ask` 上报 `ctrl-swiss-overprint`，严禁擅自改字段名或静默降级。

---

## 5. 逐步施工步骤

1. 创建 `demos/swiss-overprint-studio/src/types.ts`：落盘全部精确 TypeScript 接口、联合类型、常量、`isValidHex`、`resolveInkColor`、`clonePosterDocument`、`validatePosterDocument`。
2. 创建 `demos/swiss-overprint-studio/src/analyzer.ts`：实现精确 OKLab 色彩转换、确定性 k-means++ 5 色专色油墨提取、Sobel 边缘/焦点/留白/天空扫描与 `generateAutoPosterDocument`。
3. 创建 `demos/swiss-overprint-studio/src/presets.ts`：实现 4 套内置样片精确默认配方（严格核对 `SPEC_00` 4.2 的每一组坐标，确保黑猫面部/建筑主体清晰保留、跨界剪影落在枫叶/红果枝/银杏梢/湖面倒影上）、6 大可切换构图拓扑生成器（`arch-disc` / `fenestration-step` / `diagonal-fan` / `twin-orb-horizon` / `stepped-waterline` / `axial-medallion`）与 `generateCooperPrompt`。
4. 创建 `demos/swiss-overprint-studio/tests/analyzer.test.ts`：
   - 正向测试 1：合成多色景观图像素（蓝天 + 红建筑 + 绿树 + 金水）验证 `analyzeImagePixels` 提取出互异有效 5 色 Hex、合理 `skyCoverage > 0.4`、有效 `recommendedTopology` 与确定性可复现（调用两次结果完全一致）；
   - 正向测试 2：合成纯灰单色图验证自动互补兜底不产出 `NaN` 或重复色；
   - 正向测试 3：4 套内置样片 `createBuiltinSampleDocument` 全部通过 `validatePosterDocument().ok === true`，且切换全部 6 套拓扑 `applyTopologyToDocument` 均合法无越界；
   - 正向测试 4：`generateCooperPrompt` 包含完整现代主义指令与当前 5 色 Hex 及标题；
   - 负测反例：非法 `schemaVersion`、非法 Hex、越界 `opacity` 必须被 `validatePosterDocument` 拦下（`ok === false` 且 `errors.length > 0`）；非法像素数组传入 `analyzeImagePixels` 必须抛出 `[ANALYZER_INVALID_INPUT]`。

---

## 6. 严禁事项（Don'ts）

- 严禁使用 `Math.random()`（保证色彩聚类与自动构图 100% 确定性可复现）。
- 严禁修改白名单外任何文件或运行全仓 `pnpm test` / `pnpm build` / `cargo test`。
- 严禁在 `src/` 中使用 Node 专属模块（`fs`/`path` 等），保证纯浏览器离线零报错。
- 严禁在工作区残留临时日志或大体积目录。

---

## 7. 极轻自检指令（≤ 30 秒）

仅执行以下 2 条定向命令，均须退出码 `0`：
```powershell
pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/presets.ts
pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts
```

---

## 8. 极简完工回执格式

完成后将仅白名单内 4 个文件干净 `git commit`，向 `ctrl-swiss-overprint` 发送 `worker_done`，回执 ≤ 5 行：
- Commit SHA 与改动文件列表
- 2 条自检命令退出码与单测通过数
- 是否有任何契约风险提示（无则写 `None`）
