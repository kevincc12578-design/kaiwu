# 预览、设计要求与项目错题联调

## L04

6eac22c 合入 10e25ed，0cb3764 将公开的 openPreview、PreviewGrant、PreviewHost、WebFramework 注册为工作台依赖。新包沿用当前工作区的 3.6.0 版本标记，未升级发布版本。锁文件只登记本地链接及空依赖包。未加入厂商 SDK、Core 或模型文件。

- `pnpm install --frozen-lockfile --offline --ignore-scripts`、`pnpm --filter @kaiwu/live2d-runtime typecheck`、`pnpm --filter @kaiwu/workbench typecheck` 均退出 0。
- `python -B -X utf8 tests/v37/L04/run.py` 使用包的 index.ts 导出，退出 0。Chromium 156.0.8078.4 命中 23 个检查点，实例创建与释放各 16 次。对本轮录屏执行 `ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=codec_name,width,height,nb_read_frames -of csv` 退出 0，VP9、800 × 420、128 帧。[首测](../L04/README.md)的 126 帧为另一次录屏。
- 使用模拟框架与独立测试审批。未接入真实授权、B06 静态素材与完整 App。真实动作、贴图、表情与音轨待获准的 SDK、Core、模型和角色授权后验证。

## B04

6b4ead8 合入 938d64e，15ffa7e 导出 Rust 和 TS 公共入口。`python -B -X utf8 tests/v37/B04/run.py` 退出 0。工作区编译 10.37、9.21 秒，6 项契约、1 项真实媒体读取命中。46 例双端一致，其中 6 例重开，40 例拒绝。日期冲突与展位改口的[逐条来源](../B04/report.md)来自开发集草稿。未进行真实模型识别、人工确认和跨画板修订。

## K03 与 R02

d14f958 在可信本地适配器中提供 stage_report 与 stage_triage。对外命令仍仅传 LOG_INCIDENT 和内容摘要。初报身份、项目、修订、知识快照与指纹由服务重新确定。工作台可归因，MCP 不能代作归因。提交先在同一份项目事务内记录事件、回执、待发项，再按不可变前缀投影至项目专有账本。重试按当前权限核验，修复投影不产生新请求或新版本。错题不改变画板修订。

运行 `cargo test --offline --manifest-path rust/Cargo.toml -p kaiwu-project --test incidents`，接线前退出 101，缺依赖与登记方法。接线后 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-project -p kaiwu-knowledge` 退出 0，命中 13 项。隔离测试将两条私域投影移至测试目录，恢复后逐条相同，再次投影新增 0 条。另测错主体、越权、重发、同号异体、撤权与重开。此处均为合成数据和测试授权，未接真实身份、工作台登记按钮、组织规则签发或 K08 实际复测。

## bed898a 联调

导入树和五份材料摘要核对一致。下列命令均退出 0。

|操作|耗时|结果|
|---|---|---|
|`pnpm --filter @kaiwu/core-contracts typecheck`|2 秒|公共导出通过|
|`pnpm check:arch`|1 秒|22 个版本标记、10 个 MCP 工具与 12 个 crate 一致|
|`node scripts/v37/contracts/verify.mjs`|1 秒|R01 原 73 例一致|
|`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli`|27 秒|仍有 54 条警告，含待接线的控制面方法|
|`python -B -X utf8 tests/v37/R02/run.py`|70 秒|隔离副本命中 7 项，含两处事务崩溃和新增错题双入口|
|`r02_integration::r02_loopback_and_stdio r02_integration::r02_incident_transports --test-threads=1 --nocapture`|10.42 秒|另行指定本次生产代码构建的调试版 CLI，命中 2 项|

最后一项取本次 R02 日志指定的测试程序 kaiwu-020e03c2586f7c09.exe，PID 53276。HTTP 控制服务在该测试程序内运行，两种 MCP 使用 KAIWU_STUDIO_BIN 指向 cargo-target/debug/kaiwu.exe，SHA-256 为 91bc662e415281d676e8374a6bd08d297329c1b4bedeb8261e490b11a06c4ddc。

错题回环端口 62446、62447。原生和 TS MCP 对 report 返回同一 initial，HTTP 主体不可冒用。工作台归因 triage 返回 classified，MCP 不可代替，撤权后重试被拒。重开仍为修订 7、2 个事件、2 条待发记录。原有提案端口 62468、62469，三入口返回 draft，旧基点返回 STALE_BASE 和修订 8。
