import {createRoot} from 'react-dom/client';
import {ArtDirections} from '../../../apps/workbench/src/components/ArtDirections';
import {directions} from '../../../apps/workbench/src/v37/studio/directions';
import {evidenceRows} from '../../../apps/workbench/src/v37/studio/evidence';
import {saveBrand} from '../../../packages/brand-kit/src/policy';
import {installTextFont} from '../../../packages/graphic-engine/src/scene';
import {packGraphic,openGraphic} from '../../../packages/graphic-engine/src/archive';
import {sha256Hex,canonicalJson,hashCanonical,buildMediaBrief} from '../../../packages/core-contracts/src/index';

const w=window as any;
const bytes=(raw:string)=>Uint8Array.from(atob(raw),s=>s.charCodeAt(0));
function artwork(logo:boolean){
  const canvas=document.createElement('canvas');
  canvas.width=600;canvas.height=logo?160:510;
  const g=canvas.getContext('2d')!;
  if(logo){
    g.fillStyle='#006960';
    g.beginPath();g.moveTo(0,140);g.lineTo(70,15);g.lineTo(140,140);g.fill();
    g.fillStyle='#f4a339';g.fillRect(94,25,42,42);
    g.fillStyle='#142941';g.font='bold 94px Arial';g.fillText('ALTORA',160,115);
  } else {
    g.translate(300,255);
    const grad=g.createLinearGradient(-210,-210,200,200);
    ['#152331','#d7e4ec','#50687b','#eef5f5','#172338'].forEach((color,i)=>grad.addColorStop(i/4,color));
    function ring(r:number,color:string,width:number){
      g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
    }
    ring(185,'#183d46',72);ring(184,grad,58);ring(104,grad,45);
    for(let i=0;i<14;i++){
      g.rotate(Math.PI/7);
      g.fillStyle='#006960';g.beginPath();g.arc(0,141,14,0,Math.PI*2);g.fill();
    }
  }
  return bytes(canvas.toDataURL().split(',')[1]!);
}
w.mount=async({p,eu,pin,file,manifest,planes,audio,voice}:any)=>{
  const {font}=await installTextFont(bytes(file.data),file.label,file.license,file.hash);
  const projectId='d06-local',revision=7;
  eu.projectId=projectId;
  const grants:any={Permission:['fixture','permit'],Origin:['origin'],License:['license',file.license],
    Approval:['review-1'],Decision:['review-7'],Evidence:['correction']};
  const scope={projectId,revision,eu,authorize:(k:string,id:string)=>grants[k]?.includes(id)??false};
  const assets=new Map();
  function asset(id:string,data:Uint8Array,mime='image/png'){
    const sha256=sha256Hex(data);
    assets.set(sha256,data);
    return {id,sha256,mime,bytes:data.length,sourceRef:'origin',licenseRef:'license',scope:['fixture']};
  }
  const logo=asset('mark',artwork(true)),product=asset('bearing',artwork(false));
  const wav=asset('voice',bytes(audio),'audio/wav');
  if(wav.sha256!==voice.files[0].sha256) throw Error('A06 mismatch');
  const target=voice.draft.target;
  const {value,quote,spanUs}=voice.draft.observations[1];
  const source={id:'track',track:'audio',assetId:wav.id,permissionRef:'permit'};
  const identity={...p.identity,projectId,revision:6,inputRoot:pin.inputRoot};
  pin.projectRev=6;
  grants.KnowledgePin=[hashCanonical([projectId,pin])];
  grants.KnowledgeUse=pin.uses.map((u:any)=>hashCanonical([projectId,u]));
  const span={assetId:wav.id,sourceId:source.id,sha256:wav.sha256,target,spanUs};
  const content={...span,quote,value,tone:'correction',indices:[1]};
  const catalog={identity,pin,assets:[wav],sources:[source],fields:[{id:target,objectId:'event',current:'B-25',allowedValues:null}],
    receipts:[{...span,id:'correction',canSuggest:true,framePtsUs:[],hasAudio:true,opinion:content}]};
  const request=JSON.stringify({identity,observations:[{id:'correction',content}]});
  const oldScope={...scope,revision:6};
  const brief=buildMediaBrief(request,catalog as any,oldScope);
  const finding={id:'decision',target,kind:'confirmed',decisionRef:'review-7',value,sourceIds:['correction']};
  // Independently create a same-project two-plane local reference and its source.
  const canvas=document.createElement('canvas');
  canvas.width=600;canvas.height=510;
  const g=canvas.getContext('2d')!;
  const snapshot=()=>bytes(canvas.toDataURL().split(',')[1]!);
  g.fillStyle='#637389';g.fillRect(170,140,260,260);
  const base=snapshot();
  g.clearRect(0,0,600,510);
  g.fillStyle='#928073';g.fillRect(10,20,100,48);
  const top=snapshot();
  g.fillStyle='#637389';g.fillRect(170,140,260,260);
  const sourceAsset=asset('reference',snapshot());
  const layers=[base,top].map((data,order)=>({order,asset:{id:order?'top':'base',sha256:sha256Hex(data),
    bytes:data.length,mime:'image/png',sourceRef:'origin',licenseRef:'license',scope:['fixture']}}));
  const raw=new TextEncoder().encode(JSON.stringify({schema:'kaiwu.layers.v1',origin:'local',projectId,revision,
    source:sourceAsset.id,sourceHash:sourceAsset.sha256,layers}));
  Object.assign(p,{identity:{...identity,revision},assets:[sourceAsset,logo,product,wav],
    findings:[finding],sources:brief.sources,boards:[],layers:[],unresolved:[],timelines:[]});
  const doc={project:p,ruleDomain:'graphic',bindings:[{id:target,objectId:'event',euId:p.euRoot}]};
  const evidence:any={catalog,scope:oldScope,original:request,decisions:[]};
  evidence.decisions=[{...evidenceRows(doc as any,evidence)[0]!.request,action:'confirm',revision,decisionRef:'review-7'}];
  const context={...scope,logos:[{projectId,baseRev:revision,asset:logo,width:600,height:160}],canWrite:true,permits:()=>true};
  const library=saveBrand(context,undefined,{id:'altora',name:'阿尔拓',logoId:logo.id,logoHash:logo.sha256,
    minWidthPx:80,clearSpacePx:18,primary:'#006960',font:file.label,licenseRef:'license',usage:'fixture',expiresAt:'2099-01-01T00:00:00Z'},0);
  const input={doc,assets,payloads:new Map(),extension:{keep:'original'}};
  const ctx:any={input,access:{scope,fonts:[font]},manifest:raw,planes:new Map([['000.png',base],['001.png',top]]),
    grant:{kind:'d01',sha256:sha256Hex(raw),projectId,revision,approval:'review-1',sourceRef:'origin',licenseRef:'license',usage:'fixture'},
    brand:{context,library,id:'altora',version:1},originals:{logoPlane:'top',productPlane:'base',productId:product.id,findingId:finding.id},
    permits:(_:string,a:any,f:any)=>a.sha256===product.sha256 && f.value===value,evidence};
  const start=canonicalJson(doc);
  const briefInput={audience:'采购',medium:'展屏',title:'精密轴承'} as const;
  w.probe=async()=>{
    const errors=[];
    for(const mode of ['foreign','expired','revoked','changed','conflict','stale','denied','review','mapping','reason','pin','missing','span']){
      const c={...ctx,input:{...input,doc:structuredClone(doc),assets:new Map(assets)},access:{...ctx.access,scope:{...scope}},
        brand:{...ctx.brand,context:{...context}},grant:{...ctx.grant},originals:{...ctx.originals}};
      const project=c.input.doc.project;
      if(mode==='foreign'){
        c.manifest=bytes(manifest);
        c.grant.sha256=sha256Hex(c.manifest);
        c.planes=new Map(planes.map((s:string,i:number)=>['00'+i+'.png',bytes(s)]));
      }
      if(mode==='expired') project.assets[2].retentionUntil='2001-01-01T00:00:00Z';
      if(mode==='revoked') c.brand.context.permits=()=>false;
      if(mode==='changed') c.input.assets.set(product.sha256,new Uint8Array(4));
      if(mode==='conflict') project.unresolved=[target];
      if(mode==='stale') c.grant.revision--;
      if(mode==='denied') c.permits=()=>false;
      if(mode==='review') c.evidence={...evidence,decisions:[{...evidence.decisions[0],action:'reject'}]};
      if(mode==='missing') c.evidence=undefined;
      if(mode==='span') project.sources[0].spanUs=[0,100];
      if(mode==='mapping') c.originals.logoPlane='base';
      try{
        const d=await directions(c,briefInput);
        d.select(0,mode==='reason'?' ':'test',mode==='pin'?'old':d.pin);
        errors.push('accepted');
      }catch(e){errors.push((e as Error).message)}
    }
    const alt=await directions(ctx,{...briefInput,medium:'竖版海报',audience:'工程师'});
    if(alt.choices[0]!.board.height!==1440 || canonicalJson(doc)!==start || input.payloads.size || assets.size!==4) throw Error('rollback');
    return errors;
  };
  w.calls=0;
  createRoot(document.getElementById('root')!).render(<ArtDirections projectId={projectId} revision={revision}
    resolveContext={async()=>ctx} onLocate={(target,d)=>w.located={target,d}}
    onPropose={async proposal=>{
      w.calls++;
      const archive=packGraphic(proposal.input,ctx.access);
      const opened=openGraphic(archive,{...ctx.access,expectedSha256:sha256Hex(archive)});
      const rec=proposal.record;
      if(canonicalJson(opened.extension)!==canonicalJson(proposal.input.extension) || canonicalJson(doc)!==start) throw Error('rollback');
      w.result={rec,layers:opened.doc.project.layers,boards:opened.doc.project.boards,
        text:opened.payloads.get(opened.doc.project.layers.find(l=>l.id===rec.parameter.to)!.payloadRef),
        originals:[...assets.keys()].every(k=>sha256Hex(opened.assets.get(k)!)===k),keep:(opened.extension as any).keep};
    }}/>);
};
