import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../../../apps/workbench/src/App';
import { installTextFont, textRef, type TextFont } from '../../../packages/graphic-engine/src/scene';
import { apply, reopen, type Snapshot } from '../../../apps/workbench/src/v37/motion/edit';
import { lettering, posterTimeline } from '../../../apps/workbench/src/v37/motion/poster';
import { Lamp, PosterPreview, type EditorFrame } from '../../../apps/workbench/src/v37/motion/composition';

const w=window as any;
function Host({initial,font,scope,url}:{initial:Snapshot;font:TextFont;scope:any;url:string}) {
  const [snapshot,set]=useState(initial);
  const [portrait,flip]=useState(false);
  const [frame,show]=useState<EditorFrame>();
  const [still,freeze]=useState(false);
  const [missing,disconnect]=useState(false);
  const revision=snapshot.motion.revision;
  const text={fonts:[font],payloads:new Map(Object.values(lettering(font).fields).map(p=>[textRef(p),p]))};
  w.saved=snapshot;
  return <>
    <div style={{width:portrait?432:960,maxWidth:'100%',margin:'auto'}}>
      <button onClick={()=>flip(!portrait)}>切换尺寸</button>
      <button onClick={()=>freeze(!still)}>静态稿</button>
      <button onClick={()=>disconnect(!missing)}>切换配音源</button>
      <PosterPreview {...{font,snapshot,portrait,still}} audioUrl={missing?undefined:url} editorFrame={frame}/>
    </div>
    <App studio={{doc:snapshot.doc,text,bounds:()=>({x:-200,y:-190,width:400,height:380}),
      groupPayloadRef:'c'.repeat(64),renderLayer:l=>l.id==='product'?<Lamp/>:<g/>,
      onCommit:async()=>{throw Error('READ_ONLY_SAMPLE')},
      motion:{snapshot,scope:scope(revision),onFrame:(...args)=>show(args),
        onSave:async({base,candidate,operations})=>{
          if(base!==snapshot) throw Error('STALE_BASE');
          const replay=operations.reduce((s,o)=>apply(s,o,scope(revision)),base);
          if(JSON.stringify(replay)!==JSON.stringify(candidate)) throw Error('MISMATCH');
          const next=structuredClone(replay) as any;
          next.motion.revision=next.doc.project.identity.revision=revision+1;
          const accepted=reopen(JSON.stringify(next),scope(revision+1));
          set(accepted);
          return accepted;
        }}}}/>
  </>;
}
w.mount=async(initial:any,trusted:any,hash:string,asset:any,delay:boolean)=>{
  const scope=(revision:number)=>({...trusted,revision,
    authorize:(purpose:string,id:string)=>trusted.grants[purpose]?.includes(id) ?? false});
  const bytes=new Uint8Array(await (await fetch('/font')).arrayBuffer());
  const {font}=await installTextFont(bytes,'黑体','local-test-only',hash);
  const blob=await (await fetch('/voice')).blob();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),
    n=>n.toString(16).padStart(2,'0')).join('');
  const p=initial.doc.project;
  if(!p.sources.some((s:any)=>s.id==='speech')) {
    const {fields}=lettering(font);
    const coords=[[89,25],[44,92],[51,222],[48,295],[50,396],[687,256],[0,0]];
    p.layers=[...Object.keys(fields),'product','voice'].map((id,order)=>{
      const payload=fields[id as keyof typeof fields];
      return {...p.layers[0],id,order,kind:payload?'text':'path',locked:['brand','booth'].includes(id),
        assetIds:id==='voice'?['wav']:[],matrix:[1,0,0,1,...coords[order]!],
        payloadRef:payload?textRef(payload):id==='voice'?digest:'d'.repeat(64)};
    });
    Object.assign(p.boards[0],{width:960,height:540,layerIds:p.layers.map((l:any)=>l.id)});
    p.assets.push({...p.assets[0],id:'wav',mime:'audio/wav',...asset});
    p.sources.push({id:'speech',assetId:'wav',track:'audio',permissionRef:'permit',spanUs:[0,8000000]});
    p.timelines=[posterTimeline('tl','speech')];
    if(delay) p.timelines[0].tracks[2].keys[1].t+=240000;
  }
  if(p.assets.find((a:any)=>a.id==='wav').sha256!==digest) throw Error('WRONG_AUDIO');
  const snapshot=reopen(JSON.stringify(initial),scope(initial.motion.revision));
  createRoot(document.getElementById('root')!).render(
    <Host initial={snapshot} font={font} scope={scope} url={URL.createObjectURL(blob)}/>);
};
