# MEDIA · B02/B03 原生入口

基点 `71778a77f614ba62df88fdbd98f412869090b2a6`。仅在 D 盘副本给 kaiwu-cli 加 `kaiwu-media = { path = "../kaiwu-media" }`、main.rs 的 `mod native_media;` 和锁内一行依赖。正式接线由 ctrl 合入，需已安装 PyAV、Pillow、NumPy 的可信 Python。

1. 项目服务从当前目录解析字段及已授权 Source，用 `native_media::prepare(&ledger, &scope, python, Review { field, picture, sound, span, rounds })` 生成待审片段。每次一个字段，视频以原片时钟计，须有整帧权限，模型按需裁切。音频每次一个 B03 段，按实际采样起点换算，长录音由调用方按 segments 分单审批。preview 为 B02 解码 JSON 或 B03 的通道数 u16、采样率 u32 和 PCM16 小端数据。
2. 用 `delivery()`、`payload_ref()` 构造 B07 Terms 与 Request，provider 取 openai，模型取 gpt-6.3-astra。操作者批准后走 `grant_outbound`，在独占账本的阻塞线程调用 `native_media::send(&mut ledger, origin, &scope, &req, &prepared, &account)`。服务端独立核对账号、SKU 与总价上界，覆盖全部轮次和重放。音频 1 轮，视频最多 8 轮，重放也计入 quantity，内联总量小于 96 MiB，单轮输出至多 4096 token，整单 120 秒。超时只查账，不重试。
3. `native_media::reopen(&ledger, &scope, &req)` 回读 Observation 和 BriefReceipt，按证据 ID 授权，再用当前 BriefCatalog 调用 B04 build。人工意见另列，禁止作为该入口的输出。原生作业保留一个 B08 JSON 输出，独立审计资产 `native-{job.id}` 记录请求与响应摘要、轮次 ID、用量和已读证据。费用为 Unknown，须可信对账后再用 Ledger::account 结算。

## 定向复验

隔离目录 `D:\kw37-build\71778a77-MEDIA-08ae3af5`，TEMP、TMP、数据根、信任根、CARGO_TARGET_DIR 均独立，CARGO_BUILD_JOBS=2。MEDIA_PYTHON 指向 python.exe 绝对路径。首次 wire.py 缺 responses.py，见 red.log。接线后以下均退出 0。

- 仓根 `python -I -B tests/v37/MEDIA/wire.py` 3 项，检查裁切采样、原声截取、静音、越界及累计解码上限。
- 副本 rust 下 `cargo check --offline -p kaiwu-cli --bin kaiwu` 见 check-final.log。服务未接线有未使用警告。
- 同目录 `cargo test --offline --locked -p kaiwu-cli --bin kaiwu native_media -- --nocapture` 4 项，见 test.log。合成 conflict-01.mp4 与 voice-01.wav 真实解码，测试构建只连接临时回环端口，检查三轮视频、音频改口、B04、权限及撤回、超预算、修订和请求冲突、坏回执、超时重开不重发。

协议依据为 [视频](https://developers.openai.com/api/docs/guides/tools-video-understanding)、[音频](https://developers.openai.com/api/docs/guides/audio-understanding) 和 [Responses 类型](https://developers.openai.com/api/reference/python/resources/responses/methods/create)。使用标准库 HTTPS，不依赖 SDK 重试。未外发、未验证真实账号模型权限、第三方回执、账单、工作台或人工视觉签收。
