# 施工单 02：NB3 真机防爆拆件流程 × 双端 MCP 全参打通 × 全闸高倍特写质检（`kw37p5a1-nb3-mcp-qa-flow-fix`）

## 1. 唯一目标与模型约束
- 彻底根治 `SM-ERR-08` 与 `SM-ERR-11`：
  1. 清除 `nb3-gflow-split.py` 对照 `gflow 0.118.0` 源码查出的 4 颗真机必炸地雷（并发抢 Profile 锁、固定层数脆断、无断点落盘超时全毁、拆完不直出可渲染工程）；
  2. 升级双端 MCP（Rust `editorial_v2.rs`/`mcp_tools.rs` & TS `server.ts`，严守 `19 / 10 / 10` 零膨胀）透传 `project / profile / resume / stage` 并返回 `projectJsonPath`；
  3. 堵死 `rig-qa-metrics.mjs` 假绿漏洞（全量指标入硬阻断 `gates`）+ `rig-qa-matrix.mjs` 强制自动输出 2× 高倍特写表 `qa-closeup-2x.png`！
- **执行配置**：`codex / gpt-6.3-astra / high / default`（严禁加速）。

## 2. 独占写入白名单（严禁越界）
- `scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py,rig-qa-metrics.mjs,rig-qa-matrix.mjs}`
- `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`
- `packages/mcp-server/src/server.ts`
- `scripts/v37/render-editorial-gallery.mjs`
- `tests/v37/EDITORIAL/{nb3-gflow-split.test.ts,rig-qa-matrix.test.ts}`
- **严禁触碰**：`packages/live2d-runtime/**`、`native/**`、`apps/**`、`开物v3.7_知识与错题本_种子库.json`、冻结目录；严禁 `import scipy`！

## 3. 零省略修复规格

### A. `scripts/v37/motion/nb3-gflow-split.py` 彻底根治 4 颗真机地雷
1. **默认串行执行，杜绝共享 Playwright Profile 锁冲撞**：
   - 新增 `--concurrency <1|2>`，**默认严格为 `1`**（顺序执行 `p1_body → p2_face → p3_hair → p4_eyes`，彻底废除默认 `ThreadPoolExecutor(max_workers=2)` 抢同一个 `profile_LOCAL_PROFILE` Chromium 持久锁！）；
   - 同时保留 `--project <id>` 与 `--profile <name>` 透传给每一轮 `gflow image layers`，不建重复垃圾项目。
2. **持久化断点目录 `<out-dir>/.nb3-cache/` + `--resume` + `--stage`**：
   - 新增 `--resume`（布尔开关）与 `--stage <all|p1_body|p2_face|p3_hair|p4_eyes>`（默认 `all`）；
   - 取消 `tempfile.TemporaryDirectory` 在失败时一锅端销毁全部成果的做法！所有轮次原始输出与元数据（`raw/`、`stage-result.json`、`registered/`）持久化保存在 `<out-dir>/.nb3-cache/<stage>/`（并记录源图 SHA-256）；
   - 当传入 `--resume` 时，若某轮 `.nb3-cache/<stage>/stage-result.json` 已存在且源图 SHA-256 匹配、PNG 全部可解码，直接复用该轮缓存跳到下一轮，绝不重复调用 `gflow`！
   - 当传入 `--stage p1_body`（或单轮）时，仅跑该轮并落盘缓存、返回 JSON（`stageCompleted`、`nextStage`、`cacheDir`），彻底规避 MCP 单次 4 轮同步超时风险！
3. **弹性层数解析与视觉语义归类（不再死盯精确层数炸死！）**：
   - 当真实 `gflow image layers` 返回层数 `N` 与 `len(ROUNDS[stage])` 不完全相等时（如 `p1_body` 因无头饰只返回 5 层，或某轮多拆出 1–2 个细碎高光/阴影层，只要 `N >= 2` 且所有返回路径有效可解码）：
     - **绝不立刻抛 `NB3_LAYER_COUNT_MISMATCH` 炸死！**
     - 先按规范顺序与轻量图像特征（透明区域占比、质心纵坐标、与脸/头区交并比）执行确定性语义映射：
       - 若比预期少 1–2 层（例如 `p1_body` 缺可空的 `headwear`、或 `p4_eyes` 合并了 `eye_highlight`/`eye_lower_lash`）：把缺失的可选层自动补齐为全透明同尺寸 RGBA PNG，并在 `manifest.json` 的 `layerWarnings` 字段诚实记录 `synthesizedEmptyLayers`；
       - 若比预期多 1–2 个碎层：将多余碎层按最接近质心/重叠加合（alpha_composite）到相邻语义层，并在 `layerWarnings` 记录 `mergedExtraLayers`；
     - 仅在 **返回 0–1 层、或缺少关键硬锚点（`p1_body` 缺 `head`/`body`、`p2_face` 缺 `face_base`、`p4_eyes` 缺 `eye_sclera`/`eye_iris`）** 时，才硬报错 `NB3_LAYER_COUNT_MISMATCH`！
   - 同步核对 `gflow` 真实 JSON 字段兼容：兼容 `path` 为绝对路径或相对 `folder` 路径（`gflow 0.118.0` 的 `layers_payload` 返回绝对路径 `str(layer.path)`，注意修复旧代码 `(folder / name).resolve()` 在某些路径下误判或盘符大小写敏感问题，使用规范化安全路径校验！）。
