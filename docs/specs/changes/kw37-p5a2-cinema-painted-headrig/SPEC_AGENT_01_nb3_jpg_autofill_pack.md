# 施工单 01：修复 NB3 `.jpg` 背景与智能暗发补底 × 配准落地 16 层电影厚涂资产包（`kw37p5a2-nb3-jpg-autofill-pack`）

## 1. 唯一目标与模型约束
- 修复真机首跑揪出的 `.jpg` 背景拒绝 Bug，落地智能暗发补底、`mouth` 与左右耳坠切分，并将磁盘上已经下载好的 4 轮真机赛博厚涂原图（`D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\cyber-nb3-pack\.nb3-cache\`）经 **6000 点 SIFT 亚像素配准** 干净落地至 `assets/v37/editorial/headrig-cyber/`！
- **严禁再次调用在线 `gflow`！** 全部基于已落盘的真机 `raw/layer_*` 与本地 `--gflow-stub` 完成。
- **执行配置**：`codex / gpt-6.3-astra / high / default`。

## 2. 独占写入白名单
- `scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py}`
- `assets/v37/editorial/headrig-cyber/**`（新建，100% 原创无版权风险）
- `tests/v37/EDITORIAL/nb3-gflow-split.test.ts`

## 3. 零省略实现规格

### A. 修复 `scripts/v37/motion/nb3-gflow-split.py` & `sift-register-qa.py`
1. **放行第 0 层真实背景格式**：
   - 将 L132 的 `path.suffix.lower() != ".png"` 改为允许 `{".png", ".jpg", ".jpeg", ".webp"}`（反正随后 `decode()` 统一 `convert("RGBA")`），彻底解决真机 `gflow image layers` 输出 `layer_00_background.jpg` 报错 `INVALID_LAYER` 的实机 Bug！
2. **断点续跑接管已有 `raw/` 目录**：
   - 当 `--resume` 开启且 `<cache>/<stage>/raw/` 下已存在合法的 `layer_00_*`..`layer_0N_*`（或 `gflow_out.json`）时，允许直接从已有 `raw/` 文件解析、分类、配准并补写 `stage-result.json`，绝不浪费时间重复下载！
3. **智能吸色暗发补底（`--auto-fill-rear-hair`，默认开启；`--strict-rear-hair` 强制关闭供负测拦截！）**：
   - 真机 `p3_hair` 的 `hair_shadow_patch` 在脸部中心常留空洞；在 `sift-register-qa.py` 的 `check_rear_hair()` 中：
     - 当开启 `auto_fill=True` 且检测到 `rear_hair + hair_shadow_patch` 在 `face_base` 内缩 2px 区域内存在透明缺洞时，从 `hair_shadow_patch` 与 `rear_hair` 非透明暗部像素提取中位暗发色（RGB，降亮 10% 贴合发影），在 `hair_shadow_patch` 的脸后核心区域做平滑羽化闭合填充（边缘羽化 4px 绝不溢出脸轮廓外！），重新校验 `missingPixels == 0` 并在 `rear_hair.json` 记录 `autoFilledPixels` 与 `passed: true`；
     - 当传入 `--strict-rear-hair`（或 `auto_fill=False`）时，保持原有严格阻断退出非 0 并报 `REAR_HAIR_GAP_BLOCKED`（守住所有既有负测！）。
4. **完整导出 `mouth` 与左右耳坠 `headwearL` / `headwearR`**：
   - `write_pack()` 中：
     - **不再跳过 `mouth`**！将 `parts/05_mouth.png` 正式写入 `manifest.json` 的 `parts.mouth`（含精确 `bbox`、`pivot`、`zBase`、`sha256`）！
     - 对 `15_headwear.png`：检查左右半边（以 `face` 中线 `mid` 分界）是否都有非透明像素——若左右两侧各自存在独立对称饰件（如赛博少女的左右银色长吊坠耳环！），额外切分输出 `sides/headwear_L.png` 与 `sides/headwear_R.png` 并写入 `parts.headwearL` / `parts.headwearR`（含各自精确顶部挂钩锚点 `pivot = [cx, topY]` 供重力耳坠摆锤摇摆！），同时保留 `parts.headwear` 向后兼容！
5. **高质量无损轻量化 PNG 落盘**：
   - 保存所有透明 PNG 时将 `alpha == 0` 的全透明像素 RGB 置 `(0, 0, 0, 0)` 并使用 `optimize=True, compress_level=9`（零画质损失，体积压缩 40%–60%！）；`00_background` 可同时落盘干净的 `parts/00_background.jpg`（`quality=92` 仅 ~200KB）或优化 PNG，保证整套 16 层资产总大小控制在 **`<= 4.5 MB`** 且 WebGL2 与 C++20 WIC 均 100% 原生无损解码！

### B. 用真机 4 轮缓存正式装配 `assets/v37/editorial/headrig-cyber/`
- 源图：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Generative-P4\stranger-inputs\stranger_portrait_cyber.png`（1280×720）
- 4 轮已落盘真机缓存：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-SkullNB3-P5A\cyber-nb3-pack\.nb3-cache\{p1_body,p2_face,p3_hair,p4_eyes}\raw\`（注意：`crop_meta.json` 记录了 `head_box_orig` 和 `eyes_box_in_head1536`，请严格用 6000 点 SIFT 预乘 float32 RGBA 配准回原 `1280×720` 画布并核验 `qa/compare.jpg` 与原图完全零错位！）；
- 输出完整资产包至 `assets/v37/editorial/headrig-cyber/`（含 `manifest.json`、`headrig-project.json`、`parts/`、`sides/`、`qa/{compare.jpg,contact.jpg,rear_hair.png,rear_hair.json}`），并亲自查看 `qa/compare.jpg`、`qa/contact.jpg`、`qa/rear_hair.png` 核实：
  - 重合原图无重影错位；
  - `rear_hair.json` 中 `passed === true`、`missingPixels === 0`；
  - `parts.mouth`、`parts.headwearL/R`、`parts.eyeScleraL/R`、`parts.eyeIrisL/R`、`parts.eyeHighlightL/R`、`parts.eyeUpperLashL/R`、`parts.eyeLowerLashL/R`、`parts.browL/R`、`parts.hairFront`、`parts.hairSideL/R`、`parts.rearHair`、`parts.hairShadowPatch`、`parts.body`、`parts.faceBase`、`parts.background` **全部齐全且像素清晰！**
- 同步在 `tests/v37/EDITORIAL/nb3-gflow-split.test.ts` 追加 3 项回归测试：① 第 0 层 `.jpg` 背景图解析通过；② `--auto-fill-rear-hair` 智能补齐空洞通过而 `--strict-rear-hair` 仍报 `REAR_HAIR_GAP_BLOCKED`；③ `parts.mouth` 与左右 `headwearL/R` 切分写入 `manifest.json` 并通过 `assertHeadRigProject`！

## 4. 极轻自检（≤ 45 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts`
2. 核查 `assets/v37/editorial/headrig-cyber/qa/{compare.jpg,rear_hair.png}` 与总目录字节数（`<= 4.5 MB`）。
