# 开物 v3.7 开发约定

沿用用户全局标准服务要求。仓库内的 Spec Flow 派发、重试及接管只选 `codex`、`gpt-6.3-astra`、`medium` 或 `high`。管控和验收固定 high。显式指定 `{"id":"serviceTier","value":"default"}`，保持 `service_tier = "default"`、`fast_mode = false`，不得开启加速或回退到其他模型。此限制约束研发代理。产品的生图接入仍通过本机 gflow。

本轮规格在 [docs/specs/changes/kaiwu-v37](docs/specs/changes/kaiwu-v37/SPEC_00_MASTER_CONTRACT.md)。以用户第 3 稿 87 项、41 条验收为完整范围。被派遣的 Worker 只实施收到的卡片，不递归启动管控。只向当前所属管控报告，不自行变更其他工作区、宿主配置、旧仓、信任根或已批准的作品。三方实测缺证时保留明确的待验记录，其他独立开发与验证继续。

用户数据和受许可资源留在授权范围内。自动测试使用隔离数据根、信任根和临时端口。不得提交密钥、客户原片或未获再分发许可的 SDK。提交只包含本人维护的代码、测试与必要证据。通过真实界面、独立解码及重开确认对应能力，保持工程验证和人工视觉签收的区别。
