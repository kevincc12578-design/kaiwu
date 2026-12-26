# 施工单 03：0 积分 4 轮 NB3 拆件 + SIFT 预乘配准 + `nano3` 迁移 + MCP 守恒扩展（`kw37p5a-nb3-split-nano3-mcp`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：① 赶在 `2026-12-22` `nano-pro` 退役前将 `auto-rig-scene.py` 与 `auto-rig-headrig.py` 平滑升级支持 `gflow-nano3`（保留 `gflow-nano-pro` 向下兼容与退役提醒）；② 新建 `nb3-gflow-split.py` + `sift-register-qa.py` + 4 轮拆件提示词，编排本机 `gflow 0.118.0` 的 `gflow image layers`（Nano Banana 3 Image Extract，0 Veo credits）完成 4 轮精细拆件 + OpenCV 6000 点 SIFT 预乘 float32 配准 + `check_rear_hair` 脸后遮挡洞硬阻断（支持 `--gflow-stub` 零实费 CI 回归）；③ 一次性全量同步 Rust `editorial_v2.rs`/`mcp_tools.rs`/`main.rs` 与 TS `packages/mcp-server/src/server.ts`，扩展 `kaiwu_scene_motion_render`（**严格保持 Full=19 / Legacy=10 / `KAIWU_MCP_TOOL_NAMES`=10 零膨胀！**）。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`scripts/v37/motion/{auto-rig-scene.py,auto-rig-headrig.py}`、`scripts/v37/assets/restore-part-pixels.py`、`rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`、`packages/mcp-server/src/server.ts`
- **独占写入白名单**：
  - `scripts/v37/motion/nb3-gflow-split.py`（新建）
  - `scripts/v37/motion/sift-register-qa.py`（新建）
  - `scripts/v37/motion/prompts/p1_body.txt`（新建）
  - `scripts/v37/motion/prompts/p2_face.txt`（新建）
  - `scripts/v37/motion/prompts/p3_hair.txt`（新建）
  - `scripts/v37/motion/prompts/p4_eyes.txt`（新建）
  - `scripts/v37/motion/auto-rig-scene.py`
  - `scripts/v37/motion/auto-rig-headrig.py`
  - `rust/crates/kaiwu-cli/src/editorial_v2.rs`
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`
  - `rust/crates/kaiwu-cli/src/main.rs`
  - `packages/mcp-server/src/server.ts`
  - `tests/v37/EDITORIAL/nb3-gflow-split.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/**`、`packages/mcp-server/src/index.ts`、`native/**`、`apps/**`、`开物v3.7_知识与错题本_种子库.json`、冻结目录。

## 3. 已实核本机依赖红线
- 已实核：`Python 3.13` 安装了 `cv2 5.1.0`（含 `cv2.SIFT_create`）、`numpy 2.5.5`、`PIL 12.3.0`，**未安装 `scipy`——严禁在任何 Python 脚本中 `import scipy`！**
- 已实核本机 `gflow 0.118.0`（`C:\Users\admin\.local\bin\gflow.exe`）：
  - `gflow image gen "<prompt>" --model nano3 --aspect 16:9 [--ref <img>] --out-file <path> --json`
  - `gflow image layers <source> --prompt "<prompt>" --out-dir <dir> --json`（0 Veo credits）。

## 4. 零省略实现规格

### A. `scripts/v37/motion/sift-register-qa.py`（6000 点 SIFT 预乘配准 + 脸后破洞阻断 QA）
1. **`register_layer_sift(source_rgba, layer_rgba, min_inliers=12)`**：
   - 转灰度后调用 `cv2.SIFT_create(nfeatures=6000)` + `cv2.BFMatcher(cv2.NORM_L2)` + Lowe ratio test (`0.75`) + `cv2.estimateAffinePartial2D(..., method=cv2.RANSAC, ransacReprojThreshold=3.0)`；
   - **预乘 float32 防黑边重采样**：将 `layer_rgba` 转为预乘 `float32`（`rgb * alpha`），经 `cv2.warpAffine(..., flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0,0,0,0))` 变换后安全反预乘（`alpha > 1e-4`），彻底杜绝缩放/旋转配准产生的暗边锯齿！
   - 当 `inliers < min_inliers` 时显式报错 `SIFT_LOW_INLIERS`（严禁静默跳过！）。
2. **`check_rear_hair(face_rgba, rear_hair_rgba, shadow_patch_rgba, out_png, out_json)`**：
   - 将脸底与后发分别向左/中/右偏转模拟 `±20°` 水平转头（约 `±5%` 脸宽位移），检测脸后暴露区域是否出现透明破洞像素（`missingPixels`）；
   - 自动合成 `qa/rear_hair.png`（4 格：左偏 / 正面 / 右偏 / 破洞洋红高亮定位卡）并写出 `qa/rear_hair.json`（`{ missingPixels, patchedByP3, lumaDelta, passed }`）；
   - 当未传 `--no-rear-hair` 且破洞占比超标（`missingPixels > max(64, 0.002 * faceArea)`）时，主流程**必须硬阻断退出非 0 并输出结构化错误 `REAR_HAIR_GAP_BLOCKED`**！
3. **`build_qa_sheets(orig_rgb, parts_ordered, out_compare_jpg, out_contact_jpg)`**：输出左右对照图 `qa/compare.jpg` 与洋红底全部件总览图 `qa/contact.jpg`。

### B. `scripts/v37/motion/nb3-gflow-split.py` & 4 轮 Prompts
1. CLI 签名：
   ```powershell
   python scripts/v37/motion/nb3-gflow-split.py --image <path> --out-dir <dir> [--project <id>] [--profile <name>] [--dry-run] [--gflow-stub <script>] [--no-rear-hair] [--json]
   ```
2. 执行流水线：
   - 校验 `--image`（坏图报 `INVALID_IMAGE`）；`--dry-run` 返回 4 轮计划 JSON 不调用外部进程；
   - 优先检查 `--gflow-stub`（测试桩，零费 CI 回归）或本机 `gflow` CLI（找不到报 `GFLOW_NOT_FOUND`，鉴权失败报 `GFLOW_AUTH_EXPIRED`，返回层数不足报 `NB3_LAYER_COUNT_MISMATCH`）；
   - **P1（全身 6 层）** → 裁出头框（pad 至 1536px）**并发执行 P2（五官 5 层）∥ P3（前发/双鬓/脸后暗影补片 5 层）** → 执行 SIFT 预乘配准回整幅画布并运行 `check_rear_hair` 硬门禁 → 裁出 P2 眼框执行 **P4（眼白/完整虹膜/高光/上睫毛/下睫毛）** 并按脸部中线切分左右 `_R` / `_L`；
   - 输出标准 16 层全画布 PNG（`parts/00_background.png` … `15_headwear.png`）、`qa/{rear_hair.png,rear_hair.json,compare.jpg,contact.jpg}` 与 `manifest.json`（`schemaVersion: "3.7.6-nb3-pack"`，含每层 `bbox`、`pivot`、`sha256`、`siftInliers`）。

### C. `auto-rig-scene.py` / `auto-rig-headrig.py` 迁移 `nano3` & 全量 MCP 同步
1. `auto-rig-scene.py` & `auto-rig-headrig.py`：
   - `--provider` 枚举升级为 `("auto", "gflow-nano3", "gflow-nano-pro", "offline-local")`；
   - `auto` 模式下提示词生图默认走 `gflow-nano3`（传 `--model nano3`）；传入 `gflow-nano-pro` 时保留兼容并在输出 JSON 附加 `deprecationWarning: "nano-pro retires on 2026-12-22; migrate to gflow-nano3"`；
2. Rust `editorial_v2.rs` + `mcp_tools.rs` + `main.rs` & TS `packages/mcp-server/src/server.ts`：
   - 在既有 `kaiwu_scene_motion_render`（**严格维持 Full=19 / Legacy=10 / `KAIWU_MCP_TOOL_NAMES`=10！**）中追加 `action: "nb3-split"`（路由到 `nb3-gflow-split.py`，支持 `imagePath`、`outDir`、`dryRun`、`noRearHair`）并将 `provider` 枚举补入 `"gflow-nano3"`；
   - 透传 `REAR_HAIR_GAP_BLOCKED` / `GFLOW_NOT_FOUND` / `GFLOW_AUTH_EXPIRED` / `SIFT_LOW_INLIERS` / `INVALID_IMAGE` 显式报错码！

## 5. 极轻自检（≤ 45 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts tests/v37/EDITORIAL/auto-rig-pipeline.test.ts`（含：stub 4 轮拆件产出 16 层与 `manifest.json`、SIFT 旋转 6°+缩放 5%+平移 12px 恢复误差 `< 1.5 px`、合成后发破洞硬触发 `REAR_HAIR_GAP_BLOCKED`、坏图 `INVALID_IMAGE`、`gflow-nano3` dry-run）
2. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`

## 6. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Vitest/Cargo 退出码）。
