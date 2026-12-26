import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { v37 } from '@kaiwu/core-contracts';
import { frameCount, frameUs } from './clock.js';
import { apply, frames, snapTime, timelineOf, type Snapshot, type Operation } from './edit.js';
import './timeline.css';

export interface TimelineProps {
  snapshot:Snapshot;
  scope:v37.Scope;
  selection:{boardId:string; ids:string[]};
  // Persist both parts atomically and republish the accepted snapshot.
  onSave:(change:{base:Snapshot; candidate:Snapshot; operations:Operation[]})=>Promise<Snapshot>;
  // The project service owns history and must check locks before creating a new revision.
  onUndo?:(base:Snapshot)=>Promise<Snapshot>;
  onFrame?:(timeline:v37.Timeline,index:number,values:ReturnType<ReturnType<typeof frames>>)=>void;
}

const modes = {linear:'线性',step:'阶跃',smoothstep:'平滑',cubic:'三次曲线',spring:'弹簧'};
function field(name:string,label:string,value:number) {
  return <label>{label} <input name={name} type="number" step="any" required defaultValue={value}/></label>;
}

function Curve({keys}:Pick<v37.Track,'keys'>) {
  const left = keys[0]!.t;
  const width = keys.at(-1)!.t-left;
  if (!width) return null;
  const values = keys.flatMap(k=>[k.v,k.v+(k.in?.[1] ?? 0),k.v+(k.out?.[1] ?? 0)]);
  const low = values.reduce((a,b)=>Math.min(a,b));
  const high = values.reduce((a,b)=>Math.max(a,b));
  const point = (k:v37.Key,h:readonly number[]=[0,0])=>
    [6+288*((k.t-left+h[0]!)/width),70-64*((k.v+h[1]!-low)/(high-low || 1))].join(',');
  return <svg width="300" style={{maxWidth:'100%'}} viewBox="0 0 300 76" role="img" aria-label="已写入的缓动曲线">
    {keys.slice(1).map((b,i)=>{
      const a = keys[i]!;
      const points = [point(a),point(a,a.out),point(b,b.in),point(b)];
      return <g key={b.t} fill="none" stroke="currentColor">
        <path d={`M${points[0]} L${points[1]} M${points[2]} L${points[3]}`} strokeDasharray="3 2"/>
        <path d={`M${points[0]} C${points.slice(1).join(' ')}`} stroke="var(--kw-accent, #C84B31)" strokeWidth="2"/>
        {points.map((p,j)=><circle key={j} transform={`translate(${p})`} r="3" fill="currentColor"/>)}
      </g>;
    })}
  </svg>;
}

function Controls({track,at,span,snapshot,dispatch,snap}:{
  track:v37.Track; at:number; span:readonly number[]; snapshot:Snapshot;
  dispatch:(op:Operation)=>void; snap:boolean;
}) {
  const {id,keys} = track;
  const key = keys.find(k=>k.t===at);
  const config = snapshot.motion.springs[id];
  const [mode,setMode] = useState(track.interpolation);
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const n = (name:string)=>Number(data.get(name));
    const t = snap ? magnet(timelineOf(snapshot),n('time')) : n('time');
    dispatch({type:'put',id,interpolation:mode,key:{t,v:n('value'),
      ...(mode==='cubic' ? {in:[n('inX'),n('inY')],out:[n('outX'),n('outY')]} : {})},
      spring:mode==='spring' ? {mass:n('mass'),stiffness:n('stiffness'),damping:n('damping')} : undefined});
  }
  return <>
    {track.interpolation==='cubic' && <Curve keys={keys}/>}
    <form onSubmit={submit}>
      {field('time','时间 µs',at)}
      {field('value','属性值',key?.v ?? 1)}
      <select aria-label="整轨插值" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>
        {Object.entries(modes).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
      {mode==='spring' && <>
        {field('mass','质量',config?.mass ?? 1)}
        {field('stiffness','刚度',config?.stiffness ?? 120)}
        {field('damping','阻尼',config?.damping ?? 14)}
      </>}
      {mode==='cubic' && <>
        {field('inX','入 Δµs',key?.in?.[0] ?? 0)}{field('inY','入 Δ值',key?.in?.[1] ?? 0)}
        {field('outX','出 Δµs',key?.out?.[0] ?? 0)}{field('outY','出 Δ值',key?.out?.[1] ?? 0)}
      </>}
      <button>写入关键帧</button>
      <button type="button" disabled={!key || keys.length===1} onClick={()=>dispatch({type:'removeKey',id,t:at})}>删除关键帧</button>
    </form>
    <form onSubmit={e=>{
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const edge = (name:string)=>snap ? magnet(timelineOf(snapshot),Number(data.get(name))) : Number(data.get(name));
      dispatch({type:'clip',id,span:[edge('start'),edge('end')]});
    }}>
      {field('start','入点 µs',span[0]!)}{field('end','出点 µs',span[1]!)}
      <button>裁切</button>
      <button type="button" onClick={()=>dispatch({type:'removeTrack',id})}>删除轨道</button>
    </form>
  </>;
}

