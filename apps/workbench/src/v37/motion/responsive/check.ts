import type {v37} from '@kaiwu/core-contracts';
import type {Box} from '@kaiwu/graphic-engine';
import {sampler} from '../sample.js';
import {frameCount,frameUs} from '../clock.js';
import type {MotionData} from '../edit.js';

type Boxes=Record<string,Box>;
type Axis='x'|'y';
type Sample={us:number|null;boxes:Boxes;issues:string[]};
type Board=Pick<v37.Board,'width'|'height'|'safe'>;

// Split at dy/du = 0. MX03's handles are relative and the time coordinate
// is itself a Bezier, so u is not the fraction of elapsed microseconds.
function turningTimes(a:v37.Key,b:v37.Key) {
  const [x,y]=a.out ?? [0,0], [dx,dy]=b.in ?? [0,0];
  const span=b.t-a.t;
  const p=y,q=b.v+dy-a.v-y,r=-dy;
  const A=p-2*q+r,B=2*(q-p),C=p;
  const det=B*B-4*A*C;
  if (!Number.isFinite(det)) throw Error('INVALID_VALUE');
  if (det<0) return [];
  const k=-.5*(B+(B<0?-1:1)*Math.sqrt(det));
  const roots=A===0?[-C/B]:k===0?[0]:[k/A,C/k];
  return roots.filter(u=>u>0 && u<1).map(u=>{
    const v=1-u;
    return a.t+3*v*v*u*x+3*v*u*u*(span+dx)+u*u*u*span;
  });
}

export function safeArea({width,height,safe:[top,right,bottom,left]}:Board):Box {
  if (![width,height,top,right,bottom,left].every(n=>Number.isFinite(n)&&n>=0) ||
      width<=left+right || height<=top+bottom) throw Error('INVALID_SAFE');
  return {x:left,y:top,width:width-left-right,height:height-top-bottom};
}

