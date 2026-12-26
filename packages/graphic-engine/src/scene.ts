import type { v37 } from '@kaiwu/core-contracts';
import { textRef, type TextPayload } from './text.js';
export * from './text.js';
export * from './objects.js';

type GraphicProject = v37.GraphicProject;
type Layer = v37.Layer;

export type { GraphicProject, Layer };
export type Box = { x:number; y:number; width:number; height:number };
type Matrix = Layer['matrix'];
const identity: Matrix = [1,0,0,1,0,0];

function compose([a,b,c,d,e,f]:Matrix,[u,v,w,z,x,y]:Matrix):Matrix {
  return [a*u+c*v,b*u+d*v,a*w+c*z,b*w+d*z,a*x+c*y+e,b*x+d*y+f];
}

export function union(boxes:Box[]):Box | undefined {
  if (!boxes.length) return;
  const x = Math.min(...boxes.map(b=>b.x)), y = Math.min(...boxes.map(b=>b.y));
  return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,
    height:Math.max(...boxes.map(b=>b.y+b.height))-y};
}

function transform([a,b,c,d,e,f]:Matrix,{x,y,width,height}:Box):Box {
  const left = a*x+c*y+e, top = b*x+d*y+f;
  return { x:left+Math.min(0,a*width)+Math.min(0,c*height),
    y:top+Math.min(0,b*width)+Math.min(0,d*height),
    width:Math.abs(a*width)+Math.abs(c*height),height:Math.abs(b*width)+Math.abs(d*height) };
}

export interface SceneNode {
  layer:Layer;
  parent?:SceneNode;
  children:SceneNode[];
  world:Matrix;
  box?:Box;
  visible:boolean;
  locked:boolean;
  protectedChild:boolean;
}

export type Scene = ReturnType<typeof scene>;
// Input must already have passed GraphicProject decoding and payload authorization.
export function scene(doc:GraphicProject, boardId:string, bounds:(layer:Layer)=>Box | undefined) {
  const board = doc.project.boards.find(b=>b.id===boardId);
  if (!board) throw Error('UNKNOWN_BOARD');
  const members = new Map<string|null,Layer[]>();
  for (const l of doc.project.layers) {
    if (l.boardId!==boardId) continue;
    const siblings = members.get(l.parentId) ?? [];
    siblings.push(l);
    members.set(l.parentId,siblings);
  }
  const nodes = new Map<string,SceneNode>();
  function build(parent?:SceneNode):SceneNode[] {
    return (members.get(parent?.layer.id ?? null) ?? []).sort((a,b)=>a.order-b.order).map(layer=>{
      const world = compose(parent?.world ?? identity,layer.matrix);
      const n:SceneNode = {layer,parent,children:[],world,visible:layer.visible && (parent?.visible ?? true),
        locked:layer.locked || !!parent?.locked,protectedChild:false};
      nodes.set(layer.id,n);
      n.children = build(n);
      n.protectedChild = n.children.some(c=>c.locked || c.protectedChild);
      const own = layer.kind==='group' ? undefined : bounds(layer);
      n.box = union([...(own ? [transform(world,own)] : []),
        ...n.children.flatMap(c=>c.visible && c.box ? [c.box] : [])]);
      return n;
    });
  }
  return {doc,board,nodes,roots:build()};
}

export function marquee(tree:Scene,b:Box) {
  return tree.roots.filter(n=>n.visible && !n.locked && !n.protectedChild && n.box &&
    n.box.x<=b.x+b.width && n.box.x+n.box.width>=b.x &&
    n.box.y<=b.y+b.height && n.box.y+n.box.height>=b.y).map(n=>n.layer.id);
}

function axis(start:number,size:number) { return [start,start+size/2,start+size]; }

export function snap(tree:Scene,ids:string[],dx:number,dy:number,tolerance:number) {
  const moving = union(ids.flatMap(id=>tree.nodes.get(id)?.box ?? []));
  if (!moving) return {dx,dy};
  const targets:Box[] = [{x:0,y:0,width:tree.board.width,height:tree.board.height}];
  const selected = new Set(ids);
  for (const n of tree.nodes.values()) {
    if (!n.visible || !n.box || n.children.length) continue;
    let cursor:SceneNode|undefined = n;
    while (cursor && !selected.has(cursor.layer.id)) cursor = cursor.parent;
    if (!cursor) targets.push(n.box);
  }
  function closest(from:number[],to:number[],delta:number) {
    let best = tolerance, offset = 0;
    if (delta) for (const x of from) for (const y of to) {
      const diff = y-x-delta;
      if (Math.abs(diff)<best) { best=Math.abs(diff); offset=diff; }
    }
    return delta+offset;
  }
  return {dx:closest(axis(moving.x,moving.width),targets.flatMap(t=>axis(t.x,t.width)),dx),
    dy:closest(axis(moving.y,moving.height),targets.flatMap(t=>axis(t.y,t.height)),dy)};
}

