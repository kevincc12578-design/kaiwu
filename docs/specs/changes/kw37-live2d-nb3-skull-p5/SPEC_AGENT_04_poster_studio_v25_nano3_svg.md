# SPEC AGENT 04 · 现代主义套印海报工坊 v2.5（Nano Banana 3 × 原生 2:3 × 0 积分分层 SVG）

- **Worker Branch**: `p5-poster-v25`（基准：主仓 `master @ 1143d0ee`，**严禁与 `ctrl-kw37` 混分支！**）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

基于实核升级到位的本机 **`gflow 0.118.0`**，将主仓已交付的现代主义套印海报工坊 `demos/swiss-overprint-studio/` 升级至 **v2.5 满血版**：
1. 全面支持 **`nano3`（Nano Banana 3 / `BELUGA_THINKING_MED`，设为默认推荐）**、**原生 `2:3` 竖幅比例**、`--thinking-level (low|medium|high)`，并在 UI 明确标注 `nano-pro` 将于 `2026-12-22` 退役；
2. 接入 **0 积分 `gflow image svg`**（`POST /api/gflow/generate-svg`）：一键从当前照片生成结构化分层 SVG 现代主义海报，后端强制 XSS 清洗（剥离 `<script>` 与 `on*=` 危险属性，若检出则记录 `SVG_XSS_STRIPPED`），前端支持直接在画室中**预览分层 SVG、原地双击/侧栏改写任意 `<text>` 标题文字、切换显隐图层，并无损导出洁净 `.svg` 或光栅化 `2000×3000` PNG**！

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - 现有 v2 源码：`demos/swiss-overprint-studio/{studio-server.mjs,src/types.ts,src/presets.ts,src/ui.ts,src/main.ts,src/styles.css,build.mjs,tests/server.test.ts,tests/verify-e2e.mjs}`
- **独占写入白名单（主仓 `master` 基线，严禁触碰其他文件）**：
  - `demos/swiss-overprint-studio/studio-server.mjs`
  - `demos/swiss-overprint-studio/src/types.ts`
  - `demos/swiss-overprint-studio/src/presets.ts`
  - `demos/swiss-overprint-studio/src/ui.ts`
  - `demos/swiss-overprint-studio/src/main.ts`
  - `demos/swiss-overprint-studio/src/styles.css`
  - `demos/swiss-overprint-studio/build.mjs`
  - `demos/swiss-overprint-studio/tests/server.test.ts`
  - `demos/swiss-overprint-studio/tests/verify-e2e.mjs`
- **严禁触碰黑名单**：
  - 严禁在本分支提交 `demos/swiss-overprint-studio/index.html`（由总控合并验证后统一构建提交）；
  - 严禁修改 `src/analyzer.ts`、`src/renderer.ts`、`assets/*`、`packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`。

---

## 3. 现状与已实核命令锚点

- `demos/swiss-overprint-studio/studio-server.mjs`（L1–329）：当前仅允许 `model ∈ ['nano2','nano-pro','nano2-lite']` 与 `aspect ∈ ['3:4','9:16','1:1','4:3']`，未传 `--thinking-level`，无 `/api/gflow/generate-svg`。
- 已实核 `gflow 0.118.0` 命令：
  - `gflow image i2i <PROMPT> --ref <PATH> --model nano3 --aspect 2:3 --thinking-level <low|medium|high> --count <1|2> --out <DIR> [--project <ID>] --json`
  - `gflow image svg <PROMPT> --image <PATH> --aspect <3:4|1:1|9:16|16:9|4:3> --embed --out-dir <DIR> [--project <ID>] --json`（`0 Veo credits`；注意 `gflow image svg` 支持的比例为 `1:1|9:16|16:9|3:4|4:3`，传 `2:3` 时自动映射为 `3:4` 或省略让 CLI 按 `--image` 自动推导！）。

---

## 4. 零省略升级契约与安全红线

