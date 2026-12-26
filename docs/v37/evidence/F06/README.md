# F06 · 本机接手复演，2026-12-13

基点 958c311e4d708042c0453b65c93c156280c68c9b。**V10 待验**。本机 Chrome 自动操作正式工作台，未请真人代签。使用[设计师手册](../../handbook/README.md)和[空白签收单](../../handbook/交接与签收.md)。无需公共入口接线。

## 现成练习

本机从仓根运行。下列路径只定位本轮工件，其他机器按后文重建。把 $bin、$source、$project 带入手册的复制与启动步骤。切勿直接写源目录。

~~~powershell
$b='D:\kw37-build\958c311e-F06-651189fc'
$bin="$b\cargo-target\debug\kaiwu.exe"
$h="$b\c08-AGcBfS"
$s="$b\temp\standard-d4aBMf"
$source="$h\transferred"
$project='c08-lamp'
# 第二课换用下面两行
# $source="$s\start-r3"
# $project='std-test'
~~~

- 第一课用 $h 下 lamp.png、transferred 和 delivery。trial.json、outputs.json、verification.json 和五段本机 WebM 留在隔离根。r6 → r7 的 PNG 差异只在 [55,198,479,263)，商标、台灯、展位无差异。撤销、驳回和复测已走通。无会话 401，锁区 LOCKED_TARGET，仅 ZIP 403，截短包 RECHECK_REQUIRED，旧下载 STALE_BASE，旧窗口未写入。浏览器未见外部或模型请求，项目作业为空。复制到 practice-data 后启动检查返回 c08-lamp r7。
- 第二课用 $s 的 start-r3 和同级四张原料 PNG。moved 为 r9 结果。TTF 取本机 simhei.ttf，SHA-256 为 9b1959db3b3abeb7efdaec26edf7dfe871a6039de8d614af7248575207be629e。只核对本机练习，未分发字体。两包七版日期和品牌一致，三块裁切框替换与候选逐像素吻合，余区及四块未改原图一致。r9 包 SHA-256 为 669c485c2cbad7d6db13a156a88d156df5240e8d49bea921e2b52b908d3528c5。重开后三版 PNG 和两轮四渠道独立解码，r9 三个 HTML 离线播放及减动效静帧可见。cover 仍为旧标题和原图，禁止按换图稿交付。
- 批次记录在 $b 下 tmp\E08-zGNyc1。复制台灯数据到独立根，通过 E08 界面导入练习表。before.json 为 9 成功、3 缺参，换进程重开补参后 after.json 共 12 个不同输出编号，原 9 项记录未变，A4.svg 摘要匹配并含 47mm。sessions.json 记录请求。未测真实计费或账单。
- 缺口复现为基点手册入口 ENOENT。试走中普通「保存文字」停在「请在高级排版中修改」，整图 64 × 64 超裁切被拒，导出预检严格匹配标签超时。改走高级排版、按实际裁切取图、在面板内定位预检后通过。

## 定向重建

用独占 D 盘根替换 $b。需本机 Chrome、Playwright 录像组件、Python/Pillow、ffmpeg、获准使用的同一 TTF。仅在隔离练习环境运行，脚本读取本次本机核准码。先设置变量，每条成功后再执行下一条。复验得到新路径时用脚本首行替换 $h、$s。

~~~powershell
$env:TEMP=$env:TMP="$b\temp"
$env:CARGO_TARGET_DIR="$b\cargo-target"
$env:CARGO_BUILD_JOBS='2'
$env:C08_OUTPUT_DIR=$env:E08_ROOT=$b
New-Item -ItemType Directory -Force "$b\temp","$b\tmp" | Out-Null
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm --filter @kaiwu/workbench build
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli -p kaiwu-verifier --bins
node tests/v37/C08/trial.mjs
# 更新 $h
python tests/v37/C08/verify.py $h
node scripts/v37/open-c08.mjs --root "$b\practice" --data "$h\transferred" --project c08-lamp --check
node tests/v37/F06/handoff.mjs
# 更新 $s
python tests/v37/F06/check.py $s
node tests/v37/F06/play.mjs $s
$env:TEMP=$env:TMP="$b\tmp"
node tests/v37/F06/batch.mjs $h $s
~~~

安装、构建和上述 7 个检查入口均退出 0（启动检查另验停机副本 practice-data）。Rust 冷构建 1 分 28 秒。handoff.mjs 直接执行 STANDARD/channels.mjs 并复用 host，batch.mjs 复用 E08/host.mjs。未执行 F05 或全量回归。

**未完成**　独立设计师及业务授权方提供实际授权样本、换图许可、字体用途证明和独立操作录像。内容、设计、交付、印刷签收人及日期均空缺，需分别在签收单记录。未验真实目标屏循环、纸样、整机断网和外部服务。受控本机演练不构成生产放行。
