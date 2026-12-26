import {canonicalJson,sha256Hex} from '@kaiwu/core-contracts';
import {objectRef,openObject,objectBounds,type ObjectPayload} from './objects.js';
import type {Scene,SceneNode,GraphicProject,Layer,Box} from './scene.js';

// Absolute coordinates in C05 object space. Matrices and layer opacity stay in Scene.
export type Point = [number,number];
export type Anchor = {at:Point; incoming:Point; outgoing:Point};
export type Combine = 'union'|'subtract'|'intersect'|'xor'|'mask';
export type Curve = {id:string; op:'start'|Combine; closed:boolean; points:Anchor[]};
export type PathPayload = {version:2; source:ObjectPayload; curves:Curve[]};
export type PathAction =
  | {type:'pen'; point:Point; handle?:Point; op?:Combine; id?:string}
  | {type:'close'}
  | {type:'removeLast'}
  | {type:'move'; curve:number; index:number; part:keyof Anchor; point:Point}
  | {type:'combine'; curve:number; op:Combine};

function check(ok:unknown,reason='INVALID_PATH'):asserts ok {
  if (!ok) throw Error(reason);
}
function exact(obj:object,names:string) {
  const keys=names.split(' ');
  check(obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k)));
}
function point(p:Point) {
  check(Array.isArray(p) && p.length===2 &&
    [p[0],p[1]].every(x=>Number.isFinite(x) && Math.abs(x)<=1e7));
}
function shift(p:Point,from:Point,to:Point):Point {
  return [p[0]-from[0]+to[0],p[1]-from[1]+to[1]];
}
// Integrate x dy - y dx. Three-point Gauss quadrature is exact for cubic segments.
// Reject cancelling/self-retracing contours conservatively before replacing a draft.
function validateCurve(c:Curve) {
  exact(c,'id op closed points');
  check(typeof c.id==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(c.id));
  check(typeof c.closed==='boolean' && Array.isArray(c.points) && c.points.length>0 && c.points.length<=2048);
  const seen=new Set<string>();
  for (const a of c.points) {
    exact(a,'at incoming outgoing');
    point(a.at); point(a.incoming); point(a.outgoing);
    check(!seen.has(String(a.at)),'DEGENERATE_PATH');
    seen.add(String(a.at));
  }
  if (!c.closed) return;
  check(c.points.length>=2,'DEGENERATE_PATH');
  const origin=c.points[0]!.at;
  let area=0, magnitude=0;
  const d=Math.sqrt(0.6)/2;
  for (const [i,start] of c.points.entries()) {
    const end=c.points[(i+1)%c.points.length]!;
    const seg=[start.at,start.outgoing,end.incoming,end.at];
    for (const [t,w] of [[0.5-d,5],[0.5,8],[0.5+d,5]] as const) {
      const u=1-t;
      const coord=(axis:0|1)=>{
        const [a,b,e,f]=seg.map(p=>p[axis]-origin[axis]) as [number,number,number,number];
        return [u**3*a+3*u*u*t*b+3*u*t*t*e+t**3*f,
          3*(u*u*(b-a)+2*u*t*(e-b)+t*t*(f-e))] as const;
      };
      const [x,dx]=coord(0),[y,dy]=coord(1);
      area+=w*(x*dy-y*dx)/36;
      magnitude+=w*(Math.abs(x*dy)+Math.abs(y*dx))/36;
    }
  }
  check(Math.abs(area)>Math.max(1e-8,64*Number.EPSILON*magnitude),'DEGENERATE_PATH');
}

function validate(p:PathPayload,final:boolean) {
  exact(p,'version source curves');
  check(p.version===2 && Array.isArray(p.curves) && p.curves.length<=32);
  objectRef(p.source);
  const ids=new Set<string>();
  let masking=false, count=0;
  for (const [i,c] of p.curves.entries()) {
    validateCurve(c);
    count+=c.points.length;
    check(count<=4096 && !ids.has(c.id));
    ids.add(c.id);
    check(i===0 ? c.op==='start' : ['union','subtract','intersect','xor','mask'].includes(c.op));
    if (c.op==='mask') masking=true;
    check(!masking || c.op==='mask','MASK_ORDER');
    if (!c.closed) {
      check(i===p.curves.length-1,'OPEN_PATH');
      if (final) check(i===0 && p.source.kind==='path' && c.points.length>=2,'OPEN_PATH');
    }
  }
  if (final) check(ids.size>0,'EMPTY_PATH');
}

export function beginPath(source:ObjectPayload):PathPayload {
  objectRef(source);
  return {version:2,source:structuredClone(source),curves:[]};
}

