# E08 批量与性能

基点 `a48bcef65064fa5a193b6e5ea19cc8bd451ac937`。使用 Vite 生产包、当前 Rust CLI dev 构建和本机无头 Chrome。临时端口、隔离数据与信任根，合成色块、占位码和本机字体，隔离终端核准码自动回填。未上传、付费或人工签收。

## 观察

- V07 两轮通过。正式入口「创作工程 → 品牌与批次」同工程先 winter 后 spring，各 20 款不同照片 × 方、竖、横三版。限额 6 项返回后退出进程并迁移目录，重开保留 6 项，续跑至 57 项。分别补第 6 行 47mm、第 15 行 89mm，各仅重试 3 项。再次停机重开及重新核准完整批次，均保持 60 项。未模拟写入瞬时断电。
- 120 份成品按账本地址读取，核对长度、SHA-256、浏览器图像解码、尺寸、行号、五个字段、主色及三张内嵌图。误改 0，重复生成 0。每轮原 57 项记录、字节摘要和修改时间不变，120 个独立输出和请求，每个作业只有一次 SENT，均为 kaiwu-local、NOT_CHARGED，无外发账本记录。每轮另从界面下载补参后的方版校验。错误核准码 DENIED，同号错改 ID_REUSE，未采用素材绑定 NEED_EVIDENCE。隔离副本损坏成品后重开 ASSET_MISMATCH，还原原字节再重开，账本不变、120 个文件哈希复核一致。
- V08 本机达到建议值。正式「标准图形工程」导入 1280×720 分层 SVG，测试画板含根组及 199 个矩形，另有默认三层画板。选中首个矩形连续拖动 30.004 秒，7274 次移动，松手仅一次批准，仅该层变换变化。7350 个 rAF 间隔 P95 为 4.2 ms，3126 个变换变化间隔 P95 为 24.4 ms，最长 110.2 ms。两者均不能等同于屏幕实际呈现帧耗。未用 C02 独立宿主的内存回调成绩。
- 预热一次后同进程关闭再读十次，从点击「读取标准工程」到修订 3 的指定画板 200 层可见，含字体装载、切板与自动化开销。逐次比对全部层变换。中位数 584.415 ms，最近秩 P95 为 589.42 ms。两次导出 SVG 各 46900 字节、摘要一致、均解码为 1280×720。浏览器仅放行同源及内联资源，未观察到外部请求。无宿主级抓包。固定本机及 1440×900 浏览器默认缩放，未获指定参考机确认，不外推到其他硬件或复杂素材。
- [定向用例与撤回回执](checks.txt) 含批量 5 项及 K10 隔离夹具 4 项。覆盖旧修订、权限、未决扣费不再派发、品牌回退与断写恢复。K10 已登记时间线任务在 epoch 4 撤回后，PREMISE 在途一项返回 RECHECK_REQUIRED，已交付一项只留提示，HINT 和无关项目正常完成。**正式批量撤回仍待验**。当前 studio_batch 使用本地 Ledger，未逐成员接入受信 Service::begin_output / finish_output。需管控在渲染前登记并于交付时核验不可变字节，再测在途撤回。不得以品牌绑定拒绝或 K10 夹具替代。

[机器、原始请求路径与逐件对照](report.json) 的 sha57 为补参前摘要，空值对应阻断成员。[原始毫秒间隔](samples.json) 按顺序每 50 个一组。基线缺入口 MODULE_NOT_FOUND。首次直接点子层触发组选择，子层无变换，断言失败，另一次误选按钮超时。修正为点击图层行本身后重测。原始目录分别为下方 tmp 内 E08-Hg0I3Z、E08-jea9FN，正式取样 E08-4eXbph，最终批量 E08-rvezLs（含 TSV、清单、截图、下载及 spring-moved/jobs-v37）。构建根另有 batch-tests.log 和 k10.log。

## 定向复验

仓根执行，以下对应该次退出 0 的命令。Rust 冷构建约 80 秒。复跑请用新的独占 D 盘目录，report 参数换成本次 batch、perf 打印的目录。无需修改产品或共享脚本。

```powershell
$b = $env:E08_ROOT = 'D:\kw37-build\a48bcef6-E08-291eeb30'
$env:TEMP = $env:TMP = "$b\tmp"
New-Item -ItemType Directory -Force $env:TEMP
$env:CARGO_TARGET_DIR = "$b\cargo-target"
$env:CARGO_BUILD_JOBS = '2'
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm --filter @kaiwu/workbench build
cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli
node tests/v37/variants.ts batch
node tests/v37/variants.ts perf
node tests/v37/variants.ts report "$env:TEMP\E08-rvezLs" "$env:TEMP\E08-4eXbph"
pnpm exec tsc --noEmit --strict --noUncheckedIndexedAccess --target es2022 --module nodenext --allowJs --skipLibCheck tests/v37/variants.ts
$env:KAIWU_DATA_DIR = "$b\tmp\unit-data"
$env:KAIWU_TRUST_ROOT_DIR = "$b\tmp\unit-trust"
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu batch::
python -B -X utf8 tests/v37/K10/run.py $b
```
