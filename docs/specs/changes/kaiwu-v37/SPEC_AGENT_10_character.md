# 施工 10 · Live2D 与讲解角色

本次首单 L01，仅在 Orca 任务明确指定后续编号时改用该编号的卡片及其档位。不得无指令扩大到其他卡片。你是被派遣的施工 Worker，只在本工作区实施代码、测试与证据，不递归派发。首单参数 --agent codex --model gpt-6.3-astra --effort high。标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false，不得提速。以实际派发回执为准。

## 1 目标

首单交付 L01 界定 Live2D 使用范围。收到后直接实施并提交，不止于评审或写方案。后续编号按下方阶段卡给出的依赖和范围处理，其余事项交由 ctrl 统筹。

## 2 文件

先读仓根 AGENTS.md、docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md 对应接口及 SPEC_VERIFY_GATE.md 对应用例。独占白名单为 docs/v37/live2d-rights.md、docs/v37/character-sheet.md、assets/v37/character/**、rust/crates/kaiwu-cli/src/cubism*.rs、packages/live2d-runtime/**、apps/workbench/src/v37/character/**、rust/crates/kaiwu-compiler/src/character_bundle.rs、tests/v37/character/**、apps/workbench/src/components/CharacterStage.tsx，另可写 tests/v37/当前任务号/ 和 docs/v37/evidence/当前任务号/。仅修改本单所需文件。任务 CSV 的建议位置和本单不同时按白名单实现领域逻辑，并回传实际接线代码/签名给 ctrl。其他文件不得改动，尤其是根依赖与锁文件、共用模块声明、全局路由和其他分支目录。禁动旧仓与基线证据。

## 3 起点

apps/workbench/src/components/PreviewStage.tsx、rust/crates/kaiwu-server/src/preview.rs、方案 I11–I14 和 C1–C8。现有示例是原创 SVG 参数演示，不等于 .moc3 或授权 SDK。行号基于 cc1f648，先核对当前文件。后续卡的拟增文件并非已存在的 API。接线点按真实源码核实。

## 4 接口与交付契约

遵守总契约和附录。保留 v3.6 的兼容边界、现有数据与失败记录。缺少接口先确认是否正是本单待建部分。遇到真实跨路签名矛盾、需要扩大写集或假 API，立即用 Orca ask 附最小差异和建议给 ctrl，照版本指南结束回合等待答复。不得伪造观察或成功值。

## 5 实施顺序

1. 先重现失败或写一条针对性反例，确认确有缺口。保存输入与测试命令。
2. 首单具体动作如下。明确固定展示、允许换模型、开放编辑三种分发范围。为真实模型、源工程、SDK、贴图、配音、字体分别记录来源、允许用途和有效期，缺授权须阻断。交授权矩阵及可运行的资源清单预检，真实运行和原创绑定分别取证。
3. 针对当次编号实现下列验收动作需要的代码、夹具、错误分支和重开路径。补原始红灯、修订后绿灯、相邻失败样例及缺证情形。给出管控分支可执行的验收入口。
4. 检查 diff 和越界路径，提交本单范围内的可复查增量。外部能力未实测时，提交可独立验证的实现和缺口清单，不得用说明文件替代有条件完成的代码。

## 6 边界

禁止启动常驻进程、占用固定端口、操作独占编辑器、操作生产信任根、上传用户资料、付费生成、推送或全量回归。无凭据时继续离线和本地开发，明确待实测项。仅用自己的临时目录。允许为定向检查在本工作区离线安装锁定依赖。不得改共用配置，不得改其他工作区。

## 7 自检

首单目标 30–60 秒，建议执行 python -X utf8 tests/v37/character/preflight.py --self-test。若新文件采用其他语言或测试框架，改用等价的定向命令并说明。先核实测试有命中，0 个用例不能算通过。未入 workspace 的新 crate 可将自身与必要文件复制到临时副本，临时注册成员后编译和测试，回传真实接线要求，禁止在多个分支写锁文件。首次冷编译时间单列。后续单按本包与所属用例选 1–2 条定向检查，缺依赖随附错误原文。

## 8 完工回执

本地 git commit 只暂存本单文件。按 orchestration 工作者指引给直接负责人发 worker_done，含任务号、实际提交 SHA、范围、实际命令和退出码、测试数、复现及结果路径、未验项、需要接线的模块与依赖。遇到未完成项按真实状态汇报，工作区保持可接手。不清理别人的改动。

## 本路卡片

### L01 界定 Live2D 使用范围 · P0 基线与首题

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 无。牵头 设计。估计 1 人周。
- 拟议落点 拟增 docs/v37/live2d-rights.md。
- 验收动作 区分固定角色展示、第三方模型导入和开放制作。核对编辑器、SDK、角色、素材和声音许可，逐项注明目标渠道和限制。
- 留证 用途矩阵与待审批项。关联用例 L2D01,L2D06。

### L02 预检模型包 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 A01,L01。牵头 引擎。估计 1 人周。
- 拟议落点 拟增 kaiwu-cli/src/cubism_assets.rs。
- 验收动作 从 model3.json 读取引用，检查模型、图集、表情、动作及物理配置。拒绝目录越界、缺失和无权文件，报告相对路径。
- 留证 合规包与缺件反例。关联用例 L2D01。

### L03 角色设定与分件表 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 L01,B04。牵头 设计。估计 2 人周。
- 拟议落点 拟增 docs/v37/character-sheet.md。
- 验收动作 按日衡案例制作原创角色设定、三视角与眼口表情参考，说明遮挡、补画与活动范围。现成角色包需取得演示授权。
- 留证 角色设定稿、来源和分件清单。关联用例 L2D02。

### L04 已有模型网页预览 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 L02,B06。牵头 画布。估计 2 人周。
- 拟议落点 拟增 packages/live2d-runtime/src/loader.ts。
- 验收动作 在允许的环境集成 Cubism SDK for Web 和匹配的 Core。加载已有模型，验证真实纹理、动作、表情切换、释放与静态备份。
- 留证 浏览器录像、模型版本及资源记录。关联用例 L2D01,L2D05。

### L05 原创角色拆件与补画 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 L03,C01。牵头 绑定师。估计 3 人周。
- 拟议落点 角色制作目录下的 PSD 与分件表。
- 验收动作 独立绘制左右眼、唇口、脸底、头发、颈部与衣领。修好遮挡区，在 Cubism Editor 导入后逐层核对。
- 留证 分层 PSD、遮挡检查与实际导入截图。关联用例 L2D02。

### L06 制作网格与关键形 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 L05。牵头 绑定师。估计 2 人周。
- 拟议落点 Cubism Editor 模型工程与参数表。
- 验收动作 建立 ArtMesh、变形器和参数关键形，处理眼口、头部与身体联动。核对十二个转头与眼口组合姿态。
- 留证 可编辑 .cmo3、参数范围和姿态图。关联用例 L2D02,L2D03。

### L07 联动编辑器参数 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 L02,L05。牵头 引擎。估计 1 人周。
- 拟议落点 拟增 kaiwu-cli/src/cubism_editor.rs。
- 验收动作 用户批准后识别文档与模型，通过接口读取参数。仅对已选模型预览并还原，测试切换工程、断连与拒绝授权。
- 留证 读写前后快照、脱敏事件记录。关联用例 L2D03。

### L08 完成动作与物理 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 L06,L07。牵头 绑定师。估计 2 人周。
- 拟议落点 Cubism Editor 动画工程与运行资源。
- 验收动作 补齐待机、迎宾和讲解，配套自然、微笑及强调表情。复查配饰回弹与遮挡，导出动作、表情与物理配置。
- 留证 .can3、运行包及编辑器回放。关联用例 L2D02,L2D03。

### L09 语音与口型同步 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 L04,L08,B03。牵头 模型。估计 2 人周。
- 拟议落点 拟增 live2d-runtime/src/lip-sync.ts。
- 验收动作 将批准语音映射到原片时钟，读实际口型参数和范围，暂停收口并支持跳转。模型缺映射时提示手工校准。
- 留证 波形、参数记录和同步测量。关联用例 L2D04,L2D05。

### L10 讲解与互动舞台 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 L04,L08,B04。牵头 画布。估计 2 人周。
- 拟议落点 拟增 apps/workbench/src/components/CharacterStage.tsx。
- 验收动作 用确认后的语义段落生成动作提示。点按问候、播报、回到待机，测双击、切场、字幕与减少动效。
- 留证 事件表、幂等回放与失焦测试。关联用例 L2D04,L2D05。

### L11 打包及低配回退 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 L09,L10,E07。牵头 版式。估计 1 人周。
- 拟议落点 拟增 kaiwu-compiler/src/character_bundle.rs。
- 验收动作 源工程按许可交接，运行包从入口清单重建。静态立绘、字幕和后备文案独立可用，不依赖编辑端绝对路径。
- 留证 双清单、签收范围与断网启动记录。关联用例 L2D05,L2D06。

### L12 Live2D 实机签收 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 L11,F03,L01。牵头 测试。估计 1 人周。
- 拟议落点 拟增 tests/v37/live2d_release.ts。
- 验收动作 使用真实原创模型，完成下列六项角色验收。切换到第二台设备再测。缺 SDK、缺授权、仅见示意动画都保留未通过。
- 留证 两台设备的实测记录及逐项发布决定。关联用例 L2D06。

Placement: this machine (local), 本地开物 v3.7 工作区及其已安装工具。
