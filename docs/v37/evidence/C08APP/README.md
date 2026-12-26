# C08APP 本机展会稿

施工基点 71778a77。正式入口已在 7dd9479 接入 D07 项目服务，796e572 接错题本，f6534e1 接工程包、三种交付与独立读回。

## 正式工作台联调记录 · f6534e1

下方施工分支的补丁仅用于追溯。当前分支已登记入口，不再执行 git apply。使用本次构建的工作台和 CLI，在仓根执行以下命令。先设置独立的 CARGO_TARGET_DIR，复用本机锁定依赖。

~~~powershell
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli -p kaiwu-verifier --bins
node tests/v37/C08APP/handoff.mjs
~~~

四条均退出 0。最后一条首行输出本次独立目录。令 `$h` 为此目录，执行 `node scripts/v37/open-c08.mjs --root $h --data "$h/transferred"`，在浏览器点「读取快照」，或打开 delivery 下同项目当前修订的工程包。选择其他空数据目录可新建工程。Windows 试用副本的 Open-Kaiwu.cmd 已用 --check 读回 poster-test r9，退出 0。保留本机仓库、工作台构建及 Node。终端显示限时核准码，勿复制到证据。

真实 Chrome 在回环地址打开正式入口。用自制 PNG、人工输入的标题与日期意见建稿，登记未确认失败，拒绝篡改来源，重复暂存复用原票。编辑、核对三个锁层、冲突、截断提交、停进程和迁移后撤销。r7 驳回标题，登记并查到两条关联事件，打开历史修订。确认检查从 r7 失败到 r8 通过，未关单。r8 实际下载工程和三种图像。再次停进程并移动目录，使用 transfer.zip 重开后修改标题到 r9，重新下载工程与 PNG。r8 和 r9 PNG 经 Pillow 比较，差异矩形为 [57,198,480,264)，仅在标题区，商标、产品、展位各自矩形无差异。

[独立读回](outputs.json)记录 R04 读取器、输入与输出摘要。四件图像各由独立进程解码，退出 0，均为 1080 × 600。记录中的 r8 压缩包已移至 transfer.zip，当前工作副本为 r9，不能直接覆盖为旧修订。工程包包含可编辑业务值、原图和意见，打开时与本机授权工程逐字节比对。随工作区移交才有相应历史，单独的 ZIP 不授予访问权。基础 SVG 的文字按层栅格化，修改请打开工程。

当前入口限固定横版及 1 MB 静态 PNG。仅测试本机进程和浏览器禁止访问非回环网络，模型调用为零。未完成独立设备断网、不同设计师接手、真实客户权益、自动结案或视觉签收。以下为早期施工分支记录。

## 本机启动和复验

以下在已接线的仓根执行，依赖用 pnpm install --offline --frozen-lockfile --ignore-scripts。这里的临时根每次新建，换目录接手时复用完整 data，保持独立 trust，关闭旧进程再启动。

~~~powershell
$b = Join-Path 'D:\kw37-build' ('C08APP-' + [guid]::NewGuid())
New-Item -ItemType Directory "$b\tmp" | Out-Null
$env:TEMP = $env:TMP = "$b\tmp"
$env:CARGO_TARGET_DIR = "$b\cargo-target"
$env:CARGO_BUILD_JOBS = 2
$env:KAIWU_REPO_ROOT = (Get-Location).Path
$env:KAIWU_TEMPLATES_ROOT = Join-Path $env:KAIWU_REPO_ROOT 'apps\workbench\templates\v34'
$env:KAIWU_DATA_DIR = "$b\data"
$env:KAIWU_TRUST_ROOT_DIR = "$b\trust"
$env:KAIWU_DAEMON_PORT = '0'
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
cargo test --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-project --lib poster_authority
cargo build --offline --locked --manifest-path rust/Cargo.toml -p kaiwu-cli
node tests/v37/C08APP/handoff.mjs
& "$env:CARGO_TARGET_DIR\debug\kaiwu.exe" workbench --control-port 0 --preview-port 0
~~~

