# 开物 3.7 · HeadRig 颅面与拆件回验

保留兼容入口 kaiwu-mcp、控制域 4360 与预览沙箱 4361。以下从仓库根目录执行。所有输出使用独立目录，保留素材授权、输入 SHA-256、工具版本与运行报告。

## 从原图到工程

1. 仅用已授权原画。新工程走 gflow-nano3，旧 gflow-nano-pro 工程保留原模型记录。先核对本机 gflow 的 image layers 能力与账户计费，确认四轮拆件均为 0 积分才可按授权执行。价格不明或显示扣费时停止。离线自测只用以下预检或显式传入本地 --gflow-stub。

   ```powershell
   python scripts/v37/motion/nb3-gflow-split.py --image input.png --out-dir qa/pack --dry-run --json
   ```
2. 本机 `gflow image layers` 共享同一 Playwright 持久 Profile，四轮（`p1_body → p2_face → p3_hair → p4_eyes`）默认必须**串行执行**（`--concurrency 1`）并复用 `--project` ID，中间轮次持久化在 `<out-dir>/.nb3-cache/` 支持 `--resume` 与 `--stage` 单轮断点续跑（严禁在失败时清空前序轮次成果）。拆层解析须采用弹性层数与语义归类（允许视觉模型省略空 `headwear` 或微调碎层数），逐轮重组后用 6000 点 SIFT 配准到原画布，核对变换和至少 12 个内点。检查 `rearHair.passed`，脸后有缺口须先补齐并复验；完成后自动封装输出可直接渲染的 `headrig-project.json`。
3. 可直接用「导入 NB3 拆层文件夹」选择含 manifest.json、parts 和 sides 的完整目录。也可把 manifest.json 放入 3.7.5-headrig 工程的 layeredPack 字段，保留 3.7.6-nb3-pack、画布尺寸、归一化中心与领口锚点。将每个 part 的 PNG 嵌入 dataUri，或导入时同时多选工程和对应 PNG，文件名需唯一。矩阵 CLI 也接受直接指向 manifest.json，按其所在目录读取 parts 和 sides。检查每张图与原画布同尺寸，原始路径不可越界。
4. 在「动态插画」打开 HeadRig。先用光头检查下颌、颈影与衣领，再切银发检查眉 68%、睫毛 28%、投影 22%。逐个点击闭、A、I、U、E、O，核验等宽唇线和 Stencil 内腔。真实 PNG 沿 SkullSurface 网格使用原 UV，必须单独检查转头、闭眼与露底。仓内画廊采用 duality-obsess 的 See-through 拆层，组合眼片没有独立睫毛与虹膜，不能据此签收 NB3 全层质量。

## 动作与口型

开启 6DoF 后移动指针，检查肩部跟随、发梢迟滞与耳坠回摆。摄像头由用户本地授权，One-Euro 在追踪器中滤波，Center 重置。Physics3 实时用 stepRealtime，任意跳转用 evaluateAt(t, sampleInput)，保持相同时间基准和输入曲线，固定 240 Hz 积分并最多预热 2 秒。

音频先核验 VoiceGrant，通过 openLipSync 建立授权，再按时间线用 createFormantTimeline 和 formantToHeadRigMouth。2048 点 FFT、五频段、滞回 VAD 与 42 ms 前瞻输出开口、嘴型、漏斗和撅嘴，擦音衰减。暂停、越界和授权失效时检查 REST。手动六键只验口型几何。

## 离线回验

```powershell
node scripts/v37/build-standalone-editorial-html.mjs --out qa/studio.html
node scripts/v37/motion/rig-qa-matrix.mjs --standalone qa/studio.html --preset bald-studio --out-dir qa/bald
node scripts/v37/motion/rig-qa-matrix.mjs --standalone qa/studio.html --preset silver-frost --out-dir qa/silver --record-5ch-mp4
node scripts/v37/render-editorial-gallery.mjs --phase5a --standalone qa/studio.html --motion-bin native/kaiwu-motion-engine/bin/kaiwu_motion.exe --out-dir qa/gallery
node scripts/v37/motion/capture-headrig.mjs --out-dir qa/gallery/headrig-video
```

画廊可加 --capture-headrig 合并最后一步。使用当次构建的原生引擎。核对双端 12 格、分层表、工坊截图及来源报告，检查真 Chrome、WebGL2、Stencil 位深、外网请求和错误。对照 qa-matrix-5x5.png 与 qa-expressions-strip.png，逐格查看偏航 ±30°、±15°、0° 和俯仰 ±23°、±12°、0°。

