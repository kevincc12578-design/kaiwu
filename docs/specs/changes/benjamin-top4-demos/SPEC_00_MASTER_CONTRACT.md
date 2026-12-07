# SPEC_00 · BenjaminUIX Top-4 电影级官网演示并发复刻总契约（`benjamin-top4-demos`）

- **Status**: `Done`（已合入 `main` @ `fb178f7`；`ctrl-benjamin-demos` HEAD `edf4aee`；4 路施工分支：`demo-01=b4e159d`、`demo-02=d4cfbf2`、`demo-03=171fad6`、`demo-04=10d86e4`）
- **Owner**: Orca Master（纯思考者 & Spec 总设计师）
- **Reference Source**: `https://x.com/BenjaminUIX/status/2128866421946060836`（4 段 2.5K 高清演示视频）
- **Execution Architecture**: **方案 A 极速三层 5 分支定型架构**（`1 ctrl-benjamin-demos` 管控验收 AGY + `4 路互斥 Codex 施工分支` = 满编 5 可视化分支）。

---

## 1. 核心目标、非目标与绝对红线

### 核心目标
并发打造 4 套 **100% 离线、零外链、零构建、单文件 `file:///` 直开零报错** 的艺术级单页 WebGL2 / Canvas / SVG 交互演示页面，精准复刻推文附带的 4 段 2.5K 演示视频，并与既有 3 套 `demos/` 共同组成开物 v3.6 实验展厅。

### 非目标
- 不修改开物 v3.6 既有的 32 套 `v36-dual` 模板、`packages/**`、`apps/**`、`rust/**`、`scripts/**`；
- 不新增 npm 外部依赖、不引入任何在线 CDN 字体/图床/音视频资源。

### 绝对红线（违者直接打回或拒绝合入）
1. **既有代码零污染**：除本契约白名单内的 4 个新增单文件外，仓库全部既有文件 0 字节不可改动；`pnpm check:arch` 必须保持 **20/20 PASS**（`exit 0`）。
2. **100% 离线零外链（`GN-05`）**：严禁任何 `http://` / `https://` 外部脚本、样式、字体或图片请求（Playwright 拦截校验外链请求数必须为 `0`）。
3. **双入口实机零报错**：本地静态 HTTP 与 `file:///` 直接打开均必须 **0 console error、0 pageerror**，无 CORS / Tainted Canvas 报错。
4. **安全降级与无障碍**：WebGL2 场景遇上下文丢失或无 WebGL2 时须平滑降级至高清 Canvas 2D / CSS 视觉（绝不黑屏或空白）；支持 `prefers-reduced-motion: reduce` 静帧保护；桌面 `1440×900` 与移动 `390×844` 均零横向溢出（`scrollWidth <= clientWidth`）。
5. **诚实视觉过关**：最终交付前 `ctrl-benjamin-demos` 必须用无头 Chromium 实拍全部 4 套截图并调用 `read_file` 与原视频参考帧并排肉眼对比，不达标绝不放行。

---

## 2. 100% 互斥文件归属矩阵与分支拓扑

| 角色 / 分支名 | Agent / 模型 / 强度 | 独占白名单 | 严禁触碰黑名单 | 参考帧目录 |
| :--- | :--- | :--- | :--- | :--- |
| `ctrl-benjamin-demos` | `antigravity`（管控验收总管） | 合入 4 路 + 小中瑕疵当场秒修 + 验收清理 | 所有仓库既有文件（`apps/**`, `packages/**`, `rust/**`, `scripts/**`, 既有 `demos/**`） | `scratch\benjamin-top10\{v1,v2,v3,v4}\` |
| `demo-01-liquid-intelligence` | `codex / gpt-6.2-sol / max` | `demos/liquid-intelligence/index.html` | 其他 3 套目录与仓库全部既有文件 | `scratch\benjamin-top10\v1\frame_01..06.png` |
| `demo-02-hut-blueprint` | `codex / gpt-6.2-sol / max` | `demos/hut-blueprint-home/index.html` | 其他 3 套目录与仓库全部既有文件 | `scratch\benjamin-top10\v2\frame_01..03.png` |
| `demo-03-aurora-minds` | `codex / gpt-6.2-sol / max` | `demos/aurora-minds-move/index.html` | 其他 3 套目录与仓库全部既有文件 | `scratch\benjamin-top10\v3\frame_01..03.png` |
| `demo-04-cyber-canyon` | `codex / gpt-6.2-sol / max` | `demos/cyber-defense-canyon/index.html` | 其他 3 套目录与仓库全部既有文件 | `scratch\benjamin-top10\v4\frame_01..04.png` |

> 参考帧绝对根路径：`C:\Users\admin\.gemini\antigravity-cli\brain\01f2ce52-f4e6-4022-97df-bc126ced687b\scratch\benjamin-top10\`
> 截图验收统一输出目录（仓外防污染）：`D:\Temp\benjamin-top4-verify\`

---

## 3. 公共质量与结构契约
- 每个单文件 HTML 均使用标准 `<!doctype html><html lang="en">`，内联 `<style>` 与 `<script>`；
- 均内建清晰的 `window.__DEMO_DEBUG__` 只读自检钩子（暴露 `{ ready: boolean, renderer: 'webgl2' | 'canvas2d' | 'svg', reducedMotion: boolean }` 供 `ctrl-benjamin-demos` 自动化验收读取，不污染界面）；
- 所有页面在 `1440×900` 桌面端应一屏呈现核心 Hero 视觉构图（无臃肿滚动破坏首屏冲击力），同时提供原汁原味可点击的模态/抽屉交互，并在 `390×844` 移动端优雅重排零横向溢出。
