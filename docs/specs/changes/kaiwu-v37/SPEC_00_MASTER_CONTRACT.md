# 开物 v3.7 全量开发总契约

Status: In-Progress · Wave 0 · 2026-12-12 · Kaiwu v3.7 · 方案第 3 稿

## 1 目标、基线与边界

从用户的原片、语音与品牌资产开始，让设计师选择方案、可控地改图和改字、编辑动画、驱动真实角色、签收可交接成品。每次用到的知识可追溯，失败能登记、重放和复发重开。必须覆盖全量 A–F、R、K、MX、L 六阶段共 87 项，工程量估算 178 人周。按依赖持续推进，不等待估算周次。原稿、错题、审批与真实输出保留独立身份。

权威需求是本仓根目录的第 3 稿《开物v3.7完整开发方案_架构动效知识与错题本_土豆姐版.html》、配套 87 项任务与 41 条验收 CSV、知识与错题种子。用 [工作矩阵](WORK_MATRIX.md) 查归属，按 [接口附件](WIRE_APPENDIX.md) 对照 I01–I21。历史规划稿仅供回看。不得把原型导入为正式工作台、把样例假装成生产数据、把录音标签假装成模型结果。格致只作架构参考，不引用其私有数据或绑定其运行环境。

- v3.7 初始空提交 c425a2f，完整引入 v3.6 cc1f64831c23aa6ca833c73f4fb4b3166596bf5c，合入 fc7d6d45e75f98ed8085e458173d9992f7674ee7。树 dd259976bd31397ab58b67d9345afedce9e0a1fa，824 个文件。A01 证据见 BASELINE.json。旧仓只读，本仓本地 Git 交付。不得覆盖用户其他目录、默认工作台、已有凭证与原计划。
- 本机 Node 24.20.0、pnpm 12.23.0，锁定 React 19.3.1、Vite 6.4.6、TS 5.9.3、Vitest 3.2.7、playwright-core 1.65.1、Zod 3.25.76。Rust 2024，最低 1.85，本机 rustc/cargo 1.99.1。基线 8 crates。入口 pnpm workbench 为 Rust 控制端，pnpm workbench:ts 为兼容对照。不得借用旧仓忽略的 rust/bin。
- 保持老模板和序列化兼容。3.7 新格式显式分派，禁止将 3.6 的签名、摘要、data-eu-id、旧评测期望直接替换成新值。重验用独立信任根。现存验收未通过的项目不得直接归零。上线依能力独立判定，外部缺证不会取消任务。

## 2 单向依赖、入口与写入

沿用 apps/workbench/src/App.tsx:83、rust/crates/kaiwu-server/src/control.rs:44 的既有入口。Rust 控制面负责身份、权限、任务、修订与撤回顺序。工作台、Rust mcp_tools.rs:53 和 packages/mcp-server/src/server.ts:26 的同语义请求走同一项目服务。模型与预览不可持有写入或签收权。依赖方向为 UI/MCP → 控制面 → 项目服务 → 契约及公开领域端口。渲染器、素材适配器、知识和验证实现只依赖下层，禁止反向导入。跨层通过依赖注入和有版本的值交接。验证独立解码文件，不能信任生产者自报。

保留 /api/v1/projects、/api/v1/projects/{id}/patch、/verify、/assumptions 和 /api/v1/registry/export 行为。新增 /api/v1/studio/projects/{id}/snapshot 为只读 GET，/commands 为 POST。版本前缀与旧系统相同，studio 的 schema 单独校验。沿用现有来源、会话、CSRF、路径和预览隔离。未识别命令或字段拒绝。HTTP 与 MCP 共享错误码、幂等语义和政策。MCP 沿用 I09 的六个名字，先核对实际工具表，已有名字扩展参数，不重复注册。知识只读查询、错题登记、回放允许受控提案，人工审批能力不暴露给代理。

## 3 冻结数据结构

下列定义与附录构成跨分支最小契约。JSON UTF-8、camelCase，所有列出字段必填。? 表示可省略，省略与 null 不混用。未显式列出的默认值均无，集合允许空但禁止重复 ID。Id 是非空稳定字符串（最多 128 个 Unicode 标量，非路径），Hash 是小写 SHA-256 十六进制 64 位，Nat 为 0 至 2^53−1 安全整数，Time 为 UTC RFC3339。禁止 NaN/Infinity。Rev 为递增 Nat。归一化跨端摘要复用现有 canonical hash，原件字节摘要与文档摘要分开。带符号切线和偏移允许有限负数。Rust 拥有定义，生成 TS 绑定，用同一份正反夹具核对拒绝原因和摘要。旧 EUContractGraph 结构不重写。