qa-metrics.json 必须全量入硬阻断 gates：CCS 下 ±15° 单侧远眼宽比 [0.85, 1)，另跑下文 G2、零侧倾眼线原始倾角 < 1.5°、颈缝裂隙 === 0（4 px 反例检出 36 px 并失败）、仰俯纵深比 pitchChinStretchRatio ∈ [0.72, 1.18]、仰头相对正脸下庭比 upChinRatio <= 1.06、歪头 ±22° 底边露黑角 bodyRollBottomGapPx === 0、非光头刘海覆眉率 bangsOverlapBrowRatio > 0.15。每次验收必须额外生成并亲眼目审 2× 脸部与底边特写图 qa-closeup-2x.png，严禁仅看缩略图签收（见 SM-ERR-08 ~ SM-ERR-11）。

五章依次核验转头、仰俯颈影、追视眨眼、六口型和三轴联动。用 ffprobe 独立解码确认 60 fps / 600 帧。工程验证与人工观感签收分开记录，合成桩仅作接口联调。

## Phase 6　先看静态，再看运动

四层空间按原画像素与 UV、角色 CCS、曲面投影、视口 Framing 依次处理。左右虹膜 Alpha 质心确定瞳距和眼轴，眼中点按资产宽高归一化，CCS 以瞳距为 1、向上为正。脸部断面、嘴层矩、身体与脸层交叠和顶边三连像素决定配准。鼻尖由嘴中心估计，绘制在脸皮上的鼻尖按原画 UV 对应三角形重心跟踪。Framing 最后连续缩放居中，指针反向换算，画幅不改变曲面。核对两个 JSON 顶层的 16 字段 ccsAnchors，保留 LIMITED 或 REJECTED 的证据等级。

已有完整包时，以下命令校验 16 层哈希，只刷新两份 JSON 的锚点，全程离线。先构建本次原生引擎和单文件工坊，运行静态分支。

```powershell
python scripts/v37/motion/nb3-gflow-split.py --refresh-ccs-anchors assets/v37/editorial/headrig-cyber
pnpm build:editorial-html
$studio = "../build/开物v3.7-平面与Live2D创作工作室.html"
node scripts/v37/render-editorial-gallery.mjs --phase6 --static-only --standalone $studio
```

打开 ../build/Kaiwu-v3.7-SurfaceNPR-P6/p6_static_yaw_sweep_2x.png 原尺寸，逐格检查 0、10、15、20、25、30、35 度的眼距、鼻尖笔触、嘴角与脸缘。此时关闭追踪、呼吸、眨眼和物理。记录是否换脸、糊鼻、远眼停滞。静态审完后执行完整实拍。

```powershell
node scripts/v37/render-editorial-gallery.mjs --phase6 --standalone $studio --motion-bin native/kaiwu-motion-engine/bin/kaiwu_motion.exe
```

在 index.html 与 p6-antifake-report.json 复核以下结果。

- G0 要求零姿态重投影最大偏差和 RMS 都不超过 0.5 px，UV 漂移严格为零。
- G1 从 −30° 至 30° 每 2° 测眼、鼻、嘴相对共享曲面的最大滑移，限值 0.015 IPD。
- G2 从 −35° 至 35° 每 0.5° 共 141 步，双侧 15° 后眼宽持续下降，25° 到 35° 降幅大于正脸宽度的 1.5%。30° 高比 0.85 至 0.99，归一化宽高二阶差分绝对值低于 0.005。脸皮三角形 det J 大于零，κ 不超过 2.2。
- G3 同看 1280×720、1279×720、1281×720、1024×1024、720×1280 五格，按各自实测瞳距归一化，任意两格最大差小于 1e−4 IPD，后发、远虹膜各自方向一致。
- G4 用 120 Hz 阶跃，眼、头、身、发达到 63% 的时间严格递增。移出时位置速度零跳变，60 fps 鼻尖单帧移动小于 0.04 IPD。另核对 motion-chain.test.ts 的 TS 与 C++ 状态差小于 1e−6。
- 先验干净基线，再依次反转 1279 后发、锁死 25° 后眼宽、移出清零、鼻尖横移 5 px，分别由 G3、G2、G4、G1 拒绝。核对 WebGL2 与 D3D11 每格 RGB MAD 均小于 1 个灰阶，独立解码视频 600 帧、60 fps，末章检查停留缓归。人工签收另记。
