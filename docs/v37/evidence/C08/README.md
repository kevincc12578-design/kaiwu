# C08 台灯展接手清单 · 2026-12-13

本机工程接手通过，真人业务签收待验。基点 bf03e9410a09047eeff3c149f9e713afd2979a51。复用 [C08APP](../C08APP/README.md) 的正式入口、下载与独立读回方法，本次另建项目、素材和运行目录。只含自制台灯 PNG 和虚构展会文字，限本机试用。

## 直接接手

在本仓根运行。已从停机后的 transferred 复制出独立 practice/data，两个目录均用启动器 --check 读到 c08-lamp r7。请在 practice 试改，保留 transferred 原样。

~~~powershell
$b='D:\kw37-build\bf03e941-C08-8c388eb1'
$h="$b\c08-v3KWPX"
$env:CARGO_TARGET_DIR="$b\cargo-target"
node scripts/v37/open-c08.mjs --root "$h\practice" --project c08-lamp
~~~

1. 保留启动终端。在浏览器点「读取快照」，或在未修改的副本打开 `$h\delivery\开物-c08-lamp-r7.kw37.zip`。只给 ZIP 会得到 403 DENIED，界面只显示 Studio request refused.。需要本机同修订的授权数据，切勿转交 trust 或核准码。基础 SVG 的文字已栅格化。
2. 核对「一盏春光 · 加场」、03.19、橙屿造物、台灯和 D-18。试改标题，确认内容、审阅并保存，核对终端摘要后输入当次核准码。旧窗口冲突时先复制草稿再重读，勿用旧包覆盖。
3. 从「工程与交付」另存新 ZIP、PNG、JPG、SVG。关浏览器并在终端 Ctrl+C。再次启动后读取新修订，旧 r7 包此时会被拒绝。工作台错题本可查原意见与复测，复测不会自动关单。

## 工件与边界

以下均相对 `$h`。 [trial.json](trial.json) 记录四个独立 CLI 进程、命令计数、拒绝及引用。[outputs.json](outputs.json) 记录交付文件与读回器摘要。[verification.json](verification.json) 记录录像摘要和像素差异。

| 实录 | 实测 |
| --- | --- |
| 01-create.webm | lamp.png 建稿，两条人工意见定位来源和图层，缺许可勾选、错码、未确认导出、无会话和解锁被拒。r1 登记确认失败，r2 确认标题、日期和改色，r3 移动装饰条，r4 撤销。r5 驳回再登记，检索两条引用回到 r1、r4，复测失败，r6 重确认通过。 |
| 02-zip-only.webm | 新数据根单拿 r6 包被拒。 |
| 03-resume.webm、03-stale-review.webm | 停进程换目录，截短包 RECHECK_REQUIRED，正确包重开。改标题至 r7，旧窗口 r6 日期核准失败，旧下载 STALE_BASE。 |
| 04-old.webm、reopened.png | 再停机重开，旧包被拒，匹配包 r7 读回，复测通过。 |

delivery 下 r6 有 ZIP、PNG，r7 有 ZIP、PNG、JPG、SVG。R04 独立进程读回四图均 1080 × 600。两包校验清单、原图和业务值，PNG 差异仅 [55,198,479,263) 标题区，商标、产品和展位矩形无差异。工作台浏览器仅允许本次控制端和内联资源，另一个本机预览端口也被拦截。首跑误把该回环请求计为外发，分开记录后仍保持阻断。外部请求、模型命令和本项目作业记录均为零。无整机抓包、系统断网、物理掉电或外部账单验证。

## 定向复验

在上述变量基础上运行。离线锁定安装、工作台构建、Rust 冷构建约 90 秒、Chrome 一条四阶段流程、Python 一条独立核验和启动检查均退出 0。需本机 Chrome、Playwright 录像组件、Python/Pillow 和 ffmpeg。

~~~powershell
$env:TEMP=$env:TMP="$b\temp"
$env:CARGO_BUILD_JOBS='2'
$env:C08_OUTPUT_DIR=$b
pnpm install --offline --frozen-lockfile
pnpm --filter @kaiwu/workbench build
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli -p kaiwu-verifier --bins
node tests/v37/C08/trial.mjs
# 重跑时把 $h 换为上一条命令首行的新目录
python tests/v37/C08/verify.py $h
node scripts/v37/open-c08.mjs --root $h --data "$h\transferred" --project c08-lamp --check
~~~

V06 仅覆盖本单窗口冲突、撤销、损坏与重开。V10 为同机自动操作录像。第二位独立设计师、真实客户授权、换图三版、原生视听和生图均未验。

| 签收范围 | 签收人 | 日期 | 状态 |
| --- | --- | --- | --- |
| 内容与授权 | — | — | 待签 |
| 设计与视觉 | — | — | 待签 |
| 独立接手与交付 | — | — | 待签 |
| 印刷 | — | — | 待签 |
