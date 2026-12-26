# 施工单 02：Win32 60fps 预览窗 + WorkerW 真桌面壁纸宿主 + CLI/FFmpeg 极速出片与自动化验收（`kw37p1-cpp-host-cli`）

## 1. 任务目标与模型约束
- **唯一目标**：基于 `SPEC_00` 冻结的 `kaiwu_motion.h` C ABI 与 `d3d11_renderer.hpp` 接口，构建全能原生命令行工具 **`kaiwu_motion.exe`**（离屏 60fps 视频直出、PNG 关键帧导出、原生 Win32 60fps 鼠标交互预览窗、真 Windows `WorkerW` 动态壁纸安全挂载/还原、启发式深度图生成与硬件巡检）、零依赖 MSVC 一键编译脚本 `scripts/build.ps1`、C++ 自动化单测套件 `tests/engine_tests.cpp` 及全自动实机验收脚本 `scripts/verify.ps1`！
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`（严禁加速）。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`SPEC_AGENT_01_cpp_d3d11_core.md`、`assets/v37/editorial/scene-motion/cherry-kiss-project.json`（Wave 0 产出）
- **独占写入白名单**：
  - `native/kaiwu-motion-engine/src/win32_host.hpp` & `.cpp`（新建）
  - `native/kaiwu-motion-engine/src/cli_main.cpp`（新建）
  - `native/kaiwu-motion-engine/scripts/build.ps1`（新建）
  - `native/kaiwu-motion-engine/scripts/verify.ps1`（新建）
  - `native/kaiwu-motion-engine/tests/engine_tests.cpp`（新建）
- **严禁触碰**：`native/kaiwu-motion-engine/include/kaiwu_motion.h`、`native/kaiwu-motion-engine/src/{json_minimal,wic_image,project_schema,shaders_hlsl,d3d11_renderer,c_api}.*`、`packages/**`、`apps/**`、`rust/**`、冻结目录。

## 3. 已实核工具链与外部命令锚点
- 本机 MSVC 环境：`C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat`；
- Windows SDK `fxc.exe`：`C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\fxc.exe`；
- FFmpeg：`D:\DevCache\bin\ffmpeg.exe`（在 `PATH` 中，支持 `-f rawvideo -pix_fmt rgba -s WxH -r FPS -i pipe:0` 直接流式管道喂原始 RGBA 帧无临时大图片，极速出 H.264 MP4 与 VP9 WebM！）。

## 4. 零省略实现规格

### A. Win32 60fps 实时交互预览窗 & 真 Windows 桌面壁纸宿主（`win32_host.*`）
1. **交互预览窗（`RunPreviewWindow(projectPath, width, height, forceWarp)`）**：
   - 注册原生 Win32 DPI-Aware 窗口（`SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)`），初始化 `D3D11Renderer` 绑定 `SwapChain`；
   - 60fps 垂直同步渲染循环，实时捕获光标位置平滑阻尼映射至 `pointer_x / pointer_y ∈ [-1, 1]` 驱动 2.5D 深度视差；
   - 实时窗口标题展示：`开物动态壁纸引擎 · <title> | <GPU> | <fps> FPS (<ms> ms)`；
   - 键盘快捷键：`Space` 暂停/续播、`0` 正常模式、`1..5` 切换 Wind/Ripple/Breath/Glow/Depth 热图、`Esc` 干净退出。
2. **真 Windows 桌面壁纸宿主（`RunDesktopWallpaper(projectPath, monitorIndex, dryRun)`）**：
   - 使用标准 Wallpaper Engine 同源协议定位壁纸底层：
     1. `FindWindowW(L"Progman", nullptr)`；
     2. `SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, SMTO_NORMAL, 1000, &result)`；
     3. `EnumWindows` 查找拥有子窗口 `SHELLDLL_DefView` 的窗口，并取其后的 `WorkerW` 句柄；
   - **`dryRun == true`（测试与验证硬红线！）**：**绝不创建可见窗口、绝不调用 `SetParent`、绝不触碰或刷新用户当前桌面！** 仅验证 `Progman` 与目标显示器 `EnumDisplayMonitors` 矩形有效并输出 JSON `{ ok: true, dryRun: true, progmanFound, workerWFound, monitorRect }` 后立即退出 `0`；
   - **`dryRun == false`（仅用户主动执行时）**：创建无边框覆盖目标显示器的子窗口挂载到 `WorkerW`，低占用循环随全局鼠标位置（`GetCursorPos`）实时驱动 2.5D 深度视差，捕获 `Ctrl+C` / 关闭信号时销毁窗口并调用 `SystemParametersInfoW(SPI_SETDESKWALLPAPER, ...)` 温和刷新恢复用户原壁纸，零残留！
   - **`RestoreDesktopWallpaper()`**：供 `kaiwu_motion.exe wallpaper --restore` 调用，安全通知桌面刷新还原。

### B. 全能原生 CLI（`cli_main.cpp`）
支持以下 6 个清晰子命令（统一 UTF-8 参数转码、退出码 `0` 成功、非 `0` 显式打印错误码与详情到 `stderr`）：
1. `kaiwu_motion.exe inspect --project <json> [--force-warp]`：加载并校验工程、查询 GPU 硬件名称与 4 通道遮罩非零占比、输出结构化 JSON；
2. `kaiwu_motion.exe render-frames --project <json> --out-dir <dir> --times "0,1.5,3.0,6.0" [--pointer-x 0] [--pointer-y 0] [--debug-view none|wind|ripple|breath|glow|depth] [--width 0] [--height 0] [--force-warp]`：批量渲染无损 PNG 关键帧并输出每帧耗时、GPU 标志与 JSON 汇总；
3. `kaiwu_motion.exe render-video --project <json> --out <path.mp4|path.webm> [--fps 60] [--width 0] [--height 0] [--loops 1] [--pointer-orbit] [--force-warp]`：
   - 启动 `ffmpeg.exe` 子进程并打开 `stdin` 匿名二进制管道（Windows `_setmode` 设 `_O_BINARY` 防换行破坏！）；
   - 按 `totalFrames = round(durationSec * loops * fps)` 逐帧 `RenderToRgba` 并直接写入 `ffmpeg` stdin 管道（当 `--pointer-orbit` 开启时，鼠标按 `sin(2π·tNorm)` / `cos(2π·tNorm)` 做柔和微幅圆周视差巡航，严格保持首尾闭合无缝循环！）；
   - `.mp4` 使用 `libx264 -pix_fmt yuv420p -crf 17 -movflags +faststart`；`.webm` 使用 `libvpx-vp9 -pix_fmt yuv420p -crf 24 -b:v 0`；等待 `ffmpeg` 退出码 `0` 并汇报总耗时与实时 FPS！
4. `kaiwu_motion.exe preview --project <json> [--width 1280] [--height 720] [--force-warp]`：启动 Win32 实时交互预览窗；
5. `kaiwu_motion.exe wallpaper --project <json> [--monitor 0] [--dry-run] [--restore]`：真桌面壁纸挂载 / 干跑检测 / 还原；
6. `kaiwu_motion.exe gen-depth --image <src.png> --out <depth.png>`：零外链启发式灰度深度图生成。

### C. 零依赖一键构建脚本（`scripts/build.ps1`）
- 自动定位本机 `vcvars64.bat`（支持 `$env:VS_VCVARS64` 覆写），单命令依次编译：
  1. 提取 `shaders_hlsl.hpp` 静态校验（或用 `fxc.exe` 检查 HLSL 编译零错）；
  2. 编译动态库 `native/kaiwu-motion-engine/bin/kaiwu_motion.dll` + 导入库 `kaiwu_motion.lib`（中间 `.obj`/`.exp`/`.pdb` 全部放 `$env:TEMP\kw37p1-obj` 绝不污染工作区！）；
  3. 编译全能命令行 `native/kaiwu-motion-engine/bin/kaiwu_motion.exe`；
  4. 编译单元测试 `native/kaiwu-motion-engine/bin/engine_tests.exe`（直接链接 `kaiwu_motion.lib` 真实穿刺 C ABI DLL！）；
- 将 `native/kaiwu-motion-engine/bin/` 纳入工作区外置或 `.gitignore` 规则说明（不把大体积二进制盲目塞入不必要 commit，构建结果随手可复现或按验收交付至 `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\`）。

### D. C++ 自动化单测（`tests/engine_tests.cpp`）与实机验收脚本（`scripts/verify.ps1`）
1. `engine_tests.cpp`（通过 `kaiwu_motion.dll` 真实 C ABI 穿刺验证）：
   - **正测 1（硬件 GPU 初始化与 WARP 诚实回退）**：`force_warp=0` 断言 `is_hardware_gpu == 1`、`adapter_name` 非空、`mesh_triangle_count >= 2048`；`force_warp=1` 断言 `is_hardware_gpu == 0`；
   - **正测 2（真 2.5D 深度视差）**：加载 `cherry-kiss-project.json`，渲染 `pointer=(-0.8, 0)` 与 `pointer=(+0.8, 0)`，断言两帧像素均值绝对差 `>= 4.0 / 255`；
   - **正测 3（实时 4 通道遮罩涂抹）**：记录初始像素哈希 → 调用 `km_engine_paint_mask` 涂抹 `KM_MASK_WIND` 与 `KM_MASK_GLOW` → 断言 `mask_ratio_wind` 与 `mask_ratio_glow` 增加且同时间戳渲染像素显著变化；
   - **正测 4（操控点形变 + Seamless Loop 无缝循环硬验）**：渲染 `t=0.0s`、`t=1.5s`、`t=3.0s`、`t=durationSec` 4 帧，断言 `t=0.0` vs `t=1.5` vs `t=3.0` 两两互异，且 **`t=0.0` 与 `t=durationSec` 像素均值绝对差 `< 1.0 / 255`**！
   - **正测 5（启发式深度图）**：对真实图片调用 `km_generate_heuristic_depth_png`，断言输出合法 PNG 且像素标准差 `>= 6.0`；
   - **负测 6（反假绿防吞错）**：损坏 JSON → `KM_ERR_INVALID_JSON`；不存在文件 → `KM_ERR_FILE_NOT_FOUND`；非图片随机字节 → `KM_ERR_INVALID_IMAGE`；纯黑平坦深度图 → `KM_ERR_INVALID_DEPTH_MAP`；外网 `https://` 路径 → `KM_ERR_EXTERNAL_URL`；非法 ABI 版本 `999` → `KM_ERR_INVALID_ARG`！
2. `scripts/verify.ps1`：
   - 顺序执行 `engine_tests.exe` → `kaiwu_motion.exe inspect` → `kaiwu_motion.exe wallpaper --dry-run` → `render-frames` 导出 `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\` 全套目审实拍图（`frame_0.00.png`、`frame_1.50.png`、`frame_3.00.png`、`frame_6.00.png`、`parallax_left.png`、`parallax_right.png`、`debug_depth.png`、`debug_mask_wind.png`、`debug_mask_glow.png`）→ `render-video` 导出 60fps `cherry-kiss-wallpaper.mp4`（含 `--pointer-orbit` 巡航演示）与 `cherry-kiss-wallpaper.webm` → `ffprobe` 校验帧数/帧率并写出三栏诚实口径 `verify-report.json`！

## 5. 施工步骤
- Step 1：编写 `win32_host.hpp` & `.cpp`（60fps 交互预览窗 + `WorkerW` 安全挂载/干跑/还原）。
- Step 2：编写 `cli_main.cpp`（6 子命令 + FFmpeg 二进制管道流式出片）。
- Step 3：编写 `scripts/build.ps1`、`tests/engine_tests.cpp` 与 `scripts/verify.ps1`。

## 6. 严禁事项
- 严禁修改 01 路白名单文件；严禁在任何自动化脚本中不带 `--dry-run` 挂改用户真实桌面壁纸；严禁在仓内残留 `.obj`/`.pdb`/大视频测试垃圾。

## 7. 极轻自检（≤ 30 秒）
- 因 01 路与 02 路 Wave 1 并行，02 路自检使用 PowerShell 脚本语法检查（`[System.Management.Automation.Language.Parser]::ParseFile`）与对 `win32_host.cpp` / `cli_main.cpp` 的独立语法预检（若 01 路尚未合入，仅核对与 `SPEC_00` `kaiwu_motion.h` 逐符号一致，由总控合入后立刻触发全量 `build.ps1` 秒编！）。

## 8. 极简完工回执
干净 `git commit` 后向 `ctrl-kw37` 发 ≤ 5 行摘要（commit SHA、新增文件数、脚本语法自检结果）。
