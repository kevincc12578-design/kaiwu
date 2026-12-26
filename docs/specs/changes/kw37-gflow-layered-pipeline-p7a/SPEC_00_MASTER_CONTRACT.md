# 开物 v3.7 · Phase 7A：图片生成 → gflow Nano Banana 3 动静拆层补底 → 孔洞/配准质检 → 独立部件零拉扯隔离验证 端到端链路总契约（`kw37-gflow-layered-pipeline-p7a`）

Status: In-Progress · 用户已审批开工 · 2026-12-15 · 唯一基准分支 `kevincc/ctrl-kw37 @ 593f0ee`（主仓 `master @ 1143d0e` 与 v3.6 冻结区完全隔离不动）

---

## 1. 目标、原则与为什么先做 Phase 7A 端到端验证

### 1.1 L0 核心本体公式
> `提示词 / 任意原画 → gflow Nano Banana 3 生图 (t2i) → gflow Banana 3 动静语义拆层 (image layers, 0 Veo) + 受控遮挡补底 (i2i --ref) → SIFT/ECC 亚像素配准 + 透明发环孔洞/边缘/缺底质检 → LayeredWallpaperV1 独立图层包 → 独立部件网格 WebGL2 渲染器 + 按 D 隔离检视离线 HTML ⊥ L0–L3 单部件零拉扯隔离 CI & 60fps 同轨对照`

### 1.2 源自《月海鲸梦》实测的硬性工程规律（沉淀为 `SM-ERR-12` / `SM-RULE-12`）
- **根因铁证**：在单张合成原画上做局部 UV 扭曲（哪怕配置 11 组控制区），移动局部仍从同一张合成原画取色，必然造成：
  - 耳坠摆动时拉扯脸颊（实测 61 角度下脸颊取样区 `2345/2500` 像素变形）；
  - 长发摆动时拉扯发环透明孔洞内的海面亮点与瀑布（实测 `77/77`、`342/342`、`480/480` 像素变形）。
- **唯一正确顺序**：**先动静分层 + 保留透明发环孔洞 + 遮挡区干净补底，再绑定独立部件贴图与网格、单向父子锚点与分段惯性**。
  - 真分层补底后实测对照：耳坠扫 61 角度脸颊静态区变化 `0/2500`；发束摆 360 帧发环内海面/瀑布变化 `0/77`、`0/342`、`0/480`；背景 `102,528 px` 全程不动。
- **Phase 7A 验证定位（先验证端到端通解，再决定 7B 全仓铺开）**：
  - 本轮**不急于大改主工坊 UI 与 C++20 引擎**，而是先用真实 `gflow 0.118.0`（Nano Banana 3）在一张**全新未参与调试的测试原画**上真机跑通全链路：`生图 → Banana 3 拆层 → 补底 → 亚像素配准与发环孔洞质检 → 自动生成分层工程 → WebGL2 独立网格试摆与按 D 隔离检视 HTML → 单部件零拉扯 CI（L0–L3）与 60fps 同轨对比视频`；
  - 用量化硬数据如实打透每一步的真实表现、误差、孔洞保留率与卡点，为 Phase 7B（接入工坊与 C++20 D3D11 / Wallpaper Engine）提供零幻想实证地基。

