# C06 制作证据侧栏

V03 仍为 UNKNOWN。已验证本机合成数据、真实解码、界面和回调。管控接上项目服务后，需由授权业务人员重做三处来源、无权人员插话、审核与重开，保留操作录像、真实回执、修订差异及独立冲突标注。未上传、未付费、未做原生模型理解或人工视觉签收。

## 定向复验

基点 f5fd7e8c71ed3c9cfd1c470c881cf3e6cb1b733c。基点执行 `node --input-type=module -e "import './apps/workbench/src/v37/studio/evidence.ts'"` 退出 1，ERR_MODULE_NOT_FOUND。旧 GraphicStudio 仅接收静态 inspector，无法接收原片与修订定位。

在仓根使用 Node 24、Chrome、Python/PyAV、Rust 离线缓存、独立 ORCA_CHAT_SCRATCH_DIR。可用 `pnpm install --offline --frozen-lockfile --ignore-scripts` 安装。临时目录 C06-* 每次独立，浏览器拦截地址，无监听端口。cargo-target 在该 scratch 根下，2 个编译任务，首次单独编译 26.87 秒。

| 命令 | 结果 |
| --- | --- |
| `python tests/v37/C06/run.py` | 退出 0。B04 development_clips 1/1、领域断言组 1/1、Chrome 连续回放 1/1 |
| `pnpm --filter @kaiwu/workbench typecheck` | 退出 0 |

本次输出 C06-6zo8tgoc 下 case.json、confirmed.json 和 [open.png](open.png)。截图 SHA-256 为 624e75559b0790887c4d91f1b12a63cddf4361aadeb67ddc73e3d544404b4f7c。confirmed.json SHA-256 为 e6dcfd47f47fa971e2d21b5ad08c2432eb5efb2008632db43b4479c1f5198f1b。

- 仅用 tests/fixtures/media/manifest.json 的 A06-local-synthetic 开发集 conflict-02 与 voice-01。B04 探针调用 B02/B03，本次实际重读并验证摘要，沿用合成标注。两项冲突均显示。Chrome 对照原件分别 seek 到画面、原声、补充语音和展位改口前后，误差小于 1 ms。语义否定和未知人员是 B04 修改标注的反例，未宣称原片说出反例。
- 实际 App 挂载 GraphicStudio、空文字资源、原 inspector 和 motion。检查 360、390、1024、1440、1920 宽度。选层反查、跨画板定位、旧值、确认及驳回重开、来源与审核回查、授权拒绝、无候选、旧修订、篡改回执和等待新快照时禁重复提交均命中。
- 隔离测试宿主确认 event.date 时 screen、sound、date 关联 r7 的 05.25 和 r8 的 05.26，event.booth、product.model 不变。另一独立 r7 驳回 event.booth 后业务值不变。测试宿主只记录回调和业务值，不执行 C04 持久化。

## 管控接线

给 App 的 studio 传可选 `evidence: EvidenceHost`，声明在 apps/workbench/src/v37/studio/evidence.ts。保留 inspector、onSelection、text、motion，无新增依赖。一个宿主对应一批 B04 证据。original 是独立保留的原始请求 JSON，catalog 和 scope 由可信服务提供，scope 对应原修订并使用当前授权。切换批次或撤权需刷新宿主。每次以 B04 重算，当前修订需匹配工程的来源、发现、未决、资产与 pin。层使用 FieldBinding.euId 和 Layer.businessRefs 关联 Finding.id。

- `onLocate(target, destination)` 分 source、layer、old、revision。宿主按 source 的摘要、授权、region 和原片半开 spanUs 回放，旧值和修订交由历史视图。侧栏直接选层并触发原 onSelection。反向传 `focus: {sourceId}`（B04 观察 ID）或 `{decisionRef}`。
- `canReview(target)` 控制人审入口。`onReview(request: Review): Promise<void>` 交控制面复查授权、锁、基线、证据、目标字段和幂等性。briefHash 是 B04 结果的规范 SHA-256 十六进制。失败抛 Error(code)，成功回传更新的 doc 和本批 decisions（原请求附 revision、decisionRef），保留历史证据。驳回不采纳候选值。旧批其他未决字段需按新修订重新提案。
