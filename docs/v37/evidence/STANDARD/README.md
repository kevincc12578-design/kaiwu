# STANDARD 本机交接

基点 `1a4ee978d3194d116708f7b9ad2d78a925ced3ba` 没有标准手工稿分支，直接注册缺失模块报 E0583。仅在独立副本接入，公共文件由 ctrl 合入 `tests/v37/STANDARD/register.patch`。该补丁在基点通过 git apply --check。它在 snapshot.rs 分流标准手工稿的校验与受控提案，在 CLI 注册 studio_standard::handle(&Service, Actor, &str, &Value)，在“创作工程”内挂载 StandardStudio({api,close})。保留固定海报入口和格式。

受保护 POST /commands 传 `{projectId,standard:{type,...}}`。view 读当前授权，preview 和 approve 绑定同一份 save 或 svg 输入、工程和修订，终端码一次有效，download 复查当前 pin 及输出摘要。首稿授权一年，续稿沿用原到期日。R03 授权和 R02 提案、提交独立校验。中断于暂存后需重提相同稿件，不会替换已有待提交授权。

## 复验

已安装锁定依赖的独立副本，从仓根运行。TEMP、TMP 和 CARGO_TARGET_DIR 指向个人 D 盘临时目录，CARGO_BUILD_JOBS=2。脚本另建临时数据和信任根，端口为 0，Chrome 阻止外网。实测下列构建、测试均退出 0。

```powershell
git apply tests/v37/STANDARD/register.patch
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu studio_standard::tests
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
node tests/v37/STANDARD/run.mjs
```

- 1 项 Rust 测试拒绝 MCP、跨工程、未授权、混合信封和重复生成请求，未进入计费服务。
- 1 条真实工作台流程至 r12。自制 PNG、本机 simhei.ttf、核准改字改色、恢复、分层 SVG、停进程换目录重开、导入文字续改、锁定解锁、手工重绘、闭合路径、恢复、线性渐变和 IndexedDB 品牌草稿。错误码、审批后换值、重放、旧修订、缺许可、缺原件、损坏包和缺字体均未写入。
- 实物在 `D:\kw37-build\1a4ee978-STANDARD-06a78807\tmp\standard-q0zxmw`。renamed.zip 为 r5，reopen.png 为 r6，moved 是最终 r12 数据根。独立 Python 读回 r5 两画板七层、两段文字、原图字节，PNG/JPG/SVG 均 960×540，主色 #1358b3，SVG 三层。r10 包闭合曲线、r12 包渐变参数均在，重绘改变 256 像素，区外 3840 像素一致。

## 边界

重开要求本机存储当前修订匹配，ZIP 不转移授权或字体。新建 PNG 限 900 KB，含原件的请求约 2 MiB 上限。D04 蒙版和 D05 高级排版分别存扩展，不能混用。蒙版只另存工程包，高级效果从排版面板导出。品牌草稿按浏览器来源保存，未验证换端口迁移。未测断电恢复、D01、外部生成或真实计费、二维码和人工视觉签收。测试终端码由脚本读取真实进程输出。
