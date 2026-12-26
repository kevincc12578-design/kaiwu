# 施工单 02：120Hz 确定性五级主次运动学响应链双端内核（`kw37p6-motion-chain-kernel`）

## 1. 唯一目标与模型约束
- 新建零外部依赖、双端 1:1 逐公式同源的 **120Hz 确定性五级主次运动学响应链内核**（TS `motion-chain.ts` & C++20 `motion_chain.hpp`），彻底分离「输入意图」与「物理姿态状态」：
  1. 彻底消灭鼠标移出画布首帧 57px 瞬移（事件发生瞬间状态与速度跳变严格 **`=== 0`**，移出后先停留 `0.25s` 再经 `0.50s` 五次最小跃度平滑归中！）；
  2. 实现商业级「**眼球先扫视 → 眼头死区后头平滑跟上 → 颈肩躯干低频滞后 → 3D 锚点真实加速度驱动发丝与耳坠**」的自然主次相位序（$\tau_{\text{eye}} < \tau_{\text{head}} < \tau_{\text{body}} < \tau_{\text{hair}}$）；
  3. 全程 120Hz 固定步长解析临界阻尼积分 + 确定性种子微呼吸/非对称自然眨眼（严禁 `Math.random()` 或系统时钟），支持离线导出逐帧可重放！
- **执行配置**：`codex / gpt-6.3-astra / high / default`（严禁加速）。

## 2. 独占写入白名单（100% 物理互斥）
- `packages/live2d-runtime/src/motion-chain.ts`（新建）
- `native/kaiwu-motion-engine/src/motion_chain.hpp`（新建）
- `tests/v37/EDITORIAL/motion-chain.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/src/{index.ts,physics-spring.ts,headrig-*.ts,skull-surface.ts}`、`native/kaiwu-motion-engine/src/{physics_spring.hpp,headrig_*.*}`、`apps/**`、`scripts/**`、冻结目录。

## 3. 零省略实现规格（TS & C++20 1:1 同源）

### A. 精确临界阻尼解析步进器（`stepCriticallyDamped` & `stepUnderDamped`）
- 临界阻尼（$\zeta = 1$，用于头部、颈肩、身体）：
  ```ts
  // 步长 dt = 1/120 s 内目标 xt 恒定时的精确解析解，无超调、跨帧率绝对稳定：
  const e = x - xt;
  const b = v + omega * e;
  const decay = Math.exp(-omega * dt);
  xNext = xt + (e + b * dt) * decay;
  vNext = (v - omega * b * dt) * decay;
  ```
- 轻微欠阻尼（$\zeta = 0.95$，用于眼球快速扫视锁定）：采用二阶解析齐次通解 $e^{-\zeta\omega\Delta t}(A\cos\omega_d\Delta t + B\sin\omega_d\Delta t)$（其中 $\omega_d = \omega\sqrt{1 - \zeta^2}$），严禁使用不稳定显式 Euler！

### B. 输入意图与移出画布平滑归中（彻底封杀 57px 瞬移！）
- `setIntent(intent: AttentionIntent)` **只更新内部意图记录**（`pointerInside`、`rawTargetX/Y`、记录离开瞬间 `exitTargetX/Y` 与计时器归零），**绝不改动当前状态 `eye/head/body` 的位置与速度！**
- 当 `pointerInside === false`（且无激活摄像头）：
  - 停留期 `elapsed <= dwellSec`（`0.25s`）：意图保持在离开前的 `exitTarget`（模拟视线短暂停留）；
  - 归中期 `dwellSec < elapsed <= dwellSec + returnSec`（`0.50s`）：
    $q = (elapsed - dwellSec) / returnSec,\; S(q) = 10q^3 - 15q^4 + 6q^5$，目标平滑衰减为 `exitTarget * (1 - S(q))`；
  - 超过后目标稳定为 `(0, 0)`，实际头部与眼睛继续按临界阻尼丝滑收尾，且再次移入画布时从当前实际速度无缝衔接！

