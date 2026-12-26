import { useRef, useState } from 'react';
import { z } from 'zod';
import { ApiClientError } from '../../lib/api-client';
import type { Issue, NotebookHost } from './host';

type Request = {requestId:string; eventId:string; baseRev:number; operation:unknown};
export type Knowledge = {send(request:Request):Promise<unknown>;refresh():void};
const result = z.object({
  projectId:z.string(), revision:z.number(), eventId:z.string(), requestId:z.string(),
  oldFailure:z.string().optional(), negativeFailure:z.string().optional(),
  sample:z.record(z.unknown()).optional(),
  candidate:z.object({claimId:z.string(),withdrawn:z.boolean(),shadowHash:z.string(),
    edge:z.object({mode:z.string(),objectId:z.string()}),
    rule:z.object({when:z.string(),assertion:z.string(),exception:z.string()}),
    differences:z.array(z.object({case:z.string(),before:z.string(),after:z.string()})).length(3),
  }).optional(),
});
const causes = {CONFLICT:'资料冲突',CODE:'软件缺陷',ENV:'环境问题',PREFERENCE:'审美偏好',KNOWLEDGE:'知识缺口'};
const failure:Record<string,string> = {UNCONFIRMED_FIELD:'字段未确认',REVIEW_REJECTED:'人工驳回'};
const errors:Record<string,string> = {
  DENIED:'授权不足，请重新核对项目权限。', STALE_BASE:'修订或事件已变化，请重新读取工程。',
  NEED_EVIDENCE:'缺少独立签核或对应的修复证据，不能推进。',
  PRIVATE_ONLY:'此类问题不在脱敏白名单内，只在原工程保留。',
  NOT_REPRODUCED:'未重现原故障，不能提交。',ID_REUSE:'操作已提交或编号冲突，请重读工程。',
};

export function ReviewActions({issue:i,host,send:port}:{issue:Issue;host:NotebookHost;send:Knowledge}) {
  const {baseRev,projectId}=host;
  const [cause,select]=useState('');
  const [busy,wait]=useState(false);
  const [error,report]=useState('');
  const [response,show]=useState<z.infer<typeof result>>();
  const pending=useRef<Request|undefined>(undefined);
  const lock=useRef(false);
  async function act(operation:unknown,eventId=i.eventId) {
    if(lock.current)return;
    lock.current=true;wait(true);report('');show(undefined);
    try {
      const previous=pending.current;
      const request=previous?.eventId===eventId && JSON.stringify(previous.operation)===JSON.stringify(operation)
        ? previous : {baseRev,eventId,operation,requestId:crypto.randomUUID()};
      pending.current=request;
      const data=result.parse(await port.send(request));
      if(data.eventId!==eventId || data.projectId!==projectId || data.revision!==baseRev ||
        data.requestId!==request.requestId)throw Error('RECHECK_REQUIRED');
      pending.current=undefined;show(data);
      if(operation!=='sample' && operation!=='card')port.refresh();
    }catch(e){
      const code=e instanceof ApiClientError?e.code:'';
      report(errors[code]??'未能核对回执，请重试或重新读取工程。');
    }finally{lock.current=false;wait(false);}
  }
  const trialId=i.trialEventId??i.eventId;
  const candidate=(operation:unknown)=>act({candidate:{sequence:i.sequence,epoch:i.epoch,operation}},i.card?.eventId??trialId);
  const card=response?.candidate;
  const from=i.origin.kind==='reject'?i.origin.decisionRevision:i.origin.revision;
  const isAnchor=i.origin.kind==='ui' && i.origin.checkId==='TEXT_ANCHOR_ON_BOARD';
  const related=host.issues.filter(r=>r.state==='TRIAGED' && r.cause===i.cause &&
    r.origin.kind===i.origin.kind && r.origin.sourceIds[0]===i.origin.sourceIds[0] &&
    i.fix && r.origin.revision>i.fix.revision);
  return <fieldset disabled={busy} aria-label="正式处理">
    {i.cause && i.cause!=='UNRESOLVED' && <p>根因 · {causes[i.cause]}</p>}
    {(i.state==='OPEN'||i.state==='REOPENED'||(i.state==='TRIAGED'&&i.cause==='UNRESOLVED')) &&
      (i.cause && i.cause!=='UNRESOLVED'
        ? <button type="button" onClick={()=>act({triage:i.cause})}>沿用原根因</button>
        : <><label>根因<select aria-label="根因" value={cause} onChange={e=>select(e.target.value)}>
          <option value="">请核对原始意见后选择</option>
          {Object.entries(causes).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select></label><button type="button" disabled={!cause} onClick={()=>act({triage:cause})}>提交归因</button></>)}
    {i.state==='TRIAGED' && i.cause!=='UNRESOLVED' && !i.fix && (baseRev>from
      ? <button type="button" onClick={()=>act('fix')}>复现旧错并提交修复</button>
      : <p>请先修改并保存新修订，再提交修复。</p>)}
    {i.fix && <p>修复 r{i.fix.revision} · 已复现旧错（{isAnchor?'文字锚点越界':i.origin.kind==='reject'?'人工驳回':'字段未确认'}）<br/><code>{i.fix.ref}</code></p>}
    {i.fix && !i.replay && <button type="button" onClick={()=>act({retest:i.fix?.ref})}>运行正反例复测</button>}
    {i.replay && <p>服务端正反例复测 · {i.replay.verdict==='PASS'?'通过':'未通过，请修改并保存新修订'}
      <br/><code>{i.replay.ref}</code></p>}
    {i.state==='RESOLVED' && <><p>待独立人员签核。工作台确认不能代签。</p>
      <button type="button" onClick={()=>act('close')}>核验签核并结案</button></>}
    {i.state==='CLOSED' && related.map(r=><button type="button" key={r.eventId}
      onClick={()=>act({reopen:r.eventId})}>关联 r{r.origin.revision} 复发并重开</button>)}
    {((i.state==='TRIAGED' && i.ruleState==='KNOWLEDGE_GAP') || (i.state==='RESOLVED' && i.trialEventId && isAnchor && i.cause==='KNOWLEDGE')) && !i.card && <>
      <button type="button" onClick={()=>act('sample',trialId)}>核验脱敏复现</button>
      {isAnchor && response?.sample && <>
        <pre>{JSON.stringify(response.sample,null,2)}</pre>
        {(['HINT','PREMISE'] as const).map(mode=><button type="button" key={mode}
          onClick={()=>candidate({TRIAL:{eventId:trialId,mode}})}>影子试跑 · {mode==='HINT'?'提示':'前提'}</button>)}
      </>}
    </>}
    {i.card && <>
      <button type="button" onClick={()=>act('card',i.card?.eventId)}>查看候选{ i.card.withdrawn?'（已撤回）':''}</button>
      {!i.card.withdrawn && <button type="button" onClick={()=>candidate({WITHDRAW:i.card?.eventId})}>撤回候选</button>}
    </>}
    {card && <details open><summary>项目内候选 · {card.withdrawn?'已撤回':'未发布'}</summary>
      <p>{card.claimId} → {card.edge.objectId} · {card.edge.mode}</p>
      <p>{card.rule.when} · {card.rule.assertion} · {card.rule.exception}</p>
      {card.differences.map(d=><div key={d.case}>{d.case}　{d.before} → {d.after}</div>)}
      <p>影子快照 {card.shadowHash}</p></details>}
    {response?.oldFailure && <div role="status">旧版失败 · {failure[response.oldFailure]??response.oldFailure}</div>}
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}
