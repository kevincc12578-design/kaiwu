# 三层超轻量门禁与反假绿验收清单（`kw37-live2d-pro-v5`）

Status: Done · 2026-12-13 · 集成提交 `03a65ae`

## 1. Tier 0（每路合入后秒跑，≤ 45 秒/路）

| 合入路 | 靶向命令（Windows PowerShell 5.1 用 `;` 分隔并验 `$LASTEXITCODE`） |
| :--- | :--- |
| `01: colab-seethrough` | `node --check scripts/v37/colab/decompose-seethrough.mjs`; `python -B -m py_compile scripts/v37/colab/seethrough_worker.py`; `pnpm exec vitest run tests/v37/EDITORIAL/colab-pipeline.test.ts`; `pnpm check:arch` |
| `02: webgl-mesh-live2d` | `pnpm --filter @kaiwu/live2d-runtime typecheck`; `pnpm --filter @kaiwu/graphic-engine typecheck`; `pnpm exec vitest run tests/v37/EDITORIAL/webgl-live2d.test.ts tests/v37/EDITORIAL/psd-importer.test.ts` |
| `03: studio-upgrade` | `pnpm --filter @kaiwu/workbench typecheck`; `pnpm --filter @kaiwu/workbench build`; `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html"` |

## 2. Tier 1（终局单次跨模块超轻联调，≤ 3 分钟，仅 4 条现成命令）
1. **全包类型、架构、边界与全量 Vitest**：
   - `pnpm --filter @kaiwu/graphic-engine typecheck`; `pnpm --filter @kaiwu/live2d-runtime typecheck`; `pnpm --filter @kaiwu/mcp-server typecheck`; `pnpm --filter @kaiwu/workbench typecheck`; `pnpm check:arch`; `node scripts/v37/boundaries/check.mjs`; `pnpm exec vitest run tests/v37/EDITORIAL/ apps/workbench/tests/server-security.test.ts`
2. **Rust MCP 18 工具 / Legacy 10 工具回归与二进制安装**：
   - `$env:CARGO_TARGET_DIR="D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS="4"; $env:D07_REPO="D:\orca库\开物v3.7\ctrl-kw37"; cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1`
   - `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu d07_cases:: -- --nocapture --test-threads=1`
   - `node scripts/build-rust-bin.mjs --debug`
3. **编译单文件离线 HTML 工作室**：
   - `node scripts/v37/build-standalone-editorial-html.mjs --out "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html"`
4. **真 Chrome WebGL2 + `file://` PSD 导入 + 枯枝去白洞穿刺实拍**：
   - `node scripts/v37/render-editorial-gallery.mjs --out "D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial-V5" --standalone "D:\orca库\开物v3.7\build\开物v3.7-平面与Live2D创作工作室.html"`

## 3. 3 点高杠杆穿刺与合成负测表（反假绿铁律）

| 类别 | 验证项 | 硬通过判定 |
| :--- | :--- | :--- |
| **穿刺 1（真 WebGL2 厚涂网格 Live2D）** | 断网 Chrome `file://` 打开单文件工作室并切至 `live2d-cherry-kiss`，核查实时遥测并抓拍 `t=0.14s`、`t=2.85s`、`t=5.70s` 三帧 + 录制 `cherry-kiss.webm` | `backend === 'webgl2'`、`meshTriangleCount >= 2000`、三帧 PNG 哈希两两互异、`consoleErrors=[]`、`externalRequests=[]`；Master 肉眼目审确认**已彻底替换为高清厚涂原画（零简笔画小人！）且眼口切换平滑无重影** |
| **穿刺 2（真 `.psd` 多层导入动起来）** | 在 `file://` 工作室中上传 Wave 0 由 Colab `See-Through` 生成的真实多层 `.psd`（或规范多图层 `.psd`），核验解析层数与 WebGL2 渲染成功并实拍 `studio_psd_import.png` | 解析 `layers.length >= 4`、自动识别出头发/面部/身体骨骼、画布正常渲染零报错 |
| **穿刺 3（枯枝白洞清零 + Colab 干跑）** | 实拍 `ark-branch-bird.png` 核验克莱因蓝方块区域内枯枝无封闭白洞；实测 `kaiwu editorial decompose-live2d --dry-run` 与 MCP 18/10 发现 | 蓝块内枯枝区域无大片纯白像素块；`--dry-run` 退出 `0` 且不创建/不停止用户已有 Colab 会话 |
| **合成负测（防静默降级）** | ① 拖入损坏非 `8BPS` `.psd`；② 传不存在路径给 `kaiwu_live2d_decompose`；③ 模拟 WebGL2 不可用检查降级状态 | ① 显式报错 `INVALID_PSD`；② 显式报错 `INVALID_IMAGE`；③ UI 显式标出 `Canvas2D 降级` 而非伪装 `WebGL2` |
| **冻结红线与资源核验** | 检查历史冻结目录 diff、`colab sessions` 仅含用户原有会话（零泄漏新 VM）、双份 Codex 配置保持标准档无加速 | 冻结目录 `0` diff；无本任务残留 Colab GPU 会话 |

## 4. Tier 2（默认跳过）
全仓 v3.6 31 模板回归、Release 编译与合入 `master`（待用户终审厚涂 Live2D 目审满意后执行）。
