# SPEC AGENT 01 · 本机 gflow 桥接服务与一键启动器

- **Worker Branch**: `sw2-gflow-bridge`
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort medium`（标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

构建零第三方依赖的本地 Node HTTP 桥接服务 `demos/swiss-overprint-studio/studio-server.mjs`、Windows 一键启动器 `demos/swiss-overprint-studio/Start-Studio.cmd`，以及涵盖真实只读 `gflow` 探测（0 积分消耗）与 stub 异步生图/取消/错误码负测的单元测试 `demos/swiss-overprint-studio/tests/server.test.ts`。

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/swiss-overprint-studio-v2/SPEC_00_MASTER_CONTRACT.md`
- **独占写入白名单（严禁写入其他任何文件）**：
  - `demos/swiss-overprint-studio/studio-server.mjs`
  - `demos/swiss-overprint-studio/Start-Studio.cmd`
  - `demos/swiss-overprint-studio/tests/server.test.ts`
- **严禁触碰黑名单**：
  - 严禁创建或修改 `src/*`、`build.mjs`、`index.html`、`tests/analyzer.test.ts`、`tests/renderer.test.ts`、`tests/verify-e2e.mjs`；
  - 严禁触碰 `packages/`、`apps/`、`rust/`、`ctrl-kw37/`、`package.json`、`pnpm-lock.yaml`。

---

## 3. 现状与已实核的依赖锚点

- Node.js v24.20.0（原生 ESM `node:http`、`node:child_process`、`node:fs`、`node:path`、`node:os`、`node:crypto`、`node:url`）。
- 本机已实核安装 `C:\Users\admin\.local\bin\gflow.exe`（v0.114.0，已加入 `PATH`）：
  - 只读健康与积分：`gflow credits user --json`（环境变量 `GFLOW_CLI_UPDATE_CHECK=0`）
  - 只读项目清单：`gflow project list --limit 15 --json`
  - 真实图生图：`gflow image i2i <PROMPT> --ref <LOCAL_IMG_PATH> --model <nano2|nano-pro|nano2-lite> --aspect <3:4|9:16|1:1|4:3> --count <1|2> --out <JOB_OUT_DIR> [--project <PROJECT_ID>] --json`
- **严禁传 `--aspect 2:3`**（`gflow` 仅支持 `3:4 | 9:16 | 1:1 | 4:3 | 16:9`）。

---

## 4. 零省略桥接服务契约与假 API 熔断条款

### 4.1 `demos/swiss-overprint-studio/studio-server.mjs`
同时支持两类调用：
1. **模块导入导出**（供 `server.test.ts` 与 `verify-e2e.mjs` 编程式启动与优雅关闭）：
   ```js
   export async function startStudioServer(options?: {
     host?: string;        // default '127.0.0.1'
     port?: number;        // default 4388, 0 = ephemeral port
     htmlPath?: string;    // default sibling index.html
     gflowBin?: string;    // default process.env.GFLOW_BIN || 'gflow'
     gflowStub?: string | null; // optional path to node script simulating gflow CLI for tests ONLY
     jobTimeoutMs?: number; // default 180000
     tempRoot?: string;    // default path.join(os.tmpdir(), 'kaiwu-swiss-studio-jobs')
   }): Promise<{
     server: http.Server;
     host: string;
     port: number;
     baseUrl: string;
     close: () => Promise<void>;
   }>;
   ```
2. **CLI 直接运行**（通过 `import.meta.url` 主入口判断）：
   - 解析 `--port <n>`（默认 `4388`）、`--no-open`、`--gflow-bin <path>`、`--gflow-stub <path>`；
   - 启动监听后打印明确单行 JSON 就绪信号 `{"ready":true,"url":"http://127.0.0.1:<port>/","port":<port>,"mode":"live"|"stub"}`；
   - 若未传 `--no-open`，在 Windows 下用 `spawn('cmd', ['/c', 'start', '', baseUrl], { detached: true, stdio: 'ignore' }).unref()` 自动用默认浏览器打开工坊。

