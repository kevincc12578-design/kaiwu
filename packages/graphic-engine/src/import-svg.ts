import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import type { GraphicAccess, GraphicInput } from './archive.js';
import { layoutText, objectRef, textRef, type Layer, type ObjectPayload } from './scene.js';
import { dimensions } from './import-svg/bitmap.js';
import { check, color, embedded, frame, matrix, parseSvg, positive, scalar, transform } from './import-svg/parse.js';

type DraftLayer = {-readonly [K in keyof Layer]: Layer[K]};

export interface ImportTarget {
  input: GraphicInput;
  access: GraphicAccess;
  /** From the service, never derived from an untrusted file. SHA pins SVG or D01 manifest bytes. */
  grant: {
    kind:'svg'|'d01';
    projectId:string;
    revision:number;
    sha256:string;
    approval:string;
    sourceRef:string;
    licenseRef:string;
    usage:string;
    retentionUntil?:string;
  };
}
export type ImportNote = {layerId:string; reason:string; readOnly:boolean};
export interface LayerCandidate {
  input:GraphicInput;
  boardId:string;
  notes:ImportNote[];
  sha256:string;
}

function draft(target:ImportTarget, kind:'svg'|'d01', bytes:Uint8Array) {
  const {input,access:{scope},grant}=target;
  const {project}=input.doc;
  const {projectId,revision}=project.identity;
  check(projectId===grant.projectId && scope.projectId===projectId,'DENIED');
  check(revision===grant.revision && revision===scope.revision,'STALE_BASE');
  check(project.euRoot!=='eu.manual.poster.v1','UNSUPPORTED_PROJECT');
  const sha256=sha256Hex(bytes);
  check(grant.kind===kind && grant.sha256===sha256 && scope.authorize('Approval',grant.approval) &&
    scope.authorize('Origin',grant.sourceRef) && scope.authorize('License',grant.licenseRef) &&
    scope.authorize('Permission',grant.usage) &&
    (grant.retentionUntil===undefined || Date.parse(grant.retentionUntil)>Date.now()),'DENIED');
  const boardId=kind+'.'+sha256.slice(0,16);
  check(!project.boards.some(b=>b.id===boardId),'DUPLICATE_ID');
  const layers:Layer[]=[], notes:ImportNote[]=[];
  const payloads=new Map(input.payloads), assets=new Map(input.assets);
  const originals=[...project.assets];
  const groupRef=sha256Hex('kw37.group');
  function add(parentId:string|null,m:DOMMatrix) {
    const layer:DraftLayer={id:boardId+'.'+layers.length,euId:project.euRoot,boardId,
      order:layers.length,parentId,kind:'group',matrix:matrix(m),opacity:1,visible:true,
      locked:false,payloadRef:groupRef,assetIds:[],businessRefs:[]};
    layers.push(layer);
    return layer;
  }
  function note(layer:DraftLayer,reason:string,readOnly=false) {
    notes.push({layerId:layer.id,reason,readOnly});
    if(readOnly) layer.locked=true;
  }
  function object(layer:DraftLayer,payload:ObjectPayload) {
    layer.kind=payload.kind;
    layer.payloadRef=objectRef(payload);
    payloads.set(layer.payloadRef,payload);
  }
  let remaining=64<<20, budget=128<<20;
  async function image(layer:DraftLayer,data:Uint8Array,mime:string,source?:v37.Asset) {
    budget-=data.length;
    check(budget>=0,'SIZE_LIMIT');
    const hash=sha256Hex(data);
    const asset:v37.Asset=source ?? {id:layer.id+'.image',sha256:hash,bytes:data.length,mime,
      sourceRef:grant.sourceRef,licenseRef:grant.licenseRef,scope:[grant.usage],
      ...(grant.retentionUntil ? {retentionUntil:grant.retentionUntil} : {})};
    check(asset.sha256===hash && asset.bytes===data.length && asset.mime===mime,'ASSET_MISMATCH');
    check(asset.scope.includes(grant.usage) && scope.authorize('License',asset.licenseRef) &&
      scope.authorize('Origin',asset.sourceRef) &&
      (asset.retentionUntil===undefined || Date.parse(asset.retentionUntil)>Date.now()),'DENIED');
    const size=await dimensions(data,mime,remaining);
    remaining-=size.width*size.height;
    check(!assets.has(hash) || sha256Hex(assets.get(hash)!)===hash,'ASSET_MISMATCH');
    originals.push(asset);
    assets.set(hash,data);
    layer.assetIds=[asset.id];
    return {version:1 as const,kind:'bitmap' as const,assetId:asset.id,sha256:hash,
      pixelWidth:size.width,pixelHeight:size.height,...size,crop:{x:0,y:0,...size}};
  }
  function finish(width:number,height:number):LayerCandidate {
    check(layers.some(l=>l.kind!=='group'),'NO_SUPPORTED_LAYERS');
    const board:v37.Board={id:boardId,width,height,unit:'px',dpi:96,safe:[0,0,0,0],
      bleed:[0,0,0,0],layerIds:layers.map(l=>l.id)};
    const doc=v37.decode('GraphicProject',canonicalJson({...input.doc,project:{...project,
      boards:[...project.boards,board],layers:[...project.layers,...layers],assets:originals}}),scope);
    const ext=input.extension===undefined ? {} : input.extension;
    check(ext && typeof ext==='object' && Object.getPrototypeOf(ext)===Object.prototype,'EXTENSION_CONFLICT');
    const key='kw37.import.'+boardId;
    check(!Object.hasOwn(ext,key),'EXTENSION_CONFLICT');
    const extension={...ext,[key]:{version:1,kind,sha256,boardId,sourceRef:grant.sourceRef,notes}};
    return {input:{doc,payloads,assets,extension},boardId,sha256,notes};
  }
  return {add,note,object,image,payloads,finish};
}

