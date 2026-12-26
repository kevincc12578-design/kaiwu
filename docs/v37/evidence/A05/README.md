# A05 源码交接验证

基线 992ab12。原始红灯为执行 `node --test tests/v37/A05/archive.test.mjs` 时首条用例单独运行，1 项失败，退出 1，断言 `assert.ok(ui.includes('kw37-export-source'))`。原实现仅从 activeExportFile 下载末段文件名。

在仓根用 Node 24.20、pnpm 12.23、Python 3.13 和 Chrome 复验。以下命令退出均为 0。

- `pnpm install --offline --frozen-lockfile --ignore-scripts` 从已有缓存安装。
- `pnpm --filter @kaiwu/workbench typecheck` 检查工作台。
- `node --test tests/v37/A05/archive.test.mjs` 通过 24 项。含中文及非 BMP 路径、CRLF 原文、路径碰撞、缺件、锁版本不匹配和旧版骨架标注。
- `node --import tsx tests/v37/A05/rebuild.mjs` 在新临时目录留证。传入输出目录可指定留证位置。本次使用 docs/v37/evidence/A05。
- `python tests/v37/A05/verify.py docs/v37/evidence/A05/source.zip` 独立复核 ZIP CRC、路径全集、字节和逐件 SHA-256。清单不自哈希。

[下载物](source.zip) SHA-256 为 `74cc3a2d029867f73ade9a4c497f9cc2af86ee46cdb3c4b919cf34003a999906`。TS 编译器读取 v34/flagship-veltrix-revenue/contract.json，返回的 29 件文件逐件比对一致。另含 pnpm-lock.yaml 和 kaiwu-source-manifest.json。原 artifactHash 仅指上游产物。锁数据取自仓库锁定的脚手架依赖闭包，更新时运行 `python tests/v37/A05/refresh.py`（PyYAML 6）。新增依赖需同步核对版本。

浏览器用隔离 props 挂载真实 InspectorAssumptionsTab，检查生产阻断、旧站提示、重复路径报错、组件文件包、单件下载和项目整包。权限值和组件样本为测试输入。Python 解压到仓外临时目录，冻结离线安装 78 包，执行 pnpm run typecheck 和 pnpm run build，Chrome 仅从解压目录 dist 加载，刷新后显示 Veltrix 仪表盘，见[截图](rebuild.png)。离线安装依赖本机缓存。

工作台现有导出回调和 DTO 无需变动。入口 kw37-export-source 调用 createSourceArchive(result, scope)，scope 为 registry、legacy-html 或 v36-dual。组件包需要宿主，旧站只交接契约骨架。未运行 Rust 控制端整站联调、第二台机器、31 模板全量回归或人工视觉签收。以上仅覆盖 V09 的 A05 子项。
