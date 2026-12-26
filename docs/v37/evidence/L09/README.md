# L09 原片时钟和口型

基点 71778a77f614ba62df88fdbd98f412869090b2a6。仅限本机工程验证。仓根运行，TEMP、TMP 和 CARGO_TARGET_DIR 指向自有 D 盘目录，CARGO_BUILD_JOBS=2。需锁定的 TypeScript、playwright-core、本机 Chrome、Node 24、Rust 离线缓存、Python + PyAV、FFmpeg。

```powershell
python -B -X utf8 tests/v37/L09/run.py
```

- 基线跑 node --test tests/v37/L09/check.mjs，退出 1，ERR_MODULE_NOT_FOUND 指向 lip-sync.ts。修订后入口退出 0，B03 offline_correction_and_reopen 1 项、独立 FFmpeg 样本比对、严格 TS 编译及 Node 5 项通过。Cargo 首次冷编译 32.54 秒。
- A06-local-synthetic 开发样本 voice-01.wav 的 B03 第二条回放 [3823537,7376916) µs，22050 Hz。原件、回放摘要见测试。[356 个窗口的 PCM 波形和 L08 口型](voice-01.csv) 用原片微秒记录，每 10 ms 取有符号峰谷和 ParamMouthOpenY，末窗截至 EOF。小禾 rig 范围 [0,1]，闭口 0。复验逐窗比较，反向重采样与重开一致。
- 自生成十分钟反相双声道 8 kHz 脉冲，30 fps 离线采样，以开度越过 0.1 匹配已知起点。60 ms 拖尾在 2 倍速仅区分 1709/1797 次，改为 40 ms 后 0.5、1、2 倍速各命中 1797/1797，无多报，原片绝对偏差 P95 分别为 11.083、26.125、56.958 ms，最大 63.458 ms。
- 离线无头 Chrome 159.0.8154.58，1.5 倍速播放，跳至原片 4863537 µs 开度 0.336623，暂停事件回调已归零，实测在 1 ms 内，回拖至 4073537 µs 保持闭口。重复挂载与同段重开并发均拒绝，撤权清源并提示，修正 Chrome 残留 currentSrc 后同控件可重绑。此处测参数回调，未测屏幕和扬声器延迟。

## 接线和缺证

由 ctrl 从 runtime 入口导出 lip-sync.ts。可信项目服务核准语音后，传当前 VoiceRef、绑定该项目修订及原件、区间和回放摘要的 VoiceGrant 与 B03 Recording.replay(spanUs) 给 openLipSync(ref, grant, replay)。切项目、换修订或撤权时宿主 abort 并丢弃旧授权。无写盘、计费或外发接口。

工作台 character/LipSync.ts 的 mountLipSync(audio, voice, render, fallback) 返回释放函数。传空音频控件，render(sourceUs, level) 给 L08 openPerformance 返回的 run.sample(sourceUs, level)。离线可用 voice.frame(run, sourceUs, playing)。授权模型由宿主用 bindCoreMouth(grant.package.groups, core.parameters, manual?) 绑定，缓存当前开度，在 L04 web.ts 的 pose 后、model.update() 前仅调用一次 apply(level)。默认以模型默认值为闭口、最大值为开口，可手工指定各 ID 的闭口和开口值。缺映射向用户展示校准提示。卸载前释放。

正式工作台、项目授权与 L04 钩子待接。Core 参数仅用构造表验证，缺获准模型和 SDK/Core 实机、带时码录像、至少 30 处人工标注及听看签收、后台与图形丢失时完整舞台降级证据。L2D04/05 未整项通过。
