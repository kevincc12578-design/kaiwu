# B02 本机视频读取 · V01 视频部分

在基点 `5310d94e95eb10a044cea26c27a9addb8b887834` 新增独立 Rust 包及本机解码器。隔离环境实际读 18 次元数据、28 次片段，17 次反例如期拒绝。[原始检查输出](green.txt) 包含实际时间、像素、样本和重开结果。尚未通过完整 V01 或双人验收。

## 定向复现

在仓根运行 `python -X utf8 tests/v37/B02/check.py`。首条反例为 screen-01.mp4 的 [0, 0.5) 秒，期望原片帧时间 0、250000、375000 µs。初次在复制待测包时退出 1，错误末行如下，路径缩至仓内。

```text
FileNotFoundError: [WinError 3] 系统找不到指定的路径。: '...\\rust\\crates\\kaiwu-media'
```

首次补包冷编译 22.79 秒，最终复验重新冷编译 25.31 秒，脚本退出 0。脚本在 ORCA_CHAT_SCRATCH_DIR 创建唯一目录，复制 contracts、media、策略与锁文件，仅在副本注册成员，CARGO_BUILD_JOBS=2，cargo-target 独立，运行 `cargo build --offline -p kaiwu-media --example probe`。不使用端口。probe.rs 是仅在临时副本编译的本地测试入口。另执行 rustfmt --check 和 ruff check 通过。

## 交给管控接线

- 在 rust/Cargo.toml 注册 crates/kaiwu-media 并更新根锁，消费端添加路径依赖。包依赖 kaiwu-contracts、serde、serde_json、sha2。解码脚本由 include_str! 嵌入，运行时传可信 Python 绝对路径，实测 Python 3.13.15 隔离模式 -I -B 可导入 PyAV 19.0.2、Pillow 12.3.0、NumPy 2.5.5。FFmpeg/ffprobe 6.1.1 仅用于独立复验。
- 调用 `kaiwu_media::video::read(python: &Path, scope: &Scope<'_>, input: Input<'_>, call: Call) -> kaiwu_contracts::v37::Result<Output>`。同步阻塞，宿主需调度到受控工作线程。项目服务逐次按项目、修订、用途、保留期限与当前授权解析 Input 的 Asset、原件 bytes、video Source、可选 audio Source 及 B01 Scope。仅 Call 来自调用方。授权源无 spanUs 或 region 表示该维度全量许可，限定时须显式传入。实际核对 ID、轨道、来源和许可引用、字节数与 SHA-256、区间和原帧像素权限。有声片请求声音必须有同原件独立声音许可。
- 以下是本地 I01/I02 适配输入。元数据改用 `{"kind":"metadata"}` 作为 request。modalities 可选 video、audio、both，max_edge 为 1 至 8192，保比例只缩小。输出带 type=video_read_call_output、call_id、video_id、sha256 和 output。外部模型请求转换、续传、上下文累计预算和控制面接入待管控集成验证。

```json
{"call_id":"b02","video_id":"review-01","request":{"kind":"clip","start_seconds":0,"end_seconds":0.125,"region":[0.25,0.5333333333333333,0.65,0.2],"max_edge":156,"modalities":"video"}}
```

## 复核要点与限制

- 只读 A06 开发组 15 个 MP4，原件摘要逐项核对 [清单](../../../tests/fixtures/media/manifest.json)。另按第 3 稿 mediaSha256 还原本地合成 case.webm，SHA-256 为 `de91a9a269fa8dea1ccaf22ccd8889df21450837868c0096d27d844c2b51925f`。未提交媒体。留出组未参与。
- 视频 PTS 按有理时间基换算，减去容器起点 originUs，按整数微秒左闭右开筛选，不补造区间起点帧。无 PTS 落入时 frames 为空。片段顺序解码至右界或 EOF，metadata 读取扫到 EOF，以最后可解码帧结束时间给 durationUs。中途停止的片段省略 durationUs。移时 3 秒的无声 MP4 前 500 ms 帧与原件一致。WebM 容器标称 15.008 秒，实际视频 15 秒，删去末尾 4000 字节后实测 13.666 秒，两者越过 1 µs 均拒绝。损坏无法可靠解码时返回一般错误。
- 请求 region 是正向显示画面归一化 xywh。按逆旋转映回原帧，向外取整，核验实际像素，再裁切、转正、缩放。回传 clip.region 及 originalPixels 均为原编码画面，PNG 压缩等级 6。screen-02 的 90° 旋转裁切与 FFmpeg 独立转正后裁切的 156×27 图逐像素相同，重开回包一致。
- 音频从相同区间起点 startUs 回放，原采样率 PCM16 WAV，firstSample 为首个不早于起点的样本索引，paddedSamples 记录时钟空隙补零数。与独立 FFmpeg 全轨切片逐样本对照，AAC 与两段非零 Opus 及静音末段最大差均为 0。无音轨明确 hasAudio=false 且省略 audio。没有生成口述意见。
- 实现面向单视频轨、至多单音轨的 MP4/WebM，支持固定直角旋转和单声道或双声道。每次用原件内存副本从头解码，长片资源占用、极限内联大小、其他编解码组合与部署环境待验。未接路由或 UI，未调用外部模型、上传或付费。独立语音改口归 B03，未实施。没有人工时间位置标注复核、双人签收、盲测或真实客户样本结论。
