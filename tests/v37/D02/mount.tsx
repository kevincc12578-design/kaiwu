import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {SvgImport,SvgImportNotes,importSvg,importD01} from '../../../apps/workbench/src/v37/studio/svg-import';
import {GraphicStudio} from '../../../apps/workbench/src/v37/studio/GraphicStudio';
import {DeliveryButtons} from '../../../apps/workbench/src/v37/studio/delivery';
import {SvgObject} from '../../../apps/workbench/src/v37/studio/ObjectInspector';
import {installTextFont,openObject,objectBounds,readOriginal,textRef,scene} from '../../../packages/graphic-engine/src/scene';
import {sha256Hex,canonicalJson} from '../../../packages/core-contracts/src/index';

const w=window as any;
w.mount=async ({file,scope,eu,doc,source,pins,planes,manifest,originalManifest}:any)=>{
  const bytes=(b64:string)=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const {font}=await installTextFont(bytes(file.data),file.label,file.license,file.hash);
  const input={doc,assets:new Map([[doc.project.assets[0].sha256,bytes(source)]]),
    payloads:new Map(),extension:{keep:'原工程'}};
  function access(revision:number) {
    return {fonts:[font],scope:{...scope,revision,eu,authorize:(kind:string,id:string)=>
      scope.grants[kind]?.includes(id) ?? false}};
  }
  function target(kind:string,sha256:string,override={}) {
    return {input,access:access(7),grant:{kind,sha256,projectId:scope.projectId,revision:7,approval:'review-1',
      sourceRef:'origin',usage:'fixture',licenseRef:'license',...override}} as any;
  }
  w.probe=async (cases:string[])=>{
    const out=[];
    const start=canonicalJson(input.doc);
    async function attempt(f:()=>Promise<unknown>) {
      try {await f();out.push('accepted');} catch(e) {out.push((e as Error).message);}
    }
    for(const s of cases){
      const b=new TextEncoder().encode(s);
      await attempt(()=>importSvg(b,target('svg',sha256Hex(b))));
    }
    const good=new TextEncoder().encode(cases[0]!);
    for(const override of [{approval:'unknown'},{projectId:'other'},{revision:6},
      {sha256:'f'.repeat(64)},{retentionUntil:'2020-01-01T00:00:00Z'}])
      await attempt(()=>importSvg(good,target('svg',sha256Hex(good),override)));
    const bad=target('svg',sha256Hex(good));
    bad.access.fonts=[];
    await attempt(()=>importSvg(good,bad));
    const files=new Map<string,Uint8Array>([['000.png',bytes(planes[1])],['001.png',bytes(planes[0])]]);
    await attempt(()=>importD01(bytes(manifest),files,target('d01',pins.d01)));
    for(const change of [{origin:{job:'unsettled'}},{revision:6},{sourceHash:'0'.repeat(64)}]){
      const next=new TextEncoder().encode(JSON.stringify({...JSON.parse(atob(manifest)),...change}));
      await attempt(()=>importD01(next,files,target('d01',sha256Hex(next))));
    }
    const raw=bytes(originalManifest);
    await attempt(()=>importD01(raw,files,target('d01',sha256Hex(raw))));
    if(start!==canonicalJson(input.doc) || input.assets.size!==1 || input.payloads.size) throw Error('mutated');
    return out;
  };
  async function prepare(candidate:any) {
    const originals=new Map();
    for(const a of candidate.doc.project.assets)
      originals.set(a.id,await readOriginal(a,candidate.assets.get(a.sha256)));
    const boardId=candidate.doc.project.boards.at(-1).id;
    const tree=scene(candidate.doc,boardId,()=>undefined);
    w.summary=Array.from(tree.nodes.values(),n=>({kind:n.layer.kind,id:n.layer.id,world:n.world,
      locked:n.locked,assets:n.layer.assetIds}));
    return {candidate,originals,boardId};
  }
  function Host(){
    const [state,set]=useState<Awaited<ReturnType<typeof prepare>>>();
    const data=state?.candidate;
    const lookup=(l:any)=>openObject(data.doc,l,canonicalJson(data.payloads.get(l.payloadRef)));
    return <>
      {!state && <SvgImport identity={doc.project.identity}
        resolveTarget={async (_,kind)=>target(kind,pins[kind])}
        onPropose={async c=>set(await prepare(c.input))}/>}
      <DeliveryButtons current={state && {input:data,boardId:state.boardId,
        access:access(data.doc.project.identity.revision),canvas:()=>document.querySelector('[data-testid=kw37-board]')}}
        authorize={()=>true} resolveAccess={()=>access(7)} onOpen={async c=>set(await prepare(c))}/>
      {state && <SvgImportNotes input={data} boardId={state.boardId}/>}
      {state && <GraphicStudio doc={data.doc} groupPayloadRef={'b'.repeat(64)}
        bounds={l=>objectBounds(lookup(l))} text={{fonts:[font],payloads:data.payloads}}
        renderLayer={l=><SvgObject payload={lookup(l)} original={state.originals.get(l.assetIds[0])}/>}
        onCommit={async ({candidate,operation})=>{
          if(operation.type!=='text') throw Error('DENIED');
          const payloads=new Map(data.payloads);
          payloads.set(textRef(operation.payload),operation.payload);
          const next=structuredClone(candidate) as any;
          next.project.identity.revision++;
          set({...state,candidate:{...data,doc:next,payloads}});
          return next;
        }}/>}
    </>;
  }
  createRoot(document.getElementById('root')!).render(<Host/>);
};
