# SPEC VERIFY GATE · Phase 5 全量超轻量三层门禁与反假绿清单

- **Spec Slug**: `kw37-live2d-nb3-skull-p5`
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)
- **外置临时证据目录**：`$env:TEMP\kw37-p5-verify\`（严禁落入任何 Git 工作区）

---

## 1. Tier 0 · 单路随到秒检（每路 ≤ 30~60 秒）

长日志统一重定向 `$env:TEMP\kw37-p5-verify\tier0-<branch>.log`，只读退出码与最后 30 行：

| 路号 | 分支 | 靶向命令 | 硬通过标准 |
| :--- | :--- | :--- | :--- |
| 01 | `p5-skull-webgl2` | `pnpm exec vitest run tests/v37/EDITORIAL/skull-surface-webgl2.test.ts` | 退出 `0`：远侧眼宽比 `0.45..0.68`、防折叠 `>= 0.35*w0`、9 轴四角双线性合成、6DoF 颈缝 `0.00px` |
| 02 | `p5-physics-track-lip` | `pnpm exec vitest run tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts` | 退出 `0`：可 Seek 随机跳转误差 `< 1e-6`、One-Euro 静止抑制 > 85%、FFT 擦音抑制开度 & `MEDIAPIPE_MODEL_MISSING` 负测 |
| 03 | `p5-gflow-nb3-split` | `pnpm exec vitest run tests/v37/EDITORIAL/nb3-gflow-split.test.ts` | 退出 `0`：stub 4 轮拆件 + SIFT 缩放旋转恢复误差 `< 1.5px` + 合成人脸破洞触发 `REAR_HAIR_GAP_BLOCKED` |
| 04 | `p5-poster-v25` | `node demos/swiss-overprint-studio/build.mjs` + `pnpm exec vitest run demos/swiss-overprint-studio/tests/server.test.ts` | 退出 `0`：支持 `nano3` / `2:3` / `thinkingLevel` / `/api/gflow/generate-svg` + XSS `<script>` 清洗负测 |
| 05 | `p5-native-pet-holo` | `powershell -File native/kaiwu-motion-engine/scripts/build.ps1` + `native/kaiwu-motion-engine/bin/engine_tests.exe` + `pnpm exec vitest run tests/v37/EDITORIAL/holo-card-pet.test.ts` | 退出 `0`：C++ 编译 0 错、`kaiwu_motion.exe pet --dry-run` 退出 `0`、全息闪卡离线 HTML 0 外链 |
| 06 | `p5-mcp-workbench` | `pnpm --filter @kaiwu/live2d-runtime typecheck` + `pnpm --filter @kaiwu/mcp-server typecheck` + `cargo test --manifest-path rust/Cargo.toml -p kaiwu-cli mcp_tools` | 退出 `0`：MCP 工具数严格守住 `Full = 19 / Legacy = 10` |
| 07 | `p5-rig-qa-skill` | `pnpm exec vitest run tests/v37/EDITORIAL/rig-qa-matrix.test.ts` | 退出 `0`：6 项几何指标求值与阈值判据通过，合成头颈断裂反例被硬拦截 |

---

## 2. Tier 1 · 每波终局单次超轻联调（≤ 2~3 分钟，修错只复测失败项）

### 2.1 Wave 1B 终局联调（主仓 `master` · 海报工坊 v2.5）
1. `pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/main.ts`
2. `pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts demos/swiss-overprint-studio/tests/server.test.ts`
3. `node demos/swiss-overprint-studio/tests/verify-e2e.mjs --out-dir "$env:TEMP\kw37-p5-verify\poster-v25"`
   - **3 点穿刺**：① `127.0.0.1` 桥接态用 `nano3` + 原生 `2:3` + `thinkingLevel=high` 跑通 stub 生图并导出 `2000×3000` PNG；② 触发 `generate-svg` 接收分层 SVG，原地修改 `<text>` 标题并导出洁净 SVG + PNG；③ 负测：SVG 注入 `<script>alert(1)</script>` 被清洗并报 `SVG_XSS_STRIPPED`，断网 `file:///` 显式报 `AI_BRIDGE_OFFLINE`。

### 2.2 Wave 2 终局联调（`ctrl-kw37` · Live2D 全链路）
1. **全量核心引擎单测**：
   ```powershell
   pnpm exec vitest run tests/v37/EDITORIAL/skull-surface-webgl2.test.ts tests/v37/EDITORIAL/physics3-tracking-lipsync.test.ts tests/v37/EDITORIAL/nb3-gflow-split.test.ts tests/v37/EDITORIAL/holo-card-pet.test.ts tests/v37/EDITORIAL/rig-qa-matrix.test.ts tests/v37/EDITORIAL/headrig-deformer.test.ts tests/v37/EDITORIAL/headrig-pendulum.test.ts tests/v37/EDITORIAL/webgl-live2d.test.ts
   ```
2. **真 Chrome + RX 6800 XT WebGL2 Rig QA 矩阵实拍穿刺**：
   ```powershell
   node scripts/v37/motion/rig-qa-matrix.mjs --preset silver-frost --out-dir "$env:TEMP\kw37-p5-verify\rig-qa"
   ```
   - 核验产出 `qa-matrix-5x5.png`、`qa-expressions-strip.png`、`qa-metrics.json`（`neckSeamCrackPx === 0`、`0.45 <= farEyeWidthRatio <= 0.72`、0 console/pageerror、0 外部网络请求）；
   - 核验 `kaiwu_motion.exe pet --project <tempProject> --dry-run` 退出码 `0`（不弹窗不改用户真桌面）；
   - 核验 MCP 契约红线：`KAIWU_V37_MCP=1` 列出精准 `19` 工具、默认兼容模式 `10` 工具；
   - 核验负测反例：`REAR_HAIR_GAP_BLOCKED`、`MEDIAPIPE_MODEL_MISSING`、`GFLOW_AUTH_EXPIRED` 全部显式阻断。
3. **亲眼视觉审图（不可跳过）**：
   - 总控使用 `read_file` 审看 `qa-matrix-5x5.png`、`qa-expressions-strip.png`、全息闪卡实拍截图与 `rear_hair.png` 质检卡。

---

## 3. Tier 2 · 发版重门禁（默认永久跳过）

全仓 `pnpm test`、Rust 全 workspace 重编、31 套 v3.6 历史双轨回归与 Release 全量打包仅在用户明确要求封板时执行。

---

## 4. 三栏诚实回执模板

| 核验维度 | 真实命令 / 入口 | 退出码 | 关键实测数 |
| :--- | :--- | :---: | :--- |
| ① 源数据与引擎实测 | `vitest` / `tsc` / `engine_tests.exe` / `rig-qa-matrix.mjs` | `0 / PASS` | 单测数、6 项几何实测指标、离线包体积与 0 外链 |
| ② 视觉审图提示 | `read_file` 亲审 5×5 矩阵、六口型条、闪卡与海报 SVG/PNG | `PASS / ADVISORY` | 15° 远眼收缩、下颌线条、睫毛贴合与排版观感 |
| ③ 负测与显式报错码 | 破洞后发、缺失 MediaPipe 权重、SVG XSS、断连桥接 | `0 / PASS` | `REAR_HAIR_GAP_BLOCKED` / `MEDIAPIPE_MODEL_MISSING` / `SVG_XSS_STRIPPED` / `AI_BRIDGE_OFFLINE` |
