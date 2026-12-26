# MX04 环照桌面灯 · 动态海报首稿

基点 f5fd7e8c71ed3c9cfd1c470c881cf3e6cb1b733c。MXT03、MXT04 仅有下列本机样例证据。MX01 的四项真实失败保留，交 MX05 跟踪。

[连续操作录屏](preview.webm) · [横版首帧](landscape.png) · [竖版日期强调](portrait.png) · [静态横版](still.png) · [减动效竖版](reduced.png) · [标记结果](results.json)

## 复验

Windows、Node 24、PowerShell System.Speech 的 Microsoft Huihui Desktop、simhei.ttf、arial.ttf、FFmpeg、ffprobe、本机 Chromium。预置独立 ORCA_CHAT_SCRATCH_DIR。依赖用 pnpm install --offline --frozen-lockfile --ignore-scripts。浏览器资源在页面内拦截，无端口监听。浏览器脚本打印独立目录，含本机音频与重新采样的结果。

```powershell
$env:TEMP=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'mx04'
New-Item -Type Directory -Force $env:TEMP | Out-Null
$env:TMP=$env:TEMP
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR=Join-Path $env:TEMP 'cargo-target'
node node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --jsx react-jsx --allowImportingTsExtensions apps/workbench/src/v37/motion/composition.tsx tests/v37/MX04/mount.tsx --typeRoots apps/workbench/node_modules/@types
node --import tsx --test tests/v37/MX04/reopen.test.mjs
node --import tsx tests/v37/MX04/browser.mjs
ffprobe -v error -count_frames -show_entries stream=codec_name,width,height,nb_read_frames:format=duration,size docs/v37/evidence/MX04/preview.webm
```

基点 node --import tsx -e "require('./apps/workbench/src/v37/motion/composition.tsx')" 报 MODULE_NOT_FOUND，退出 1。单独检查挂载程序需要显式指定工作台 typeRoots，否则 React 类型无法解析。上述最终检查退出 0。Node 3/3，覆盖两版各 240 帧及越界、换标、移标、错误音源绑定。浏览器 1/1，Chromium 156.0.8078.4，含四段实播。ffprobe 读回 VP9 1080×910，20.04 秒，501 帧，SHA-256 4adc77450bfad7acdedb8d4ef82d0f000a59255bc2a774ee43d7fcf02eb588e7。录屏无声，仅作交互记录。

## 时间和可读性

原创 SVG 台灯、虚构品牌和文案。仅本机测试，未分发系统字体或声音。三句由本机离线合成，分别取首个绝对值大于 150 的 PCM16 采样，放置于 400、3200、5600 ms。FFmpeg 解码 24 kHz 单声道 WAV 后比对全部样本并在各段前 200 ms 起查找首个越阈采样，三处一致。以浏览器变更海报帧属性时读到的 audio.currentTime 减解码起点，单位为媒体毫秒。未跨过的字幕记 null。

| 回放 | 观察帧数 | 日期强调偏差 ms | 日期字幕偏差 ms |
| --- | ---: | ---: | ---: |
| [延迟反例](late.json) | 36 | +272.137 | +7.253 |
| [切尺寸与暂停恢复](live.json) | 191 | +6.893 | +6.893 |
| [跳至 2.5 秒并以 1.25 倍播放](seek.json) | 44 | +19.144 | +19.144 |
| [回到横版重播](replay.json) | 192 | +13.869 | +13.869 |

[修订 7](late-source.json) 把日期强调推迟 240 ms，30 fps 首个有效帧为 104，超过 80 ms 限值。真实 App 时间线写入 3200000 µs 值 1，保留 3440000 同值键，保存[修订 8](source.json)并重新导航从磁盘读回，第 96 帧生效。三段修订后播放日期偏差均在限值内。实播按片段取样，未宣称无掉帧。

横版 960×540，竖版 540×960 显示为 432×768。实播记录检查五组字形边界、组间相交及灯体遮挡。键盘 End/Home 定位 239/0 帧。手动静态、缺音源和系统减动效横版 PNG 摘要一致，减动效竖版 350 ms 内无 SVG 变更且截图一致。FFmpeg 另解码四张 PNG，横竖各自对比动态与静态商标、日期、展位像素完全一致，各区高亮像素均超过 300。

## 接线与限制

- 见 [挂载示例](../../../../tests/v37/MX04/mount.tsx)。宿主在 App 同级预览位渲染 v37/motion/composition.tsx 的 PosterPreview，传入与 studio.motion 相同的已校验 snapshot、C03 已安装 font、portrait、经授权和摘要核验的 audioUrl，可选 still 及来自 onFrame 的参数元组 editorFrame。保持同一实例切换 portrait。音频使用原生控件与 MX02，编辑器逐帧预览读 MX03 草稿，有声回放使用已保存轨道。未提供音源、减动效或加载失败回退至无声静态稿。页面隐藏暂停，恢复需手动播放。
- poster.ts 的 posterTimeline(id,sourceRef) 和 lettering(font) 仅供该固定 8 秒样例。产品 y、标题 x、日期 accent、配音字幕 caption 独立。文字按固定文案复算 C03 引用。使用 R01/MX03 隔离身份和本地保存适配，样例画布只读。产品路径由 Lamp 直接绘制，工程中的路径占位摘要不能当正式资产入库。无新增依赖。App 正式路由、项目服务持久化和 B03 Rust 媒体接线留给集成方。
- 未获真人原声，未测设备外录、扬声器到屏幕的实际偏差、人工视觉与听感签收、图形上下文丢失及多机口型。实测仅证明合成测试源与 DOM 更新的相对位置。没有上传、付费、变更旧证据或执行全量回归。
