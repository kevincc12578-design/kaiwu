import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { layoutText, reopenText, requireTextFont, type GraphicProject, type TextFont, type TextPayload,
  type TextSource, type TextIssue } from '@kaiwu/graphic-engine';
import './text.css';

export interface StudioText {
  fonts: readonly TextFont[];
  // Authorized payloads for this project. Replace the map on a new snapshot.
  payloads: ReadonlyMap<string, unknown>;
}

export function openTexts(doc:GraphicProject, resources?:StudioText) {
  const texts = new Map<string,TextPayload>();
  const errors = new Map<string,string>();
  if (resources) for (const layer of doc.project.layers) {
    if (layer.kind !== 'text') continue;
    const ref = layer.payloadRef;
    try {
      if (!resources.payloads.has(ref)) throw Error('缺少文字数据，请补齐工程。');
      const payload = texts.get(ref) ?? reopenText(resources.payloads.get(ref),ref,resources.fonts);
      requireTextFont(resources.fonts.find(f=>f.pin.sha256===payload.font.sha256)!);
      texts.set(ref,payload);
    } catch (e) {
      const code = e instanceof Error ? e.message : '文字数据无法读取';
      errors.set(layer.id,code==='MISSING_FONT' || code==='FONT_NOT_LOADED'
        ? '缺少已授权字体，请按原摘要补齐字体。' : code);
    }
  }
  return {texts,errors};
}

export function SvgText({payload}:{payload:TextPayload}) {
  const id = useId();
  const {source:s,lines} = payload;
  return <g aria-label={s.text} data-text-font={s.fontHash}>
    <defs><clipPath id={id}><rect width={s.width} height={s.height}/></clipPath></defs>
    <rect width={s.width} height={s.height} fill="transparent"/>
    <g clipPath={'url(#'+id+')'} fill={s.color}
      style={{fontFamily:'kw37_'+s.fontHash,fontSize:s.size,fontWeight:400,fontStyle:'normal',
        letterSpacing:0,wordSpacing:0,whiteSpace:'pre',direction:'ltr',textAnchor:'start',textRendering:'geometricPrecision'}}>
      {lines.map(l=><g key={l.start} data-line={l.start}>
        {l.glyphs.map(g=>g.id
          ? <text key={g.start} x={g.x} y={l.baseline}>{s.text.slice(g.start,g.end).normalize('NFC')}</text>
          : <rect key={g.start} fill="none" stroke="var(--kw-state-blocked)" x={g.x+s.size*.1} y={l.baseline-s.size*.8}
            width={s.size*.8} height={s.size*.8}/>)}
      </g>)}
    </g>
  </g>;
}

const labels = {
  MISSING_GLYPH:'缺字', UNSUPPORTED_CLUSTER:'暂不支持该组合字形', WORD_SPLIT:'型号过长，将拆行',
  CLIPPED:'文字超出文本框，可能裁切', PUNCTUATION:'标点位于异常行首或行尾',
};
function describe(issue:TextIssue, s:TextSource, fonts:readonly TextFont[]) {
  const sample = s.text.slice(issue.start, issue.end);
  const alternatives = issue.code==='MISSING_GLYPH'
    ? fonts.filter(f=>f.glyph(sample.normalize('NFC').codePointAt(0)!).id).map(f=>f.label) : [];
  return labels[issue.code]+' · 第 '+(issue.start+1)+' 位 '+sample.slice(0,24)+
    (alternatives.length ? '。可整层换用 '+alternatives.join('、') : '');
}

interface Props {
  id:string;
  payloadRef:string;
  drafts:Map<string,{ref:string; stack:TextSource[]}>;
  saved:TextPayload;
  fonts:readonly TextFont[];
  pending:boolean;
  preview:(value:TextPayload|undefined)=>void;
  commit:(value:TextPayload)=>void;
  undoSaved?:()=>void;
}

const fields = {size:'字号',lineHeight:'行高',tracking:'字距',width:'框宽',height:'框高'} as const;

