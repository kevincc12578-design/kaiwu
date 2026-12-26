# A07 本机探测记录

基线 992ab12。V05 仍待验。未登录、未提交作业、未上传样本，未改用户 CLI。

## 复跑与读回

在仓根执行，标准输出是 UTF-8 JSON。退出 0 只表示探测流程返回报告，放行看 release。保存新回执请另选路径，保留本次 probe.json。

```powershell
python -X utf8 scripts/v37/providers/probe.py --offline
python -B -X utf8 -m unittest discover -s tests/v37/A07 -v
```

- 首条命令在基线退出 2，脱敏原文为 `can't open file '<repo>\scripts\v37\providers\probe.py': [Errno 2] No such file or directory`。修订后退出 0，实测约 8 秒。第二条退出 0，8 项通过。测试重开同目录 probe.json 并重算矩阵。拒绝、超时、版本不符及新版支持声明使用构造回执，未作为外部证据。
- PATH 解析至 `%USERPROFILE%\.local\bin\gflow.exe`。0.114.0 的 models show 返回 2，原文节选 `no model named 'nano3'. Did you mean: nano2, nano-pro?`，charged 为 no。image 帮助中有 gen，缺 layers 和 svg。capabilities 的 generate.image 与 reconcile 均为 partial，idempotent_submit 为 no。隔离配置看不到实际账号。该版 cli_models.py 在静态查找失败时提前退出，其他版本跳过可能联网的模型查询。
- 本机 Python 缺 venv 模块。改用 uv 在临时根建环境成功，未找到本地安装包。默认给 uv 空 wheel 目录，禁止查索引和使用共享缓存，安装退出 1，`No solution found when resolving dependencies`。提供可信完整离线包后追加 `--wheels <本机目录>`，只装 gflow-cli==0.117.0 和该目录的二进制依赖。临时环境随命令退出释放。新版安装成功路径尚未实测。
- ctrl 可直接调用上述命令读取 pathTool、trial、capabilities 与 previewOnly。无需 Rust 模块注册和根依赖。探测依赖 Python 3、PATH 中的 gflow，隔离试装另需 uv。预览参数只作展示。未提交的探测无作业账单，不能推定账号余额或实际单价。
- 复验需明确账号与方案权限、授权音视频和参考图、外发范围及费用上限。分别核实 GPT-6.3 Astra 原生画面与原声、语音输入、nano3 实际返回模型与图片、拆层和 SVG 输出，保存脱敏服务回执、费用与独立重开结果。未知作业先对账。参考图生成、中断和迟到结果等后续 V05 验收不在本单执行范围。
