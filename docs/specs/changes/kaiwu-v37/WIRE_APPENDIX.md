# 接口与边界附件

本附件来自第 3 稿的评审台数据。协议示例为研发输入，第三方参数须用本机实际能力复核。I15–I21 与总契约配套，虚构示例只可进入隔离测试。

## I01 从本机读取画面和原声

O1　视频输入。以下是建议的首次请求体，原始视频号由本地服务映射。先取得媒体和区间授权，再响应模型要求。客户端按 call_id 返回所需片段，时间从原片起点计，结束时刻不包含在内。上传数据仍会由云端处理。

```text
{
  "model": "gpt-6.3-astra",
  "tools": [
    {
      "type": "video_read",
      "execution": "client"
    }
  ],
  "input": [
    {
      "role": "user",
      "content": [
        {
          "type": "input_video_reference",
          "execution": "client",
          "video_id": "review-01"
        },
        {
          "type": "input_text",
          "text": "对照画面和声音，定位展位与日期。列出冲突及原片起止时间，不确定的值保留空白。"
        }
      ]
    }
  ]
}
```

## I02 处理视频读取与续传

O1　按需解码。根据读请求返回元数据或完整的指定模态。按原图像素先裁切后缩放，帧时间严格递增，音频从同一时间开始。无音轨单独记录。重放时保留压缩参数，按调用编号关联结果。不能提供素材时只返回一般原因，不输出私有路径。

```text
读取时钟    原片呈现时间戳，秒为单位
区间语义    [start_seconds, end_seconds)
响应类型    video_read_call_output
帧          JPEG 或 PNG，单图编码前最多 50 MiB
伴随音频    WAV 或 M4A，单条数据地址最多 50 MiB
请求合计    内联图片与音频数据地址总长小于 512 MiB
连续调用    托管状态用 previous_response_id，或按文档实现无状态回传
```

## I03 语音修改意见

O2　音频输入。单条音频使用 input_audio。授权上传后用文件号，短片也可用 audio_url 内联。每段不超过 20 分钟，上传文件上限 100 MiB，内联上限 50 MiB。模型上下文中所有解码音频合计不超过 64 MiB，含早先对话与视频回传的声音。

```text
{
  "model": "gpt-6.3-astra",
  "input": [
    {
      "role": "user",
      "content": [
        {
          "type": "input_audio",
          "file_id": "<授权文件号>"
        },
        {
          "type": "input_text",
          "text": "保留更正前后的日期和原句，标注时间段、否定语气、标题原文和不确定字段。"
        }
      ]
    }
  ]
}
```

## I04 业务证据结构

拟议内部结构。视频只证明画面中的旧值。独立语音明确了新值，但授权确认来自操作人。区域坐标是相对原始画面的归一化示例，正式记录需关联具体媒体摘要。

```text
{
  "projectId": "sunframe",
  "baseRev": 7,
  "target": "event.date",
  "observations": [
    {
      "source": "review-01",
      "timeMs": [
        10000,
        15000
      ],
      "track": "video",
      "region": [
        0.04,
        0.84,
        0.17,
        0.14
      ],
      "value": "05.16"
    },
    {
      "source": "review-01",
      "timeMs": [
        10000,
        15000
      ],
      "track": "audio",
      "meaning": "日期先别定"
    },
    {
      "source": "amend-02",
      "timeMs": [
        0,
        6253
      ],
      "track": "audio",
      "value": "05.20"
    }
  ],
  "decision": "needs_confirmation",
  "candidate": "05.20"
}
```

## I05 修改契约及原子保存

拟议内部结构。先确认两个字段，再由开物提交。凡是锁区漂移、超出批准字段、基础修订落后或新稿校验失败，都保留原修订。若已确认字段值又被编辑，撤销原确认并要求重新审阅。