### 1.3 非目标与严禁触碰红线
- **非目标**：本轮不改 `apps/workbench` 主界面布局、不改 C++20 `native/kaiwu-motion-engine`、不改 MCP 工具列表（严守 **`Full=19 / Legacy=10 / KAIWU_MCP_TOOL_NAMES=10`**）、不做 Wallpaper Engine 客户端实装。
- **严禁触碰**：`packages/live2d-runtime/src/physics-spring.ts`、`native/kaiwu-motion-engine/src/physics_spring.hpp`、`docs/v37/knowledge/开物v3.7_知识与错题本_种子库.json`、`D:\orca库\开物v3.7\build\月海鲸梦\` 原交付目录、主仓 `master @ 1143d0e`、v3.6 冻结区、宿主配置 `~/.codex`/`~/.gemini`、既有 Colab 会话与用户真实 Windows 桌面；严禁 `import scipy`。
- **严禁伪造真机通过**：调用 `gflow` 前必须真检登录态；若遇 `GFLOW_AUTH_EXPIRED`（Flow App 未登录），必须立即报错熔断并由 `ctrl-kw37` 向 Master 发起 `ask` 请用户在可见终端刷新登录，**绝不拿 stub 假图或本地旧图冒充真机 Banana 3 输出**！

---

## 2. 本机真实 `gflow 0.118.0` 命令契约（只读实核，禁止编造参数）

已于本机实核 `gflow --version` = `0.118.0`，全部在线步骤仅使用以下真实存在的子命令与选项：
1. **登录态预检**：`gflow auth status`（当前 profile：`LOCAL_PROFILE`；若输出含 `not to the Flow app` / `not signed in` 或后续命令报登录过期，返回错误码 `GFLOW_AUTH_EXPIRED`）；
2. **Step 1 · Nano Banana 3 生图（Text-to-Image）**：
   ```powershell
   gflow image t2i "<prompt>" --model nano3 --aspect 16:9 --out-file "<out_png>" [--project <id>] [--profile <name>] --json
   ```
   - `nano3` 映射到 Flow 模型 `BELUGA_THINKING`（Nano Banana 3，支持最多 14 参考图）；
3. **Step 2 · Nano Banana 3 动静语义拆层（Image Extract，0 Veo credits）**：
   ```powershell
   gflow image layers "<source_png>" --prompt "<layer_prompt>" --out-dir "<stage_dir>" [--project <id>] [--profile <name>] --json
   ```
   - 底层端点 `b7qELb`，输出对齐全画布底图（可能为 `.jpg`/`.png`/`.webp`，必须兼容 `LAYER_FORMATS`！）与透明 RGBA PNG 图层；
4. **Step 3 · Nano Banana 3 受控遮挡区干净补底（Image-to-Image，仅当质检判定底图存在残留鬼影/破洞时触发）**：
   ```powershell
   gflow image i2i "<inpaint_prompt>" --ref "<ref_png>" --model nano3 --aspect 16:9 --out-file "<out_png>" [--project <id>] [--profile <name>] --json
   ```
   - 所有在线阶段必须强制串行执行（禁止并发轰炸 Flow 触发 403/WAF），且必须写入 `<out-dir>/.p7a-cache/` 断点缓存，支持 `--resume` 与 `--stage <name>` 续跑不浪费额度。

---

## 3. 全量零省略共享数据 Schema：`LayeredWallpaperV1`（`3.7.7-layered-wallpaper-v1`）

TS 契约位于 `packages/live2d-runtime/src/layered-wallpaper-schema.ts`，Python 流水线 `scripts/v37/motion/gflow-layered-pipeline.py` 产出的 `layered-wallpaper.json` 必须 100% 逐字段对齐：

```ts
export type LayeredWallpaperSchemaVersion = '3.7.7-layered-wallpaper-v1';

export type WallpaperLayerRole =
  | 'background_clean'      // 干净补绘的纯背景（镜头视差与环境光效独立控制，绝不被前景部件拉扯）
  | 'subject_body'          // 静体人物/核心主体（去耳坠、去独立摆动发束后的干净底体）
  | 'hair_back'             // 后发/背侧飘逸发束（可选）
  | 'hair_left'             // 左侧飘逸长发/发环（必须校验内部透明孔洞）
  | 'hair_right'            // 右侧飘逸长发/发环（必须校验内部透明孔洞）
  | 'pendant_left'          // 左侧独立耳坠/垂坠饰件（绕左耳钉单向摆动）
  | 'pendant_right'         // 右侧独立耳坠/垂坠饰件（绕右耳钉单向摆动）
  | 'foreground_deco';      // 前景飘浮花饰/晶尘/装饰层（独立低频浮游）

export type BackingCleanStatus = 'VERIFIED_CLEAN' | 'INPAINTED_CLEAN' | 'NEEDS_INPAINT';

export type MotionBindingKind =
  | 'camera_bg'             // 仅响应镜头视差/微光，绝不响应前景局部摆动
  | 'head_base'             // 静体头部微幅跟随（小幅壁纸模式）
  | 'pendulum_rigid'        // 刚性绕枢轴摆动（如耳坠绕耳钉，绝不改写脸颊）
  | 'ribbon_chain'          // 柔性分段摆动（如发束/发环，只变形自身透明贴图网格）
  | 'float_deco';           // 慢速浮游装饰

