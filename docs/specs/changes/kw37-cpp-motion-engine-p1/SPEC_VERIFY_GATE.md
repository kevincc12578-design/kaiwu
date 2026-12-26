# Phase 1 超轻量三层门禁与反假绿验收清单（`kw37-cpp-motion-engine-p1`）

Status: Done · 2026-12-13 · 集成提交 `fb4cbee`

---

## 1. 三层流水线门禁（唯一权威口径）

### Tier 0（合入秒检 · 01 与 02 路合入 `ctrl-kw37` 后由总控秒跑，≤ 30 秒）
```powershell
powershell -ExecutionPolicy Bypass -File "D:\orca库\开物v3.7\ctrl-kw37\native\kaiwu-motion-engine\scripts\build.ps1"
```
- 验收标准：退出码 `0`；`fxc.exe` 4 入口 0 error；产出 `kaiwu_motion.dll`、`kaiwu_motion.exe`、`engine_tests.exe`；工作区无 `.obj`/`.pdb` 残留。

### Tier 1（终局单次超轻联调与实机 GPU 出片 · 仅执行 1 次，≤ 2 分钟）
长日志重定向至 `$env:TEMP\kw37p1-logs\*.log`，仅读尾 30 行：

1. **全自动 C ABI 单测 + 负测 + 真 GPU 离屏渲染 + 60fps MP4/WebM 出片 + `ffprobe` 核验**：
   ```powershell
   powershell -ExecutionPolicy Bypass -File "D:\orca库\开物v3.7\ctrl-kw37\native\kaiwu-motion-engine\scripts\verify.ps1" `
     -ProjectPath "D:\orca库\开物v3.7\ctrl-kw37\assets\v37\editorial\scene-motion\cherry-kiss-project.json" `
     -OutDir "D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1"
   ```
2. **既有仓库零破坏红线核查**：
   ```powershell
   Set-Location "D:\orca库\开物v3.7\ctrl-kw37"
   git diff --stat 6bd0bbc..HEAD -- packages apps rust scripts/v37 docs/specs/changes/kaiwu-v37
   ```
   - 验收标准：退出码 `0` 且输出严格为空（Phase 1 零破坏现有 TS/React/Rust/冻结区！）。

### Tier 2（重门禁 · 默认永久跳过）
- 4K 长时压测、多屏真桌面挂载交互录屏，仅用户显式点名时执行。

---

## 2. 3 点高杠杆穿刺与反假绿负测表

| 类别 | 穿刺项 / 负测项 | 硬判标准 |
| :--- | :--- | :--- |
| **真硬件 GPU 穿刺 1** | `engine_tests.exe` 直连 `kaiwu_motion.dll` 在本机 RX 6800 XT 上离屏渲染 | `is_hardware_gpu == 1`、`adapter_name` 含真实显卡名、`mesh_triangle_count >= 2048`、`frame_ms <= 8.0ms`；左右鼠标视差帧像素均值差 `>= 4.0/255`；`t=0.0s` 与 `t=6.0s` 均值差 `< 1.0/255`（真无缝循环）；涂抹 Wind/Glow 后同帧像素哈希互异 |
| **真产物出片穿刺 2** | `kaiwu_motion.exe render-video` 导出 `1280×720 60fps` MP4 & WebM + `wallpaper --dry-run` | `ffprobe` 实测帧数 `>= 355`、帧率 `>= 59.5 fps`、6 帧抽样哈希两两互异；`wallpaper --dry-run` 退出 `0` 且 `progmanFound: true`，全程零篡改用户真实桌面 |
| **合成反例负测** | 损坏 JSON / 缺失文件 / 非图片字节 / 纯黑平坦深度图 / 外网 URL / 非法 ABI 版本 / `force_warp=1` | 严格返回 `KM_ERR_INVALID_JSON` / `FILE_NOT_FOUND` / `INVALID_IMAGE` / `INVALID_DEPTH_MAP` / `EXTERNAL_URL` / `INVALID_ARG`；`force_warp=1` 诚实上报 `is_hardware_gpu == 0` |

---

## 3. Master 目审必看实拍清单（三栏诚实口径）
`ctrl-kw37` 回传后，Master 必须亲自 `read_file` 逐张审查 `D:\orca库\开物v3.7\build\Kaiwu-Motion-Engine-P1\` 下的全部关键实拍并按三栏诚实口径向用户汇报：
1. `frame_0.00.png`、`frame_1.50.png`、`frame_3.00.png`（硬审：**满画幅电影级完稿质感、零割裂 SVG 贴纸、掌心暖橘圣光与体积射光自然照亮四周、空气光尘与焦外散景融为一体**！）；
2. `parallax_left.png` & `parallax_right.png`（硬审：肉眼清晰可见前景果冻心与背景空间 2.5D 立体错位，边缘无黑边无撕裂！）；
3. `debug_depth.png`、`debug_mask_wind.png`、`debug_mask_glow.png`（硬审：深度分层准确、风吹发丝区与圣光区热图精准贴合原画！）；
4. 交付用户一键体验命令（双击/命令直接跑 `kaiwu_motion.exe preview` 感受 60fps 鼠标 3D 视差，或直接播放 `cherry-kiss-wallpaper.mp4` 审画质，满意后启动 Phase 2 开物前端与 MCP 全集成！）。
