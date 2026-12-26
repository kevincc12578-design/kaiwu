# 施工单 03：工坊主次运动链接驳 × NB3 自动锚点提取 × 6 道反假绿防换脸 CI 与静态裸审实拍（`kw37p6-studio-antifake-ci`）

## 1. 唯一目标与模型约束
- 在 Wave 1 两路合入后完成全链路合龙：
  1. 导出 `ccs-surface` 与 `motion-chain`，将离线工坊 `HeadRigCanvas.tsx` 的 1:1 瞬时指针绑定升级为 **120Hz 五级主次运动学响应链**（鼠标移出画布平滑停留归中、眼先动头跟上、零 57px 瞬移！）；
  2. 升级 `nb3-gflow-split.py` 自动从 16 层 Alpha 矩提取最小完备解剖锚点 `ccsAnchors`（含 `ipdPx`、`eyeMidAsset`、`eyeAxisRad`、`chinBottomCcs`、`isTopBleed`、`evidenceStatus`）写入 `manifest.json` 与 `headrig-project.json`；
  3. 落地 **`G0–G4` 反假绿防换脸量化门禁 + 4 项反作弊变异攻击自测**（`rig-qa-metrics.mjs` & `rig-qa-matrix.mjs` & `rig-qa-matrix.test.ts`）；
  4. 产出 **静态裸转头逐角度 2× 对照图 `p6_static_yaw_sweep_2x.png`**（先关掉全部动效验纯静态不换脸！）、**五分辨率跨画幅对比图 `p6_cross_aspect_compare.png`**、刷新单文件离线 HTML 与 `live2d-nb3-skull-sop.md`！
- **执行配置**：`codex / gpt-6.3-astra / medium / default`（严禁加速）。

## 2. 独占写入白名单（100% 物理互斥）
- `packages/live2d-runtime/src/index.ts`（追加导出 `ccs-surface`、`motion-chain`）
- `apps/workbench/src/v37/editorial/{HeadRigCanvas.tsx,HeadRigToolbar.tsx,EditorialStudio.tsx,editorial.css}`
- `scripts/v37/motion/{rig-qa-metrics.mjs,rig-qa-matrix.mjs,nb3-gflow-split.py,auto-rig-headrig.py}`
- `scripts/v37/{boundaries/check.mjs,build-standalone-editorial-html.mjs,render-editorial-gallery.mjs}`
- `tests/v37/EDITORIAL/rig-qa-matrix.test.ts`
- `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md`
- **严禁触碰**：`packages/live2d-runtime/src/{physics-spring.ts,ccs-surface.ts,motion-chain.ts,headrig-*.ts}`、`native/**`、`rust/**`、`开物v3.7_知识与错题本_种子库.json`、冻结目录与宿主 `~/.gemini`/`~/.codex`。

## 3. 零省略实现规格

### A. 工坊 `HeadRigCanvas.tsx` 接入 120Hz 五级主次运动链（彻底消除 57px 瞬移！）
1. 在 `HeadRigCanvas.tsx` 中实例化 `createDeterministicMotionChain()`：
   - 鼠标在舞台移动时，先经连续 `Framing` 逆变换转为 `[-1, 1]` 角色空间目标，调用 `chain.setIntent({ targetX, targetY, pointerInside: true })`；
   - `onPointerLeave` 时调用 `chain.setIntent({ targetX: 0, targetY: 0, pointerInside: false })`——**严禁直接把姿态覆盖回 `manual.current`！**
   - `tick()` 中由 `chain.step(dt)` 输出平滑的 `eyeBallX/Y`、`angleX/Y/Z`、`bodyAngleX/Y/Z`、`posX/Y/Z`、`eyeLOpen/ROpen` 与 `headAccelX/Y/Z`，再送入 `Physics3` / 摆锤与 `renderFrame`！
   - 当用户手动拖动右侧滑块或点击表情/AIUEO 按钮时，以滑块目标输入给运动链（或静态 QA 模式下直接通过 `rigQA(p, animate)` 切入零动效静态评估态，保证 `G0–G3` 静态裸转头验收纯粹无干扰！）；
   - 新增 `?rigQA=1` 暴露句柄 `stepMotionIntent(intent, dt)`，供 `rig-qa-matrix.mjs` 在真 Chrome 中直接运行 **`G4` 鼠标移出瞬间零跳变 & 单帧鼻尖高光位移 `< 0.04 IPD` & 相位序**真机验证！
2. `HeadRigToolbar.tsx` 保持清爽克制，新增 1 枚轻量开关 `主次阻尼追踪`（默认开启，可切换静态姿态精调）与状态提示（显示 `CCS 统一曲面`）。

