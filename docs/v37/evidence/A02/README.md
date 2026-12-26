# A02 独立检查与 V09 差异记录

基于 992ab12ad456adec6811ee5b4c3b31df81796a1f。历史 4/19 来自同机上级目录《开物v3.6全量审计_土豆姐版.spec.json》主门禁表，SHA-256 a22c4c4c1e12335b6d08e47e2f0b85883ecab219f5202dd595b730142f35cec7。原脚本受历史目录阻断，表内包括延迟报错的补跑。A02 只复测受影响的步骤，不报当前整套通过数。

|VG-RB|审计记录|本次检查及定位|
|---|---|---|
|01|失败，缺 v3.5|预检失败。v3.5 缺仓，v3.2 Scrolltide 文件也缺失。v3.3 HEAD 符合。31 个冻结 HTML 归一 LF 后匹配|
|02|通过，31 套语义与六反例|未复跑|
|03|通过，四套各改两处，两出口|未复跑|
|04|通过，31 套独立构建|只为 06、11、17 重建 React 工程，未复跑全项|
|05|Edith drift 超时|0 个按钮。edith-swarm-monitor/index.tsx:332,374 的基础按钮无 drift，详情 select 才有该选项|
|06|Quadrupole 摘要不符|网页、React 均不符|
|07|Kinetic compare 超时|0 个按钮。kinetic-loaders-gallery/index.tsx:142,532 按 layoutProp 呈现布局，tabs 区是展品|
|08|通过，补跑 MCP 68 组件、31 套|未复跑|
|09|失败，首先缺 Edith 报告|本工作区默认目录缺 31/31。隔离单项 Code XR 客户端超限|
|10|失败，五态 17 套完成、14 套缺失|未复跑截图。修正 Animation.pending 类型判断，保留 950 ms 截止时间，效果待验|
|11|Code XR 摘要不符|网页、React 均不符|
|12|Haven focus 超时|0 个按钮。haven-admin-workspace/index.tsx:570 由 layoutProp 更新|
|13|Refract focus 超时|0 个按钮。refract-crm-workspace/index.tsx:346 由 layoutProp 更新|
|14|Aurora matrix 超时|1 个隐藏按钮，位于 df-dialog。defined-aurora-stage/index.tsx:367 与 scripts/dual-export-probes.ts:84 的关窗顺序冲突|
|15|Atelier focus 超时|0 个按钮。atelier-os-workspace/index.tsx:702 用 select 切换|
|16|Kinetix focus 超时|0 个按钮。kinetix-compute-studio/index.tsx 的 switchLayout 由 layoutProp 驱动|
|17|Aether 摘要不符|网页、React 均不符|
|18|Scrolltide focus 超时|0 个按钮。scrolltide-tactile-studio/index.tsx:243 由 layoutProp 更新|
|19|UI Moments spotlight 超时|0 个按钮。ui-moments-matrix/index.tsx:665 由 layoutProp 更新|

组件路径相对 packages/registry/src/components。原审计中五态及性能两列均缺的 14 套为上表 9 个超时模板及 v34-linear-workspace、v34-screen-studio、v34-poolsuite-os、v34-axiom-hud、v34-data-charts-12。其余 17 套有历史记录，未移入当前工作区。

[实测明细](replay.jsonl) 前六行对应 witness.json 的 artifactHash 与 react.artifactHash，同当前构建比较。未重签，未判定差异的生成原因。后九行在离线网页按原 1440×900、SwiftShader、8 秒上限实点目标，Edith 先停流，其余执行原 prepareFlip。仅重放目标步骤，未执行完整路由序列、双轨回放或人工视觉签收。05 用 button[data-filter="drift"]，其余用 button[data-layout-choice="表中值"]。后续需由控件与共享探针维护者对齐可达入口及状态验证，不能用强制点击或注入状态绕过。

[Code XR 三轮原始采样](code-xr-dual-bench.json) 使用 Chromium 156.0.8078.4。按原逻辑合并各轮帧间隔取 P95。客户端 140 帧中 8 帧超过 40 ms，各轮 3、1、4 帧，P95 49.9 ms，复现历史 50 / 49.87 ms 超限。预渲染 152 帧中 4 帧超限，P95 33.4 ms。旧网页没有 FLIP 采样。未做 GPU 归因，单项目报告不能满足同批 31 套要求。

## 执行与复跑

在仓根运行。依赖离线安装 pnpm install --frozen-lockfile --offline --ignore-scripts 成功，未改锁。先写前五例，原入口忽略 missing35，缺少校验函数，5/5 红，退出 1。修订后加两例，7/7 绿，退出 0。下列命令依次退出 0、0、1、1、1。最后一行复跑时将报告目录改为新空目录以保留此份证据。

```powershell
pnpm exec vitest run tests/v37/A02 --passWithNoTests=false
pnpm exec tsc --noEmit --module ESNext --moduleResolution Bundler --target ES2022 --skipLibCheck --jsx react-jsx --strict --noUncheckedIndexedAccess --resolveJsonModule tests/v37/A02/legacy.test.ts tests/v37/A02/replay.ts tests/verify_v36_rebirth_gate.ts scripts/benchmark-dual-export.ts
pnpm exec tsx tests/verify_v36_rebirth_gate.ts --preflight
pnpm exec tsx tests/v37/A02/replay.ts
pnpm exec tsx scripts/benchmark-dual-export.ts --project v34-code-xr --report-dir docs/v37/evidence/A02
```

KAIWU_V35_ROOT 指向 bfc3736d81f9789cb39a87677e463c75b5a38828 的真实仓根，原门禁仍要求唯一未跟踪项 docs/KAIWU_V36_KICKOFF.md。当前仓、v3.6 和 v3.3 的 git cat-file -t 均找不到该提交。KAIWU_V33_ROOT 固定校验 2557835e013e898bf61414165bb83e0811e214d7。KAIWU_SCROLLTIDE_FILE 指向 SHA-256 为 18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4 的原件。未设置时保留原路径。无权、缺失或错误修订均阻断，禁止补造。

预检只查历史、冻结 HTML 和报告存在性。完整门禁仍用 checkBenchmark 复核版本、构建摘要、采样、预算与批次。管控在 A08 授权的隔离工作区备齐历史资料和隔离信任根后，依次运行 pnpm bench:dual、上述预检、pnpm verify:gate 并分别保留退出码。A02 未做全量回归、62 项重开、原生 21 项回放或旧二进制来源核验。
