import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { TextFont } from '@kaiwu/graphic-engine';
import { SvgText } from '../studio/TextInspector.js';
import { checkPoster, lettering, type Field } from './poster.js';
import { frames, type Snapshot } from './edit.js';
import { frameCount, playback } from './clock.js';
import type { TimelineProps } from './TimelineEditor.js';

export type EditorFrame = Parameters<NonNullable<TimelineProps['onFrame']>>;
export interface PosterProps {
  snapshot:Snapshot;
  font:TextFont;
  portrait:boolean;
  /** Host supplies a verified, authorized object URL for the source in the snapshot. */
  audioUrl?:string;
  still?:boolean;
  editorFrame?:EditorFrame;
}

export function Lamp() {
  const id=useId();
  return <g>
    <defs>
      <linearGradient id={id} x2="1" y2="0">
        <stop stopColor="#873C20"/><stop offset=".18" stopColor="#F7924B"/>
        <stop offset=".45" stopColor="#FFE5AB"/><stop offset=".72" stopColor="#DA7434"/>
        <stop offset="1" stopColor="#74351F"/>
      </linearGradient>
      <radialGradient id={id+'g'}>
        <stop stopColor="#FFE798"/><stop offset="1" stopColor="#FFAC50" stopOpacity="0"/>
      </radialGradient>
    </defs>
    <circle r="218" cy="-38" fill={'url(#'+id+'g)'} opacity=".46"/>
    <ellipse cy="179" rx="180" ry="18" fill="#051C20" opacity=".6"/>
    <g fill={'url(#'+id+')'}>
      <rect x="-118" y="148" width="236" height="28" rx="14"/>
      <ellipse cy="149" rx="115" ry="14"/>
      <rect x="-11" y="-55" width="22" height="205" rx="8"/>
      <path d="M-157 -36 A157 154 0 0 1 157 -36 L157 -25 H-157Z"/>
    </g>
    <ellipse cy="-25" rx="157" ry="21" fill="#A95728"/>
    <ellipse cy="-25" rx="145" ry="17" fill="#FFFBD4"/>
    <path d="M-140 -76 Q-119 -145 -49 -169" stroke="#FFDA9E" strokeWidth="2" fill="none"/>
  </g>;
}

function Artwork({letters,portrait,frame,still}:{
  letters:ReturnType<typeof lettering>; portrait:boolean; frame:EditorFrame; still:boolean;
}) {
  const [t,index,values]=frame;
  const get=(target:string,property:string)=>values[t.tracks.findIndex(tr=>
    tr.target===target && tr.property===property)]?.value;
  const accent=still || (get('date','accent') ?? 0)>.5;
  const caption=still ? undefined : letters.captions[get('voice','caption') ?? -1];
  const x=still?0:Math.max(0,Math.min(40,get('title','x') ?? 0));
  const y=still?0:Math.max(-14,Math.min(22,get('product','y') ?? 0));
  const word=(id:Field,left:number,top:number)=><g data-field={id} transform={`translate(${left} ${top})`}>
    <SvgText payload={letters.fields[id]}/></g>;
  const dateY=portrait?700:295;
  return <svg role="img" aria-label="环照桌面灯展会海报" data-poster={still?'still':index}
    data-accent={Number(accent)} viewBox={portrait?'0 0 540 960':'0 0 960 540'}
    style={{display:'block',width:'100%',height:'auto'}}>
    <rect width="100%" height="100%" fill="#103438"/>
    <g transform={portrait?'translate(270 490) scale(.86)':'translate(687 256)'}>
      {[205,220,235].map(r=><circle key={r} r={r} fill="none" stroke="#48706C" strokeDasharray="2 6"/>)}
      <g data-product={y} transform={`translate(0 ${y})`}><Lamp/></g>
    </g>
    <path d="M48 56 l14 -24 14 24 Z" fill="#FFB454"/>
    {word('brand',89,25)}
    {word('title',44+x,portrait?70:92)}
    {word('model',51,portrait?201:222)}
    {word('date',48,dateY)}
    <rect data-line-accent="" x="50" y={dateY+83} width="228" height="7" fill="#FFB454" opacity={Number(accent)}/>
    {word('booth',50,dateY+101)}
    {caption && <g transform={portrait?'translate(48 885)':'translate(48 476)'} data-caption={caption.source.text}>
      <rect width="244" height="40" rx="6" fill="#FFDA9E"/>
      <g transform="translate(10 1)"><SvgText payload={caption}/></g>
    </g>}
  </svg>;
}

