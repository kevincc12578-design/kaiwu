# B01 作业与素材台账

在 22323e35c40906a891c674ca1315cc928ae04ede 上验证本地持久化与恢复。5 项通过。V05 外部生成和成品验收仍待验。所有 provider、回执、计量和候选均为测试夹具，未登录、上传、联网或产生实际费用。

## 复跑

仓根运行，需 ORCA_CHAT_SCRATCH_DIR。脚本仅在该目录的临时副本中注册模块，使用 B01/cargo-target 和 CARGO_BUILD_JOBS=2。无端口、信任根或全局配置写入。首次冷编译约 3 分钟，初次副本漏带 A04 测试文件，补入后才取基线红灯。后续绿灯编译 76 秒，测试 0.18 秒。

```powershell
python -B -X utf8 tests/v37/B01/run.py --baseline
python -B -X utf8 tests/v37/B01/run.py
```

- 基线从 Git 提取指定提交的 rust 目录，退出 101。两个模块均缺失，见 [red.txt](red.txt)。
- 工作树退出 0。内部命令为 `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu b01_cases:: -- --nocapture --test-threads=1`。见 [green.txt](green.txt)，保留测试输出，移除机器路径。
- 每个用例使用单独临时目录。restart 用工程 p、修订 7、请求 r，参数字节为 `{}`，输入为 `offline input`。测试子进程拿到一次许可即 exit(73)，未执行析构。父进程重新获取写锁，从 pending 查回原号，再次 submit 只取回原作业。随后录入模拟迟到结果 `candidate`，重开读到相同摘要和字节。费用未知时同配置新号被拒，录入明确费用后仅新号可重新申请。其余用例核对状态冲突、同号异体、跨工程、许可、拒绝预算、超时与失败、损坏或缺失索引、部分候选写入失败及同长度改字节。

## 管控接线

在 kaiwu-cli/src/main.rs 注册下列模块。依赖均已在该 crate 中，无需改 Cargo 清单。进程互斥沿用 daemon 的 File::try_lock，实测 rustc 1.99.1，未验证最低版本 1.85。

```rust
mod asset_store;
mod jobs;
#[cfg(test)]
mod b01_cases {
    include!("../../../../tests/v37/B01/cases.rs");
}
```

- 由项目服务持有唯一的 `jobs::Ledger::open(&Path)`。传入共同的私有数据根，工作台和 MCP 不可各自用不同默认目录。索引在 jobs-v37/ledger.json，文件在 jobs-v37/assets/工程号摘要/原件摘要。独占写锁随进程释放。重开仅恢复已提交引用，unreferenced_on_open 统计孤立文件，留给服务审核清理。索引校验和可查意外损坏，不提供防伪或防回滚保证。
- `import(&Scope, &Asset, impl Read)` 与 `read_asset(&Scope, &Id)` 复核许可、期限、长度和原件摘要。先登记输入，Request.command.payloadRef 绑定规范参数摘要，inputs 有序列出素材 ID。inputHash 取动作、参数摘要和有序原件摘要的规范 JSON 哈希。完整 Request 按工程号和请求号判重，换修订、参数、服务、模型、输入或授权引用均拒绝。
- `submit(&Scope, &Request, impl FnOnce(&Job) -> anyhow::Result<()>) -> anyhow::Result<Dispatch>` 在落盘前由调用方核准范围与预算。仅 SendOnce 允许适配器发起一次请求。Existing 返回原作业当前记录，含 SENT 也禁止重发。授权、排队和 SENT 在一次提交中记录，SENT 表示已交出发送权，远端实际接收须看独立凭据。重启转 RECONCILE。相同 provider 与 accountRef 串行，结果或计费未定时禁止新号绕过。
- 可信适配器以历史 Scope 和 requestId 调用 acknowledge、interrupt、confirmed_failure、receive 和 account。只在服务明确失败时用 confirmed_failure，本机停止走 interrupt。receive 只登记候选，无采纳写权。费用状态与输出状态独立，account 收取用量和费用结论。inspect 按请求查询，pending 按工程与修订列出待核记录。输入边界由控制面用真实身份构造 Scope 并解析 Command，服务配置标识必须稳定，禁止传密钥。
- 本次未接公共入口，未实测真实账号、扣费、gflow 模型及迟到回执、图层和保护像素、界面或物理掉电。磁盘写入使用同目录暂存、文件同步和原子替换，Windows 未验证断电持久性。后续须按授权实测，独立核验真实输出。
