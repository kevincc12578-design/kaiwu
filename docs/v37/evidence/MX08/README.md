# MX08 · MXT03 局部复验

基点 `4c8c911d`。工作台独立入口 `apps/workbench/src/v37/motion/responsive/index.tsx`，公共路由未改。由主机传入经 MX03 reopen 授权的快照、已加载字体、E04 日期关联与各版品牌和展位锁层 ID。调用 `reflowPoster(snapshot,font,variants,anchors)`，按 board.id 选版。F02 和 MX09 可用 `poster.frame(null)` 读静止构图，`poster.frame(n)` 读离线帧，拒绝稿仅开放 report 诊断。预览使用 `<ResponsiveStage poster={poster} index={n} spatial={spatial}/>`，沿用外部时钟。可选 MX06 装饰需同帧网格，限定于产品框内，静帧由 MX06 另行校验。

- `pnpm exec tsc -p tests/v37/MX08` 退出 0。首次运行测试缺少 responsive/check.ts，退出 1。实现后 `node --import tsx --test tests/v37/MX08/check.test.mts` 退出 0，8/8。设置 MX08_OUTPUT 为已有临时目录可重建完整 trajectories.json 和 rejected.json。
- `traces.json` 各序列按 channels 排列，未运动的框与宽高见 still。endpoints 包含首帧、末帧和结束前 1 微秒。extrema 含关键点、极值、裁切边界及邻点。intersections 为进入重叠的整数微秒。960×540、720×720、540×960 各 240 帧通过。反例为标题在前 30 ms 向上再返回，逐帧均无重叠，区间检查分别在 4896、4172、3477 µs 拒绝。仅认证轴对齐平移，支持 step、linear、smoothstep 和 cubic，弹簧与任意变形不放行。
- `node --import tsx tests/v37/MX08/browser.mts` 退出 0，见 browser.json。Chromium 独立测试宿主，使用本机黑体、MX04 海报与 MX06 场景。9 张关键帧解码，锁区摘要一致。键盘跳转、切版、减动效、真实隐藏恢复、断开 WebGL 回退与重开均实测。早期重开曾在半透明装饰区域出现 1 级通道差异，仅产品区域允许该误差，本次差异为 0。静态与隐藏时无新增绘制，组件响应索引，无自建帧循环。
- 本机原件位于 `D:\kw37-build\4c8c911d-MX08-f9e2a6bd\tmp\mx08-KNjGFl`，含 source.json、PNG 和 replay.mp4（FFmpeg 解码成功，170 帧）。仅测试素材和配音时间点，未测音频、正式入口、生产授权与人工视觉签收。纯只读，无提交、发送或计费路径。
