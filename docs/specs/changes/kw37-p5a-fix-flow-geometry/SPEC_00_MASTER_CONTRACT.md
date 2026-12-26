# 开物 v3.7 · Phase 5A.1 流程与颅面几何缺陷彻底返工总契约（`kw37-p5a-fix-flow-geometry`）

Status: Done · 已 2× 高倍特写复审归档 @ b05bd94 · 2026-12-15 · 唯一基准分支 `kevincc/ctrl-kw37`（含错题 `SM-ERR-08 ~ SM-ERR-11`；主仓 `master @ 1143d0e` 与 v3.6 冻结区不动）

---

## 1. 返工根因与唯一目标（严格对应错题 `SM-ERR-08 ~ SM-ERR-11`）

Phase 5A 初版在用户目审中暴露出 **几何硬伤 + 视觉粗糙 + 假绿质检 + NB3/MCP 4 颗真机地雷**。本轮**暂停一切新功能与在线实跑**，先以 2 路 100% 物理互斥并发把**流程与之前全部硬伤**彻底修穿：

1. **路 01（`kw37p5a1-skull-body-hair-fix` · 双端 WebGL2 + C++20 D3D11 同源几何与美术根治）**：
   - **根治仰头鞋拔子/锥子马脸（`SM-ERR-09`）**：重构 `skull-surface.ts`、`headrig-deformer.ts` 与 C++ `headrig_mesh.cpp` 仰俯 3D 球面投影，仰头时下颌底缘与五官协同上抬并微收圆润弧线（不再把眼嘴推 `-76px` 而把下巴钉死在 `-9.7px`！），贴图模式 `faceBase` 同步协同抬升下颌绝不钉死 `v=1`，硬达标 **`0.72 <= pitchChinStretchRatio <= 1.18`** 且 **`upChinRatio = at(0,+23).depth / at(0,0).depth <= 1.06`**；
   - **根治歪头 22° 身体斜切露黑角（`SM-ERR-09`）**：把 `body`（含衣领、肩膀、背景）与头部 `roll` 刚性旋转彻底解耦——只有头部/五官/头发/耳坠绕头心做 `roll`，`body` 稳锁世界坐标肩颈与画布底缘（歪头 `±22°` 画布底边露黑角像素严格 **`=== 0 px`**，且 `neckSeamCrackPx` 保持严格 **`=== 0`**！）；
   - **删除刺眼粉红月牙外边（`SM-ERR-09`）**：永久移除向脸外强推 `28px` 的腮红粉 `headBackRim`，侧脸边缘干净利落无粉红肉边；
   - **重写光滑覆眉程序刘海（`SM-ERR-10`）**：废除 `for (i=-4..4)` 阶梯错落 `py = -256 + abs(i)*13` 锯齿矩形条与僵硬直角侧板条；改用统一光滑穹顶发冠 + 顺滑渐尖曲线刘海片（刘海尖真实垂落盖过眉毛下缘，令 **`bangsOverlapBrowRatio > 0.15`**，68% 透眉 / 28% 透睫毛 / 22% 动态额头投影真正叠在光滑刘海上！）+ 自然内扣弧线侧发；
   - **改善真实贴图（`layeredPack`）闭眼与唇线柔和度（`SM-ERR-10`）**：独立 `eyeUpperLash` 保持原画弯曲压下；缺独立睫毛或嘴层时改用柔和羽化眼睑与细腻过渡唇色，消除生硬塑料 2px 黑线感。
