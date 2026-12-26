# F08 定向复核 · 2026-12-13

评审基点 `7089b698aa191a9935fa4163e4eebc537cb9507a`。见[分项决定](../../release-matrix/README.md)和[本机读回摘要](local.json)。未启动试用程序、重跑全量或接触外部服务。Python 3.13.15 标准库和 Git，未使用端口。TEMP/TMP 与独占 cargo-target 分别在 `D:/kw37-build/7089b698-F08-30afc892/tmp` 和同级 cargo-target，CARGO_BUILD_JOBS=2，未调用 Cargo。

|仓根命令|实测退出码|观察|
|---|---|---|
|`python -B -X utf8 -m unittest discover -s tests/v37/F08`|1|首个用例读取不存在的 review.json，FileNotFoundError|
|`python -B -X utf8 -m unittest discover -s tests/v37/F08 -v`|0|12/12，含伪签、遗漏、冲突、跨权、重复计费、重复生成、恢复丢件和撤回记录破坏的内存反例|
|`python -B -X utf8 tests/v37/F08/review.py`|0|五份原始材料摘要、87 任务、119 条双向关联、41 项原判据、交付与合入关系和证据一致|
|`python -B -X utf8 tests/v37/F08/review.py --trial D:/kw37-build/ctrl-resume-ed29eb2`|0|原清单 579 文件、标准稿 13 件、18 条退出记录、四入口重开日志及 17 段录像摘要一致|
|`python -B -X utf8 tests/v37/F08/review.py --trial D:/kw37-build/7089b698-F08-30afc892/tmp`|1|空根缺 SHA256SUMS.txt，拒绝|
|`python -B -X utf8 tests/v37/F08/review.py --require-release`|2|V09 FAIL，其余 40 项 UNKNOWN，八项能力均 BLOCKED|

`local.json` 按上述本机根解析。verify2Sha256 相对 verify2，videos 相对本机根。录像包含 C08 全程与续取各 5 段、K12 合成复验 5 段、编辑器修订 2 段。核对的是留存字节和日志，未新增实机操作或人工观感签收。
