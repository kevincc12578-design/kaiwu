import { useEffect, useRef, useState } from 'react';
import { inspectRedraw, rectangle } from '@kaiwu/graphic-engine/composite';
import { prepareRedraw, type Current, type Existing, type RedrawPreview, type RedrawSession } from './session.js';
import './panel.css';

export * from './session.js';
export interface RedrawProps {
  current:Current;
  read:(assetId:string)=>Promise<Blob>;
  existing?:Existing;
  onReview?:(preview:RedrawPreview)=>Promise<void>;
}

const hints:Record<string,string>={
  DENIED:'请核对素材许可、选区及羽化带授权。',
  LOCKED_TARGET:'图层受保护或锁定内容有变化，请重新选择。',
  STALE_BASE:'工程修订已变化，请重新读取。',
  INVALID_MASK:'请输入原图内的整数像素范围，羽化为 0 至 64。',
  INVALID_IMAGE:'请使用 800 万像素以内的静态 PNG。',
  CAPABILITY_GAP:'仅支持未锁定的位图与非交错 8 位 RGB 或 RGBA PNG，请核对颜色配置。',
  SIZE_MISMATCH:'候选宽高比须与裁切图一致。',
  ASSET_MISMATCH:'素材摘要或尺寸不符，请重新读取原件。',
  NO_CHANGE:'合成后没有像素变化。',
  RECONCILE:'生成结果或费用未核实，请先对账。不会自动重试。',
};
function explain(e:unknown) {
  return (e instanceof Error&&hints[e.message])||'核对失败，请重新读取工程和授权。';
}
function Picture({blob,label}:{blob:Blob;label:string}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    const next=URL.createObjectURL(blob);
    setUrl(next);
    return ()=>URL.revokeObjectURL(next);
  },[blob]);
  return <figure><figcaption>{label}</figcaption>
    {url&&<img alt={label} src={url}/>}
  </figure>;
}

export function RedrawPanel(props:RedrawProps) {
  let info;
  try { info=inspectRedraw(props.current()); }
  catch(e) { return <p role="alert">限定区域重绘 · {explain(e)}</p>; }
  return <Panel key={info.base} {...props} info={info}/>;
}
function Panel({current,read,existing,onReview,info}:{info:ReturnType<typeof inspectRedraw>}&RedrawProps) {
  const {p,base}=info;
  const [fields,setFields]=useState({x:'',y:'',width:'',height:'',feather:'0'});
  const [session,setSession]=useState<RedrawSession>();
  const [manual,setManual]=useState<File>();
  const [licensed,setLicensed]=useState(false);
  const [preview,setPreview]=useState<RedrawPreview>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const alive=useRef(true);
  const latest=useRef(current);
  useEffect(()=>{latest.current=current;},[current]);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  function reset() {
    setSession(undefined); setPreview(undefined); setManual(undefined); setLicensed(false);
  }
  async function run(action:()=>Promise<void>) {
    setBusy(true); setError('');
    try { await action(); }
    catch(e) { reset(); setError(explain(e)); }
    finally { setBusy(false); }
  }
  async function prepare() {
    reset();
    const {x,y,width,height,feather}=fields;
    if(!Object.values(fields).every(s=>/^\d+$/.test(s))) throw Error('INVALID_MASK');
    const mask=rectangle(p.pixelWidth,p.pixelHeight,{x:+x,y:+y,width:+width,height:+height});
    if(inspectRedraw(current()).base!==base) throw Error('STALE_BASE');
    const file=await read(p.assetId);
    if(!alive.current||inspectRedraw(current()).base!==base) throw Error('STALE_BASE');
    setSession(await prepareRedraw(()=>latest.current(),file,mask,+feather));
  }
  const names={x:'左',y:'上',width:'宽',height:'高',feather:'向外羽化'};
  return <fieldset disabled={busy} className="gs-redraw" data-testid="kw37-redraw">
    <legend>限定区域重绘</legend>
    <p>原图 {p.pixelWidth} × {p.pixelHeight} px。按原图左上角填写像素，羽化带也须获准。仅在本机预览。</p>
    <div className="gs-redraw-pair">
    {(Object.keys(names) as (keyof typeof names)[]).map(k=><label key={k}>
      {names[k]} <input type="number" min={k==='width'||k==='height'?1:0} value={fields[k]}
        onChange={e=>{reset();setFields({...fields,[k]:e.target.value});}}/>
    </label>)}
    </div>
    <button type="button" onClick={()=>run(prepare)}>裁切授权区域</button>
    {session&&<>
      <div className="gs-redraw-pair">
        <Picture label="本机裁切" blob={session.reference.png}/>
        <Picture label="蒙版与羽化带" blob={session.maskPng}/>
      </div>
      <label>本机候选 PNG（{session.box.width} × {session.box.height} 或同比例）
        <input type="file" accept="image/png" style={{maxWidth:'100%'}} onChange={e=>{
          setPreview(undefined);setManual(e.target.files?.[0]);setLicensed(false);
        }}/>
      </label>
      <label><input type="checkbox" checked={licensed} onChange={e=>{
        setPreview(undefined);setLicensed(e.target.checked);
      }}/>已获准使用本机候选</label>
      <button type="button" disabled={!manual||!licensed} onClick={()=>run(async()=>{
        setPreview(await session.compose({kind:'manual',png:manual!,licensed}));
      })}>合成预览</button>
      {existing&&<button type="button" onClick={()=>run(async()=>{
        setPreview(await session.compose({kind:'gflow',existing}));
      })}>读取已有生成候选</button>}
      {preview&&<>
        <div className="gs-redraw-pair">
          <Picture label="合成预览" blob={preview.result}/>
          <Picture label="像素差异" blob={preview.diffPng}/>
        </div>
        <p role="status">变化 {preview.evidence.changed} 像素，尚未写入工程。</p>
        {onReview&&<button type="button" onClick={()=>run(async()=>{
          await preview.verify();
          if(alive.current) await onReview(preview);
        })}>交给工程审阅</button>}
      </>}
      <button type="button" onClick={reset}>放弃预览</button>
    </>}
    {error&&<p role="alert">{error}</p>}
  </fieldset>;
}
