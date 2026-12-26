import {useLayoutEffect,useRef} from 'react';
import {sha256Hex} from '@kaiwu/core-contracts';
import {renderer} from './renderer.js';
import type {SpatialScene} from './bind.js';
export * from './bind.js';

// The service supplies the approved hash pair independently of the opened project.
export type CheckedStill={sourceHash:string;sha256:string;png:Uint8Array};
export type SpatialProps={scene:SpatialScene;index:number;still:CheckedStill;label:string};

function checkedURL(scene:SpatialScene,still:CheckedStill) {
  const bytes=new Uint8Array(still.png);
  const data=new DataView(bytes.buffer);
  if (still.sourceHash!==scene.sourceHash || sha256Hex(bytes)!==still.sha256 ||
    data.getUint32(0)!==0x89504e47 || data.getUint32(4)!==0x0d0a1a0a ||
    data.getUint32(16)!==Math.ceil(scene.width) || data.getUint32(20)!==Math.ceil(scene.height))
    throw Error('RECHECK_REQUIRED');
  // Never allow an animated PNG to keep playing in reduced mode.
  for (let i=8;i+12<=bytes.length;i+=12+data.getUint32(i)) {
    if (data.getUint32(i+4)===0x6163544c) throw Error('ANIMATED_STILL');
  }
  return URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
}

const owners=new WeakMap<Document,WebGL2RenderingContext>();
const released='kw37-spatial-released';

// Demand driven. MX03 owns playback, seeking and pause. Do not run a second clock.
export function SpatialStage({scene,index,still,label}:SpatialProps) {
  const root=useRef<HTMLDivElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const poster=useRef<HTMLImageElement>(null);
  const status=useRef<HTMLSpanElement>(null);
  const seek=useRef<(n:number)=>void>(()=>{});
  const latest=useRef(index);
  useLayoutEffect(()=>{
    const surface=canvas.current!,doc=surface.ownerDocument;
    return ()=>{
      // Retain ownership across source changes and React strict-mode remounts.
      queueMicrotask(()=>{
        const owner=owners.get(doc);
        if (surface.isConnected || owner?.canvas!==surface) return;
        owner.getExtension('WEBGL_lose_context')?.loseContext();
        owners.delete(doc);
        doc.dispatchEvent(new Event(released));
      });
    };
  },[]);
  useLayoutEffect(()=>{
    const host=root.current!,surface=canvas.current!,image=poster.current!,message=status.current!;
    const doc=surface.ownerDocument;
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    let ready=false,visible=false,closed=false,failed='',last=-1;
    let gpu:ReturnType<typeof renderer>|undefined;
    let gl:WebGL2RenderingContext|null=null;
    let url='';
    function show(mode:string) {
      host.dataset.mode=mode;
      surface.hidden=mode!=='live';
      image.hidden=!ready || mode==='live';
      message.textContent=mode==='unverified' ? '静帧缺失或与工程不符，请重新核验。'
        : mode==='lost' || mode==='unavailable' || mode==='busy' ? '空间预览不可用，已显示静帧。' : '';
    }
    function lost() {
      failed='lost';
      show(failed);
    }
    function refresh() {
      if (!ready || closed) return;
      if (failed) return show(failed);
      if (media.matches) return show('reduced');
      if (doc.hidden || !visible) return show('paused');
      if (!gpu) {
        const owner=owners.get(doc);
        if (owner && owner.canvas!==surface) return show('busy');
        try {
          gl=owner ?? surface.getContext('webgl2',{alpha:true,antialias:true});
          if (!gl || gl.isContextLost()) throw Error('NO_DEVICE');
          owners.set(doc,gl);
          gpu=renderer(gl);
        } catch {
          failed='unavailable';
          return show(failed);
        }
      }
      if (last!==latest.current) {
        try {
          gpu.draw(scene.frame(latest.current));
          last=latest.current;
          surface.dataset.frame=String(last);
        } catch {
          failed=gl?.isContextLost() ? 'lost' : 'unavailable';
          return show(failed);
        }
      }
      show('live');
    }
    show('loading');
    const observer=new IntersectionObserver(([entry])=>{
      visible=!!entry?.isIntersecting;
      refresh();
    });
    observer.observe(host);
    surface.addEventListener('webglcontextlost',lost);
    doc.addEventListener(released,refresh);
    doc.addEventListener('visibilitychange',refresh);
    media.addEventListener('change',refresh);
    seek.current=refresh;
    try {
      if (scene.width>4096 || scene.height>4096 || scene.width*scene.height>8388608)
        throw Error('BOARD_BUDGET');
      url=checkedURL(scene,still);
      image.src=url;
      image.decode().then(()=>{
        if (closed) return;
        ready=true;
        refresh();
      },()=>{if (!closed) show('unverified')});
    } catch { show('unverified'); }
    return ()=>{
      closed=true;
      seek.current=()=>{};
      observer.disconnect();
      doc.removeEventListener(released,refresh);
      doc.removeEventListener('visibilitychange',refresh);
      media.removeEventListener('change',refresh);
      surface.removeEventListener('webglcontextlost',lost);
      gpu?.dispose();
      if (url) URL.revokeObjectURL(url);
      image.removeAttribute('src');

    };
  },[scene,still]);
  useLayoutEffect(()=>{
    latest.current=index;
    seek.current(index);
  },[index]);
  return <><div ref={root} data-testid="kw37-spatial" style={{position:'relative',display:'grid',width:'100%',
    aspectRatio:scene.width+'/'+scene.height}}>
    <img ref={poster} alt={label} style={{width:'100%',height:'100%'}}/>
    <canvas ref={canvas} aria-label={label} role="img" width={Math.ceil(scene.width)}
      height={Math.ceil(scene.height)} style={{width:'100%',height:'100%'}}/>
  </div>
  <span ref={status} role="status"/>
  </>;
}
