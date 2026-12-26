import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {GraphicStudio} from '../../../apps/workbench/src/v37/studio/GraphicStudio';
import {ObjectInspector,SvgObject} from '../../../apps/workbench/src/v37/studio/ObjectInspector';
import {scene,type Layer} from '../../../packages/graphic-engine/src/scene';
import {editObject,objectBounds,objectRef,openObject,readOriginal,saveObject,undoObject,
  type ObjectChange} from '../../../packages/graphic-engine/src/objects';
import {sha256Hex} from '../../../packages/core-contracts/src/index';

const w = window as any;
w.mount = async (data:any)=>{
  const {doc,records} = data;
  const canvas = document.createElement('canvas');
  canvas.width=120; canvas.height=80;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#164353'; ctx.fillRect(0,0,120,80);
  ctx.fillStyle='#f4af51'; ctx.fillRect(60,0,60,80);
  ctx.fillStyle='#e9f7f3'; ctx.beginPath(); ctx.arc(80,40,16,0,2*Math.PI); ctx.fill();
  const source=data.source ?? canvas.toDataURL().split(',')[1];
  const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0));
  const asset=doc.project.assets[0];
  const [,image,shape]=doc.project.layers;
  if (!data.source) {
    Object.assign(asset,{sha256:sha256Hex(bytes),bytes:bytes.length});
    const bitmap=saveObject({kind:'bitmap',version:1,assetId:asset.id,sha256:asset.sha256,
      width:240,height:160,pixelWidth:120,pixelHeight:80,crop:{x:0,y:0,width:120,height:80}});
    const path=saveObject({kind:'path',version:1,shape:'rect',width:140,height:120,
      fill:'#1558a3',stroke:'#123763',strokeWidth:4});
    records[bitmap.ref]=bitmap.json; records[path.ref]=path.json;
    image.payloadRef=bitmap.ref; shape.payloadRef=path.ref;
  }
  const original=await readOriginal(asset,bytes);
  const failures:string[]=[];
  async function rejects(code:string,action:()=>unknown) {
    try { await action(); } catch(e) {
      if (e instanceof Error && e.message===code) { failures.push(code); return; }
      throw e;
    }
    throw Error('Expected '+code);
  }
  const p=openObject(doc,image,records[image.payloadRef]);
  const tree=scene(doc,'main',()=>undefined);
  const rev=doc.project.identity.revision;
  const state={payload:p,matrix:image.matrix,opacity:1};
  const locks=new Set<string>();
  await rejects('ASSET_MISMATCH',()=>readOriginal(asset,bytes.map(x=>x^1)));
  await rejects('RECHECK_REQUIRED',()=>openObject(doc,image,JSON.stringify({...p,width:123})));
  await rejects('INVALID_OBJECT',()=>objectRef({...p,width:0}));
  await rejects('LOCKED_TARGET',()=>editObject(tree,image.id,p,state,rev,new Set(['group'])));
  const locked=structuredClone(doc);
  locked.project.layers[0].locked=true;
  await rejects('LOCKED_TARGET',()=>editObject(scene(locked,'main',()=>undefined),image.id,p,state,rev,locks));
  await rejects('STALE_BASE',()=>editObject(tree,image.id,p,state,rev-1,locks));
  await rejects('INVALID_TRANSFORM',()=>editObject(tree,image.id,p,{...state,matrix:[0,0,0,0,0,0]},rev,locks));
  if (p.kind==='bitmap') {
    const swapped={...p,sha256:'0'.repeat(64)};
    await rejects('ASSET_MISMATCH',()=>editObject(tree,image.id,p,{...state,payload:swapped},rev,locks));
  }
  const change=editObject(tree,image.id,p,{...state,opacity:0.4},rev,locks);
  const accepted=structuredClone(change.candidate);
  accepted.project.identity.revision++;
  const updated=scene(accepted,'main',()=>undefined);
  await rejects('STALE_BASE',()=>undoObject(updated,change,rev,locks));
  await rejects('LOCKED_TARGET',()=>undoObject(updated,change,rev+1,new Set([image.id])));
  w.failures=failures;
  function Harness(){
    const [current,setDoc]=useState(doc);
    const [id,select]=useState('');
    const [history,setHistory]=useState<ObjectChange[]>([]);
    const lookup=(l:Layer)=>openObject(current,l,records[l.payloadRef]);
    const bounds=(l:Layer)=>objectBounds(lookup(l));
    const tree=scene(current,'main',bounds);
    const target=tree.nodes.get(id);
    w.snapshot=()=>({doc:current,records,source:btoa(String.fromCharCode(...bytes))});
    async function commit(change:ObjectChange,undo=false) {
      if(w.deny) throw Error('DENIED');
      const saved=saveObject(change.operation.after.payload);
      records[saved.ref]=saved.json;
      const next=structuredClone(change.candidate);
      next.project.identity.revision++;
      setHistory(undo?history.slice(0,-1):[...history,change]);
      setDoc(next);
    }
    const last=history.at(-1);
    return <GraphicStudio doc={current} groupPayloadRef={'b'.repeat(64)} bounds={bounds}
      renderLayer={l=><SvgObject payload={lookup(l)} original={original}/>}
      onSelection={(_,ids)=>select(ids[0]??'')} onCommit={async()=>{throw Error('DENIED')}}
      inspector={target && target.layer.kind!=='group' ?
        <ObjectInspector tree={tree} id={id} payload={lookup(target.layer)} protectedIds={locks}
          commit={commit} minimumPpi={40} undoSaved={last?.operation.id===id ?
            ()=>commit(undoObject(tree,last,current.project.identity.revision,locks),true) : undefined}/> : <p>选择图片或形状</p>}/>;
  }
  createRoot(document.getElementById('root')!).render(<Harness/>);
};
