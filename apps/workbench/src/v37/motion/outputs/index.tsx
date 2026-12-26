import {useRef,useState} from 'react';
import {canonicalJson,sha256Hex,type v37} from '@kaiwu/core-contracts';
import {downloadGraphic} from '../../studio/delivery/index.js';
import {pin,prepareFrames,type Source,type Channel} from './frames.js';
import {offlinePage,type Format} from './offline.js';

export {prepareFrames,type Frames,type Source,type Channel} from './frames.js';
export type {Format};
export {reflowPoster,type ResponsivePoster} from '../responsive/poster.js';

const channels={poster:'story',motion:'wide',hero:'cover',screen:'wide'} as const;
const names={poster:'静态海报 PNG',motion:'离线动态 HTML',hero:'网页首屏',screen:'大屏循环'};
export type Request={identity:v37.Identity;sourceHash:string;timelineHash:string;boardId:Channel;
  format:Format;blob:Blob;sha256:string};
export type Authorize=(request:Request)=>boolean|Promise<boolean>;

/** Compare before opening. The digest must come from trusted delivery history. */
export async function verifyOutput(blob:Blob,expectedSha256:string) {
  if (sha256Hex(new Uint8Array(await blob.arrayBuffer()))!==expectedSha256) throw Error('RECHECK_REQUIRED');
}

export async function output(source:Source,format:Format,authorize:Authorize,boardId:Channel=channels[format]) {
  if (!Object.hasOwn(names,format)) throw Error('UNSUPPORTED_FORMAT');
  const f=await prepareFrames(source,boardId);
  const blob=format==='poster'?await new Promise<Blob>((resolve,reject)=>
    f.still.toBlob(b=>b?resolve(b):reject(Error('ENCODE_FAILED')),'image/png')):offlinePage(f,format);
  const sha256=sha256Hex(new Uint8Array(await blob.arrayBuffer()));
  const {identity,sourceHash}=f;
  const timelineHash=sha256Hex(canonicalJson(f.timeline));
  if (pin(source).sourceHash!==sourceHash) throw Error('STALE_BASE');
  if (await authorize({identity,sourceHash,timelineHash,boardId,format,sha256,blob})!==true) throw Error('DENIED');
  if (pin(source).sourceHash!==sourceHash) throw Error('STALE_BASE');
  return {blob,sha256,sourceHash,name:'开物-'+identity.projectId+'-r'+identity.revision+'-'+boardId+'-'+format+
    (format==='poster'?'.png':'.html')};
}

export function MotionOutputs(props:Source & {authorize:Authorize}) {
  const active=useRef(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  async function save(format:Format) {
    if (active.current) return;
    active.current=true;
    setBusy(true);
    try {
      const result=await output(props,format,props.authorize);
      downloadGraphic(result.blob,result.name);
      setStatus('已请求下载 '+result.name);
    } catch(e) {setStatus('未完成 · '+(e instanceof Error?e.message:String(e)))}
    finally {active.current=false;setBusy(false)}
  }
  return <div
    role="group"
    aria-label="动效与网页交付"
    style={{
      display:'flex',
      gap:8,
      flexWrap:'wrap',
      alignItems:'center',
      color:'var(--kw-ink, #171513)',
      fontFamily:'var(--kw-font-sans, "Inter", "Noto Sans SC", system-ui, sans-serif)',
    }}
  >
    {(Object.keys(names) as Format[]).map(k=>
      <button
        key={k}
        type="button"
        disabled={busy}
        onClick={()=>void save(k)}
        style={{
          background:'var(--kw-surface-elevated, #FAF9F6)',
          color:'var(--kw-ink, #171513)',
          border:'1px solid var(--kw-border, #E2DFD7)',
          borderRadius:'var(--kw-radius-sm, 6px)',
          padding:'5px 10px',
          cursor:'pointer',
        }}
      >{names[k]}</button>)}
    <span role="status" style={{ fontSize: 12, color: 'var(--kw-ink-muted, #5C564E)' }}>{busy?'正在核验…':status}</span>
  </div>;
}
