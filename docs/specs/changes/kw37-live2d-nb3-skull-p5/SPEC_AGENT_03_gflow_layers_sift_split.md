# SPEC AGENT 03 · 本机 gflow 0.118.0 零积分四轮 NB3 拆件 + SIFT 配准与遮挡门禁

- **Worker Branch**: `p5-gflow-nb3-split`（基准：`kevincc/ctrl-kw37 @ dda61a69`）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（清晰 Python 图像管线与 CLI 适配；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

充分盘活本机 **`gflow 0.118.0`**（零积分 `gflow image layers` Nano Banana 3 Image Extract + `nano3` 模型）与已装 **`cv2 5.1.0` + `numpy 2.5.5` + `PIL 12.3.0`**，构建无需独立 `GEMINI_API_KEY`、无需等待 Colab GPU 的本机四轮 Live2D 自动拆件与质量门禁管线：
1. `scripts/v37/motion/nb3-gflow-split.py`：4 轮拆件编排（`p1_body` → 并发 `p2_face` & `p3_hair` → 遮挡洞硬检 → `p4_eyes` + 左右中线自动切分 `_R/_L` + 长鬓发拼接 + SHA-256 缓存 + `--dry-run` / `--gflow-stub`）；
2. `scripts/v37/motion/sift-register-qa.py`：独立可离线复用的 OpenCV SIFT（6000 点 + Lowe 0.75 + RANSAC `estimateAffinePartial2D`）**预乘 float32 RGBA 配准**（杜绝模型缩放偏移与黑边）+ `check_rear_hair`（腐蚀 5% `face_base` 核区检测后发透明洞、必要时自动用 P3 暗影补片垫底、仍缺洞则硬阻断返回 `REAR_HAIR_GAP_BLOCKED`）+ 4 格偏转质检卡 `rear_hair.png` + `compare.jpg` + `contact.jpg` + `restack_diff_character` 计算；
3. `scripts/v37/motion/prompts/p1_body.txt` ~ `p4_eyes.txt`：4 轮高成功、无安全词误触（严禁出现 `girl`/`skull` 等触发词）的标准补全重绘提示词；
4. 升级既有 `auto-rig-scene.py` 与 `auto-rig-headrig.py`：新增 `gflow-nano3`（`--model nano3`）支持并将其作为首选默认（规避将于 `2026-12-22` 退役的 `nano-pro`），同时保持原有 `--provider auto|gflow-nano-pro|offline-local` 向后兼容。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - 既有脚本：`scripts/v37/motion/{auto-rig-scene.py,auto-rig-headrig.py}`、`scripts/v37/assets/restore-part-pixels.py`
- **独占写入白名单（严禁触碰其他文件）**：
  - `scripts/v37/motion/nb3-gflow-split.py`
  - `scripts/v37/motion/sift-register-qa.py`
  - `scripts/v37/motion/prompts/p1_body.txt`
  - `scripts/v37/motion/prompts/p2_face.txt`
  - `scripts/v37/motion/prompts/p3_hair.txt`
  - `scripts/v37/motion/prompts/p4_eyes.txt`
  - `scripts/v37/motion/auto-rig-scene.py`
  - `scripts/v37/motion/auto-rig-headrig.py`
  - `tests/v37/EDITORIAL/nb3-gflow-split.test.ts`
- **严禁触碰黑名单**：
  - 严禁使用 `import scipy`（已实核本机未安装 `scipy`！仅用标准库 + `cv2 5.1.0` + `numpy 2.5.5` + `PIL 12.3.0`）；
  - 严禁修改 `packages/`、`apps/`、`native/`、`rust/` 或任何 `demos/` 文件。

---

## 3. 现状与已实核命令锚点

