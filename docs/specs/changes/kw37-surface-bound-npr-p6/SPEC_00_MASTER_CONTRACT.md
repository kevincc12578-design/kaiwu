# 开物 v3.7 · Phase 6：Surface-Bound NPR 2.5D 统一头骨曲面 × 四层画幅无关空间 × 120Hz 五级主次运动链 × 6 道反假绿防换脸 CI 总契约（`kw37-surface-bound-npr-p6`）

Status: Done · Phase 6 工程验收通过 (a62dd0c) · 2026-12-15 · 唯一基准分支 `kevincc/ctrl-kw37`（主仓 `master @ 1143d0e` 与 v3.6 冻结区完全隔离不动）

---

## 1. 范式跃迁目标、非目标与基线锚点

### 1.1 L0 核心本体公式
> `16 层全画布对齐原画 PNG → 解剖锚点提取与原画 UV 身份锁 → 统一 3D 头骨代理曲面 CCS (IPD=1.0, |∇z|≤0.45, C∞ 软饱和) ⊥ 120Hz 确定性五级主次运动链 → 四层画幅无关连续投影 (WebGL2 ⊥ C++20 D3D11) ⊥ G0–G5 六道反假绿防换脸 CI`

### 1.2 根治实测四大本质硬伤（融合 Codex 6.3 实测诊断 + Gemini Neon + ChatGPT 6.2 三方进修共识）
1. **彻底根治画幅差 1px 动作反转（P0 · `01` 路）**：
   - 拔除 `headrig-deformer.ts:60` 的 `const wide = !!parts?.background && project.width*9===project.height*16` 以及 C++ `headrig_mesh.cpp` 全部像素/宽高比硬编码分支；
   - 建立四层正交空间 **`Asset Space → Character Canonical Space (CCS, IPD = 1.0) → Scene/Framing Space → Viewport Space`**，硬性禁止角色几何与运动学内核访问任何视口宽高或比例！
2. **彻底根治转头 ±35° 换脸感与远眼 25° 卡死（P0 · `01` 路）**：
   - 废弃眼、鼻、嘴、脸轮廓、头发各自一套 2D 经验位移与 `max(.45, ...)` 硬 `clamp`；
   - 建立统一 3D 头骨代理曲面 `ProjectCCS(x, y, z; yaw, pitch, roll)`（广义超椭球 $p \in [2.2, 2.6]$ + Wendland 紧支撑局部微凸 + 强制梯度钳制 $|\nabla z| \le 0.45$ 杜绝鼻翼翻转与糊鼻 + 零姿态正交绝对重合 $\Pi_0(u,v,z)=(u,v)$ 锁死原画身份 + $C^\infty$ 软饱和转角 $\theta_{\text{eff}} = \theta_{\max}\tanh(\theta/\theta_{\max})$ + 眼眶非对称曲面与眼高联动微缩 + 口周前凸弧面 + 四层同心发壳 + 顶边满画幅缓冲裙边 + 片元级克制虚拟法线暗部残差阴影 `<= 14%` 且 $G(0)=0$），WebGL2 与 C++20 D3D11 1:1 逐公式同源！
   - **静态裸转头先验真铁律**：先关闭呼吸、头发物理与微动作，只审 `-35° → +35°` 静态转头——静态 25° 若仍换脸，严禁靠动效遮丑！
3. **彻底根治移出画布首帧 57px 瞬移与机械感（P1 · `02` 路 + `03` 路接驳）**：
   - 彻底分离**输入意图（`AttentionTarget`）**与**物理状态（`MotionChainState`）**；
   - 新建双端 1:1 同源的 **120Hz 固定步长五级主次运动学响应链**（`motion-chain.ts` & `motion_chain.hpp`）：移出画布停留 `0.25s` + 五次最小跃度平滑归中 `0.50s`（绝不清零速度！）→ 眼球最快扫视（$\omega=24, \zeta=0.95$，基于世界空间目标反解局部眼角防眼头叠加跑偏）→ 眼头死区 `6°` + 头部非对称临界阻尼（$\omega_{\text{in}}=9.5, \omega_{\text{out}}=6.0, \zeta=1.0$）→ 颈肩躯干低频跟随（$\omega=4.2$，吸收 18% Yaw / 12% Pitch / 10% Roll）→ 实时输出 3D 锚点真实加速度驱动发丝与耳坠二阶物理！