打开终端 Control Server 地址，点「创作工程」或访问 /?studio=poster-test。输入编号后新建或读取快照。新建需一张本机授权静态 PNG（≤1 MB、≤800 万像素）、商标文字、展位、原始标题日期、两条人工意见及许可依据。首稿无确认。核对终端工程号、修订、摘要后，输入该行 5 分钟单次码，勿转发终端日志。访问期限为创建起 365 天，无自动续期。意见定位高亮对应层，改文字后逐项勾选确认并保存，可改装饰条颜色或在标题上方移动。改过的字段未重签则待确认。冲突时先复制草稿再重读，未完成批准可在重开后核对并撤回。撤销产生新修订。

## 接口

GET /api/v1/studio/projects/{id}/snapshot 读 GraphicProject。所有 POST 使用同路径前缀 /commands，带同源会话。仅工作台可发 `{projectId,authoring}`。外层 data 如下。

- `{type:"view",baseRev}` → `{projectId,baseRev,title,date,color,mark,booth,pngHex,pending}`。pending 为未完成摘要列表。服务端可从已授权 GraphicSnapshot.poster_png() 取得 PNG。product.hero 的 payload 是原图 SHA-256 的 ASCII 字节，文字及 accent 分别是 UTF-8 与 #rrggbb。板面几何见 Editor.tsx。原件保存在同一 R03 original 中。人工意见用 text 来源及 observed finding，确认另挂 confirmed 和 decisionRef。K05 可用 note.event.title / note.event.date / manual.product.hero 作证据引用。
- `{type:"preview",input}` → `{projectId,baseRev,epoch,payloadRef,ticket,staged:false,diff?}`。input 可为 `{type:"create",form:{title,date,mark,booth,titleNote,dateNote,license},pngHex,licensed:true}`、`{type:"edit",baseRev,change:{type:"revise",title,date,color,confirm:["event.title","event.date"]}}`（confirm 可空）、同体 change 换成 `{type:"undo"}`、`{type:"discard",baseRev}` 或 `{type:"scene",baseRev,sceneChange,payloadRef}`。场景需先按 D07 POST {projectId,sceneChange} 取 diff 与摘要，核准写集固定为 accent.matrix。
- `{type:"approve",input,ticket,code,confirmed:true}` 要求完全相同 input。建稿和撤回返回 `{projectId,revision}`，编辑返回 `{propose,commit}` 两个完整命令。场景先按 D07 将预演体加 payloadRef 再发一次，检查 staged=true。然后依次 POST 两个命令原体，核对 OK 和修订，再读 snapshot、view。审批票只在控制进程内存中存活，编辑记录由 R02/R03 单一事务库管理。

## 本次证据和限制

隔离副本 D:\kw37-build\71778a77-C08APP-08ae3af5\copy 叠加 D07 Rust 和上述补丁。基线真实浏览器等待「新建工程」5 秒超时，见同级构建根 red.log。冷构建 92 秒。以上 typecheck、build、Rust 1 测试和 Chrome 1 条端到端均退出 0。构建根 unit.log、ui.log、tmp\handoff-1TocG0 下的 moved、r2.png 和 r6.png 可复核。真实会话 + 临时端口，测试读取本次子进程输出的核准码，使用自制 PNG，阻止浏览器非回环网络。r1 待确认，r2 双确认改色，旧窗口冲突，r3 移动。截断下一次 COMMIT，退出 CLI 和浏览器，移动工程目录后新进程读回 r3，撤回悬挂批准，r4 撤销移动，r5 改日期取消确认，r6 撤销日期且不复用旧批准。各次三个锁层结构相同。另检无会话、错码、锁层解锁、MCP 拒绝、重试同号异体、生成拒绝，模型调用 0。390 宽只验侧栏与横向溢出。

这是固定横版首稿，C02 承载画板。人工输入未伪装成 C06 音视频，文字使用基础 SVG，未接 C03 字体排版。尚无其他设计师真人接手、真实客户许可与视觉签收、系统级断网、物理掉电、批量大图性能、C05/C07/K05 联调、原生视听或付费服务实测。共享补丁合入及最终 C08 验收留给管控。
