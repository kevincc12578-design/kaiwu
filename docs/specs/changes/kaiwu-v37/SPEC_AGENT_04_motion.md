# 施工 04 · 动效与时间线

本次首单 MX01，仅在 Orca 任务明确指定后续编号时改用该编号的卡片及其档位。不得无指令扩大到其他卡片。你是被派遣的施工 Worker，只在本工作区实施代码、测试与证据，不递归派发。首单参数 --agent codex --model gpt-6.3-astra --effort medium。标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false，不得提速。以实际派发回执为准。

## 1 目标

首单交付 MX01 复测动效基线。收到后直接实施并提交，不止于评审或写方案。后续编号按下方阶段卡给出的依赖和范围处理，其余事项交由 ctrl 统筹。

## 2 文件

先读仓根 AGENTS.md、docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md 对应接口及 SPEC_VERIFY_GATE.md 对应用例。独占白名单为 tests/verify_motion_craft_gate.ts、packages/domains/domain-motion/**、rust/crates/kaiwu-kernel/src/rules/motion.rs、rust/crates/kaiwu-motion/**、apps/workbench/src/v37/motion/**、packages/layout-engine/src/motion/**、packages/domains/domain-3d/src/v37/**、rust/crates/kaiwu-preview/src/motion*.rs、packages/compiler/src/v37-motion/**，另可写 tests/v37/当前任务号/ 和 docs/v37/evidence/当前任务号/。仅修改本单所需文件。任务 CSV 的建议位置和本单不同时按白名单实现领域逻辑，并回传实际接线代码/签名给 ctrl。其他文件不得改动，尤其是根依赖与锁文件、共用模块声明、全局路由和其他分支目录。禁动旧仓与基线证据。

## 3 起点

tests/verify_motion_craft_gate.ts:9–13,89 含本机固定截图路径。motion.rs:11–61、domain-motion/src/index.ts、packages/layout-engine/src/index.ts:82,189,368 的 stepSpring、createSpringDriver 和 FLIP。行号基于 cc1f648，先核对当前文件。后续卡的拟增文件并非已存在的 API。接线点按真实源码核实。

## 4 接口与交付契约

遵守总契约和附录。保留 v3.6 的兼容边界、现有数据与失败记录。缺少接口先确认是否正是本单待建部分。遇到真实跨路签名矛盾、需要扩大写集或假 API，立即用 Orca ask 附最小差异和建议给 ctrl，照版本指南结束回合等待答复。不得伪造观察或成功值。

## 5 实施顺序

1. 先重现失败或写一条针对性反例，确认确有缺口。保存输入与测试命令。
2. 首单具体动作如下。先把既有检查的截图和运行目录隔离，形成 18 组件 × 正常、连点、减动效的数据表。补缺测 UNKNOWN 和阈值临界测试。不可放宽 M-01 至 M-04。真实浏览器验收脚本交管控统一执行，缺项逐项登记。
3. 针对当次编号实现下列验收动作需要的代码、夹具、错误分支和重开路径。补原始红灯、修订后绿灯、相邻失败样例及缺证情形。给出管控分支可执行的验收入口。
4. 检查 diff 和越界路径，提交本单范围内的可复查增量。外部能力未实测时，提交可独立验证的实现和缺口清单，不得用说明文件替代有条件完成的代码。

## 6 边界

禁止启动常驻进程、占用固定端口、操作独占编辑器、操作生产信任根、上传用户资料、付费生成、推送或全量回归。无凭据时继续离线和本地开发，明确待实测项。仅用自己的临时目录。允许为定向检查在本工作区离线安装锁定依赖。不得改共用配置，不得改其他工作区。

## 7 自检

首单目标 30–60 秒，建议执行 pnpm --filter @kaiwu/domain-motion test。若新文件采用其他语言或测试框架，改用等价的定向命令并说明。先核实测试有命中，0 个用例不能算通过。未入 workspace 的新 crate 可将自身与必要文件复制到临时副本，临时注册成员后编译和测试，回传真实接线要求，禁止在多个分支写锁文件。首次冷编译时间单列。后续单按本包与所属用例选 1–2 条定向检查，缺依赖随附错误原文。

## 8 完工回执

本地 git commit 只暂存本单文件。按 orchestration 工作者指引给直接负责人发 worker_done，含任务号、实际提交 SHA、范围、实际命令和退出码、测试数、复现及结果路径、未验项、需要接线的模块与依赖。遇到未完成项按真实状态汇报，工作区保持可接手。不清理别人的改动。

## 本路卡片

### MX01 复测动效基线 · P0 基线与首题

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 A01。牵头 动效。估计 2 人周。
- 拟议落点 tests/verify_motion_craft_gate.ts、domain-motion、motion.rs。
- 验收动作 对 18 个微交互逐项跑正常、连点和减动效。记录浏览器、显卡与样本量，检查 M-01 至 M-04 在两端的阈值和缺证输出。
- 留证 原始轨迹、双端差异及待办。关联用例 MXT01。

### MX02 建立统一时钟和轨道 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 R01,MX01。牵头 动效。估计 2 人周。
- 拟议落点 拟增 kaiwu-motion 与 TS 播放适配。
- 验收动作 用整数微秒保存切点，分数帧率离线采样。用音频播放位置驱动讲解，暂停、恢复与跳转后重建确定状态。
- 留证 时钟向量、首尾帧与跳转测量。关联用例 MXT02,MXT04。

### MX03 编辑多轨动画 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C02,MX02。牵头 动效。估计 2 人周。
- 拟议落点 工作台时间线与曲线编辑器。
- 验收动作 支持文字分组、属性关键帧、裁切、吸附、缓动手柄、轨道锁定、撤销和保存。重开后按同一帧索引复核。
- 留证 源工程、编辑录屏、重开逐帧比对。关联用例 MXT02。

### MX04 制作首支动态海报 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 MX03,B03,C03。牵头 画布。估计 2 人周。
- 拟议落点 拟增 motion/composition 与海报示例。
- 验收动作 独立编排产品、标题、日期强调与配音，在横竖版和减少动效下保持展位、商标及日期可读。播放中改尺寸并回放。
- 留证 动态横竖稿、静态稿与标记点。关联用例 MXT03,MXT04。

### MX05 升级交互动效 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 MX02,MX03。牵头 动效。估计 2 人周。
- 拟议落点 packages/layout-engine 与 domain-motion。
- 验收动作 弹簧反向时沿用位置和速度，悬停、拖动、滚动、取消及焦点切换用状态机处理。验证中断、重复触发与键盘路径。
- 留证 录制事件、反向轨迹及中断检查。关联用例 MXT01,MXT05。

### MX06 支持空间镜头与遮罩 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 MX03,D04。牵头 动效。估计 1 人周。
- 拟议落点 domain-3d、kaiwu-preview、motion 适配。
- 验收动作 将镜头、遮罩、路径和景深层级绑定到时间线。验证可见性停绘、单上下文与设备丢失时的静态回退。
- 留证 三维镜头样例、上下文与静帧记录。关联用例 MXT03,MXT05。

### MX07 协调多端声画与角色 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 MX04,L09,L10,MX05。牵头 动效。估计 2 人周。
- 拟议落点 kaiwu-motion 轨道混合与角色适配。
- 验收动作 暂停、换段和调速时，口型、字幕、表情及产品指示共用同一时钟。按机型记录每个标记偏差，缺少角色时转有声静态稿。
- 留证 双机录像、同步表与降级包。关联用例 MXT04,MXT05。

### MX08 重排多尺寸动效 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 MX04,MX06,E04。牵头 版式。估计 1 人周。
- 拟议落点 工作台布局引擎与动效绑定。
- 验收动作 按安全区和阅读顺序重排轨迹，品牌锁定层禁止跟随形变。静止、首尾、曲线极值、动态相交点和逐帧抽查分开取证。
- 留证 三尺寸轨迹检查和遮挡反例。关联用例 MXT03。

### F02 动效与网页映射 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 E07,MX07,MX08。牵头 画布。估计 2 人周。
- 拟议落点 packages/domains/domain-motion、packages/compiler。
- 验收动作 同源生成静态海报、离线动态 HTML、网页首屏和大屏。验证减少动效与低性能设备降级。
- 留证 四种重开记录与静止模式截图。关联用例 GD08,MXT06。

### MX09 导出成片并逐帧读回 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 MX07,MX08,F02,L11。牵头 动效。估计 2 人周。
- 拟议落点 拟增 kaiwu-motion/export 与独立解码器。
- 验收动作 固定时间步导出 PNG 帧序列、带音轨 WebM 和网页包。独立重开核对帧数、字幕、起止、同步及静帧。其他编码按可用性和许可另审。
- 留证 三种文件、解码报告与人工评片。关联用例 MXT06。

Placement: this machine (local), 本地开物 v3.7 工作区及其已安装工具。
