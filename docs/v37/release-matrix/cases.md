# F08 逐项判读

按第 3 稿原判据评审。表中为复用的定向检查，数字是该入口已有记录的退出码。报告中的历史运行基点和交付提交分别保留，未记录执行 SHA 时不作推定。所有行均缺完整独立签收。按下表补证时用新隔离根，先读对应证据中的依赖与环境说明。$base 指新的独占构建目录，$run 指相应采集目录。命令只重放已有范围，外部样本、许可和人工判断须另行取得。

|用例|判定|依据目录|退出码|实际输入与结果|已知问题与重验条件|定向入口|
|---|---|---|---|---|---|---|
|V01|UNKNOWN|MEDIA B02 B03 OUTBOUND|0|MP4 和 WAV 片段本机解码、回环、重开，7 项传输测试|补真实 SKU、授权原声及逐段人工时间标注，核末帧、无声与改口|python -I -B tests/v37/MEDIA/wire.py|
|V02|UNKNOWN|D08 A06 D06|2|34 文件解码，封存 10 例 11 文件，无法计算召回|补私域双审、独立转写对照和实模预测，再统计误改、成本与召回|node tests/v37/media_eval.ts audit|
|V03|UNKNOWN|C06 B04|0|开发样例证据导航、改口定位和回放，B04 双端 46 例一致|用已标注冲突集核全检、未知身份拒绝与业务确认后的差量落盘|python -B tests/v37/C06/run.py|
|V04|UNKNOWN|F04 B07 OUTBOUND|0|13 项含超限、撤权、中断、未知扣款，回环重发 0 字节|真实账号及预算未核，需逐项比对获准切片、服务收据与独立账单|cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu -- b07_cases:: b01_cases::key_and_scope b01_cases::restart d07_cases::job_transports --nocapture --test-threads=1|
|V05|UNKNOWN|B08 GFLOW D03 F04|0|离线 7 项，真实回执 0。隔离 gflow 0.117.0 仅验解析，ogiZ0b 无模型标识，蒙版外离线零差|补获准账号、明确模型、参考图、预算、迟到结果入库及独立对账|python -B -X utf8 tests/v37/B08/run.py|
|V06|UNKNOWN|C08APP C08 D07|0|两窗口冲突、截断写入、撤销与拒绝旧包，r9 可续改|补同工程工作台与 MCP 并发及旧新契约交叉读回录像|node tests/v37/C08APP/handoff.mjs|
|GD01|UNKNOWN|E06 VERIFY E07|0|八正八反，七档模板有离线读回|正式输出缺完整文字边界、背景与遮挡测量，按对象核验|python -B -X utf8 tests/v37/E06/readback.py|
|GD02|UNKNOWN|D05 C03 VERIFY|0|高级文字 48 文件解码，C03 同白底不透明差 0、透明差 11996 像素|复查透明差异、系统输入法、竖排与最终文件的缺字定位|node --import tsx tests/v37/D05/replay.mjs|
|GD03|UNKNOWN|E02 C04 C08|0|双板品牌升级回退及撤权拒绝，台灯三锁区不变|补授权品牌、逐板锁区差异图及签样|python -B -X utf8 tests/v37/E02/run.py|
|GD04|UNKNOWN|VERIFY B06 C05|0|内嵌 PNG 的基础 SVG 密度通过，换图触发重审|PNG/JPG 缺输出基准，补实际授权和成品细节核对|node tests/v37/VERIFY/run.mjs|
|GD05|UNKNOWN|VERIFY E05|0|合成 SVG 改一字触发 FIELD_MISMATCH，批次按字段读回|补获批业务表、跨板错值定位及多格式对照|node tests/v37/VERIFY/run.mjs|
|GD06|UNKNOWN|C07 F01|0|9 份码图及错误目标反例，数字三格式可读|以批准目标复核最终印刷样张实扫|node --import tsx tests/v37/C07/replay.mjs|
|GD07|UNKNOWN|F01 E03|0|4 件审阅文件，6 次读回，另行预检退出 2 禁生产|补印厂配置、ICC、PDF/X-4 验证、出血裁切与签样|node --import tsx tests/v37/F01/replay.mjs|
|GD08|UNKNOWN|F02 C07 F03|0|四渠道离线、8 次拒绝，隔离逐件验签，5b9bc46 增补同修订待审拦截|补异机断网重建、生产授权和独立验签，复查丢件与更换字节|node --import tsx tests/v37/F02/replay.mjs|
|V07|UNKNOWN|E08 F06 K10|0|E08 两轮各 6→57→60，只补 3 件，误改和重复均零。f59a8a1 后试用保留 9 补 3|批量写入与撤回锁已改。当前版需同规模核 57 件摘要、恢复和在途撤回|node tests/v37/variants.ts batch|
|V08|UNKNOWN|E08|0|200 层 30 秒，rAF P95 4.2 ms，变换间隔 P95 24.4 ms，十次热开中位 584.415 ms，重复输出同摘要|确认参考机，补实际呈现帧耗及宿主请求核查|node tests/v37/variants.ts perf|
|V09|FAIL|F05 F07|1|首轮 3/19，重开 62、匹配旧摘要 0，原生下载 59。两套定向重试成功，F07 隔离回退 150.220 ms|补原 v3.5、Scrolltide、14 套五态及性能，修交互、摘要、时延并核异机恢复|pnpm verify:gate|
|V10|UNKNOWN|F06 C08|0|台灯 r7，标准稿 r3 至 r9，七版日期、三版换图、四渠道，cover 仍为旧标题原图，限合成自动操作|默认限时及下载波动。补另一设计师、真实授权、离线异机交接、独立录像及四项具名日期|node tests/v37/F06/handoff.mjs|
|L2D01|UNKNOWN|L12 L04|0|模拟加载 23 点，缺图集和改名动作可定位，无 SDK 退静态|补双机、获准模型、真实 Core 与 SDK，实播并复测坏包|python -B -X utf8 tests/v37/L04/run.py|
|L2D02|UNKNOWN|L06 L08 L12|0|35 层 PSD，本地十二姿态和 145 帧扫值|补真实网格、遮挡回弹、中性复位与角色师逐帧签收|python -B -X utf8 tests/v37/L06/check.py|
|L2D03|UNKNOWN|L07 L12|0|回环预览和原值恢复，拒权零写|获准 Editor 上重测断连与错工程，重开 cmo3、can3 再编辑导出|python -B -X utf8 tests/v37/L07/run.py|
|L2D04|UNKNOWN|L09 STAGE L12|0|合成轨 356 样本，三档最差 P95 56.958 ms|补十分钟外录和至少 30 处人工开口标记，核 100 ms、漏触发与停播 150 ms 闭口|python -B -X utf8 tests/v37/L09/run.py|
|L2D05|UNKNOWN|STAGE L11 L12|0|合成音撤权清源，静态回退，5b9bc46 修正新包 404 播放器|双机实模复测热点、后台、上下文丢失、音源互斥和资源释放|node tests/v37/STAGE/workbench.mjs|
|L2D06|UNKNOWN|L12 L11|0|单机静态两包 13 项一致，3 组破坏测试，双机实模 0/6|缺角色、配音、SDK、渠道授权及编辑端再导出和异机录像，保持关闭|python -B -X utf8 tests/v37/L12/test_reopen.py -v|
|AR01|UNKNOWN|R04 R02|0|依赖反例 5、越权 4、独立读回 17，三入口有项目服务检查|在最终批量及生产入口复核重复标识、断线重放和授权原子性|node scripts/v37/boundaries/check.mjs|
|AR02|UNKNOWN|R05 R03|0|测试编译器对照增量和全量，标准稿扩展重算 42 条|补正式字体、缓存命中、最终出口全量等价及仅提示撤回对照|python -B -X utf8 tests/v37/R05/run.py $base|
|AR03|UNKNOWN|R06 F07|0|同机恢复 28 文件一致，33 次 CLI 含 12 拒绝和 3 次退出 74|补异机与掉电恢复，复核未提交数据边界和失效历史拒绝重发|python -B tests/v37/R06/run.py $base|
|KB01|UNKNOWN|K12 K03 KBWIRE|0|原题 r1 保持失败，测试核准后 r3 复发重开，未签及自签拒绝|补独立身份的重发、同指纹聚类、跨修订关单及复发记录|python -B -X utf8 tests/v37/knowledge_release/run.py|
|KB02|UNKNOWN|K02 K03 K05|0|54 例契约以及两项目偏好隔离有对照|真实组织目录核验环境问题、偏好、冲突分流和不自动推广|node --import tsx tests/v37/K02/verify.ts|
|KB03|UNKNOWN|K04 K05|0|6 项过滤，失败和驳回可检索，HTTP 与双 MCP 完成快照对照|用获准真实条目核时效、条件未决和跨客户元数据隐藏|cargo test --offline --locked --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --test query -- --nocapture --test-threads=1|
|KB04|UNKNOWN|K06 K12|0|隔离重放 4 项，限文字锚点与日期强调，未确认内容留私域|独立人员复查白名单、撤权和同断言复现|cargo test --locked --offline --manifest-path rust/crates/kaiwu-knowledge/Cargo.toml --test repro -- --nocapture --test-threads=1|
|KB05|UNKNOWN|K10 K09 K12|0|42 个生成探针，母稿复用、漏评、误放、缺权限拒绝|补独立正负留出族、完整对照和授权复核人|python -B -X utf8 tests/v37/K10/run.py $base|
|KB06|UNKNOWN|K12 K10 K11 R05|0|初验删一项后明细 1 与统计 2 不符。合成复验在途 2、交付 1、提示 1，损坏两入口均 CORRUPT_INDEX|需独立业务演练失效传播、提交前重核、提示与无关项目不连坐，缺证阻断全面发布|python -B -X utf8 tests/v37/knowledge_release/run.py|
|KB07|UNKNOWN|K12 K09 K11|0|合成分组误拦各 0/21，0/0 待测，少观察一秒仍待测|真实四组独立盲测、母稿与项目统计及完整 30 天随访|python -B -X utf8 tests/v37/knowledge_release/run.py|
|KB08|UNKNOWN|K12 KBWIRE|0|首次锚点锁定、复测后不能提案。修订后从 −45 恢复到 54，当前归因可提私有候选，结果行仍拒绝|另一人按原修订重放、复现反例并独立关单，业务签收未取得|python -B -X utf8 tests/v37/knowledge_release/run.py|
|MXT01|UNKNOWN|MX05 MX01|0|原入口 4 项失败，升级版 90 条 6431 帧重算通过|保留旧入口风险，在目标硬件复核触控、焦点、移除观测与人工观感|pnpm exec tsx tests/verify_motion_craft_gate.ts --mx05|
|MXT02|UNKNOWN|MX02 MX03|0|两档各 180 帧及 20 轮拖动，360 行双端差值 0|正式工程重开后重验物理检查点与真实音轨重复触发|node --import tsx tests/v37/MX02/media.mjs|
|MXT03|UNKNOWN|MX08 MX06 MX04|0|三尺寸平移各 240 帧，9 次关键帧检查，另测减动效|补更多变形、正式工程锁区与减动效可读性签收|node --import tsx tests/v37/MX08/browser.mts|
|MXT04|UNKNOWN|MX02 MX04 MX07|0|延迟约 241 和 251 ms，修正约 9 和 11 ms，MX07 合成音 +244.573 至 +1.653 ms|补跨机实际声画读回和 80 ms 标记复验，口型单验|node --import tsx tests/v37/MX02/media.mjs|
|MXT05|UNKNOWN|MX06 MX07 MX05|0|单上下文停绘与重开，丢失后 3.4 ms 静帧，合成舞台降级|补实模争写、中断恢复、独立声音文字和设备故障实测|node --import tsx tests/v37/MX06/browser.mjs|
|MXT06|UNKNOWN|MX09 F02|0|两秒纯音静态角色三格式，60 帧、96000 样本、15 拒绝。原 Chrome 掉 1 帧，verify2 掉 0 帧|补已签时间线、实声、异机断网播放和人工评片|node --import tsx tests/v37/MX09/run.mjs|
