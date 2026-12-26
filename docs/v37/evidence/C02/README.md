# C02 画布与图层

基点 c7e8584afb02a48e24edd530fc7cafeac577c79e。真实 React 组件在独立 Chrome 页面通过交互回放。正式项目服务与 App 尚未接线。V08 仅有本机组件数据。

## ctrl 接线

从 apps/workbench/src/App.tsx 使用以下入口。无需新增运行时依赖。引擎暂用相对路径和 C01 生成的类型，公共包名、注册与锁文件由 ctrl 统一处理。

```tsx
import { GraphicStudio, type GraphicStudioProps, type SceneChange } from './v37/studio/GraphicStudio';

<GraphicStudio doc={snapshot} bounds={localBounds} renderLayer={renderSvg}
  groupPayloadRef={emptyGroupHash} onCommit={submitScene} onSelection={selectLayers}
  assets={assetTray} inspector={inspector} timeline={timeline} />
```

- doc 是经 C01 校验、只读的完整 GraphicProject。bounds(layer) 返回层局部 Box {x,y,width,height}，未解析时为 undefined。renderLayer(layer) 提供经过授权的 SVG 子节点，父子变换、透明度和可见性由画布应用。宿主负责载荷校验、缺件提示和不支持效果的标注。组载荷摘要由宿主提供。onSelection?(boardId,ids) 用稳定层 ID 连接 C03/C04/MX03。引擎 scene(doc,boardId,bounds) 返回 board、roots、nodes，节点含 world、box、parent、children。画板成员按 parentId 和 order 绘制，列表从顶向底。
- onCommit(change: SceneChange): Promise<GraphicProject> 是唯一写回调。change 包含 base、boardId、operation 和 candidate。候选沿用基础修订，保留外层绑定、EU、素材、来源及时间线。宿主经统一项目服务做授权、锁、摘要、幂等与版本复核，成功后将同一新快照传回 doc 并 resolve，未获批准或冲突时 reject，不可把候选直接当回执。组件不创建 HTTP 命令。undo 是新的写请求，携带待撤回修订，按同一服务复核。仅保留会话内最近 50 步，外来修订或服务端另改场景时停用该历史。
- Shift 多选，框选按根层世界包围盒相交，组内可从侧栏单选。仅允许同父相邻层分组，保持遮挡关系。拖动吸附板边、中心及其他叶层边中线，容差 5 CSS px。锁定子层禁止通过祖先移动或换序。平移和缩放按板保存。键盘聚焦画板后方向键微移或平移，Escape 取消，Ctrl/Cmd+Z 撤销。assets、inspector、timeline 为可选插槽，资源入口 testid 由资源组件提供。

## 复验与本机样例

仓根离线安装 pnpm install --offline --frozen-lockfile --ignore-scripts。基点执行首条 verify.ts 退出 1，ERR_MODULE_NOT_FOUND packages/graphic-engine/src/scene.ts。下列定向命令修订后均退出 0。回放使用本机 Chrome、Vite 临时构建和 Playwright 拦截域名，无监听端口。各次输出目录在 ORCA_CHAT_SCRATCH_DIR 下并打印到控制台。

```powershell
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_TARGET_DIR=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'cargo-target'
$env:TEMP=Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'C02'
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$env:TMP=$env:TEMP
node --import tsx tests/v37/C02/verify.ts
pnpm --filter @kaiwu/workbench typecheck
node --import tsx tests/v37/C02/replay.mjs
node tests/v37/C02/compare.mjs
```

10 项场景断言覆盖旋转缩放反算、业务绑定、重复父子移动、非有限值、祖先和后代锁、跨板与奇异矩阵。1 条连续浏览器回放基于 R01 样例改为 C01 绑定格式，主板 200 个中文层，副板 1 层，成员表故意逆序。内存回调和占位摘要仅存在于 tests。平移、框选、分组、吸附、锁定、撤销、升层、缩放、切板移动、跨板撤销、连续撤销、拒写、Escape、长拖动、落盘重开均在同一次运行。12 次回调含 1 次故意拒绝，11 次接受均重新通过 v37.decode。完整 12 份快照生成于 C02-YVfzq9/snapshots.json，可由脚本重新生成。

[初始修订 7](before.png) 与 [切回主板修订 13](after.png) 显示前两层成组后移至底行，组矩阵为 [1,0,0,1,0,632]，层序为 2。360、390、1024、1440、1920 宽检查画板尺寸和整页横溢，手机打开图层抽屉，平板切换侧栏。

[机器、原始帧间隔、请求、动作和重开耗时](report.json) 记录 30 秒长拖动 5476 次移动，采样到 2414 次变换值变化（含首次读取），松手前 0 次提交、松手后 1 次。7356 个 rAF 间隔 P95 为 4.2 ms，不代表每帧都实际重绘。10 次本地 JSON 读取、解码和重新挂载到可见的中位数 89.8 ms。11 次页面请求均被本地拦截。[I10 对照](compare.json) 在同一 1280×720 视口用 200 个中文矩形裁剪样本比较 SVG 单层更新与 Canvas 2D 全量绘制，预热 10 帧后各取 120 帧，两者 rAF 间隔 P95 均为 4.2 ms。保留 SVG 便于层级命中。

未验证正式 App、R02/R03 持久化与授权、真实载荷和字体、复杂蒙版、参考机性能、重复离线成品导出和人工视觉签收。无付费、上传或生产信任根操作。