function magnet(t:v37.Timeline,us:number) {
  return Number.isSafeInteger(us) && us>=0 && us<=t.durationUs ? snapTime(t,us) : us;
}

export function TimelineEditor(props:TimelineProps) {
  const {snapshot,selection,scope,onSave,onUndo,onFrame} = props;
  const [steps,setSteps] = useState<{next:Snapshot; op:Operation}[]>([]);
  const current = steps.at(-1)?.next ?? snapshot;
  const stale = current.motion.projectId!==snapshot.motion.projectId ||
    current.motion.revision!==snapshot.motion.revision || current.motion.timelineId!==snapshot.motion.timelineId;
  const t = timelineOf(current);
  const [selected,select] = useState('');
  const track = t.tracks.find(x=>x.id===selected) ?? t.tracks[0];
  const locked = !!track && current.motion.locked.includes(track.id);
  const [index,setIndex] = useState(0);
  const [keyTime,setKeyTime] = useState<number>();
  const [snap,setSnap] = useState(true);
  const [error,setError] = useState('');
  const [pending,setPending] = useState(false);
  const [playing,play] = useState(false);
  const count = frameCount(t);
  const n = Math.min(index,count-1);
  const us = frameUs(t,n);
  const sample = useMemo(()=>frames(current),[current]);
  const callback = useRef(onFrame);
  callback.current = onFrame;
  const values = useMemo(()=>{
    try { return {data:sample(n)}; } catch (e) { return {error:String(e)}; }
  },[sample,n]);
  useEffect(()=>{
    if (!stale && values.data) callback.current?.(t,n,values.data);
  },[stale,t,n,values]);
  useEffect(()=>{
    if (!playing) return;
    const start = performance.now();
    const first = index;
    let handle:number;
    function tick(now:number) {
      const next = first+Math.floor(Math.max(0,now-start)*t.fps.num/(1000*t.fps.den));
      setIndex(Math.min(next,count-1));
      if (next>=count-1) play(false);
      else handle=requestAnimationFrame(tick);
    }
    handle=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(handle);
  },[playing,t,count]);
  function seek(i:number,at?:number) {
    play(false); setIndex(i); setKeyTime(at);
  }
  function scrub(e:PointerEvent<HTMLInputElement>) {
    const el = e.currentTarget;
    if (e.type==='pointerdown' && e.button===0) {
      e.preventDefault();
      el.focus();
      el.setPointerCapture(e.pointerId);
    }
    if (!el.hasPointerCapture(e.pointerId)) return;
    const rect = el.getBoundingClientRect();
    const ratio = (e.clientX-rect.left-14)/(rect.width-28);
    seek(Math.round(Math.max(0,Math.min(1,ratio))*(count-1)));
  }
  function dispatch(op:Operation) {
    try {
      const next = apply(current,op,scope);
      setSteps([...steps,{op,next}]);
      select(op.id);
      if (op.type==='put' || op.type==='add') setKeyTime(op.key.t);
      setError('');
    } catch (e) { setError(String(e)); }
  }
  async function save(undo:boolean) {
    setPending(true);
    try {
      const result = undo && onUndo ? await onUndo(snapshot) :
        await onSave({base:snapshot,candidate:current,operations:steps.map(s=>s.op)});
      const {projectId,revision} = result.doc.project.identity;
      if (projectId!==snapshot.motion.projectId || revision<=snapshot.motion.revision ||
        !Number.isSafeInteger(revision) || result.motion.revision!==revision ||
        result.motion.projectId!==projectId || result.motion.timelineId!==t.id) throw Error('STALE_BASE');
      setError(''); setSteps([]); setKeyTime(undefined);
    } catch (e) { setError(String(e)); }
    finally { setPending(false); }
  }
  const target = selection.ids.length===1 && current.doc.project.layers.find(l=>
    l.id===selection.ids[0] && l.boardId===selection.boardId);
  return <section className="mx-editor" aria-label="多轨动画">
    {stale && <p role="alert">工程修订已变更，草稿无法覆盖新版本。<button disabled={pending}
      onClick={()=>{setSteps([]);seek(0);setError('');}}>放弃草稿并重载</button></p>}
    {(error || values.error) && <div role="alert">{error || values.error}</div>}
    <fieldset disabled={pending || stale}>
      <div className="mx-bar">
        <button onClick={()=>{if (!playing && n===count-1) setIndex(0); setKeyTime(undefined); play(!playing);}}>
          {playing?'暂停':'播放预览'}</button>
        <input aria-label="帧位置" type="range" min={0} max={count-1} value={n} onChange={e=>seek(+e.target.value)}
          style={{touchAction:'none'}} onPointerDown={scrub} onPointerMove={scrub}/>
        <output>帧 {n} / {count-1} · {us} µs</output>
        <button aria-pressed={snap} onClick={()=>setSnap(!snap)}>吸附帧、键与标记</button>
        <button disabled={!steps.length || playing} onClick={()=>{setSteps(steps.slice(0,-1)); setKeyTime(undefined); setError('');}}>撤销编辑</button>
        <button disabled={!steps.length || playing} onClick={()=>save(false)}>保存动画</button>
        {onUndo && <button disabled={!!steps.length || playing} onClick={()=>save(true)}>撤销上次保存</button>}
        <span>修订 {snapshot.motion.revision} · {steps.length} 项待保存</span>
      </div>
      <fieldset disabled={playing}>
        <form onSubmit={e=>{
          e.preventDefault();
          if (target) dispatch({type:'add',id:crypto.randomUUID(),target:target.id,
            property:String(new FormData(e.currentTarget).get('property')),key:{t:us,v:1}});
        }}>
          <span>{target ? '目标 · '+target.id : '请选择图层，或 Shift 多选相邻文字后分组'}</span>
          <select aria-label="新轨属性" name="property">{['opacity','x','y','scale','rotation'].map(p=><option key={p}>{p}</option>)}</select>
          <button disabled={!target}>添加轨道</button>
        </form>
        {t.tracks.map((tr,i)=>{
          const span = current.motion.clips[tr.id] ?? [0,t.durationUs];
          const pct = (v:number)=>100*v/t.durationUs+'%';
          return <div className="mx-track" key={tr.id}>
            <button title={tr.target} aria-pressed={track===tr} onClick={()=>{select(tr.id);setKeyTime(undefined);}}>
              {current.motion.locked.includes(tr.id)?'已锁 · ':''}{tr.property} · {tr.target}</button>
            <div className="mx-strip">
              <i style={{left:pct(span[0]),width:pct(span[1]-span[0])}}/>
              <b style={{left:pct(us)}}/>
              {tr.keys.map(k=><button key={k.t} style={{left:pct(k.t)}} aria-label={tr.property+' 键 '+k.t}
                title={k.t+' µs · '+k.v} onClick={()=>{
                  select(tr.id);
                  seek(Math.min(count-1,Math.round(k.t*t.fps.num/(1e6*t.fps.den))),k.t);
                }}>◆</button>)}
            </div>
            <output>{values.data?.[i]?.value.toFixed(4) ?? '—'}</output>
          </div>;
        })}
        {track && <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" aria-pressed={locked} onClick={()=>dispatch({type:'lock',id:track.id,locked:!locked})}>{locked?'解锁轨道':'锁定轨道'}</button>
            {locked && (
              <span className="mx-lock-guard" data-lock-guard="true">
                平静轨锁护栏：轨道 {track.property} 已锁定，防止误写关键帧。
              </span>
            )}
          </div>
          <fieldset disabled={locked} key={JSON.stringify([track.id,keyTime ?? us,steps.length,current.motion.revision])}>
            <Controls track={track} snapshot={current} at={keyTime ?? us} dispatch={dispatch} snap={snap}
              span={current.motion.clips[track.id] ?? [0,t.durationUs]}/>
          </fieldset>
        </>}
      </fieldset>
    </fieldset>
  </section>;
}
