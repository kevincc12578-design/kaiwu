# C03 中文文字工具 · GD02 横排

基点 ee7fbe767da4749d2d7e679b51a97f20a1297a27。仅验证组件、引擎与隔离文件回放。未修改 StudioOpen、App、包注册、锁文件、Rust 服务或旧版字体目录。

## 接线

使用已注册的 `@kaiwu/graphic-engine` 根导出。按项目授权获取单个静态 TrueType 文件和可信 SHA-256，独立校验字体许可。浏览器端示例见 tests/v37/C03/mount.tsx。

```ts
const face = await installTextFont(bytes, label, licenseRef, expectedSha256);
const payload = layoutText(source, face.font);
const ref = textRef(payload);
const text = {fonts:[face.font], payloads:new Map([[ref,payload]])};
```

- 在 `App` 的 `studio` 参数中追加上述 `text` 对象。一个摘要对应当前授权下唯一字体，payloads 覆盖所有文字层的 payloadRef。切换快照时替换集合。无 text 参数保留 C02 外部绘制。离开项目且不再渲染时调用 `face.dispose()`。
- `TextSource` 包含原文、fontHash、字号 size、行高 lineHeight、字距 tracking、框宽高 width/height、align、color，长度使用图层本地坐标。上限 10000 UTF-16 单元。字形偏移为原文 UTF-16 左闭右开区间。保存字体文件摘要、head 版本原值、许可引用、基线、位置、字形编号和诊断。超长型号拆行提示。整层换字体需用户选择。缺字或无法逐字形表达的组合显式画框。
- `onCommit(change: SceneChange)` 收到内部 `operation={type:'text',id,payload}` 和原修订 candidate，仅目标层 payloadRef 改为 canonical JSON 的小写 SHA-256。ctrl 应在现有服务中重新鉴权、检查基修订与锁、校验进件和目标引用、保存内容与修订、保留撤销所需旧值。拒绝或待批时 reject，成功后发布新 doc 和 payloads 并返回快照。撤销走 C02 undo，恢复旧引用并新增修订。草稿按项目、层及原摘要保存在组件内，关闭工程或目标引用变化会丢弃未保存输入。
- `readTextFont(bytes,label,licenseRef,expectedSha256)` 供无 DOM 重算。`reopenText(raw,ref,fonts)` 复算并逐项比对，拒绝换字体、改许可或改几何。浏览器 `SvgText` 和 `paintText(ctx,payload,font)` 读取同一排版。接入导出时只向渲染器传已复核的值。画板变换、锁区、出稿策略仍由上层处理。
- 使用 TrueType cmap 4/12、hmtx、glyf 和 Intl.Segmenter。未引入新依赖。未接入 v3.6 分片 WOFF2、可变字体、集合字体、复杂文字塑形或竖排。GD02 的 D05 标点禁则与竖排、C07 正式导出仍待测。测试字体来自本机，不随仓库分发。

## 复验

基点红灯，执行 `node --input-type=module -e "import {layoutText} from './packages/graphic-engine/src/text.ts'; console.log(layoutText)"` 退出 1，ERR_MODULE_NOT_FOUND。离线安装使用 pnpm install --offline --frozen-lockfile --ignore-scripts。复验在仓根执行，使用 Node 24、本机 Chrome、Windows Fonts 下 simhei.ttf 与 arial.ttf、Python Pillow 和 fontTools，需设置独立 ORCA_CHAT_SCRATCH_DIR。

| 命令 | 结果 |
| --- | --- |
| `node --import tsx --test tests/v37/C03/layout.test.mjs` | 退出 0，6/6 |
| `node --import tsx tests/v37/C03/replay.mjs` | 退出 0，1 条浏览器回放含独立 PNG 解码 |
| `pnpm --filter @kaiwu/graphic-engine --filter @kaiwu/workbench typecheck` | 退出 0，两个包 |
| `pnpm exec tsx tests/v37/C02/verify.ts` | 退出 0，10 项相邻检查 |

回放由 Vite 临时构建真实 App studio 入口，Chrome 请求在页面内拦截，无监听端口。回执由测试适配器实现，快照写入隔离目录 saved.json，重新打开浏览器上下文读取磁盘，使用 C01 decode 与重新排版核验。拒绝一次后保持原修订 7，保存 8，撤销 9，保存 10，重开组合输入再保存 11。未连正式项目服务。输入使用 Chrome CDP imeSetComposition 与 insertText。report.json 保存 isTrusted 原值，compositionend 为 false，未操作 Windows 输入法候选窗。五档宽度检查输入框可见与整页无横向溢出。无人工视觉签收。

- [工作台](studio.png) 和 [缺字提示](missing.png) 对应 tests/v37/C03/samples.mjs。切到 Arial 出现缺字与替换建议，另测缩短框高、切层保留草稿、撤销组合输入、缺字体重开阻止回退。
- [排版数据](layout.json) 与 [事件和差异](report.json) 记录四行样本。fontTools 独立核对 61 个字形编号、横向位置和宽度。Pillow 解码 496 × 320 图像，初稿到修改有 20653 个像素变化，撤销回初稿和重开回保存稿均为 0。
- 最初直接截取选中层混入选框，SVG 与 Canvas 差 13624 像素。改用取消选中后的图像，在相同白底比较 [SVG 截图](saved.png) 与 [不透明 Canvas](canvas.png) 差 0 像素。[启用 alpha 的 Canvas](alpha.png) 即使填白仍差 11996 像素，墨迹外接框相同，保留此差异，不能推断透明输出一致。
