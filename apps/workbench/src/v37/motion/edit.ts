import { v37 } from '@kaiwu/core-contracts';
import { frameCount, frameUs } from './clock.js';
import { sampler, type Springs } from './sample.js';

type Span = readonly [number, number];
export type MotionData = Readonly<{
  projectId: string; revision: number; timelineId: string;
  springs: Springs; locked: readonly string[]; clips: Readonly<Record<string,Span>>;
}>;
export type Snapshot = { doc: v37.GraphicProject; motion: MotionData };
export type Operation =
  | { type:'add'; id:string; target:string; property:string; key:v37.Key }
  | { type:'lock'; id:string; locked:boolean }
  | { type:'clip'; id:string; span:Span }
  | { type:'put'; id:string; key:v37.Key; interpolation:v37.Track['interpolation']; spring?:Springs[string] }
  | { type:'removeKey'; id:string; t:number }
  | { type:'removeTrack'; id:string };

export function timelineOf({doc,motion}:Snapshot) {
  const t = doc.project.timelines.find(t=>t.id===motion.timelineId);
  if (!t) throw Error('UNKNOWN_TIMELINE');
  return t;
}

function exact(obj:object, keys:string[]) {
  if (!obj || typeof obj!=='object' || Array.isArray(obj) ||
    Object.keys(obj).length!==keys.length || keys.some(k=>!Object.hasOwn(obj,k))) throw Error('INVALID_MOTION');
}

// Revalidate the separate per-timeline record against the authorized revision.
export function reopen(raw:string, scope:v37.Scope):Snapshot {
  const input = JSON.parse(raw);
  exact(input,['doc','motion']);
  const doc = v37.decode('GraphicProject',JSON.stringify(input.doc),scope);
  const motion:MotionData = input.motion;
  exact(motion,['projectId','revision','timelineId','springs','locked','clips']);
  if (motion.projectId!==doc.project.identity.projectId || motion.revision!==doc.project.identity.revision)
    throw Error('STALE_BASE');
  const t = timelineOf({doc,motion});
  if (!frameCount(t)) throw Error('EMPTY_TIMELINE');
  const ids = new Set(t.tracks.map(track=>track.id));
  if (!Array.isArray(motion.locked) || new Set(motion.locked).size!==motion.locked.length ||
    motion.locked.some(id=>!ids.has(id))) throw Error('INVALID_LOCK');
  for (const map of [motion.clips,motion.springs]) {
    if (!map || typeof map!=='object' || Array.isArray(map)) throw Error('INVALID_MOTION');
    Object.values(map).forEach(Object.freeze);
    Object.freeze(map);
  }
  for (const [id,span] of Object.entries(motion.clips)) {
    if (!ids.has(id) || !Array.isArray(span) || span.length!==2 || !span.every(Number.isSafeInteger) ||
      span[0]<0 || span[0]>=span[1] || span[1]>t.durationUs) throw Error('INVALID_CLIP');
  }
  sampler(t,motion.springs);
  Object.freeze(motion.locked);
  return Object.freeze({doc,motion:Object.freeze(motion)});
}

export function snapTime(t:Pick<v37.Timeline,'durationUs'|'fps'> & {
  markers:readonly {atUs:number}[]; tracks:readonly Pick<v37.Track,'keys'>[]
}, us:number) {
  if (!Number.isSafeInteger(us) || us<0 || us>t.durationUs) throw Error('INVALID_TIME');
  let best = t.durationUs;
  function visit(n:number) {
    const delta = Math.abs(n-us)-Math.abs(best-us);
    if (delta<0 || (!delta && n<best)) best=n;
  }
  const i = Number(BigInt(us)*BigInt(t.fps.num)/(1000000n*BigInt(t.fps.den)));
  const count = frameCount(t);
  for (const n of [i,i+1]) if (n<count) visit(frameUs(t,n));
  for (const m of t.markers) visit(m.atUs);
  for (const track of t.tracks) for (const k of track.keys) visit(k.t);
  return best;
}

function protect(doc:v37.GraphicProject, target:string) {
  const layers = new Map(doc.project.layers.map(l=>[l.id,l]));
  for (let l=layers.get(target); l; l=l.parentId ? layers.get(l.parentId) : undefined)
    if (l.locked) throw Error('LOCKED_TARGET');
  for (const child of layers.values()) {
    if (!child.locked) continue;
    for (let p=child.parentId; p; p=layers.get(p)?.parentId ?? null)
      if (p===target) throw Error('LOCKED_TARGET');
  }
}

export function apply(base:Snapshot, op:Operation, scope:v37.Scope):Snapshot {
  const {doc,motion} = base;
  const t = timelineOf(base);
  const tracks = [...t.tracks], springs = {...motion.springs}, clips = {...motion.clips};
  const locked = new Set(motion.locked);
  const index = tracks.findIndex(tr=>tr.id===op.id);
  const tr = tracks[index];
  if (op.type==='add') {
    if (tr || !op.property.trim()) throw Error('INVALID_TRACK');
    protect(doc,op.target);
    tracks.push({id:op.id,target:op.target,property:op.property,keys:[op.key],channel:'visual',
      priority:0,onReduce:'still',interpolation:'linear'});
  } else {
    if (!tr) throw Error('UNKNOWN_TRACK');
    protect(doc,tr.target);
    if (op.type!=='lock' && locked.has(tr.id)) throw Error('LOCKED_TARGET');
    switch (op.type) {
      case 'lock':
        if (typeof op.locked!=='boolean') throw Error('INVALID_LOCK');
        if (op.locked) locked.add(tr.id); else locked.delete(tr.id);
        break;
      case 'clip': Object.defineProperty(clips,tr.id,{value:op.span,enumerable:true}); break;
      case 'removeTrack':
        tracks.splice(index,1);
        delete springs[tr.id];
        delete clips[tr.id];
        break;
      case 'removeKey':
        if (!tr.keys.some(k=>k.t===op.t)) throw Error('UNKNOWN_KEY');
        tracks[index]={...tr,keys:tr.keys.filter(k=>k.t!==op.t)};
        break;
      case 'put': {
        const keys = [...tr.keys.filter(k=>k.t!==op.key.t),op.key].sort((a,b)=>a.t-b.t);
        tracks[index]={...tr,keys,interpolation:op.interpolation};
        delete springs[tr.id];
        if (op.spring) Object.defineProperty(springs,tr.id,{value:op.spring,enumerable:true});
        break;
      }
      default: throw Error('INVALID_OPERATION');
    }
  }
  const timelines = doc.project.timelines.map(x=>x===t ? {...t,tracks} : x);
  return reopen(JSON.stringify({doc:{...doc,project:{...doc.project,timelines}},
    motion:{...motion,springs,clips,locked:[...locked]}}),scope);
}

// Clip gating follows sampling, so trimming never resets the spring or moves a key.
export function frames(snapshot:Snapshot) {
  const t = timelineOf(snapshot);
  const sample = sampler(t,snapshot.motion.springs);
  return (index:number)=>{
    const us = frameUs(t,index);
    return sample(us).map((state,i)=>{
      const id = t.tracks[i]!.id;
      const span = Object.hasOwn(snapshot.motion.clips,id) && snapshot.motion.clips[id];
      return span && (us<span[0] || us>=span[1]) ? null : state;
    });
  };
}