```text
{
  "projectId": "sunframe",
  "baseRev": 7,
  "requestId": "patch-008",
  "approvalRef": "review-002",
  "writeSet": [
    "event.title",
    "event.date"
  ],
  "ops": [
    {
      "target": "event.title",
      "from": "逐日计划",
      "to": "向光生长"
    },
    {
      "target": "event.date",
      "from": "05.16",
      "to": "05.20"
    }
  ],
  "preserve": [
    "brand.mark",
    "product.hero",
    "event.booth"
  ],
  "onConflict": "keep_revision"
}
```

## I06 通过本机调用 gflow

G1 / G2　命令样例。前三行只作探测。后三行给开发人员说明参数，可能上传素材和产生消耗，报告不会执行这些命令。新版以隔离工具路径运行，工作台只允许固定参数，解析结构化结果再检查文件。

```text
gflow --version
gflow models show nano3 --json
gflow capabilities --json

gflow image gen "无字的晨光和浅蓝天空，左侧留白" --model nano3 --aspect 16:9 --count 1 --out job01 --json
gflow image layers ref.png --out-dir job02 --json
gflow image svg "保留标题文字和分组" --image ref.png --embed --out-dir job03 --json
```

## I07 作业恢复及费用控制

拟议内部结构。同一账号配置顺序执行。发送前落盘请求号，提交后记录提供方项目及媒体号。本机取消只能证明本地停止。出现超时先对账，未知任务不可再次自动发起。

```text
草稿 -> 已授权 -> 排队 -> 已发出 -> 已取得 -> 已校验 -> 已采纳
                           |          |
                           待对账      隔离或拒收

复用条件    工程号、修订、模型、参数和各输入摘要一致
计量方式    输入量和输出量分列，Flow 张数与费用状态分列
审批条件    超限、切换服务、增加外发范围或重新计费
保留项目    任务凭据、候选摘要、用户选择与异常原因
```

## I08 工程包及文件版本

拟议目录。正式工程使用版本化清单，图层以稳定编号引用素材，不直接写绝对路径。先在临时副本完成读回和摘要核验，再原子替换。对旧版执行只读导入，升级后另存。

```text
manifest.json           工程号、文档版本、当前修订、内容摘要
contracts/eu.json       工程单元、业务字段、保护规则和素材引用
boards/board-01.json    尺寸、图层组、矩阵、蒙版、排版及变体覆盖
assets/<sha256>         采纳后的原始字节，按许可决定是否打包
sources/index.json      脱敏来源、时间范围、区域、授权与未决意见
history/patches.jsonl   基础修订、明确写入范围和撤销操作
proofs/<id>.json        独立验证签名及已通过的输出摘要

摘要范围单独定义，签名文件本身排除在被签数据之外，避免循环引用。

knowledge/pin.json     只存已引用的版本和必要范围，不含其他项目的卡片
motion/timeline.json   对象、轨道、关键帧、时基与输出配置
proofs/incident-refs   仅含允许随稿交接的错题引用。原件由私域库另管。
```

## I09 工作台与自动化共用服务

拟议命令名。原生 Rust 项目服务负责读写，所有入口携带项目、基础修订和操作者范围。新工具名仅用于评审。复用现有修改、验证和导出入口，现场探测后再确定协议版本。

```text
拟增 kaiwu_media_analyze    素材区间和预算 -> 证据与冲突
拟增 kaiwu_image_generate   申请单和批准资产 -> 任务号
拟增 kaiwu_job_inspect      项目与任务号 -> 状态、用量和候选
扩展 kaiwu_contract_patch   确认记录与写入范围 -> 新修订或冲突
扩展 kaiwu_verify_run       修订与输出规格 -> 分项结果
扩展 kaiwu_artifact_export  签收修订与格式 -> 交付包和摘要
```

## I10 图形引擎技术取舍

建议先做性能试验。React 维护面板与命令状态。绘制层使用独立场景模型，先在同一组中文与蒙版样本比较 SVG 和 Canvas 2D。默认以 SVG 作为编辑原型，复杂场景达到预算边界时再引入分块缓存或替代渲染器。

