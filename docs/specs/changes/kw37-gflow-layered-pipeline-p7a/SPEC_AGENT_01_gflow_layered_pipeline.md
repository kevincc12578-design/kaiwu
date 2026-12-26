# Agent 01 施工蓝图：`kw37p7a-gflow-layered-pipeline`（生图 → gflow Banana 3 动静拆层补底 → 孔洞/配准/缺底质检）

- 分支：`kw37p7a-gflow-layered-pipeline`（基于 `kevincc/ctrl-kw37`）
- 模型与档位：`codex / gpt-6.3-astra / high` · 标准服务档 `service_tier = "default"`
- 职责边界：仅负责 Python 全自动动静拆层补底质检流水线、配套提示词模板、离线 stub 全流程单测与错题本 `SM-ERR-12` 沉淀；**不得修改 `packages/`、`apps/`、`native/`、`rust/` 或受保护种子库**。

## 1. 唯一文件写入白名单
1. 新增：`scripts/v37/motion/gflow-layered-pipeline.py`
2. 新增：`scripts/v37/motion/prompts/p7a_t2i_benchmark.txt`（全新测试原画提示词：高危动态壁纸构图——明确含清晰左右垂坠长耳坠、带明显内部镂空发环透背景的飘逸银紫/琉璃长发、清晰辨识度星海/浮岛/建筑光点背景，16:9 精致二次元厚涂）
3. 新增：`scripts/v37/motion/prompts/p7a_layers_scene.txt`（`gflow image layers` 第 1 轮提示词：分离纯背景、静体人物主体、左右独立飘逸发束且严格保留发环透明空洞、前景漂浮装饰）
4. 新增：`scripts/v37/motion/prompts/p7a_layers_accessories.txt`（`gflow image layers` 第 2 轮提示词：针对主体分离左右独立垂坠耳坠与去耳坠干净静体底图）
5. 新增：`scripts/v37/motion/prompts/p7a_i2i_clean_bg.txt` 与 `p7a_i2i_clean_head.txt`（`gflow image i2i --ref --model nano3` 受控局部去物干净补底提示词，要求除被移除对象遮挡区外其余像素构图、透视与光影保持 100% 一致）
6. 更新：`docs/v37/knowledge/scene-motion-error-ledger.json`（仅在 `issues` 追加 `SM-ERR-12`、在 `rules` 追加 `SM-RULE-12`，保留既有 11 条原样不动）
7. 更新：`docs/v37/knowledge/SCENE_MOTION_MISTAKE_BOOK.md`（仅在末尾追加第 12 条《月海鲸梦》单图 UV 扭曲拉扯复盘与动静分层补底铁律）
8. 新增：`tests/v37/EDITORIAL/gflow-layered-pipeline.test.ts`

## 2. `gflow-layered-pipeline.py` 零省略功能契约
- **CLI 接口**（严禁静默失败，所有报错输出统一 JSON `{"ok":false,"code":"...","message":"..."}` 且退出非 0）：
  - 入口二选一：`--prompt <text>` / `--preset-benchmark`（走 `gflow image t2i --model nano3 --aspect 16:9` 生成全新原画）或 `--image <path>`（直接处理已有外部原画）；
  - 必选：`--out-dir <dir>`；
  - 可选：`--project <id>`（默认读 `$env:GFLOW_PROJECT`）、`--profile <name>`（默认读 `$env:GFLOW_PROFILE`）、`--gflow-stub <py>`（离线单测桩，绝不连网）、`--stage <all|preflight|generate|decompose|inpaint|audit>`、`--resume`（复用 `<out-dir>/.p7a-cache/` 中已完成阶段产物）、`--force-inpaint`、`--skip-inpaint`、`--dry-run`（仅打印执行计划与检查 CLI/参数，绝不调用 `gflow`）、`--json`。