export type Edit =
  | {type:'text'; id:string; payload:TextPayload}
  | {type:'move'; ids:string[]; dx:number; dy:number}
  | {type:'group'; ids:string[]; id:string; payloadRef:string}
  | {type:'lock'; id:string}
  | {type:'raise'|'lower'; id:string};

function translate(n:SceneNode,dx:number,dy:number):Matrix {
  const [a,b,c,d] = n.parent?.world ?? identity;
  const det = a*d-b*c;
  const [u,v,w,z,x,y] = n.layer.matrix;
  const matrix:Matrix = [u,v,w,z,x+(d*dx-c*dy)/det,y+(a*dy-b*dx)/det];
  if (!matrix.every(Number.isFinite)) throw Error('INVALID_TRANSFORM');
  return matrix;
}

// Returns a candidate on the original revision. Only the project service advances identity.
export function edit(tree:Scene,op:Edit):GraphicProject {
  const {doc,board,nodes} = tree;
  const p = doc.project;
  const ids = 'ids' in op ? op.ids : [op.id];
  const selected = new Set(ids);
  if (!ids.length || selected.size!==ids.length) throw Error('INVALID_SELECTION');
  const items = ids.map(id=>{
    const n = nodes.get(id);
    if (!n) throw Error('UNKNOWN_LAYER');
    if (op.type==='lock' ? n.parent?.locked : n.locked || n.protectedChild || !n.visible)
      throw Error('LOCKED_TARGET');
    for (let a=n.parent;a;a=a.parent) if (selected.has(a.layer.id)) throw Error('INVALID_SELECTION');
    return n;
  }).sort((a,b)=>a.layer.order-b.layer.order);
  const first = items[0]!;
  const siblings = first.parent?.children ?? tree.roots;
  const changes = new Map<string,Layer>();
  let boards = p.boards;
  let group:Layer|undefined;
  switch (op.type) {
    case 'text':
      if (first.layer.kind!=='text') throw Error('INVALID_TEXT_TARGET');
      changes.set(op.id,{...first.layer,payloadRef:textRef(op.payload)});
      break;
    case 'move':
      for (const n of items) changes.set(n.layer.id,{...n.layer,matrix:translate(n,op.dx,op.dy)});
      break;
    case 'lock':
      changes.set(op.id,{...first.layer,locked:!first.layer.locked});
      break;
    case 'group': {
      const start = siblings.indexOf(first);
      if (items.length<2 || items.some((n,i)=>siblings[start+i]!==n)) throw Error('请选择同一父层下连续的图层');
      if (p.layers.some(l=>l.id===op.id) || !/^[0-9a-f]{64}$/.test(op.payloadRef)) throw Error('INVALID_GROUP');
      group = {id:op.id,euId:p.euRoot,boardId:board.id,parentId:first.layer.parentId,
        order:first.layer.order,kind:'group',matrix:identity,opacity:1,visible:true,locked:false,
        payloadRef:op.payloadRef,assetIds:[],businessRefs:[]};
      boards = boards.map(b=>b===board ? {...b,layerIds:[...b.layerIds,op.id]} : b);
      for (const n of items) changes.set(n.layer.id,{...n.layer,parentId:op.id});
      break;
    }
    default: {
      const other = siblings[siblings.indexOf(first)+(op.type==='raise'?1:-1)];
      if (!other) throw Error('已到图层边界');
      if (other.locked || other.protectedChild) throw Error('LOCKED_TARGET');
      changes.set(op.id,{...first.layer,order:other.layer.order});
      changes.set(other.layer.id,{...other.layer,order:first.layer.order});
    }
  }
  const layers = p.layers.map(l=>changes.get(l.id) ?? l);
  if (group) layers.push(group);
  return {...doc,project:{...p,boards,layers}};
}