```text
交互      指针坐标反算至画板，拖动用帧调度，松开后提交一次命令
排版      保存字形位置、字体摘要和断行结果，导出复用同一份数据
矢量      保留路径、变换和透明组，遇到不支持的效果提示有损范围
对比      固定字体与视口，先查节点和锁区，再对比导出图像
低配      降低预览分辨率，输出仍按目标尺寸渲染
```

## I11 角色运行资源与绑定

C1 / C4 / C5　拟议适配层。从运行包读取 FileReferences 和 Groups。先发现模型真实参数，再按语义建立映射。下面的编号是例子，取值范围以加载后的模型为准。动作、表情或物理文件未声明时不假设其存在。

```text
{
  "role": "sunframe-guide",
  "entry": "cast/guide.model3.json",
  "references": [
    "Moc",
    "Textures",
    "Motions",
    "Expressions",
    "Physics",
    "Pose"
  ],
  "groupBindings": {
    "mouth": "LipSync",
    "eyeBlink": "EyeBlink"
  },
  "fallbackIds": {
    "mouth": [
      "ParamMouthOpenY"
    ],
    "turnX": "ParamAngleX"
  },
  "fallback": {
    "visual": "standby.png",
    "captions": "guide.vtt"
  },
  "review": "required"
}
```

## I12 编辑器联动

C3　授权与恢复。仅连接用户启用且批准的本机 Editor。先注册应用并逐次核对当前模型。保存预览前参数，避免切换模型后把旧值写入新文档。身份令牌不写入项目与运行包。

```text
RegisterPlugin  ->  GetIsApproval
GetCurrentModelUID  ->  GetParameters  ->  GetParameterValues

批准预览后    SetParameterValues，只写明确选择的参数
停止预览      检查原对象身份，仍可写时恢复本次快照
中途断连      不宣称恢复成功，重连后核对用户的新改动
人工制作      编辑网格、关键形、遮挡，保存源文件并正式导出
```

## I13 讲解时间线与混合规则

拟议内部结构。开物保存的是非破坏性的演出指令。语言模型只产出候选，口型使用实际音轨，真实 SDK 的更新顺序在样本模型上回放验证。中途跳转后重建当前状态，过期事件不得补播。

```text
{
  "clock": "audio.currentTime",
  "characterId": "guide-01",
  "segments": [
    {
      "startMs": 0,
      "endMs": 1900,
      "expression": "welcome",
      "motion": "greet"
    },
    {
      "startMs": 1900,
      "endMs": 5200,
      "expression": "emphasis",
      "motion": "explain"
    },
    {
      "startMs": 5200,
      "endMs": 6253,
      "expression": "smile",
      "motion": "idle"
    }
  ],
  "mouthDrive": "audio-envelope",
  "stop": "restore-baseline",
  "scope": "sample-only"
}
```

## I14 角色任务依赖与用量

L01 至 L12　排期假设。一位绑定师第 9 至 16 周参与，共 8 人周。第 9 至 12 周与画布工程师合验现成模型、拆件和参数初版。第 13 至 16 周完成关键形与动作制作，并由设计师承担部分表情编排。牵头岗位不等于全部人周由一人完成。

```text
第 1 至 3 周       L01               1 人周
第 4 至 7 周       L02、L03          3 人周
第 8 至 12 周      L04、L05          5 人周
第 13 至 16 周     L06、L07、L08     5 人周
第 17 至 20 周     L09、L10          4 人周
第 21 至 24 周     L11、L12          2 人周

合计 20 人周，已包含在修订后的 178 人周内。
未取得所需许可时不对外发布角色功能，独立评审原有平面与视听能力。
```

## I15 架构边界与幂等写入

R01 至 R06　拟议接口。建议由 Rust 项目服务持有写权限。工作台与 MCP 共用以下端口，主键为项目号和请求号，命令摘要防止同号换内容。生成进程无签收权。

