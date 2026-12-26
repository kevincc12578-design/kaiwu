# 施工单 01：任意图/提示词一键全自动再生成管线 + MCP 动作扩展（`kw37p4-auto-rig-pipeline`）

## 1. 任务唯一目标与模型约束
- **唯一目标**：打造真正面向任意陌生输入（图片或人设提示词）的「**再次生成引擎管线**」——实现 `scripts/v37/motion/auto-rig-scene.py`（全自动生成动态壁纸 3.7.4 工程，强制内嵌 `SM-ERR-02` 五官净区与 `SM-ERR-06` 发根保护）与 `scripts/v37/motion/auto-rig-headrig.py`（任意角色图/提示词一键换肤生成 HeadRig 3.7.5 工程），并将 3 个新动作无缝挂入原生 MCP `kaiwu_scene_motion_render`（**严格保持 19 完整 / 10 Legacy / 10 `KAIWU_MCP_TOOL_NAMES` 零膨胀**）！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`docs/v37/knowledge/scene-motion-error-ledger.json`、`scripts/v37/assets/restore-part-pixels.py`、`rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`、`packages/mcp-server/src/server.ts`
- **独占写入白名单**：
  - `scripts/v37/motion/auto-rig-scene.py`（新建）
  - `scripts/v37/motion/auto-rig-headrig.py`（新建）
  - `rust/crates/kaiwu-cli/src/editorial_v2.rs`
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`
  - `rust/crates/kaiwu-cli/src/main.rs`
  - `packages/mcp-server/src/server.ts`
  - `tests/v37/EDITORIAL/auto-rig-pipeline.test.ts`（新建）
- **严禁触碰**：`packages/live2d-runtime/**`、`native/kaiwu-motion-engine/**`、`apps/workbench/**`、`packages/mcp-server/src/index.ts`、`开物v3.7_知识与错题本_种子库.json`、冻结目录。

## 3. 已实核代码与依赖锚点
- 本机已验证可用：Python `PIL 12.3.0`、`numpy 2.5.5`、`cv2 5.1.0`、`gflow 0.118.0`（`C:\Users\admin\.local\bin\gflow.exe`，已验证可用子命令：`gflow image gen "<prompt>" --model nano-pro --aspect 16:9 --profile LOCAL_PROFILE --project LOCAL_PROJECT [--ref <local_img>] --out-file <path> --json` 与 `gflow image layers <source> --prompt "<layers>" --profile LOCAL_PROFILE --project LOCAL_PROJECT --out-dir <dir> --json`，其中 `gflow image layers` 为 Nano Banana 3 原生零 Veo 额度整幅拆层！）；
- `rust/crates/kaiwu-cli/src/editorial_v2.rs:12-75`（`pub fn scene_motion`）；
- `rust/crates/kaiwu-cli/src/mcp_tools.rs:288-303`（`kaiwu_scene_motion_render` 工具定义）；
- `packages/mcp-server/src/server.ts:155-216`（TS MCP 转发层）。

## 4. 零省略实现规格（含假 API 熔断）
> 熔断条款：若真实 `gflow` CLI 子命令语法与本机版本不符，须先用 `gflow --help` 实核真实参数；若发现缺失能力立刻 `ask` 总控，严禁静默降级伪装 `gflow` 成功！

### A. `scripts/v37/motion/auto-rig-scene.py`（任意图/提示词一键生成动态壁纸 3.7.4 工程）
1. **输入与模式**：
   - 支持 `--image <path>` 或 `--prompt <text>`（二者必选其一），`--out-dir <dir>`、`--mode auto|portrait|landscape`、`--provider auto|gflow-nano-pro|offline-local`、`--skip-eye-kit`、`--run-audit`、`--dry-run`、`--json`；
   - 坏图/缺失文件退出非 0 并向 stderr 打印结构化 JSON `{ "ok": false, "error": { "code": "INVALID_IMAGE", "message": "..." } }`。
2. **全自动解剖与生成管线（严禁写死 CHERRY KISS 像素坐标！）**：
   - **Step 1 · 原画规范化**：读取 `--image`（或 `--provider gflow-nano-pro` 调本机 `gflow` 生成 16:9 完稿；`offline-local` 配 `--prompt` 时生成高对比程序化原创测试图用于零网单测），统一生成 `master.png`（保持宽高比且不超过 `1280×720`）；
   - **Step 2 · 自动人脸/双眼 ROI 识别（`cv2` 通用检测）**：
     - 结合 OpenCV 肤色连通域 + 对称性/高对比眼部双峰定位（及可用 Haar 级联）自动判定 `portrait` vs `landscape`；
     - 输出归一化 `faceBox`（含五官安全保护框）与 `eyeBounds`（若检测到清晰人物双眼）；
   - **Step 3 · 对齐灰度深度图生成**：
     - `--provider gflow-nano-pro`：调用本机 `gflow` `nano-pro` 严格像素锁定生成对齐灰度深度图（失败必须报 `GFLOW_FAILED` 绝不静默假绿！）；
     - `--provider offline-local`：基于前景主体分离 + 纵向透视梯度 + 边缘保持双边滤波生成真实有效且有明暗层次的 `depth.png`（`stdDev > 18`），并对 `faceBox` 内部自动做**穹顶平滑（消除腮红/高光凹坑，`SM-ERR-02`）**与顶部 12% 做低通平滑（`SM-ERR-06`）；
   - **Step 4 · 语义 4 通道 RGBA 遮罩自动生成（强制内嵌错题本铁律！）**：
     - `R (wind)`：发丝/周边高频纹理/飘动区自动赋权，但对 **画布顶边发根 14% 施加平滑 0→1 附着曲线（`SM-ERR-06`）** 且对 **`faceBox` 五官净区强制清零 `0.00`（`SM-ERR-02`）**！
     - `G (ripple)`：局部高饱和/高光挂件或水面区自动赋权，严格排除 `faceBox` 与顶边；
     - `B (breath)`：人物中下部胸肩区平滑呼吸渐变（`faceBox` 严格 `0.00`！）；
     - `A (glow)`：高亮度高光/光源点自动发光区（避开眼白与眉心）；
     - 同步自动生成合理的 `puppetPins`（五官固定锚点 `fixed` + 两侧垂发/前景元素摆动钉 `sway`）；
   - **Step 5 · 4 层 Eye Kit + 闭眼微表情自动拆件（仅 `portrait` 且未设 `--skip-eye-kit`）**：
     - 裁出 `eyeBounds` 严格 16:9 眼部参考帧；
     - `gflow-nano-pro` 路径：调用 `gflow` 生成净眼白底板、补全顶部虹膜、甜美闭眼帧，并调用同仓 `scripts/v37/assets/restore-part-pixels.py` 做原画可见像素无损回填与重叠审计；
     - `offline-local` 路径：基于双目高光与暗瞳几何自动提取洁净的 `eye-sclera.png` / `eye-iris.png` / `eye-upper-lash.png` / `eye-lower-lash.png` 与 `blink.png` 并调用 `restore-part-pixels.py` 验证重叠与回填；
   - **Step 6 · 工程落盘与可选质检**：写出完整 `project.json`（`schemaVersion: "3.7.4"`，含最新二阶物理 `physics`、可选 `eyeKit` 与 `microExpression`）与 `manifest.json`；若传入 `--run-audit` 自动调用 `kaiwu_motion.exe audit-sheet` 生成 `audit-sheet.png`！

### B. `scripts/v37/motion/auto-rig-headrig.py`（任意角色图/提示词一键生成 HeadRig 3.7.5 工程）
- 支持 `--image <path>` / `--prompt <text>` / `--preset bald-studio|silver-frost|cherry-vamp`，`--seed <int>`、`--hair bald|short-bob|twin-side`、`--out-dir <dir>`、`--provider auto|gflow-nano-pro|offline-local`、`--run-audit`、`--json`；
- 从输入图片自动吸取**肤色、腮红、虹膜主副色、发色、唇色**生成匹配的 `HeadRigStyleRecipe`（`--prompt` 按语义色盘 + `seed` 确定性生成新角色配方）；在 `gflow-nano-pro` 模式下进一步生成定制高精虹膜/前发纹理并经 `restore-part-pixels.py` 校验；写出符合 `SPEC_00 §3.3` 的 `headrig-project.json`（`schemaVersion: "3.7.5-headrig"`）。

### C. 原生 MCP & Rust/TS 转发层升级（工具数严格维持 **19 / 10 / 10**）
- 在 `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}` 与 `packages/mcp-server/src/server.ts` 中为 `kaiwu_scene_motion_render` 追加 `action`: `"auto-generate"`、`"headrig-generate"`、`"headrig-audit"` 及参数 `prompt`、`preset`、`provider`、`seed`、`hair`、`dryRun`、`runAudit`；
- 严禁修改 `packages/mcp-server/src/index.ts` 的 10 枚 `KAIWU_MCP_TOOL_NAMES`，严禁增减 MCP 工具总数！

## 5. 严禁事项
- 严禁对 CHERRY KISS 写任何特化坐标分支；严禁在 `--provider gflow-nano-pro` 失败时静默伪造假成功；严禁在仓库残留临时输出。

## 6. 极轻自检（≤ 30 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/auto-rig-pipeline.test.ts`（含：2 张不同合成陌生图人像+风景 `--provider offline-local` 端到端产出校验、五官净区全 0 校验、坏图 `INVALID_IMAGE` 负测、`auto-rig-headrig.py` 两个不同种子/立绘生成差异校验）
2. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`

## 7. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、变更文件数、Vitest/Cargo 退出码）。