const inherited=['fill','stroke','stroke-width','font-family','font-size','letter-spacing','text-anchor'];
const local=['opacity','display','visibility'];
const geometry:Record<string,string[]>={
  svg:['width','height','viewBox','preserveAspectRatio'],g:[],
  text:['x','y'],rect:['x','y','width','height'],circle:['cx','cy','r'],
  ellipse:['cx','cy','rx','ry'],image:['x','y','width','height','href','preserveAspectRatio'],
  path:['d'],
};

function presentation(el:Element,parent:Map<string,string>) {
  const values=new Map(parent);
  for(const name of local) values.delete(name);
  const ignored=new Set<string>();
  for(const attr of el.attributes) {
    const name=attr.localName;
    if(inherited.includes(name) || local.includes(name)) values.set(name,attr.value);
    else if(attr.namespaceURI!=='http://www.w3.org/2000/xmlns/' &&
      !['id','style','transform'].includes(name) &&
      !(Object.hasOwn(geometry,el.localName) && geometry[el.localName]!.includes(name))) ignored.add(name);
  }
  for(const decl of (el.getAttribute('style') ?? '').split(';')) {
    if(!decl.trim()) continue;
    const [key,value,...tail]=decl.split(':').map(s=>s.trim());
    check(key && value && !tail.length && /^[a-z-]+$/i.test(key),'UNSAFE_SVG');
    if(inherited.includes(key) || local.includes(key)) values.set(key,value);
    else ignored.add(key);
  }
  return {values,ignored};
}