```text
ReadSnapshot(project, revision) → ProjectView
Propose(project, baseRev, intent, refs, requestId) → Draft
Commit(draftId, baseRev, approvedScope, actor, requestId) → Revision
Verify(revision, outputHash, pin, validatorId) → Report
Release(reportId, outputHash, observedEpoch, humanAuth) → Receipt

同号同体 → 原回执      同号异体 → ID_REUSE
基础修订落后 → STALE_BASE    关键资料缺失 → NEED_EVIDENCE
引用已撤回 → RECHECK_REQUIRED    身份或权限不符 → DENIED
序列化在同一事务内核对修订、撤回序号、事件以及待发消息。
原始素材先按摘要暂存。掉电后只恢复已提交引用，清查孤立暂存。
```

## I16 知识条目和版本固定

K02、K04、R03　拟议字段。同一条知识在多个项目中的取用方式可以不同。先检查权限与用途，再判断条件是否满足；未知不视作满足。

```text
KnowledgeClaim / v1
  id, version, domain, owner, scope, audience, validFrom, validTo
  kind = HINT | CONDITIONAL | REFUTES
  when, assertion, exceptions, sourceRefs, positiveRefs, negativeRefs
  status, reviewedBy, reviewRef, supersedes, revokedAt

KnowledgePin / v1
  projectRev, inputRoot, kbRoot, ruleSetHash, engineHash, validatorHash
  fontSetHash, compilerHash, assetRoot, parentPin, epoch, manifestHash
  uses[] = {claimId, version, objectId, mode: HINT | PREMISE}

本地全文和标签检索为默认选项。向量检索只负责重排，不能扩展可见范围。
品牌与项目要求冲突则记录待决，保留双方原文。
```

## I17 错题事件和两条状态线

K01、K03、K05、K08　拟议字段。事件追加后不可改写，后续复测生成关联事件。复发指纹与事件主键分开。保护个人信息的删除流程保留无敏感内容的删除凭据。

```text
IncidentEvent / v1
  eventId, previousEventId, issueId, at, actor, projectRev, pinHash, scope
  domain, objectRef, spanUs, environmentHash, evidenceRef, expected, actual
  steps[], assertionId, causeClass, owner, fixRef, replayRef, ruleRef
  fingerprint = hash(domain, code, causeClass, invariant, normalizedScope)
  归一化去掉客户名、绝对路径和临时编号，保留单位、关键阈值与版本族。

案例  OPEN → TRIAGED → RESOLVED → CLOSED，可追加 REOPENED
规则  无需推广 | 需代码修复 | 知识缺口 → 候选 → 待审 → 发布 → 撤回
事件号唯一。相同指纹不同现场均保留。先写原题，再写修复事件。
仅授权维护人可批准组织规则，模型无发布权限。
```

## I18 独立评估、发布和撤回

K06 至 K12　建议首轮门槛。基线和候选共用同一引擎、素材与检查程序。每个母稿族只能归属一组。无需共享原稿，按获准范围生成可复现合成案例。

```text
最小批次建议    每个知识域至少 3 个独立母稿族，累计 20 个未见正例、20 个负例
关键错误放行    错误放行数 / 已独立判错的负例数，新增关键误放必须为 0
误拦率          被错误拦截的正例 / 已独立判对的正例，不能劣于基线
前三项召回率    前三项含适用条目的任务 / 有已标适用条目的任务
30 天复发率     30 天内复发的根因簇 / 已完整观察 30 天的关单簇
回归            旧基准无新增失败，缺测或无分母不计为通过

授权签收 → 发布新清单 → 项目显式选用新快照。
撤回时递增 epoch，沿 PREMISE 反向找依赖，签收前重核，记录影响范围。
样本门槛为评审建议，不据此推断总体正确率。
```

## I19 动效轨道和确定性求值

MX01 至 MX06　项目时间线提案。单位为微秒。区间左闭右开，使用分数帧率。标记和日期强调的容差是样例参数。带音轨时读取音频位置，暂停不推进状态。

