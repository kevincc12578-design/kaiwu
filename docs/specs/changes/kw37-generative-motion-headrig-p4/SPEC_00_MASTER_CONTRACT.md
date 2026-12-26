# 开物 v3.7 · Phase 4：从“示范复刻”跃迁为“通用再次生成引擎”总契约（`kw37-generative-motion-headrig-p4`）

Status: Done · 已完成四路施工（`cf38d57`）、陌生双图盲测、双端 400,200 组零误差验证与 Master 逐张/逐视频目审 · 2026-12-14 · 集成工作区 `kevincc/ctrl-kw37`（待用户批示择机合回 `master @ 1143d0e`）

---

## 1. 目标、非目标与架构跃迁

### 1.1 核心战略跃迁（L0 本体公式）
> `任意立绘 / 人设提示词 → 自动解剖生成（深度 × 语义遮罩 × 4层眼 × 头骨五官部件）→ 绑定进双端通用内核（氛围动态壁纸 ⊥ HeadRig 2.5D 活头模）→ 12格质检表 × 60fps 实录对比交付`

Phase 1–3 已建成高性能双端渲染/物理内核并沉淀 7 条实证错题红线（`docs/v37/knowledge/scene-motion-error-ledger.json`，`SM-ERR-01 ~ SM-ERR-07`）。Phase 4 彻底跨越「围绕单一样板 CHERRY KISS 复刻」的局限，构建 **两条正交互补的“再次生成（Re-generation）”生产力主干**：

1. **主干 A（Phase 4A）· 任意图/提示词一键全自动再生成动态壁纸管线（`Auto-Rig SceneMotion`）**：
   - 输入**任意一张陌生插画/立绘/风景图（或一句人设提示词）**，无需手工 P 图或写死坐标，一键跑通：
     1. 可选通过本机 `gflow` (`nano-pro`) 生成全新满画幅原画（若输入为提示词）及 Sobel 对齐灰度深度图（离线模式走本地结构感知深度估算）；
     2. 通过本机 OpenCV (`cv2 5.1.0`) + Pillow 自动检测人脸/双眼 ROI、自动生成语义 **4 通道 RGBA 遮罩（R=发丝/柔体风动、G=高光/玻璃/水体折射、B=胸肩呼吸、A=光源圣光）**，并在代码层**强制内嵌错题本铁律**：
        - `SM-ERR-02`：人脸五官净区遮罩自动清零 `0.00`、脸部深度自动穹顶平滑；
        - `SM-ERR-06`：头顶发根区自动施加平滑附着衰减，杜绝反向滑动；
     3. 当检测到清晰正面人物双眼时，自动裁出双眼 ROI → 驱动 `gflow` (`nano-pro`) 生成净眼白底板、补全顶部完整虹膜与甜美闭眼帧 → 自动调用既有 `scripts/v37/assets/restore-part-pixels.py` 做**原画可见像素无损回填与重叠审计**，自动写入 `eyeKit` 与 `microExpression`；对非人像（如风景/建筑/海报）自动优雅跳过眼部拆件，仍产出完整深度+遮罩+操控点动态壁纸工程！
     4. 自动生成标准 `schemaVersion: "3.7.4"` 工程包并调用 `kaiwu_motion.exe audit-sheet` 输出 `1600×900` 12 格质检表自检！
