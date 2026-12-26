import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../apps/workbench/src/App';
const w = window as any;

function Sample({initial,host,media}:any) {
  const [state,setState] = useState(initial);
  const [focus,setFocus] = useState();
  w.focusEvidence=setFocus;
  w.snapshot=state;
  const {doc,decisions,values}=state;
  const {projectId,revision}=doc.project.identity;
  const scope={...host.scope,authorize:(purpose:string,id:string)=>host.grants[purpose]?.includes(id) ?? false};
  const fail=async()=>{throw Error('unexpected scene write')};
  return <App studio={{doc,text:{fonts:[],payloads:new Map()},bounds:()=>({x:0,y:0,width:220,height:52}),
    renderLayer:l=><text y="36" fontSize="32">{values[l.id]}</text>,
    motion:{snapshot:{doc,motion:{timelineId:'tl',projectId,revision,springs:{},locked:[],clips:{}}},
      scope:{...scope,revision},onSave:fail},
    groupPayloadRef:'c'.repeat(64),onCommit:fail,onSelection:(board,ids)=>{w.selection=[board,ids]},
    inspector:<p>宿主属性</p>,
    evidence:{...host,scope,focus,decisions,canReview:()=>true,
      onLocate:(target:string,d:any)=>{
        w.locations.push({target,...d});
        if (d.kind!=='source') return;
        const el=document.querySelector('video')!;
        el.src=media[d.sha256];
        el.currentTime=d.source.spanUs[0]/1e6;
      },
      // Test host only. No service, model or approval authority.
      onReview:async (request:any)=>{
        w.calls.push(request);
        if (w.deny) throw Error('DENIED');
        if (w.delaySnapshot) return;
        const next=structuredClone(state);
        next.decisions.push({...request,decisionRef:'review-8',revision:8});
        next.doc.project.identity.revision=8;
        if (request.action==='confirm') next.values[request.target]=request.candidate;
        setState(next);
      }
    }}}/>;
}
w.mount=(data:any)=>{
  w.calls=[]; w.locations=[];
  createRoot(document.getElementById('root')!).render(<Sample {...data}/>);
};
