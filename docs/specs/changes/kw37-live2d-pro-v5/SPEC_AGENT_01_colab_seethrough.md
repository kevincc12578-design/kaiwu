# 施工单 01：Colab GPU See-Through 自动拆层管线 + MCP 18 工具升级（`kw37v5-colab-seethrough`）

## 1. 任务目标与模型约束
- **唯一目标**：打造一键可复用的 **Google Colab (`colab.exe`) 云端 NVIDIA GPU 驱动 SIGGRAPH 2026 `shitagaki-lab/see-through`（Apache-2.0）单图拆层管线**，自动将任意高清二次元插画拆解为带隐藏区补全的透明分件 PNG + 标准 `.psd` + `manifest.json` 并在 `finally` 中安全停机释放 GPU；同步在 Rust + TS `kaiwu-mcp` 新增 `kaiwu_live2d_decompose`（完整 18 工具，v3.6 legacy 严格保持 10 工具）。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`rust/crates/kaiwu-cli/src/{editorial_v2.rs,mcp_tools.rs,mcp.rs,main.rs}`、`packages/mcp-server/src/{server.ts,index.ts}`、`scripts/check-architecture.ts`、`tests/v37/D07/tools.rs`
- **独占写入白名单**：
  - `scripts/v37/colab/seethrough_worker.py`（新建）
  - `scripts/v37/colab/decompose-seethrough.mjs`（新建）
  - `rust/crates/kaiwu-cli/src/editorial_v2.rs`
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`
  - `rust/crates/kaiwu-cli/src/mcp.rs`
  - `rust/crates/kaiwu-cli/src/main.rs`
  - `packages/mcp-server/src/server.ts`
  - `packages/mcp-server/src/index.ts`
  - `tests/v37/EDITORIAL/colab-pipeline.test.ts`（新建）
  - `tests/v37/D07/tools.rs`
- **严禁触碰**：`packages/live2d-runtime/**`、`packages/graphic-engine/**`、`apps/workbench/**`、冻结目录、用户已有 Colab 会话（严禁在单测中真实开付费 Colab VM！）。

## 3. 精确技术锚点与实现要求

### A. Colab 云端执行脚本（`scripts/v37/colab/seethrough_worker.py`）
运行在 Colab VM（`/content`）中，接受 `--input /content/in.png --out-dir /content/out --resolution 1280`：
1. 检查 `torch.cuda.is_available()` 并打印 GPU 型号与显存；若显存 `< 14GB`（如 T4 15GB/12GB）自动启用 `group_offloading` / low-VRAM 模式，若 L4 (24GB) / A100 (40GB) 走全速 `bf16`；
2. 克隆或复用 `/content/see-through`（`https://github.com/shitagaki-lab/see-through.git`，Apache-2.0）并安装依赖，运行官方单图推理拆出 23 语义透明图层与标准 `.psd`；
3. 按 Live2D 骨骼语义将 23 层归并映射为标准 8~10 个高干净度透明 RGBA PNG 部件（`hair_back`, `body_torso`, `collar_clothes`, `hands_gesture`, `face_base`, `eyes_state_b`, `mouth_closed`, `hair_left`, `hair_right`, `hair_front`, `accessory`），自动计算每个部件相对于原画尺寸的紧裁 `bounds {x,y,width,height}` 与 `sha256`；
4. 在 `/content/out` 下写出 `manifest.json`（严格符合 `SeeThroughPackManifestV1`）、`decomposed.psd` 与压缩打包 `live2d-parts.tar.gz` 方便一次性极速下载。

### B. 本地安全编排 CLI（`scripts/v37/colab/decompose-seethrough.mjs`）
支持：`node scripts/v37/colab/decompose-seethrough.mjs --input <IMG> --out <OUT_DIR> [--gpu L4|A100|T4] [--session kw37-st-<rand>] [--dry-run] [--json]`
1. 校验输入图存在且为合法 PNG/JPG/WebP（否则退出 1 并输出 `INVALID_IMAGE`）；
2. 探测本机 `colab` 可执行文件（`colab.exe` / PATH，找不到显式报错 `COLAB_UNAVAILABLE` 不静默回退）；
3. `--dry-run` 模式：不创建 VM、不扣费，直接打印完整执行计划 JSON（含 `sessionName`, `gpu`, `commands`）并退出 0；
4. 实运行模式：
   - 生成唯一随机专属会话名 `kw37-st-<8hex>`（绝不复用或关闭用户的任何已有会话！）；
   - `colab new -s <session> --gpu <gpu>`（若 L4 报 400 无配额自动回退尝试 `T4` 并如实记录）；
   - `colab upload -s <session> <input> /content/in.png`
   - `colab exec -s <session> -f scripts/v37/colab/seethrough_worker.py`（通过环境变量传递参数，设置超时保护）；
   - `colab download -s <session> /content/out/live2d-parts.tar.gz <outDir>/live2d-parts.tar.gz` 并解压验签 `manifest.json`；
   - **`finally` 强制兜底**：无论成功或中途异常，必定执行 `colab stop -s <session>` 彻底释放租用 GPU！

### C. Rust + TS `kaiwu-mcp` 升级至 18 工具（10 工具 Legacy 绝对兼容！）
1. `rust/crates/kaiwu-cli/src/mcp_tools.rs` & `mcp.rs`：新增 `kaiwu_live2d_decompose` 工具定义与分发；`discovery(true)`（legacy）必须过滤掉全部 8 个 v3.7 工具精确返回 10 个 v3.6 工具，`discovery(false)` 返回 **18** 个工具；
2. `rust/crates/kaiwu-cli/src/main.rs` & `editorial_v2.rs`：新增 `kaiwu editorial decompose-live2d --image <PATH> --out-dir <DIR> [--gpu L4] [--dry-run] [--json]`；
3. `packages/mcp-server/src/{index.ts,server.ts}`：保持 `KAIWU_MCP_TOOL_NAMES` 精确为 10 个 v3.6 工具名（过 `check:arch`！），在 TS MCP server 中注册 `kaiwu_live2d_decompose`；
4. `tests/v37/D07/tools.rs`：更新完整模式工具数期望为 **18**，保持 legacy 精确断言为 **10**；
5. `tests/v37/EDITORIAL/colab-pipeline.test.ts`：覆盖 `--dry-run` 正测（校验生成唯一专属会话名 + `finally` 释放计划）、损坏/不存在图片负测（报 `INVALID_IMAGE`）与 Python 脚本语法检查 `python -m py_compile scripts/v37/colab/seethrough_worker.py`（严禁在单测里真开 Colab VM！）。

## 4. 极轻自检（≤ 30 秒）
1. `node --check scripts/v37/colab/decompose-seethrough.mjs` & `python -B -m py_compile scripts/v37/colab/seethrough_worker.py`
2. `pnpm exec vitest run tests/v37/EDITORIAL/colab-pipeline.test.ts` & `pnpm check:arch`
3. `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`
