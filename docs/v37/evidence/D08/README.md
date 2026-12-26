# D08.1 · V02 待验

基点 4c8c911。首次运行 `node tests/v37/media_eval.ts audit` 退出 1，MODULE_NOT_FOUND。Node 24.20.0 直接执行 TS，解码复用 A06 的 Python、PyAV、NumPy，无需服务或端口。

- `python -B -X utf8 tests/fixtures/media/check.py` 退出 0，34 文件全解码，另验方案内 case.webm 和 note.mp3，14 条反例。两份方案样例不计入转写对照。
- `node tests/v37/media_eval.ts audit` 退出 2。[实录](audit.json) 含冻结摘要、10 例 11 文件原片轨道止点。均为本机合成素材，仅限本地。未收到双审、独立转写、配对预测及成本、三构图与设计稿比对或隔离凭据。两路均无分数。
- `node --test tests/v37/D08/eval.node.ts` 退出 0，6/6。仅用开发组测试计分、隔离、篡改、重放和退回。空对象经 `python -B -X utf8 tests/v37/D08/inspect.py --reviews` 标准输入被拒，退出 1。
- 省略下方 prepare 的第三个参数，仅建视听演练包。实测退出 0，临时根 D:\kw37-build\4c8c911d-D08-f9e2a6bd\tmp\reopen，planHash 为 c0fee1bc9ddd621cb225421484a800884c5ff4e1c3ffef366b9b646651978489。score 重开逐字节核对匿名文件，缺证退出 2，无 scores.json。错摘要退出 1。演练包不能补填答案转为正式批次。

## 私域复验

设计负责人先确认参评方未见留出集。仓内材料可见，若已接触须另封未见批次，本入口只认当前 A06 固定摘要。两人隔离标注，不看预测，分歧第三人裁决。准备仓外受控目录 $inputDir，写入以下 UTF-8 无 BOM 文件。

- reviews.json 遵循 [A06 私域格式](../A06/README.md)，覆盖全部 30 例，复用原 review 校验。仅 10 例留出参与计分。
- transcripts.json 以十个留出 id 为键，每项含 hashes（同 A06 顺序）、segments 数组。每段含 source（files 从 0 起的下标）、spanUs（原片微秒左闭右开）、text（独立转写原句）。逐音轨覆盖，无声为 []，不得加入画面、分组或答案。

```powershell
# $run 是私域中尚不存在的新目录，父目录已存在
node tests/v37/media_eval.ts prepare $run $inputDir
# 将输出 planHash 独立封存为 $pin。完成隔离跑批和人工比对后执行
node tests/v37/media_eval.ts score $run $pin
```

保管人独占 $run，含双审和转写副本。只给隔离的两路执行人各自的 av 或 transcript 子目录，按 queue.json 顺序独立采集回执。不得联网、上传或付费。两路均使用 D08.1，不共享上下文。由保管人将下列记录放回 $run 根目录，勿向参评方透露映射或评分。

- av.json、transcript.json 含 version、arm（av 或 transcript）、modelVersion、runId、currency（三位大写币种）、rows。每行须原样回传 token、digest，提供独立 receipt、costMicros（该例实耗，百万分之一货币单位，含对应转写费用）、fields、conflicts、corrections、writes 和 decision。标识使用 1–128 位字母数字或 ._-。后三个数组分别列冲突、改口和实际写入的去重目标。decision 取 needs_confirmation、confirmed 或 unknown。
- fields 每项含 target、value（原值字符串或待定 null）、source、track（audio 或 video）、spanUs。source 对应 media 下标或转写段 source。转写组只可引用有重叠的音频段。漏抽时保留该例空数组。
- comparison.json 含需求 brief、三个候选 candidates 数组、设计稿 design、人工复核凭据 reviewRef、独立盲测凭据 isolationRef（均填对应文件小写 SHA-256），另填布尔 sameBrief。D06 单独选稿记录无法证明同需求。

## 解释

每例按 target 和非空原值去重，音画同值只计一次，旧值和新值分别计。须同文件同轨、时间有正交集，重复命中计多报。召回为命中除以应有，精确率为命中除以命中加多报，零分母为 null。待定、跨来源冲突、语音改口和误改另计。A06 全部待确认，任何实际写入目标均记误改。该口径不衡量边界偏差和框定位精度。

完整输入在私域独占写 scores.json，按两路分别列成本、字段、来源时间、漏报、多报及逐项 returns。主路召回 95% 单列，主路任何失败或需求不符退回，转写组独立报告。退出 1 为拒绝或退回，2 为缺证或待人工核验。身份、隔离、回执真实性、原句和构图语义仍须人工核对。不得由十例推断总体准确率或自动签收。