export interface LayerHoleAuditV1 {
  evaluated: boolean;
  externalContours: number;         // 外轮廓数量
  interiorHoleCount: number;        // 内部透明孔洞数量（cv2.RETR_CCOMP 拓扑内洞）
  interiorHolePixels: number;       // 孔洞内部透明像素总数（alpha <= 8）
  filledHoleRisk: boolean;          // 发束类若面积 > 1% 画布但完全无透孔/边缘过硬则标记风险
  edgeSpillScore: number;           // 透明边缘 2px 带的底色渗透评分（0..1，越低越干净）
}

export interface LayerBackingAuditV1 {
  status: BackingCleanStatus;
  maxAllowedSwingScale: number;     // VERIFIED_CLEAN / INPAINTED_CLEAN = 1.0；NEEDS_INPAINT 强制 <= 0.25
  occlusionCoveragePx: number;      // 该部件覆盖底层像素数
  backingResidualScore: number;     // 底层被遮挡区残留鬼影检测分（0..1，<= 0.18 判为干净）
  inpaintTriggered: boolean;        // 是否触发了 Banana 3 i2i 干净补底
  inpaintColorDeltaMad: number;     // 补底后与非遮挡邻域色差（0..255）
}

export interface LayerAnchorV1 {
  parentLayerId: string | null;     // 单向父级（如 pendant_left -> subject_body；绝不允许子反向改父）
  pivotPx: [number, number];        // 旋转/发根枢轴（原图像素坐标，与 width/height 对齐）
  tipPx: [number, number];          // 末梢点（定义摆动主轴长度与朝向）
  inheritParentMotion: number;      // 0..1，例如耳钉继承头部姿态 = 1.0
}

export interface LayeredMotionParamsV1 {
  kind: MotionBindingKind;
  maxAngleDeg: number;              // 摆角上限（pendulum_rigid 默认 12°；ribbon_chain 默认 6°）
  stiffness: number;                // 二阶刚度（用于分段阻尼）
  damping: number;                  // 阻尼比（0.35..0.95）
  phaseOffsetRad: number;           // 相位偏移，避免左右机械同步
  segments: number;                 // 网格柔性分段数（刚性耳坠 1，发束 4..8）
  cyclesPerLoop: number;            // 整数周期，保证 6s 无缝循环
}

export interface WallpaperLayerSpecV1 {
  id: string;
  label: string;
  role: WallpaperLayerRole;
  zIndex: number;                   // 明确渲染序（background_clean = 0 最低）
  imagePath: string;                // 相对路径（如 layers/hair_left.png）
  assetKey?: string;                // 离线单文件打包时的 assets 键
  visibleByDefault: boolean;
  bboxPx: [number, number, number, number]; // [x, y, w, h] 非透明包围盒
  alphaCoverageRatio: number;       // 非透明像素占比
  registrationResidualPx: number;   // SIFT/ECC 对齐回 source.png 的亚像素误差（目标 <= 1.5px）
  anchor: LayerAnchorV1;
  motion: LayeredMotionParamsV1;
  holeAudit: LayerHoleAuditV1;
  backingAudit: LayerBackingAuditV1;
}

export interface IsolationRoiSpecV1 {
  id: string;                       // 如 cheek_left / cheek_right / hair_hole_left / hair_hole_right
  label: string;
  kind: 'cheek_static' | 'hair_hole_bg' | 'bg_full';
  targetLayerId: string;            // 隔离测试时“唯一允许驱动的部件 id”
  rectPx: [number, number, number, number]; // 放大审片 & 采样 ROI [x, y, w, h]
  samplePointsPx: Array<[number, number]>;  // 明确落于发环内透孔或耳坠旁纯脸颊的基准采样点
}

export interface PipelineProvenanceV1 {
  mode: 'live-gflow-nano3' | 'stub-offline';
  gflowVersion: string;
  flowProjectId?: string;
  sourceMode: 't2i-generated' | 'external-image';
  sourcePrompt?: string;
  sourceSha256: string;
  stageTimingsSec: Record<string, number>;
  gflowCallCount: { t2i: number; layers: number; i2i: number };
  warnings: string[];
}

