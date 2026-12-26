# BATCHAPP · 本机品牌与批次

基点 `4c8c911db88a65dd01dd43ec2a5b8808c7d7e425`。基线查找 `studio_batch|BatchWorkspace` 在 main.rs、project.rs 和 StudioOpen.tsx 均无命中。只在隔离副本应用 `git apply tests/v37/BATCHAPP/wire.patch`。合入方需注册同一补丁，复用工作台持有的 Ledger。无新增依赖。

入口为创作工程 → 打开工程 → 品牌与批次。组件 `BatchWorkspace({api,projectId,baseRev})` 调用受保护的项目 commands，包体 `{projectId,batch:{baseRev,op}}`。服务 `studio_batch::handle(&Service,Actor,&str,&Value,&mut Ledger)`。导入本机 PNG 后，TSV 的 photoId、qrId 可用文件名或素材编号。一次性终端码对应预览摘要。按原工程修订及批次编号重开，补行需再次预览核准。项目修订推进后旧批次拒绝执行和重开，请提前下载。品牌版本首次随批次核准保存，项目级迁移另需 B06 已采用标志和独立核准。

## 隔离复验

使用 D 盘专属 TEMP、TMP、CARGO_TARGET_DIR 和 CARGO_BUILD_JOBS=2。在已注册的隔离副本执行以下命令，均退出 0。基线冷编译 125 秒。

```powershell
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu batch::
cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli
node tests/v37/BATCHAPP/trial.mjs
```

- Rust 5/5，新增 2 项加 E05 原有 3 项。覆盖 MCP、许可、过期、旧修订、核准后改型号、重复执行、改日期冲突、损坏、未知扣费不重发。合成 B01 输入经 B06 真正采用，调用 E02 首次绑定、升级和撤回至 v1，验证主色、锁定商标、展位与产品字节。
- Chrome 驱动正式构建和 Rust 服务，3 个进程、临时端口，迁移数据目录。错误码 DENIED，6 → 重开 6 → 57 → 补第 6 行 3 项 → 重开 60。57 项含摘要的完整记录一致。下载第 6 行方版并解码，型号 M4，参数 47mm，SVG SHA-256 为 `ba4a7f22183da6377bf738043415d20b441a31f3ad9c2f19474f067d087c7a75`。普通本机图片申请工程品牌绑定收到 NEED_EVIDENCE。
- 原始记录在 `D:\kw37-build\4c8c911d-BATCHAPP-51a4c251\tmp\batch-gAuR2S`，含 proof.json、各阶段清单、preview.png、result.png 和 product.svg。仅使用合成图形、占位二维码、自动读取的隔离终端码。未测真实外部账号、商用许可、人工视觉签收或真实 B06 业务目录的浏览器迁移。没有外发或付费。
