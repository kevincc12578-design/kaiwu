import { useEffect, useRef, useState } from 'react';
import type { WorkbenchApiClient } from '../../../lib/api-client.js';
import { Notebook } from '../../knowledge/Notebook.js';
import { incidentList, stageReport } from '../../knowledge/client.js';
import type { Origin, Issue } from '../../knowledge/host.js';
import { explain, type Input, type Poster } from './poster.js';

type Props = {
  api: WorkbenchApiClient; poster: Poster; disabled: boolean;
  onCounts(counts:{total:number;pending:number}|undefined):void;
  commit(input: Input): void; focus(target: string): void;
};
type Detail = {
  projectId: string; revision: number; eventId: string; origin: Origin;
  doc: Poster['doc']; title: string; date: string; color: string;
  target: string; current: string; confirmation: 'PASS' | 'FAIL';
};

export function PosterReview({api,poster:{view,doc},disabled,commit,focus,onCounts}:Props) {
  const {projectId,baseRev} = view;
  const ctx = {projectId,baseRev};
  const [target,select] = useState('event.title');
  const [anchor,setAnchor] = useState(false);
  const objectId=anchor?target:'event';
  const [reason,reasonChanged] = useState('');
  const [issues,show] = useState<Issue[]>([]);
  const [candidate,offer] = useState<Origin>();
  const [detail,inspect] = useState<Detail>();
  const original=useRef<HTMLElement>(null);
  useEffect(()=>{if(detail)original.current?.focus();},[detail]);
  const [message,report] = useState('');
  const [waiting,wait] = useState(false);
  const [refresh,reload] = useState(0);
  const current = doc.project.findings.find(f=>f.target===target && f.kind==='conflict');
  useEffect(()=>{
    let active=true;
    inspect(undefined);offer(undefined);
    incidentList({projectId,baseRev},objectId).then(list=>{
      if(active){
        show(list);
        onCounts({total:list.length,pending:list.filter(i=>i.state!=='CLOSED').length});
      }
    }).catch(e=>{if(active){show([]);onCounts(undefined);report(explain(e));}});
    return ()=>{active=false;};
  },[projectId,baseRev,refresh,objectId,onCounts]);

  async function check() {
    wait(true); offer(undefined); report(''); inspect(undefined);
    try {
      const request={...ctx,posterCheck:anchor?{target,anchor:true}:{target}};
      const result=await api.studioCommand<{projectId:string;revision:number;candidate:Origin|null}>(projectId,request);
      if(result.revision!==baseRev || result.projectId!==projectId)throw Error('STALE_BASE');
      focus(target);
      if(!result.candidate)report(anchor?'文字锚点位于画板内。':'此字段的确认检查已通过。');
      else if(issues.some(i=>i.origin.evidenceRef===result.candidate?.evidenceRef &&
        i.origin.revision===result.candidate.revision))report('此修订的检查结果已登记。');
      else offer(result.candidate);
    } catch(e){report(explain(e));}
    finally {wait(false);}
  }
  async function open(origin:Origin,retest=false){
    const issue=issues.flatMap(i=>[i,...(i.prior??[])]).find(i=>i.origin===origin);
    if(!issue){focus(target);report('登记后可打开原修订。');return;}
    inspect(undefined); report('');
    const request={...ctx,inspectIncident:{eventId:issue.eventId}};
    const result=await api.studioCommand<Detail>(projectId,request);
    if(result.projectId!==projectId || result.revision!==baseRev || result.eventId!==issue.eventId ||
      result.doc.project.identity.revision!==origin.revision || result.origin.evidenceRef!==origin.evidenceRef)
      throw Error('RECHECK_REQUIRED');
    select(result.target);focus(result.target);inspect(result);
    if(retest)report('复测 r'+baseRev+' · 字段确认'+(result.confirmation==='PASS'?'通过':'未通过')+'，未自动结案。');
  }
  return <fieldset className="poster-edit" disabled={disabled||waiting}>
    <legend>交稿检查与驳回</legend>
    <label>检查图层<select value={target} onChange={e=>{
      select(e.target.value); focus(e.target.value);offer(undefined);reasonChanged('');inspect(undefined);report('');
    }}><option value="event.title">标题</option><option value="event.date">日期</option></select></label>
    {current && <p>已驳回 · {current.value}</p>}
    <label>驳回原因<input value={reason} maxLength={180} onChange={e=>reasonChanged(e.target.value)}/></label>
    <button type="button" disabled={!reason.trim()} onClick={()=>commit({type:'edit',baseRev,
      change:{type:'reject',target,reason:reason.trim()}})}>核准驳回</button>
    <label><input type="checkbox" checked={anchor} onChange={e=>{
      setAnchor(e.target.checked);show([]);report('');offer(undefined);inspect(undefined);
    }}/>单独检查文字锚点越界</label>
    <button type="button" onClick={()=>void check()}>检查并定位</button>
    <div role="status">{message}</div>
    {detail && <article ref={original} aria-label="原修订" tabIndex={-1}>
      <strong>只读 · r{detail.origin.revision} · {detail.target}</strong>
      <p>{detail.title} · {detail.date} · {detail.color}</p>
      <p>原始意见　{detail.doc.project.findings.find(f=>f.id==='note.'+detail.target)?.value}</p>
      <p>当前值　{detail.current}</p>
      <button type="button" onClick={()=>inspect(undefined)}>收起原修订</button>
    </article>}
    <div id="poster-notebook"><Notebook host={{...ctx,viewKey:projectId+'/'+baseRev+'/'+objectId,objectId,candidate,issues,
      knowledge:{send:knowledge=>{const body={projectId,knowledge};return api.studioCommand<unknown>(projectId,body);},
        refresh:()=>reload(n=>n+1)},
      prepare:stageReport,onLogged:()=>{offer(undefined);reload(n=>n+1);report('已登记到本工程错题本。');},
      onLocate:o=>open(o),onReplay:anchor?undefined:(_,i)=>open(i.origin,true),
      onCitation:async c=>{
        const found=issues.find(i=>c.type==='INCIDENT' && c.eventId===i.eventId);
        if(!found)throw Error('NEED_EVIDENCE');
        await open(found.origin);
      }}}/></div>
  </fieldset>;
}