4. **落地反假绿「防换脸」6 道 CI 硬门禁 + 变异攻击测试 + 陌生原画自动锚点提取（P0/P1 · `03` 路）**：
   - 升级 `nb3-gflow-split.py` 自动从 16 层 Alpha 矩提取最小完备解剖锚点（`ipdPx`、眼角、唇角、下颌轮廓、颈根枢轴、发根曲线、`isTopBleed`）写入 `manifest.json` 的 `ccsAnchors`，换陌生图零手工调参；
   - 升级 `rig-qa-metrics.mjs` & `rig-qa-matrix.mjs` 落地 **`G0` 原画零姿态保真、`G1` 五官-脸皮曲面滑动 (`<= 0.015 IPD`)、`G2` 141 步远眼连续不卡死 & 三角 Jacobian 防翻转 ($\det J > 0, \kappa \le 2.2$)、`G3` 跨画幅五分辨率不变量 (`< 1e-4 IPD`)、`G4` 事件瞬间零跳变 & 单帧位移 `< 0.04 IPD` & 相位序 ($\tau_{\text{eye}} < \tau_{\text{head}} < \tau_{\text{body}} < \tau_{\text{hair}}$)**，并配 **4 项反作弊变异攻击自测**证明门禁能 100% 抓死所有已知退化！

### 1.3 非目标与不可触碰红线
- **非目标**：不引入 Emscripten/WASM 新工具链（保持现有轻量 TS + C++20 1:1 同源 + 单文件离线 HTML 零外链）；不做 Phase 5B 桌宠/闪卡；不新增 MCP 工具数；
- **严禁触碰**：`packages/live2d-runtime/src/physics-spring.ts`、`native/kaiwu-motion-engine/src/physics_spring.hpp`、`开物v3.7_知识与错题本_种子库.json`、主仓 `master @ 1143d0e`、v3.6 冻结区、宿主配置 `~/.gemini`/`~/.codex`、既有 Colab 会话与用户真实 Windows 桌面；严禁 `import scipy`；MCP 严守 **`Full=19 / Legacy=10 / KAIWU_MCP_TOOL_NAMES=10`**。

---

## 2. 已实核基线与代码锚点（基于 `kevincc/ctrl-kw37 @ f0e1b0b`）
- `packages/live2d-runtime/src/{headrig-schema.ts(L1-253),skull-surface.ts(L1-60),headrig-deformer.ts(L1-651, L60 wide硬编码),headrig-stage.ts,headrig-export.ts,index.ts}`
- `native/kaiwu-motion-engine/src/{headrig_schema.hpp/.cpp,headrig_mesh.hpp/.cpp,headrig_renderer.hpp/.cpp(L1-278),headrig_shaders_hlsl.hpp}`
- `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx(L1-238, L129-131直接1:1绑定pointer),HeadRigToolbar.tsx,EditorialStudio.tsx}`
- `scripts/v37/motion/{rig-qa-metrics.mjs,rig-qa-matrix.mjs,nb3-gflow-split.py,auto-rig-headrig.py}` & `scripts/v37/{build-standalone-editorial-html.mjs,render-editorial-gallery.mjs,boundaries/check.mjs}`

---

## 3. 全量零省略共享数据 Schema（100% 向下兼容 3.7.5 / 3.7.6）