export function PosterPreview({snapshot,font,portrait,editorFrame,still=false,audioUrl}:PosterProps) {
  const letters=useMemo(()=>lettering(font),[font]);
  const timeline=useMemo(()=>checkPoster(snapshot,letters),[snapshot,letters]);
  const sample=useMemo(()=>frames(snapshot),[snapshot]);
  const audio=useRef<HTMLAudioElement>(null);
  const [index,setIndex]=useState<number>();
  const [failed,fail]=useState(false);
  const [reduced,reduce]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const frozen=still || reduced || failed || !audioUrl;
  useEffect(()=>{
    const mq=matchMedia('(prefers-reduced-motion: reduce)');
    const change=()=>reduce(mq.matches);
    mq.addEventListener('change',change);
    return ()=>mq.removeEventListener('change',change);
  },[]);
  useEffect(()=>{fail(false);setIndex(undefined)},[audioUrl]);
  useEffect(()=>{setIndex(undefined)},[snapshot]);
  useEffect(()=>{
    const media=audio.current;
    if (!media || frozen) return;
    const count=frameCount(timeline);
    // Native controls already performed the seek. Writing currentTime again
    // inside seeked would create another seeked event.
    const clock=playback(timeline,{audio:{
      get currentTime(){return media.currentTime},
      set currentTime(_seconds:number){},
      get seeking(){return media.seeking},
      get ended(){return media.ended},
      play:()=>media.play(),pause:()=>media.pause(),
    }},us=>Math.min(count-1,
      Math.floor(us*timeline.fps.num/(1e6*timeline.fps.den))));
    let handle=0, generation=0;
    const tick=()=>{
      const {state}=clock.tick();
      setIndex(state ?? count-1);
      if (!media.paused && state!==null) handle=requestAnimationFrame(tick);
    };
    const stop=()=>{
      generation++;
      cancelAnimationFrame(handle);
      setIndex(clock.pause().state ?? count-1);
    };
    const play=async ()=>{
      const n=++generation;
      try {
        await clock.resume();
        if(n===generation) tick();
      } catch { if(n===generation) fail(true) }
    };
    const seek=()=>setIndex(clock.seek(Math.min(timeline.durationUs,Math.round(media.currentTime*1e6))).state ?? count-1);
    const hide=()=>{if(document.hidden) stop()};
    media.addEventListener('pause',stop);
    media.addEventListener('seeked',seek);
    media.addEventListener('ended',stop);
    document.addEventListener('visibilitychange',hide);
    media.addEventListener('play',play);
    return ()=>{
      media.removeEventListener('play',play);
      media.removeEventListener('pause',stop);
      media.removeEventListener('seeked',seek);
      media.removeEventListener('ended',stop);
      document.removeEventListener('visibilitychange',hide);
      stop();
    };
  },[timeline,frozen]);
  useEffect(()=>{if(audio.current?.paused) setIndex(undefined)},[editorFrame]);
  const i=Math.min(index ?? 0,frameCount(timeline)-1);
  const frame:EditorFrame=index===undefined && editorFrame && editorFrame[0].id===timeline.id
    ? editorFrame : [timeline,i,sample(i)];
  return <section aria-label="展会海报">
    <Artwork {...{letters,portrait,frame,still:frozen}}/>
    {failed && <p role="alert">无法播放配音，已显示静态稿。</p>}
    {!frozen && <audio key={snapshot.motion.revision} ref={audio} src={audioUrl} preload="auto" controls aria-label="海报配音"
      style={{maxWidth:'100%'}} onError={()=>fail(true)}
      onLoadedMetadata={e=>{if(Math.abs(e.currentTarget.duration*1e6-timeline.durationUs)>1000) fail(true)}}/>}
  </section>;
}
