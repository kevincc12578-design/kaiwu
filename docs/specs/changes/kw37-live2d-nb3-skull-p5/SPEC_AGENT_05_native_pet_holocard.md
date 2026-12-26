# SPEC AGENT 05 · 原生 C++20 D3D11 透明置顶桌宠与离线全息/SAR 立体闪卡

- **Worker Branch**: `p5-native-pet-holo`（基准：Wave 1A 合入后的 `kevincc/ctrl-kw37`）
- **Model & Effort**: `--agent codex --model gpt-6.3-astra --effort high`（Win32 DirectComposition / D3D11 透明合成与全息 WebGL2 Shader，显式 high；标准服务档 `service_tier = "default"`、`fast_mode = false`）
- **Master Contract**: [SPEC_00_MASTER_CONTRACT.md](SPEC_00_MASTER_CONTRACT.md)

---

## 1. 任务唯一目标

在零 Electron 冗余运行时的前提下，补齐对标甚至超越 `langcore-live2d-studio` 的两大高频交付形态：
1. **原生 C++20 D3D11 无边框透明置顶桌宠（`native/kaiwu-motion-engine/`）**：
   - 在现有 `kaiwu_motion.exe` 上新增 `pet` 子命令（复用现有 D3D11 渲染内核，支持 `WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOREDIRECTIONBITMAP` DirectComposition 预乘透明合成、透明区像素级点击穿透、`Ctrl+左键` 切换穿透与 120Hz 跟手拖拽、滚轮等比缩放、系统托盘菜单退出、以及 CI 安全无弹窗验证命令 `pet --dry-run`），严守 `KM_ABI_VERSION = 1u` 零破坏！
2. **全息 / SAR 立体闪卡渲染与零外网离线 HTML 导出（`packages/live2d-runtime/src/holo-card-*.ts`）**：
   - 支持把任意开物 Live2D / HeadRig 角色装入 2.5D 倾斜立体全息卡面（4 种工艺：`prism-rainbow` 棱镜彩光 / `gold-etch` 烫金蚀刻 / `cyber-scan` 扫描光栅 / `matte-museum` 哑光版画）；
   - WebGL2 实时倾斜折射 Shader + 角色视差联动 + 导出 **0 外网单文件离线 HTML** 与可二次编辑 `.sarcard.json`！

---

## 2. 文件边界（100% 互斥白名单）

- **必读上下文**：
  - `docs/specs/changes/kw37-live2d-nb3-skull-p5/SPEC_00_MASTER_CONTRACT.md`
  - 既有原生引擎：`native/kaiwu-motion-engine/{include/kaiwu_motion.h,src/win32_host.hpp,src/win32_host.cpp,src/cli_main.cpp,src/headrig_renderer.hpp,scripts/build.ps1,tests/engine_tests.cpp}`
- **独占写入白名单（严禁触碰其他文件）**：
  - `native/kaiwu-motion-engine/src/win32_pet_host.hpp`
  - `native/kaiwu-motion-engine/src/win32_pet_host.cpp`
  - `native/kaiwu-motion-engine/src/win32_host.hpp`
  - `native/kaiwu-motion-engine/src/cli_main.cpp`
  - `native/kaiwu-motion-engine/tests/engine_tests.cpp`
  - `packages/live2d-runtime/src/holo-card-schema.ts`
  - `packages/live2d-runtime/src/holo-card-renderer.ts`
  - `packages/live2d-runtime/src/holo-card-export.ts`
  - `tests/v37/EDITORIAL/holo-card-pet.test.ts`
- **严禁触碰黑名单**：
  - 严禁改动 `native/kaiwu-motion-engine/include/kaiwu_motion.h` 的 `KM_ABI_VERSION = 1u` 破坏现有 ABI；
  - 严禁修改 `packages/live2d-runtime/src/index.ts`（留给 `Agent 06` 统一汇总）、`packages/mcp-server/`、`apps/`、`rust/`、`demos/`。

---

## 3. 现状与已实核的原生引擎锚点

- `native/kaiwu-motion-engine/src/win32_host.hpp`（L21–23）：已有 `RunPreviewWindow`、`RunDesktopWallpaper`、`RestoreDesktopWallpaper`。
- 本机实核编译环境：MSVC 14.44 + Windows SDK `10.0.26100.0`（完整支持 `dcomp.h` / `dxgi1_2.h` / `d3d11.h` / `shellapi.h`），`scripts/build.ps1` 编译产出 `bin/kaiwu_motion.exe` 与 `bin/engine_tests.exe`。

---

## 4. 零省略契约与防坑条款