### 3.1 `CcsSurfaceConfigV1` & `CcsAnchorsV1`（`packages/live2d-runtime/src/ccs-surface.ts` & `headrig-schema.ts` + C++ `ccs_surface.hpp`）
```ts
export type SurfaceEvidenceLevel = 'VERIFIED' | 'LIMITED' | 'AMBIGUOUS' | 'REJECTED';

export interface CcsAnchorsV1 {
  schemaVersion: '3.7.7-ccs-anchors';
  ipdPx: number;                          // 左右瞳心像素距，CCS 唯一标尺 (= 1.0 IPD)
  eyeMidAsset: readonly [number, number]; // 两眼中点归一化资产坐标 [0..1, 0..1]
  eyeAxisRad: number;                     // 原画初始眼轴倾角 (rad)
  pivotHeadCcs: readonly [number, number, number]; // 默认 [0, -0.15, -0.82] (IPD)
  pivotNeckCcs: readonly [number, number, number]; // 默认 [0, -1.18, -0.62] (IPD)
  noseTipCcs: readonly [number, number];           // 默认 [0, -0.45 * faceH]
  mouthCenterCcs: readonly [number, number];
  chinBottomCcs: readonly [number, number];
  cheekHalfWidthCcs: number;              // 颧骨处半宽 (IPD)
  jawHalfWidthCcs: number;                // 嘴角/下颌角半宽 (IPD)
  isTopBleed: boolean;                    // 顶边 y<=2px 存在连续发丝像素时 true
  evidenceStatus: SurfaceEvidenceLevel;
  yawMaxSafeDeg: number;                  // 默认 28.0，软饱和转角上限
  pitchUpMaxSafeDeg: number;              // 默认 22.0
  pitchDownMaxSafeDeg: number;            // 默认 24.0
}

export interface CcsSurfaceConfigV1 {
  enabled: boolean;               // 默认 true
  superEllipsePower: number;      // p ∈ [2.2, 2.6]，默认 2.35
  skullDepthRz: number;           // 默认 0.88 IPD
  noseReliefMax: number;          // 默认 0.11 IPD（严格受控微凸防折纸）
  eyeSocketDepth: number;         // 默认 -0.05 IPD
  mouthProtrusion: number;        // 默认 +0.07 IPD
  maxHeightGradient: number;      // 硬红线 max|∇z| <= 0.45
  animeEyeDamping: number;        // k_anime ∈ [0.55, 0.68]，默认 0.62
  farEyeHeightCompress: number;   // η_f ∈ [0.10, 0.22]，默认 0.16
  noseShadowMaxOpacity: number;   // 虚拟法线残差影上限，默认 0.12（G(0)=0）
  topBleedSkirtIpd: number;       // 顶边满画幅外延裙边高度，默认 0.25 IPD
  hairShellOffsets: {
    shadowPatch: number;          // +0.015 IPD
    hairSide: number;             // +0.055 IPD
    hairFront: number;            // +0.095 IPD
    rearHair: number;             // -0.42 IPD
  };
}
```
- **统一 CCS 数学契约（WebGL2 & C++20 逐公式同源，单源常量零漂移）**：
  1. **像素 → CCS（资产期一次归一化，零视口依赖！）**：
     $u_{\text{ccs}} = \frac{(p - c_{\text{eye}}) \cdot \mathbf{e}_x}{\text{IPD}}, \quad v_{\text{ccs}} = \frac{(p - c_{\text{eye}}) \cdot \mathbf{e}_y}{\text{IPD}}$（右手系：$+X$ 向右、$+Y$ 向上、$+Z$ 指向观察者）；
  2. **连续超椭球 + Wendland 紧支撑微浮雕高度场 + 梯度钳制**：
     $z_{\text{base}}(x,y) = R_z \sqrt{\max\!\left(0, 1 - |x / R_x(y)|^p - |(y - y_c)/R_y|^2\right)}$，叠加 Wendland 紧支撑基 $\phi(r) = (1 - r)_+^4(4r + 1)$ 构造鼻梁微凸（`+0.11 IPD`）、眼窝微凹（`-0.05 IPD`）与口周弧面（`+0.07 IPD`），最后执行局部梯度钳制保证 $\max |\nabla z| \le 0.45$；
  3. **$C^\infty$ 软饱和转角与零姿态绝对重合投影**：
     - $\theta_{\text{eff}} = \theta_{\max}\tanh(\theta / \theta_{\max})$、$\phi_{\text{eff}} = \phi_{\max}\tanh(\phi / \phi_{\max})$（永不硬 `clamp()` 撞死平线！）；
     - $P' = R_z(\psi) R_y(\theta_{\text{eff}}) R_x(\phi_{\text{eff}})(P_0 - O_h) + O_h$；
     - 零姿态 $\theta=\phi=\psi=0$ 时采用正交基准 $\Pi_0(P_0) = (P_{0x}, P_{0y})$（绝对 0 偏移保真原画！），转头时叠加连续可控的微弱透视差值 $\Delta_{\text{persp}}(\theta_{\text{eff}}, \phi_{\text{eff}})$（在 $\theta=\phi=0$ 处精确为 `0`！）；
  4. **二次元远侧眼曲面非对称透视（彻底替代硬 `clamp(0.45)`）**：
     - 眼眶各顶点（眼白、虹膜裁切界、上下睫毛、眉毛）直接绑定在同一个 CCS 眼眶非对称曲面上（外眼角深度略低于内眼角），以切向美学阻尼 $k_{\text{anime}} = 0.62$ 旋转投影并同步施加平滑眼高微缩 $g_h = 1 - \eta_f[\max(0, -s_e\sin\theta_{\text{eff}})]^2$，**确保 `0° → 35°` 远眼宽严格平滑递减、绝无 25° 锁死平线、绝不横向硬挤扁！**
  5. **四层空间视口隔离**：
     - `CCS` 内核签名中**彻底禁止出现 `viewportWidth` / `viewportHeight` / `aspect` / `wide`**；
     - 背景层在 Framing 层独立执行 `cover` 策略（连续缩放 `max(W/W0, H/H0) * 1.07`），角色整体执行连续 `contain/cover` 策略，输入鼠标坐标先经 $M_{\text{viewport}}^{-1} M_{\text{scene}}^{-1}$ 逆变换为 CCS 归一化目标再进入运动链！

