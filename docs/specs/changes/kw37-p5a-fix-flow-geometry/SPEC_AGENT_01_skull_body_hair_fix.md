# 施工单 01：双端同源颅面仰俯修正 × 身体底边零黑角 × 光滑覆眉刘海（`kw37p5a1-skull-body-hair-fix`）

## 1. 唯一目标与模型约束
- 彻底根治 `SM-ERR-09` 与 `SM-ERR-10`（WebGL2 + C++20 D3D11 **1:1 逐公式同源，50 姿态 RGB MAD 保持 < 0.5/255**！）：
  1. 根治仰头 `+23°/+30°` 鞋拔子下巴与厚涂锥子马脸；
  2. 根治歪头 `±22°` 身体随头斜转切出画布底边黑角；
  3. 永久清除侧转 `±30°` 脸外刺眼粉红 `headBackRim` 月牙肉边；
  4. 彻底重写 `silver-frost` / `cherry-vamp` 程序化刘海（告别楼梯瓦片锯齿与硬纸板侧条，刘海自然垂落覆眉使透刘海真正生效）；
  5. 优化 `layeredPack` 贴图闭眼与唇线过渡柔和度。
- **执行配置**：`codex / gpt-6.3-astra / high / default`（严禁加速）。

## 2. 独占写入白名单（严禁越界）
- `packages/live2d-runtime/src/{skull-surface.ts,headrig-deformer.ts,headrig-stage.ts,headrig-export.ts}`
- `native/kaiwu-motion-engine/src/{headrig_mesh.cpp,headrig_mesh.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`
- `native/kaiwu-motion-engine/tests/engine_tests.cpp`
- `tests/v37/EDITORIAL/{skull-headrig-dual.test.ts,headrig-deformer.test.ts}`
- **严禁触碰**：`physics-spring.ts`、`physics_spring.hpp`、`scripts/**`、`rust/**`、`apps/**`、冻结目录。

## 3. 零省略修复规格（TS 与 C++ 逐公式对齐！）

### A. 根治仰头鞋拔子下巴 & 锥子马脸（`skull-surface.ts`、`headrig-deformer.ts`、`headrig_mesh.cpp`）
- **原病灶**：旧版仰头 `+30°`（`lift = +1.0`）时，眼 `cy = 30 - 76*lift`、嘴 `my = 151 - 76*lift` 猛升 `-76px`，但下颌 `section(1).dy = -12*lift + pitch*15` 只升了 `-9.7px`；贴图模式 L151 中脸还额外 `-67*middle*lift` 而 `v=1` 下巴钉死，导致 `pitchChinStretchRatio = 1.638`！
- **双端统一正确 3D 球面仰俯投影**：
  1. 球面仰俯纵移：仰头（`lift > 0`）时，整个颅面从额顶到下颌协同向上旋转抬升——额顶微微后倾略降或微收，**眼部上移量控制在 `-44 * lift`**、**鼻子上移 `-48 * lift`**、**嘴部上移 `-50 * lift`**，同时 **下颌底缘（`v=1`）协同上抬 `-56 * lift`（且仰头下颌弧度略圆润、下庭相对正脸略微透视压缩 `0.94..1.02` 而绝不拉长！）**；低头（`lift < 0`）时，额顶略前压、五官与下颌同步下沉（下颌略收尖立体俯视、颈影紧凑）；
  2. 贴图模式 `faceBase`（`headrig-deformer.ts` L147–152 & `headrig_mesh.cpp` 镜像）：删除 `-middle * lift * (lift > 0 ? 67 : 19)` 这种把中脸拽飞而钉死下巴的错误公式！让 `faceBase` 的 15 行网格严格跟随统一的 `section(v)` 球面投影（下颌底缘同步上抬，下庭不拉长变形！），眼/眉/嘴贴图位置与 `faceBase` 同步协同运动；
  3. **硬指标自证**：在程序预设（`silver-frost`、`bald-studio`）和 `layeredPack` 下，**`0.78 <= pitchChinStretchRatio <= 1.15`** 且 **`at(0,+23°).depth / at(0,0°).depth <= 1.05`**，同时保持 `0.45 <= farEyeWidthRatio <= 0.72`、`eyeLineTiltErrorDeg < 1.5°`、`neckSeamCrackPx === 0`！