2. **主干 B（Phase 4B）· 免 Cubism 授权通用「HeadRig 2.5D」参数化面部内核 + 自动换肤再生成（吸收 `@yurancoco` `Bald ♡` 全部核心能力）**：
   - 建立 **骨架几何与角色皮肤完全解耦** 的双端同源（WebGL2 + C++20 D3D11）参数化面部人偶核（`schemaVersion: "3.7.5-headrig"`）：
     1. **`±35°` 伪 3D 球面转头 + 后脑阴影体积 + 双耳 3D 遮挡反转**：`Keyform2D` 九宫格双线性网格变形器实时重塑下颌线与颧骨轮廓；后脑阴影环带（`headBackRim`）随 `angleX/Y` 动态露边增厚；转头远侧耳朵缩窄并切入脸底遮挡层（`zOrder` 自动翻转），近侧耳朵展开；
     2. **独立左右眼网格变形 + 虹膜果冻物理**：支持独立左右 Wink、半眯傲娇、弯月笑眼（下眼睑向上拱起）、圆睁惊讶，眼白 GPU Clipping Mask 严守零出眶，虹膜高光带独立二阶果冻回弹；独立左右双眉（高低 / 角度 / 弧度）；
     3. **VBridger 级连续变形口腔（`MouthOpen × MouthForm × MouthSkew` + 内腔裁切）**：无级连续变形出微笑、委屈撇嘴、冷漠小嘴、张口 "O"、露虎牙大笑、单侧歪嘴邪笑，口腔暗红内腔作为 GPU Clipping Mask 严格裁切上排小虎牙与舌头；
     4. **世界重力单摆耳坠物理（`GravityPendulumSolver`）**：实时补偿头部偏斜 `angleZ`，使垂坠耳饰始终受世界重力竖直向下拉，并叠加二阶角度阻尼惯性摇摆（双端 C++20 vs TS 跨 30–144Hz 误差 `< 1e-6`）；
     5. **真·再次生成（绝不写死单一光头 Demo！）**：
        - **离线参数化角色再生成工厂**：内置 3 套风格迥异基准角色（`bald-studio` 光头标杆、`silver-frost` 银蓝冷系、`cherry-vamp` 樱桃甜系）+ 一键「**再次生成新角色**」（可控种子、肤色/腮红、瞳色/心瞳/星瞳/竖瞳、眉型/眼尾、唇型/虎牙、耳饰样式、发色/刘海样式，纯本地零外网即时重绘皮肤并绑定到通用骨架！）；
        - **AI 外部新角色一键换肤绑骨（`auto-rig-headrig.py`）**：输入任意新角色立绘或人设提示词，驱动 `gflow` (`nano-pro`) + `restore-part-pixels.py` 提取/生成定制面部皮肤、虹膜贴图、耳饰与发丝层并自动映射成标准 `HeadRigProjectV1` 工程包！

### 1.2 非目标与不可破坏红线
- 严禁修改仓根哈希锁定的 `开物v3.7_知识与错题本_种子库.json`、v3.6 冻结区、主仓 `master`（合并需用户另行批示）、以及任何已签收外部客户作品；
- 严禁将第三方参考视频（`yurancoco_bald.mp4`）或受版权限制图片打进仓库、交付 HTML 或测试夹具——`yurancoco_bald.mp4` 仅允许作为开发机临时参考观察；所有仓库内与交付包资产必须为 100% 原创程序生成或经授权本机 `gflow` 生成；
- 严禁引入任何外网 CDN/脚本/远程权重，单文件离线 HTML 外网请求严格为 `0`；
- MCP 工具总数严格守住 **Full = 19 / Legacy = 10 / `KAIWU_MCP_TOOL_NAMES` = 10**（全部新增再生成动作挂载于现有 `kaiwu_scene_motion_render` 的 `action` 枚举下！）；
- 严禁破坏 Phase 1–3 全部既有门禁（Vitest 145 项、Rust 17+8 项、无缝循环 `0.000/255`、眼眶外 `0/255`、五官/发根/四边 `0/255`、发根反向帧 `0`、C++ vs TS 物理误差 `0`）；
- 严禁在自动化测试中实挂改动用户真实 Windows 桌面壁纸或触碰用户既有 Colab 会话（`[jjj-uhd]`、`[letter-26dc41778027]`）。

---

## 2. 已实核基线锚点与目录拓扑

- 基准提交：`kevincc/ctrl-kw37 @ 2c88eda`；
- 本机实核工具链：Python `PIL 12.3.0`、`numpy 2.5.5`、`cv2 5.1.0`、`gflow 0.118.0`（`C:\Users\admin\.local\bin\gflow.exe`，支持 `gflow image gen` 与零额度原生拆层 `gflow image layers`）、`ffmpeg`、MSVC 14.44 + Windows SDK `10.0.26100.0`、RX 6800 XT、Chrome 159；
- Wave 0 外置陌生盲测原图（不打进仓库与打包白名单，供端到端盲测）：
  - 人像盲测图：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4\stranger-inputs\stranger_portrait_cyber.png`（`1280×720`, `sha256: 482fa8c0eec2f3cceb5a15f2e509d58fdffb04d8ca05530152d8ad7b6a74821c`）；
  - 风景盲测图：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4\stranger-inputs\stranger_landscape_shrine.png`（`1280×720`, `sha256: 9e3ad06a74c57da411076415e1bdbc6408d9716b5cb92b2c2dd5292a2074c228`）；
