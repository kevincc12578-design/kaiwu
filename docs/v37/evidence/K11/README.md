# K11 · KB06 / KB07 定向复验

基点 `a523e443c68c2b39fb250f351cef93fcac1377b3`。仅隔离合成演练，K10 的 42 条测试记录模拟独立留出组，报表 real 分组也属于夹具。没有真实人员签批、客户盲测、线上流量或实际 30 天随访，不能据此判定业务改善。没有派单、扣费或发布。

仓根运行，使用独占 D 盘目录、本机 Chrome、FFmpeg 和离线依赖。工作台实测需在夹具授权有效期内。首次反例在撤回前调用不存在的 Service::knowledge_metrics，Rust E0599。以下构建和复验均退出 0，另对 Notebook.tsx 入口执行严格 tsc --noEmit 退出 0。

```powershell
$base='D:\kw37-build\a523e443-K11-a7b652f0'
$env:TEMP=$env:TMP="$base\tmp"
$env:npm_config_cache="$base\npm"
New-Item -ItemType Directory -Force $env:TEMP
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm --filter @kaiwu/workbench build
python -B tests/v37/K11/run.py $base --ui
```

- Rust 两项通过。复用 R06 隔离副本中的 K10 准备流程，检查权限撤销、过期、跨项目、改写回执后重算校验和、重复样本、缺项、29 天和 30 天边界、误拦、重试、停用、冷重开和恢复授权。
- [对照报表及审查样本](report.json) 与 [Chrome 工作台](metrics.png) 一致。基线到对照版，复发 1/1 → 0/1，前三项召回 1/2 → 2/2，采用 1/2 → 1/2，误拦 0/21 → 0/21。合成分组 0/0 显示待测。工作台从创作工程读取 kbwire-poster，进入错题本的知识效果统计。旧修订、跨项目和伪造签批字段分别被拒绝。无生成请求，计费台账字节未变。
- [回退回执](receipt.json) 对应七次 migrate / recover 调用。K10 撤回单 #2，epoch 4，在途前提 1 项阻断，提示 1 项留档，三个项目固定摘要未改。执行 F07 回退后 29 个文件与源和备份逐一相同，R06 前后索引摘要相同，alpha 的一笔未知费用仍待核。另一个旧工程 v34-defined-aurora 的 r7/v1、r8/v2 均可追溯。未自动切换旧工程固定版本。原始输出在 `D:\kw37-build\a523e443-K11-a7b652f0\k11-8itq42z9`。

## K12 接口

工作台 POST 既有 studio commands，正文 `{"projectId":"kbwire-poster","knowledge":{"metrics":{"baseRev":2}}}`，调用 `Service::knowledge_metrics`。仅工作台读取，要求当前 QueryKnowledge、knowledge.history、knowledge.metrics、有效修订授权、K10 roster 和精确签批许可。私有控制面独立核验后通过 `releases::metrics::version_grant(发布回执, 可选撤回回执)` 绑定可见版本，停用时替换旧许可。接口不授予权限。

可选观察包放在私有 `projects-v37/knowledge-v1/metrics-<发布binding>.json`。格式见 tests/v37/K11/cases.rs 的 sample。独立复核者核对同一项目、基线和对照摘要、样本及观察窗口后，由可信策略安装方提供精确字节的 cohort_grant，更新时撤掉旧许可。按标有适用项的任务统计召回，以其中已展示的任务为采用分母，明确采用为分子。缺项保留已知计数且不显示百分比。没有观察包时仅复算 K10 误拦。

归档核对使用独立现行授权根上的 `Service::check_metric_recovery(actor, project, rev, backup, index, bytes)`。用新运行 kaiwu-recover 的回执散列与 index.json 原字节，另需 archive_grant 和上述现行权限。恢复索引不授予权限。真实身份、样本来源及人工视觉验收留给独立人员复核。