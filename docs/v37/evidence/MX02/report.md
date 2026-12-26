# MX02 统一时钟与轨道

基点 `22323e35c40906a891c674ca1315cc928ae04ede`。MXT02 在领域模块与独立页面通过本次定向复验。MXT04 的工程标记和浏览器播放观测符合预期，尚缺外录、真实交付文件和工作台集成。MX01 的 onboarding、stream、checkout、morph_btn 仍保留至 MX05，M-01 至 M-04 未改。

## 重放

在仓根按顺序执行。Node 24.20.0，cargo 1.99.1，Windows，已用 `pnpm install --offline --frozen-lockfile --ignore-scripts` 安装锁定依赖，退出 0。要求当前会话的 ORCA_CHAT_SCRATCH_DIR，使用其 mx02 子目录，不启动服务。媒体测试需要本机 Microsoft Huihui Desktop、System.Speech、FFmpeg 和缓存 Chromium。

```powershell
$env:TEMP = Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'mx02'
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$env:TMP = $env:TEMP
node tests/v37/MX02/rust.mjs
node node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ES2023 --module ESNext --moduleResolution Bundler --allowImportingTsExtensions tests/v37/MX02/clock.test.mts tests/v37/MX02/vectors.test.mts
node --import tsx --test tests/v37/MX02/*.test.mts
node --import tsx tests/v37/MX02/media.mjs
```

- 红灯在基点加首条反例后执行 `node --import tsx --test tests/v37/MX02/clock.test.mts`，退出 1，0 通过、1 失败，`ERR_MODULE_NOT_FOUND` 指向 `apps/workbench/src/v37/motion/clock.ts`。早期单独 tsc 缺仓库的 noUncheckedIndexedAccess 时 eu-level.ts:55 报 TS2367，补齐选项后修正本单测试索引类型。
- 最终四条命令各退出 0。rust.mjs 仅在新副本注册两个成员，以 CARGO_BUILD_JOBS=2 和 mx02/cargo-target 执行 `cargo test --offline --manifest-path rust/Cargo.toml -p kaiwu-motion`。冷编译 79 秒，未计当时的 0 用例。最终编译 4.37 秒，vectors.rs 3/3，TS 9/9，媒体脚本 2 版各 2 档。rustfmt --edition 2024 --check 两份 Rust 源文件退出 0。
- 下一步必须在上一步成功后运行。rust.json 为 Rust 采样结果，TS 逐项比对，并落盘重读修订，媒体脚本读 revision-240000.json 和 revision-0.json。均在临时根。重跑生成同名证据于临时根，播放回调时刻随机器负载变化。

## MXT02

[关键帧及 17 个双端拒绝向量](../../../../tests/v37/MX02/fixture.json) 取 I19 的日期轨，将路径解析成目标 ID date，明确 timeline ID 与 priority 0。加字幕阶跃、弹簧、线性及三次曲线。[逐帧表](frames.csv) 对照 R01 重开、Rust 离线、TS 离线和音频位置输入。每帧的值、速度、检查点逐项一致。maxDelta 是两端属性值最大绝对差。每种帧率做 20 轮正反定位，另测非等距 PTS 向量、暂停、播放被拒、启动中断和时间越界。

|fps|帧数|首帧 µs|帧 179 µs|帧 180|
|---|---:|---:|---:|---|
|30/1|180|0|5966666|INVALID_FRAME|
|30000/1001|180|0|5972633|INVALID_FRAME|

## MXT04

[原始失败与修正](date.json) 按日期轨首键和标记的绝对差检查。±80000 µs 通过，±80001 µs 失败，+240000 µs 失败，复位后为 0。未写入项目错题库。

[实播记录](browser.json) 使用 Chromium 156.0.8078.4 无头独立页面、同一段本机生成的中文配音。FFmpeg 与 Web Audio 分别解码为 48 kHz 单声道，以首个绝对幅度超过 1% 的采样点定位，均为 1599979 µs。每版暂停 100 ms 后读数保持不变，各 20 轮真实往返加 6 个边界定位，seeked 后位置最大差 0 µs，跨越日期两次只发 1 次事件。下表为首次读到对应字幕或非零计算透明度的音频位置减去解码起点。单位 ms。

|工程偏移|倍速|字幕|日期强调|日期判定|
|---:|---:|---:|---:|---|
|240|1.5|12.989|262.595|FAIL|
|240|0.75|0.973|250.665|FAIL|
|0|1.5|12.994|12.994|PASS|
|0|0.75|0.436|0.436|PASS|

浏览器观测没有量到扬声器和显示器物理延时。真实工作台、真实 VFR 文件、双机外录、独立成片解码、人工听看、口型 L2D04 均未签收。

## 接线与实现选择

- ctrl 将 `crates/kaiwu-motion` 加入 rust/Cargo.toml、更新锁及架构成员清单。新增 crate 依赖同仓 kaiwu-contracts 与 workspace serde、serde_json。服务用 R01 的 decode 和可信 Scope，再调 `Motion::new(Timeline, Springs, &Scope)`，通过 frame_count、frame_us(n)、sample(us) 取原轨顺序的 Sample。结果含 value、velocity、checkpointUs。帧数向上取整，帧号乘分母再除分子，最后向下取整到微秒，使用 u128/BigInt。右端可作终点键，不输出该帧。
- 工作台在 `apps/workbench/src/v37/motion` 直接导入 sample.ts 和 clock.ts。用 `const sample = sampler(t, springs)`，其中 t 是 v37.decode 返回的冻结 Timeline。离线调用 `sample(frameUs(t,n))`。实时调用 `playback(t,{audio},sample)` 或 `playback(t,{nowMs:()=>performance.now()},sample)`。调用方 await resume()，渲染循环调用 tick()，经 pause()、seek(us) 控制。只消费 tick 返回的 events，每遍新建播放器，原生音频调速。state 为 null 表示右端。无新增 JS 依赖。
- 冻结 Track 未定义弹簧参数。按轨 ID 单独存 Springs 映射，跟随同一修订保存与读取，缺配、额外配置、不稳定参数均拒绝。检查点只在内存中缓存，重开按参数重建。首键为初值，后续键为新目标，半隐式欧拉 4000 µs 固定网格，切点细分，256000 µs 检查点，临时余步不回写。为限制极长输入，单轨检查点索引超过 100000 拒绝 CHECKPOINT_LIMIT。三次手柄为相对键的有符号微秒和值偏移。空轨和重复目标属性拒绝求值。项目侧参数存储、模块入口与工作台接线由 ctrl 统筹。