- 关键源码锚点：
  - `rust/crates/kaiwu-cli/src/editorial_v2.rs`（L12-L75 `scene_motion`）& `mcp_tools.rs`（L288-L303 `kaiwu_scene_motion_render`）；
  - `packages/mcp-server/src/server.ts`（L155-L216 `sceneMotionRender`）；
  - `native/kaiwu-motion-engine/include/kaiwu_motion.h`（`KM_ABI_VERSION = 1u`，L20-L140）；
  - `apps/workbench/src/v37/editorial/{EditorialStudio.tsx,SceneMotionCanvas.tsx,SceneMotionToolbar.tsx}`；
  - `scripts/v37/boundaries/check.mjs`（L55-L86 静态导入白名单）。

```text
scripts/v37/motion/
  auto-rig-scene.py                # [NEW · 01] 任意图/提示词一键再生成动态壁纸 3.7.4 工程 CLI（gflow + OpenCV + restore-part-pixels + audit-sheet + --offline-local）
  auto-rig-headrig.py              # [NEW · 01] 任意角色图/提示词一键换肤再生成 HeadRig 3.7.5 工程 CLI（含 --offline-local 零网参数化皮肤工厂）
  capture-headrig.mjs              # [NEW · 04] 60fps HeadRig 标准动作编排录屏器（±35°转头/独立Wink/连续口型/歪嘴/重力耳坠）

packages/live2d-runtime/src/
  headrig-schema.ts                # [NEW · 02] HeadRigProjectV1（schemaVersion: "3.7.5-headrig"）与 16 维参数契约
  headrig-pendulum.ts              # [NEW · 02] 世界重力单摆 + 虹膜果冻二阶物理求解器（与 C++ headrig_pendulum.hpp 逐公式同源！）
  headrig-deformer.ts              # [NEW · 02] Keyform2D 九宫格球面网格变形器（轮廓/后脑/双耳遮挡/独立眼眶/VBridger 连续口腔）
  headrig-presets.ts               # [NEW · 02] 离线参数化角色皮肤再生成工厂（bald-studio / silver-frost / cherry-vamp + 任意种子/样式定制生成）
  headrig-stage.ts                 # [NEW · 02] WebGL2 HeadRig 2.5D GPU 渲染舞台（GPU Stencil/Alpha Clipping + 12 格 headrig-audit-sheet）
  headrig-export.ts                # [NEW · 02] 导出 HeadRig 独立离线 HTML（零外网）与 C++ 引擎 ZIP 工程
  index.ts                         # 追加导出 HeadRig 全量公开 API（保留全部既有 V5/P2/P3 导出）

native/kaiwu-motion-engine/
  include/kaiwu_motion.h           # 保持 KM_ABI_VERSION = 1 零破坏，可选追加 C ABI 扩展或通过 CLI 子命令暴露 HeadRig
  src/headrig_schema.hpp / .cpp    # [NEW · 03] 解析 schemaVersion: "3.7.5-headrig" 工程 JSON
  src/headrig_pendulum.hpp         # [NEW · 03] 与 TS headrig-pendulum.ts 逐公式一致的世界重力单摆 + 虹膜果冻求解器
  src/headrig_shaders_hlsl.hpp     # [NEW · 03] D3D11 HLSL 5.0 网格蒙皮 + 眼白/口腔内腔裁切着色器
  src/headrig_renderer.hpp / .cpp  # [NEW · 03] D3D11 HeadRig 渲染、12 格 headrig-audit-sheet 与 60fps 视频输出
  src/cli_main.cpp                 # 追加 headrig-inspect / headrig-render-frames / headrig-render-video / headrig-audit-sheet 子命令

apps/workbench/src/v37/editorial/
  HeadRigCanvas.tsx                # [NEW · 04] 活头模 2.5D 交互舞台（鼠标/本地摄像头 ±35° 转头 + 独立 Wink + 连续口型 + 一键再生成新角色 + 导出）
  HeadRigToolbar.tsx               # [NEW · 04] 瑞士网格紧凑控制栏（表情预设 / 16 维关键参数 / 角色再生成工坊 / 导出）
  SceneMotionCanvas.tsx            # 升级单图导入接入本地五官保护遮罩估算 + 载入全自动工程 ZIP/JSON
  EditorialStudio.tsx              # 在「动态插画 · 壁纸工坊」内提供清爽双子模式切换（氛围壁纸 | 活头模 2.5D）
```

