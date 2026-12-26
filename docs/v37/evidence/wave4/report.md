# 音频、素材、授权与根因复验

管控分支 kevincc/ctrl-kw37，合入点 9b1b8b2。核对导入树、五份原始材料摘要一致。相对 4e3ba52 未更改工作区依赖或锁文件。所有写入使用独立临时目录。外部发送只用本机回环，未登录、上传或付费。

## 分路复验

|合入|命令|退出码与观察|
|---|---|---|
|B03 977ce9b，f77c769 注册|`python -B -X utf8 tests/v37/B03/run.py`|0，编译 19.18 秒。工作区命中 6 项，零忽略，FFmpeg 比对 MP3 全段和两条 WAV 原话一致|
|K03 f9440f8|`cargo test --offline --locked --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --lib --test triage -- --nocapture --test-threads=1`|0，编译 3.33 秒。8 项库测试、4 项集成测试通过，覆盖五类去向、项目隔离、重开与复发|
|B07 58ae461|`cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- b07_cases:: b01_cases:: b05_cases:: --nocapture --test-threads=1`|0，编译 58.83 秒。6 项授权和 10 项相邻用例通过。B05 实机版本探测另测，本次忽略 1 项|
|B06 fb2bea8，9b1b8b2 注册|`python -B -X utf8 tests/v37/B06/run.py --ui`|0，编译 8.48 秒。Rust 3 项，测试桥另行启动，Chromium 离线重开通过|

B03 在原片 500000–3323537 µs 和 3823537–7376916 µs 定位两次提及展位的语音，分别保留 B-25 和改口 B-26。分段按原始音频解码量计，结果来自[离线标注](../B03/report.md)，不代表模型理解。普通 Cargo 测试不准备原片，必须使用上表脚本执行全部六项。

B06 对合成 PNG 执行预览、取消、采用、替换、移除候选后重启和 A → B → A 切换。两张图均为 320 × 180，1131 与 1123 字节。清单校验值与[首测](../B06/manifest.json)一致，HTTP 请求数为 0。管控副本 offline.webm 的 SHA-256 为 b5a1f999a6728591f3be9f551f8ffd3cd8ba36cb173c0170ca24462334d5c54b，ffprobe 退出 0，VP9，1000 × 800，200 帧。该测试使用组件桥和模拟审批。

B07 拒绝外发和仅本地时测试回环未收包，授权时只收到 8 字节。未报价与超预算暂停，撤销后不能复用授权。详见[授权边界](../B07/report.md)。K03 的测试用合成记录，见[归因结果](../K03/report.md)。

## 当前版本联调

|命令|退出码|耗时与结果|
|---|---|---|
|`pnpm check:arch`|0|7 秒，12 个 crate、10 个 MCP 工具|
|`pnpm --filter @kaiwu/workbench typecheck`|0|11 秒|
|`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli`|0|11 秒，仍有未调用代码等 54 条警告|
|`python -B -X utf8 tests/v37/B02/check.py`|0|32 秒，18 次元数据、28 次片段和 17 次拒绝|
|`python -B -X utf8 tests/v37/R02/run.py`|0|80 秒，含独立副本编译 56.29 和 11.41 秒，6 项通过|
|`r02_integration::r02_loopback_and_stdio --exact --nocapture`|0|9.26 秒，1 项通过|

最后一项按 [R02 管控步骤](../R02/ctrl.md) 将 KAIWU_STUDIO_BIN 指向本次 cargo-target/debug/kaiwu.exe，SHA-256 为 d468cd8e8b36c268be1e94122a5a01fad8abdb5ca60ffe012380916852c5bf07。测试程序 PID 52984，回环控制与预览端口 55980、55981。HTTP 测试服务与两个 MCP 入口返回同一 proposal、revision 7、OK，重开后 3 个事件、2 条待发记录，旧请求基点返回 STALE_BASE、revision 8。覆盖已有提案入口。

## 待接线与待验

- 06 路已交接。项目服务需在 LOG_INCIDENT 事务中按可信主体和证据调用 K03 plan 与 status，不能在事务之前独立改写账本。真实审批、KB01 与 KB02 待验。
- B02/B03 在权限复核后读原件。B07 只允许服务端操作人授权，send_media 与 generate_image 已负责一次提交。实际网络、凭据、授权样本、保留期限与账单待验。
- 工作台还需将 AssetTray 绑定具体项目、会话票据和审批，采用后与项目 COMMIT 一起更新引用。真实生成、放置分辨率和人工签收缺证，GD04 保持待验。