### 4.2 精确路由与安全边界（严格落实 `SPEC_00` 第 3.1 节）
- **绑定安全**：仅监听 `127.0.0.1`（拒绝 `0.0.0.0`）。
- **受控 CORS**：仅当请求 `Origin` 为 `'null'` 或匹配 `/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/` 时设置 `Access-Control-Allow-Origin: <origin>`、`Access-Control-Allow-Methods: GET, POST, OPTIONS`、`Access-Control-Allow-Headers: Content-Type`，并响应 `OPTIONS` 为 `204`。
- **路由实现**：
  1. `GET /`：读取并返回 `htmlPath`（若尚未编译则友好返回 404 提示运行 `node demos/swiss-overprint-studio/build.mjs`）。
  2. `GET /api/health`：`{ ok: true, bridgeVersion: '2.0.0', port, mode: gflowStub ? 'stub' : 'live' }`。
  3. `GET /api/gflow/status`：
     - 用 `spawn` 数组参数（**严禁 `shell: true` 拼接命令**！）运行 `credits user --json`（15s 超时）与 `project list --limit 15 --json`（10s 超时），环境变量 `GFLOW_CLI_UPDATE_CHECK=0`；
     - 当 `gflow` 找不到（`ENOENT`）：返回 `{ ok: false, available: false, authenticated: false, ..., errorCode: 'GFLOW_NOT_FOUND', remediation: '请确认本机已安装 gflow 并加入 PATH' }`；
     - 当 `gflow` 输出含 `auth-expired` / `AuthExpiredError` / `google_session_only` / `401` 或 `authenticated === false`：返回 `{ ok: false, available: true, authenticated: false, ..., errorCode: 'GFLOW_AUTH_EXPIRED', remediation: '在终端运行 gflow auth login --profile <profile>' }`；
     - 成功时返回 `ok: true, available: true, authenticated: true, profile, email, credits, defaultProjectId: projects[0]?.project_id ?? null, projects: [...], errorCode: null`。
  4. `POST /api/gflow/generate`：
     - 限制请求体 `<= 22 MB`（对应 base64 后约 15 MB 原图）；
     - 严格校验 `model ∈ ['nano2','nano-pro','nano2-lite']`、`aspect ∈ ['3:4','9:16','1:1','4:3']`、`count ∈ [1, 2]`、非空 `prompt`（长度 ≤ 6000）；否则 `400` + `GFLOW_BAD_PARAMS`；
     - 严格解析 `imageDataUrl` 并校验二进制魔数（PNG `\x89PNG` / JPEG `\xFF\xD8\xFF` / WebP `RIFF....WEBP`）且解码体积 `<= 15 MB`；非法返回 `400` + `GFLOW_BAD_IMAGE`；
     - 为作业创建隔离目录 `<tempRoot>/<jobId>/`，写入参考图 `ref.<ext>` 与输出子目录 `out/`，立即返回 `202 { ok: true, jobId, state: 'running' }`；
     - 后台安全 `spawn`（若传 `gflowStub` 则执行 `process.execPath` `[gflowStub, ...args]`，否则执行 `gflowBin` `args`）：
       `['image', 'i2i', prompt, '--ref', refPath, '--model', model, '--aspect', aspect, '--count', String(count), '--out', outDir, ...(projectId ? ['--project', projectId] : []), '--json']`；
     - 完成后结合 stdout JSON 解析的产物路径与扫描 `outDir` 内的 `.png`/`.jpg`/`.webp` 文件（按文件名排序去重），读取二进制并解析 PNG/JPEG 宽高，构造 `{ index, mimeType, dataUrl, width, height, bytes }` 列表；若非 0 退出或无生成图片，精确分类为 `GFLOW_AUTH_EXPIRED` 或 `GFLOW_EXEC_FAILED` 并附带真实错误尾行与 `remediation`；
     - 超时（默认 `jobTimeoutMs`）自动强杀子进程并置 `state: 'failed', errorCode: 'GFLOW_EXEC_FAILED'`；
     - 内存作业表最多保留最近 20 个已完成作业，并在关闭服务时自动 kill 所有运行中子进程与清理临时目录。
  5. `GET /api/gflow/job/:jobId`：返回 `SPEC_00` 第 3.1 节精确 JSON；未知 `jobId` 返回 `404`。
  6. `POST /api/gflow/cancel/:jobId`：若运行中则终止子进程并置 `state: 'cancelled'`，返回 `200`。