---

## 3. 全量零省略共享数据 Schema 与跨端协议

### 3.1 `HeadRigParamState`（16 维标准化连续面部参数）
```ts
export interface HeadRigParamState {
  angleX: number;     // -1..1（映射 ±35° 水平转头，+1 向右转）
  angleY: number;     // -1..1（映射 ±30° 仰俯抬头，+1 抬头）
  angleZ: number;     // -1..1（映射 ±22° 歪头倾角，+1 顺时针歪头）
  eyeLOpen: number;   // 0..1（0=全闭，0.5=半眯，0.85=常睁，1.0=圆睁惊讶）
  eyeROpen: number;   // 0..1（完全独立于左眼，支持单侧 Wink！）
  eyeLSmile: number;  // 0..1（弯月笑眼强度：下眼睑向上拱起）
  eyeRSmile: number;  // 0..1
  eyeBallX: number;   // -1..1（眼眶内水平视线追随）
  eyeBallY: number;   // -1..1（眼眶内垂直视线追随）
  browLY: number;     // -1..1（左眉上下）
  browRY: number;     // -1..1（右眉上下）
  browLAngle: number; // -1..1（-1=生气下压，+1=委屈/温柔上扬）
  browRAngle: number; // -1..1
  mouthOpen: number;  // 0..1（口腔开合高度）
  mouthForm: number;  // -1..1（-1=委屈撇嘴/冷漠，0=中性，+1=甜美大笑）
  mouthSkew: number;  // -1..1（单侧嘴角上扬歪嘴邪笑！）
}
```

### 3.2 `HeadRigGravityPendulum`（世界重力单摆 + 虹膜果冻物理，双端逐公式同源）
```ts
export interface HeadRigPendulumConfig {
  enabled: boolean;          // 默认 true
  gravityGain: number;       // 0.2..2.0 世界重力补偿强度（默认 1.0，补偿 headZ 倾角保持竖直下垂！）
  stiffness: number;         // 12..140 摆角回复刚度（默认 38）
  damping: number;           // 1.5..16 阻尼系数（默认 4.6）
  headAccelGain: number;     // 0..2.5 头部横向/旋转加速度激励耳坠摆动增益（默认 1.15）
  maxAngleRad: number;       // 0.15..1.1 最大单摆偏角（默认 0.68 rad ≈ 39°）
  irisJellyStiffness: number;// 80..260 虹膜果冻回复刚度（默认 150）
  irisJellyDamping: number;  // 4..20 虹膜果冻阻尼（默认 9.5）
  irisJellyGain: number;     // 0..0.25 眨眼与转头触发虹膜弹性形变增益（默认 0.12）
}

export interface HeadRigPendulumState {
  earringAngleRad: number;   // 相对耳垂局部坐标系的耳坠旋转角（含世界重力垂直补偿 -angleZRad * gravityGain + 摆动余震）
  earringVelRad: number;     // 角速度
  irisJellyX: number;        // 虹膜水平果冻伸缩/偏移 (-0.15..0.15)
  irisJellyY: number;        // 虹膜垂直果冻挤压/回弹 (-0.15..0.15)
  irisVelX: number;
  irisVelY: number;
  lashLagL: number;          // 左上睫毛末端滞后回弹 (-0.25..0.25)
  lashLagR: number;          // 右上睫毛末端滞后回弹 (-0.25..0.25)
}
```
- **双端同源积分算法（`headrig-pendulum.ts` & `headrig_pendulum.hpp`）**：
  - 使用固定子步（`dt = min(dtSec, 1/30)`，2 次解析半步对称注入 + `maxAngle * tanh(angle / maxAngle)` 软限幅，直接继承 Phase 3 零撞顶、30–144Hz 跨帧率一致的 `SM-RULE-05` 最佳实践！）；
  - 重力平衡角：`restAngle = -headZRad * gravityGain`（无论头向左歪 `+20°` 还是向右歪 `-20°`，耳坠稳态在世界坐标系中始终竖直向下，误差 `< 0.5°`！）；
  - 当头猛甩急停后，耳坠绕 `restAngle` 产生 `2~3` 拍可见摆动并在 `0.9~1.4s` 内丝滑回稳。

