# SPEC AGENT 07 · 自动化 Rig QA 视觉量化闭环与开物 Live2D NB3 Skill 沉淀

- **Worker Branch**: `p5-rig-qa-skill`（基准：Wave 1A 合入后的 `kevincc/ctrl-kw37`）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（Playwright + ffmpeg 自动化评测脚本与 SOP 技能文档；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

把 X 帖子核心工作法——**「用自动化多视角渲染矩阵 + 客观几何指标 + 视觉审图驱动 AI 持续迭代打磨 Live2D 绑定」**——沉淀为开物 v3.7 永久可复用的工具与技能资产：
1. `scripts/v37/motion/rig-qa-metrics.mjs`：纯函数几何量化评测器（给定转头/俯仰/中性帧像素与顶点坐标，计算 6 项硬指标并判定 PASS/FAIL）；
2. `scripts/v37/motion/rig-qa-matrix.mjs`：利用本机 **Playwright + 真 Chrome（AMD RX 6800 XT 硬件 WebGL2）+ `ffmpeg`**，一键渲染 5×5（Yaw × Pitch）矩阵拼图、15°/30° 侧脸特写、±23° 抬头低头、眨眼睫毛、AIUEO 六口型对照条与可选左右对比 MP4（`before` vs `after`），输出 `qa-metrics.json`；
3. `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md` & 更新 `skills/kaiwu-workbench/SKILL.md`：把整套「`gflow 0.118.0` 零积分四轮拆件 → SIFT 预乘配准与后发洞硬门禁 → `SkullSurface` + 9 轴 + Physics3 + ARKit52 + FFT 口型 → `rig-qa-matrix` 视觉量化收敛闭环 → 全息闪卡与原生透明桌宠交付」写入开物标准作业规范！

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_VERIFY_GATE.md`
  - 既有：`skills/kaiwu-workbench/SKILL.md`、`scripts/v37/motion/capture-spring.mjs`、`packages/live2d-runtime/src/{skull-surface.ts,headrig-presets.ts}`
- **独占写入白名单（严禁触碰其他文件）**：
  - `scripts/v37/motion/rig-qa-metrics.mjs`
  - `scripts/v37/motion/rig-qa-matrix.mjs`
  - `tests/v37/EDITORIAL/rig-qa-matrix.test.ts`
  - `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md`
  - `skills/kaiwu-workbench/SKILL.md`
- **严禁触碰黑名单**：
  - 严禁修改 `packages/*`、`native/*`、`apps/*`、`rust/*`、`demos/*` 或 `开物v3.7_知识与错题本_种子库.json`。
  - 严禁在 `rig-qa-matrix.mjs` 中污染用户真实 Chrome 配置目录（必须用隔离临时上下文，产物输出至 `--out-dir`）。

---

## 3. 现状与已实核工具锚点

- 根目录直接可用 `playwright-core`（1.65.1），本机 Chrome：`C:\Program Files\Google\Chrome\Application\chrome.exe`（回退 Edge）；
- 本机 `ffmpeg`：`D:\DevCache\bin\ffmpeg.exe`（已在 PATH，支持将帧序列合成 60fps H.264 MP4）；
- 现有技能文件：`skills/kaiwu-workbench/SKILL.md`（105 行）。

---

## 4. 零省略评测指标与 SOP 契约

### 4.1 `rig-qa-metrics.mjs`（6 项客观量化指标 + 红线判据）
导出：
```js
export const RIG_QA_THRESHOLDS = {
  farEyeWidthRatio15: [0.45, 0.72],    // 15° 转头远侧眼相对中性的收缩比（过宽说明只是平面平移）
  nearEyeWidthRatio15: [0.92, 1.15],   // 15° 转头近侧眼宽比
  jawShiftRatio30: [0.18, 0.36],       // 30° 转头下巴尖横向摆幅占脸宽比
  pitchChinStretchRatio: [1.18, 1.50], // +23° 抬头时嘴到下巴垂直距离相对中性的拉长比
  maxEyeLineTiltErrorDeg: 2.0,         // 5×5 网格眼线倾角相对参考曲线平均误差上限
  maxNeckSeamCrackPx: 0,               // 头颈与肩颈接缝处非法透明裂隙像素必须严格为 0
};
export function evaluateRigQaMetrics(samples): {
  passed: boolean;
  metrics: {
    farEyeWidthRatio15: number;
    nearEyeWidthRatio15: number;
    jawShiftRatio30: number;
    pitchChinStretchRatio: number;
    eyeLineTiltErrorDeg: number;
    neckSeamCrackPx: number;
  };
  failures: Array<{ metric: string; actual: number; expected: string; severity: 'error' }>;
  advisories: Array<{ metric: string; message: string }>;
};
```

### 4.2 `rig-qa-matrix.mjs`（Playwright + Chrome WebGL2 + ffmpeg）
- CLI：`node scripts/v37/motion/rig-qa-matrix.mjs [--project <jsonPath> | --preset <bald-studio|silver-frost|cherry-vamp>] --out-dir <dir> [--compare <baselineJson>] [--record-mp4]`
- 启动隔离 Chrome（启用硬件 WebGL2：`--enable-webgl --ignore-gpu-blocklist --no-sandbox`，不写用户 Profile），离线载入开物 WebGL2 渲染页（零外网请求，挂接 `console.error`/`pageerror`/外部网络断言）：
  1. 采集 5×5 姿态网格（`Yaw ∈ {-30,-15,0,+15,+30}` × `Pitch ∈ {-23,-12,0,+12,+23}`）拼合为 `qa-matrix-5x5.png`（带清晰行列角度标尺）；
  2. 采集 11 格特写条（Neutral / Turn -15° / Turn +15° / Pitch +23° / Pitch -23° / Blink / Smile / A / I / U / E / O）输出 `qa-expressions-strip.png`；
  3. 同步提取关键轮廓与眼框包围盒，调用 `evaluateRigQaMetrics` 写出 `qa-metrics.json`；
  4. 当传入 `--compare <baseline>` 且 `--record-mp4` 时，用 `ffmpeg` 合成左右同步输入对比 MP4 `qa-compare.mp4`；
  5. 若出现任意 `console.error`、`pageerror`、外部请求或硬阈值失败，退出非 `0` 并打印精简 3 栏摘要表。

### 4.3 `live2d-nb3-skull-sop.md` & `SKILL.md`
- 编写完整但极度精炼的 6 阶段本地作业 SOP：
  1. **Phase 1（零积分 NB3 拆件 + SIFT QA）**：何时用 `gflow image layers`（0 Veo 积分本机默认）、何时用 Colab See-Through、必过 `sift-register-qa.py` 与 `rear_hair.png` 硬门禁；
  2. **Phase 2（颅面 2.5D + 二次元渲染）**：`SkullSurface` `chinHeight` 标定、9 轴网格、透眉 68%/透睫 28%/刘海投影、避免 `tiltShearY` 斜眼与 `cat_ear` 白耳偏青坑；
  3. **Phase 3（Physics3 可 Seek + ARKit52 隐私面捕 + FFT 口型）**：本地离线 MediaPipe 权重部署规范与防静默降级检查；
  4. **Phase 4（Rig QA 视觉量化迭代闭环）**：运行 `rig-qa-matrix.mjs` → `read_file` 目审 5×5 矩阵与六口型条 → 按 `qa-metrics.json` 偏差调参收敛 → 归档对比证据；
  5. **Phase 5（多端交付）**：离线单文件 HTML、全息/SAR 闪卡与零 Electron 原生 D3D11 透明桌宠；
- 在 `skills/kaiwu-workbench/SKILL.md` 中新增简明入口链接指向 `references/live2d-nb3-skull-sop.md`（不破坏原有章节结构）。

---

## 5. 逐步施工步骤

1. 实现 `scripts/v37/motion/rig-qa-metrics.mjs`。
2. 实现 `scripts/v37/motion/rig-qa-matrix.mjs`。
3. 编写 `skills/kaiwu-workbench/references/live2d-nb3-skull-sop.md` 并增量更新 `skills/kaiwu-workbench/SKILL.md`。
4. 编写 `tests/v37/EDITORIAL/rig-qa-matrix.test.ts`：
   - 正向测试：合理几何样本通过 `evaluateRigQaMetrics().passed === true`；
   - 负测反例 1：平面图层平移样本（`farEyeWidthRatio15 = 0.96`, `jawShiftRatio30 = 0.04`）被硬拦并报告对应指标失败；
   - 负测反例 2：合成头颈裂隙样本（`neckSeamCrackPx = 5`）被硬拦（`passed === false`）；
   - 验证 `rig-qa-matrix.mjs --help` 正常退出 `0` 且 `SKILL.md` 锚点链接指向真实存在的 `live2d-nb3-skull-sop.md`。

---

## 6. 严禁事项（Don'ts）

- 严禁复制 `langcore-live2d-studio` 的版权角色图进入测试或文档。
- 严禁在测试中污染用户真实 Chrome 配置或向仓库内提交大体积 MP4/PNG。
- 严禁修改白名单外任何文件。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
node --check scripts/v37/motion/rig-qa-metrics.mjs
node --check scripts/v37/motion/rig-qa-matrix.mjs
pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 5 文件，向 `ctrl-kw37-p5-w2` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、3 条自检退出码与单测数、风险提示（无则 `None`）。
