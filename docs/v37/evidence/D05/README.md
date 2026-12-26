# D05 · GD02 定向复验

基点 `bf03e9410a09047eeff3c149f9e713afd2979a51`。用 C03 黑体、字号 36、字距 1、框宽 110 输入「甲乙丙，丁（戊）」，原始检查退出 1，分行为「甲乙丙 / ，丁（ / 戊）」，报 PUNCTUATION。禁则模式改为「甲乙 / 丙，丁 / （戊）」。原横排继续可选。

- `node --import tsx --test tests/v37/D05/layout.test.mjs` 退出 0，4/4，含上述反例、坏曲线、缺字体、损坏坐标、过期版本、跨项目、锁区及拒绝授权。
- `node --import tsx tests/v37/D05/replay.mjs` 退出 0。需本机 Chrome、Python Pillow、C03 同款本机字体，无字体随包分发。隔离离线控件执行撤销重做、C07 ZIP、关闭 Chrome、移动并重开、修改文字。测试授权回调拒绝下载后放行，核对下载字节摘要。title 层缺字、裁切、型号拆行均阻断导出。
- `pnpm --filter @kaiwu/workbench typecheck` 退出 0。
- 工件在 `D:\kw37-build\bf03e941-D05-0b8977e3\tmp\D05-xffk44`。见 inspector.png、moved/title.zip、reopened.png、download.png、blocked.json 和 comparison.json。每种文字含原色、渐变、混合、亮度对比度调整四组及逐组 JSON 字体摘要、定位和损失。Pillow 和 XML 共核对 48 份输出，PNG 和基础 SVG 内嵌 PNG 对预览无像素差，JPEG 最大通道平均绝对误差 0.7199（0–255）。

## 管控接线

- 从 `studio/typography/index.tsx` 挂载 TypographyInspector，传 C07 input、access、layerId、pending、guard（canEdit 和 protectedIds）、onPropose(candidate,base) 及 DeliveryProps.authorize。服务校验项目、版本、权限和样式摘要，原子保存 C03 载荷与 extension.typography。效果单改时 textRef 可不变，须保留 styleRef 和旧扩展用于修订撤回。
- `graphic-engine/src/typography.ts` 提供 openTypography、proposeTypography、renderTypographyBoard、boardLosses 与 exportTypographyBoard。重开用 openGraphic 后逐文字层 openTypography。高级工程须替换普通 C03 预览及 C07 图片导出分支，旧入口忽略扩展。保留 packGraphic 工程包，基础 SVG 使用整板 PNG，不能继续编辑矢量。透明组和手工海报专用格式拒绝该渲染路径。
- 未改共享入口。正式工作台、真实服务写入及授权、全流程 C08 与人工签样均未验。无外部生成或扣费。
