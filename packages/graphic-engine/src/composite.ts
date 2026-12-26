import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import { openObject, saveObject } from './objects.js';
import { scene, type Box, type GraphicProject, type SceneNode } from './scene.js';
import { pixels, type Raster } from './composite/png.js';

export type { Raster };
export { decodePng, encodePng } from './composite/png.js';
export const digest=(value:unknown)=>sha256Hex(canonicalJson(value));
function check(test:unknown,code:string):asserts test {
  if(!test) throw Error(code);
}

// The host resolves this from the current authenticated revision, never from
// the candidate. allowed is a binary map in original (not board) coordinates.
export interface RedrawContext {
  doc:GraphicProject;
  scope:v37.Scope;
  target:string;
  objectJson:string;
  protectedIds:ReadonlySet<string>;
  permissionRef:string;
  allowed:Uint8Array;
}
export function checkAsset(asset:v37.Asset,scope:v37.Scope) {
  const a=v37.decode('Asset',JSON.stringify(asset),scope);
  check(a.scope.length&&a.scope.every(id=>scope.authorize('Permission',id))&&
    (!a.retentionUntil||Date.parse(a.retentionUntil)>Date.now()),'DENIED');
  check(a.mime==='image/png','CAPABILITY_GAP');
}

export function inspectRedraw(ctx:RedrawContext) {
  const {scope,target,protectedIds,permissionRef,allowed}=ctx;
  const doc=v37.decode('GraphicProject',JSON.stringify(ctx.doc),scope);
  const {project}=doc;
  const layer=project.layers.find(l=>l.id===target);
  check(layer,'UNKNOWN_LAYER');
  const node=scene(doc,layer.boardId,()=>undefined).nodes.get(target);
  check(node?.visible&&!node.locked&&!node.children.length,'LOCKED_TARGET');
  for(let n:SceneNode|undefined=node;n;n=n.parent)
    check(!protectedIds.has(n.layer.id),'LOCKED_TARGET');
  check(layer.kind==='bitmap','CAPABILITY_GAP');
  const p=openObject(doc,layer,ctx.objectJson);
  check(p.kind==='bitmap'&&layer.assetIds.length===1,'CAPABILITY_GAP');
  const asset=project.assets.find(a=>a.id===p.assetId)!;
  checkAsset(asset,scope);
  check(permissionRef&&scope.authorize('Permission',permissionRef),'DENIED');
  check(allowed instanceof Uint8Array&&allowed.length===pixels(p.pixelWidth,p.pixelHeight)&&
    allowed.every(x=>x===0||x===255),'DENIED');
  // Include all non-target layers, also ancestors, implicit locks and other boards.
  const preserve=project.layers.filter(l=>l.id!==target);
  const lockedHash=digest(preserve);
  const base=digest([doc,target,permissionRef,sha256Hex(allowed),[...protectedIds].sort()]);
  return {base,p,asset,lockedHash,layer};
}

export function rectangle(width:number,height:number,box:Box) {
  const {x,y,width:w,height:h}=box;
  check([x,y,w,h].every(Number.isSafeInteger)&&x>=0&&y>=0&&w>0&&h>0&&
    x+w<=width&&y+h<=height,'INVALID_MASK');
  const m=new Uint8Array(pixels(width,height));
  for(let row=y;row<y+h;row++) m.fill(255,row*width+x,row*width+x+w);
  return m;
}

// Two-pass Manhattan distance transform. Radius in source pixels, clipped
// only by the image edges. Never silently widen the authorized region.
export function weights(ctx:RedrawContext,mask:Uint8Array,feather:number) {
  const {p}=inspectRedraw(ctx);
  const {pixelWidth:w,pixelHeight:h,crop}=p;
  check(Number.isInteger(feather)&&feather>=0&&feather<=64&&mask instanceof Uint8Array&&
    mask.length===w*h&&mask.every(x=>x===0||x===255)&&mask.includes(255),'INVALID_MASK');
  const dist=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++) {
    dist[i]=mask[i]?0:Math.min(feather+1,i%w?dist[i-1]!+1:255,i>=w?dist[i-w]!+1:255);
  }
  for(let i=mask.length-1;i>=0;i--) {
    dist[i]=Math.min(dist[i]!,i%w<w-1?dist[i+1]!+1:255,i+w<mask.length?dist[i+w]!+1:255);
  }
  for(let i=0;i<dist.length;i++) {
    if(dist[i]!<=feather) {
      const x=i%w,y=Math.floor(i/w);
      check(ctx.allowed[i]===255&&x>=crop.x&&x<crop.x+crop.width&&
        y>=crop.y&&y<crop.y+crop.height,'DENIED');
    }
    dist[i]=Math.round(255*(1-dist[i]!/(feather+1)));
  }
  return dist;
}