4. **自动封装可直接渲染的 `<out-dir>/headrig-project.json`**：
   - `write_pack()` 在写出 `manifest.json` 后，同时自动生成合法的 **`<out-dir>/headrig-project.json`**（符合 `HeadRigProjectV1` / `3.7.5-headrig` schema，内嵌指向 `parts/*.png` 与 `sides/*.png` 的相对路径 `layeredPack`、`skullSurface` 默认配置与源图 `sha256` 溯源），可直接送入 `kaiwu_motion.exe headrig-audit-sheet --project <out-dir>/headrig-project.json`、`rig-qa-matrix.mjs --project <out-dir>/headrig-project.json` 与离线工作室导入！
   - `nb3-gflow-split.py --json` 返回值追加 `projectJsonPath`、`cacheDir`、`layerWarnings`、`concurrency`。

### B. 双端 MCP 全参透传（Rust & TS，严守 `19 / 10 / 10`！）
- 在 `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}` 与 `packages/mcp-server/src/server.ts`：
  - 为 `kaiwu_scene_motion_render`（`action: "nb3-split"`）与 `kaiwu_live2d_decompose`（`action: "nb3-split"`）追加可选参数：
    - `project`（string，透传 `--project` 复用既有 Flow 项目 ID）
    - `profile`（string，透传 `--profile`）
    - `resume`（boolean，透传 `--resume`）
    - `stage`（enum: `"all" | "p1_body" | "p2_face" | "p3_hair" | "p4_eyes"`，透传 `--stage`）
  - 注意安全白名单校验（禁止 `--` 开头或含 `\0` 注入）；
  - **绝对保持 MCP 工具总数 Full=19 / Legacy=10 / `KAIWU_MCP_TOOL_NAMES`=10 零膨胀！**

### C. `rig-qa-metrics.mjs` 全指标入硬闸 & `rig-qa-matrix.mjs` 强制 2× 高倍特写表（根治 `SM-ERR-08`！）
1. **`rig-qa-metrics.mjs`**：
   - 新增 3 项硬测量并**连同 `pitchChinStretchRatio` 全部接入 `gates`（缺一不可，任一项不过 `passed` 必为 `false`！）**：
     1. **`pitchChinStretchRatio`**（`at(0, +23°).depth / at(0, -23°).depth`）：硬闸 **`[0.72, 1.18]`**；
     2. **`upChinRatio`**（`at(0, +23°).depth / at(0, 0°).depth`）：硬闸 **`<= 1.06`**（彻底封杀仰头下巴暴拉成鞋拔子/锥子脸！）；
     3. **`bodyRollBottomGapPx`**（在歪头 `Roll = +22°` 与 `-22°` 姿态下，对画布底边 1px 行扫描 `body` / `collar` / `background` 覆盖区是否相对 `Roll = 0°` 露出新增透明/底色缝隙像素数）：硬闸 **`=== 0`**！
     4. **`bangsOverlapBrowRatio`**（仅非光头且非纯外部 `layeredPack` 时启用：测量程序化刘海网格对左右眉带中心纵坐标区间的覆盖率）：硬闸 **`> 0.15`**（确保透刘海真实覆盖眉线而非浮在头顶！）。
   - 提供合成反例自检函数：`syntheticPitchChinStretch()`（校验 `1.64` 必然被硬闸拦截判 `passed: false`！）与 `syntheticBodyRollGap()`（校验歪头底边露 6px 黑角必然被拦截！）。
2. **`rig-qa-matrix.mjs`**：
   - 在生成 `qa-matrix-5x5.png` 与 `qa-expressions-strip.png` 时，额外采集 `Roll = ±22°` 样本喂给 `measureRigQA` 计算 `bodyRollBottomGapPx`；
   - **强制自动生成 2× 高倍特写审片图 `qa-closeup-2x.png`**（`3×2` 6 格高分辨率放大：`01 正脸特写`、`02 左转 30° 侧脸特写`、`03 仰头 +23° 下颌特写`、`04 低头 -23° 特写`、`05 左 Wink 眼部特写`、`06 歪头 22° 含底边特写`），专门供 Master 与用户逐像素目审！
3. **`render-editorial-gallery.mjs`**：
   - 在 `--phase5a` 汇总报告中收录 `qa-closeup-2x.png` 索引，并在 `index.html` 将 2× 特写图置顶展示；同时明确在页面标注 `layered_skull` 使用的是仓内演示素材而非在线 NB3 拆件，绝不误导签收。

### D. 自动化单测补强
- `tests/v37/EDITORIAL/nb3-gflow-split.test.ts` 新增 4 项硬测（全走本地 `--gflow-stub` 零费用）：
  1. 弹性层数测：stub 在 `p1_body` 省略 `headwear` 只返回 5 层 + 在 `p3_hair` 多返回 1 个碎层 → 脚本自动补空/合并归类成功退出 `0`，并记录 `layerWarnings`；
  2. 断点续跑测：stub 模拟第 3 轮失败退出非 `0` → 校验 `.nb3-cache/p1_body` 与 `p2_face` 完整保留 → 再次带 `--resume` 调用跳过前 2 轮直接续跑成功退出 `0`；
  3. 单轮 `--stage p1_body` 执行成功并只跑第 1 轮；
  4. 自动封装产出的 `headrig-project.json` 通过 `assertHeadRigProject` 校验且兼容 `kaiwu_motion.exe headrig-inspect`；
  5. 双端 MCP 实测透传 `project / resume / stage` 且守住 `19 / 10 / 10`！
- `tests/v37/EDITORIAL/rig-qa-matrix.test.ts` 新增硬测：校验 `pitchChinStretchRatio=1.638`、`upChinRatio=1.35`、`bodyRollBottomGapPx=6` 三个反例全部被 `measureRigQA` 硬拦判 `passed: false`！

## 4. 极轻自检（≤ 45 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts tests/v37/EDITORIAL/rig-qa-matrix.test.ts`
2. `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli editorial::`
