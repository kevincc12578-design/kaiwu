# 开物 v3.7 本机试用

仅供本机审阅，不得发布。构建提交 `94e97e1d5a3f1bd183bdf3e1d588d7b2104917e2`。旧试用版未覆盖。

复制 `D:\kw37-build\ctrl-resume-ed29eb2\Review-94e97e1d` 到新目录，读其中的「使用说明.txt」，按表选择一个入口。使用 Node 24 和 Chrome，保留终端核对一次码，关闭时按 Ctrl+C。样例均用合成输入，运行数据、授权和临时目录按入口隔离。跨目录接手要保留停机后的对应数据，ZIP 不单独授予权限。

|启动文件|操作|可复核实物|
|---|---|---|
|Open-Lamp.cmd|读取快照，c08-lamp r7。标题、日期、装饰条可改，商标、展位与产品锁定|outputs/Lamp 有两版 ZIP、PNG、JPG 和基础 SVG|
|Open-Channels.cmd|标准图形工程，std-test r3。选择获准的本机 simhei.ttf 后读取工程，练习七版日期联动|inputs 下的三版替换原图，outputs/Channels 下的 r3 工程和四份交付件|
|Open-Edited.cmd|标准图形工程，std-test r9。已换图的三版为 wide、square、story，cover 仍为原稿|outputs/Channels 下的 r9 工程、三张 PNG 及四种渠道输出|
|Open-Notebook.cmd|读取快照，kbwire-demo r4，查看错题复测。缺独立签批时禁止关单|本机项目和 Preview-Notebook.png|

另有批量续跑样张 `outputs/Batch/A4.svg`，独立合成演练成片 `outputs/Movie/web/movie.webm`、网页包和 60 帧 PNG 序列。音轨为合成纯音，立绘为静态回退。审阅 PDF 来自 F01，禁止印刷生产。字体不随工程分发，设备需自行具备对应使用权。[手册](../handbook/README.md)及空白签收单随包。

## 构建和复验

管控在隔离 TEMP、独立目标目录、数据目录和信任根中执行。工作台 typecheck、build、`node scripts/v37/boundaries/check.mjs`、`cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli -p kaiwu-project -p kaiwu-verifier --bins` 均退出 0。CLI 有未使用代码警告。运行记录在 `D:\kw37-build\ctrl-resume-ed29eb2\verify2`，每项有对应 .log 和 .result。以下命令均退出 0，h、s 对应本次演练输出，复跑用新目录替换。

|日志|实际命令|结果|
|---|---|---|
|lamp / lampverify|node tests/v37/C08/trial.mjs 和 python -B -X utf8 tests/v37/C08/verify.py h|h 为 c08-Q2YRQE，五段录像，迁目录续改，r6 至 r7 三个保护区均未变|
|std / stdverify / play|node tests/v37/F06/handoff.mjs、python -B -X utf8 tests/v37/F06/check.py s 和 node tests/v37/F06/play.mjs s|s 为 tmp/standard-D9PyFk，七版日期、三版换图、四种输出、离线播放和减少动效通过|
|kb|node tests/v37/KBWIRE/workbench.mjs|tmp/kbwire-p7jSJK，错题复测重开|
|batch|node tests/v37/F06/batch.mjs h s|tmp/E08-rkQlZG，保留 9 件，仅补 3 件，单件 SVG 下载摘要相符|
|movie|node --import tsx tests/v37/MX09/run.mjs|tmp/MX09-CeysqI，独立解码 60 帧，Chrome 本次播放掉 0 帧|

四个启动文件的 `--check` 均退出 0，独立目录下 Chrome 分别读回 r7、r3、r9、r4，见 independent.log。初始文件清单在 SHA256SUMS.txt，清单摘要 `e6afe0346f6376a81e8c001eeb6ad2edb5b74574c6224cf10740a6df13b92398`。技术复演不替代独立人员、另一台设备、客户许可、外发计费、印厂和生产信任链的核验。

## 本轮复跑边界

代码与工作台入口来自上面的构建提交。复测脚本 141ce72 保留原默认限时，并提供两项仅限测试进程的可选等待配置。首次和第二次运行中，C08 独立读图子进程未在 30 秒内返回，STANDARD 冷开页面超过 5 秒。C08_ALLOW_SLOW_TEARDOWN=1 仅放宽外层进程等待到 120 秒，之后两次分别在 SVG、PNG 读回遇到 CAPABILITY_GAP，见 lamp-third.log、lamp-fourth.log。第三次的工程通过 7e5b4e5 的 --resume-svg 在全新副本重新下载相同 SVG，字节一致，独立复核通过。最终 C08 使用默认限时从空目录全程重跑通过。标准稿使用 KW37_SLOW_NAVIGATION=1，页面导航等待至多 60 秒。内部解码限时及原始断言均保留。

台灯读回各次进程耗时为 471、424、516、468 毫秒。标准稿四次页面导航耗时为 71、6823、5101、288 毫秒。功能复验通过，原限时的稳定性仍有风险。
