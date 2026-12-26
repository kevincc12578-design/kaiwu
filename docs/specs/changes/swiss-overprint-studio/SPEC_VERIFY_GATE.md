# SPEC VERIFY GATE · 三层超轻量流水线门禁与反假绿清单

- **Spec Slug**: `swiss-overprint-studio`
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)
- **临时产物外置目录**：`$env:TEMP\kw-swiss-overprint-verify\`（严禁向仓库内提交任何测试截图或临时日志）

---

## 1. Tier 0 · 单路随到随检（每路 ≤ 30~60 秒）

由 `ctrl-swiss-overprint` 在对应分支合并进集成分支后立即执行，长输出重定向 `$env:TEMP\kw-swiss-overprint-verify\tier0-*.log`，只读退出码与最后 30 行：

| 合入路 | 靶向命令 | 通过标准 |
| :--- | :--- | :--- |
| `sw-core-analyzer` | `pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts` | 退出码 `0`，覆盖 OKLab 5 色提取、边缘/留白分析、4 内置配方校验与非法文档负测 |
| `sw-render-engine` | `pnpm exec vitest run demos/swiss-overprint-studio/tests/renderer.test.ts` | 退出码 `0`，覆盖 `computeBoundaryMask` 跨界像素提取、`computeBackdropMask` 蓝天键控与 `hitTestPosterElement` |
| `sw-studio-ui` | `node demos/swiss-overprint-studio/build.mjs` | 退出码 `0`，产出 `demos/swiss-overprint-studio/index.html` 与 `build/开物-现代主义套印海报工坊.html`，单文件体积 `< 3.5 MB` |

---

## 2. Tier 1 · 终局单次超轻联调（末路合入后仅跑 1 次，≤ 2 分钟）

以下 3 条现成靶向命令覆盖静态类型、核心单测、真 Chrome 无外网 E2E 穿刺与反例负测（修错后**只重跑失败项**）：

1. **全量 TS 严格类型检查**：
   ```powershell
   pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/main.ts
   ```
2. **核心算法全测**：
   ```powershell
   pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts
   ```
3. **真 Chrome 真入口 3 点穿刺 + 负测 + 实拍截图**：
   ```powershell
   node demos/swiss-overprint-studio/tests/verify-e2e.mjs --out-dir "$env:TEMP\kw-swiss-overprint-verify"
   ```
   `verify-e2e.mjs` 必须使用本机真实 Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）隔离临时用户目录（`userDataDir` 放 `$env:TEMP`，严禁污染用户 Chrome 配置），直接通过 `file:///` 协议冷打开离线单文件 `demos/swiss-overprint-studio/index.html`（完全模拟用户断网双击打开的真实入口！），并验证：
   - **穿刺 1 · 零外网 + 零报错 + 4 套内置作品真渲染**：
     - 拦截所有网络请求：外部 `http://`/`https://` 请求数严格为 `0`；
     - `console.error` 与 `pageerror` 严格为 `0`；
     - `document.fonts` 核验离线内联 `Space Grotesk` 成功加载（`status === 'loaded'`）；
     - 逐一点击 4 个内置样片按钮，校验主画布像素非单色、切换后画面哈希确实变化，并分别导出高清 PNG 到 `$env:TEMP\kw-swiss-overprint-verify\poster-<sampleId>.png`；
     - 实拍 `1440×900` 桌面工作台（`studio-desktop-1440.png`）与 `768×1024` 平板工作台（`studio-tablet-768.png`），校验 `scrollWidth <= clientWidth`。
   - **穿刺 2 · 异构上传图通用能力 + 2000×3000 印刷级 PNG 真解码 + 卷帘对比 + 标题修改**：
     - 现场在脚本内生成一张 600×900 全新异构彩色测试图（非 4 套内置样片，含青天/橙日/绿山/红塔）通过 `[data-testid="upload-photo-input"]` 真实上传；
     - 核验自动提取的新 5 色 Hex 与默认不同、主画布即时重绘、修改 `[data-testid="title-input"]` 为 `AUTUMN HORIZON`、切换 `[data-testid="compare-toggle"]` 均正常生效；
     - 触发 `[data-testid="export-png-2k"]` 真实导出，读取下载/生成的 PNG 二进制头（`\x89PNG`）与 IHDR 宽高，**硬断言宽度 === `2000`、高度 === `3000`、字节数 > `150000`**，保存至 `poster-custom-upload.png`。
   - **穿刺 3 · 合成反例负测（防静默降级）**：
     - 向 `[data-testid="upload-photo-input"]` 投喂损坏字节文件 `broken.png` → 断言 `[data-testid="studio-status"]` 的 `data-status-code === "IMG_DECODE_FAILED"`，且主画布保留先前有效画面不崩溃；
     - 向 `[data-testid="import-json-input"]` 投喂非法 schema JSON `{"schemaVersion":"9.9.9","palette":{"primary":"bad"}}` → 断言 `data-status-code === "DOC_SCHEMA_INVALID"`。
   - **红线核验**：
     - 核查 `git diff --name-only master` 仅包含 `demos/swiss-overprint-studio/` 与 `docs/specs/changes/swiss-overprint-studio/`，未改动任何 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json` 或 `pnpm-lock.yaml`。

4. **亲眼视觉审图门禁（由 `ctrl-swiss-overprint` 执行）**：
   - 使用 `read_file` 审看 `studio-desktop-1440.png`、`studio-tablet-768.png`、`poster-bridge-maples.png`、`poster-window-cat.png`、`poster-ginkgo-eaves.png`、`poster-alpine-steeple.png`、`poster-custom-upload.png`，确认视觉构图、跨界材质突变、细线、纸纹与标题排版全部达到高审美标准。

---

## 3. Tier 2 · 发版重门禁（默认永久跳过）

全仓 `pnpm test`、`pnpm test:rust`、`pnpm check:arch`、`pnpm verify:gate` 等历史重回归默认跳过（本需求隔离在 `demos/swiss-overprint-studio/` 零触碰核心包）。

---

## 4. 若启用独立 Codex 验收的约束栏（本轮默认由 Neon 总控直接执行）

若任何环节需要额外派 Codex 抽检：强制 `--agent codex --model gpt-6.3-astra --effort low`（封顶 `medium`），标准服务档 `service_tier = "default"`、`fast_mode = false`，单轮硬控 ≤ 2 分钟，严禁现造验收工程或复制仓，Fail-Fast，仅交 ≤ 15 行结果表。

---

## 5. 诚实分栏回执模板（三栏独立归因）

| 核验维度 | 真实命令 / 入口 | 退出码 / 结果 | 关键实测数 |
| :--- | :--- | :---: | :--- |
| ① 源数据与渲染实测事实 | `tsc` / `vitest` / `build.mjs` / `verify-e2e.mjs (file:///)` | `0 / PASS` | 单测数、HTML 大小、0 外链、2000×3000 PNG 字节 |
| ② 视觉审美与排版审图提示 | `read_file` 实拍 7 图（桌面/平板/4内置+1上传海报） | `PASS / ADVISORY` | 构图均衡、跨界剪影清晰度、留白与对齐观感 |
| ③ 负测与系统报错码核验 | 损坏图片 + 非法 JSON 投喂 | `0 / PASS` | `IMG_DECODE_FAILED` + `DOC_SCHEMA_INVALID` |
