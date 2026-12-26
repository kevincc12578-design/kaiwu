# D03 本机重绘挂载

在有可编辑 C05 位图的宿主将 `RedrawPanel` 放入 `GraphicStudio` 的 `inspector`，与 `ObjectInspector` 并列。由 `onSelection` 确定单一位图。导入路径为 `./redraw/index.js`。本基点的 `authoring/Editor.tsx` 只有锁定的产品图，不能解锁或把海报 PNG 冒充可编辑对象。未改共享入口。

- `current(): RedrawContext` 由宿主每次返回当前已鉴权快照、v37 Scope、目标 ID、C05 原始对象 JSON、额外保护层 ID 集、权限编号和原图大小的二值授权图（255 允许，0 禁止）。须由控制面限定项目、修订、素材、用途和区域，扣除保护区域，不能从用户选区推断许可。未取得授权图不挂载。切换项目、修订、目标或授权时更新 props。原图须获本地读取权限。
- `read(assetId)` 可绑定 B06 `AssetTrayService.read`。手工 PNG 仅作本地预览。任意二值蒙版调用 `prepareRedraw(current, original, mask, feather)`，面板提供矩形输入。羽化采用原图像素曼哈顿距离，向外 0–64 px。输入限静态非交错 8 位 RGB(A) PNG，最多 800 万像素，不支持的元数据和非等比候选拒绝。差异图为各通道绝对差最大值。
- 唯一可交给 B07 **另行审阅** 的参考图是 `session.reference.png`。服务须独立复核裁切内容、原件授权和摘要，以新素材 ID 登记裁切图，使用随附的 `delivery`（REFERENCE，sourceHash 为裁切 PNG 的字节摘要）。禁止传原件、合成图、会话或整份证据。实际外发仍需 Rust Ledger 的操作人批准、有效期、预算及 B05 检查。本模块无发送、重试或扣费路径。
- 可选 `existing` 由宿主投影同项目 B05/B06 的已核实候选。提供 `candidate`、项目修订绑定的 `tray.preview`（服务端须走 `Installation::preview_nano3`）及 `inspect()`，后者从 `Ledger::inspect` 取 job、request.command.payloadRef 和 usage.charge，缺账单返回 UNKNOWN。输入摘要按 B01 单张裁切图核验，重开需保留核准时的裁切字节，不能假设跨浏览器重压缩摘要相同。
- `onReview(preview)` 仅向本地宿主移交合成 PNG、蒙版、差异图、摘要及新 C05 对象。服务端重新核权限、原件、候选许可、蒙版、合成和修订，保留旧素材并将新素材及目标层 assetIds 和 payloadRef 作为一次受控变更。现有 B06 confirm 采纳的是原始候选，C05 editObject 禁换源，均不能直接提交此变更。正式服务的派生素材入库、审批、撤销和整工程重开仍需 ctrl 接线。未传回调只预览。

复验运行 `node tests/v37/D03/replay.mjs`（Chrome、Python Pillow、工作区锁定依赖），输出在进程临时目录。用合成样本、独立面板和只读账本夹具验证本地行为，含读回新对象与 PNG。未验证正式入口、真实 gflow、账单或人工签收。
