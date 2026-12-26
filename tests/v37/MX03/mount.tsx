import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../apps/workbench/src/App';
import {apply,frames,reopen,type Snapshot} from '../../../apps/workbench/src/v37/motion/edit';

const w=window as any;
function Demo({initial,trusted}:{initial:Snapshot; trusted:any}) {
  const scope=(revision:number)=>({...trusted,revision,
    authorize:(purpose:string,id:string)=>trusted.grants[purpose]?.includes(id) ?? false});
  const [snap,setSnap]=useState(()=>reopen(JSON.stringify(initial),scope(initial.motion.revision)));
  const [previous,setPrevious]=useState<Snapshot>();
  const [pose,setPose]=useState({opacity:1,x:0});
  const rev=snap.motion.revision;
  function persist(candidate:Snapshot) {
    const next=structuredClone(candidate) as any;
    next.motion.revision=next.doc.project.identity.revision=rev+1;
    const accepted=reopen(JSON.stringify(next),scope(rev+1));
    setSnap(accepted);
    return accepted;
  }
  w.snapshot=snap;
  w.sample=frames(snap);
  return <App studio={{doc:snap.doc, bounds:()=>({x:0,y:-50,width:500,height:60}),
    groupPayloadRef:'c'.repeat(64),
    renderLayer:l=><text x={pose.x} opacity={pose.opacity} fontSize="50" fill="#1358b3">
      {l.id==='title'?'开物 · 夏日设计展':'06 / 18   杭州'}</text>,
    onCommit:async ({candidate})=>{setPrevious(undefined);return persist({...snap,doc:candidate}).doc},
    motion:{snapshot:snap,scope:scope(rev),
      onFrame:(t,n,values)=>{
        w.frame=n; (w.played ??= {})[n]=values;
        const value=(property:string)=>values[t.tracks.findIndex(tr=>tr.property===property)]?.value;
        setPose({x:value('x') ?? 0,opacity:value('opacity') ?? 1});
      },
      onUndo:previous && (async base=>{
        if (base!==snap || previous.motion.revision!==rev-1) throw Error('STALE_BASE');
        for(const id of snap.motion.locked) {
          const payload=(s:Snapshot)=>JSON.stringify([s.doc.project.timelines[0]!.tracks.find(t=>t.id===id),
            s.motion.clips[id],s.motion.springs[id],s.motion.locked.includes(id)]);
          if(payload(previous)!==payload(snap)) throw Error('LOCKED_TARGET');
        }
        setPrevious(undefined);
        return persist(previous);
      }),
      onSave:async ({base,candidate,operations})=>{
        if (w.deny) throw Error('DENIED');
        const replay=operations.reduce((s,op)=>apply(s,op,scope(rev)),base);
        if (JSON.stringify(replay)!==JSON.stringify(candidate)) throw Error('MISMATCH');
        setPrevious(base);
        return persist(replay);
      }}}}/>;
}
w.mount=(initial:Snapshot,trusted:any)=>createRoot(document.getElementById('root')!).render(<Demo initial={initial} trusted={trusted}/>);