### 3.3 `HeadRigStyleRecipe` & `HeadRigProjectV1`（角色再生成解耦契约）
```ts
export interface HeadRigStyleRecipe {
  seed: number;                       // 可复现随机种子（输入不同 seed 一键再次生成新角色！）
  presetId: 'bald-studio' | 'silver-frost' | 'cherry-vamp' | 'custom';
  skinBaseHex: string;                // 脸部底色，如 '#FFF4EE'
  skinShadowHex: string;              // 后脑阴影体积环与颈影色，如 '#E7A8A8'
  blushHex: string;                   // 腮红双颊色，如 '#FF9DB2'
  blushOpacity: number;               // 0..1
  irisPrimaryHex: string;             // 虹膜主色，如 '#8E74D8'
  irisSecondaryHex: string;           // 虹膜下发光色，如 '#DFC8FF'
  pupilStyle: 'round' | 'heart' | 'star' | 'cat';
  lashHex: string;                    // 睫毛主色，如 '#7B7E96'
  browHex: string;                    // 眉色，如 '#8F93A8'
  browThickness: number;              // 0.6..1.8
  lipHex: string;                     // 唇线色
  mouthInnerHex: string;              // 口腔暗红内腔色，如 '#9D3B46'
  fangsEnabled: boolean;              // 小虎牙开关（经典萌点！）
  earringStyle: 'none' | 'silver-drop' | 'gem-heart' | 'ring-chain';
  earringHex: string;                 // 耳饰金属色，如 '#6E7385'
  earringSide: 'right' | 'left' | 'both';
  hairStyle: 'bald' | 'short-bob' | 'twin-side' | 'custom-overlay';
  hairHex: string;                    // 发色（非 bald 态生效）
  chinSharpness: number;              // 0..1 脸型尖圆调节
  eyeScale: number;                   // 0.8..1.25 眼睛比例
}

export interface HeadRigCustomTextures {
  // 可选由 auto-rig-headrig.py 通过 gflow/nano-pro 为任意外部立绘生成的定制配准贴图（存在时覆盖对应程序绘制部位！）
  faceSkinPath?: string;
  faceSkinDataUri?: string;
  irisLeftPath?: string;
  irisLeftDataUri?: string;
  irisRightPath?: string;
  irisRightDataUri?: string;
  hairFrontPath?: string;
  hairFrontDataUri?: string;
  hairBackPath?: string;
  hairBackDataUri?: string;
}

export interface HeadRigProjectV1 {
  schemaVersion: '3.7.5-headrig';
  projectId: string;
  title: string;
  width: number;                      // 默认 720 或 1080（支持 1:1 与 16:9）
  height: number;
  fps: number;                        // 默认 60
  durationSec: number;                // 默认 8.0
  backgroundHex: string;              // 默认 '#E1E3F3'
  recipe: HeadRigStyleRecipe;
  customTextures?: HeadRigCustomTextures;
  defaultParams: HeadRigParamState;
  pendulum: HeadRigPendulumConfig;
  sourceProvenance?: {
    mode: 'procedural-regen' | 'gflow-nano-pro' | 'external-image';
    prompt?: string;
    sourceImageSha256?: string;
    generatedAt?: string;
  };
}
```

