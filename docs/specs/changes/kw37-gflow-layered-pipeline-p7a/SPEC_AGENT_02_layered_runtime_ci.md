# Agent 02 施工蓝图：`kw37p7a-layered-runtime-ci`（独立图层 WebGL2 渲染器 + 按 D 离线交互 HTML + L0–L3 零拉扯隔离 CI & 60fps 对照）

- 分支：`kw37p7a-layered-runtime-ci`（基于 Wave 1 合入后的 `kevincc/ctrl-kw37`）
- 模型与档位：`codex / gpt-6.3-astra / medium` · 标准服务档 `service_tier = "default"`
- 职责边界：仅负责 `LayeredWallpaperV1` TS Schema 与 WebGL2 独立部件渲染器、自包含离线可交互预览 HTML（按 `D` 隔离检视）及 `L0–L3` 单部件零拉扯 CI（含 60fps 同轨对照录制）；**严禁改动 `physics-spring.ts`、`apps/workbench` 主 UI、`native/`、`rust/` 或 `scripts/v37/motion/gflow-layered-pipeline.py`**。

## 1. 唯一文件写入白名单
1. 新增：`packages/live2d-runtime/src/layered-wallpaper-schema.ts`（100% 对齐 `SPEC_00_MASTER_CONTRACT.md` §3 的 `LayeredWallpaperV1` 与校验函数 `assertLayeredWallpaperProject`）
2. 新增：`packages/live2d-runtime/src/layered-wallpaper-stage.ts`（WebGL2 独立图层渲染内核 + 单向父子锚点求值 + 缺底自动限幅 + 单部件隔离驱动接口 + 仅用于同轨对照的旧版单图 UV 扭曲对照模式）
3. 更新：`packages/live2d-runtime/src/index.ts`（仅追加 `layered-wallpaper-schema.js` 与 `layered-wallpaper-stage.js` 的 2 行导出）
4. 新增：`scripts/v37/motion/build-layered-preview-html.mjs`（将任意 `layered-wallpaper.json` 打包为零外网、单文件自包含离线可交互 HTML，内置 **`D` 键隔离检视台**）
5. 新增：`scripts/v37/motion/verify-layered-isolation.mjs`（Chrome + RX 6800 XT 硬件 WebGL2 执行 `L0–L3` 隔离门禁、4 项反作弊负测，并录制 `p7a_isolation_compare_60fps.mp4` 60fps 同轨对比视频与静帧证据）
6. 新增：`tests/v37/EDITORIAL/layered-isolation.test.ts`（覆盖 Schema 校验、父子单向锚点、缺底限幅 `<= 0.25`、同轨对照单图 vs 分层像素零拉扯逻辑及反例拦截）

## 2. 核心设计铁律（零妥协）
### 2.1 `layered-wallpaper-stage.ts` 独立部件网格渲染
- **逐层独立透明贴图与独立网格**：每层拥有自己的 WebGL2 `WebGLTexture`（`CLAMP_TO_EDGE` + `LINEAR`，透明像素严格 `alpha = 0`，禁用 premultiplied 脏边失真，着色器正确处理直通/预乘混合），渲染严格按 `zIndex` 升序；
- **单向父子锚点继承（绝不反向写父层）**：
  - `background_clean`（`camera_bg`）：仅接受独立可控的镜头微视差（单部件隔离模式下可 100% 冻结为 `0`），绝不读取任何耳坠/发束运动参数；
  - `subject_body`（`head_base`）：接受整体头部小幅姿态（`headDx, headDy, headRollDeg`），在单部件隔离模式下可 100% 冻结为 `0`；
  - `pendant_left / pendant_right`（`pendulum_rigid`）：先单向继承父级 `subject_body` 在 `pivotPx` 处的世界变换，再仅对自身透明贴图网格绕 `pivotPx` 旋转 `angleDeg * effectiveSwingScale`（支持固定外部扫角 `overrideAngles[layerId]` 供 61 角度 CI 扫描！）；**绝不改动 `subject_body` 像素**；
  - `hair_left / hair_right / hair_back`（`ribbon_chain`）：建立分段网格（`16 × 16` 或更高密度），按沿 `pivotPx → tipPx` 的归一化弧长 `s ∈ [0, 1]` 施加平滑分段摆动权重 `w(s) = s^2 * (3 - 2s)`（发根 `s=0` 钉死 `w=0`、发梢 `s=1` 最大柔性摆动），**仅变形该发束自身透明贴图**，透明孔洞中完全透出下方独立的 `background_clean`！