```text
Identity {projectId:Id,revision:Rev,schemaVersion:"3.7.0",inputRoot:Hash}
Asset {id:Id,sha256:Hash,bytes:Nat,mime:string,sourceRef:Id,licenseRef:Id,scope:Id[],retentionUntil?:Time}
Source {id:Id,assetId:Id,track:"video"|"audio"|"image"|"text",spanUs?:[Nat,Nat],region?:[number,number,number,number],permissionRef:Id}
Finding {id:Id,target:Id,sourceIds:Id[],kind:"observed"|"inferred"|"conflict"|"confirmed",value:string|null,decisionRef?:Id}
Board {id:Id,width:number,height:number,unit:"px"|"mm",dpi:number,safe:[number,number,number,number],bleed:[number,number,number,number],layerIds:Id[]}
Layer {id:Id,euId:Id,boardId:Id,parentId:Id|null,order:Nat,kind:"group"|"text"|"path"|"bitmap"|"mask"|"character"|"spatial",matrix:[number,number,number,number,number,number],opacity:number,visible:boolean,locked:boolean,payloadRef:Hash,assetIds:Id[],businessRefs:Id[]}
Timeline {id:Id,durationUs:Nat,fps:{num:Nat,den:Nat},clock:"audio"|"monotonic"|"offline",tracks:Track[],markers:Marker[]}
Track {id:Id,target:Id,property:string,keys:Key[],channel:Id,interpolation:"step"|"linear"|"cubic"|"spring"|"smoothstep",onReduce:"still"|"hide"|"essential",priority:Nat}
Key {t:Nat,v:number,in?:[number,number],out?:[number,number]}
Marker {id:Id,atUs:Nat,source:"manual"|"audio"|"video",sourceRef?:Id}
Project {identity:Identity,branch:"GRAPHIC_DESIGN",euRoot:Id,assets:Asset[],sources:Source[],findings:Finding[],boards:Board[],layers:Layer[],timelines:Timeline[],pinHash:Hash,unresolved:Id[]}
```

坐标以画板左上角为原点，x 向右、y 向下，矩阵 [a,b,c,d,e,f]。媒体 region 为归一化 [x,y,w,h]，输入时检查 w,h>0 与边界，旋转后映回原帧。尺寸及 dpi 必须为正，safe/bleed 按上右下左，opacity ∈ [0,1]。图层父子同画板、无环，无悬挂引用。新增图层不扩写 EU 深度，L0–L5 语义与横向边继续分离。时间统一整数微秒，区间左闭右开，fps 分子分母均 >0，轨道内同属性时间唯一严格递增。音视频协议如以毫秒入站仅在边界换算一次。同一帧每个参数只有一个最终写入者，拖动、暂停或中断不得重发事件。帧号 n 以 n×den/num 秒采样。弹簧必须保存质量、刚度、阻尼，状态由固定步长和检查点复原。I19 的简化片段经适配后使用。

## 4 命令、证据与可撤回知识

```text
Command {projectId:Id,baseRev:Rev,requestId:Id,action:Action,payloadRef:Hash,approvalRef?:Id}
Action = PROPOSE | COMMIT | VERIFY | REQUEST_EXPORT | MEDIA_ANALYZE | IMAGE_GENERATE | LOG_INCIDENT | REPLAY | QUERY_KNOWLEDGE
Operation {target:Id,from:Hash,to:Hash}
Draft {id:Id,projectId:Id,baseRev:Rev,writeSet:Id[],ops:Operation[],preserve:Id[],evidenceRefs:Id[],openQuestions:Id[]}
Reply {requestId:Id,revision:Rev,status:"OK"|"PENDING"|"REJECTED",code:string,refs:Id[]}
Job {id:Id,projectId:Id,baseRev:Rev,requestId:Id,inputHash:Hash,provider:string,model:string,scopeRef:Id,budgetRef:Id,state:"DRAFT"|"AUTHORIZED"|"QUEUED"|"SENT"|"RECONCILE"|"RECEIVED"|"CHECKED"|"ADOPTED"|"QUARANTINED"|"CANCELLED"|"FAILED",providerId?:string,usageRef?:Id,outputHashes:Hash[]}
Claim {id:Id,version:Nat,domain:Id,owner:Id,scope:Id,audience:Id[],validFrom:Time,validTo?:Time,kind:"HINT"|"CONDITIONAL"|"REFUTES",when:Hash,assertion:Hash,exceptions:Hash[],sourceRefs:Id[],positiveRefs:Id[],negativeRefs:Id[],status:"CANDIDATE"|"UNDER_REVIEW"|"PUBLISHED"|"REVOKED",reviewedBy?:Id,reviewRef?:Id,supersedes?:Id,revokedAt?:Time}
Use {claimId:Id,version:Nat,objectId:Id,mode:"HINT"|"PREMISE"}
Pin {projectRev:Rev,inputRoot:Hash,kbRoot:Hash,ruleSetHash:Hash,engineHash:Hash,validatorHash:Hash,fontSetHash:Hash,compilerHash:Hash,assetRoot:Hash,parentPin?:Hash,epoch:Nat,manifestHash:Hash,uses:Use[]}
Incident {eventId:Id,previousEventId?:Id,issueId:Id,at:Time,actor:Id,projectRev:Rev,pinHash:Hash,scope:Id,domain:Id,objectRef:Id,spanUs?:[Nat,Nat],environmentHash:Hash,evidenceRef:Id,expected:string,actual:string,steps:string[],assertionId:Id,causeClass:"UNRESOLVED"|"CODE"|"ENV"|"CONFLICT"|"KNOWLEDGE"|"PREFERENCE",owner:Id,fixRef?:Id,replayRef?:Id,ruleRef?:Id,fingerprint:Hash,state:"OPEN"|"TRIAGED"|"RESOLVED"|"CLOSED"|"REOPENED"}
Proof {revision:Rev,pinHash:Hash,epoch:Nat,outputHash:Hash,validatorHash:Hash,checks:Check[],reviewRef?:Id}
Check {id:Id,verdict:"PASS"|"FAIL"|"UNKNOWN"|"NOT_APPLICABLE",evidence:Id[],reason:string}
```

