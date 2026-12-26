# L11 本机静态回退与交接

基点 ed29eb29f36cffd9137ecfc89a7037eabc53d3a1。仅供隔离工程复验，全部授权字段为测试夹具。L2D05、L2D06 未整项签收，禁止据此发布。

[运行实物](local-demo.zip) 解压后分别打开 runtime/index.html、silent/index.html。两者使用 L06 小禾中性立绘。前者有两秒合成纯音，后者不含音轨。[截图](fallback.png)。源件留在本机，见下表。E07 industrial 原包的 event.date 尚有冲突，直接读取被拒绝。正例用独立 l11-synthetic 工程和测试决定复用该包的图层、正文及版式数据，不改原件。STAGE 用合成输入走 performanceFor、L09 和 L10，无正式服务审批。

|清单|原始 SHA-256|范围|
|---|---|---|
|[source](source.json)|49fc8964b34d6eda7b581bdfbe105975f7bed4ba4ad3d6a319b4d4fbe4f6c2f5|PSD、SVG、分件表、rig、演出源数据|
|[runtime](runtime.json)|8e65260ee45181aec0549f28614a17576b2421c9a1735b524bb1a2d5c8e55315|静态页、立绘、文案、字幕、微秒动作表、PCM 回放|
|[silent](silent.json)|b2b1e2ecc9e38ce0250be559726b3aa171a61f2e74adfecc21a90f44863c5111|独立核准的无声候选，未携带回放|

## 复验

仓根设置独占 D 盘 TEMP、TMP、CARGO_TARGET_DIR 后执行 `python -B -X utf8 tests/v37/L11/run.py`。需要本机锁定依赖离线缓存、Python Playwright、Pillow 和 Chrome。脚本在隔离副本应用 [模块注册补丁](registration.patch)，保留实物目录。基线导入 character/bundle/index.ts 报 ERR_MODULE_NOT_FOUND。修订后总退出 0，严格 TS、Node 2 项、CLI 编译、Rust 3 组和 Python/Chrome 通过。首次 Rust 依赖冷编译 46.10 秒。仅注册时有未调用警告。

- 14 个条目逐项拒权、缺件和换字节均阻断。覆盖过期、错用途、错对象、错接收方、错渠道、旧修订、摘要冲突、重复路径、越界、缺模型、写入后撤权清理。重建只写新目录，不覆盖已有成果，无生成、计费或外发调用。
- 原始实物在 `D:\kw37-build\ed29eb29-L11-a2e7bb6d\tmp\L11-et5dkcun\out\moved`。两份运行目录从清单及摘要库二次重建逐字节一致。Python 读回 PSD 1440×1600 共 35 层、PNG 及 16000 帧 WAV。Chrome 159.0.8154.58 在仅允许回环的只读临时端口、减少动效模式下解码两条 VTT，播放时钟越过 0.1 秒。关闭服务与进程后用新离线上下文在 360 px 宽度打开两份移动目录，立绘解码、正文和内嵌全文字幕均可读，页面外部请求 0。未断开宿主网卡。

## 接线

- 工作台从 `v37/character/bundle` 调用 `templateCopy(input,boardId)` 或传同一修订的已确认海报文案，`stageParts(stage,copy,still,includeVoice)` 接 STAGE 返回值。源件和各运行档分别调用 `candidate(target,route,entry,input,credits)`。返回规范清单字节、摘要和按摘要索引的原件。MX09 读取 performance.json 的原片 startUs、endUs、cues，以 startUs 为 WAV 和 VTT 的零点。track.assetSha256 指原音，清单 guide.wav 指回放。静态入口不执行脚本。
- 管控在项目服务按当前身份、修订、渠道、接收方及清单摘要独立取得 Review，通过 resolve(path) 仅返回仍有效、来源与用途均核准的唯一 Grant。不可信任包内声明、测试票据或复用演练批准。调用 `studio_character_bundle::rebuild(parent, raw, &review, &store)`，私有目录中核验并复读，返回 Staged。index.html 是由核准内容生成的派生文件，使用 index_sha256 单独固定。宿主在移交或只读服务启动前重核权限和输出，保留目录句柄至使用结束。没有自动签收或生产发布入口。
- L12 如取得授权，cubism 路由需 cast/ 下真实 model3.json 入口与 L02 完整引用、独立 sdk/framework.js 和 sdk/core.js，另带静态后备。L02 voice 对应 sound，讲解回放另列 voice。返回 package 供可信宿主接 L04，SDK/Core 版本、执行与兼容性待实测。未获真实配音、授权模型、.cmo3/.can3、Editor 再导出、双机录像及人工签收。共享入口、正式授权服务和工作台挂接仍由管控负责。