### 3.2 120Hz 确定性五级主次运动学响应链（`packages/live2d-runtime/src/motion-chain.ts` & C++ `motion_chain.hpp`）
```ts
export interface AttentionIntent {
  targetX: number;       // -1..1（已逆变换到角色规范空间的注意力方向）
  targetY: number;       // -1..1
  pointerInside: boolean;
  cameraActive?: boolean;
}

export interface MotionChainConfigV1 {
  fixedDtSec: number;        // 1 / 120
  dwellSec: number;          // 默认 0.25s（移出画布后视线停留）
  returnSec: number;         // 默认 0.50s（最小跃度平滑归中时长）
  eyeOmega: number;          // 默认 24.0 rad/s
  eyeZeta: number;           // 默认 0.95
  headDeadzoneNorm: number;  // 默认 0.16（约 5.5° 眼头死区，眼先动头后跟）
  headOmegaIn: number;       // 默认 9.5 rad/s
  headOmegaOut: number;      // 默认 6.0 rad/s
  bodyOmega: number;         // 默认 4.2 rad/s
  bodyYawShare: number;      // 默认 0.18
  bodyPitchShare: number;    // 默认 0.12
  bodyRollShare: number;     // 默认 0.10
  idleEnabled: boolean;      // 静态 QA 时可关；交互模式默认 true
  idleSeed: number;          // 固定确定性种子，禁止 Math.random() / Date.now()
  breathHz: number;          // 默认 0.23 Hz (T ≈ 4.35s)
}

export interface MotionChainOutput {
  eyeBallX: number; eyeBallY: number;
  eyeLOpen: number; eyeROpen: number;
  angleX: number; angleY: number; angleZ: number;
  bodyAngleX: number; bodyAngleY: number; bodyAngleZ: number;
  posX: number; posY: number; posZ: number;
  headAccelX: number; headAccelY: number; headAccelZ: number; // 驱动发丝/耳坠真实惯性
  tick: number;
}

export interface DeterministicMotionChain {
  setIntent(intent: AttentionIntent): void; // 硬约束：只改意图，绝不改当前位置与速度！
  step(dtSec: number): MotionChainOutput;   // 内部 120Hz 固定步长累积推进 + 临界阻尼解析解
  snapshot(): MotionChainOutput;
  reset(seed?: number): void;
}
```
- **五次最小跃度移出归中**：$q = \text{clamp}((t - t_{\text{exit}} - T_{\text{dwell}}) / T_{\text{return}}, 0, 1),\; S(q) = 10q^3 - 15q^4 + 6q^5$，$x_t(t) = x_{\text{exit}}(1 - S(q))$；
- **精确临界阻尼解析更新（120Hz 步长，零发散、双端逐比特接近）**：
  $e = x - x_t,\; b = \dot{x} + \omega e,\; x_{n+1} = x_t + (e + b\Delta t)e^{-\omega\Delta t},\; \dot{x}_{n+1} = (\dot{x} - \omega b\Delta t)e^{-\omega\Delta t}$；