- ReadSnapshot、Propose、Commit、Verify、Release 及拒绝条件见 I15。I04–05 示例里的可读草稿经适配解析为摘要引用。动作按身份和请求作用域鉴权。持久化键为 (projectId,requestId)。同键同体返回原回执，同键异体 ID_REUSE。版本冲突 STALE_BASE，锁区 LOCKED_TARGET，缺证 NEED_EVIDENCE，过期 RECHECK_REQUIRED，权限 DENIED，预算 BUDGET_REQUIRED，资源 CAPABILITY_GAP，未知作业 RECONCILE。状态、文件清单、修订、撤回号与待发事件一致提交。撤销产生新修订。外部未知结果先核账，禁止重复扣费。
- 提示只影响排序。规则先隔离权限、用途、版本、有效期，再按对象和错误召回。展示前三条，强制项全量执行。原错按事件追加，指纹归一去掉客户身份与路径，保留阈值单位。修复在新修订复验。仅知识缺口可提出脱敏候选，工程缺陷转代码回归，偏好不跨项目，冲突待确认。禁止自行签收、重签生产材料或篡改旧 FAIL。复发重开原题。候选按 I18 实施不同母稿族的隔离留出对照，独立授权人决定。撤回递增 epoch，PREMISE 依赖反向失效，在途发布在提交前重核，HINT 不连坐。
- I01–I03 为 GPT-6.3 Astra 原生视听接入，I06 为本机 gflow。播放器、缩略图和转写不能冒充原生理解。模型可用性、账号权限、授权样本、费用上限逐级提示。缺 SKU 或真实许可时明确不可用。Live2D 按 I11–14 走授权模型和原创模型两条路径，解包预检、真实 Cubism 运行、编辑器联动、可编辑源件及发布授权分别验收。无凭据不得写已通过。产品生图与研发派工分离。

## 5 工作台与视觉验收

保留 v3.6 工程、组件、预览、权限标识和单文件路径。在原工作台增加可直达的创作工程入口，左栏资源/图层，中间真实可编辑画板，右栏属性/来源/错题，底部可收起的时间线。贯通导入、提案、确认、局部修改、撤销、复测、重开与成品导出。所有空态说明下一步。控件可用键盘，弹窗关闭恢复焦点，屏幕阅读器读出错误原因。禁用无动作占位按钮。

- 新 UI 优先复用主题 token。缺省浅色底 #F6F7F9、面板 #FFFFFF、正文 #172338、操作 #1358B3、告警 #A72843，暗色底 #101724、面板 #1B2638、正文 #F2F5FA、操作 #82BCFF、告警 #FFA3B6。正文对比度至少 4.5∶1，焦点轮廓至少 3∶1，文字与图标一起表达状态。≥1280 双栏 248/320 px，中区自适应。900–1279 仅保留一个可切换侧栏，<900 抽屉模式，360/390/1024/1440/1920 宽分别核对滚动与遮挡。主画板允许显式平移和缩放，不得整页横向溢出。
- 添加稳定的 data-testid 值 kw37-studio、kw37-assets、kw37-board、kw37-timeline、kw37-knowledge、kw37-incidents、kw37-verify、kw37-export-source。不得替代 data-eu-id。锁区截图、字体几何和真实文件逐项复核。保留 M-01 至 M-04，额外 MXT04 的 80 ms 只针对指定标记，L2D04 的口型偏差目标是 P95 ≤100 ms，分开判定。

## 6 施工边界、顺序与放行

见 WORK_MATRIX.md 的权属矩阵、每路 SPEC_AGENT 和 SPEC_CTRL_INTEGRATOR。独占范围按 Git 相对路径执行。根级工作区清单、锁文件、模块声明、公共路由和跨模块接线由 ctrl 统一处理，先确认依赖再集成。不得默许单个开发者扩大范围。新模块加入构建、实际按钮、MCP 和测试，否则仍为局部实现。验收用例详见 SPEC_VERIFY_GATE.md。先执行所有可实施项，外部缺口挂起单项并列出再启条件。只有实际证明过的范围才能标记完成。
