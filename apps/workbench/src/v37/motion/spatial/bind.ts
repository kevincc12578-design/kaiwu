import {canonicalJson,sha256Hex} from '@kaiwu/core-contracts';
import {scene,type SceneNode} from '@kaiwu/graphic-engine';
import {openPath,pathPlan,pathBounds} from '@kaiwu/graphic-engine/path';
import {lens,projector} from '@kaiwu/domain-3d/camera';
import {frames,timelineOf,type Snapshot} from '../edit.js';

export type SpatialRig = {
  boardId:string; cameraId:string;
  planes:readonly {id:string; follow?:{layerId:string;curveId:string}}[];
};
export type SpatialFrame = ReturnType<ReturnType<typeof bindSpatial>['frame']>;
export type SpatialScene = ReturnType<typeof bindSpatial>;

function opacity(node:SceneNode):number {
  return node.layer.opacity*(node.parent ? opacity(node.parent) : 1);
}

// Use only an authorized MX03 snapshot and local D04 payloads keyed by content hash.
// The rig selects existing layers. It has no project write or asset lookup capability.
export function bindSpatial(snapshot:Snapshot,rig:SpatialRig,payloads:Readonly<Record<string,string>>) {
  const {nodes,board}=scene(snapshot.doc,rig.boardId,()=>undefined);
  const {width,height}=board;
  const camera=nodes.get(rig.cameraId);
  if (!camera || camera.layer.kind!=='spatial' || !camera.visible || camera.locked ||
    !rig.planes.length || rig.planes.length>120 || new Set(rig.planes.map(p=>p.id)).size!==rig.planes.length)
    throw Error('INVALID_RIG');
  const timeline=timelineOf(snapshot);
  const sample=frames(snapshot);
  const cameraId=camera.layer.id;
  const channels=new Set(['camera.x','camera.y','camera.distance','camera.focal',
    'camera.yaw','camera.pitch','camera.focus','camera.aperture']);
  for (const {target,property} of timeline.tracks) {
    if (target===cameraId && property.startsWith('camera.') && !channels.has(property))
      throw Error('INVALID_BINDING');
  }
  const indices=new Map(timeline.tracks.map((t,i)=>[JSON.stringify([t.target,t.property]),i]));
  function geometry(id:string) {
    const node=nodes.get(id);
    if (!node || node.layer.kind!=='path') throw Error('INVALID_BINDING');
    const json=payloads[node.layer.payloadRef];
    if (typeof json!=='string') throw Error('NEED_EVIDENCE');
    const path=openPath(snapshot.doc,node.layer,json);
    if (path.source.kind!=='path') throw Error('INVALID_BINDING');
    const bounds=pathBounds(path);
    if (!Object.values(bounds).every(Number.isFinite) || bounds.width<=0 || bounds.height<=0)
      throw Error('INVALID_BOUNDS');
    return {node,paint:path.source,plan:pathPlan(path),bounds};
  }
  const planes=rig.planes.map(({id,follow})=>{
    const {node,paint,plan,bounds}=geometry(id);
    if (node.locked || node.protectedChild) throw Error('LOCKED_TARGET');
    const masks=plan.filter(c=>c.op==='mask');
    let guide;
    if (follow) {
      const rail=geometry(follow.layerId);
      const curve=rail.plan.find(c=>c.id===follow.curveId);
      if (!curve) throw Error('INVALID_BINDING');
      guide={d:curve.d,world:rail.node.world};
    }
    for (const {target,property} of timeline.tracks) {
      if (target!==id) continue;
      if ((property.startsWith('mask.') && !masks.some(c=>
        property==='mask.'+c.id+'.x' || property==='mask.'+c.id+'.y')) ||
        (property==='path.progress' && !guide)) throw Error('INVALID_BINDING');
    }
    return {id,paint,plan,bounds,guide,masks,node,alpha:opacity(node)};
  }).filter(p=>p.node.visible).sort((a,b)=>a.node.layer.order-b.node.layer.order);
  if (!planes.length) throw Error('NO_VISIBLE_PLANES');

  function frame(index:number) {
    const state=sample(index);
    function reader(id:string) {
      return (key:string,base=0)=>{
        const i=indices.get(JSON.stringify([id,key]));
        return i===undefined ? base : state[i]?.value ?? base;
      };
    }
    const view=lens(width,height,reader(cameraId));
    const project=projector(view,width,height);
    const layers=planes.map(({id,node,masks,alpha,guide,paint,plan,bounds})=>{
      const read=reader(id), depth=read('depth');
      const blur=Math.min(16,Math.abs(depth-view.focus)*view.aperture/view.distance);
      const progress=Math.min(1,Math.max(0,read('path.progress')));
      const angle=read('rotation')*Math.PI/180,scale=read('scale',1);
      const cos=Math.cos(angle)*scale,sin=Math.sin(angle)*scale;
      const [a,b,c,d,e,f]=node.world;
      const cx=paint.width/2,cy=paint.height/2;
      function corners(point?:{x:number;y:number}) {
        const x0=read('x')+(point?.x ?? a*cx+c*cy+e);
        const y0=read('y')+(point?.y ?? b*cx+d*cy+f);
        return ([[0,0],[1,0],[0,1],[1,1]] as const).flatMap(([u,v])=>{
          const x=bounds.x+u*bounds.width-cx,y=bounds.y+v*bounds.height-cy;
          const dx=cos*x-sin*y,dy=sin*x+cos*y;
          return project(a*dx+c*dy+x0,b*dx+d*dy+y0,depth);
        });
      }
      return {id,depth,blur,progress,guide,paint,plan,bounds,corners,
        alpha:alpha*Math.min(1,Math.max(0,read('opacity',1))),
        masks:masks.map(({id})=>({id,x:read('mask.'+id+'.x'),y:read('mask.'+id+'.y')}))};
    }).sort((a,b)=>a.depth-b.depth);
    return {index,camera:view,planes:layers};
  }
  const sourceHash=sha256Hex(canonicalJson({snapshot,rig}));
  return {width,height,sourceHash,frame};
}
