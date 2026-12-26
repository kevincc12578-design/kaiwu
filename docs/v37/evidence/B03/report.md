# B03 独立音频读取 · V01 局部证据

基点 4e3ba528fea33c5c8d10aaf950a2fb1f942beb20。仓根执行，需 ORCA_CHAT_SCRATCH_DIR、Rust 离线缓存、Python（实测 PyAV 19.0.2）及 PATH 中的 FFmpeg。副本保留 B02/probe.rs，仅在副本注册模块。CARGO_BUILD_JOBS=2，目标目录为本会话 scratch/B03/cargo-target。无端口、联网、上传、付费或共享配置变更。

```powershell
python -B -X utf8 tests/v37/B03/run.py --baseline
python -B -X utf8 tests/v37/B03/run.py
```

首次冷编译 31.00 秒，副本漏带 kaiwu-policies.json，补齐后基线 15.99 秒退出 101。最初反例 budget(64 << 20, 16000, 1) 应拒绝耗尽的上下文，实际编译诊断摘录如下。当前脚本基线还会编译后续反例。

```text
error[E0583]: file not found for module `audio`
 --> crates\kaiwu-media\src\lib.rs:4:1
error[E0425]: cannot find function `budget` in this scope
 --> crates\kaiwu-media\src\cases.rs:4:16
```

修订后退出 0，6 项通过，见 [green.txt](green.txt)。独立 FFmpeg 解码比较完整 MP3 回放和两条 WAV 原话，PCM16 逐字节相等。两种录音均预留历史占用 64 MiB 减 220500 字节，每段独立上下文，重叠 2 秒。时间均为左闭右开微秒。

|原片|索引|全局区间|解码字节|离线标注及段内区间|
|---|---:|---|---:|---|
|note.mp3|0|[0,4593750)|220500|无|
|note.mp3|1|[2593750,6253041)|175646|无|
|voice-01.wav|0|[0,5000000)|220500|展位是B区25号。 [500000,3323537)|
|voice-01.wav|1|[3000000,7376916)|193022|不对，改成B区26号。 [823537,4376916)|

note.mp3 SHA-256 为 bfcc4a60a306918ae6f80f10fa1bc88aaf916e7c504024baef91bd422cba33b3，首个有效采样为零点，共 150073 帧，24 kHz。voice-01 摘要见日志。重新读取原件后恢复离线标注，第二条全局 [3823537,7376916) 到达 EOF。否定测试使用构造的语气标签，改口使用 A06 开发集草稿。按时间交叠且目标、值、语气和去首尾空白原话相同合并，保留不同意见，不自动确认。未实测模型理解、人工标注签收、工作台或整项 V01。

## ctrl 接线

在 kaiwu-media/src/lib.rs 加入 `pub mod audio;`。沿用该包现有依赖和 B02 可信 Python 绝对路径，PyAV 必须可在 -I 下导入。B01 按当前权限重新读取原件，项目服务提供已授权的 Scope、Asset 和音频 Source。每次授权变化后丢弃旧 Recording。

- `audio::read(&Path, &Scope, &Asset, &Source, &[u8], history_bytes: u64, overlap_us: u64) -> Result<Recording>`。历史含视频声音及先前对话。每段单独发送，续用同一上下文须重新核算历史，不得直接拼接。支持 PCM WAV、MP3 单音轨，单声道或双声道，8–192 kHz。本地输入限 100 MiB、PCM16 缓冲限 256 MiB、最多 4096 段。每段同时限制 20 分钟、剩余解码预算和含前缀的 50 MiB 内联 WAV 地址。
- `segments()` 提供索引、片段键、原片时间、起始采样、解码字节。用 `replay(segment.span_us)` 得到 WAV 字节，供授权适配器封装 input_audio。传输与模型回执留给上层。按原片采样起点截取，时间向下取整到微秒，回放边界向上取整到采样。
- `merge(&Scope, Vec<Annotation>) -> Result<Vec<Opinion>>`。由适配器绑定请求的 index 和 key，传入 localUs、target、quote、value 和 tone（statement、negation、correction、uncertain）。用 `replay(opinion.span_us)` 直接回放。拒绝换段、错摘要、越权、空采样、越界、损坏或不支持的格式。
