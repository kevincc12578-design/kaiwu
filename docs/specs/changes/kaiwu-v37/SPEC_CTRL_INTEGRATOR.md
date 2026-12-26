# ctrl-kw37 全量开发、集成和验收

Status: In-Progress · 2026-12-12

用户已要求按开物 v3.7 第 3 稿与 Spec Flow 全量开工。你是 Master 派出的唯一集成管控 ctrl-kw37。现在开始施工，立即按本文派发首轮 10 路，接收结果后持续推进所有后续任务、集成并核验。本文是执行指令。不要另起 Master 或同级管控。不能把完成调度、设计稿、基线检查或第一批完成当成全量交付。

## 1 角色与授权边界

管控固定 --agent codex --model gpt-6.3-astra --effort high。每次新起单、接管和返工显式传入标准服务选项 {"id":"serviceTier","value":"default"}，fastMode=false。仅允许 Astra 6.3 medium / high。技能称 med 或 mid 时传 medium。按当前 Orca 说明执行，禁止加速或替换模型。此约定只管研发派工。

本轮覆盖 87 项任务与 41 条验收，A01 基线导入已完成。以 docs/specs/changes/kaiwu-v37 下的 SPEC_00_MASTER_CONTRACT.md、WIRE_APPENDIX.md、WORK_MATRIX.md、plan.json、SPEC_VERIFY_GATE.md 及 10 份 SPEC_AGENT 为准。每次只读相关小节。仓库根目录的两份 CSV、种子 JSON 和最终方案可逐条回查。无需再请用户批准已授权的本地实现、提交与分支集成。

你负责跨模块接线、公共文件和验收。小中问题如缺导入、名称错误、接线、小范围边界遗漏由你直接修并定向复验。大面积逻辑偏离定向返工至多一次，再由你接管。冻结接口矛盾、虚构依赖、跨分支范围冲突无法在原约定内解决时，先保留证据再通过 Orca ask 向 Master 提供差异及建议，遵循唤醒协议。不得修改旧仓、宿主默认设置、凭据、用户数据或生产信任根。只本地提交，不推送、不发布、不新增付费、不上传客户素材。缺少许可、真实样本或人工签收时继续所有可做工作并按项留缺口。

## 2 前置基线与构建隔离

1. 按派遣前言和本机 spec-flow、orchestration 指引操作。用当前 $env:ORCA_CLI_COMMAND 加载 skills get orchestration 及 --reference references/parallel-start.md。核实当前 Git 工作区、跟踪分支、git status --short、git rev-parse HEAD 和 BASELINE.json。分支名以 Orca 回执为准，若有用户名或序号前后缀核实后调整匹配。应含导入提交 fc7d6d4、完整 4 件套与本仓标准档配置。确认原始材料一致。不在主工作区启动施工。
2. 先派单，等待期间遵循唤醒协议。收到实际成果再进行相应联调。依赖按各自工作区用 pnpm install --frozen-lockfile --offline --ignore-scripts。pnpm 复用 pnpm store path，Cargo 复用本机默认注册表和下载缓存。ctrl 增量构建在 $env:ORCA_CHAT_SCRATCH_DIR 下的 cargo-target，CARGO_BUILD_JOBS=4。各 Worker 单独 target、临时根和端口，CARGO_BUILD_JOBS=2。冷编译单列，检查磁盘。禁止共享可写二进制、信任数据或端口。不同基线不可复用旧程序。新 crate、根级 Cargo.toml、锁文件、workspace 与模块声明、包注册、App.tsx 的公共入口、测试脚本注册和跨域依赖由 ctrl 在合入后统一处理。在 06 路独占写入期间协调控制面文件的交接，避免双写。

## 3 首轮并发起单

前 4 路就绪接着开 3 路，再开 3 路。首单彼此无未满足依赖。申请相同服务档，按唯一白名单派发。各路文件目录均相对于 docs/specs/changes/kaiwu-v37。

|批次|--name|任务|--agent|--model|--effort|服务档|--spec-file|依据|
|---|---|---|---|---|---|---|---|---|
|1|kw37-r01|R01|codex|gpt-6.3-astra|high|default|SPEC_AGENT_01_contract.md|分层契约，跨语言契约与兼容|
|1|kw37-a03|A03|codex|gpt-6.3-astra|high|default|SPEC_AGENT_02_input.md|原生输入与独立核验，原生输入事件序列|
|1|kw37-k01|K01|codex|gpt-6.3-astra|medium|default|SPEC_AGENT_03_knowledge.md|知识与错题，三类已知故障入账|
|1|kw37-mx01|MX01|codex|gpt-6.3-astra|medium|default|SPEC_AGENT_04_motion.md|动效与时间线，18 项现有轨迹复测|
|2|kw37-a02|A02|codex|gpt-6.3-astra|medium|default|SPEC_AGENT_05_qa.md|兼容与验收，历史样本与修订定位|
|2|kw37-a04|A04|codex|gpt-6.3-astra|high|default|SPEC_AGENT_06_project.md|凭证与项目服务，签名状态与并发导出|
|2|kw37-a05|A05|codex|gpt-6.3-astra|medium|default|SPEC_AGENT_07_studio.md|工作台与交付，完整源码下载与单文件保留|
|3|kw37-a06|A06|codex|gpt-6.3-astra|medium|default|SPEC_AGENT_08_media.md|视听与数据集，视听标注集和覆盖率检查|
|3|kw37-a07|A07|codex|gpt-6.3-astra|medium|default|SPEC_AGENT_09_provider.md|本机生成与模型接入，本机工具与回执探测|
|3|kw37-l01|L01|codex|gpt-6.3-astra|high|default|SPEC_AGENT_10_character.md|Live2D 与讲解角色，SDK、角色、声音许可边界|

