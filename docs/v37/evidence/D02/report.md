# D02 分层 SVG 导入

基点 bf03e9410a09047eeff3c149f9e713afd2979a51。初始在仓根用 Node + tsx 从 tests/v37/D02 导入 ../../../packages/graphic-engine/src/import-svg.ts 对 remote.svg 做拒绝断言，得到 ERR_MODULE_NOT_FOUND。现保留该输入和浏览器反例。

- 在本单 D 盘隔离 TEMP/TMP 下执行 `node --import tsx tests/v37/D02/run.mjs`，退出 0。依赖本机 Chrome、C03 字体样本、Python Pillow。24 项输入探测覆盖脚本、外链、隐藏引用、退化变换、损坏位图、权限、过期、过时修订、清单及费用未知作业，且原工程不变。另跑 D01 交接和 SVG 两条组件流程。
- `node_modules\.bin\tsc.cmd -p apps/workbench --noEmit` 退出 0。无新增依赖。工作台源组件在临时 Vite 包内以离线 Chrome 操作，项目授权和修订由隔离测试宿主提供。放弃候选后重选，另存，退出浏览器，换目录新进程打开，复核缺字体与路径只读提示，从图层栏选中文字，将“新品发布”改成“新品发布会”，保存、再读回。Python 独立检查 ZIP、图层原件和 [480×240 PNG](output.png)。[改字界面](edited.png)。
- 实物在 `D:\kw37-build\bf03e941-D02-8c388eb1\tmp\D02-bO0G42` 的 moved/source.zip、edited.zip、D01.zip、layers.json、import.png、edited.png、output.png。D01 的 p 不符合现有 EU 工程编号规则，原清单跨工程拒绝。正例仅在临时副本把 projectId 换成 R01 测试工程号并另钉摘要，原 PNG 字节未改。此为文件交接测试，未联跑 Rust 账本。

## 接入

从 apps/workbench/src/v37/studio/svg-import/index.tsx 引入 SvgImport({identity, resolveTarget, onPropose})、SvgImportNotes({input, boardId})。同入口转出 importSvg(bytes, target) 和 importD01(manifestBytes, numberedPngMap, target)，均返回 Promise<LayerCandidate>。resolveTarget(identity, kind, sha256) 从服务侧独立解析 ImportTarget，需绑定确切文件、来源、用途、许可和审批。D01 仅接本地已通过 import_layers 的清单及 000.png 起的编号文件。不得把文件自报当授权。无出站和扣费操作。

onPropose 接收同修订新画板候选，交项目服务重新验权、核对原件、版本及审批后采用。C07 extension 中 kw37.import.<boardId> 只记录来源和提示。缺字体时以宿主首个授权回退字体排版，须复核。支持简单文字和无属性 tspan、基础形状、PNG/JPEG、常见仿射变换。自由路径裁切为锁定 PNG，复杂结构保留提示和空组，危险输入整份拒绝。专用海报的 UTF8 载荷与标准图层不兼容，拒绝直接混写。

待 ctrl 接共享入口及服务。未验证正式 C08 写入、真实 gflow 分层 SVG、付费回执、人工视觉签收及完整 V05。
