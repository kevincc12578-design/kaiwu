# L08 小禾本地动作与物理

基点 f5fd7e8c71ed3c9cfd1c470c881cf3e6cb1b733c。仅限本地复验。[配置](../../../../assets/v37/character/xiaohe/performance.json) · [回放](replay.mp4) · [逐帧数据](trace.json)。L2D02、L2D03 仍待授权副本上的 .cmo3、.can3、官方运行包、Editor 回放和重开再编辑、角色师逐帧签收。未接触 Editor、用户文档或 SDK，未发布。

- L10 从 @kaiwu/live2d-runtime 调用 `const run = await openPerformance(config, rigText, cues)`。传解析后配置、L06 rig.json 原文和 trace.json 中 cues 同形数组。时间为整数微秒、左闭右开、互斥排序，单段演出总长上限 600 秒。idle 和 explain 循环，greet 单次，搭配 natural、smile、emphasis。切换从当前姿态混合 240 ms，末段后同长回中。动作行依次为微秒、转头角、侧倾角、视线 X/Y、双眼开度。吊坠由耳钉横向加速度驱动，5 ms 固定步长缓存角度，可逆序取帧。
- L09 用 `run.sample(tUs, mouth)`，口型传 0–1 绝对值，0 可强制闭口，省略走表情默认。每帧只消费一次 values，shape 和 dropDeg 供本地 `PerformanceRig().render(frame)`。修改配置副本后重新 open，`run.exportConfig()` 导出配置文本，cues 另存。停止时移除只读叠加层，不写中性值覆盖原件。实模须另实读映射，Editor 预览与恢复只走 L07 身份、授权和冲突复核。
- 基点 Node 导入 performance.ts 报 ERR_MODULE_NOT_FOUND。初测第 127 帧发夹压眉 34 像素，随抬眉上移后消除。仓根 `python -B -X utf8 tests/v37/L08/check.py` 退出 0，4 项 38.518 秒，含 Node 24 采样与修改重开、乱序和中断、口型覆盖、拒绝反例、36 组合及 253 帧。追加 --record 重制证据。TS 5.9.3 `tsc -p packages/live2d-runtime/tsconfig.json --noEmit` 退出 0。沿用 L06 Python 环境和隔离临时根。
- 720×800 H.264 24 fps，逐帧独立解码最大 RGB 平均绝对误差 1.9042 以内。透明度大于 0.5 的配饰与眉眼、口部指定层零交叠。吊坠透明度质心测角 −2.70979° 至 +3.15198°，与驱动最大差 0.03655°。另测迎宾保持，停驱后 2.25 秒余摆约 0.00022°。抽看 12 帧，半闭眼轮廓、发夹随眉移动和侧转发际仍待人工评审。
