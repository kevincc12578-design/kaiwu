import { useRef, useState } from 'react';
import { sha256Hex, v37 } from '@kaiwu/core-contracts';
import { archiveLimit, inspectGraphic, openGraphic, packGraphic, type GraphicAccess,
  type GraphicInput } from '@kaiwu/graphic-engine/archive';
import { exportGraphic, type GraphicFormat } from '@kaiwu/graphic-engine/export';

export * from '@kaiwu/graphic-engine/archive';
export * from '@kaiwu/graphic-engine/export';

type Awaitable<T> = T | Promise<T>;
export interface DeliveryProps {
  /** Omit when opening from an empty workspace. */
  current?: {input:GraphicInput; access:GraphicAccess; boardId:string; canvas:()=>SVGSVGElement|null};
  /** Resolve from target storage, never from the package's grants. */
  resolveAccess: (hint:ReturnType<typeof inspectGraphic>)=>Awaitable<GraphicAccess>;
  /** Host validates extension, conflicts and trusted document before replacing the active project. */
  onOpen?: (candidate:GraphicInput, sha256:string)=>Awaitable<void>;
  /** Final service check for this exact revision, format and output. Fail closed. */
  authorize: (request:{identity:v37.Identity; format:GraphicFormat|'zip'; boardId?:string;
    sha256:string; blob:Blob})=>Awaitable<boolean>;
}

export function downloadGraphic(blob:Blob, name:string) {
  const a = document.createElement('a');
  a.download = name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_');
  a.href = URL.createObjectURL(blob);
  document.body.append(a);
  try { a.click(); }
  finally {
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
}

export function DeliveryButtons({current,resolveAccess,onOpen,authorize}:DeliveryProps) {
  const file = useRef<HTMLInputElement>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function run(work:()=>Promise<string>) {
    setBusy(true);
    setMessage('');
    try { setMessage(await work()); }
    catch(e) { setMessage('未完成 · ' + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  }
  async function open(selected:File) {
    if (!onOpen) throw Error('请先切换工程');
    if (selected.size > archiveLimit) throw Error('ARCHIVE_LIMIT');
    const bytes = new Uint8Array(await selected.arrayBuffer());
    const hint = inspectGraphic(bytes);
    const candidate = openGraphic(bytes,await resolveAccess({...hint}));
    await onOpen(candidate,hint.sha256);
    return '已打开修订 ' + candidate.doc.project.identity.revision;
  }
  async function save(format:GraphicFormat|'zip') {
    if (!current) throw Error('请先打开工程');
    const {input,access,boardId,canvas} = current;
    const doc = v37.decode('GraphicProject',JSON.stringify(input.doc),access.scope);
    const identity = doc.project.identity;
    let blob:Blob;
    if (format === 'zip') blob = new Blob([packGraphic(input,access)],{type:'application/zip'});
    else {
      const svg = canvas();
      if (!svg) throw Error('请先打开画板');
      blob = await exportGraphic(svg,{...input,doc},boardId,format,access);
    }
    const sha256 = sha256Hex(new Uint8Array(await blob.arrayBuffer()));
    if (await authorize({identity,format,boardId:format==='zip'?undefined:boardId,sha256,blob}) !== true)
      throw Error('DENIED');
    const name = '开物-' + identity.projectId + '-r' + identity.revision +
      (format==='zip' ? '.kw37.zip' : '-' + boardId + '.' + format);
    downloadGraphic(blob,name);
    return '已请求下载 ' + name;
  }
  return <div role="group" aria-label="工程与交付" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
    {onOpen && <><input type="file" accept=".zip" ref={file} hidden onChange={e=>{
      const selected = e.target.files?.[0];
      e.target.value = '';
      if (selected) void run(()=>open(selected));
    }}/>
    <button type="button" disabled={busy} onClick={()=>file.current?.click()}>打开工程包</button></>}
    {current && <>
      <button type="button" disabled={busy} onClick={()=>run(()=>save('zip'))}>工程另存为</button>
      {(['png','jpg','svg'] as const).map(format=>
        <button type="button" key={format} disabled={busy} onClick={()=>run(()=>save(format))}>
          导出 {format.toUpperCase()}
        </button>)}
      <small>基础 SVG 保留图层和形状，文字逐层转为透明图片。修改文字请用工程包和授权字体。</small>
    </>}
    <span role="status" style={{overflowWrap:'anywhere'}}>{busy?'正在核验…':message}</span>
  </div>;
}
