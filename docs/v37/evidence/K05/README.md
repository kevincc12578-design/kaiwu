# K05 工作台错题本

基点 71778a77f614ba62df88fdbd98f412869090b2a6。仅组件与 R02 登记链验证通过，KB02、KB03、KB08 整体待验。未改公共入口。无新增依赖。

## 宿主接线

从 apps/workbench/src/v37/knowledge 目录分别引入 Notebook.tsx、host.ts 和 client.ts。以下展示已接好服务的项目加载器和侧栏如何使用。当前基点只接通 LOG_INCIDENT。

```tsx
import { Notebook } from './knowledge/Notebook';
import { rejection, type NotebookHost } from './knowledge/host';
import { incidentList, stageReport } from './knowledge/client';

// 加载器已有获权的 C06 批次、目标字段和当前快照
const candidate = rejection(doc, evidence, target);
const {projectId, revision:baseRev} = doc.project.identity;
const issues = await incidentList({projectId,baseRev}, candidate.objectId);
const host:NotebookHost = {
  projectId, baseRev, viewKey, objectId:candidate.objectId, issues, candidate,
  prepare:stageReport, onLogged:reloadProject, onCitation:openAuthorizedCitation,
  onLocate(origin,destination) {
    if (destination==='revision') return openRevision(origin.projectId,origin.revision);
    if (destination==='evidence') return openEvidenceWindow(origin);
    return focusOriginalBatch(origin.revision,{sourceId:destination.sourceId});
  },
};
return <Notebook host={host}/>;
```

- 项目首页可省略 candidate。失败帧与 UI 检查传 host.ts 的 Origin，例见 tests/v37/K05/mount.tsx。viewKey 在同修订授权、会话、历史或来源改变时更新，切换时先卸载旧视图，禁止沿用旧查询。onLocate 需重新鉴权，按原修订、证据号、半开时间窗或检查号打开相邻证据。C06 的 decisionRef 还需独立 Evidence 读取授权。
- 同会话 POST /api/v1/studio/projects/{id}/commands。已实测 logIncident 仅发送 projectId、baseRev、requestId、payloadRef、action=LOG_INCIDENT。控制面负责 Service::stage_report，服务按来源稳定返回同一票据，登记后以回执 refs[0] 刷新。原始失败不可编辑。修复与复测绑定同一事件、新修订和 fixRef 且 PASS 才向 onClose 开放申请。onReplay、onClose 均须由服务复核并追加事件，组件无审批权。
- 待管控接入的同路径请求均带 projectId、baseRev。stageReport:Origin 返回 StagedReport，incidentList:{objectId} 返回 {projectId,revision,issues}，queryKnowledge:{objectId,text} 返回 {projectId,revision,hits}。结构见 client.ts。服务须独立复核原始证据、可见范围和版本，保存来源定位。stage_report 使用当前 HEAD，驳回的旧版定位须另存。K04 仅返回 display(false)，不提供私有正文。基点实际查询返回 INVALID_WIRE。未接暂存时省略 prepare。

## 定向复验

基点直接导入 client.ts 退出 1，ERR_MODULE_NOT_FOUND。离线安装锁定依赖后，从仓根以独立 TEMP、TMP、CARGO_TARGET_DIR 和 CARGO_BUILD_JOBS=2 运行。

- `python -B tests/v37/K05/run.py` 退出 0，1 项命中，临时 CLI 测试副本，端口 56680 / 56681。最终增量编译 13.82 秒，实测 3.87 秒。[Chrome 录屏](notebook.webm) 390×800，ffprobe 解码 74 帧。
- `pnpm --filter @kaiwu/workbench typecheck` 退出 0。
- 合成工作台宿主，Rust 测试预先真实暂存三个独立事件。Chrome 经正式会话与 HTTP 分别登记 frame、ui、reject。定位回调依次为 r7、r7、r6，每次 revision → evidence → obs。回执均 OK，重开三题均 OPEN，待发 3 条，项目快照相等，作业和外发为空。原请求重试 OK，未知摘要 DENIED，旧基线 STALE_BASE，换摘要 ID_REUSE，夹带审批客户端 INVALID_WIRE。撤权后重发及读取被拒。
- 无复测、匹配通过、复测失败、错事件、错修订的结案条件依次为否、是、否、否、否。历史、复测回调和字体待核为合成显示测试。未验证正式 App 挂载、真实 C06 驳回到服务暂存、历史定位回放、K04 HTTP 召回、K08 复测结案、跨人业务签收。未上传、付费或推送。