1. **桥接服务升级（`studio-server.mjs`）**：
   - `/api/gflow/generate` 接受 `model: 'nano3' | 'nano2' | 'nano2-lite' | 'nano-pro'`、`aspect: '2:3' | '3:4' | '9:16' | '1:1' | '4:3'`、`thinkingLevel?: 'low' | 'medium' | 'high'`；传给 `gflow image i2i` 时若 `thinkingLevel` 存在则追加 `['--thinking-level', thinkingLevel]`；
   - 新增 `POST /api/gflow/generate-svg`：
     - 请求 JSON：`{ imageDataUrl: string, prompt: string, aspect?: '3:4' | '1:1' | '9:16' | '16:9' | '4:3' | 'auto', projectId?: string | null }`；
     - 同样校验图片魔数与 `<= 15 MB`（失败报 `400 GFLOW_BAD_IMAGE`）；
     - 后台安全 `spawn` `['image', 'svg', prompt, '--image', refPath, '--embed', '--out-dir', outDir, ...(aspect && aspect !== 'auto' ? ['--aspect', aspect] : []), ...(projectId ? ['--project', projectId] : []), '--json']`；
     - 读取生成的 `.svg` 后**强制执行安全清洗 `sanitizeSvg(rawSvg)`**：剥离 `<script...></script>`、`<foreignObject...>`、`javascript:` URI 与所有 `on[a-z]+\s*=` 属性，返回 `{ svgText, sanitized: boolean, strippedCount: number, textNodes: Array<{ index: number, text: string }>, bytes: number }`；在 `/api/gflow/job/:id` 中与位图作业共享同一套异步轮询与取消机制！
2. **前端工坊 v2.5 升级（`src/types.ts`, `src/presets.ts`, `src/ui.ts`, `src/main.ts`, `src/styles.css`）**：
   - 模型下拉默认选中 `nano3`（「Nano Banana 3 · 推荐」），比例默认选中 `2:3`（「2:3 · 原生海报竖幅」），新增 `[data-testid="ai-thinking-select"]`（`low` / `medium` 默认 / `high`）；`nano-pro` 选项显示「Nano Banana Pro（12-22 退役）」；
   - 新增按钮 `[data-testid="ai-generate-svg-btn"]`「✦ 0 积分生成可编辑分层 SVG 海报」；
   - 收到分层 SVG 后：展示简洁 SVG 编辑抽屉 `[data-testid="svg-layer-editor"]`，列出全部 `<text>` 节点输入框（改动即实时刷新 SVG 预览），支持 `[data-testid="export-svg-btn"]` 导出洁净 `.svg` 以及将编辑后的 SVG 光栅化导出 `2000×3000` PNG；若后端 `strippedCount > 0`，在 `[data-testid="studio-status"]` 明确记录 `data-status-code="SVG_XSS_STRIPPED"` 提示已剥离不安全脚本！
3. **测试升级（`tests/server.test.ts`, `tests/verify-e2e.mjs`）**：
   - `server.test.ts` 新增：`nano3 + 2:3 + thinkingLevel=high` 参数传递断言、`POST /api/gflow/generate-svg` 正常闭环断言、以及 stub 吐出带 `<script>alert(1)</script>` 恶意 SVG 时强制清洗且 `strippedCount >= 1` 的负测；
   - `verify-e2e.mjs` 扩充覆盖：`nano3 + 2:3` 生成、点击 `ai-generate-svg-btn` 生成分层 SVG、修改 `<text>` 节点并导出洁净 `.svg` 与 `2000×3000` PNG、同时保留原有双入口（`127.0.0.1` + `file:///`）全部断言与负测。

---

## 5. 逐步施工步骤

1. 升级 `studio-server.mjs`（支持 `nano3`/`2:3`/`thinkingLevel` + `POST /api/gflow/generate-svg` + `sanitizeSvg`）。
2. 升级 `src/types.ts`、`src/presets.ts`、`src/ui.ts`、`src/main.ts`、`src/styles.css`（新增模型/比例/思考档、SVG 分层预览与文本原地改写、SVG 导出）。
3. 检查 `build.mjs` 兼容并更新 `tests/server.test.ts` 与 `tests/verify-e2e.mjs`。

---

## 6. 严禁事项（Don'ts）

- 严禁在未清洗 XSS 的情况下把生成 SVG 用 `innerHTML` 直接塞进 DOM！
- 严禁在自动化测试中调用真实 `gflow` 生图/SVG（必须用 `--gflow-stub`）。
- 严禁修改白名单外任何文件或提交 `index.html`。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
node --check demos/swiss-overprint-studio/studio-server.mjs
pnpm exec vitest run demos/swiss-overprint-studio/tests/server.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 9 文件，向总控 `ctrl-poster-v25` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、2 条自检退出码与单测数、风险提示（无则 `None`）。