### 3.4 全自动再生成 CLI & 原生 MCP 增量契约（严格维持 19 / 10 / 10 工具数！）
1. **`scripts/v37/motion/auto-rig-scene.py`（任意图/提示词一键生成动态壁纸 3.7.4 工程）**：
   ```powershell
   python scripts/v37/motion/auto-rig-scene.py \
     (--image <any.png|jpg|webp> | --prompt <text>) \
     --out-dir <dir> \
     [--mode auto|portrait|landscape] \
     [--provider auto|gflow-nano-pro|offline-local] \
     [--skip-eye-kit] [--run-audit] [--dry-run] [--json]
   ```
   - 输出 JSON：`{ ok, projectPath, manifestPath, modeDetected, faceBox, eyeBounds, hasEyeKit, depthSource, maskRatios, faceProtectionMax8, crownRootProtection, auditSheetPath, restoredReport }`；
   - **安全与反假绿**：损坏图片或空输入退出非 0 并输出 `{ ok: false, error: { code: "INVALID_IMAGE" | "INVALID_ARGUMENT", ... } }`；`--provider gflow-nano-pro` 在 `gflow` 失败时显式报 `GFLOW_FAILED` 绝不静默降级！
2. **`scripts/v37/motion/auto-rig-headrig.py`（任意角色图/提示词一键再生成 HeadRig 3.7.5 工程）**：
   ```powershell
   python scripts/v37/motion/auto-rig-headrig.py \
     (--image <any-character.png> | --prompt <text> | --preset bald-studio|silver-frost|cherry-vamp) \
     --out-dir <dir> [--seed <int>] [--hair bald|short-bob|twin-side] \
     [--provider auto|gflow-nano-pro|offline-local] [--run-audit] [--json]
   ```
   - 输出 JSON：`{ ok, projectPath, recipe, customTextures, auditSheetPath, sourceProvenance }`。
3. **原生 MCP `kaiwu_scene_motion_render`（零新增工具，仍为精确 19 完整 / 10 Legacy / 10 `KAIWU_MCP_TOOL_NAMES`！）**：
   - `action` 枚举追加 3 个再生成/头模动作：
     - `"auto-generate"`（调用 `auto-rig-scene.py`：接受 `imagePath` 或 `prompt`、`outDir`、`provider`、`dryRun`、`runAudit`）；
     - `"headrig-generate"`（调用 `auto-rig-headrig.py`：接受 `imagePath` 或 `prompt` 或 `preset`、`outDir`、`seed`、`provider`、`runAudit`）；
     - `"headrig-audit"`（调用 `kaiwu_motion.exe headrig-audit-sheet`：接受 `projectPath`、`outPath`、`forceWarp`）。

---

## 4. 约束分级与量化验收标尺（内嵌错题本 `SM-ERR-01 ~ 07`）

| 级别 | 约束项 | 硬量化标尺 |
| :--- | :--- | :--- |
| **硬不变量（阻断）** | **任意陌生图自动再生成动态壁纸（零手工 P 图）** | 对 **2 张完全非 CHERRY KISS 的陌生图**（1 张全新二次元人像 + 1 张风景/平面海报）端到端运行 `auto-rig-scene.py`，均产出合法 3.7.4 工程、`kaiwu_motion.exe inspect` 退出 0、12 格 `audit-sheet` 成功产出；人像样例自动生成五官净区（`faceProtectionMax8 == 0`）与发根附着衰减；坏图退出非 0 报 `INVALID_IMAGE`！ |
| **硬不变量（阻断）** | **HeadRig 2.5D 大角度转头与双耳/后脑立体遮挡** | 在 `angleX = -1 / 0 / +1` 三态下：左/右耳可见面积与遮挡关系随转向正确反转（向右转左耳缩进脸后遮挡，向左转右耳缩进）；后脑阴影环在转向远侧正确显露增厚；下颌轮廓对称度误差 `< 1.0 px`！ |
| **硬不变量（阻断）** | **独立左右眼 Wink + VBridger 连续口腔内腔裁切** | `eyeLOpen=0, eyeROpen=1` 与 `eyeLOpen=1, eyeROpen=0` 互不串扰（未闭眼一侧像素差 `0/255`！）；`mouthOpen × mouthForm × mouthSkew` 在闭嘴/撇嘴/O口/露虎牙大笑/歪嘴邪笑 5 态哈希全异，牙齿与舌头严格裁切在口腔内腔 Alpha 之内（内腔外漏出 **`0/255`**）！ |
| **硬不变量（阻断）** | **世界重力单摆耳坠与双端零误差** | `angleZ = ±22°` 稳态下耳坠世界倾角保持竖直向下（偏差 `< 0.5°`）；头部快甩急停产生 `2~3` 拍阻尼回摆并在 `<= 1.5s` 回稳；C++20 `headrig_pendulum.hpp` 与 TS `headrig-pendulum.ts` 跨 30–144Hz 采样最大误差 **`< 1e-6`**！ |
| **硬不变量（阻断）** | **一键再生成不同角色变体（非写死单光头）** | 连续用不同 `seed` / `preset` / 外部立绘调用 `auto-rig-headrig.py` 或工坊「再次生成新角色」，导出两套不同角色工程均可在 C++20 与 Chrome WebGL2 双端加载渲染，像素差异显著且全部通过 12 格 `headrig-audit-sheet`！ |
| **硬不变量（阻断）** | **既有全部 Phase 1–3 与架构红线零退化** | Vitest `>= 165` 项全绿、Rust `editorial::` `>= 17` + `d07_cases` 全绿、MCP 严格 **`19 / 10 / 10`**、离线 HTML 外网请求严格 **`0`**、CHERRY KISS 无缝循环 `0.000/255`、发根反向帧 `0`、眼眶外 `0/255`！ |
| **非阻断提示（Advisory）** | 单文件离线 HTML 冷开时间 & HeadRig 60fps 帧耗时 | 记入 `advisory` 栏（目标 WebGL2 HeadRig `< 2.0ms/帧`，C++ RX 6800 XT `< 1.5ms/帧`） |

