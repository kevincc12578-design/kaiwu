import {openGraphic,packGraphic} from '../../../packages/graphic-engine/src/archive';
import {installTextFont} from '../../../packages/graphic-engine/src/scene';
import {prepareMovie} from '../../../apps/workbench/src/v37/motion/export';
import {canonicalJson,sha256Hex} from '../../../packages/core-contracts/src/index';

const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const w=window as any;
w.init=async({f,scope,zip}:any)=>{
  const {font}=await installTextFont(decode(f.bytes),f.label,f.license,f.hash);
  const access={fonts:[font],scope:{...scope,authorize:(k:string,id:string)=>scope.grants[k]?.includes(id)??false}};
  const original=openGraphic(decode(zip),access);
  const controller=new AbortController();
  w.revoke=()=>controller.abort();
  w.prepare=async({runtime,pins,variant}:any)=>{
    // Same separate project and synthetic decision as L11/prepare.mjs.
    const identity=runtime.identity;
    const grant={projectId:identity.projectId,revision:7,sourceId:'stage.voice',
      assetSha256:pins.voice,replaySha256:pins.voice,spanUs:[0,2000000] as const,
      revoked:controller.signal,approvalRef:'isolated-test',expiresAt:Date.now()+120000};
    if (variant==='original') return prepareMovie({input:original,access,font},'wide',runtime,pins.manifestSha256,grant);
    const input=structuredClone(original) as any;
    const p=input.doc.project;
    p.identity=identity;
    p.unresolved=[];
    Object.assign(p.findings[0],{kind:'confirmed',decisionRef:'test-1',value:'2027.03.18'});
    input.extension.variants.projectId=identity.projectId;
    for (const entry of input.extension.typography) {
      entry.data.projectId=identity.projectId;
      entry.ref=sha256Hex(canonicalJson(entry.data));
    }
    const local={fonts:[font],scope:{...access.scope,projectId:identity.projectId,
      eu:{...scope.eu,projectId:identity.projectId},
      authorize:(k:string,id:string)=>k==='Decision'?id==='test-1':access.scope.authorize(k,id)}};
    p.timelines=[{id:'mx09',durationUs:variant==='clock'?2100000:2000000,clock:'offline',
      fps:{num:30000,den:1001},markers:[{id:'date',atUs:1000000,source:'manual'}],
      tracks:[{target:'wide-image',property:'x',id:'enter',channel:'visual',priority:0,onReduce:'still',
        interpolation:'smoothstep',keys:[{t:0,v:0},{t:900000,v:variant==='unsafe'?500:14},{t:1800000,v:0}]}]}];
    const bytes=packGraphic(input,local);
    const reopened=openGraphic(bytes,local);
    if (variant==='stale') local.scope.revision++;
    const movie=await prepareMovie({input:reopened,access:local,font},'wide',runtime,pins.manifestSha256,grant);
    w.project=await new Promise(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(new Blob([new Uint8Array(bytes)]));
    });
    return movie;
  };
};