- **关键防坑规则（继承 `SM-RULE-08 ~ SM-RULE-11` 并落实 `SM-RULE-12`）**：
  1. **严禁 `import scipy`**，仅使用标准库 + `cv2` + `numpy` + `PIL`（及复用同目录 `sift-register-qa.py`）；
  2. **串行调用 + 断点缓存**：所有 `gflow` 调用严格串行（并发 = 1），每阶段完成后将原始 JSON 与图像原子写入 `.p7a-cache/<stage>/`，支持 `--resume` 跳过已完成阶段；
  3. **多格式兼容**：`gflow image layers` 第 0 层可能输出 `.jpg`/`.jpeg`/`.webp`/`.png`，与 `nb3-gflow-split.py` 保持同等全格式解码兼容；
  4. **登录态硬拦截**：`preflight` 或任意阶段遇到未登录/cookie 失效/跳转登录页，立刻抛出 `GFLOW_AUTH_EXPIRED` 并返回非 0 退出码，绝不降级假图；
  5. **语义弹性归类**：`gflow image layers` 返回层数可能因图而异（如 3–7 层），不得写死固定下标或层数；根据 layer name、Alpha 位置重心（左/右/全幅/底部/耳侧）、面积比与色差启发式映射到标准角色 `background_clean / subject_body / hair_left / hair_right / pendant_left / pendant_right / foreground_deco`（若某张图不含左右耳坠或前景装饰，可标记缺失并写入 `warnings`，绝不瞎捏造假贴图！）；
  6. **SIFT / ECC 亚像素配准**：将每张拆出层与补底层（含 `i2i` 补底图）配准到 `source.png` 精确像素坐标系（优先 SIFT + RANSAC 相似/仿射矩阵；低纹理层自动降级至相位相关 / ECC 平移缩放），记录每层 `registrationResidualPx`；
  7. **发环透明孔洞拓扑质检（OpenCV `RETR_CCOMP`）**：
     - 对 `hair_left / hair_right` 二值化 Alpha（`alpha > 20`），调用 `cv2.findContours(..., cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)` 统计 `externalContours` 与内洞 `interiorHoleCount`（过滤 `< 24 px` 噪点）以及孔洞内透明像素数 `interiorHolePixels`（`alpha <= 8`）；
     - 若面积 `> 1%` 画布却 `interiorHoleCount == 0` 且外轮廓凸包充实度 `> 0.92`，标记 `filledHoleRisk = true` 并写入警告；
     - 计算 `edgeSpillScore`（检测边缘 2px 半透明带与 `background_clean` 同位置像素色距）并做温和去黑边/去色溢清理；
  8. **遮挡区底图干净度检测 + 按需触发 `gflow image i2i` 补底 + 缺底限幅**：
     - 在每个动件（`hair_left / hair_right / pendant_left / pendant_right`）覆盖的底层区域上，计算底层（`background_raw` 或 `subject_body`）与该动件自身 RGB 的结构相似度/色差，评估是否存在“动件残影未擦干净”或“遮挡区空洞”（`backingResidualScore`）；
     - 若 `backingResidualScore > 0.18` 或底图在该遮挡区存在透明破洞（且未设 `--skip-inpaint`）：自动调用 `gflow image i2i --ref <source_or_body> --model nano3 --aspect 16:9` 生成干净底图，配准回 `source.png`，并**仅用遮挡区膨胀羽化蒙版融合进原底图**（保护非遮挡区像素 100% 忠于原画，杜绝整图漂移！），更新 `inpaintTriggered = true` 与 `inpaintColorDeltaMad`；
     - 融合后复测 `backingResidualScore`：若 `<= 0.18` 标 `VERIFIED_CLEAN`（或 `INPAINTED_CLEAN`）且 `maxAllowedSwingScale = 1.0`；若仍脏或跳过补底，强制标 **`NEEDS_INPAINT` 且 `maxAllowedSwingScale = 0.25`**！
  9. **自动父子锚点 & 隔离 ROI 提取**：
     - 自动从 `pendant_left/right` 的 Alpha 上端顶点提取耳钉枢轴 `pivotPx` 与下端末梢 `tipPx`，`parentLayerId = "subject_body"`、`kind = "pendulum_rigid"`；
     - 自动从 `hair_left/right` 靠近 `subject_body` 头部侧的 Alpha 交界提取发根 `pivotPx` 与发梢 `tipPx`，`parentLayerId = "subject_body"`、`kind = "ribbon_chain"`、`segments = 6`；
     - 自动生成 `isolationRois`：① 耳坠邻侧 18–45px 纯脸颊取样区 `cheek_left / cheek_right`（排除耳坠自身掩码，确保采样点 100% 落在脸颊）；② 发环内最大透明孔洞（或发束边缘背景紧邻区）`hair_hole_left / hair_hole_right`（采样点 100% 落在孔洞内 `alpha == 0` 背景区）；
  10. **自动生成全层质检拼图 `p7a_pipeline_layers_sheet.png`**：含原画 / 干净背景 / 去耳坠静体 / 左右发束（棋盘格底 + 青色高亮标出检测到的发环透明孔洞）/ 左右耳坠 3× 特写 / 零运动回拼图，方便人类一眼验明拆图真假与孔洞质量！

## 3. 极轻自检（≤ 30s，禁连外网）
1. `python -m py_compile scripts/v37/motion/gflow-layered-pipeline.py`
2. `npx vitest run tests/v37/EDITORIAL/gflow-layered-pipeline.test.ts`（必须包含：① 合成带发环孔洞与耳坠的高危场景 `--gflow-stub` 端到端跑通；② `GFLOW_AUTH_EXPIRED` 拦截；③ `--resume` 断点跳过重复调用；④ 缺底未补绘触发 `NEEDS_INPAINT` + `maxAllowedSwingScale <= 0.25`；⑤ 实心无洞发层触发 `filledHoleRisk = true`；⑥ `scene-motion-error-ledger.json` 解析含 `SM-ERR-12` / `SM-RULE-12`）
