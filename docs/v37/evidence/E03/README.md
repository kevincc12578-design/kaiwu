# E03 多尺寸约束布局

基点 1a4ee978d3194d116708f7b9ad2d78a925ced3ba。E07 从 `packages/graphic-engine/src/constraints.ts` 引用 `proposeChannel(master, roles, channel, access, guard)`。每档都从同一 C07 GraphicInput 母稿调用，示例见 tests/v37/E03/fixture.mjs。角色取同一画板的标题、位图和可选最底背景。用目标画板单位指定字号、图片下限、间距和上右下左边距。焦点为原图归一化坐标，裁切不扩大旧范围。

- PROPOSED 返回同修订候选 input、base、writeSet、几何和实际字号。服务端须复核授权、修订、锁区并原子保存 doc、payloads、extension。guard 由宿主提供 canResize、canEdit、protectedIds。权限、锁定、旧修订、损坏数据抛错。
- UNSATISFIABLE 返回原 input 及 conflict。仅在分栏、堆叠及约定框位内求解，优先均分，再尝试最小图片框。其余可见层按外接框避让，跨单位有固定层时拒绝。编辑目标及祖先支持平移，不重写旋转或缩放。未接入共享包入口或正式工作台。
- 原反例为 340×260，保留 240×160 图片、24 间距后堆叠标题框 260×16，字号 28 时 D05 三行 CLIPPED，断言无裁切退出 1。现在报告 MIN_SIZE_VS_PROTECTED_SPACE，工程包与母稿逐字节相同。各档输入输出见 channels.json。

复验在仓根运行，需本机黑体、Arial、Chrome、Python Pillow 及锁定依赖。

- `pnpm --filter @kaiwu/graphic-engine typecheck` 退出 0。
- `node --import tsx --test tests/v37/E03/layout.test.mjs` 退出 0，10/10。
- `node --import tsx tests/v37/E03/replay.mjs` 退出 0。隔离离线 Chrome 重开 ZIP，经 D05 渲染，Pillow 解码验证焦点、标题区域及背景。960×540、540×960、600×600、210×297 mm（127 dpi，1050×1485）通过。工件在 `D:\kw37-build\1a4ee978-E03-d834a206\tmp\E03-cVnxaR`。

仅验证本地候选，未发起服务写入、生图或计费。GD01 复杂蒙版与贝塞尔产品图、GD07 印厂配置、独立 PDF 预检及人工签样未验。毫米 PNG 为裁切页预览，出血只核对工程几何。