export interface LayeredWallpaperV1 {
  schemaVersion: LayeredWallpaperSchemaVersion;
  projectId: string;
  title: string;
  width: number;
  height: number;
  durationSec: number;              // 默认 6.0
  fps: number;                      // 默认 60
  sourceImagePath: string;          // 原始完整合成画（用于 L0 回拼对照与旧版单图 UV 对比基准）
  sourceAssetKey?: string;
  layers: WallpaperLayerSpecV1[];   // 按 zIndex 升序排列
  isolationRois: IsolationRoiSpecV1[];
  provenance: PipelineProvenanceV1;
  assets?: Record<string, string>;  // 离线 HTML 封装用 data:image/png;base64,...
}
```

---

## 4. 四道反拉扯隔离门禁（`L0–L3` · 严格区分真实遮挡 vs 背景拉扯）

| 门禁 | 验证对象 | 强约束阈值 |
| :---: | :--- | :--- |
| **`L0`** | 零运动回拼与配准保真 | 每层 `registrationResidualPx <= 1.5 px`（实机记录实测值，超 `2.5 px` 标 `WARNING`）；零运动下全部层叠加 vs `source.png` 视觉连贯无漏件错位；各动件非空且有效 Alpha 包围盒存在 |
| **`L1`** | **耳坠单部件隔离（61 角度全扫描）** | 固定背景与人物静体，仅扫描左右耳坠 `-30°..+30°` 共 61 角度：在脸颊静态 ROI 内（**动态扣除当前帧耳坠自身 Alpha > 0.02 覆盖的真实遮挡像素**后），其余全部脸颊像素与静止帧相比变化数必须为 **`0 / N`（`0.00%`）**；同时跑同轨旧版「单合成图 UV 扭曲对照组」证明单图模式脸颊变化 `> 0` |
| **`L2`** | **发束单部件隔离（360 帧 60fps 扫描）** | 固定背景与人物静体，仅驱动发束层录制 360 帧：在发环透明孔洞 ROI 内（**动态扣除当前帧发束 Alpha > 0.02 实遮挡像素**后），露出的背景像素全程变化 **`0 / M`（`0.00%`）**；隐藏全部发束层后整幅背景层 `100%` 像素全程不变；同轨单图 UV 对照组发环内背景变化 `> 0` |
| **`L3`** | **缺底限幅、孔洞校验与反作弊负测** | ① 某动件 `backingAudit.status === 'NEEDS_INPAINT'` 时，运行时摆幅强制 `<= 0.25×` 且 HUD 显示 `待补绘(已限幅)`；② 注入「实心无孔洞发层」/「单图拉扯退化」/「损坏 PNG」/「越界锚点」4 项反例时，管线质检与隔离 CI **4/4 拦截报错** |

---

## 5. 两路 100% 物理互斥文件白名单（零重叠、零改主工坊与 C++ 引擎）

| 波次 | 代理分支 | 模型与档位（仓规锁定） | 唯一允许修改/新增的文件范围 |
| :-: | :--- | :--- | :--- |
| **Wave 1** | `kw37p7a-gflow-layered-pipeline` | `codex` · `gpt-6.3-astra` · `high` · `default` | `scripts/v37/motion/gflow-layered-pipeline.py`（新增）、`scripts/v37/motion/prompts/p7a_*.txt`（新增）、`docs/v37/knowledge/scene-motion-error-ledger.json`（仅追加 `SM-ERR-12` / `SM-RULE-12`）、`docs/v37/knowledge/SCENE_MOTION_MISTAKE_BOOK.md`（仅追加第 12 条）、`tests/v37/EDITORIAL/gflow-layered-pipeline.test.ts`（新增） |
| **Wave 2** | `kw37p7a-layered-runtime-ci` | `codex` · `gpt-6.3-astra` · `medium` · `default` | `packages/live2d-runtime/src/layered-wallpaper-schema.ts`（新增）、`packages/live2d-runtime/src/layered-wallpaper-stage.ts`（新增）、`packages/live2d-runtime/src/index.ts`（仅追加 2 行导出）、`scripts/v37/motion/verify-layered-isolation.mjs`（新增）、`scripts/v37/motion/build-layered-preview-html.mjs`（新增）、`tests/v37/EDITORIAL/layered-isolation.test.ts`（新增） |

> 管控总管 `ctrl-kw37` 在两路合绿并跑完离线门禁后，负责**真机端到端实跑**（1 张全新 `gflow image t2i --model nano3` 生成图 → `gflow image layers` 拆层 + 按需 `i2i` 补底 → 自动产出 `build/Kaiwu-v3.7-LayeredPipeline-P7A/` 全套真机产物、60fps 同轨对照视频、按 `D` 隔离检视离线 HTML 与诚实量化瓶颈报告）。
