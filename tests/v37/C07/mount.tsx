import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {GraphicStudio} from '../../../apps/workbench/src/v37/studio/GraphicStudio';
import {SvgObject} from '../../../apps/workbench/src/v37/studio/ObjectInspector';
import {DeliveryButtons,type GraphicInput} from '../../../apps/workbench/src/v37/studio/delivery';
import {installTextFont,openObject,objectBounds,readOriginal,textRef} from '../../../packages/graphic-engine/src/scene';
import {canonicalJson} from '../../../packages/core-contracts/src/index';

const w = window as any;
w.mount = async ({file,scope,eu,seed}:any)=>{
  const bytes = (s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const {font} = await installTextFont(bytes(file.data),file.label,file.license,file.hash);
  function access(revision:number) {
    return {fonts:[font],scope:{...scope,revision,eu,authorize:(kind:string,id:string)=>
      scope.grants[kind]?.includes(id) ?? false}};
  }
  async function prepare(input:GraphicInput) {
    const a=input.doc.project.assets[0]!;
    const original=await readOriginal(a,input.assets.get(a.sha256)!);
    return {input,original};
  }
  const start=seed && await prepare({...seed,payloads:new Map(seed.payloads),
    assets:new Map([[seed.doc.project.assets[0].sha256,bytes(seed.image)]])});
  function TestHost() {
    const [state,setState]=useState<Awaited<ReturnType<typeof prepare>>|undefined>(start);
    const input=state?.input;
    const lookup=(l:any)=>openObject(input!.doc,l,canonicalJson(input!.payloads.get(l.payloadRef)));
    return <>
      <DeliveryButtons current={input && {input,access:access(input.doc.project.identity.revision),
        boardId:'main',canvas:()=>document.querySelector('[data-testid="kw37-board"]')}}
        authorize={()=>!w.deny} resolveAccess={()=>access(scope.revision)}
        onOpen={async candidate=>setState(await prepare(candidate))}/>
      {input && <GraphicStudio doc={input.doc} groupPayloadRef={'b'.repeat(64)}
        bounds={l=>objectBounds(lookup(l))} text={{fonts:[font],payloads:input.payloads}}
        renderLayer={l=><SvgObject payload={lookup(l)} original={state?.original}/>}
        onCommit={async ({candidate,operation})=>{
          if(operation.type!=='text') throw Error('DENIED');
          const payloads=new Map(input.payloads);
          payloads.set(textRef(operation.payload),operation.payload);
          const doc=structuredClone(candidate);
          doc.project.identity.revision++;
          setState({...state!,input:{...input,doc,payloads}});
          return doc;
        }}/>}
    </>;
  }
  createRoot(document.getElementById('root')!).render(<TestHost/>);
};
