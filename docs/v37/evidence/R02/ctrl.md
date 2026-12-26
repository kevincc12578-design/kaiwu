# 8ed047a 管控联调

本次核对导入树和原方案五件摘要均一致。生产接线注册 kaiwu-project 3.7.0、两个受保护路由和工作台持有的作业账本。锁文件仅增加项目包和 CLI 引用。故障注入留在临时副本，未写入生产 crate。专用测试 target 与管控二进制分开。

|操作|退出码|结果|
|---|---|---|
|`cargo check --offline --manifest-path rust/Cargo.toml -p kaiwu-cli`|0|接线通过，仍有未调用代码警告|
|`python -B -X utf8 tests/v37/R02/run.py`|0|95 秒，冷编译 67 秒和 14.98 秒，6 项命中|
|`pnpm check:arch`|0|12 个 crate，原 10 个 MCP 工具名保留|
|`pnpm --filter @kaiwu/mcp-server typecheck`|0|18 秒|
|`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli`|0|23 秒，debug/kaiwu.exe 的 SHA-256 为 1b84679929fb6cf2f70b616170aedc50dd79865778a1665860771fa0330b7cd2|
|`r02_integration::r02_loopback_and_stdio --exact --nocapture`|0|单独复跑，1 项命中，5.84 秒|

最后一项使用 r02-test-target/debug/deps 的 kaiwu 测试程序，R02_REPO 和 KAIWU_REPO_ROOT 指向本次仓库，KAIWU_STUDIO_BIN 指向上表无注入的绝对路径。隔离数据与信任根，测试进程 55504，临时控制端口 53550、预览端口 53551。HTTP 使用测试程序内的控制服务，原生及 TS MCP 使用本次构建。提案 proposal 经三个入口返回同一份 OK、revision 7、refs 为 draft 的回执。改写请求、越权、无效输入分别拒绝为 ID_REUSE、DENIED、INVALID_WIRE。重开见 3 条事件、2 条待发记录，过期基点返回 STALE_BASE 和修订 8。

临时副本并发提交只产生一次修订。替换前异常退出 73 后恢复修订 7、事件和待发各 1 条，替换后异常退出 74 后恢复修订 8、事件和待发各 2 条。未实测物理掉电、真实项目初始化与授权来源、工作台按钮、付费外发或 AR01、AR03 全部用例。

对 A08 中止后的相关包补跑 `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-knowledge -p kaiwu-media -p kaiwu-motion -p kaiwu-preview -p kaiwu-server -p kaiwu-verifier -p kaiwu-project --no-fail-fast`，退出 0，共命中 50 项。零命中目标不作为行为证据。此结果不消除历史私钥缺口。
