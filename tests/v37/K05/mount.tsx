import React from 'react';
import { createRoot } from 'react-dom/client';
import { Notebook } from '../../../apps/workbench/src/v37/knowledge/Notebook';
import { logIncident, queryKnowledge } from '../../../apps/workbench/src/v37/knowledge/client';
import { canClose } from '../../../apps/workbench/src/v37/knowledge/host';

const root=createRoot(document.getElementById('root')!);
const ctx={projectId:'v34-defined-aurora',baseRev:7};
const source={objectId:'leaf',evidenceRef:'obs'};
const events=[];
function mount({kind,payloadRef,mode='normal'}) {
  const candidate={...source,projectId:ctx.projectId,revision:kind==='reject'?6:7,sourceIds:['obs'],
    expected:'full source',actual:kind,steps:['download'],kind,...(
      kind==='reject'?{decisionRef:'obs',target:'event.date',decisionRevision:7}:
      kind==='frame'?{verdict:'FAIL',spanUs:[0,20000]}:{verdict:'FAIL',checkId:'files'})};
  const ticket={...ctx,...source,requestId:'log-'+kind,eventId:kind,payloadRef};
  const issue={issueId:'old',eventId:'initial',origin:{...candidate,revision:5},
    state:'RESOLVED',route:'SCOPED_PREFERENCE',ruleState:'NO_PROMOTION',fix:{ref:'fix',revision:7}};
  const replay={ref:'proof',fixRef:'fix',revision:7,eventId:'initial',verdict:'PASS'};
  const query=async()=>[{citation:{type:'CLAIM',claimId:'font',version:1,kind:'CONDITIONAL',mode:'HINT'},
    reasons:['OBJECT','TAG'],pending:['FONT']}];
  const host={...ctx,objectId:'leaf',viewKey:kind+mode,candidate,issues:mode==='history'?[issue]:[],
    prepare:async()=>ticket,onLogged:r=>events.push(r.refs[0]),onLocate:(o,d)=>events.push([o.revision,d]),
    onClose:async()=>events.push('close'),onReplay:async()=>events.push('replay'),query};
  root.render(<Notebook host={host}/>);
  window.check=async()=>{
    const codes=[];
    for (const change of [{},{requestId:'denied',payloadRef:'0'.repeat(64)},
        {requestId:'stale',baseRev:6},{payloadRef:'1'.repeat(64)},{approvalRef:'fake'}]) {
      try { codes.push((await logIncident({...ctx,baseRev:change.baseRev??7},source,{...ticket,...change})).status); }
      catch(e){ codes.push(e.message); }
    }
    try {await queryKnowledge(ctx,{objectId:'leaf',text:''});} catch(e){events.push(e.message);}
    return {codes,close:[undefined,replay,{...replay,verdict:'FAIL'},{...replay,eventId:'other'},
      {...replay,revision:6}].map(replay=>canClose(ctx,{...issue,replay}))};
  };
}
Object.assign(window,{mount,events});