export function stepPath(current:PathPayload,action:PathAction):PathPayload {
  validate(current,false);
  const next=structuredClone(current);
  const curves=next.curves;
  let last=curves.at(-1);
  switch(action.type) {
    case 'pen': {
      if (!last || last.closed) {
        last={id:action.id??crypto.randomUUID(),op:last?(action.op??'mask'):'start',points:[],closed:false};
        curves.push(last);
      }
      const at=action.point, outgoing=action.handle??at;
      point(at); point(outgoing);
      last.points.push({at:[...at],outgoing:[...outgoing],incoming:shift(at,outgoing,at)});
      break;
    }
    case 'close':
      check(last && !last.closed,'NO_OPEN_PATH');
      last.closed=true;
      break;
    case 'removeLast':
      check(last,'EMPTY_PATH');
      curves.pop();
      break;
    case 'move': {
      const a=curves[action.curve]?.points[action.index];
      check(a && ['at','incoming','outgoing'].includes(action.part));
      point(action.point);
      if (action.part==='at') {
        a.incoming=shift(a.incoming,a.at,action.point);
        a.outgoing=shift(a.outgoing,a.at,action.point);
      }
      a[action.part]=[...action.point];
      break;
    }
    case 'combine':
      check(action.curve>0 && curves[action.curve]);
      curves[action.curve]!.op=action.op;
      break;
    default: throw Error('INVALID_PATH');
  }
  validate(next,false);
  return next;
}

export function curveData(c:Curve) {
  validateCurve(c);
  const points=c.points;
  let d='M'+points[0]!.at;
  for (let i=1;i<points.length+Number(c.closed);i++) {
    const a=points[i-1]!, b=points[i%points.length]!;
    d+=' C'+a.outgoing+' '+b.incoming+' '+b.at;
  }
  return c.closed?d+' Z':d;
}

// Ordered, immutable-by-copy vector instructions for MX06. Each mask wraps
// the previous result. Track targets use layer id and persistent contour id.
export function pathPlan(p:PathPayload) {
  validate(p,true);
  return p.curves.map(c=>({id:c.id,op:c.op,d:curveData(c),closed:c.closed}));
}

export function pathBounds(p:PathPayload):Box {
  validate(p,true);
  if (p.source.kind==='bitmap') return objectBounds(p.source);
  // Conservative control hull for selection, including any stroke.
  const points=p.curves.flatMap(c=>c.points.flatMap(a=>[a.at,a.incoming,a.outgoing]));
  const xs=points.map(q=>q[0]), ys=points.map(q=>q[1]);
  const pad=Math.max(p.source.stroke==='none'?0:p.source.strokeWidth,p.curves[0]!.closed?0:2)/2;
  const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad;
  return {x,y,width:Math.max(...xs)+pad-x,height:Math.max(...ys)+pad-y};
}

export function savePath(p:PathPayload) {
  validate(p,true);
  const json=canonicalJson(p);
  return {ref:sha256Hex(json),json};
}

export function openPath(doc:GraphicProject,layer:Layer,json:string):PathPayload {
  const p:PathPayload=JSON.parse(json);
  check(savePath(p).ref===layer.payloadRef,'RECHECK_REQUIRED');
  openObject(doc,{...layer,payloadRef:objectRef(p.source)},canonicalJson(p.source));
  return p;
}

export type PathValue=ObjectPayload|PathPayload;
export type PathChange={
  base:GraphicProject; candidate:GraphicProject; boardId:string;
  operation:{type:'path';id:string;before:PathValue;after:PathValue};
};

function sourceOf(p:PathValue) { return p.version===2?p.source:p; }
function ref(p:PathValue) { return p.version===2?savePath(p).ref:objectRef(p); }

// Only a proposal. The project service owns approval, revision and durable writes.
export function editPath(tree:Scene,id:string,before:PathValue,after:PathValue,
  baseRevision:number,protectedIds:ReadonlySet<string>):PathChange {
  const {doc,board,nodes}=tree;
  check(doc.project.identity.revision===baseRevision,'STALE_BASE');
  const node=nodes.get(id);
  check(node && node.layer.boardId===board.id,'UNKNOWN_LAYER');
  check(node.visible && !node.locked && !node.children.length,'LOCKED_TARGET');
  for(let n:SceneNode|undefined=node;n;n=n.parent)
    check(!protectedIds.has(n.layer.id),'LOCKED_TARGET');
  check(node.layer.payloadRef===ref(before),'STALE_BASE');
  const source=sourceOf(before);
  openObject(doc,{...node.layer,payloadRef:objectRef(source)},canonicalJson(source));
  check(objectRef(sourceOf(after))===objectRef(source),'SOURCE_MISMATCH');
  const payloadRef=ref(after);
  check(payloadRef!==node.layer.payloadRef,'UNCHANGED');
  const layers=doc.project.layers.map(l=>l.id===id?{...l,payloadRef}:l);
  return {base:doc,boardId:board.id,candidate:{...doc,project:{...doc.project,layers}},
    operation:structuredClone({type:'path' as const,id,before,after})};
}

export function undoPath(tree:Scene,change:PathChange,acceptedRevision:number,protectedIds:ReadonlySet<string>) {
  const {id,before,after}=change.operation;
  const base=change.base.project.identity;
  check(tree.doc.project.identity.projectId===base.projectId && tree.board.id===change.boardId &&
    acceptedRevision>base.revision,'STALE_BASE');
  return editPath(tree,id,after,before,acceptedRevision,protectedIds);
}
