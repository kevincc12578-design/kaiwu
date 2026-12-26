import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../apps/workbench/src/App';
import {installTextFont,paintText,reopenText,type GraphicProject,type TextFont} from '../../../packages/graphic-engine/src/scene';

const w = window as any;
async function load({label,license,hash,url}:Record<string,string>) {
  const bytes = await (await fetch(url!)).arrayBuffer();
  return (await installTextFont(new Uint8Array(bytes),label!,license!,hash!)).font;
}
function Sample({initial,fonts}:{initial:any,fonts:TextFont[]}) {
  const [snapshot,setSnapshot] = useState(initial);
  const doc:GraphicProject = snapshot.doc;
  const payloads = new Map<string,unknown>(snapshot.payloads);
  w.canvas = (alpha:boolean)=>{
    const ref=doc.project.layers[1]!.payloadRef;
    const payload=reopenText(payloads.get(ref),ref,fonts);
    const canvas=document.createElement('canvas');
    canvas.width=payload.source.width;
    canvas.height=payload.source.height;
    const ctx=canvas.getContext('2d',{alpha})!;
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    paintText(ctx,payload,fonts.find(f=>f.pin.sha256===payload.font.sha256)!);
    return canvas.toDataURL();
  };
  return <App studio={{doc,text:{fonts,payloads},bounds:()=>undefined,renderLayer:()=>null,
    groupPayloadRef:'c'.repeat(64),onCommit:async change=>{
      const next=await w.persist(change);
      setSnapshot(next);
      return next.doc;
    }}}/>;
}
w.mount=async (initial:any,files:any[])=>{
  const fonts=await Promise.all(files.map(load));
  await document.fonts.ready;
  createRoot(document.getElementById('root')!).render(<Sample initial={initial} fonts={fonts}/>);
};
