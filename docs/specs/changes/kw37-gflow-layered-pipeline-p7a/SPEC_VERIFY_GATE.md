# Phase 7A 三层超轻验收门禁清单（`kw37-gflow-layered-pipeline-p7a`）

Status: In-Progress · 用户已审批开工 · 2026-12-15

## 1. Tier 0（每路合入后秒检 · 离线零额度 · ≤ 60s）
- **Wave 1 合入后**：
  1. `python -m py_compile scripts/v37/motion/gflow-layered-pipeline.py`（退出 0）
  2. `npx vitest run tests/v37/EDITORIAL/gflow-layered-pipeline.test.ts`（全部通过，含 stub 端到端、`GFLOW_AUTH_EXPIRED`、`--resume`、缺底限幅、孔洞风险、错题本 `SM-ERR-12`）
- **Wave 2 合入后**：
  1. `pnpm --filter @kaiwu/live2d-runtime typecheck`（退出 0）
  2. `npx vitest run tests/v37/EDITORIAL/layered-isolation.test.ts`（退出 0）

## 2. Tier 1（端到端全链路实机验证 · 管控总管收口 · 禁造假）
### 2.1 离线全自动门禁与边界回归（先过工程底座）
1. `node scripts/v37/boundaries/check.mjs` & `pnpm check:arch`（退出 0）
2. `npx vitest run tests/v37/EDITORIAL/gflow-layered-pipeline.test.ts tests/v37/EDITORIAL/layered-isolation.test.ts tests/v37/EDITORIAL/ccs-surface-dual.test.ts tests/v37/EDITORIAL/motion-chain.test.ts`（确保未破坏 Phase 6 任何能力）
3. 使用离线 `--gflow-stub` 高危孔洞合成图跑通 `gflow-layered-pipeline.py → build-layered-preview-html.mjs → verify-layered-isolation.mjs`，核验 `L0–L3` 全绿、4 项反作弊负测 4/4 拦截、单图对照拉扯 `> 0` 而分层版脸颊与孔洞变化均为 `0`。

### 2.2 真机 `gflow` Nano Banana 3 端到端链路实测（核心验收！）
1. 执行 `gflow auth status` 预检；若报 `GFLOW_AUTH_EXPIRED`（未登录 Flow App），**立刻 `ask` Master 请求用户刷新登录，绝不冒充真机**；
2. Flow 会话有效后，在干净隔离输出目录 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-LayeredPipeline-P7A\live-run\` 串行跑完 **1 张全新未调试原画的端到端真机实测**：
   - `gflow image t2i --model nano3 --aspect 16:9` 生图（记录真实耗时与 `sourceSha256`）；
   - `gflow image layers`（Nano Banana 3 Image Extract，0 Veo credits）动静拆层；
   - 按质检自动判断是否调用 `gflow image i2i --ref --model nano3` 遮挡补底；
   - 自动 SIFT/ECC 配准、发环透明孔洞 `RETR_CCOMP` 校验、缺底定级与锚点提取 → `layered-wallpaper.json` + `p7a_pipeline_layers_sheet.png`；
   - 打包自包含按 `D` 交互离线 HTML：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-LayeredPipeline-P7A\p7a_live_preview.html`；
   - 真机 Chrome（RX 6800 XT 硬件 WebGL2）执行 `verify-layered-isolation.mjs` 产出 `L0–L3` 实测数据、`p7a_isolation_3x_compare.png` 与 `p7a_isolation_compare_60fps.mp4`（`ffprobe` 独立验证 60fps 360 帧）。
3. **诚实瓶颈诊断必交件**：总管必须亲眼审看 `p7a_pipeline_layers_sheet.png`、每张透明层 PNG、发环孔洞特写与 3× 对比图，在 `D:\orca库\开物v3.7\build\Kaiwu-v3.7-LayeredPipeline-P7A\p7a-e2e-verification-report.json` 与 `index.html` 中如实披露：
   - 哪些环节全自动一次通过、哪些层存在 Banana 3 拆层碎边/孔洞粘连/配准残差/补底色差；
   - 若因 Banana 3 上游本身拆图存在真实瑕疵（如某张耳坠未单独分出或发环孔洞粘连），**必须如实记录为上游真实观察与 Phase 7B 优化输入，绝不手修原图冒充全自动！**

## 3. 保护区与架构不变式复核
- 空 diff 校验：`git diff <wave0>..HEAD -- packages/live2d-runtime/src/physics-spring.ts native/kaiwu-motion-engine/src/physics_spring.hpp "docs/v37/knowledge/开物v3.7_知识与错题本_种子库.json" apps/workbench native/ rust/` 必须全空！
- `D:\orca库\开物v3.7\build\月海鲸梦\` 原目录零变动；主仓 `master @ 1143d0e` 零变动；
- 严禁 `import scipy`；MCP 保持 `19/10/10`；既有 Colab 会话与用户桌面零触碰。
