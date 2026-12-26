# 施工 07 · 工作台与交付

本次首单 A05，仅在 Orca 任务明确指定后续编号时改用该编号的卡片及其档位。不得无指令扩大到其他卡片。你是被派遣的施工 Worker，只在本工作区实施代码、测试与证据，不递归派发。首单参数 --agent codex --model gpt-6.3-astra --effort medium。标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false，不得提速。以实际派发回执为准。

## 1 目标

首单交付 A05 修复源码交接。收到后直接实施并提交，不止于评审或写方案。后续编号按下方阶段卡给出的依赖和范围处理，其余事项交由 ctrl 统筹。

## 2 文件

先读仓根 AGENTS.md、docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md 对应接口及 SPEC_VERIFY_GATE.md 对应用例。独占白名单为 apps/workbench/src/components/InspectorAssumptionsTab.tsx、apps/workbench/src/lib/export-utils.ts、apps/workbench/src/lib/source-archive*、apps/workbench/src/v37/studio/**、apps/workbench/templates/graphic/**、packages/graphic-engine/**、packages/brand-kit/**、rust/crates/kaiwu-fonts/src/**、rust/crates/kaiwu-compiler/src/graphic.rs、rust/crates/kaiwu-compiler/src/print.rs、apps/workbench/src/components/AssetTray.tsx、apps/workbench/src/components/RightInspector.tsx、apps/workbench/src/components/ArtDirections.tsx、apps/workbench/src/components/VariantBoard.tsx，另可写 tests/v37/当前任务号/ 和 docs/v37/evidence/当前任务号/。仅修改本单所需文件。任务 CSV 的建议位置和本单不同时按白名单实现领域逻辑，并回传实际接线代码/签名给 ctrl。其他文件不得改动，尤其是根依赖与锁文件、共用模块声明、全局路由和其他分支目录。禁动旧仓与基线证据。

## 3 起点

apps/workbench/src/components/InspectorAssumptionsTab.tsx:68–96,285–320 当前只取 activeExportFile。lib/export-utils.ts:13 为单文件下载，App.tsx:83 是外壳。Rust artifact.rs:320 返回多文件集合。行号基于 cc1f648，先核对当前文件。后续卡的拟增文件并非已存在的 API。接线点按真实源码核实。

## 4 接口与交付契约

遵守总契约和附录。保留 v3.6 的兼容边界、现有数据与失败记录。缺少接口先确认是否正是本单待建部分。遇到真实跨路签名矛盾、需要扩大写集或假 API，立即用 Orca ask 附最小差异和建议给 ctrl，照版本指南结束回合等待答复。不得伪造观察或成功值。

## 5 实施顺序

1. 先重现失败或写一条针对性反例，确认确有缺口。保存输入与测试命令。
2. 首单具体动作如下。保留当前单文件下载，增加完整源码包下载，路径保层级并拒绝绝对路径、重复、大小写碰撞、逃逸。UTF-8 中文名与内容无损，加入文件清单与逐件 SHA-256。测试解压与重新使用，不能把骨架源码宣传成完整旧站。
3. 针对当次编号实现下列验收动作需要的代码、夹具、错误分支和重开路径。补原始红灯、修订后绿灯、相邻失败样例及缺证情形。给出管控分支可执行的验收入口。
4. 检查 diff 和越界路径，提交本单范围内的可复查增量。外部能力未实测时，提交可独立验证的实现和缺口清单，不得用说明文件替代有条件完成的代码。

## 6 边界

禁止启动常驻进程、占用固定端口、操作独占编辑器、操作生产信任根、上传用户资料、付费生成、推送或全量回归。无凭据时继续离线和本地开发，明确待实测项。仅用自己的临时目录。允许为定向检查在本工作区离线安装锁定依赖。不得改共用配置，不得改其他工作区。

## 7 自检

首单目标 30–60 秒，建议执行 pnpm --filter @kaiwu/workbench typecheck。若新文件采用其他语言或测试框架，改用等价的定向命令并说明。先核实测试有命中，0 个用例不能算通过。未入 workspace 的新 crate 可将自身与必要文件复制到临时副本，临时注册成员后编译和测试，回传真实接线要求，禁止在多个分支写锁文件。首次冷编译时间单列。后续单按本包与所属用例选 1–2 条定向检查，缺依赖随附错误原文。

## 8 完工回执

本地 git commit 只暂存本单文件。按 orchestration 工作者指引给直接负责人发 worker_done，含任务号、实际提交 SHA、范围、实际命令和退出码、测试数、复现及结果路径、未验项、需要接线的模块与依赖。遇到未完成项按真实状态汇报，工作区保持可接手。不清理别人的改动。

## 本路卡片

### A05 修复源码交接 · P0 基线与首题

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 A01。牵头 版式。估计 2 人周。
- 拟议落点 apps/workbench/src/components/InspectorAssumptionsTab.tsx。
- 验收动作 提供整包导出，保留单文件另存。解包不依赖原工作区，依据锁文件安装后能编译并在浏览器显示。
- 留证 完整下载物与重建截图。关联用例 V09。

### B06 建立素材入库流程 · P1 模型与契约

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 B05。牵头 画布。估计 2 人周。
- 拟议落点 拟增 apps/workbench/src/components/AssetTray.tsx。
- 验收动作 生成结果先预览，确认后按内容保存。断网重开不丢图，替换素材保留旧版本，不能串到另一项目。
- 留证 素材清单和断网录屏。关联用例 GD04。

### C02 实现画布和图层 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C01。牵头 画布。估计 4 人周。
- 拟议落点 拟增 packages/graphic-engine/src/scene.ts。
- 验收动作 支持多画板、框选、缩放、吸附、分组、锁定及撤销。切换画板后坐标、层序与选区正确。
- 留证 连续交互回放及前后快照。关联用例 V08。

### C03 实现中文文字工具 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C01。牵头 版式。估计 3 人周。
- 拟议落点 kaiwu-fonts、拟增 graphic-engine/src/text.ts。
- 验收动作 同一字体与布局参数可重算断行。覆盖混排、缺字、长标题、输入法组合输入和撤销，重开后仍能改字。
- 留证 文字测试集与渲染差异。关联用例 GD02。

### C05 编辑图片与矢量 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C02,B06。牵头 画布。估计 3 人周。
- 拟议落点 拟增 graphic-engine/src/objects.ts。
- 验收动作 裁切图片，变换基础形状，调整填充、描边和透明度。素材原件不被改写，撤销后像素与初稿一致。
- 留证 原件摘要、编辑与撤销截图。关联用例 GD04。

### C06 制作证据侧栏 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C02,C04。牵头 设计。估计 3 人周。
- 拟议落点 apps/workbench/src/components/RightInspector.tsx。
- 验收动作 可从时间线跳到片段、目标层和旧值。确认或驳回后，音视频来源与新修订仍可双向定位。
- 留证 业务人员操作录像。关联用例 V03。

### C07 保存工程与导出图片 · P2 首稿与回放

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C03,C05。牵头 版式。估计 3 人周。
- 拟议落点 拟增 kaiwu-compiler/src/graphic.rs、kaiwu-cli/src/artifact.rs。
- 验收动作 另存工程包，导出 PNG、JPG 和基础 SVG。换目录重开，独立解码尺寸、图层与颜色，依赖缺失给补齐清单。
- 留证 工程包与独立解码结果。关联用例 GD06,GD08。

### D02 分层 SVG 导入 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C05,B08。牵头 版式。估计 2 人周。
- 拟议落点 拟增 graphic-engine/src/import-svg.ts。
- 验收动作 识别组、文字、变换及内嵌位图。移除脚本与远端依赖，无法编辑的图层标明原因，重开后文字可修改。
- 留证 含位图、文字与缺字体的样本。关联用例 V05。

### D03 限定区域重绘 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C04,C05,B05。牵头 模型。估计 2 人周。
- 拟议落点 拟增 graphic-engine/src/composite.ts。
- 验收动作 先裁切允许范围，再用蒙版合成候选。锁定图层摘要保持一致，蒙版及声明羽化带外的无损像素差为零。
- 留证 蒙版、差异图和拒绝记录。关联用例 V05。

### D04 编辑曲线和蒙版 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C05。牵头 画布。估计 3 人周。
- 拟议落点 拟增 graphic-engine/src/path.ts。
- 验收动作 钢笔与贝塞尔手柄、路径闭合、布尔运算、嵌套蒙版均可撤销。退化路径不会破坏原件。
- 留证 路径合集、撤销与重开录像。关联用例 GD01。

### D05 高级文字与效果 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C03,C05。牵头 版式。估计 3 人周。
- 拟议落点 拟增 graphic-engine/src/typography.ts、effects.ts。
- 验收动作 覆盖首尾标点、竖排、路径文字、渐变和混合。格式不支持时列明损失，保留可编辑母稿。
- 留证 四种文字与三类效果导出对照。关联用例 GD02。

### D06 艺术指导与参考重构 · P3 重构与复测

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C06,D01,D02。牵头 设计。估计 2 人周。
- 拟议落点 拟增 apps/workbench/src/components/ArtDirections.tsx。
- 验收动作 从受众、媒介和品牌生成三套差异化布局。选择后把拆层结果绑回原始标志、产品和真实参数。
- 留证 三版草图与选版理由。关联用例 V02。

### E01 企业品牌资产库 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C01,B06。牵头 设计。估计 2 人周。
- 拟议落点 拟增 packages/brand-kit/src/policy.ts。
- 验收动作 录入标志、保护尺寸、主色、字体与使用许可。不同品牌分开保存，资产过期明确提示。
- 留证 两套虚构品牌及跨项目检查。关联用例 GD03。

### E03 多尺寸约束布局 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 C03,D05。牵头 版式。估计 3 人周。
- 拟议落点 packages/layout-engine、拟增 graphic-engine/src/constraints.ts。
- 验收动作 测试图文分栏、上下堆叠、焦点裁切与长标题。若最小字号和保护空间冲突，报告无解并保留原构图。
- 留证 渠道尺寸快照与无解用例。关联用例 GD01,GD07。

### E04 实现联动画板 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 C02,E01。牵头 画布。估计 3 人周。
- 拟议落点 拟增 apps/workbench/src/components/VariantBoard.tsx。
- 验收动作 母稿改日期各版同步，本地裁切不变。取消绑定后独立修改，恢复绑定时展示即将覆盖的值。
- 留证 横、方、竖三版联动录像。关联用例 GD01。

### E07 渠道与模板试做 · P4 批量与撤回

- 执行参数 --agent codex --model gpt-6.3-astra --effort medium，标准服务 default。依赖 E03,E04。牵头 设计。估计 2 人周。
- 拟议落点 拟增 apps/workbench/templates/graphic。
- 验收动作 工业新品、品牌展陈和社交活动各做一套母稿。覆盖五档数字尺寸和两档纸张，品牌规则可替换。
- 留证 示范工程及各尺寸签样。关联用例 GD01。

### F01 印前与 PDF 输出 · P5 签收与回退

- 执行参数 --agent codex --model gpt-6.3-astra --effort high，标准服务 default。依赖 E03,E06。牵头 版式。估计 3 人周。
- 拟议落点 拟增 kaiwu-compiler/src/print.rs。
- 验收动作 支持毫米、裁切框、出血、字体处理和配置文件。独立预检指定 PDF/X 版本，未打样只交审阅版。
- 留证 预检报告及印厂签样。关联用例 GD06,GD07。

Placement: this machine (local), 本地开物 v3.7 工作区及其已安装工具。
