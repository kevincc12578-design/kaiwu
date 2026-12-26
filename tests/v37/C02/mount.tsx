import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../apps/workbench/src/App';
import type {GraphicProject,Layer} from '../../../packages/graphic-engine/src/scene';

const w = window as any;
const bounds = ()=>({x:0,y:0,width:60,height:32});
function render(l:Layer) {
  return <><rect width="60" height="32" rx="4" fill={l.id==='leaf'?'#165896':'#20735d'}/>
    <text x="6" y="21" fill="white" fontSize="13">图层 {l.order}</text></>;
}
function Sample() {
  const [doc,setDoc] = useState<GraphicProject>(w.initial);
  w.doc=doc;
  return <App studio={{doc, bounds, renderLayer:render, inspector:<p>本地样例</p>,
    groupPayloadRef:'c'.repeat(64), onSelection:(id,ids)=>{w.selection=[id,ids]},
    onCommit:async ({base,candidate,operation})=>{
      w.calls.push(operation);
      if(w.deny) throw Error('DENIED');
      const next = structuredClone(candidate);
      next.project.identity.revision = base.project.identity.revision+1;
      w.snapshots.push(next);
      setDoc(next);
      return next;
    }}}/>;
}
w.mount=(initial:GraphicProject)=>{
  Object.assign(w,{initial,calls:[],snapshots:[]});
  createRoot(document.getElementById('root')!).render(<Sample/>);
};
