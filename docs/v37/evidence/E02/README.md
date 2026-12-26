# E02 · 品牌迁移私有端口

基点 `1a4ee978d3194d116708f7b9ad2d78a925ced3ba`。基线隔离副本用 `let _ = Service::preview_brand;` 编译探针报 E0599。仓根运行 `python -B -X utf8 tests/v37/E02/run.py`，隔离副本应用接线补丁，执行 `cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-project --test snapshots e02:: -- --nocapture --test-threads=1`。退出 0，3 通过，17 已过滤。副本增量编译 23.91 秒，执行 1.57 秒。原始记录在 `D:\kw37-build\1a4ee978-E02-d834a206\tmp\verify-z3746h7a\test.log`。

[命令与预览差异](trace.jsonl) 按测试顺序分为三个独立数据根。前四条为手工海报，修订 4 是中途的常规海报编辑，指定撤回保留标题和局部改色，篡改品牌后重算外层校验仍拒绝。第 5 条为拒绝测试的阳性对照，未授权、越权、变更内容、过期、原图损坏时状态文件逐字节不变。末四条为双画板 v1 → v2 → v3 → v1，重开后修订 11 与初始图层和载荷相同，4 条事件与 4 条出站记录，重试未重复提交。采用合成 PNG 和独立测试授权目录，没有外发、生成或计费路径。

## ctrl 接线

- 在基点执行 `git apply tests/v37/E02/wire.patch`。注册 kernel 算子、project → kernel 依赖和 `kaiwu_project::brand`，扩展 R03 历史校验、重试并复用事件发布。未直接修改共享文件。
- 仅由控制面实现 `BrandAuthority`。在 logo 回调将 B06 的 `Tray::list(scope)` 结果传入 `resolve_logo(scope, id, &versions, |key| ...)`，闭包使用 `Tray::read(scope, key)`，将 B06 错误映射为拒绝。permits 独立核对完整品牌、字体、用途和期限，approved 只查已认证人工决定所绑定的完整 COMMIT 和预览。回调在项目锁内执行，不能等人确认、重入或触发外部作业。
- `Service::preview_brand(actor, id, base, &change, authority)` 返回影响、例外和 payloadRef。首次 Install 用 E01 resolveBrand 的单条草稿和明确的主色图层 ID，Upgrade 沿用绑定，Restore 只传品牌 ID 和已安装版本号。经人工审核后 `install_brand(actor, command, &change, authority)` 持锁重算并一次发布，`brand_at(actor, id, revision)` 查询历史，不能当作使用许可。
- 每项目一条品牌链。自动写入限手工海报主色与 C05 路径填色。标志原引用、锁区和几何保留，字体变动标为复核，E01 字体名不能直接替代 C03 字体摘要。正式工作台、真实 B06 库与人工授权目录尚待接线，未作真实账号、锁区差异图或人工视觉签收。
