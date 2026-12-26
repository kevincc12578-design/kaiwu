# 画布、快照、拆层与角色绑定联调

被测提交 `a9dd6a9d23f4e7d67b51ec9d273b5b289fc2bb64`。状态 In-Progress。管控分支的原始导入树和五份方案材料摘要复核一致。C02 注册新增工作台到 graphic-engine 的工作区依赖，冻结离线安装退出 0。D01 登记模块，Rust 锁不变。下列程序使用管控临时目录、独立数据与信任根及临时端口。所有命令从仓根运行，构建目录为 `$env:ORCA_CHAT_SCRATCH_DIR/cargo-target`，Cargo 并发 4。临时原始日志在 `w7`。不在仓库记录本机根目录或会话令牌。

## 各路定向复验

|提交|命令|退出码与观察|
|---|---|---|
|C02 · 4e93712| `node --import tsx tests/v37/C02/verify.ts`、`pnpm --filter @kaiwu/graphic-engine typecheck` |均 0，10 项场景断言|
|C02 · 4e93712，App 挂载在 d71d4af| `node --import tsx tests/v37/C02/replay.mjs`、`node tests/v37/C02/compare.mjs` |均 0，Chrome 五种宽度。SVG 和 Canvas 的 rAF 间隔 P95 均 4.2 ms。App 挂载后再跑 replay 退出 0|
|R03 · efb1145| `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --tests -- --nocapture`、`cargo check --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli` |均 0，8 项快照与 1 项错题事务，含过期、缺权、降级、篡改和只读重放|
|D01 · 560b0ad| `python -B -X utf8 tests/v37/D01/run.py --evidence` |0，14 秒，4 项。隔离副本使用已登记模块。Pillow 独立复核 8 个像素，1 个可见差异、1 个遮挡点。坏层保留原件，无重新计费|
|L06 · a9dd6a9| `python -B -X utf8 tests/v37/L06/check.py` |0，30 秒，7 项。145 帧重新渲染后与提交的视频逐帧比对，最差 RGB 平均绝对误差 1.955 以内|

[C02 交付](../C02/README.md) 的编辑器通过 App 的 studio 属性接收画板、载荷解析器与提交回调。管控二次回放使用受控测试宿主，双板 200 层，30 秒拖动 5418 次移动，7356 个帧间隔，P95 为 4.2 ms，拖动仅松手提交一次，全程接受 11 次操作。十次本地重开中位 113.34 ms。机器为 Windows 10.0.26300，Intel Core Ultra 7 265KF，内存约 32 GiB。原始帧间隔和请求在 `C02-RUeQm6/report.json`，对照在 `C02-compare-PY1TP0`。尚缺参考机、重复离线导出、正式载荷与实际项目服务写入。

## 合入树联调

- `cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli` 退出 0，10.22 秒，71 条警告。调试程序 `cargo-target/debug/kaiwu.exe` SHA-256 为 `164C5DE4395BED682029C9ACE59EAFEB2DF6481490E2AE1177393FEAA6516B49`。
- `pnpm check:arch`、`pnpm --filter @kaiwu/core-contracts typecheck`、`pnpm --filter @kaiwu/workbench typecheck`、`pnpm --filter @kaiwu/workbench build` 均退出 0。Vite 有分块体积警告。工作台 `dist/assets/index-BnDTb1Fe.js` SHA-256 为 `2C391C281C2D0DD9F108BF1519FC679E53F2BA4369F21761AC42FE01CA6FE5EC`。
- `node tests/v37/R03/workbench.mjs` 退出 0。测试显式执行仅限隔离目录的一个初始化用例，然后运行本次 CLI 工作台，PID 62336，控制端口 55370，Chrome 159.0.8154.58。创作工程入口拦截路径输入且未发请求。读取授权合成工程返回 200，展示修订 7、两块画板、图层和待核日期。未知工程 403 且清空原文档。Escape 返回入口焦点，刷新后重新读取 200，仍为修订 7。无页面异常。测试结束关闭浏览器与本次服务。
- `python -B -X utf8 tests/v37/B06/run.py --ui` 退出 0。3 个素材测试，另 1 个桥接入口在浏览器回放时单独调用。录像目录 `B06/recording-al2t037f`。
- `python -B -X utf8 tests/v37/R02/run.py` 退出 0，98 秒，隔离故障注入副本 7 项。按[第五波步骤](../wave5/report.md)再以正常构建的 CLI 复跑两项传输测试。测试进程 35932，控制端口 56260、52141。HTTP 测试服务、原生和 TS stdio 同回执，重放、编号重用、拒绝、错题撤权、旧修订冲突命中预期，退出 0，8.69 秒。
- `node --import tsx tests/v37/C01/verify.ts` 退出 0，Rust 1 项、双端 37 例和旧工程 31 份摘要。与旧站重门禁分别记录。

## 界面修复与待验

复查截图发现 1440 像素时项目列表加载后导出按钮被挤出可视区。加入工具栏溢出断言后重跑 `node tests/v37/R03/workbench.mjs` 退出 1，超宽 62 像素。b5c63fd 调整选择框宽度并保留完整项目名提示。工作台 build、typecheck 和同一脚本退出 0，超宽归零，200、403、200 和焦点检查均通过。[修订后的画面](snapshot.png) 来自 PID 52272，控制端口 50455。程序仍为上述 CLI 3.6.0，工作台 `dist/assets/index-C0sMSFQr.js` SHA-256 为 `EDF4328AB1DAD78030BCFD9C7F1009E107A0B86AF0C99675EBACDE0C188230D4`。

- [R03](../R03/README.md) 真实会话入口当前只读。正式初始化、独立可信授权与图层载荷目录、受控修改和撤销仍待接线，后续 C04、K04、R05 联调。此轮未测增量等价或正式用户工程。
- [D01](../D01/report.md) 只验证离线和模拟已核账候选。服务授权来源、工作台采用、真实拆层映射及账单待补。本机 gflow 0.114.0 无 layers，真实回执仍为零，未上传、付费或生成。
- [L06](../L06/report.md) 本地自有网格与关键形不代表官方工程。L07 仅可在批准后连接授权副本。Editor 导入、cmo3 重开、重导、回弹和角色师签收待补。