### 4.1 原生透明桌宠（`win32_pet_host.hpp/.cpp` & `cli_main.cpp`）
- `host::PetOptions`：`{ std::string projectPath; uint32_t width = 480; uint32_t height = 640; bool clickThrough = false; bool forceWarp = false; bool dryRun = false; }`
- `void host::RunDesktopPet(const PetOptions& opts);`
  - 透明合成：使用 DXGI `CreateSwapChainForComposition`（`DXGI_ALPHA_MODE_PREMULTIPLIED`）+ `IDCompositionDevice` / `IDCompositionTarget` / `IDCompositionVisual`（若 `forceWarp` 或旧环境不支持 DComp，则显式回退至 `UpdateLayeredWindow` 预乘 BGRA 位图并在日志注明 `PET_BACKEND=LAYERED_FALLBACK`，绝不黑底！）；
  - 像素级命中穿透：透明像素 `alpha < 16` 或 `clickThrough == true` 时返回 `HTTRANSPARENT`；按住 `Ctrl + 左键` 可瞬时切换穿透与拖动；滚轮缩放范围 `0.5x..2.0x`；右键 / 系统托盘菜单提供「切换点击穿透」「重置缩放」「退出桌宠」；
  - `--dry-run` 模式：校验工程 JSON 合法、验证 D3D11 设备 + Alpha 通道目标初始化与缩放/命中边界计算后立即干净退出并打印单行 JSON `{"ok":true,"mode":"pet-dry-run","backend":"dcomp"|"layered","width":480,"height":640}`（**绝不弹持久窗口、绝不改动用户真桌面壁纸！**）；
- `cli_main.cpp` 追加子命令：`pet --project <path> [--width <n>] [--height <n>] [--click-through] [--force-warp] [--dry-run]`；
- `engine_tests.cpp` 追加至少 3 项 C++ 单测：透明区 alpha 命中判据（`< 16` 穿透 vs `>= 16` 命中）、缩放比例钳位与 `PetOptions` 非法尺寸拒绝。

### 4.2 全息 / SAR 立体闪卡（`holo-card-*.ts`）
- `holo-card-schema.ts`：
  - `HoloCardFoilPreset = 'prism-rainbow' | 'gold-etch' | 'cyber-scan' | 'matte-museum'`
  - `HoloCardProjectV1`：`{ schemaVersion: '3.7.6-holocard', cardId, title, subtitle, aspect: '2:3' | '3:4', foilPreset, foilIntensity: number (0..1), tiltMaxDeg: number (4..24), depthParallax: number (0..1), borderHex, accentHex, badgeText, artworkDataUri?, headRigProject? }`
  - `assertHoloCardProject(input: unknown): asserts input is HoloCardProjectV1`（硬拦截非法版本、越界 `tiltMaxDeg`/`foilIntensity`、外网 `http://`/`https://` 图片 URL！）。
- `holo-card-renderer.ts`：
  - 纯数学 3D 倾斜投影 + 衍射光谱彩虹干涉计算（`computeHoloTiltMatrix(normX, normY, maxDeg)`、`evaluateFoilSpectrum(u, v, tiltX, tiltY, preset)`）；
  - WebGL2 实时渲染舞台（支持 Canvas 2D 清晰降级，单 Context 零泄漏）。
- `holo-card-export.ts`：
  - `exportHoloCardStandaloneHtml(card: HoloCardProjectV1): string`：导出 100% 零外网（零 `http://`/`https://` 脚本/字体/图片外链）、双击即开的交互式全息闪卡单文件 HTML（支持鼠标/触屏倾斜折射、点击触发角色眨眼与光波扫描）；
  - `serializeSarCardJson(card)` / `parseSarCardJson(raw)`（往返一致）。

---

## 5. 逐步施工步骤

1. 实现 `native/kaiwu-motion-engine/src/win32_pet_host.hpp` 与 `win32_pet_host.cpp`，在 `win32_host.hpp` 声明并在 `cli_main.cpp` 注册 `pet` 子命令。
2. 补充 `native/kaiwu-motion-engine/tests/engine_tests.cpp` 桌宠命中/缩放单测并核验 `build.ps1`（注意：仅由本分支快速增量编译 `kaiwu_motion.exe` & `engine_tests.exe` 或跳过重编交由总控编，但应确保语法与头文件 100% 正确）。
3. 实现 `packages/live2d-runtime/src/{holo-card-schema.ts,holo-card-renderer.ts,holo-card-export.ts}`。
4. 编写 `tests/v37/EDITORIAL/holo-card-pet.test.ts`：
   - 验证 `HoloCardProjectV1` 校验器与外网 URL 负测拦截；
   - 验证 `exportHoloCardStandaloneHtml` 输出 0 外链、可重开 `.sarcard.json` 字节等价；
   - 若 `kaiwu_motion.exe` 已构建，验证 `pet --dry-run` 返回合法 JSON 与退出码 `0`。

---

## 6. 严禁事项（Don'ts）

- 严禁破坏 `KM_ABI_VERSION = 1u` 或改动用户真实 Windows 壁纸。
- 严禁在全息闪卡离线 HTML 中引用任何外网 CDN/字体/图片。
- 严禁修改白名单外文件。

---

## 7. 极轻自检指令（≤ 30 秒）

```powershell
pnpm --filter @kaiwu/live2d-runtime typecheck
pnpm exec vitest run tests/v37/EDITORIAL/holo-card-pet.test.ts
```

---

## 8. 极简完工回执格式

干净 `git commit` 仅白名单内 9 文件，向 `ctrl-kw37-p5-w2` 发送 `worker_done`（≤ 5 行）：Commit SHA、改动文件数、自检退出码与单测数、风险提示（无则 `None`）。
