# A04 · 工作台双出口复验

基线为 992ab12ad456adec6811ee5b4c3b31df81796a1f。仅使用 v34-defined-aurora、临时数据目录、临时信任根与动态端口。历史凭证和模板均未改写。

## 重跑

在仓根使用已安装的 Chromium、Node、Rust 和锁定依赖。若依赖未安装且有本机缓存，执行 `pnpm install --offline --frozen-lockfile --ignore-scripts`（本次退出 0）。

```powershell
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli export -- --nocapture
```

结果见 [export.log](export.log)。退出 0，2 项新测试、2 项既有集成测试通过，9 项过滤。增量编译 6.14 秒，测试分别用时 29.58 秒及 1.83 秒。逐文件记录按相对路径、字节数、小写 SHA-256 排列。带 sha256 前缀的产物摘要沿用 v3.6 canonical 计算。

## 原始失败与对照

基线仅加 `export_untrusted_template_requires_recheck`，在全新信任根调用 Workbench 导出。输入为 `{"projectId":"v34-defined-aurora","target":"single-file-html"}`，第二个目标为 `react-source`。首个请求已被拒绝，错误缺少原因。原命令 `cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli export --bin kaiwu`，首次冷编译 59.48 秒，PowerShell 退出 1。原始摘录如下。

```text
test artifact::export_tests::export_untrusted_template_requires_recheck ... FAILED
thread 'artifact::export_tests::export_untrusted_template_requires_recheck' (35184) panicked at crates\kaiwu-cli\src\artifact.rs:491:46:
expected actionable recheck reason
test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.06s
```

[测试入口](../../../../tests/v37/A04/export.rs) 在同一修订的 HTML 尾部加入 `<!-- previous -->`，经 Chromium 观测、裁决、签名并确认具有生产许可。恢复当前字节后两出口均拒绝旧凭证。调用现有 WorkbenchBackend 的 verify_project，独立观察单文件和临时空目录中 Vite 构建出的 React 页面。销毁引擎后重开，核对复验缓存及两个 export_registry 响应。各自写入空目录，逐文件读回并复算摘要。再分别改动一个文件的字节及移除一个清单项，验证拒绝。篡改或移除 React 验证记录时拒绝源码下载，HTML 仍可导出。隔离工程测试性拒审后两个出口均无权导出。另测非默认字体及预渲染模式不能借用默认凭证。

## 接线与边界

- 原 POST /api/v1/projects/{id}/verify 的 HTML 字段保留。工作台双出口工程增加 reactVerification，成功含 sourceHash、distHash、witness、witnessVerifiedOffline，失败含 error 和 false。核验签名成功与 productionExport 许可分开判定。源码摘要覆盖有序路径及内容，React 凭证绑定源码、构建目录、HTML 摘要与观测摘要。历史 react.artifactHash 只标识旧构建目录。新记录在项目目录按 HTML 观测摘要派生文件名，原子创建且不覆盖旧记录。React 验证需本机 Node、Vite 及锁定依赖，无新增 Cargo 或 npm 依赖。
- 原 POST /api/v1/registry/export 保持 403 PRODUCTION_EXPORT_BLOCKED。error.details 含 target、code、reason。缺证为 NEED_EVIDENCE / MISSING_WITNESS，产物变化为 RECHECK_REQUIRED / ARTIFACT_CHANGED，失效为 RECHECK_REQUIRED / INVALID_WITNESS，权限不足为 DENIED / NOT_AUTHORIZED。另有 BUILD_FAILED 和 UNVERIFIED_VARIANT。默认生产单文件覆盖内联字体 CSR。组件、旧版 HTML 及 MCP 的原有非工作台导出路径保留。
- 未改共用路由或模块。由 ctrl 协调前端按 reactVerification 展示独立状态并按 error.message 和 details 引导重验。本单未验证 UI 按钮、浏览器下载、独立机器重建、人工视觉签收或 V09 全 31 套及回退。既有 HTTP 集成只覆盖工作台启动、预览和生产拒绝。双出口成功走真实后端接口、独立 Chromium 观测和文件读回。
