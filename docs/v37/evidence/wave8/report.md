# 第八波联调与后续接线

状态 In-Progress。测试树 `33183f886ac0e272ecc7c203fdd375cc48a0dbf7`。复核原始树和五份方案材料。各命令在仓根使用管控 scratch，Cargo 构建根为 cargo-target，并发 4。原始日志保留在 w8，数据根、信任根及临时端口隔离。仅清理本次管控生成的两处 Rust 增量编译缓存。未接触用户文档、外部服务或真实授权资料。

## 合入复测

- [L07](../L07/report.md) 由 d025b43 合入，2a1bf12 接入主程序。CLI 复用工作区 tokio-websockets 和 futures-util 的 sink 功能，锁仅增加两个既有依赖引用。`python -B -X utf8 tests/v37/L07/run.py` 原 10 项退出 0。增加本机入口测试，缺模块退出 1，补入后 13 项及 L06 渲染重开退出 0。`rustfmt --edition 2024 --check rust/crates/kaiwu-cli/src/cubism_editor.rs tests/v37/L07/cases.rs` 退出 0。
- `kaiwu cubism-preview --port <本机端口>` 仅限持有 Editor 席位和模型制作权且批准连接的操作者，在本机交互终端操作已保存副本。分步确认注册、读取、指定模型与单个参数预览及恢复。拒绝或断开不自动重发。当前 CLI 通过管道输入 CONNECT，退出 1 并报告需要交互终端，未联网。回环覆盖丢失回执后重新选择恢复、无重复写、撤权与手改冲突。事件只输出操作和状态。恢复依据驻内存，强制结束进程时无法自动恢复。未连接真实 Editor，UID 重用、原子检查窗口、精度、官方源稿重开重导与角色师签收均待验。
- [K04](../K04/report.md) 由 d666d11 合入。`cargo test --offline --locked --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --test query -- --nocapture --test-threads=1` 退出 0，6 项。`powershell -NoProfile -File tests/v37/K04/reopen.ps1` 退出 0，R03 快照重开 1 项，包含跨项目和证据排除。未接正式操作者目录、工作台和 MCP 授权查询。
- [C04](../C04/README.md) 由 4f442c4 合入。`cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --tests -- --nocapture --test-threads=1` 退出 0，场景 7 项、快照 8 项、错题事务 1 项。跳过的初始化夹具另由工作台实测启动。七次编辑和逆序撤销逐次重开。`python -B -X utf8 tests/v37/C04/crash.py` 在隔离副本注入断写，初次编译 17.48 秒，退出 0。替换前退出 73 保留修订 7，替换后退出 74 恢复修订 8。两者原号重试均为修订 8。未放行日期业务编辑、跨入口场景竞争、锁区像素与人工签收。
- [MX03](../MX03/report.md) 由 d7d088c 合入。设置 MX03_ROWS 为 scratch 下 w8/rust.json。`cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-motion --test mx03 --test vectors` 退出 0，4 项。`node --import tsx --test tests/v37/MX03/edit.test.mts` 初次退出 1，脚本固定读取另一目录。c84b717 改为与 Rust 共用输出位置，6 项和报告所列 tsc 均退出 0。独立核对 [采样表](../MX03/frames.csv)，除换行格式外逐行一致，360 行最大差值 0。
- [C03](../C03/README.md) 由 ea1848d 合入。`node --import tsx --test tests/v37/C03/layout.test.mjs`、`node --import tsx tests/v37/C02/verify.ts`、`pnpm --filter @kaiwu/graphic-engine --filter @kaiwu/workbench typecheck` 均退出 0，分别为 6 条排版测试、10 项场景检查和两包类型检查。

## App 入口与实际服务

33183f8 将时间线放入 GraphicStudio，透传选择和帧回调，要求画布和时间线共用同一工程快照。文字由宿主注入经校验的字体及载荷。下列两条使用 App 组件与隔离测试宿主，尚未在正式项目服务中保存文字、轨道、弹簧和曲线。

- `node --import tsx tests/v37/MX03/browser.mjs` 组件和 App 各退出 0。Chromium 156.0.8078.4 两档各 180 帧、20 轮定位。App 录像 MX03-mpdLxi/edit.webm 由 ffprobe 独立读回 VP9 1320 × 1000、525 帧、21 秒，退出 0。该时长为操作记录。实际音频触发和设备未验。
- `node --import tsx tests/v37/C03/replay.mjs` 合入与挂载后各退出 0。C03-hRpXSu 记录实际 Chrome 组合输入、隔离保存与重开。独立核对 61 个字形。撤销、重开及不透明画布对照差异为零，透明模式差 11996 像素。系统输入法候选窗、竖排、独立导出与视觉验收待补。

下列测试使用同一干净提交。除另列的预期拒绝外均退出 0。

|命令|结果|
|---|---|
|`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli`|14.36 秒，71 条警告。cargo-target/debug/kaiwu.exe 的 SHA-256 为 `478C35B2988A8AD4148EC006BED82FED469EFC6DBC5F0D9DE32EDFD3E9D1BAA6`|
|`pnpm check:arch`、`pnpm --filter @kaiwu/core-contracts typecheck`、`pnpm --filter @kaiwu/workbench typecheck`|架构及两包类型通过|
|`pnpm --filter @kaiwu/workbench build`|有分块体积警告。index-CsK9s70B.js 摘要 `9E613B45FDDDC0CBE496362E7CB18DAD8F01503364F4493FA967BB87D82544D3`|
|`node tests/v37/R03/workbench.mjs`|CLI 3.6.0，PID 44320，端口 55829，Chrome 159.0.8154.58。创作工程只读，路径拦截，授权读取 200、未知拒绝 403、刷新 200，焦点恢复与导出可见，截图 R03-ui-avUTqr/snapshot.png|
|`python -B -X utf8 tests/v37/B06/run.py --ui`|3 项通过，忽略的桥接入口另由浏览器回放调用。录像 B06/recording-iolwhfm0|
|`python -B -X utf8 tests/v37/R02/run.py`|故障注入副本 7 项通过，58 秒|
|按[第五波步骤](../wave5/report.md)复跑两项传输测试|测试进程 64032，端口 63784、63796，7.15 秒。HTTP 测试服务与本次 CLI、TS stdio 回执相同，错题撤权拒绝，迟到回调 STALE_BASE。未覆盖新增场景的实际前端写入|
|`node --import tsx tests/v37/C01/verify.ts`|Rust 1 项、跨端 37 例与 31 个旧工程摘要|