// Only rigid translations can be certified with this bound. Reject other
// transforms instead of treating an unsupported motion as a static layer.
export function inspectMotion(board:Board,base:Boxes,locked:readonly string[],timeline:v37.Timeline,
  clips:MotionData['clips'],gain={x:1,y:1},readingOrder:readonly string[]=[]) {
  const area=safeArea(board), count=frameCount(timeline), last=timeline.durationUs-1;
  const ids=Object.keys(base);
  if (!count || count>18000 || !ids.length || ids.length>64 ||
      ![gain.x,gain.y].every(v=>Number.isFinite(v)&&v>0)) throw Error('INVALID_LAYOUT');
  for (const {x,y,width,height} of Object.values(base))
    if (![x,y,width,height].every(Number.isFinite)||width<=0||height<=0) throw Error('INVALID_BOUNDS');
  const pairs=ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[a,b] as const));
  const cuts=new Set([0,last]);
  function cut(t:number) {
    for (const n of [Math.floor(t)-1,Math.floor(t),Math.floor(t)+1])
      if (n>=0 && n<=last) cuts.add(n);
  }
  const writers=timeline.tracks.map(({id,target,property,keys,interpolation})=>{
    if (locked.includes(target)) throw Error('LOCKED_TARGET');
    if (!Object.hasOwn(base,target) || (property!=='x' && property!=='y') ||
      !['linear','smoothstep','step','cubic'].includes(interpolation)) throw Error('UNSUPPORTED_MOTION');
    keys.forEach((key,i)=>{
      cut(key.t);
      if (i && interpolation==='cubic') turningTimes(keys[i-1]!,key).forEach(cut);
    });
    const span=Object.hasOwn(clips,id)?clips[id]:undefined;
    span?.forEach(cut);
    return {target,axis:property as Axis,span};
  });
  const read=sampler(timeline,{});
  // Each adjacent comparison needs one fixed edge so its extrema occur
  // at the same cuts as the moving coordinate.
  const vertical=new Set(writers.filter(w=>w.axis==='y').map(w=>w.target));
  const above=readingOrder.slice(1).map((id,i)=>{
    const prev=readingOrder[i]!;
    if (!Object.hasOwn(base,id) || !Object.hasOwn(base,prev) ||
        (vertical.has(id) && vertical.has(prev))) throw Error('INVALID_READING_ORDER');
    return [prev,id] as const;
  });
  function at(us:number|null):Sample {
    const boxes:Boxes=Object.fromEntries(ids.map(id=>[id,{...base[id]!}]));
    if (us!==null) read(us).forEach(({value},i)=>{
      const {target,axis,span}=writers[i]!;
      if (!span || (us>=span[0] && us<span[1])) boxes[target]![axis]+=value*gain[axis];
    });
    const issues:string[]=[];
    for (const id of ids) {
      const {x,y,width,height}=boxes[id]!;
      if (x<area.x || y<area.y || x+width>area.x+area.width || y+height>area.y+area.height)
        issues.push('OUTSIDE_SAFE '+id);
    }
    for (const [a,b] of above) {
      if (boxes[a]!.y+boxes[a]!.height>boxes[b]!.y) issues.push('READING_ORDER '+a+' '+b);
    }
    for (const [a,b] of pairs) {
      const u=boxes[a]!,v=boxes[b]!;
      if (u.x<v.x+v.width && v.x<u.x+u.width && u.y<v.y+v.height && v.y<u.y+u.height)
        issues.push('OCCLUDED '+a+' '+b);
    }
    for (const box of Object.values(boxes)) Object.freeze(box);
    return Object.freeze({us,boxes:Object.freeze(boxes),issues});
  }

  // On each monotone piece every coordinate lies between its endpoints.
  // Bound both objects independently. Subdivide ambiguous ranges until the
  // first overlapping integer microsecond, even for two moving objects.
  const extrema=[...cuts].sort((a,b)=>a-b).map(at);
  const ranges=extrema.map((point,i)=>{
    const next=extrema[i+1];
    return [point,next && next.us!>point.us!+1?at(next.us!-1):point] as const;
  });
  const entries=new Set<number>();
  let budget=200000;
  for (const [a,b] of pairs) {
    let inside=false;
    function scan(lo:Sample,hi:Sample) {
      if (--budget<0) throw Error('MOTION_CHECK_LIMIT');
      const u=lo.boxes[a]!,v=lo.boxes[b]!,s=hi.boxes[a]!,t=hi.boxes[b]!;
      const left=Math.min(u.x,s.x)-Math.max(v.x,t.x), right=Math.max(u.x,s.x)-Math.min(v.x,t.x);
      const top=Math.min(u.y,s.y)-Math.max(v.y,t.y), bottom=Math.max(u.y,s.y)-Math.min(v.y,t.y);
      if (left>=v.width || right<=-u.width || top>=v.height || bottom<=-u.height) {
        inside=false;
        return;
      }
      if (lo.us===hi.us || (left>-u.width && right<v.width && top>-u.height && bottom<v.height)) {
        if (!inside) entries.add(lo.us!);
        inside=true;
        return;
      }
      const mid=lo.us!+Math.floor((hi.us!-lo.us!)/2);
      scan(lo,mid===lo.us?lo:at(mid));
      scan(mid+1===hi.us?hi:at(mid+1),hi);
    }
    for (const [start,end] of ranges) scan(start,end);
  }
  const intersections=[...entries].sort((a,b)=>a-b).map(at);
  const still=at(null);
  const frames=Array.from({length:count},(_,n)=>at(frameUs(timeline,n)));
  const endpoints=[frames[0]!,frames[count-1]!,at(last)];
  const accepted=[still,...endpoints,...extrema,...intersections,...frames].every(p=>!p.issues.length);
  return Object.freeze({accepted,still,endpoints,extrema,intersections,frames:Object.freeze(frames)});
}