- **缺底自动限幅硬锁**：每层 `effectiveSwingScale = layer.backingAudit.status === 'NEEDS_INPAINT' ? Math.min(0.25, layer.backingAudit.maxAllowedSwingScale) : layer.backingAudit.maxAllowedSwingScale`，运行时绝不允许突破该限幅上限！
- **可控隔离 API（`setIsolationOptions`）**：
  - `hiddenLayerIds: string[]`（支持隐藏任意层，如隐藏发束只看干净背景、隐藏耳坠只看去耳坠静体）；
  - `soloDrivenLayerIds: string[] | null`（非空时，**仅列表中的动件允许运动，其余所有层及镜头视差全部冻结为绝对静止 `0`**）；
  - `overrideAnglesDeg: Record<string, number>`（确定性设置某部件精确摆角，用于 61 角度精准扫描）；
  - `renderMode: 'layered' | 'legacy-single-uv-compare'`（后者仅用于 60fps 同轨对比左侧，模拟旧版在 `source.png` 单张合成原画上用局部操控区 UV 扭曲，以同一摆角曲线直观暴露拉扯差异！）；
  - `renderAlphaMaskForLayer(layerId)`：支持精确导出该帧被驱动部件的实时 Alpha 覆盖掩码，供 CI 严格扣除「真实遮挡区」与「非遮挡静止背景/脸颊区」！

### 2.2 自包含离线 HTML（`build-layered-preview-html.mjs` · 按 `D` 隔离检视）
- 零外部 CDN / 字体 / 网络请求；双击直接打开 60fps 流畅播放；
- **按 `D` 键（或右上角「隔离检视 [D]」按钮）展开调试检视台**：
  1. 逐层显隐勾选（含一键「纯干净背景」「隐藏全部发束」「隐藏耳坠」「恢复全层」）；
  2. 隔离驱动切换（「全场景自然播放」「仅摆左右耳坠」「仅摆左侧发束」「仅摆右侧发束」「手动滑杆扫角 -30°..+30°」）；
  3. 模式对比切换（「分层补底版」vs「旧版单图 UV 对照」）；
  4. 局部 3× 放大镜快速跳转按钮（耳坠特写 / 左发环孔洞 / 右发环孔洞 / 全图）；
  5. 若任意层为 `NEEDS_INPAINT`，检视台显式高亮黄色徽章 `待补绘 · 摆幅已限 <= 25%`（严禁静默隐藏！）。

### 2.3 `verify-layered-isolation.mjs`（`L0–L3` 隔离 CI 与 60fps 对照录制）
- 驱动本机真实 Chrome（硬件 WebGL2，RX 6800 XT，拦截外网请求断言 `externalRequests === 0`、`consoleErrors === 0`、`pageErrors === 0`）：
  1. **`L0` 静态回拼验证**：`t = 0` 全层零运动叠加与 `source.png` 计算全图与关键区域 MAD；校验 `layered-wallpaper.json` 各层 `registrationResidualPx` 与锚点合法性；
  2. **`L1` 耳坠 61 角度零拉扯门禁**：`soloDrivenLayerIds = ['pendant_left', 'pendant_right']`，扫描 `-30°..+30°` 共 61 帧；读取每帧渲染 RGBA 与耳坠实时 Alpha 掩码；在 `cheek_left / cheek_right` ROI 内剔除当前帧及静止帧耳坠实覆盖像素（`alpha > 4`）后，统计剩余全部纯脸颊像素的 RGB 变化数（变化阈值 `|ΔRGB| > 1`）——**分层版必须为 `0 / N`（`0.00%`）**；同时在 `legacy-single-uv-compare` 模式同角度扫描对照组，记录单图模式脸颊被拉扯像素数（预期 `> 0`）；
  3. **`L2` 发束 360 帧零拉扯门禁**：`soloDrivenLayerIds = ['hair_left', 'hair_right']`，录制 360 帧（60fps × 6s）；在 `hair_hole_left / hair_hole_right` ROI 内剔除每帧及基准帧发束实覆盖像素后，统计孔洞内露出背景的像素变化数——**分层版必须为 `0 / M`（`0.00%`）**；另测隐藏全部发束后整幅 `background_clean` 像素变化数必须为 **`0 / (W*H)`**；同时记录单图对照组的孔洞拉扯像素数；
  4. **`L3` 缺底限幅 & 4 项负测**：① 强制注入 `NEEDS_INPAINT` 校验摆幅被锁 `<= 0.25×` 且 HUD 显示告警；② 注入单图退化输出校验 `L1/L2` 立即判定 `FAIL`；③ 注入缺失/损坏层图校验报错；④ 注入非法父子循环锚点校验 `assertLayeredWallpaperProject` 立即拒绝；
  5. **录制 60fps 同轨对比视频 `p7a_isolation_compare_60fps.mp4`**（`1280×720` 或 `1600×900`，H.264 `yuv420p` 60fps 360 帧 6.00s，左右分屏「旧版单图 UV 扭曲 vs Banana 3 分层补底」，上下两行分别 3× 放大「耳坠与脸颊」和「发环透明孔洞与背景」，经 `ffprobe` 独立验证 60fps 360 帧且关键抽帧哈希互异！），输出对比静帧 `p7a_isolation_3x_compare.png` 与完整 JSON 报告 `p7a-isolation-report.json`。

## 3. 极轻自检（≤ 30s，禁连外网）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck`
2. `npx vitest run tests/v37/EDITORIAL/layered-isolation.test.ts`
