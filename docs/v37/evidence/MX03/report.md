# MX03 多轨编辑与重开

基点 ee7fbe767da4749d2d7e679b51a97f20a1297a27。MXT02 在 C02 组件隔离挂载和 MX02 双端求值范围内通过。尚未接到 App 和真实项目服务，不作正式签收。

## 复验

仓根执行，Node 24.20.0、pnpm 12.23.0。首次缺依赖时已运行 `pnpm install --offline --frozen-lockfile --ignore-scripts`。仅使用本会话临时根，Vite 编译本地脚本，Playwright 拦截测试页且拒绝其他网络请求，无服务端口。需本机缓存 Chromium、Playwright FFmpeg 及独立 ffprobe。先运行 Rust 输出行表再运行 TS，缺表报错。

```powershell
$env:TEMP=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'mx03'
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$env:TMP=$env:TEMP
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR=Join-Path $env:TEMP 'cargo-target'
$env:MX03_ROWS=Join-Path $env:TEMP 'rust.json'
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-motion --test mx03 --test vectors
node node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --jsx react-jsx --allowImportingTsExtensions apps/workbench/src/v37/motion/TimelineEditor.tsx tests/v37/MX03/edit.test.mts
node --import tsx --test tests/v37/MX03/edit.test.mts
node --import tsx tests/v37/MX03/browser.mjs
ffprobe -v error -count_frames -show_entries stream=codec_name,width,height,nb_read_frames:format=duration,size docs/v37/evidence/MX03/edit.webm
```

- 初始红灯为上述 Node test 的第一例，1602100 µs 应吸附至标记 1602000。退出 1，1 失败，ERR_MODULE_NOT_FOUND 指向 motion/edit.ts。浏览器初版到达首帧超时，日志记录 pointerdown 后首个 input 即 lostpointercapture，帧停在 149。改为显式捕获并保留键盘 range 操作后通过。
- 最终命令均退出 0。Rust 冷编译 28.64 秒，最终热构建 0.08 秒，mx03 1/1、vectors 3/3，TS 6/6，定向 tsc 和 rustfmt --edition 2024 --check 通过。覆盖锁轨后直接调用修改、删除、裁切、锁定子层、冲突写入、失效修订、缺参、非法弹簧、孤立区间、空区间、交叉手柄和越界帧。
- [工程](source.json) 使用 R01 合成数据，按 [挂载程序](../../../../tests/v37/MX03/mount.tsx) 的两段文字与本地可信夹具重放。素材引用和审批均为测试值。浏览器重跑将新工程和视频写至控制台打印的独立目录，随机组与轨道 ID 每次变化。Rust 和 TS 默认重读提交的工程。
- [编辑录屏](edit.webm) 为 Chromium 156.0.8078.4 无头浏览器实际操作。ffprobe 独立解码 VP9，1320×1000、20.92 秒、523 帧，SHA-256 1acffa2faa0ac5cb67941cff72133edf32819a2a79b6cef79351c9c29da44aa8。录屏帧数是操作记录的长度。工程本身 6 秒。
- 修订 7 选择相邻文本并调用 C02 分组至 8。新增 opacity 三次曲线，1600311 吸附至 1600000。x 弹簧质量 1、刚度 120、阻尼 12，裁切 [400000,5000000)。删轨后撤销，锁轨禁写。拒绝保存保留草稿，重试至 9。落盘后重新导航读回，修改首键至 0.45 保存为 10，再撤销为 11，180 帧恢复至 9。最终一次 30 fps 连续预览读到 180 个索引，逐项与保存后重开前状态一致。较早一次读到 178 个索引，实时预览可能掉帧。两档浏览器各往返拖动 20 次，分数帧率使用同工程切换 fps 的副本。
- [同帧表](frames.csv) 以修订 9 为准。30/1 和 30000/1001 各 180 帧，末帧分别为 5966666 和 5972633 µs，第 180 号均拒绝。Rust clipped_frame 与 TS frames 的值、速度、检查点及空区间完全相等，360 行 maxDelta 均为 0。TS 另以可控单调时钟连续访问各帧及倒序定位 20 次，标记每档只触发 1 次。该例没有真实音频，未实测语音设备。

## 管控接线

- 工作台导入 v37/motion/TimelineEditor.tsx 的 TimelineEditor 和 edit.ts 的 reopen、apply、frames。无新增依赖。C02 的 timeline 传入组件，onSelection 将 {boardId,ids} 送入 selection。传入已授权 scope 和 snapshot。使用现有非空时长的时间线，允许零轨。没有时间线时宿主先提供选定时间线及独立记录。样例见 mount.tsx。
- reopen(raw,scope) 校验 {doc,motion}。doc 为 R01 GraphicProject，motion 为当前时间线独立的 {projectId,revision,timelineId,springs,locked,clips}。springs 和 clips 按轨 ID 索引，locked 为轨 ID 列表。切换其他项目或时间线前处理草稿。场景修订也要同步更新记录的 revision。保留其他时间线的数据。
- onSave({base,candidate,operations}) 返回 Promise<Snapshot>，服务从可信基点重放操作、核对权限锁区和版本、原子写入两部分，成功后向组件重新发布同一新修订。拒绝时抛错。onUndo(base) 可选，仅在存在可撤销保存时提供，服务核查锁及历史后生成新修订。草稿撤销不写服务。App、控制面持久化、跨会话冲突与真实审批由 ctrl 接手。
- onFrame(timeline,index,values) 输出原轨顺序的预览，null 表示裁切外不写属性。宿主按 target/property 合成至画板。编辑预览是无声帧索引播放，音频实时播放仍走 MX02。Rust 端 Motion::new 后调用 clipped_frame(index,&clips)，区间类型 BTreeMap<String,[u64;2]>，采样后屏蔽以保留弹簧原始相位。未做成片、全工作台、人工视觉签收或全量回归。
