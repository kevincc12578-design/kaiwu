# SPEC VERIFY GATE · v2 混合工坊三层超轻门禁与双入口穿刺清单

- **Spec Slug**: `swiss-overprint-studio-v2`
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)
- **临时产物外置目录**：`$env:TEMP\kw-swiss-v2-verify\`（严禁落入仓库）

---

## 1. Tier 0 · 单路随到秒检（≤ 30~60 秒）

| 合入路 | 靶向命令 | 通过标准 |
| :--- | :--- | :--- |
| `sw2-gflow-bridge` | `pnpm exec vitest run demos/swiss-overprint-studio/tests/server.test.ts` | 退出码 `0`：真实只读 `gflow` 探测（0 积分消耗）+ stub 异步生图/取消 + `GFLOW_BAD_IMAGE` / `GFLOW_AUTH_EXPIRED` 负测全绿 |
| `sw2-render-presets` | `pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts` | 退出码 `0`：v1/v2 Schema 兼容、平滑双色丝网版画零碎渣、AI 精修渲染与 `buildGflowCooperPrompt` 全绿 |
| `sw2-studio-ui` | `node demos/swiss-overprint-studio/build.mjs` | 退出码 `0`：单文件 `index.html`（含 4 原图 + 4 AI 成品 + 3 离线字体，体积 `< 4.5 MB`、`0` 外链）及 `build/` 下 HTML + `.cmd` 双入口同步生成 |

---

## 2. Tier 1 · 终局单次超轻联调（≤ 2 分钟，修错仅复测失败项）

1. **严格类型检查**：
   ```powershell
   pnpm exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck demos/swiss-overprint-studio/src/main.ts
   ```
2. **全量核心单测（分析器 + 渲染器 + gflow 桥接）**：
   ```powershell
   pnpm exec vitest run demos/swiss-overprint-studio/tests/analyzer.test.ts demos/swiss-overprint-studio/tests/renderer.test.ts demos/swiss-overprint-studio/tests/server.test.ts
   ```
3. **真 Chrome 双入口 3 点穿刺 + 负测 + 实拍审图**：
   ```powershell
   node demos/swiss-overprint-studio/tests/verify-e2e.mjs --out-dir "$env:TEMP\kw-swiss-v2-verify"
   ```
   必须覆盖两个真实用户入口：
   - **入口 A · `http://127.0.0.1:<port>/`（本地 AI 桥接模式，带 `--gflow-stub` 隔离生图桩 + 真实 `gflow` 健康端点检查）**：
     - 穿刺 1：打开工坊默认进入 `ai-studio` 模式，4 套封神 AI 成品正常切换，卷帘对比显示原图与 AI 成品差异，开启「底栏重排标题」输入 `SILENT HARBOR` 并导出 `2000×3000` PNG（IHDR 实解 `2000×3000`，字节 > `200000`）；
     - 穿刺 2：上传全新合成测试图 → 点击 `[data-testid="ai-generate-btn"]` → 走真实 `/api/gflow/generate` + `/api/gflow/job/:id` 轮询闭环 → 接收 stub 返回的 2 张候选图并能点选切换 → 导出 `2000×3000` PNG；
     - 穿刺 3：切换至 `[data-testid="mode-btn-local-collage"]` 纯离线重做模式，实拍 `bridge-maples` 与 `alpine-steeple`（核验非矩形大裁切与平滑双色丝网版画）；
     - 实拍 `1440×900` 桌面态、`1440×900` 卷帘对比态、`768×1024` 平板态（断言 `scrollWidth <= clientWidth`）。
   - **入口 B · `file:///.../demos/swiss-overprint-studio/index.html`（断网直接双击纯离线入口）**：
     - 断言外部 `http://`/`https://` 请求（除探测本机不存在桥接端口的探活外，零外网资源加载，零未捕获 `pageerror`）；
     - 断言 `[data-testid="gflow-status-badge"]` 显式呈 `data-bridge-state="offline"`，点击 AI 生成按钮后显式暴露 `data-status-code="AI_BRIDGE_OFFLINE"`，**严禁静默降级或空白卡死**；
     - 负测反例：投喂损坏文件 `broken.png` → `IMG_DECODE_FAILED`；投喂非法 JSON → `DOC_SCHEMA_INVALID`。
4. **亲眼视觉审图（`ctrl-swiss-v2` 用 `read_file` 必检 6 张实拍图）**。

---

## 3. Tier 2 · 全仓重门禁（默认跳过）

全仓 `pnpm test`、`pnpm test:rust`、`pnpm verify:gate` 默认跳过。