- **世界空间视线反解防跑偏**：眼球目标先锁定注意力方向，头追上后自动减去头部已转角占比，确保眼球自然回中不“转过头”。

---

## 4. 约束分级与 6 道反假绿量化标尺（`G0–G4` + 变异攻击）

| 门禁 | 级别 | 测试激励与硬量化标尺 | 专门拦杀的缺陷 |
| :--- | :--- | :--- | :--- |
| **G0 原画零姿态保真** | 硬阻断 | 中性静态 0°（关呼吸/物理/残差影），零姿态投影与原画配准 RMS `<= 0.5 px`，UV 漂移 `=== 0` | 代理曲面污染原画笔触 |
| **G1 五官-脸皮曲面一致性** | 硬阻断 | 静态关动效，Yaw `-30° → +30°` 步进 `2°`，五官相对共享脸皮网格滑动 **`E_slip <= 0.015 IPD`** | 五官各自滑动与换脸感 |
| **G2 远眼 141 步防卡死 & 防折叠** | 硬阻断 | 静态关动效，Yaw `-35° → +35°` 步进 `0.5°`（141 步）：① `15°→35°` 远眼宽度连续平滑下降（`W(25°) - W(35°) > 0.015 * W(0°)`，**彻底封杀 25° 后锁死平线！**）；② 远眼高平滑微缩 `0.85 <= H(30°)/H(0°) <= 0.99`；③ 脸部核心三角 Jacobian `det(J) > 0`（0 翻转）且最大条件数 `κ(J) <= 2.2` | 25° 远眼锁死、横向挤扁、鼻翼自交折叠 |
| **G3 跨画幅绝对不变性** | 硬阻断 | 同一角色空间输入分别跑 **`1280×720`、`1279×720`、`1281×720`、`1024×1024`、`720×1280`**：投影前 CCS 状态逐位一致，归一化屏幕轨迹（除以当前 `IPD_px`）任意两分辨率最大误差 **`< 1e-4 IPD`**，后发与远虹膜移动方向 100% 同号！ | `1280` vs `1279` 差 1px 后发反向反转 |
| **G4 运动学连续性与相位序** | 硬阻断 | ① 输入移出事件发生瞬间不推进时间：**`x(t+) === x(t-)` 且 `v(t+) === v(t-)`**；② 移出后首帧鼻尖高光位移 **`< 0.04 IPD`**（封杀 57px 瞬移！）；③ 阶跃响应 63% 到达时间严格满足 **$\tau_{\text{eye}} < \tau_{\text{head}} < \tau_{\text{body}} < \tau_{\text{hair}}$**；④ 120Hz TS vs C++20 状态最大差 `< 1e-6` | 移出首帧 57px 瞬移与机械同步感 |
| **反作弊变异攻击自测** | 硬阻断 | 主动向单测注入 4 颗假错（1279 反转 / 25° 远眼锁死 / 移出瞬移归零 / 鼻额外横移 5px），断言 `G1/G2/G3/G4` 必须 **4/4 全部报错拦截**！ | 门禁形同虚设假绿放行 |
| **双端同源 & 性能** | 硬阻断 / Advisory | WebGL2 ⊥ RX 6800 XT C++20 12 格单格 RGB MAD `< 1.0/255`，既有 `neckSeamCrackPx===0`、`bodyRollBottomGapPx===0`、`pitchChinStretchRatio ∈ [0.72, 1.18]`、MCP `19/10/10` 全守；单帧耗时 Advisory 目标 `< 2.0 ms` | 双端漂移与性能退化 |