```text
{
  "version": 1,
  "durationUs": 6000000,
  "fps": {
    "num": 30,
    "den": 1
  },
  "clock": "audio",
  "markers": [
    {
      "id": "date",
      "atUs": 1600000,
      "source": "manual"
    }
  ],
  "tracks": [
    {
      "id": "cue-01",
      "target": "board-01/date/highlight",
      "property": "opacity",
      "keys": [
        {
          "t": 1600000,
          "v": 0
        },
        {
          "t": 1720000,
          "v": 1
        },
        {
          "t": 2180000,
          "v": 0
        }
      ],
      "interpolation": "smoothstep",
      "channel": "accent",
      "onReduce": "still"
    }
  ],
  "limits": {
    "dateAbsOffsetUs": 80000
  },
  "onSeek": "restore_checkpoint_then_sample",
  "onConflict": "single_writer_or_report"
}
```

## I20 成片验真与声画对照

MX07 至 MX09　评片提案。时间线检查发现编辑偏移，独立解码和设备外录发现播放偏移。工程标记、输出时间和真人观感分栏报告。

```text
采样时刻 t(n) = n × 分母 / 分子 秒，0 ≤ t(n) < 时长
时钟    有声跟随音轨，无声跟随单调时钟，离线按帧编号取样。
交互    跳转先恢复物理状态。区间事件按方向和遍历编号去重。
采集    记录屏幕、声音、显卡、缩放、浏览器、帧率和丢帧。
检查    日期强调标记误差目标 ≤ 80 ms，隐藏与减动效静止。
口型    见 L2D04。人工听看及视觉签收独立于时序自动判断。
格式    PNG 帧序列不含音轨，附时间戳与单独音频。WebM 核查音画两轨。
专业编码与印刷要求须按实际交付环境另验。
```

## I21 Spec Flow 的两档派工

项目开发用，不改变产品接入模型。只对本技能新派的开发任务设置以下参数。账号服务档单独明确锁定 default。任务清单中的档位为排期建议，实际派发和验收须保留真实回执。

```text
常规    --agent codex --model gpt-6.3-astra --effort medium
复杂    --agent codex --model gpt-6.3-astra --effort high
管控、独立复核及终验固定 high。med、mid 均写作 medium。
支持服务档配置的编排入口显式指定 {"id":"serviceTier","value":"default"}。
不得使用加速档，无法确认时停止受影响的派发。不可静默换模。

规格交付    总契约、集成指令、每路施工蓝图与验收清单
派工记录    任务号、工作区、请求模型与档位、真实回执、检查结果及交付证据
复测原则    独立检查产物，失败同一修订不可改写为成功。
```

## 来源

