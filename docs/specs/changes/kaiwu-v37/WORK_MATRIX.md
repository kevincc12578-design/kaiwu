# Kaiwu v3.7 任务与施工归属

87 项，178 人周，41 条用例。A01 已确认基线导入。其余任务依照控制分支的事件账更新，以下为静态派工表。所有任务均使用 gpt-6.3-astra，服务档 default。

## 文档与独占范围

| 编号 | 施工方向 | 首单 | 初始档位 | 独占路径及贯穿任务 |
|---|---|---|---|---|
|01|[分层契约](SPEC_AGENT_01_contract.md)|R01|high|rust/crates/kaiwu-contracts/src/** · packages/core-contracts/src/** · scripts/v37/contracts/**。R01 K02 B04 C01|
|02|[原生输入与独立核验](SPEC_AGENT_02_input.md)|A03|high|rust/crates/kaiwu-verifier/src/** · rust/crates/kaiwu-kernel/src/rules/graphic.rs · rust/crates/kaiwu-kernel/src/rules/registry.rs · rust/crates/kaiwu-kernel/src/operators/verify_witness.rs · scripts/v37/boundaries/** · rust/crates/kaiwu-kernel/src/rules/mod.rs。A03 R04 E06 F03|
|03|[知识与错题](SPEC_AGENT_03_knowledge.md)|K01|medium|rust/crates/kaiwu-knowledge/** · apps/workbench/src/v37/knowledge/** · tests/v37/knowledge/** · tests/v37/fixtures/notebook/**。K01 K03 K04 K05 K06 K07 K08 K09 K10 K11 K12|
|04|[动效与时间线](SPEC_AGENT_04_motion.md)|MX01|medium|tests/verify_motion_craft_gate.ts · packages/domains/domain-motion/** · rust/crates/kaiwu-kernel/src/rules/motion.rs · rust/crates/kaiwu-motion/** · apps/workbench/src/v37/motion/** · packages/layout-engine/src/motion/** · packages/domains/domain-3d/src/v37/** · rust/crates/kaiwu-preview/src/motion*.rs · packages/compiler/src/v37-motion/**。MX01 MX02 MX03 MX04 MX05 MX06 MX07 MX08 MX09 F02|
|05|[兼容与验收](SPEC_AGENT_05_qa.md)|A02|medium|tests/v36-legacy-evidence.ts · tests/v36-rebirth-*.ts · tests/verify_v36*_gate.ts · scripts/benchmark-dual-export.ts · scripts/build-rust-bin.mjs · tests/v37/integration/** · docs/v37/handbook/** · docs/v37/release-matrix/**。A02 A08 B08 C08 D08 E08 F05 F06 F08|
|06|[凭证与项目服务](SPEC_AGENT_06_project.md)|A04|high|rust/crates/kaiwu-cli/src/artifact.rs · rust/crates/kaiwu-cli/src/workbench.rs · rust/crates/kaiwu-cli/src/proof.rs · rust/crates/kaiwu-cli/src/project.rs · rust/crates/kaiwu-cli/src/jobs.rs · rust/crates/kaiwu-cli/src/asset_store.rs · rust/crates/kaiwu-cli/src/job_ledger.rs · rust/crates/kaiwu-cli/src/batch.rs · rust/crates/kaiwu-cli/src/feature_flags.rs · rust/crates/kaiwu-cli/src/migrate.rs · rust/crates/kaiwu-cli/src/mcp*.rs · rust/crates/kaiwu-project/** · rust/crates/kaiwu-server/src/** · rust/crates/kaiwu-kernel/src/operators/patch.rs · rust/crates/kaiwu-kernel/src/operators/brand_migrate.rs · packages/mcp-server/src/** · rust/crates/kaiwu-kernel/src/operators/locked_geometry.rs。A04 B01 R02 B07 C04 R03 D07 E02 E05 R05 F04 F07 R06|
|07|[工作台与交付](SPEC_AGENT_07_studio.md)|A05|medium|apps/workbench/src/components/InspectorAssumptionsTab.tsx · apps/workbench/src/lib/export-utils.ts · apps/workbench/src/lib/source-archive* · apps/workbench/src/v37/studio/** · apps/workbench/templates/graphic/** · packages/graphic-engine/** · packages/brand-kit/** · rust/crates/kaiwu-fonts/src/** · rust/crates/kaiwu-compiler/src/graphic.rs · rust/crates/kaiwu-compiler/src/print.rs · apps/workbench/src/components/AssetTray.tsx · apps/workbench/src/components/RightInspector.tsx · apps/workbench/src/components/ArtDirections.tsx · apps/workbench/src/components/VariantBoard.tsx。A05 B06 C02 C03 C05 C06 C07 D02 D03 D04 D05 D06 E01 E03 E04 E07 F01|
|08|[视听与数据集](SPEC_AGENT_08_media.md)|A06|medium|tests/fixtures/media/** · rust/crates/kaiwu-media/** · apps/workbench/src/v37/media/**。A06 B02 B03|
|09|[本机生成与模型接入](SPEC_AGENT_09_provider.md)|A07|medium|rust/crates/kaiwu-cli/src/gflow*.rs · rust/crates/kaiwu-cli/src/model_probe.rs · scripts/v37/providers/** · apps/workbench/src/v37/providers/**。A07 B05 D01|
|10|[Live2D 与讲解角色](SPEC_AGENT_10_character.md)|L01|high|docs/v37/live2d-rights.md · docs/v37/character-sheet.md · assets/v37/character/** · rust/crates/kaiwu-cli/src/cubism*.rs · packages/live2d-runtime/** · apps/workbench/src/v37/character/** · rust/crates/kaiwu-compiler/src/character_bundle.rs · tests/v37/character/** · apps/workbench/src/components/CharacterStage.tsx。L01 L02 L03 L04 L05 L06 L07 L08 L09 L10 L11 L12|

每路另有 tests/v37/任务编号/ 与 docs/v37/evidence/任务编号/。同一路多阶段串行。未列路径由集成负责人控制，不能在并发分支自行扩写。

## 任务与依赖

|任务|名称|阶段|周次|人周|施工方向|推理档|依赖|验收|
|---|---|---|---|---|---|---|---|---|
|A01|导入审计基线|P0 基线与首题|第 1–3 周|2|00|high|无|V09|
|A02|恢复独立检查环境|P0 基线与首题|第 1–3 周|2|05|medium|A01|V09|
|A03|修复按键回放|P0 基线与首题|第 1–3 周|2|02|high|A01|V09|
|A04|同步签名与导出|P0 基线与首题|第 1–3 周|2|06|high|A01|V09|
|A05|修复源码交接|P0 基线与首题|第 1–3 周|2|07|medium|A01|V09|
|A06|标注视听验收集|P0 基线与首题|第 1–3 周|1|08|medium|无|V02|
|A07|探测账号与工具|P0 基线与首题|第 1–3 周|1|09|medium|无|V05|
|A08|建立双轨回归基准|P0 基线与首题|第 1–3 周|2|05|high|A02,A03,A04,A05|V09|
|L01|界定 Live2D 使用范围|P0 基线与首题|第 1–3 周|1|10|high|无|L2D01,L2D06|
|R01|冻结分层契约|P0 基线与首题|第 1–3 周|2|01|high|A01|AR01|
|K01|建错题账与首批复现|P0 基线与首题|第 1–3 周|2|03|medium|A01|KB01|
|MX01|复测动效基线|P0 基线与首题|第 1–3 周|2|04|medium|A01|MXT01|
|B01|作业和素材台账|P1 模型与契约|第 4–7 周|2|06|high|A01,A07|V05|
|B02|本机视频读取|P1 模型与契约|第 4–7 周|3|08|high|B01,A06|V01|
|B03|独立音频读取|P1 模型与契约|第 4–7 周|2|08|medium|B01,A06|V01|
|B05|实现 gflow 适配|P1 模型与契约|第 4–7 周|3|09|high|B01|V05|
|B06|建立素材入库流程|P1 模型与契约|第 4–7 周|2|07|medium|B05|GD04|
|B07|外发范围与预算|P1 模型与契约|第 4–7 周|2|06|high|B01|V04|
|L02|预检模型包|P1 模型与契约|第 4–7 周|1|10|medium|A01,L01|L2D01|
|R02|建立唯一写入口|P1 模型与契约|第 4–7 周|2|06|high|R01,B01|AR01,AR03|
|K02|定义知识条目与权限|P1 模型与契约|第 4–7 周|2|01|high|R01,K01|KB02|
|B04|构建设计要求|P1 模型与契约|第 4–7 周|2|01|high|B02,B03,K02|V03,GD05|
|B08|连跑真实模型链路|P1 模型与契约|第 4–7 周|2|05|high|B04,B06,B07|V05|
|L03|角色设定与分件表|P1 模型与契约|第 4–7 周|2|10|medium|L01,B04|L2D02|
|K03|按根因处理错题|P1 模型与契约|第 4–7 周|2|03|high|K01,R02|KB01,KB02|
|MX02|建立统一时钟和轨道|P1 模型与契约|第 4–7 周|2|04|high|R01,MX01|MXT02,MXT04|
|C01|新增平面工程契约|P2 首稿与回放|第 8–12 周|3|01|high|A01,B04,R02|V06|
|C02|实现画布和图层|P2 首稿与回放|第 8–12 周|4|07|medium|C01|V08|
|C03|实现中文文字工具|P2 首稿与回放|第 8–12 周|3|07|high|C01|GD02|
|C04|建立受控修改机制|P2 首稿与回放|第 8–12 周|3|06|high|C01,B04|V06,GD03|
|C05|编辑图片与矢量|P2 首稿与回放|第 8–12 周|3|07|medium|C02,B06|GD04|
|C06|制作证据侧栏|P2 首稿与回放|第 8–12 周|3|07|medium|C02,C04|V03|
|C07|保存工程与导出图片|P2 首稿与回放|第 8–12 周|3|07|high|C03,C05|GD06,GD08|
|L04|已有模型网页预览|P2 首稿与回放|第 8–12 周|2|10|medium|L02,B06|L2D01,L2D05|
|L05|原创角色拆件与补画|P2 首稿与回放|第 8–12 周|3|10|medium|L03,C01|L2D02|
|R03|固定工程知识快照|P2 首稿与回放|第 8–12 周|2|06|high|R02,K02,C01|AR02|
|K04|实现按范围取用知识|P2 首稿与回放|第 8–12 周|2|03|high|R03,K02|KB03|
|K05|接入工作台错题本|P2 首稿与回放|第 8–12 周|1|03|medium|C06,K03,K04|KB02,KB03,KB08|
|MX03|编辑多轨动画|P2 首稿与回放|第 8–12 周|2|04|medium|C02,MX02|MXT02|
|MX04|制作首支动态海报|P2 首稿与回放|第 8–12 周|2|04|medium|MX03,B03,C03|MXT03,MXT04|
|C08|交付第一个试用样例|P2 首稿与回放|第 8–12 周|2|05|high|A08,B08,C04,C06,C07,R03,K05,MX04|V06,V10|
|D01|导入拆分图层|P3 重构与复测|第 13–16 周|2|09|medium|B08,C01|V05|
|D02|分层 SVG 导入|P3 重构与复测|第 13–16 周|2|07|high|C05,B08|V05|
|D03|限定区域重绘|P3 重构与复测|第 13–16 周|2|07|high|C04,C05,B05|V05|
|D04|编辑曲线和蒙版|P3 重构与复测|第 13–16 周|3|07|high|C05|GD01|
|D05|高级文字与效果|P3 重构与复测|第 13–16 周|3|07|high|C03,C05|GD02|
|D06|艺术指导与参考重构|P3 重构与复测|第 13–16 周|2|07|medium|C06,D01,D02|V02|
|D07|打通 MCP 和界面|P3 重构与复测|第 13–16 周|2|06|medium|B07,C04|V06|
|L06|制作网格与关键形|P3 重构与复测|第 13–16 周|2|10|high|L05|L2D02,L2D03|
|L07|联动编辑器参数|P3 重构与复测|第 13–16 周|1|10|high|L02,L05|L2D03|
|L08|完成动作与物理|P3 重构与复测|第 13–16 周|2|10|high|L06,L07|L2D02,L2D03|
|R04|隔离执行与验收|P3 重构与复测|第 13–16 周|1|02|high|R03,D07|AR01|
|K06|提取脱敏最小复现|P3 重构与复测|第 13–16 周|2|03|high|K03,K05,B07|KB04|
|K07|建立可撤销知识候选|P3 重构与复测|第 13–16 周|2|03|high|K04,K06|KB05|
|K08|实现复测与复发处理|P3 重构与复测|第 13–16 周|1|03|medium|K05,K06|KB01,KB04,KB08|
|MX05|升级交互动效|P3 重构与复测|第 13–16 周|2|04|high|MX02,MX03|MXT01,MXT05|
|D08|重构及盲测验收|P3 重构与复测|第 13–16 周|2|05|high|C08,D03,D04,D05,D06,D07,R04,K08,MX05|V02|
|MX06|支持空间镜头与遮罩|P3 重构与复测|第 13–16 周|1|04|high|MX03,D04|MXT03,MXT05|
|E01|企业品牌资产库|P4 批量与撤回|第 17–20 周|2|07|medium|C01,B06|GD03|
|E02|品牌版本迁移|P4 批量与撤回|第 17–20 周|2|06|high|E01,C04|GD03|
|E03|多尺寸约束布局|P4 批量与撤回|第 17–20 周|3|07|high|C03,D05|GD01,GD07|
|E04|实现联动画板|P4 批量与撤回|第 17–20 周|3|07|medium|C02,E01|GD01|
|E05|批次导入与恢复|P4 批量与撤回|第 17–20 周|2|06|medium|E01,B01|GD05,V07|
|E06|八条平面规则|P4 批量与撤回|第 17–20 周|2|02|high|C04,C07,E01|GD01|
|E07|渠道与模板试做|P4 批量与撤回|第 17–20 周|2|07|medium|E03,E04|GD01|
|L09|语音与口型同步|P4 批量与撤回|第 17–20 周|2|10|high|L04,L08,B03|L2D04,L2D05|
|L10|讲解与互动舞台|P4 批量与撤回|第 17–20 周|2|10|medium|L04,L08,B04|L2D04,L2D05|
|R05|增量计算与依赖失效|P4 批量与撤回|第 17–20 周|2|06|high|R04,K07,E02|AR02,KB06|
|K09|做独立留出集评估|P4 批量与撤回|第 17–20 周|2|03|high|K07,K08|KB05,KB07|
|K10|建立知识签收与撤回|P4 批量与撤回|第 17–20 周|1|03|high|K09,R05|KB05,KB06|
|MX07|协调多端声画与角色|P4 批量与撤回|第 17–20 周|2|04|high|MX04,L09,L10,MX05|MXT04,MXT05|
|MX08|重排多尺寸动效|P4 批量与撤回|第 17–20 周|1|04|high|MX04,MX06,E04|MXT03|
|E08|批量与性能验收|P4 批量与撤回|第 17–20 周|2|05|high|D08,E02,E05,E06,E07,K10,MX08|V07,V08|
|F01|印前与 PDF 输出|P5 签收与回退|第 21–24 周|3|07|high|E03,E06|GD06,GD07|
|F02|动效与网页映射|P5 签收与回退|第 21–24 周|2|04|medium|E07,MX07,MX08|GD08,MXT06|
|F03|生产权限与验签|P5 签收与回退|第 21–24 周|2|02|high|E06,A04|GD08|
|F04|预算与服务故障|P5 签收与回退|第 21–24 周|2|06|high|B08,D07|V04|
|F05|全量回归与迁移|P5 签收与回退|第 21–24 周|3|05|high|E08,F01,F02,F03,F04|V09|
|F06|业务试用和培训|P5 签收与回退|第 21–24 周|2|05|medium|E08,F01,F02|V10|
|F07|灰度及回退演练|P5 签收与回退|第 21–24 周|3|06|high|E08,F03,F04|V09|
|L11|打包及低配回退|P5 签收与回退|第 21–24 周|1|10|high|L09,L10,E07|L2D05,L2D06|
|L12|Live2D 实机签收|P5 签收与回退|第 21–24 周|1|10|high|L11,F03,L01|L2D06|
|R06|迁移与灾后回放|P5 签收与回退|第 21–24 周|1|06|high|R05,F07|AR03|
|K11|灰度验证知识效果|P5 签收与回退|第 21–24 周|2|03|high|K10,R06|KB06,KB07|
|K12|知识与错题独立签收|P5 签收与回退|第 21–24 周|1|03|high|K11,K08,F05|KB07,KB08|
|MX09|导出成片并逐帧读回|P5 签收与回退|第 21–24 周|2|04|high|MX07,MX08,F02,L11|MXT06|
|F08|召开发布评审|P5 签收与回退|第 21–24 周|3|05|high|F05,F06,F07,L12,R06,K12,MX09|V10|