### C. 五级主次运动链与世界空间视线反解
1. **注意力目标（`worldAimX/Y`）** → 直接驱动 **眼球扫视目标**（快，$\omega = 24.0, \zeta = 0.95$）；
2. **眼头联动死区（`headDeadzoneNorm = 0.16`）**：
   - 计算当前注意力相对当前头向的差值 $\Delta = \text{aim} - \text{head}$；仅当 $|\Delta| > d_{\text{dead}}$ 或持续偏离时，头目标按 `sign(aim) * max(0, |aim| - d_dead * 0.35)` 平滑拉动（小幅看屏幕时眼睛先轻转，大幅转看时头随后平稳跟上！）；
   - **非对称时间常数**：转向外侧（远离中性）用 $\omega_{\text{in}} = 9.5$，回正归中用更柔和的 $\omega_{\text{out}} = 6.0$；
   - **世界空间视线反解**：实际输出给渲染器的局部眼球角为 `eyeBallX = clamp(eyeWorldX - 0.68 * headAngleX, -1, 1)`、`eyeBallY = clamp(eyeWorldY - 0.62 * headAngleY, -1, 1)`，彻底解决“头转到位了眼珠却跑偏翻白眼”！
3. **颈肩与身体低频滞后（$\omega = 4.2, \zeta = 1.0$）**：
   - 由当前头部状态 `headAngleX/Y/Z` 驱动，平滑吸收 `18% Yaw / 12% Pitch / 10% Roll` 与对应微幅重心偏移 `posX/Y/Z`；
4. **3D 锚点真实加速度输出**：
   - 在每步 `1/120 s` 计算头向二阶导数 `headAccelX/Y/Z`（平滑限幅防奇异尖峰），直接作为发丝与耳坠二阶物理的外力激励，确保自然相位序 **$\tau_{\text{eye}} < \tau_{\text{head}} < \tau_{\text{body}} < \tau_{\text{hair}}$**！
5. **确定性待机生命层（`idleEnabled` 可开关）**：
   - 使用轻量确定性 xorshift32 PRNG（由 `idleSeed` 初始化，严禁 `Math.random()` 与系统时间！）：
     - 周期 `4.35s` 的双频柔和呼吸主要作用于胸腔/颈肩 `bodyAngleY / posY`（极微幅 `0.025`），绝不周期性放缩人脸；
     - 对数正态间隔（`2.6–5.8s`）的**非对称自然眨眼**（闭眼 `65ms` 快压、睁眼 `145ms` 柔起）；
     - 极轻微微扫视（振幅 `0.02–0.05`）防止静止时死鱼眼！

### D. 双端同源测试（`tests/v37/EDITORIAL/motion-chain.test.ts`）
- **G4 事件不变量硬测**：连续追踪到 `targetX = 0.9` 后突然调用 `setIntent({ targetX: 0, targetY: 0, pointerInside: false })`，在不推进时间的瞬间断言 `snapshot()` 的位置与速度变化严格 **`=== 0`**；推进 1 帧（`1/60 s`）后头部单帧变化 **`< 0.02`**（彻底封杀 57px 瞬移！），推进 `0.25s` 停留后在 `1.2s` 内丝滑回正！
- **五级相位序硬测**：注入阶跃目标 `0 → 0.85`，实测 63% 响应时间严格满足 **`τ_eye < τ_head < τ_body < τ_hair`**！
- **确定性与帧率无关测**：相同输入事件分别按 `30fps / 60fps / 144fps` 步进 3 秒，终止状态差 `< 1e-5`；同种子两次独立运行逐比特相等！
- **C++20 `motion_chain.hpp` 编译与数值对拍**（可用轻量语法检查或单测验证核心解析方程 1:1 一致，Wave 2 合入后在 `engine_tests.cpp` 完整联跑）。

## 4. 极轻自检（≤ 30 秒）
1. `pnpm --filter @kaiwu/live2d-runtime typecheck; pnpm exec vitest run tests/v37/EDITORIAL/motion-chain.test.ts`