### B. 根治歪头 `±22°` 身体底边斜切露黑角（世界坐标解耦！）
- **原病灶**：`headrig-deformer.ts` L438–440（及 C++ 镜像）把所有图元（包括 `background` 与 `body`！）统一再绕头心旋转 `roll = 22°`，且 `shoulder()` 又叠了 `bodyAngleZ`，导致穿衣身体底边直接翘起切出底部斜黑角！
- **双端统一修复**：
  1. **给图元/绘制流程区分「身体世界空间」与「头部旋转空间」**：
     - `background`、`body`（及程序化 `collar`/`collarInset`/`brooch`）绝不施加头部 `roll` 刚性旋转！
     - `body` 的贴图网格从上到下按 `attach = smooth((collar - b) / max(1, collar - top))` 分段：仅衣领以上的颈部顶端跟随头部旋转后的下颌基底无缝贴合（保证 `neckSeamCrackPx === 0`），衣领与肩膀保持世界水平仅做极柔和微幅 6DoF 位移，**且 `body` 底部边缘（`v >= 0.75`）与 `background` 垂直/水平锚死在画布底边与左右边（可向下加 `4px` 溢出缓冲防止浮点舍入缝），确保歪头 `±22°`（`angleZ = ±1`）时画布底边露黑角像素严格 `=== 0 px`！**
  2. 头部、颈部衔接、五官、耳朵、耳坠（含重力反向摆）、头发、头饰正常绕头心（或颈枢轴）做 `roll` 旋转。

### C. 清除粉红月牙外边 `headBackRim`
- 彻底废弃旧版在 `contour` 之外往反方向强拉 `backRimMaxWidthPx = 28px` 的腮红粉色（`r.blushHex`）月牙条！
- 保留字段兼容性（`cfg.backRimMaxWidthPx` 不删字段、不破旧 JSON schema），但极侧转不再画出外凸粉红月牙：改为在脸部轮廓内部贴边加一层极柔和的侧颜肤影立体过渡（`clipMaskId: 'face'`），让光头与有发角色极侧转 `±30°/±35°` 轮廓彻底清爽干净！

### D. 重写光滑自然覆眉程序刘海（废除楼梯瓦片锯齿！）
- **原病灶**：`headrig-deformer.ts` L409–426 用 `py = -256 + abs(i)*13` 错落矩形条画出楼梯锯齿额头与直角木板侧发，且垂长太短够不到眉毛。
- **双端统一重写（TS & C++ 镜像！）**：
  1. **统一光滑发冠（`hairCap`）**：一个连续平滑的高分段（48 段）饱满二次元弧面发冠覆盖头顶，从头顶顺滑过渡到前额，绝无阶梯接缝与台阶切线；
  2. **自然垂落覆眉曲线刘海片（`bangs` 5–7 缕柔和渐尖三角弧片，顶部全部无缝藏入统一光滑发冠弧线内，绝不错落露平头台阶！）**：
     - 每一缕刘海从光滑头顶分缝弧线自然向下弯曲垂落至 **眉毛下缘至上眼睑上缘之间**（真实覆盖眉毛高度区间，确保 `bangsOverlapBrowRatio >= 0.25`！）；
     - 柔顺弧线发梢随 `angleX` 立体绕额、随 `sway` 轻柔摆动；
     - 在光滑刘海下方叠 `22%` 柔和额头刘海投影，在光滑刘海之上叠 `68%` 透眉与 `28%` 透上睫毛——这次是真的“透刘海”！
  3. **柔和内扣抱脸侧发（`sideLockL/R`）**：采用优雅的二次曲线内扣包脸轮廓（宽→收尖微内卷），随转头立体绕转，彻底告别两块笔直的梯形灰蓝木板条！
  4. **天使光环高光带（`hairSheen`）**：贴合光滑发冠的柔和月牙高光，不再压在锯齿台阶上。

### E. 改善 `layeredPack` 贴图闭眼与唇线柔和度
- 当 `layeredPack` 存在且**缺少独立 `eyeUpperLash`**（如合并眼片过渡场景）时，闭眼不再突然弹出死黑生硬单线，改为带柔和羽化与眼睑阴影过渡的渐细柔和弧线；
- 当 `layeredPack` 存在且未提供独立 `mouth` 贴图变形时，收细闭口线粗细（`1.35px` 柔和羽化、自动贴合吸色唇色并随 `open=0` 适度降饱和度融合肤色），不再像 Windows 画图硬画的一根粗黑线！

## 4. 极轻自检（≤ 45 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/skull-headrig-dual.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts`
2. `powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1; native/kaiwu-motion-engine/bin/engine_tests.exe`
   （`engine_tests.cpp` 新增硬断言：`0.72 <= pitchChinStretchRatio <= 1.18`、`upChinRatio <= 1.06`、歪头 `22°` `body` 底边 0 黑角、双端 50 姿态对齐！）