---

## 5. 100% 物理互斥文件归属矩阵与 DAG 依赖序

```mermaid
flowchart LR
  W0["Wave 0 (Master): 冻结 Phase 6 Spec 基线"] --> A["Wave 1 · 01: kw37p6-ccs-surface-dual (high)"]
  W0 --> B["Wave 1 · 02: kw37p6-motion-chain-kernel (high)"]
  A --> M["ctrl-kw37 随到随合 → Tier 0 秒检"]
  B --> M
  M --> C["Wave 2 · 03: kw37p6-studio-antifake-ci (medium)"]
  C --> V["Tier 1 静态裸转头逐角实拍 + G0..G4 + 跨画幅五分辨率 + 变异攻击验收"]
```

| 批次 | 分支名 | 模型与档位（遵循仓规 `AGENTS.md`） | 独占写入白名单（交集严格 = ∅） |
| :-: | :--- | :--- | :--- |
| Wave 1 · 01 | `kw37p6-ccs-surface-dual` | `codex / gpt-6.3-astra / high / default` | `packages/live2d-runtime/src/{ccs-surface.ts,headrig-schema.ts,skull-surface.ts,headrig-deformer.ts,headrig-stage.ts,headrig-export.ts}`, `native/kaiwu-motion-engine/src/{ccs_surface.hpp,headrig_schema.hpp,headrig_schema.cpp,headrig_mesh.hpp,headrig_mesh.cpp,headrig_renderer.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`, `native/kaiwu-motion-engine/tests/engine_tests.cpp`, `tests/v37/EDITORIAL/{ccs-surface-dual.test.ts,skull-headrig-dual.test.ts,headrig-deformer.test.ts}` |
| Wave 1 · 02 | `kw37p6-motion-chain-kernel` | `codex / gpt-6.3-astra / high / default` | `packages/live2d-runtime/src/motion-chain.ts`, `native/kaiwu-motion-engine/src/motion_chain.hpp`, `tests/v37/EDITORIAL/motion-chain.test.ts` |
| Wave 2 · 03 | `kw37p6-studio-antifake-ci` | `codex / gpt-6.3-astra / medium / default` | `packages/live2d-runtime/src/index.ts`, `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`, `scripts/v37/motion/{rig-qa-metrics.mjs,rig-qa-matrix.mjs,nb3-gflow-split.py,auto-rig-headrig.py}`, `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`, `tests/v37/EDITORIAL/rig-qa-matrix.test.ts`, `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md` |

---

## 6. 仓规模型约束与三栏诚实口径
- 严格遵守仓根目录 `AGENTS.md`：本仓内 Spec Flow 管控、施工、重试均选 `codex / gpt-6.3-astra`（管控与 Wave 1 两路核心 `high`、Wave 2 `medium`），双端锁定标准档 `service_tier = "default"`、`fast_mode = false`、`ultrafast_mode = false`；
- 共享缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，临时录屏帧与日志外置 `$env:TEMP\kw37p6-verify\` 并在交卷前清空；
- 最终汇报严格分列 ① 客观实测事实 / ② 视觉与性能提示（Advisory）/ ③ 系统与协议状态。