### 4.3 `demos/swiss-overprint-studio/Start-Studio.cmd`
简洁可靠的 Windows 批处理双击启动器（UTF-8 / ASCII 安全注释防乱码）：
- 自动定位自身同级或仓库 `demos\swiss-overprint-studio\studio-server.mjs`（支持既可放在 `demos\swiss-overprint-studio\` 也可被 `build.mjs` 复制到 `build\启动-现代主义海报工坊(含AI重绘).cmd` 双位置运行！）；
- 检查 `node -v`，设置 `GFLOW_CLI_UPDATE_CHECK=0`，运行 `node "<serverPath>" --port 4388`，保留窗口方便用户查看实时日志与按 `Ctrl+C` 停止。

### 4.4 假 API 熔断条款
若本机 `gflow` 返回格式与预期不符，立即 `ask` `ctrl-swiss-v2`，严禁静默吞错或伪造假成功。

---

## 5. 逐步施工步骤

1. 编写 `demos/swiss-overprint-studio/studio-server.mjs`（含完整安全校验、CORS、真实 `gflow` `spawn`、stub 钩子、PNG/JPEG 尺寸读取、异步作业与超时/取消控制）。
2. 编写 `demos/swiss-overprint-studio/Start-Studio.cmd`（支持从仓库 `demos/swiss-overprint-studio/` 与 `build/` 两个位置双击都能准确找到 `studio-server.mjs` 启动）。
3. 编写 `demos/swiss-overprint-studio/tests/server.test.ts`（在 `os.tmpdir()` 隔离临时目录中测试，绝不消耗真实 `gflow` 积分！）：
   - 测试 1：真实只读探测 `/api/gflow/status`（若本机有 `gflow.exe`，断言返回完整结构化 JSON、无未捕获异常、且当 `authenticated === true` 时 `typeof credits === 'number'`）；
   - 测试 2：使用隔离临时 `--gflow-stub` 启动服务，验证 `POST /api/gflow/generate` 投喂真实小 PNG → 轮询 `GET /api/gflow/job/:id` 直至 `succeeded` → 校验返回 2 张带合法 `data:image/png;base64,` 与精确宽高的图片；
   - 测试 3：使用慢速 stub 测试 `POST /api/gflow/cancel/:id` 立即取消并确认状态变为 `cancelled`；
   - 测试 4（负测）：投喂损坏图片字节 → 返回 `400` + `GFLOW_BAD_IMAGE`；投喂非法比例 `"2:3"` → 返回 `400` + `GFLOW_BAD_PARAMS`；模拟 `auth-expired` stub → 返回 `state: 'failed'` + `errorCode: 'GFLOW_AUTH_EXPIRED'` 且包含 `remediation`；
   - 所有用例在 `afterEach` 完整 `await close()` 并清理临时目录。

---

## 6. 严禁事项（Don'ts）

- 严禁在测试中触发真实收费/扣积分的 `gflow image i2i`！
- 严禁使用 `shell: true` 或字符串拼接命令调用 `gflow`。
- 严禁监听 `0.0.0.0` 或返回 `Access-Control-Allow-Origin: *`。
- 严禁修改白名单外任何文件。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
node --check demos/swiss-overprint-studio/studio-server.mjs
pnpm exec vitest run demos/swiss-overprint-studio/tests/server.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 3 文件，向 `ctrl-swiss-v2` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件、2 条自检退出码与单测数、风险提示（无则 `None`）。