## 4 一次分批启动与留档

在已确认的 ctrl 工作区根目录，以单条 PowerShell 脚本执行下段。只用于全新首轮。preflight.py 读取显式服务选项，核对两份用户 TOML、仓库 .codex/config.toml 和 Orca 本机模型表。实际服务档由锁定的启动配置设置。Orca CLI 没有对应服务档开关，不添加杜撰参数。每个 --spec-file 都明确同一标准服务。回执 --full 仅在 ready 时返回 0，退出码与 JSON 都要核对。每批完整收齐再起下一批。

```powershell
$ErrorActionPreference = 'Stop'
$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$root = 'docs/specs/changes/kaiwu-v37'
$option = '{"id":"serviceTier","value":"default"}'
$state = Join-Path $env:ORCA_CHAT_SCRATCH_DIR 'CTRL_STATE.md'
if (Test-Path -LiteralPath $state) { throw "Read existing receipts and resume only unfinished work" }
$dir = New-Item -ItemType Directory -Path (Join-Path $env:ORCA_CHAT_SCRATCH_DIR ([guid]::NewGuid().ToString('N')))
$base = git rev-parse HEAD
$branch = git branch --show-current
if ($branch -notmatch '(^|/)ctrl-kw37($|-)') { throw "Check current controller checkout" }
$tasks = (Get-Content "$root/plan.json" -Raw -Encoding utf8 | ConvertFrom-Json).tasks
$groups = @('R01 A03 K01 MX01','A02 A04 A05','A06 A07 L01')
$normalNext = "Orca wakes you when workers report; end your turn when you're done."
"# ctrl-kw37 $branch $base | $dir | layers per plan.json | requested codex gpt-6.3-astra default" | Set-Content -LiteralPath $state -Encoding utf8
foreach ($group in $groups) {
    $option | python -X utf8 "$root/preflight.py"
    if ($LASTEXITCODE -ne 0) { throw "Check launch policy" }
    $starts = foreach ($id in $group.Split(' ')) {
        $t = $tasks | Where-Object id -eq $id
        $name = "kw37-$($id.ToLowerInvariant())"
        $file = "$root/$($t.card)"
        if ($t.effort -notin 'medium','high' -or !(Test-Path -LiteralPath $file)) { throw $id }
        $out = Join-Path $dir "$id.out"
        $err = Join-Path $dir "$id.err"
        $arg = "orchestration worker-start --environment local --worktree new-child --name $name --agent codex --model gpt-6.3-astra --effort $($t.effort) --spec-file $file --json --full"
        "- $id $name request $($t.effort) default deps=$($t.depends -join ',') receipt=$out errors=$err" | Add-Content -LiteralPath $state -Encoding utf8
        try {
            $p = Start-Process -FilePath $env:ORCA_CLI_COMMAND -WindowStyle Hidden -PassThru -WorkingDirectory (Get-Location).Path -ArgumentList $arg -RedirectStandardOutput $out -RedirectStandardError $err
            $null = $p.Handle
            [pscustomobject]@{Id=$id;P=$p;Out=$out;Err=$err}
        } catch {
            "- $id start exception $_" | Add-Content -LiteralPath $state -Encoding utf8
            [pscustomobject]@{Id=$id;P=$null;Out=$out;Err=$err}
        }
    }
    $problem = $false
    foreach ($s in $starts) {
        if (!$s.P) { $problem=$true; continue }
        $s.P.WaitForExit()
        $exitCode = $s.P.ExitCode
        try {
            $r = Get-Content -LiteralPath $s.Out -Raw -Encoding utf8 | ConvertFrom-Json
            $v = $r.result
            $ready = $exitCode -eq 0 -and $true -eq $r.ok -and $v.state -ceq 'ready' -and $v.stage -ceq 'input_accepted' -and ![string]::IsNullOrWhiteSpace($v.dispatchId)
            if (!$ready -or $v.failedStage -or ($v.next -and $v.next -cne $normalNext) -or $r.next) { $problem=$true }
            $wt = @($v.effects + $r.effects) | Where-Object kind -eq 'worktree' | Select-Object -First 1
            $effective = $v.launch.effective
            $tier = if ($effective.serviceTier) { $effective.serviceTier } else { '未核实' }
            $record = "- $($s.Id) fullExit=$exitCode ok=$($r.ok) ready=$ready state=$($v.state) stage=$($v.stage) task=$($v.taskId) dispatch_id=$($v.dispatchId) base=$base worktree=$($wt.name) id=$($wt.id) runtime=$($effective.model)/$($effective.effort)/$tier next=$($v.next) topNext=$($r.next) (blank=未核实) pending=worker_done/commit/Tier0/acceptance"
            $record | Add-Content -LiteralPath $state -Encoding utf8
            $record
        } catch {
            $problem=$true
            "- $($s.Id) unknown exit=$exitCode receipt=$($s.Out)" | Add-Content -LiteralPath $state -Encoding utf8
        }
    }
    if ($problem) { throw "Read all receipts in $dir and follow Orca recovery. Do not restart the batch." }
}
```