### B. `nb3-gflow-split.py` 自动提取 `ccsAnchors`（陌生原画零手工调参）
- 在 `write_pack()` 中基于 16 张已对齐 Alpha 掩码的确定性几何矩（L0/L1 零额外模型依赖！）自动计算并写入 `manifest.json` 的 `ccsAnchors`（符合 `CcsAnchorsV1`）：
  - `ipdPx`、`eyeMidAsset`、`eyeAxisRad`（由 `eyeIrisL/R` 质心）；
  - `mouthCenterCcs`、`chinBottomCcs`、`cheekHalfWidthCcs`、`jawHalfWidthCcs`（由 `faceBase` Alpha 轮廓断面）；
  - `pivotNeckCcs`（由 `body ∩ faceBase` 交界中心）；
  - `isTopBleed`（检测 `rearHair` 或 `hairFront` 在顶边 `y <= 2` 存在连续 Alpha 像素）；
  - `evidenceStatus`（`rearHair.passed` 且核心锚点全检出标 `VERIFIED`，否则标 `LIMITED` / `REJECTED`）；
- 同步写进 `headrig-project.json` 的 `ccsAnchors` 字段（同时刷新 `assets/v37/editorial/headrig-cyber/manifest.json` 与 `headrig-project.json` 加入 `ccsAnchors`，严禁重跑在线 `gflow`！）。

### C. 6 道反假绿「防换脸」CI 硬门禁 + 变异攻击测试（`rig-qa-metrics.mjs` & `rig-qa-matrix.mjs`）
1. **`rig-qa-metrics.mjs`** 升级实现全部硬闸并导出纯逻辑函数供 Vitest 与 CLI 共用：
   - **`G0`（零姿态保真）**：中性 0° 锚点重投影最大偏差 `<= 0.5 px`、UV 漂移 `=== 0`；
   - **`G1`（五官-脸皮曲面滑动）**：`-30°..+30°` 每 `2°` 比较眼/鼻/嘴实际渲染投影与共享脸皮曲面重心预测位置，硬闸 **`maxSlipIpd <= 0.015`**；
   - **`G2`（141 步远眼连续不卡死 & 防折叠）**：`-35°..+35°` 每 `0.5°` 采样远眼宽 $W(\psi)$ 与高 $H(\psi)$：
     - 断言 `15° → 35°` 远眼宽持续平滑下降且 `W(25°) - W(35°) > 0.015 * W(0°)`（封杀 25° 卡死平线！）；
     - 断言二阶差分平滑有界、远眼高平滑微缩 `0.85 <= H(30°)/H(0°) <= 0.99`；
     - 断言脸部核心网格三角形 Jacobian 无翻转（`minDetJ > 0`）且最大条件数 **`maxKappa <= 2.2`**！
   - **`G3`（跨画幅五分辨率不变量）**：同一输入在 **`1280×720`、`1279×720`、`1281×720`、`1024×1024`、`720×1280`** 跑 35° 转头，以各分辨率实测 `IPD_px` 归一化所有追踪锚点（含后发中心与远侧虹膜宽），硬闸 **`maxAspectDiffIpd < 1e-4`** 且后发位移方向 100% 同号！
   - **`G4`（时间连续性与五级相位序）**：① 鼠标移出瞬间不推进时间状态差 **`=== 0`**；② 移出后首帧鼻尖高光位移 **`< 0.04 IPD`**；③ 阶跃响应 63% 时间严格满足 **$\tau_{\text{eye}} < \tau_{\text{head}} < \tau_{\text{body}} < \tau_{\text{hair}}$**！
   - **4 项反作弊变异攻击函数**（`mutationSuite()`）：主动注入 ① 1279px 后发反向、② 远眼 25° 锁死平线、③ 移出瞬间归零、④ 鼻子额外横移 5px，断言 `G1/G2/G3/G4` **4/4 全部判 `passed: false` 拦截**！
2. **`rig-qa-matrix.mjs` & `render-editorial-gallery.mjs`**：
   - 新增 `--phase6` 专项输出至 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-SurfaceNPR-P6\`：
     1. **`p6_static_yaw_sweep_2x.png`**：**关掉全部动效的静态裸转头 2× 逐角度特写对照**（`0° / +10° / +15° / +20° / +25° / +30° / +35°` 7 格横排，一眼直审有没有换脸、有没有远眼卡死与糊鼻！）；
     2. **`p6_cross_aspect_compare.png`**：`1280×720` vs `1279×720` vs `1024×1024` vs `720×1280` 同动作 35° 转头实拍四格对照；
     3. **`p6_antifake_report.json`**：完整记录 `G0–G4` 实测数值、141 步远眼曲线、五分辨率误差表、移出画布前 10 帧鼻尖位移曲线与 4 项变异攻击全拦证据；
     4. 刷新 `cyber-rain-live2d` 的 `qa-closeup-2x.png`、`p6_cyber_web_audit.png` vs `p6_cyber_cpp_audit.png`（双端 12 格）、`p6_cyber_5chapter_60fps.mp4`（60fps 含移出平滑归中 + 五级主次响应链演出！）及汇总 `index.html`！
3. 同步更新 `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md` 写入 Phase 6 的 CCS 四层空间、静态裸转头先审铁律与 `G0–G4` + 变异攻击门禁规范。

## 4. 极轻自检（≤ 45 秒）
1. `pnpm --filter @kaiwu/workbench typecheck; pnpm --filter @kaiwu/workbench build; node scripts/v37/boundaries/check.mjs`
2. `pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts`
