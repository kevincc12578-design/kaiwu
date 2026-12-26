import {useRef,useState} from 'react';
import {channels,templates,type TemplateId} from './catalog.js';

export interface TemplateGalleryProps {
  onChoose:(id:TemplateId)=>Promise<void>;
  disabled?:boolean;
}

export function TemplateGallery({onChoose,disabled}:TemplateGalleryProps) {
  const pending=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [showSpecs,setShowSpecs]=useState(false);
  async function choose(id:TemplateId) {
    if (pending.current || disabled) return;
    pending.current=true;
    setBusy(true);
    setMessage('正在准备画板…');
    try {
      await onChoose(id);
      setMessage(templates[id].label+'已载入，请检查各尺寸。');
    } catch (error) {
      setMessage('未载入模板。'+String(error));
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }
  return <section aria-label="多尺寸模板">
    <h3>从母稿新建</h3>
    <p>五种屏幕尺寸及 A4、A3 审阅稿。纸张需另行打样。</p>
    <div style={{display:'grid',gap:8}}>
      {(Object.keys(templates) as TemplateId[]).map(id=>
        <button key={id} type="button" disabled={disabled||busy} onClick={()=>void choose(id)}>
          <strong>{templates[id].label}</strong> · {templates[id].title.replace('\n',' / ')}
        </button>)}
    </div>
    <div className="kw-fold-card">
      <button type="button" className="kw-fold-toggle" aria-expanded={showSpecs} onClick={()=>setShowSpecs(v=>!v)}>画板规格</button>
      {showSpecs && <ul>{channels.map(([key,w,h,u])=><li key={key}>{w} × {h} {u}</li>)}</ul>}
    </div>
    <p role="status">{message}</p>
  </section>;
}