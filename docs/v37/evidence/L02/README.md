# L02 · I11 模型包引用预检

基点 8ed2558e3d5bb075c6440bc7576dd3ae6b79d845。L2D01 的离线引用检查通过，真实加载待验。

## 复验

仓根运行，需 Orca 提供 ORCA_CHAT_SCRATCH_DIR、离线 Cargo 缓存和 Windows PowerShell（目录联接用例）。不监听端口。run.py 复制模块、用例及锁文件到独立临时 crate，仅使用现有 workspace 依赖，Cargo 离线解析临时副本，两个编译任务。仓库锁文件和入口不变。

~~~powershell
python -X utf8 tests/v37/L02/run.py
python -X utf8 tests/v37/character/preflight.py --self-test
~~~

- 先在临时空实现返回 Ok(()) 时运行第一条，退出 1，Cargo 101。原始红灯摘录如下。基点没有该模块，红灯验证反例有效性。
- 最终 Windows rustc 1.99.1，独立冷编译 17.05 秒，10 项通过，退出 0。热编译 1.76 秒，测试 0.23 秒，见 [输出](results.txt)。第二条独立检查 L01，17 项通过，退出 0。

~~~text
called `Result::unwrap_err()` on an `Ok` value: ()
test missing_atlas ... FAILED
test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s
~~~

[输入和断言](../../../../tests/v37/L02/cases.rs) 中 full() 生成十文件合成包，package() 生成最小包。删除图集报 cast/atlas.png，改名动作报 cast/actions/renamed.motion3.json，恢复后重开通过。逐件撤权及物理配置换字节均拒绝。实际创建目录联接和独占文件验证阻断，解锁后重开通过。

## 接线与边界

由管控在 kaiwu-cli 的 main.rs 声明 mod cubism_assets;，调用下列函数。使用现有 serde、serde_json、sha2、hex，测试另用 tempfile。

~~~rust
cubism_assets::preflight(root: &Path, entry: &str,
    allowed: impl Fn(&str, &str, &str) -> bool) -> Result<Package, Problem>
~~~

调用方提供已隔离、无外部硬链接且检查期间不可变的解包目录。入口相对包根，引用相对入口所在目录，统一正斜杠，拒绝点段、重解析点、URL 和不安全名称。入口限 4 MiB，单附件 128 MiB，引用累计 512 MiB。错误返回首个 path、code、reason，危险引用只报所属入口，危险入口报点号。成功返回 files 和 groups。Groups 仅转录声明。

回调按包内相对路径、L01 kind、原件 SHA-256 查独立批准记录。入口和各 JSON 附件属 material，模型属 model，图集属 texture，动作声音属 voice。管控需先核验台账来源、模式、渠道、时效及路径到资产身份的绑定，缺记录拒绝，重开重新取证。测试回调只模拟授权决定。未接入共用命令或真实审批服务。

模型和图集仅查扩展名与文件头，JSON 附件查扩展名及对象格式，声音查非空和授权。合成字节不可用于播放。尚缺获准模型、SDK、Core，集成方取得后按 L2D01 在目标浏览器重测原包及两个损坏副本，记录版本、摘要与动作录像。此处不签收渲染、原创绑定或发布许可。