2. **路 02（`kw37p5a1-nb3-mcp-qa-flow-fix` · NB3 拆件流程 + 双端 MCP + 全闸高倍特写质检根治）**：
   - **修穿 `nb3-gflow-split.py` 4 颗真机必炸地雷（`SM-ERR-11`）**：
     1. 默认串行执行（`--concurrency 1`，废除并发抢同一 Playwright Profile 锁的 `ThreadPoolExecutor`）；
     2. 持久化断点目录 `<out-dir>/.nb3-cache/<stage>/` + **`--resume`** 断点续跑 + **`--stage p1_body|p2_face|p3_hair|p4_eyes|all`** 单轮执行（单轮失败绝不销毁前序已完成轮次的真实图层！）；
     3. 弹性层数解析与视觉语义归类（兼容模型省略空 `headwear` 或增减 1–2 个碎层，不再因为 `len(rows) != expected` 直接炸死，同时保留关键锚点 `face_base/body` 缺失与 `REAR_HAIR_GAP_BLOCKED` 硬阻断！）；
     4. 拆件完成后自动输出可直接渲染的 **`<out-dir>/headrig-project.json`**（通过 `assertHeadRigProject` 校验，直接送入 `kaiwu_motion.exe headrig-audit-sheet`、`rig-qa-matrix.mjs` 与离线工坊！）；
   - **升级双端 MCP（Rust `editorial_v2.rs`/`mcp_tools.rs` & TS `server.ts`，严守 `19 / 10 / 10` 零膨胀！）**：为 `nb3-split` 透传 `project`（复用 Flow 项目 ID）、`profile`、`resume`、`stage` 参数，返回结果附带 `projectJsonPath` 与 `cacheDir`；
   - **堵死 `rig-qa-metrics.mjs` 假绿漏洞 + 强制 2× 特写表（`SM-ERR-08`）**：
     - 将 `pitchChinStretchRatio ∈ [0.72, 1.18]`、`upChinRatio <= 1.06`、`bodyRollBottomGapPx === 0`、`bangsOverlapBrowRatio > 0.15`（非光头预设）全部加入硬阻断 `gates`；
     - `rig-qa-matrix.mjs` 强制自动生成 **2× 脸部与底边特写质检图 `qa-closeup-2x.png`**（6 格特写：正脸、左转 30°、仰头 23°、低头 -23°、左 Wink、歪头 22° 含底边），彻底消灭缩略图看漏眼！

---

## 2. 100% 物理互斥文件归属矩阵（两路并发，交集严格 = ∅）

| 序号 | 分支名 | 模型与档位（标准档） | 独占写入白名单 |
| :-: | :--- | :--- | :--- |
| 01 | `kw37p5a1-skull-body-hair-fix` | `codex / gpt-6.3-astra / high / default` | `packages/live2d-runtime/src/{skull-surface.ts,headrig-deformer.ts,headrig-stage.ts,headrig-export.ts}`, `native/kaiwu-motion-engine/src/{headrig_mesh.cpp,headrig_mesh.hpp,headrig_renderer.cpp,headrig_shaders_hlsl.hpp}`, `native/kaiwu-motion-engine/tests/engine_tests.cpp`, `tests/v37/EDITORIAL/{skull-headrig-dual.test.ts,headrig-deformer.test.ts}` |
| 02 | `kw37p5a1-nb3-mcp-qa-flow-fix` | `codex / gpt-6.3-astra / high / default` | `scripts/v37/motion/{nb3-gflow-split.py,sift-register-qa.py,rig-qa-metrics.mjs,rig-qa-matrix.mjs}`, `rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,main.rs}`, `packages/mcp-server/src/server.ts`, `scripts/v37/render-editorial-gallery.mjs`, `tests/v37/EDITORIAL/{nb3-gflow-split.test.ts,rig-qa-matrix.test.ts}` |

---

## 3. 严禁红线
- 严禁修改：`packages/live2d-runtime/src/physics-spring.ts`、`native/kaiwu-motion-engine/src/physics_spring.hpp`、`开物v3.7_知识与错题本_种子库.json`、主仓 `master @ 1143d0e`、v3.6 冻结区、宿主配置 `~/.gemini`/`~/.codex`、既有 Colab 会话、真实 Windows 桌面；
- 严禁 `import scipy`；严禁在自动化测试中调用真实在线 `gflow`（所有单测/联调通过 `--gflow-stub` 覆盖弹性层数/中断断点续跑/破洞阻断）；
- 共享构建缓存：`$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"`、`$env:CARGO_BUILD_JOBS = "4"`，临时日志外置 `$env:TEMP\kw37p5a1-verify\` 完工清空。