- A1 v3.6 全量审计 · 同目录《开物v3.6全量审计_土豆姐版.html》。第 12、34 至 43、45 至 47 页及按 E 展开的逐套证据。旧版通过数仅作为回归基准。
- A2 源码与架构约束 · https://github.com/kevincc12578-design/kaiwu/tree/cc1f64831c23aa6ca833c73f4fb4b3166596bf5c。已对照 docs/KAIWU_V36_ARCHITECTURE.md、两个 contract 定义、Rust 规则和 package.json 命令。新路径均为建议。
- O1 OpenAI 视频理解指南 · https://developers.openai.com/api/docs/guides/tools-video-understanding。GPT-6.3 Astra，视频读取方式、片段返回、时钟、音频预算、续传及文件生命周期。
- O2 OpenAI 音频理解指南 · https://developers.openai.com/api/docs/guides/audio-understanding。音频文件与内联输入、单段长度、解码量及长录音分段建议。
- G1 gflow 版本记录 · https://github.com/ffroliva/gflow-cli/blob/v0.117.0/CHANGELOG.md。0.116.0 新增 nano3，0.117.0 新增图像拆层及分层 SVG。
- G2 gflow 命令用法 · https://github.com/ffroliva/gflow-cli/blob/v0.117.0/docs/USAGE.md。核对图像命令与付费计划条件。实际计划、地区、模型和返回格式在上线前单独验证。
- L1 本机探测 · gflow --version  /  gflow models show nano3 --json。2026 年 12 月 12 日，本机版本 0.114.0。查询 nano3 返回未识别模型，未向 Flow 提交生成任务。
- L2 本次视听核对 · 报告内的合成日衡录屏示意与独立语音。用原创矢量图和系统合成音制作。通过本次会话视频工具读取 0、5、10 秒画面与音轨，并单独读取语音。使用预设字段演示回放与改稿，未运行开物后端或用户的模型 API。
- C1 Live2D 文件类型与扩展名 · https://docs.live2d.com/en/cubism-editor-manual/file-type-and-extension/。区分编辑源工程、模型配置、运行数据、动作、物理参数与表情资源。
- C2 Cubism Editor 导入 PSD · https://docs.live2d.com/en/cubism-editor-manual/psd-import/。核对图层合并、部件和网格生成。自动导入后仍需角色师调整。
- C3 外部应用联动接口 · https://docs.live2d.com/en/cubism-editor-manual/external-application-integration-api-list/。应用注册、授权、当前模型编号和参数读写。对接时按安装版本验证支持范围。
- C4 Cubism 口型同步 · https://docs.live2d.com/en/cubism-sdk-manual/lipsync/。从模型设定获取口型参数，按实际参数范围传入声音或动作产生的开合值。
- C5 Cubism SDK for Web 模型加载 · https://docs.live2d.com/en/cubism-sdk-manual/model-web/。解析运行配置、加载模型和 WebGL 纹理。开物还需验证目标浏览器和匹配的运行库。
- C6 可扩展应用发布审查 · https://www.live2d.com/en/sdk/license/expandable/。任意模型导入和开放创作须先核对产品类别。适用时取得审查批准并签署对应协议。
- C7 SDK 发布许可分类 · https://www.live2d.com/en/sdk/license/。固定角色、开放模型、多种渠道和 AI 交互用途分别核对，不从开发阶段推断商用许可。
- C8 Live2D 参数演示范围 · 本次 HTML 内嵌的原创矢量角色小禾。本机常见安装目录及注册项未发现 Cubism Editor，原开物仓库未发现 .moc3。仅实现演示页本地控制与音量包络，不含真实模型和 SDK。
- A3 开物微交互原语与阈值 · 开物v3.6 @ cc1f648 · skills/kaiwu-workbench/references/motion-craft-sop.md、rust/crates/kaiwu-kernel/src/rules/motion.rs、packages/domains/domain-motion/src/index.ts。18 个原语和 M-01 至 M-04 取自仓内文档与双端规则。引用阈值不代表本轮重跑全部 18 项。
- Z1 格致的职责与记录 · 格致v1.0 @ 4734de0 · docs/GEZHI_V1_FIVE_LAYER_DESIGN.md 第 42 至 46 行、docs/ERROR_NOTEBOOK.md。参考五层职责、保留原错与负向测试。下列 Z2 至 Z4 独立参考知识分支，未据此断言格致整体验收通过。
- Z2 错题账与根因分流 · 格致v1.0 @ 95b422a · packages/sediment/error_ledger.py、root_cause_router.py。参考不可变事件、指纹聚类、案例与组织规则状态分离。适配开物的根因分类和试用目标属于新提案。
- Z3 知识版本与撤回 · 格致v1.0 @ 95b422a · packages/sediment/knowledge_snapshot.py、claims.py、revocation.py。借鉴单条声明、快照与受影响许可失效。开物另加字体、时间线及品牌使用域。
- Z4 独立复测与能力评估 · 格致v1.0 @ 95b422a · packages/contracts/knowledge_loop.py、packages/sediment/loop3_evaluation.py、research_queue.py。参考去标识最小复现、同源隔离、未测指标和人工签收。只读代码与文档，未执行格致生产流程。
- S1 开发技能的执行档位 · 本机 spec-flow/SKILL.md 第二节与 Orca 模型目录。本机 Codex 重新加载后已验证 medium、high 参数与 default 配置。未发起 v3.7 施工会话。