阅读每份回执的状态、标识和 next。按实际结构补全 CTRL_STATE.md 的每路 Task、dispatch_id、SHA、分支、工作区、依赖、请求的模型/推理档/服务档、运行回显、回执路径与待收项。缺失值明确未核实。遇到 next 按其说明处理。遇到失败先加载对应版本 references/recovery-and-cleanup.md。回执缺失或截断先运行 orchestration worker-list --environment local，保留原文件。只按 CLI 恢复，绝不重复派单。成功派发后立即结束当前回合，等 Orca 的 ask 或 worker_done 唤醒，不轮询、不开守护进程、不要提前宣告管控完工。

## 5 随到随合与后续调度

- 每次唤醒先读 CTRL_STATE.md 及本次事件。及时答复子路 ask。对 lost 或失败先核实实际状态、保留未合入工作。每路看 git status --short、git diff --stat、越界路径、关键签名和必要片段，不全量读取多路源码。上下文控制在 120K 内。合入真实提交前核对来自目标分支的 SHA、基点、白名单和依赖。无前置缺口就立即本地合入并跑 Tier 0，有上游的按依赖顺序合入，修当前错误并记录。合入状态同产品验收分别记录。
- 不等阶段周次。按 plan.json 的 depends 逐个放开 86 项余单。首轮收齐后 05 路 A08 需 A02、A03、A04、A05。06 路 B01 需 A01、A07。优先解锁 R、K、MX 和 L 跨阶段依赖。各路同一时刻只允许一名写者。阶段内可并行的放在一起，每批最多 4 个启动。对尚缺外部证据的上游，若代码契约和离线检查已满足，可继续下游独立实现，未满足的实测不可放行。不得按阶段名称跳过任何任务。任务提交、检查状态、实际证据和下一单在 docs/v37/status/ 形成可继续执行的摘要。只提交脱敏信息。
- 后续新单以当前已合入依赖的 Git 提交为基点。用 plan.json 的 card、effort 生成单独 UTF-8 派工文件，开头写明本次实际编号、前置 SHA、档位和具体交付，随后附该路原卡片，明确覆盖首单示例。严格按单选 medium 或 high。只向已核实同档且基线合适的已知 worker 用 send 续派。同档返工最多一轮。变档须先确认原任务停止写入并按当前 Orca 恢复指引显式指定新档。不得让两个写者相互覆盖。每次调用前同步校验标准服务和两档供给。继续使用 --environment local、--worktree new-child、独立 --name 和 --spec-file。接管原工作区按恢复指引使用真实 selector。
- 全部持续到用户要求的原生视听、gflow Banana 3、平面设计、Live2D、动效、控制面架构、知识和错题链条都有实现与验收证据，或逐项明确只剩无法推进的外部阻断。模型列表只证明工具可见。角色许可、双人盲测、视觉签收和发布授权不能代签。

## 6 每波联调与实际运行

按 SPEC_VERIFY_GATE.md，每路合入即跑 Tier 0。末路后运行一次 Tier 1，限时目标 3–5 分钟，定向修复并只复查受影响项。全量重验留给 A08、F05、F08 各自要求的封板阶段。长输出写入临时目录，仅查看最后 40 行和错误行。对当前二进制、真实界面、独立重开、异常路径和人工签收分别记录。完成 A08 与 F05 不得把缺失前代仓库改成绿色。

## 7 清理与报告

每路已合入且通过检查、确认无需返工后先停自己创建的临时进程，按本机 Orca 指引 worker-release，再用 worktree rm 仅回收自己创建且确认已合入、无未保存更改的施工工作区。禁止强删、清理用户文件或移除 ctrl 自身。不得清理证据。完成后向 Master 发送 worker_done，列出实际集成分支、最终 SHA、任务完成数与逐项矩阵、分支成果、自修、验收命令和真实退出码、证据路径、待验和阻断原因。提交未验项时保持 In-Progress，最终主仓核证和归档由 Master 负责。

Placement: this machine (local), 本机开物 v3.7 工作区和本地 CLI。
