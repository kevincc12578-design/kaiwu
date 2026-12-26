# 施工单 01：主体自动去背引擎 + 舟式构图精修 + CLI 无参防闪退（`kw37h-matting`）

- **分支名**：`kw37h-matting`（模型 `codex` / `gpt-6.3-astra` / `high` / 服务档 `default`）
- **基线**：`kevincc/ctrl-kw37` Wave 0
- **总契约**：[SPEC_00_MASTER_CONTRACT.md](./SPEC_00_MASTER_CONTRACT.md)

## 1. 独占修改边界（严禁越界）
- 可新建/修改：
  - `packages/graphic-engine/src/editorial/matting.ts`（新建）
  - `packages/graphic-engine/src/editorial/schema.ts`
  - `packages/graphic-engine/src/editorial/primitives.ts`
  - `packages/graphic-engine/src/editorial/render.ts`
  - `packages/graphic-engine/src/editorial/templates.ts`
  - `packages/graphic-engine/src/editorial.ts`
  - `rust/crates/kaiwu-cli/src/main.rs`
  - `rust/crates/kaiwu-cli/src/editorial.rs`
  - `tests/v37/EDITORIAL/engine.test.ts`
  - `tests/v37/EDITORIAL/matting.test.ts`（新建）
- **严禁修改**：`apps/workbench/**`、`scripts/**`、`skills/**`、`package.json`、冻结目录与任何 v3.6 模板。

## 2. 核心实现要求（零占位、零外网依赖）

### 任务 A：纯算法确定性自动去背与透明通道质检（`packages/graphic-engine/src/editorial/matting.ts`）
实现并从 `packages/graphic-engine/src/editorial.ts` 导出 `SPEC_00` 第 2 节冻结的全部类型与函数：
1. `inspectRgbaAlpha(width, height, rgba)`:
   - 扫描外圈 2px 边框像素统计 `borderTransparencyRatio`（`a < 240` 占比）、全图 `overallTransparencyRatio`；
   - 取四角与四边中点计算主导背景色 `detectedBgHex` 与边缘色标准差；
   - 当 `borderTransparencyRatio >= 0.35` 时 `hasTransparentBorder = true`；
   - 当 `borderTransparencyRatio < 0.25` 时判定 `likelyOpaqueBox = true`（代表整张图是一个不透明矩形块，直接贴到暗黑/撞色母版会变膏药！）。
2. `autoMatteRgba(width, height, rgba, options)`:
   - **已有干净透明边短路**：若 `before.borderTransparencyRatio >= 0.80`，直接克隆返回 `{ width, height, data, applied: false, before, after: before }`（绝不破坏本就去背完美的 `chronos-wings.png`、`fracture-bust.png`、`duality-sweet.png` 等透明原图！）。
   - **边缘泛洪背景剥离（Flood-Fill from Perimeter）**：
     - 从 4 条图像边界自适应采集背景参考模型（针对棚拍渐变灰白背景如 `industrial-hero.png`：同时记录 4 角局部参考色与整圈中值色，并用双线性插值估计每个像素 `(x, y)` 处的局部棚拍背景色 `bg(x, y)` —— 这一点对处理上亮下暗的灰白渐变棚拍底极其有效！）；
     - 计算像素与局部背景色的感知色差 `dist`（考虑亮度与饱和度，工业金属/蓝色齿圈虽有灰白反光但处于内部且外围有明显边缘梯度）；
     - 4-邻域队列 BFS 仅从图像四条外边界向内泛洪：只有当像素色差低于阈值 `T_hard(tolerance)` **且**不是强轮廓边缘（Sobel 梯度保护）时才标为背景，**彻底防止误抠主体内部银白高光**！
     - 同时处理棚拍物体底部的淡淡接触阴影：对于紧邻背景且低饱和度（`chroma < 18`）、亮度比周围背景仅暗 `10..42` 的浅灰渐变地影像素，经形态学柔和过渡剥离，避免主体脚下留一坨灰底块；
   - **亚像素软羽化 + 边缘去溢色（Decontamination）**：
     - 对背景/前景交界带（`T_hard` 到 `T_soft = T_hard * (1 + 0.55 * (0.4 + feather))`）做平滑线性/smoothstep Alpha 过渡，并在 `feather > 0` 时对边界 1–2px 做一次轻度高斯 Alpha 平滑；
     - `decontaminate !== false` 时，对半透明边缘像素（`1 <= a <= 245`）按公式反解去除背景色污染（`C_fg = clamp((C_obs - (1 - alpha) * C_bg) / max(alpha, 0.22))`），或用邻近完全不透明前景像素色替换残留灰白边，**确保放在 `#07090F` 深空暗底上绝无一圈刺眼灰白镶边！**
   - **自动紧裁（`cropPaddingRatio`，默认 `0.04`）**：
     - 找到所有 `a >= 16` 的非透明主体包围盒，按 `cropPaddingRatio` 四周留白裁切，使去背后的主体在 `SubjectLockZone` 中饱满居中，而不是缩在角落小小一块！
