# KBWIRE 定向复验

基点 `1a4ee978d3194d116708f7b9ad2d78a925ced3ba`。仅在隔离副本应用 `git apply tests/v37/KBWIRE/ctrl.patch`，公共入口由 ctrl 合入。新增模块使用现有依赖。受保护的工作台 POST `/api/v1/studio/projects/{id}/commands` 调用 `studio_knowledge::handle(&Service, Actor, &str, &Value)`，请求形如

```json
{"projectId":"kbwire-demo","knowledge":{"baseRev":1,"eventId":"<当前事件>","requestId":"<唯一号>","operation":{"triage":"CONFLICT"}}}
```

操作可选 `{"triage":"KNOWLEDGE"}`、`"fix"`、`{"retest":"<fixRef>"}`、`"close"`、`{"reopen":"<新题归因事件>"}`、`"sample"`、`"card"` 或 `{"candidate":{"sequence":0,"epoch":1,"operation":{"TRIAL":{"eventId":"<归因事件>","mode":"PREMISE"}}}}`。提示用 HINT，撤回用下一次变更的 `{"WITHDRAW":"<归因事件>"}`。使用服务返回的实际序号、权限版本与修订。命令失败重试沿用原请求。

- 原反例为标题未确认后引用另一条获准的归因证据，列表原证据从 note.event.title 变成 null。修复后 `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --lib kbwire` 4/4，另用 `--test incidents` 1/1，均退出 0。覆盖两种旧错、失败复测、幂等、冲突、缺失 Journal、投影恢复、越权、同因重开及撤权。独立配置越界文字快照执行 K06 与两种 K07 试跑、撤回和重读，正式 pin 不变。普通 C08 禁止移动标题出界，界面未实测候选成功路径。
- 在隔离副本执行 `cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli`，`pnpm --filter @kaiwu/workbench typecheck`、`pnpm --filter @kaiwu/workbench build`、`node tests/v37/KBWIRE/workbench.mjs` 均退出 0。Chrome 使用临时项目、信任根、端口及自制色块。两种旧错复现后服务端正反例复测到 RESOLVED，刷新重读原修订成功。见 trace.json，未请求付费任务，阻断本地预览端口。原检查保留。工作台未确认与驳回不属于 K06 白名单，不能转为越界候选。
- 工作台无独立身份，关单返回 NEED_EVIDENCE。受信适配器须在 `Service::knowledge_with_reviewer` 验证独立真人对指定摘要的签名并返回本人 ID 与已授予 evidence 和 decision 的专用凭证引用。签核和复发正例只在隔离服务测试注入验证器。真人独立复测、签收和发布未验。