export function TextInspector({id,payloadRef,drafts,saved,fonts,pending,preview,commit,undoSaved}:Props) {
  const [stack,setStack] = useState(()=>{
    const cached = drafts.get(id);
    return cached?.ref===payloadRef ? cached.stack : [saved.source];
  });
  const source = stack.at(-1)!;
  const [preedit,setPreedit] = useState<string>();
  const composing = useRef(false);
  const dirty = JSON.stringify(source)!==JSON.stringify(saved.source);
  useLayoutEffect(()=>{
    if (dirty) drafts.set(id,{ref:payloadRef,stack});
    else drafts.delete(id);
  },[dirty,drafts,id,payloadRef,stack]);
  const draft = useMemo(()=>{
    try {
      const font = fonts.find(f=>f.pin.sha256===source.fontHash)!;
      requireTextFont(font);
      return layoutText(source,font);
    } catch { return undefined; }
  },[source,fonts]);
  useLayoutEffect(()=>{
    preview(dirty ? draft : undefined);
    return ()=>preview(undefined);
  },[draft,dirty,preview]);

  function patch(change:Partial<TextSource>) {
    setStack(history=>{
      const last = history.at(-1)!;
      const next = {...last,...change};
      return JSON.stringify(last)===JSON.stringify(next) ? history : [...history.slice(-99),next];
    });
  }
  const undo = stack.length>1 ? ()=>setStack(h=>h.slice(0,-1)) : !dirty ? undoSaved : undefined;
  const blocked = pending || preedit!==undefined;
  return <section className="gs-text" aria-label="中文排版" onKeyDown={e=>{
    if (e.nativeEvent.isComposing || composing.current) { e.stopPropagation(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='z' && !e.shiftKey) {
      e.preventDefault();
      if (!blocked) undo?.();
    }
  }}>
    <strong>文字 · {id}</strong>
    <textarea aria-label="文字内容" rows={4} maxLength={10000} disabled={pending}
      value={preedit ?? source.text}
      onCompositionStart={e=>{composing.current=true;setPreedit(e.currentTarget.value);}}
      onChange={e=>composing.current ? setPreedit(e.target.value) : patch({text:e.target.value})}
      onCompositionEnd={e=>{
        composing.current=false;
        setPreedit(undefined);
        patch({text:e.currentTarget.value});
      }}/>
    <fieldset disabled={blocked}>
      <label>字体<select aria-label="字体" value={source.fontHash} onChange={e=>patch({fontHash:e.target.value})}>
        {fonts.map(f=><option key={f.pin.sha256} value={f.pin.sha256}>{f.label}</option>)}
      </select></label>
      <div className="gs-text-grid">
        {(Object.keys(fields) as (keyof typeof fields)[]).map(k=><label key={k}>{fields[k]}
          <input type="number" step="any" value={Number.isFinite(source[k])?source[k]:''}
            onChange={e=>patch({[k]:e.target.valueAsNumber})}/>
        </label>)}
        <label>对齐<select value={source.align} onChange={e=>patch({align:e.target.value as TextSource['align']})}>
          <option value="left">居左</option><option value="center">居中</option><option value="right">居右</option>
        </select></label>
      </div>
      <label>字色<input type="color" value={source.color} onChange={e=>patch({color:e.target.value})}/></label>
      <div className="gs-text-actions">
        <button type="button" disabled={!undo} onClick={undo}>撤销文字</button>
        <button type="button" disabled={!dirty} onClick={()=>setStack([saved.source])}>还原</button>
        <button type="button" disabled={!dirty || !draft} onClick={()=>draft && commit(draft)}>保存文字</button>
      </div>
    </fieldset>
    <small role="status">{blocked ? (pending?'等待工程回执':'正在组合输入') :
      dirty?'未保存 · 关闭工程前请保存':'已载入'} · {draft?.lines.length ?? '—'} 行</small>
    {!draft && <div role="alert">请检查文字、字号、字距、行高和文本框尺寸。画板保留已保存版本。</div>}
    {!!draft?.issues.length && <div role="alert">
      {id} · 共 {draft.issues.length} 处需核对
      {draft.issues.slice(0,6).map((issue,i)=><div key={i}>{describe(issue,source,fonts)}</div>)}
    </div>}
  </section>;
}