3. `autoMattePngDataUri(dataUri, options)` 与 `auditEditorialAssetAlpha(dataUri)`:
   - 复用同包 `../composite/png.js` 的 `decodePng` / `encodePng`（以及 Node/浏览器通用的 Base64 编解码工具，不引入 `node:fs` 或第三方 npm 包，确保浏览器打包器 Vite 和 Node 22 都能直接跑！）。
   - `auditEditorialAssetAlpha` 解码 PNG 并返回 `{ ok: !report.likelyOpaqueBox, report, issue }`，当 `report.likelyOpaqueBox` 为真时返回 `issue: { code: 'OPAQUE_SUBJECT_BOX', message: '主体图四边为实心不透明底板，贴入母版会产生矩形方框，请先开启智能去背或提供透明 RGBA 素材' }`。

### 任务 B：根治 `ark-chronos` 构图瑕疵与文案硬编码
1. **`schema.ts`**：给 `EditorialCopy` 添加可选字段 `coordLabel?: string` 与 `footerCode?: string`，在 `auditEditorialSpec` 中对非 `undefined` 的这两个字段做同样的 `checkText` 校验。
2. **`render.ts`**：
   - `ruler()` 第 86、88 行改用 `spec.copy.coordLabel ?? 'N  35°41′   /   E  139°41′'` 与 `spec.copy.footerCode ?? '01  —  XII     +     00:00:00'`；
   - `ark-chronos` 中景主体在 `dark`/`vivid` 极性下，给 `SubjectLockZone` 主体图层加一层细腻柔和的深色融底滤镜投影（`drop-shadow(0 18px 28px rgba(0,0,0,0.68))`），让去背后的金属机械件或雕塑自然稳重地浮在星盘与标尺之上。
3. **`primitives.ts`**：
   - **修复 `+000°` / `+180°` 角度字与左右竖排文字重叠**：在 `AstrolabeDial` 中把 4 组 `sights` 旋转到 `45°` 对角偏移或调整角度标注文字坐标（例如放在对角准星内侧安全区 `r ≈ 260..300` 或 `45°/135°/225°/315°` 错位），使左上竖排「时序/精密」+ 竖排副标、右下竖排「流转/纪元」+ 竖排副标与刻度角度字 **零重叠、清清爽爽**！

### 任务 C：修复 `kaiwu.exe` 无参双击闪退 + Rust 端同步自动去背
1. **`rust/crates/kaiwu-cli/src/main.rs`**：
   - 将 `Cli.command` 改为 `Option<Command>`；
   - 当 `cli.command` 为 `None`（直接双击 `kaiwu.exe`）时：
     - 走工作台默认启动流：若 `4360`/`4361` 空闲则优先使用，否则自动回退到 `0`/`0` 随机空闲端口（避免端口冲突导致启动失败！）；
     - 启动前检测 `dist_dir.join("index.html")` 存在性，不存在时打印清晰中文诊断（告知用户如何构建或改用独立单文件 HTML）；
     - 服务就绪后打印明确中文 URL：`http://127.0.0.1:<port>/?editorial=ark-chronos`；
     - 在 Windows 下，除非环境变量 `KAIWU_NO_BROWSER=1`，自动调用 `explorer.exe <url>`（或 `cmd /c start "" <url>`）打开浏览器直达平面母版；
     - 保持所有现有子命令（`editorial`、`workbench`、`mcp`、`daemon`、`verify` 等）行为 100% 不变！
2. **`rust/crates/kaiwu-cli/src/editorial.rs`**：
   - 同步 `coordLabel` / `footerCode` 可选字段和 `AstrolabeDial` 防重叠坐标修正；
   - `kaiwu editorial render` 与 MCP `kaiwu_editorial_render` 新增可选参数 `autoMatte`（默认 `true`），对自定义外部 `subjectImagePath` 复用同样的边缘泛洪去背逻辑（使用 crate 已有 `png` / `image` 依赖，不引入新外网 crate），并在 `audit` 输出 `subjectOpaqueBoxWarning`（若有）！

### 任务 D：自动化测试（`tests/v37/EDITORIAL/matting.test.ts`）
- 实测读取真实文件 `assets/v37/showcase/industrial-hero.png` 跑 `autoMattePngDataUri`：
  - 断言 `before.likelyOpaqueBox === true`、`applied === true`、`after.likelyOpaqueBox === false`、`after.borderTransparencyRatio >= 0.95`、`after.overallTransparencyRatio` 落在 `[0.30, 0.80]`；
  - 断言 `auditEditorialAssetAlpha` 对原图报 `OPAQUE_SUBJECT_BOX`，对去背后图报 `ok: true`；
- 实测读取已透明原图 `assets/v37/editorial/chronos-wings.png` 跑 `autoMattePngDataUri`：
  - 断言 `applied === false`（零破坏短路）；
- 实测 `ark-chronos` 使用自定义 `coordLabel` / `footerCode` 正确渲染且 `auditEditorialSpec` 通过；
- 保留 `tests/v37/EDITORIAL/engine.test.ts` 原有全部断言通过。

## 3. 极轻自检（≤ 30 秒，禁止启动常驻服务）
1. `pnpm --filter @kaiwu/graphic-engine typecheck`
2. `pnpm exec vitest run tests/v37/EDITORIAL/engine.test.ts tests/v37/EDITORIAL/matting.test.ts`
3. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`

完成并自检通过后 commit 并向 `ctrl-kw37` 发 `worker_done`。