- 已实核 `gflow 0.118.0` 精确拆层命令（`0 Veo credits`，要求付费 Google AI 计划）：
  ```text
  gflow image layers <SOURCE_PNG> --prompt "<PROMPT>" --out-dir <RAW_DIR> [--project <PROJECT_ID>] --json
  ```
  环境变量强制 `GFLOW_CLI_UPDATE_CHECK=0`、`PYTHONUTF8=1`，必须使用 `subprocess.run([...], shell=False)` 数组参数。
- 已实核 `gflow 0.118.0` 生图命令：
  ```text
  gflow image i2i <PROMPT> --ref <REF_PNG> --model nano3 --aspect <2:3|3:4|16:9|1:1> --thinking-level high --out <DIR> --json
  ```
- 已实核本机 Python 3.13 包：`cv2 5.1.0`、`numpy 2.5.5`、`PIL 12.3.0`。

---

## 4. 零省略管线契约与假 API 熔断条款

1. **`sift-register-qa.py`（纯离线可独立运行）**：
   - CLI：`python scripts/v37/motion/sift-register-qa.py --rear-hair <path> --face <path> --out-dir <dir> [--p3-patch <path>] [--json]`
   - 导出核心函数（供 `nb3-gflow-split.py` 直接 import）：
     - `register_layer_sift(src_rgba: np.ndarray, ref_rgba: np.ndarray, fallback_matrix=None) -> tuple[np.ndarray, dict]`：
       - OpenCV `cv2.SIFT_create(nfeatures=6000)` + BFMatcher knn(k=2) + Lowe `0.75` + `cv2.estimateAffinePartial2D(..., method=cv2.RANSAC, ransacReprojThreshold=3.0)`；
       - 在 **预乘 float32 RGBA（`rgb * alpha`）** 空间执行 `cv2.warpAffine(..., flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0,0,0,0))`，再安全反预乘（`alpha > 1e-4`），彻底消除透明边缘黑边！
       - 特征点不足（`inliers < 8`）时使用 `fallback_matrix`（Layer 0 同轮矩阵）并记录 `fallbackUsed: true` / 若无回退记录 `SIFT_LOW_INLIERS` 警告。
     - `inspect_and_patch_rear_hair(rear_hair_rgba, face_rgba, p3_patch_rgba=None, qa_dir=None) -> dict`：
       - 对 `face_rgba` 有效 alpha 区域执行 5% 脸宽核腐蚀得到内部核心区，统计 `rear_hair_rgba` 中 `alpha < 128` 的破洞像素数 `missingPixels`；
       - 若 `missingPixels > 0` 且提供了 `p3_patch_rgba`，将 `p3_patch_rgba` 裁剪至脸框 + 20% 边距自动垫底合成到 `rear_hair_rgba` 下方并重算 `missingPixels`；
       - 生成 4 格视检图 `rear_hair.png`（纯后发 / 脸左移 10% / 脸居中 / 脸右移 10%）与下颌亮度差 `lumaDelta`；
       - 最终 `missingPixels > 0` 时返回 `passed: false, errorCode: 'REAR_HAIR_GAP_BLOCKED'`。
     - `split_left_right_by_eye_center(rgba: np.ndarray) -> tuple[np.ndarray, np.ndarray]`：在画幅水平中线 ±20% 窗口内寻找 `alpha >= 16` 像素最少的列切分为 `_R`（画面左）与 `_L`（画面右），整侧最大 alpha `< 16` 时标记为空并跳过输出。
     - `render_qa_sheets(original_rgba, stacked_parts, out_dir) -> dict`：输出 `compare.jpg`（左原图 / 右叠回图）、`contact.jpg`（洋红 `#FF00FF` 底色网格总览）并计算角色区平均绝对色差 `restackDiffCharacter`。
