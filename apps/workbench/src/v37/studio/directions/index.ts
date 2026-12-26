import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import { resolveBrand, type BrandContext } from '@kaiwu/brand-kit';
import { importD01, type ImportTarget } from '@kaiwu/graphic-engine/import-svg';
import { layoutText, objectRef, readOriginal, textRef, type Layer, type Original,
  type ObjectPayload, type TextPayload } from '@kaiwu/graphic-engine';
import { evidenceRows, type EvidenceHost } from '../evidence';

export interface DirectionContext extends ImportTarget {
  manifest: Uint8Array;
  planes: ReadonlyMap<string,Uint8Array>;
  brand: {context:BrandContext; library:string; id:string; version:number};
  // Independent host selections, never read from the reference or a reopened extension.
  originals: {logoPlane:string; productPlane:string; productId:string; findingId:string};
  permits: (usage:string, product:v37.Asset, finding:v37.Finding, sources:readonly v37.Source[])=>boolean;
  evidence?: EvidenceHost;
}
export type Brief = {audience:'采购'|'工程师'|'公众'; medium:'展屏'|'方形社媒'|'竖版海报'; title:string};
const formats = {'展屏':[1600,900],'方形社媒':[1080,1080],'竖版海报':[1080,1440]} as const;
const variants = [
  ['产品特写','用大幅产品图建立第一印象，参数放在标题下方。'],
  ['参数优先','先读关键参数，再看产品，便于快速定位。'],
  ['品牌展陈','标志与产品沿中轴排列，留出完整的品牌保护空间。']
] as const;
function check(ok:unknown, code='NEED_EVIDENCE'):asserts ok {
  if(!ok) throw Error(code);
}
const digest=(v:unknown)=>sha256Hex(canonicalJson(v));

