# C05 图形编辑定向复验

基点 71778a77f614ba62df88fdbd98f412869090b2a6。初始反例从 packages/graphic-engine/src/objects.ts 导入 objectRef 并传入宽度 0，Node 返回 ERR_MODULE_NOT_FOUND。现在同类输入拒绝 INVALID_OBJECT。

在仓根设置独立 TEMP/TMP 后运行 `pnpm exec tsx tests/v37/C05/replay.mjs`，退出 0。离线 Chrome 挂载 GraphicStudio 的 1 条回放和 12 个拒绝分支通过，覆盖原件和载荷篡改、越界、锁、版本冲突、提交拒绝及撤销保护。`pnpm --filter @kaiwu/graphic-engine --filter @kaiwu/workbench typecheck` 退出 0。回放把 objects.json 和截图写入打印的临时目录。

- 合成 PNG 120×80 原件 SHA-256 为 `5bbad97c9059467a44c43ebe056177890e36598e459bfff0b6da35b93985b232`。96 dpi 画板放置 240×160，取右半幅后 48×48 降为 24×48 PPI，低于测试档案 40 PPI。矩形改椭圆，宽 184，旋转 22°，填充 #ce3d60，描边 #5a1a4a 宽 10，不透明度 0.65。
- before.png 与 undo.png 的 SHA-256 均为 `3e4c86979616c871cbe1501fda9e131367d0fe3a457e2c64f1098645e88e1897`。edited.png 与 reopened.png 均为 `8b40a949ba08bf3d345dbd02a9106559538b98a06a35d5bd3c22d8d720af6478`。新浏览器上下文从落盘数据重开后可继续改裁切。

接线示例见 tests/v37/C05/mount.tsx。用 saveObject 的 ref 记录 Layer.payloadRef，按 ref 保留每版 json。openObject 核对项目资产和载荷，readOriginal 接收已授权原件字节。objectBounds 和 SvgObject 分别接 bounds、renderLayer，外层保留父子矩阵与透明度。ObjectInspector 接 inspector 和 onSelection，传入受保护图层 ID 集合。editObject / undoObject 仅构造候选，宿主需按项目与基础修订提交并保存历史，收到其他写入时使本地撤销失效。

测试宿主模拟提交回执。正式路由、服务端鉴权及落盘、B06 实际移源、C07 三格式成品与真实渠道图像签收仍待集成。未调用付费服务。
