# 第六轮管控复验

本轮接收小禾原画、平面工程契约、模型链路验收入口。基点 222b783 至 e01bf47 的根锁、Rust 工作区清单未变，导入树和五份项目原始材料摘要一致。未调用客户账号，未外发或付费。

## 单路结果

|合入与复验|命令|退出码与证据|
|---|---|---|
|L03 69aa259|`python -B -X utf8 tests/v37/L03/check.py`|0，5 项通过，Edge 离线重开三份 SVG。35 层及 12 个眼口姿态见[设定稿](../../character-sheet.md)|
|C01 48f9518，b02e369|`node --import tsx tests/v37/C01/verify.ts`|0，编译 10.05 秒，命中 Rust 1 项。37 例双端一致，含 3 例重开、34 例拒绝。31 份旧图摘要保持一致，见[结果](../C01/results.json)|
|B08 4d8c295，e01bf47|`python -B -X utf8 tests/v37/B08/run.py`|0，编译 33.98 秒，合计 46 秒。实读 1 项、离线链路 5 项、本机旧版本拒绝 1 项，见[证据](../B08/report.md)|

C01 相邻回归在 b02e369 上执行。以下命令均返回 0。

- `node scripts/v37/contracts/verify.mjs` 匹配 R01 的 73 例。使用 `node --import tsx tests/v37/K02/verify.ts` 匹配 54 例。
- `python -B -X utf8 tests/v37/B04/run.py` 匹配 46 例，另有 7 项 Rust 契约测试与 1 项开发样本读取。
- `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-project --test incidents` 命中项目错题重开、重试与撤权 1 项。

## V05 未通过

本机 gflow 0.114.0 拒绝生图，`models show nano3 --json` 退出 2，返回 MODEL_UNKNOWN。没有真实回执。模拟回调只接收已批准的测试片段，超时、中断、无效输出均进入 RECONCILE，重试未再次发送。迟到候选重开未覆盖原图，Pillow 独立读回 160 × 90 的单帧 PNG，SHA-256 为 0cf561cfd58041fc795b2a4fefe3627a3e0e439692aa14dc82250a488a357c56，与台账一致。该摘要来自模拟输出，不能用作真实生图或核账记录。

缺少可信安装、账号及 SKU 权益、素材授权、预算和独立账单。工程仍需补齐 I01–I03 传输、视频调用续传、原生响应到 B04 的映射、B07 许可和预算与工作台会话、采用事务及真实回执核验。D01 可开发本机拆层目录读取、图层复原和整图回退。真实调用、视觉、跨机及人工授权单独保留。

## e01bf47 联调

本次复验各项均退出 0。验收结果按实际覆盖范围记录。

|操作|耗时|观察|
|---|---|---|
|`pnpm check:arch`|3 秒|12 个 crate、10 个 MCP 工具，原 31 套语义检查通过|
|`pnpm --filter @kaiwu/core-contracts typecheck`|2 秒|公共契约检查通过|
|`pnpm --filter @kaiwu/workbench typecheck`|13 秒|现有工作台检查通过|
|`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli`|48 秒|当前 CLI 重建，仍有 54 条警告，含未接线方法|
|`python -B -X utf8 tests/v37/B06/run.py --ui`|22 秒|3 项 Rust 通过，另行启动桥接测试。合成候选离线取消、采用、替换、移除候选后重开、A → B → A 与摘要通过，HTTP 0 请求|
|`python -B -X utf8 tests/v37/R02/run.py`|62 秒|独立副本 7 项通过|
|按[上轮步骤](../wave5/report.md)复跑 r02_loopback_and_stdio 和 r02_incident_transports|9.32 秒|本次生产代码构建的 CLI 与测试服务共 2 项通过|

- 进程 45792，错题回环端口 62725、62726。跨入口 report 与 triage 各保留一个事件和待发项，撤权后拒绝。提案端口 62743、62744。两种 MCP 与 HTTP 同一回执，过时修订返回 STALE_BASE、修订 8。三入口为已有事务用例，尚未覆盖 C01 外层的全部修订。
- 运行文件 cargo-target/debug/kaiwu.exe 的 SHA-256 为 8c40cbdedf414587567982f2c64e358a9d7ce980770dfe88fe68f7768a958e83。隔离离线录屏用 ffprobe 复核，退出 0，VP9、1000 × 800、197 帧，录屏 SHA-256 为 8670137d572c94db1e753aba0e3fb0bda47010d7551a82682d8c18e6c8fc57c8。清单摘要与[首次记录](../B06/manifest.json)一致。

## 后续 L05

2d44fae 合入[小禾 35 层 PSD](../../../../assets/v37/character/xiaohe/xiaohe.psd)，文件 SHA-256 为 be572a983d1479e428f09f2b0acd431228388b1f90a4f81a96b82aaa7325c8ae。`python -B -X utf8 tests/v37/L05/check.py` 命中 4 项，退出 0。复看揭层图，十二个静态组合未见原不透明区域变透明，叠合后通道差值超过 16 的像素为 0。执行 `ffmpeg -v error -i assets/v37/character/xiaohe/xiaohe.psd -f hash -hash sha256 -pix_fmt rgba -` 退出 0，原始 RGBA 哈希与 Pillow 独立解码一致，均为 cc30335445dd3764d999a0fb638bd8bcd4b43f7e9978108d1206bb6903d2497c。未获准启动 Editor，无真实导入和人工签收。[分层证据](../L05/report.md)仅供后续网格绑定复验。
