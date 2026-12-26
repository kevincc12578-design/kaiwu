# D04 曲线与蒙版

基点 bf03e9410a09047eeff3c149f9e713afd2979a51。首条共线闭合测试原为 ERR_MODULE_NOT_FOUND（缺 path.ts）。复验使用独立 TEMP / TMP，在仓根运行以下命令，均退出 0。

- `node --import tsx --test tests/v37/D04/path.test.mjs` 通过 7 项，覆盖退化、源保留、篡改、受保护祖先、过期修订和逆操作。
- `node tests/v37/D04/replay.mjs` 一次 Chrome 离线控件回放。FFmpeg 解码检查四种布尔结果、两层遮罩及移除，重开结果 RGB 全图一致。辅助线存在抗锯齿差异，编辑态撤销逐项比对 SVG 路径、锚点和手柄。脚本输出临时目录。
- `pnpm --filter @kaiwu/graphic-engine --filter @kaiwu/workbench typecheck` 两包通过。

[录像](replay.mp4) 为 Chrome 变化帧按 8 fps 编码，包含退出后重启。[路径合集](proposal.json) 为 R01 派生测试场景、合成 PNG 和四条曲线的候选快照，保留原修订。测试宿主捕获提案，拒绝分支由测试注入。未签发服务回执。

## 交给管控

从 `packages/graphic-engine/src/path.ts` 导出 API。GraphicStudio 的 inspector 挂 `PathInspector`，传入 tree、id、payload、protectedIds、已授权 original 及 commit(change:PathChange)，可接 undoSaved。bounds、renderLayer 对 v2 分派 pathBounds、SvgPath。C05 v1 保持原样。v2 的 source 保留 C05 原件，layer.kind 仍为 path 或 bitmap。editPath 和 undoPath 仅提案，提交需服务复核权限、原件和修订，接受后更新 doc。C07 archive 和导出需按版本接 openPath、savePath、SvgPath。MX06 可用 pathPlan(payload) 取有序 {id,op,d,closed}，坐标为图层局部，外层叠加 Scene 矩阵。

布尔操作保留操作数，SVG 按填充合成，未展开成新轮廓，蒙版放在布尔操作之后。零有向面积轮廓保守拒绝。pathBounds 为选择用保守包围框。正式工作台、真实服务持久化、工程包和跨端导出、MX06 运行时、GD01 三画板遮挡与安全区联验、人工签收待验。
