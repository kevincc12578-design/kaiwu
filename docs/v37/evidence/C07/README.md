# C07 工程交接

基点 `5b6f247edbeb8779264aefcf6e6d80cb20ce2fbd`。初次执行 `node --import tsx --input-type=module -e "import {packGraphic,openGraphic} from './packages/graphic-engine/src/archive.ts'"` 退出 1，ERR_MODULE_NOT_FOUND。复验在本工作区设置独立 TEMP、TMP 后执行以下两条，均退出 0。

```powershell
pnpm --filter @kaiwu/workbench --filter @kaiwu/graphic-engine typecheck
node --import tsx tests/v37/C07/replay.mjs
```

回放依赖本机 Chrome、C03 同款本地字体、Python Pillow、NumPy、OpenCV 和 PyMuPDF。脚本打印临时输出根，本次为 `D:\kw37-build\5b6f247e-C07-67dfe461\tmp\C07-YAQP4G`。保留本目录两份合成工程、正常输出和 result.json，模糊及错误目标文件在输出根。未分发字体。

- Playwright 离线挂载实际 GraphicStudio、SvgObject 和 DeliveryButtons。另存、关闭浏览器进程、移动 ZIP、用空白宿主重开、改字、另存至 r8。Python zipfile 逐件核验，检查载荷、锁、来源、意见和原件。测试宿主本地推进修订，未接生产服务。
- 15 个引擎拒绝用例覆盖路径、删件、损坏、换包、权限、缺件、冲突和无效 JSON。另测按钮拒绝、未保存文字和外链图。三个场景各 3 格式，Pillow、XML、Chrome、MuPDF、OpenCV 核对尺寸、层、颜色及二维码。accepted 只表示数字样本扫码匹配 KW37-C07。实体打样、人工视觉签收和正式 C08 授权写入待验。

## 接线

从 `apps/workbench/src/v37/studio/delivery/index.tsx` 导入。无新运行依赖。

- `packGraphic(input, access) → Uint8Array`。input 含 C01 doc、payloads（Map，以摘要为键，C03/C05 的 JSON **值**，saveObject.json 先 JSON.parse）、assets（Map，以 SHA-256 为键，值为原件 Uint8Array）、可选 extension（业务自行版本化 JSON，放允许交接的意见、保护区、修订历史等，禁止放凭据）。组结构在 Layer 中。只传本项目获准携带的数据。全量工程需所有原件。标准 ZIP STORE 子集，上限 128 MiB、16384 项，不接受第三方重打包或旧格式覆盖。
- `inspectGraphic(bytes)` 提供不可信定位提示。`openGraphic(bytes, access) → GraphicInput` 返回候选。access 含目标端独立 `scope:v37.Scope`（含 EU、项目、修订和授权函数）与 `fonts:TextFont[]`，可传独立存档摘要 expectedSha256。新修订另存时不沿用旧包摘要。按 C03 installTextFont 装载许可字体。MissingDependencies.missing 给出补齐清单，其他异常保留原工程。包内摘要只校验完整性。
- `exportGraphic(svg,input,boardId,'png'|'jpg'|'svg',access) → Promise<Blob>` 针对 kw37-board 的 C03/C05 元素。文字按层透明栅格化，源稿可编辑。SVG 保留分组、矢量形状及内嵌位图。服务核准后用 `downloadGraphic(blob,name)`。
- 挂 `<DeliveryButtons current={{input,access,boardId,canvas}} resolveAccess={resolveAccess} onOpen={onOpen} authorize={authorize}/>`，空工程省略 current。canvas 返回当前 SVG。resolveAccess(hint) 只从目标机取授权。onOpen(candidate,sha256) 须在宿主验证业务扩展、可信修订、写入权限和冲突后原子接纳，失败抛错。authorize({identity,boardId,format,sha256,blob}) 须复核服务许可、修订、范围及成品，只有 true 触发下载。浏览器下载不覆盖服务状态，也不代表签收。