export async function directions(c:DirectionContext, brief:Brief) {
  const {input,access:{scope,fonts},grant,brand,originals:o}=c;
  const {project:p,bindings}=input.doc;
  check(Object.hasOwn(formats,brief.medium) && ['采购','工程师','公众'].includes(brief.audience)
    && brief.title.trim() && brief.title.length<=100,'INVALID_BRIEF');
  check(brand.context.projectId===scope.projectId,'DENIED');
  check(brand.context.revision===scope.revision,'STALE_BASE');
  const split=await importD01(c.manifest,c.planes,c);
  const b=resolveBrand(brand.context,brand.library,brand.id,brand.version);
  check(b.usage===grant.usage,'DENIED');
  const font=fonts.find(f=>f.label===b.font);
  check(font,'MISSING_FONT');
  check(scope.authorize('License',font.pin.licenseRef),'DENIED');

  const planes=split.input.doc.project.layers.filter(l=>l.boardId===split.boardId && l.kind==='bitmap');
  const plane=(id:string)=>planes.find(l=>l.assetIds[0]===id);
  const logoPlane=plane(o.logoPlane), productPlane=plane(o.productPlane);
  check(logoPlane && productPlane && logoPlane!==productPlane,'INVALID_MAPPING');
  function asset(id:string) {
    const a=p.assets.find(a=>a.id===id);
    check(a && a.scope.includes(grant.usage) && scope.authorize('Origin',a.sourceRef)
      && scope.authorize('License',a.licenseRef) && (!a.retentionUntil || Date.parse(a.retentionUntil)>Date.now()),'DENIED');
    const bytes=input.assets.get(a.sha256);
    check(bytes && bytes.length===a.bytes && sha256Hex(bytes)===a.sha256,'ASSET_MISMATCH');
    return {a,bytes};
  }
  const logo=asset(b.logoId), product=asset(o.productId);
  check(digest(logo.a)===b.assetDigest && product.a.sha256!==b.logoHash,'ASSET_MISMATCH');
  const f=p.findings.find(f=>f.id===o.findingId);
  check(f?.kind==='confirmed' && f.value?.trim() && f.decisionRef && f.sourceIds.length);
  check(!p.unresolved.includes(f.target) && !p.findings.some(other=>other.target===f.target &&
    other.kind==='confirmed' && other.id!==f.id),'CONFLICT');
  const binding=bindings.find(a=>a.id===f.target);
  check(binding && scope.authorize('Decision',f.decisionRef),'DENIED');
  const sources=f.sourceIds.map(id=>{
    const s=p.sources.find(s=>s.id===id);
    check(s && scope.authorize('Permission',s.permissionRef),'DENIED');
    asset(s.assetId);
    return s;
  });
  check(c.permits(grant.usage,product.a,f,sources)===true,'DENIED');
  if(sources.some(s=>s.track==='audio'||s.track==='video')) check(c.evidence);
  if(c.evidence) {
    const row=evidenceRows(input.doc,c.evidence).find(r=>r.request.target===f.target);
    check(row?.decision?.action==='confirm' && row.decision.decisionRef===f.decisionRef &&
      row.request.candidate===f.value && canonicalJson(row.request.sourceIds)===canonicalJson(f.sourceIds),'RECHECK_REQUIRED');
    for(const {source} of row.sources) {
      const current=sources.find(s=>s.id===source.id);
      const original=c.evidence.catalog.assets.find(a=>a.id===source.assetId);
      check(current && original && canonicalJson(current)===canonicalJson(source) &&
        original.sha256===asset(current.assetId).a.sha256,'RECHECK_REQUIRED');
    }
  }
  const [mark,photo]=await Promise.all([readOriginal(logo.a,logo.bytes),readOriginal(product.a,product.bytes)]);
  check(mark.pixelWidth===b.logoWidth && mark.pixelHeight===b.logoHeight,'LOGO_CHANGED');
  const [w,h]=formats[brief.medium];
  const pin=digest({brief,brand:b,doc:input.doc,manifest:split.sha256,originals:o,font:font.pin,grant});
  const parameter=f.value!;
  const technical=brief.audience==='工程师', buyer=brief.audience==='采购';
  const forkId=(board:string,plane:Layer)=>board+'.'+plane.id;
  const choices=variants.map(([name,description],index)=>{
    const boardId='direction.'+pin.slice(0,16)+'.'+index;
    const layers:Layer[]=[];
    const payloads=new Map<string,ObjectPayload|TextPayload>();
    const add=(role:string,x:number,y:number,value:ObjectPayload|TextPayload,plane?:Layer)=>{
      const text='format' in value;
      const ref=text ? textRef(value) : objectRef(value);
      payloads.set(ref,value);
      const field=role==='parameter';
      // Fork mapped planes onto the new board. Never use their pixels for the protected originals.
      layers.push({id:plane?forkId(boardId,plane):boardId+'.'+role,boardId,order:layers.length,parentId:null,
        euId:field ? binding.euId : p.euRoot,kind:text?'text':value.kind,
        matrix:[1,0,0,1,x,y],opacity:1,visible:true,locked:!!plane || field,payloadRef:ref,
        assetIds:!text && value.kind==='bitmap'?[value.assetId]:[],businessRefs:field?[f.id]:[]});
    }
    function rect(role:string,x:number,y:number,width:number,height:number,fill:string) {
      add(role,x*w,y*h,{kind:'path',version:1,shape:'rect',stroke:'none',strokeWidth:0,fill,width:w*width,height:h*height});
    }
    function image(role:string,a:Original,plane:Layer,x:number,y:number,width:number,height:number) {
      const {assetId,sha256,pixelWidth,pixelHeight}=a;
      const scale=Math.min(width*w/pixelWidth,height*h/pixelHeight);
      const dw=pixelWidth*scale, dh=pixelHeight*scale;
      if(role==='logo') check(dw>=b.minWidthPx && b.clearSpacePx<=Math.min(.04*w,.025*h),'BRAND_SPACE');
      add(role,(x+width/2)*w-dw/2,(y+height/2)*h-dh/2,{kind:'bitmap',version:1,
        assetId,sha256,pixelWidth,pixelHeight,width:dw,height:dh,crop:{x:0,y:0,width:pixelWidth,height:pixelHeight}},plane);
    }
    function label(role:string,text:string,x:number,y:number,width:number,size:number,center=false) {
      for(let px=Math.floor(size*h);px>=18;px--){
        const value=layoutText({text,fontHash:font!.pin.sha256,size:px,width:w*width,height:px*1.3,
          lineHeight:px*1.3,tracking:0,align:center?'center':'left',color:'#172338'},font!);
        if(!value.issues.length && value.lines.length===1 && value.lines[0]!.end===text.length){
          add(role,x*w,y*h,value);
          return;
        }
      }
      throw Error('TEXT_DOES_NOT_FIT');
    }
    rect('paper',0,0,1,1,'#FFFFFF');
    const spec=technical ? .066:buyer ? .055:.041;
    if(index===0){
      rect('field',.49,0,.51,1,'#EDF1F6');
      rect('accent',.06,.37,.08,.012,b.primary);
      image('logo',mark,logoPlane,.06,.06,.17,.09);
      image('product',photo,productPlane,.51,.08,.47,.84);
      label('title',brief.title,.06,.42,.40,technical ? .06:.085);
      label('parameter',parameter,.06,.58,.40,spec);
    } else if(index===1){
      rect('rail',0,0,.018,1,b.primary);
      image('logo',mark,logoPlane,.76,.055,.18,.10);
      label('parameter',parameter,.07,.18,.86,spec*1.8);
      rect('accent',.07,.36,.86,.006,b.primary);
      label('title',brief.title,.07,.48,.33,.051);
      image('product',photo,productPlane,.42,.40,.51,.55);
    } else {
      rect('accent',0,.985,1,.015,b.primary);
      image('logo',mark,logoPlane,.35,.04,.30,.12);
      label('title',brief.title,.08,.20,.84,buyer ? .064:.075,true);
      image('product',photo,productPlane,.10,.32,.80,.46);
      label('parameter',parameter,.08,.83,.84,spec,true);
    }
    const board:v37.Board={...split.input.doc.project.boards.at(-1)!,id:boardId,width:w,height:h,layerIds:layers.map(l=>l.id)};
    return {board,layers,payloads,name,description};
  });
  const select=(index:number,reason:string,expectedPin:string)=>{
    check(pin===expectedPin,'STALE_BASE');
    const choice=choices[index];
    check(choice && reason.trim() && reason.length<=500,'NEED_REASON');
    const {board,layers,payloads}=choice;
    const {doc,extension}=split.input;
    const record={version:1,pin,brief,brandId:b.id,brandVersion:b.version,usage:b.usage,
      baseRev:p.identity.revision,splitBoard:split.boardId,manifest:split.sha256,boardId:board.id,index,reason:reason.trim(),
      logo:{from:logoPlane.id,to:forkId(board.id,logoPlane),asset:b.logoId},
      product:{from:productPlane.id,to:forkId(board.id,productPlane),asset:o.productId},
      parameter:{to:board.id+'.parameter',findingId:f.id,sourceIds:f.sourceIds,decisionRef:f.decisionRef}};
    const key='kw37.'+board.id;
    check(!Object.hasOwn(extension as object,key),'EXTENSION_CONFLICT');
    const next=v37.decode('GraphicProject',canonicalJson({...doc,project:{...doc.project,
      boards:[...doc.project.boards,board],layers:[...doc.project.layers,...layers]}}),scope);
    return {record,input:{...split.input,doc:next,payloads:new Map([...split.input.payloads,...payloads]),
      extension:{...extension as object,[key]:record}}};
  }
  const sourceHashes=new Map(sources.map(s=>[s.id,asset(s.assetId).a.sha256]));
  return {pin,sourceHashes,choices,mark,photo,brand:b,parameter,sources,target:f.target,select};
}
export type Directions=Awaited<ReturnType<typeof directions>>;
export type DirectionProposal=ReturnType<Directions['select']>;