2. **`nb3-gflow-split.py`（4 轮零积分拆件总控）**：
   - 支持 `--dry-run`（校验输入图与提示词、输出 4 轮计划 JSON，零调用 `gflow`）、`--gflow-stub <py_or_mjs_script>`（测试隔离桩，严禁在单测中真调外部网络）；
   - 按 `SHA-256(model + prompt + crop_png)` 在 `<out_dir>/raw/<pass>/<hash>/` 做原子文件缓存（先写 `.tmp` 再 `os.replace`）；
   - 严格顺序：P1（全图 pad → 6 层）→ 并发执行 P2（P1 头框 1536px 裁切 → 5 层）& P3（同框 → 5 层含脸后暗影补片）→ 强制执行 `inspect_and_patch_rear_hair`（未传 `--no-rear-hair` 且失败时立即返回非 0 退出码与 `REAR_HAIR_GAP_BLOCKED` JSON）→ P4（P2 眼框 1536px 裁切 → 6 层 + `_R/_L` 切分）+ 长鬓发用 P1 头层框外区域拼接延续（3% 羽化重叠）；
   - 输出标准 `parts/00_background.png` … `15_headwear.png` 与 `manifest.json`（`schemaVersion: "3.7.6-nb3-pack"`）。
3. **升级 `auto-rig-scene.py` 与 `auto-rig-headrig.py`**：
   - 增加 `--provider gflow-nano3` 支持（调用 `gflow image gen --model nano3`），`--provider auto` 优先选 `nano3` 并兼容保留 `gflow-nano-pro` 与 `offline-local`。
- **假 API 熔断条款**：若 `auto-rig-scene.py` 或 `auto-rig-headrig.py` 的 CLI 参数签名被既有测试强绑定，务必保持 100% 向后兼容；遇冲突立即 `ask` 总控。

---

## 5. 逐步施工步骤

1. 编写 4 份干净重绘补全提示词 `scripts/v37/motion/prompts/p{1_body,2_face,3_hair,4_eyes}.txt`。
2. 编写 `scripts/v37/motion/sift-register-qa.py`（SIFT 预乘 RGBA 配准、`inspect_and_patch_rear_hair`、`split_left_right_by_eye_center`、`render_qa_sheets`）。
3. 编写 `scripts/v37/motion/nb3-gflow-split.py`（4 轮编排、`gflow image layers` 安全调用、SHA-256 缓存、`--dry-run`、`--gflow-stub`）。
4. 增量更新 `auto-rig-scene.py` 与 `auto-rig-headrig.py` 支持 `nano3`。
5. 编写 `tests/v37/EDITORIAL/nb3-gflow-split.test.ts`（通过 Vitest `execFileSync('python', ...)` 调用隔离临时目录下的合成图像与 Python stub）：
   - 测试 1：给合成带纹理图层人为施加 `1.35×` 缩放 + `(+18px, -12px)` 平移，验证 `register_layer_sift` 自动对齐回原位且中心定位误差 `< 1.5px`、边缘无黑环；
   - 测试 2：用 `--gflow-stub` 跑完整 4 轮拆件，验证产出标准 `parts/`、`qa/rear_hair.png`、`qa/compare.jpg`、`qa/contact.jpg`、`manifest.json`；
   - 测试 3（负测）：构造一张脸后挖洞的 `rear_hair` 且无 P3 补片，断言脚本硬退出非 0 并精确输出 `REAR_HAIR_GAP_BLOCKED`；给入 P3 暗影补片后重跑自动补洞通过！

---

## 6. 严禁事项（Don'ts）

- 严禁 `import scipy` 或要求额外 pip 安装。
- 严禁在自动化单测中真实联网调用 `gflow`。
- 严禁在提示词中使用容易触发内容过滤的敏感词，严禁提交任何第三方立绘。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
python -m py_compile scripts/v37/motion/sift-register-qa.py scripts/v37/motion/nb3-gflow-split.py scripts/v37/motion/auto-rig-scene.py scripts/v37/motion/auto-rig-headrig.py
pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 9 文件，向 `ctrl-kw37-p5-w1` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、2 条自检退出码与单测数、风险提示（无则 `None`）。