function bounds(width:number,height:number,alpha:Uint8Array):Box {
  check(alpha.length===pixels(width,height),'INVALID_MASK');
  let left=width,top=height,right=-1,bottom=-1;
  for(let i=0;i<alpha.length;i++) if(alpha[i]) {
    const x=i%width,y=Math.floor(i/width);
    left=Math.min(left,x); top=Math.min(top,y);
    right=Math.max(right,x); bottom=Math.max(bottom,y);
  }
  check(right>=0,'INVALID_MASK');
  return {x:left,y:top,width:right-left+1,height:bottom-top+1};
}

// Always allocate a fresh buffer. A subarray would expose the rest of the
// source via .buffer. Holes and fully transparent samples stay zero.
export function cropReference(source:Raster,alpha:Uint8Array) {
  const box=bounds(source.width,source.height,alpha);
  check(source.data.length===alpha.length*4,'INVALID_IMAGE');
  const {width,height}=box;
  const data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=(box.y+y)*source.width+box.x+x;
    if(alpha[i]&&source.data[i*4+3])
      data.set(source.data.subarray(i*4,i*4+4),(y*width+x)*4);
  }
  return {width,height,data,box};
}

export function composite(source:Raster,alpha:Uint8Array,candidate:Raster) {
  const {width,height}=source;
  const box=bounds(width,height,alpha);
  const {data:patch,width:w,height:h}=candidate;
  check(source.data.length===alpha.length*4&&patch.length===pixels(w,h)*4,'INVALID_IMAGE');
  // gflow can return a larger image of the same aspect. Map pixel centres.
  check(w*box.height===h*box.width,'SIZE_MISMATCH');
  const data=new Uint8Array(source.data);
  const diff=new Uint8Array(alpha.length);
  let changed=0;
  for(let y=0;y<box.height;y++) for(let x=0;x<box.width;x++) {
    const i=(box.y+y)*width+box.x+x,t=alpha[i]!;
    if(!t) continue;
    const j=Math.floor((y+0.5)*h/box.height)*w+Math.floor((x+0.5)*w/box.width);
    const a=source.data[i*4+3]!*(255-t),b=patch[j*4+3]!*t;
    for(let c=0;c<4;c++) {
      const k=i*4+c,old=source.data[k]!,next=patch[j*4+c]!;
      data[k]=t===255?next:c===3?Math.round((a+b)/255):a+b?Math.round((old*a+next*b)/(a+b)):old;
      diff[i]=Math.max(diff[i]!,Math.abs(data[k]!-old));
    }
    if(diff[i]) changed++;
  }
  check(changed,'NO_CHANGE');
  return {image:{width,height,data},diff,changed};
}

export function replacement(ctx:RedrawContext,assetId:string,sha256:string) {
  const {p,layer,lockedHash}=inspectRedraw(ctx);
  check(!ctx.doc.project.assets.some(a=>a.id===assetId),'ID_REUSE');
  const payload=saveObject({...p,assetId,sha256});
  const layers=ctx.doc.project.layers.map(l=>l.id===layer.id?
    {...l,payloadRef:payload.ref,assetIds:[assetId]}:l);
  check(digest(layers.filter(l=>l.id!==layer.id))===lockedHash,'LOCKED_TARGET');
  return {target:layer.id,from:layer.payloadRef,to:payload.ref,objectJson:payload.json,assetId,sha256,lockedHash};
}