/** Build an isolated, same-revision candidate. No URL fetches, writes, approval or retries. */
export async function importSvg(source:Uint8Array,target:ImportTarget):Promise<LayerCandidate> {
  check(source.length<=12<<20,'SIZE_LIMIT');
  const bytes=new Uint8Array(source);
  const d=draft(target,'svg',bytes);
  const root=parseSvg(bytes);
  const {m:viewport,width,height}=frame(root);
  let textBudget=100000, rasterBudget=16<<20;
  async function visit(el:Element,parentId:string|null,parent:DOMMatrix,style:Map<string,string>) {
    const tag=el.localName;
    if(['title','desc','metadata'].includes(tag)) return;
    const n=(name:string,fallback=0)=>scalar(el.getAttribute(name) ?? String(fallback));
    let m=transform(el.getAttribute('transform') ?? '');
    if(el===root) m=m.multiply(viewport);
    const world=parent.multiply(m);
    matrix(world);
    const layer=d.add(parentId,m);
    const {values,ignored}=presentation(el,style);
    const get=(name:string,fallback:string)=>values.get(name) ?? fallback;
    layer.opacity=scalar(get('opacity','1'));
    layer.visible=get('display','inline')!=='none' && get('visibility','visible')==='visible';
    if(ignored.size) d.note(layer,'未还原属性 '+[...ignored].join('、'));
    if(el===root || tag==='g'){
      for(const child of el.children) await visit(child,layer.id,world,values);
      return;
    }
    const simpleSpans=tag==='text' && Array.from(el.children).every(c=>
      c.localName==='tspan' && !c.children.length && !c.attributes.length);
    if(!Object.hasOwn(geometry,tag) || tag==='svg' || (el.children.length && !simpleSpans)) {
      d.note(layer,tag+' 暂不支持该结构，仅保留空组位置',true);
      return;
    }
    let x=n('x'),y=n('y');
    if(tag==='image') {
      const {bytes,mime}=embedded(el);
      const bitmap=await d.image(layer,bytes,mime);
      const w=positive(n('width',bitmap.width)), h=positive(n('height',bitmap.height));
      const mode=el.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet';
      check(['none','xMidYMid','xMidYMid meet'].includes(mode),'UNSUPPORTED_ASPECT');
      const s=Math.min(w/bitmap.width,h/bitmap.height);
      bitmap.width=mode==='none' ? w : bitmap.width*s;
      bitmap.height=mode==='none' ? h : bitmap.height*s;
      x+=(w-bitmap.width)/2;
      y+=(h-bitmap.height)/2;
      d.object(layer,bitmap);
    } else {
      const fill=color(get('fill','#000000')),stroke=color(get('stroke','none'));
      const strokeWidth=scalar(get('stroke-width','1'));
      check(strokeWidth>=0);
      if(tag==='text') {
        const text=(el.textContent ?? '').replace(/[\t\n\r ]+/g,' ').trim();
        textBudget-=text.length;
        check(textBudget>=0,'SIZE_LIMIT');
        const family=get('font-family','').split(',')[0]!.trim().replace(/^['"]|['"]$/g,'');
        const {fonts,scope}=target.access;
        const exact=fonts.find(f=>f.label===family);
        const font=exact ?? fonts[0];
        check(font,'MISSING_FONT');
        check(scope.authorize('License',font.pin.licenseRef),'DENIED');
        if(!exact) d.note(layer,'缺少字体 '+(family||'（未指定）')+'，暂用 '+font.label);
        if(stroke!=='none') d.note(layer,'文字描边未还原');
        check(fill!=='none','UNSUPPORTED_COLOR');
        const size=scalar(get('font-size','16'));
        const anchor=get('text-anchor','start');
        check(['start','middle','end'].includes(anchor));
        const source={text,fontHash:font.pin.sha256,size,lineHeight:size*1.4,
          tracking:scalar(get('letter-spacing','0')),color:fill,width:1e6,height:size*1.4,
          align:anchor==='start' ? 'left' as const : anchor==='middle' ? 'center' as const : 'right' as const};
        const measured=layoutText(source,font);
        source.width=Math.min(1e6,Math.max(size*4,(measured.lines[0]?.width ?? 0)+size*2));
        const payload=layoutText(source,font);
        x-=source.width*(anchor==='middle' ? .5 : anchor==='end' ? 1 : 0);
        y-=payload.lines[0]?.baseline ?? 0;
        for(const issue of new Set(payload.issues.map(i=>i.code))) d.note(layer,'文字待复核 '+issue);
        layer.kind='text';
        layer.payloadRef=textRef(payload);
        d.payloads.set(layer.payloadRef,payload);
      } else if(tag==='path') {
        // A bounded, board-clipped plate preserves simple path appearance without embedding XML.
        const path=el.getAttribute('d') ?? '';
        check(/^\s*[Mm][0-9eE.,\s+\-MmLlHhVvCcSsQqTtAaZz]+$/.test(path));
        const canvas=document.createElement('canvas');
        rasterBudget-=Math.ceil(width)*Math.ceil(height);
        check(rasterBudget>=0,'SIZE_LIMIT');
        canvas.width=Math.ceil(width);
        canvas.height=Math.ceil(height);
        const ctx=canvas.getContext('2d');
        check(ctx,'CAPABILITY_GAP');
        ctx.setTransform(world);
        const shape=new Path2D(path);
        if(fill!=='none'){ctx.fillStyle=fill;ctx.fill(shape);}
        if(stroke!=='none' && strokeWidth>0){ctx.strokeStyle=stroke;ctx.lineWidth=strokeWidth;ctx.stroke(shape);}
        // Crop the transparent surround so a locked plate cannot intercept the whole board.
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        let left=canvas.width,top=canvas.height,right=-1,bottom=-1;
        for(let j=0,k=3;j<canvas.height;j++) for(let i=0;i<canvas.width;i++,k+=4) {
          if(!pixels[k]) continue;
          left=Math.min(left,i); top=Math.min(top,j);
          right=Math.max(right,i); bottom=Math.max(bottom,j);
        }
        if(right<0) {
          d.note(layer,'自由路径无可见像素，仅保留空组位置',true);
          return;
        }
        const plate=document.createElement('canvas');
        plate.width=right-left+1;
        plate.height=bottom-top+1;
        plate.getContext('2d')!.drawImage(canvas,-left,-top);
        const blob=await new Promise<Blob|null>(resolve=>plate.toBlob(resolve,'image/png'));
        check(blob,'INVALID_IMAGE');
        d.object(layer,await d.image(layer,new Uint8Array(await blob.arrayBuffer()),'image/png'));
        m=parent.inverse().translate(left,top);
        d.note(layer,'自由路径按画板裁切并栅格化，节点不可编辑，请核对轮廓',true);
      } else {
        const rect=tag==='rect';
        const rx=n(tag==='circle'?'r':'rx'), ry=n(tag==='circle'?'r':'ry');
        if(!rect){x=n('cx')-rx;y=n('cy')-ry;}
        d.object(layer,{version:1,kind:'path',shape:rect?'rect':'ellipse',fill,stroke,strokeWidth,
          width:positive(rect?n('width'):rx*2),height:positive(rect?n('height'):ry*2)});
      }
    }
    layer.matrix=matrix(m.translate(x,y));
    matrix(parent.multiply(m.translate(x,y)));
  }
  await visit(root,null,new DOMMatrix(),new Map());
  return d.finish(width,height);
}

// Local D01 files only, after service validation of the split and approval of the exact manifest.
// A received/unknown job must go through the ledger; never turn it into a local import here.
export async function importD01(manifest:Uint8Array,files:ReadonlyMap<string,Uint8Array>,target:ImportTarget) {
  check(manifest.length<=1<<20,'SIZE_LIMIT');
  const bytes=new Uint8Array(manifest);
  const d=draft(target,'d01',bytes);
  const m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const {input,grant,access:{scope}}=target;
  check(m?.schema==='kaiwu.layers.v1' && m.projectId===scope.projectId,'DENIED');
  check(m.origin==='local','RECONCILE');
  check(m.revision===scope.revision,'STALE_BASE');
  check(Array.isArray(m.layers) && m.layers.length>=2 && m.layers.length<=64,'INVALID_COUNT');
  check(files.size===m.layers.length,'INVALID_COUNT');
  const source=input.doc.project.assets.find(a=>a.id===m.source);
  check(source && source.sha256===m.sourceHash && source.mime==='image/png','ASSET_MISMATCH');
  check(source.scope.includes(grant.usage) && scope.authorize('Origin',source.sourceRef) &&
    scope.authorize('License',source.licenseRef) &&
    (!source.retentionUntil || Date.parse(source.retentionUntil)>Date.now()),'DENIED');
  const original=input.assets.get(source.sha256);
  check(original && original.length===source.bytes && original.length<=50<<20 &&
    sha256Hex(original)===source.sha256,'ASSET_MISMATCH');
  const {width,height}=await dimensions(original,source.mime,16<<20);
  const group=d.add(null,new DOMMatrix());
  for(const [index,item] of m.layers.entries()){
    check(item?.order===index,'INVALID_ORDER');
    const asset=v37.decode('Asset',canonicalJson(item.asset),scope);
    const plane=files.get(String(index).padStart(3,'0')+'.png');
    check(plane && plane.length<=50<<20 && plane[24]===8 && plane[25]===6,'INVALID_IMAGE');
    const layer=d.add(group.id,new DOMMatrix());
    const bitmap=await d.image(layer, new Uint8Array(plane),'image/png',asset);
    check(bitmap.width===width && bitmap.height===height,'CANVAS_MISMATCH');
    d.object(layer,bitmap);
  }
  return d.finish(width,height);
}
