# A06 视听验收集

本地合成夹具工程检查通过。人工复核 0 人，已核定标准答案 0 例。V02 待验。

## 范围与使用授权

A06-local-synthetic 依据本次 A06 施工指令，仅供本仓本地研发与验收。30 例均为原创虚构会展内容，程序绘制工作台与移动指针，用系统 Microsoft Huihui Desktop 合成中文语音。无客户原片、真实人员录音或生产工作台操作取证。字体和语音引擎不随库分发。未取得云端发送或对外发布授权。附加对照来自本仓第 3 稿 planExtension，由 WIRE_APPENDIX 的 L2 标明合成来源，按本单授权临时还原、核对 mediaSha256 与固定摘要、解码后清理，不计入 30 例。

|分组|开发|留出|内容|
|---|---:|---:|---|
|screen|8|4|带中文原声的模拟录屏|
|voice|5|3|独立 WAV，原说法和否定改口分段|
|silent|4|2|无音轨短片|
|conflict|3|1|每组独立 MP4 旧值、原声待定和 WAV 新建议|

[清单](../../../tests/fixtures/media/manifest.json) 按相邻 cohort 目录下的文件名绑定字节数和 SHA-256。冻结清单 UTF-8 LF 摘要为 5564d230209d18e987eb02ada8d9dd204c9ede99f457cfdd8ad8307f031ed1de。开发组 20 份 draft 含展位 11 例、日期 9 例、39 条观察。语音区间按合成句段含尾静音，画面按完整高亮框，时间为原片微秒左闭右开，区域为旋转前编码帧归一化 xywh。所有建议保留待确认。草稿仅供工程对照，语义、精确发声边界、字段及位置须人工复听复看。

## 定向复现

从仓根执行，实测 Python 3.13.15、PyAV 19.0.2、NumPy 2.5.5。管控只需调用检查命令，无应用路由、crate 或根依赖改动。

```powershell
python -X utf8 tests/fixtures/media/check.py
'{}' | python -X utf8 tests/fixtures/media/check.py --reviews
ruff check --no-cache tests/fixtures/media
```

- 基线 992ab12 同一检查命令退出 2，原始错误为 `can't open file ...tests\fixtures\media\check.py': [Errno 2] No such file or directory`。首次旋转封装读回 0 度，改为输入 display_rotation 后读回 90 度。初次 AAC 尾部裁切导致 screen-01 标注止点 4248208 超过解码止点 4247981 微秒，检查报 ValueError: time。改为尾部补静音后重建整批，保持严格区间检查。
- [最终输出](result.txt) 对应首条命令退出 0。全解码 34 个文件及 2 个方案对照，逐帧检查 PTS，检查音轨非空、旋转与变帧率，重开开发组视频比对高亮框。14 条反例涵盖时间、越界及偏移框、来源、值、泄题、分组、摘要、改口倒序、冲突消失、缺审、同人、分歧未裁、错绑复核。另用测试数据走一次裁决分支。第二条缺证输入退出 1，输出 Private review incomplete or invalid。第三条退出 0。
- 另在临时目录执行下列生成及重开命令，两者退出 0。生成另需 Windows PowerShell、System.Speech、上述中文语音、微软雅黑、Pillow 12.3.0 与 FFmpeg 6.1.1（libx264、AAC）。随机生成新批次，不覆盖已存批次，不复用答案或冒充原批次。默认检查锁定仓内批次，外部批次只校验其内部一致性。

```powershell
$out = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
python -X utf8 tests/fixtures/media/generate.py $out
python -X utf8 tests/fixtures/media/check.py --root $out
```

## 设计负责人补证入口

留出 10 例只固定素材和分组，生成过程不落盘留出答案表或随机种子。仓内可见合成输入，未建立保密考场。设计负责人须在独立私域封存人工答案，向评测端仅发匿名素材，剥离文件名、组别、脚本和清单。若参评方提前接触留出素材，须在私域另建未见批次。两位审核人分别标时间、位置、字段与原句，分歧交第三人裁决。

在受控环境把 UTF-8 JSON 经标准输入交给 `check.py --reviews`。顶层以全部 30 个 id 为键，每项含 hashes（按 files 顺序的 SHA-256 数组）及 votes（每项为 reviewer 标识和 answer，结构同 draft）。观察顺序同开发组，冲突依次为原声、独立语音、画面。两份答案不一致时第三项为裁决。只校验结构、不同标识、媒体绑定和区间等约束，不认证身份或独立性。请勿将复核记录提交到 Git。

V02 尚需独立审核凭证、同批随机顺序视听和仅转写对照、三份构图与设计稿核查、逐字段评分及成本记录。尚无真实盲测、准确率、精确率或漏报结论。
