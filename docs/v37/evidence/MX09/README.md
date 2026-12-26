# MX09 本机导出与读回

基点 a48bcef65064fa5a193b6e5ea19cc8bd451ac937。原入口 node scripts/v37/motion/export.mjs 报 MODULE_NOT_FOUND。E07 industrial.zip 的 date finding 仍为 conflict，event.date 未决，原件导出被拒。正例复用 L11 local-demo.zip 的 runtime 和同一隔离工程 l11-synthetic 第 7 修订、测试决定及合成纯音，另存两秒平移时间线。原包、信任根和许可未改。

## 复验

仓根执行，使用锁定依赖、Chrome、系统黑体、ffmpeg/ffprobe 6.1.1、Python + Pillow + NumPy。以下两项退出 0，第二项可追加一个尚不存在的目标目录，限合成演练。默认先搬移成品再换进程打开，无端口和外发。

```powershell
$b = 'D:\kw37-build\a48bcef6-MX09-291eeb30'
$env:TEMP = $env:TMP = "$b\temp"
$env:CARGO_TARGET_DIR = "$b\cargo-target"
$env:CARGO_BUILD_JOBS = 2
pnpm --filter @kaiwu/workbench exec tsc --noEmit --pretty false
node --import tsx tests/v37/MX09/run.mjs
```

实物根 D:\kw37-build\a48bcef6-MX09-291eeb30\temp\MX09-P2fjZg，含 synthetic.zip、runtime、损坏副本 damage-n6w7_iyl、moved/png、moved/manifest.json、moved/web/index.html、movie.webm 和同目录 WAV、VTT、静帧。仅重验文件用以下命令，真实项目须从受信交接记录另取摘要。

```powershell
python -B -X utf8 scripts/v37/motion/verify.py "$b\temp\MX09-P2fjZg\moved" 1f8352b179700e55250c8298e0e29465b42ec83db5c00c36cf8e80966fcf48b7
```

- [逐帧读回](decode.json) 30000/1001 fps，60 张 PNG 与 VP9 解码为 YUV420 后逐帧一致。1920×1080 板外加 120 px 字幕与静态立绘，首尾画板等于 F02 静帧，54 种画板像素摘要。首末 PTS 0、1.969 s，容器 2.008 s，Opus 单声道解码 48000 Hz 共 96000 样本，逐 50 ms 比较原声。WebVTT 两条，日期标记和字幕轨均为 1 s，画面日期字幕晚 1 ms。未验真人感知。
- 15 项拒绝覆盖原件日期冲突、时长冲突、遮挡、旧修订、错接收方、错清单、读取及移交拒权、撤权、并发重复、已有目录、缺帧、错回执、截短音轨和中段静音。拒交清理临时目录，重复目标不重入审批；无生成或计费调用。
- [Chrome](browser.json) 离线上下文播放统计 60 帧，末次掉 1 帧，先前两次各掉 2 帧。[390 px 减动效](reduced.png)、手动切换与缺视频均可播静帧加 WAV。未断宿主网卡。正式审批、异机、真实配音、人工评片和签收待验。

## 接线

宿主从 scripts/v37/motion/local.mjs 调用 await exportLocal({destination,dir,pins,archive,font,scope,grant,boardId,mode,authorize})。destination 为宿主私有父目录下新路径，dir 为 L11 重开静态有声运行目录，archive 为 C07 文件，pins 含 sourceHash、manifestSha256、indexSha256、channel、recipient。font 为已许可的黑体等 {label,license,hash,bytes}（bytes 为 base64），scope 将 R01 authorize 转成宿主提供的 grants 分类 ID 数组，grant 为含撤销信号的 VoiceGrant。boardId 默认 wide，mode 为 motion 或 still。仅接受与声轨等长且 F02/MX08 通过的时间线。

authorize({phase,pins,meta?,sha256?,digests?}) 应按 read、render、handoff 分别校验最新许可与身份、修订及时间线、最终字节和撤回状态，仅 true 继续。返回 {dest,sha256}，不得从包内授予权限。浏览器桥接位于 apps/workbench/src/v37/motion/export，复用 prepareFrames 和 coordinate。未写共享入口，无 Rust 注册或新增仓库依赖。