---

## 5. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0 (Master): 冻结 Phase 4 Spec + 准备 2 张非 CHERRY KISS 陌生盲测图"] --> A["Wave 1 · 01: kw37p4-auto-rig-pipeline (high)"]
  W0 --> B["Wave 1 · 02: kw37p4-headrig-webgl-core (high)"]
  W0 --> C["Wave 1 · 03: kw37p4-headrig-cpp-core (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0 秒检"]
  B --> M
  C --> M
  M --> D["Wave 2 · 04: kw37p4-studio-regen-qa (medium)"]
  D --> V["Tier 1 联调 + 陌生图再生成盲测 + HeadRig 60fps 对比原片录屏验收"]
```

| 序号 | 分支名 | 独占白名单（任意两路交集严格 = ∅） |
| :-: | :--- | :--- |
| 01 | `kw37p4-auto-rig-pipeline` | `scripts/v37/motion/{auto-rig-scene.py,auto-rig-headrig.py}`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`, `packages/mcp-server/src/server.ts`, `tests/v37/EDITORIAL/auto-rig-pipeline.test.ts` |
| 02 | `kw37p4-headrig-webgl-core` | `packages/live2d-runtime/src/{headrig-schema.ts,headrig-pendulum.ts,headrig-deformer.ts,headrig-presets.ts,headrig-stage.ts,headrig-export.ts,index.ts}`, `tests/v37/EDITORIAL/{headrig-pendulum.test.ts,headrig-deformer.test.ts}` |
| 03 | `kw37p4-headrig-cpp-core` | `native/kaiwu-motion-engine/**` |
| 04 | `kw37p4-studio-regen-qa` | `apps/workbench/src/v37/editorial/**`, `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs,motion/capture-headrig.mjs}`, `skills/kaiwu-workbench/**` |

---

## 6. 不可破坏红线与三栏诚实口径
- **模型与服务档覆盖声明**：依据仓根目录 `AGENTS.md`，本仓内 Spec Flow 管控与施工统一 `codex / gpt-6.3-astra`（管控与 Wave 1 三路核心 `high`，Wave 2 UI `medium`，若对 HeadRig 动效做 60fps 视频自驱精修经用户授权可启用 `xhigh`），双端配置锁定 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`（若用户明确批准 `ctrl-kw37` 切回 `spec-flow` 默认的 `antigravity/gemini-4-neon/high` 总控则按批示调整）；
- 唯一共享 Rust 编译缓存：`CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`；大体积录屏中间帧一律写 `$env:TEMP\kw37p4-capture` 并在交卷前彻底清理；
- 验收汇报严格按 ① 客观实测事实 / ② 视觉与性能提示（Advisory）/ ③ 系统与协议状态 三栏分列。
