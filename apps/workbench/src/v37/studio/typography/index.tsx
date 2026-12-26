import { useEffect, useMemo, useRef, useState } from 'react';
import { sha256Hex } from '@kaiwu/core-contracts';
import { downloadGraphic, type DeliveryProps } from '../delivery/index.js';
import type { GraphicInput, GraphicAccess } from '@kaiwu/graphic-engine/archive';
import type { GraphicFormat } from '@kaiwu/graphic-engine/export';
import { boardLosses, exportTypographyBoard, openTypography, proposeTypography, renderTypographyBoard,
  type Layout, type Typography, type TypographyBase, type TypographyGuard }
  from '@kaiwu/graphic-engine/typography';
import './typography.css';

export interface TypographyProps {
  input:GraphicInput;
  layerId:string;
  access:GraphicAccess;
  guard:TypographyGuard;
  pending:boolean;
  onPropose:(candidate:GraphicInput,base:TypographyBase)=>Promise<void>;
  authorize?:DeliveryProps['authorize'];
}

const labels={
  PUNCTUATION:'行首或行尾标点异常，请调整框宽或换行',
  MISSING_GLYPH:'缺字，请更换已授权字体',UNSUPPORTED_CLUSTER:'暂不支持该组合字形',
  WORD_SPLIT:'长型号被拆行，请扩大文本框',CLIPPED:'可能裁切，请检查画板和文本框',
  PATH_NEWLINE:'一条路径只容纳一行，请移除换行',
};
const message=(error:unknown)=>error instanceof Error?error.message:'无法读取排版数据';
const modes={horizontal:'横排',strict:'横排 · 标点禁则',vertical:'竖排 · 从右到左',path:'沿曲线'};
const blends={'source-over':'正常',multiply:'正片叠底',screen:'滤色',overlay:'叠加',darken:'变暗',lighten:'变亮'};
const fields={size:'字号',tracking:'字距',lineHeight:'行距 / 列距',width:'框宽',height:'框高'};

export function TypographyInspector(props:TypographyProps) {
  const {input,layerId,access}=props;
  const opened=useMemo(()=>{
    try { return openTypography(input,layerId,access); }
    catch (e) { return message(e); }
  },[input,layerId,access]);
  if (typeof opened==='string') return <p role="alert">{layerId} · {opened}</p>;
  return <Editor key={JSON.stringify(opened.base)} {...props} {...opened}/>;
}

function Editor({input,layerId,access,guard,pending,base,layout,onPropose,authorize}:
  TypographyProps & {base:TypographyBase;layout:Layout}) {
  const boardId=input.doc.project.layers.find(l=>l.id===layerId)!.boardId;
  const [stack,setStack]=useState([{source:layout.text.source,options:layout.options}]);
  const [index,setIndex]=useState(0);
  const [format,setFormat]=useState<GraphicFormat>('png');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [preedit,setPreedit]=useState<string>();
  const [showCurve,setShowCurve]=useState(false);
  const [showSize,setShowSize]=useState(false);
  const ime=useRef(false);
  const host=useRef<HTMLDivElement>(null);
  const current=stack[index]!;
  const {source,options}=current;
  const fx=options.effects;
  const dirty=JSON.stringify(current)!==JSON.stringify({source:layout.text.source,options:layout.options});
  function push(next:typeof current) {
    if (JSON.stringify(next)===JSON.stringify(current)) return;
    const history=[...stack.slice(0,index+1),next].slice(-100);
    setStack(history);
    setIndex(history.length-1);
    setError('');
  }
  const change=(patch:Partial<typeof source>)=>push({source:{...source,...patch},options});
  const style=(patch:Partial<Typography>)=>push({source,options:{...options,...patch}});
  const effect=(patch:Partial<typeof fx>)=>style({effects:{...fx,...patch}});
  const draft=useMemo(()=>{
    try {
      const candidate=proposeTypography(input,base,source,options,access,guard);
      return {candidate,losses:boardLosses(candidate,boardId,format,access)};
    } catch (e) { return message(e); }
  },[access,base,boardId,format,guard,input,options,source]);
  type Preview=Awaited<ReturnType<typeof renderTypographyBoard>>;
  const [preview,setPreview]=useState<{draft:typeof draft;result:Preview|string}>();
  useEffect(()=>{
    host.current?.replaceChildren();
    if (typeof draft==='string') return;
    let active=true;
    renderTypographyBoard(draft.candidate,boardId,access).then(result=>{
      if (!active) return;
      host.current?.replaceChildren(result.canvas);
      setPreview({draft,result});
    }).catch(e=>{ if (active) setPreview({draft,result:message(e)}); });
    return ()=>{ active=false; };
  },[draft,boardId,access]);
  const view=typeof draft==='string'?draft:preview?.draft===draft?preview.result:undefined;
  const issues=typeof view==='object'?view.issues:[];
  const ready=typeof view==='object' && preedit===undefined;
  async function send(action:()=>Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function download() {
    if (!authorize || dirty || !ready || issues.length) return;
    const identity=structuredClone(input.doc.project.identity);
    const {blob}=await exportTypographyBoard(input,boardId,format,access);
    const sha256=sha256Hex(new Uint8Array(await blob.arrayBuffer()));
    if (await authorize({identity,format,boardId,sha256,blob})!==true) throw Error('DENIED · 未获得导出授权');
    downloadGraphic(blob,'开物-'+identity.projectId+'-r'+identity.revision+'-'+boardId+'.'+format);
  }
  return <fieldset className="kw-typography" disabled={pending || busy} data-testid="kw37-typography">
    <legend>高级排版 · {layerId}</legend>
    <div ref={host} role="img" aria-label="画板预览"/>
    <div role="alert">{error || (typeof view==='string'?view:'')}
      {issues.slice(0,5).map((i,n)=><div key={n}>{i.layerId} · 第 {i.start+1} 位 · {labels[i.code]}</div>)}
      {issues.length>5 && <div>共 {issues.length} 处，请修正后复核</div>}
    </div>
    <div className="kw-type-actions">
      <button type="button" disabled={!index} onClick={()=>setIndex(index-1)}>撤销</button>
      <button type="button" disabled={index===stack.length-1} onClick={()=>setIndex(index+1)}>重做</button>
      <button type="button" disabled={!dirty || !ready} onClick={()=>{
        if (typeof draft!=='string') void send(()=>onPropose(draft.candidate,base));
      }}>提交提案</button>
    </div>
    <label>文字<textarea maxLength={10000} value={preedit??source.text}
      onCompositionStart={()=>{ime.current=true;setPreedit(source.text);}}
      onCompositionEnd={e=>{ime.current=false;setPreedit(undefined);change({text:e.currentTarget.value});}}
      onChange={e=>ime.current?setPreedit(e.target.value):change({text:e.target.value})}/></label>
    <label>字体<select value={source.fontHash} onChange={e=>change({fontHash:e.target.value})}>
      {access.fonts.filter(f=>access.scope.authorize('License',f.pin.licenseRef))
        .map(f=><option key={f.pin.sha256} value={f.pin.sha256}>{f.label}</option>)}</select></label>
    <label>排版<select value={options.mode} onChange={e=>style({mode:e.target.value as Typography['mode']})}>
      {Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {options.mode==='path' && <div className="kw-fold-card">
      <button type="button" className="kw-fold-toggle" aria-expanded={showCurve} onClick={()=>setShowCurve(v=>!v)}>曲线坐标（%）</button>
      {showCurve && <div className="kw-fold-body">{options.curve.map((v,i)=><label key={i}>{['起点','手柄一','手柄二','终点'][i>>1]} {i%2?'Y':'X'}
        <input type="number" min="0" max="100" step="1" value={Math.round(v*100)} onChange={e=>{
          const curve=structuredClone(options.curve);
          curve[i]=Number(e.target.value)/100;
          style({curve});
        }}/></label>)}</div>}
    </div>}
    <div className="kw-fold-card">
      <button type="button" className="kw-fold-toggle" aria-expanded={showSize} onClick={()=>setShowSize(v=>!v)}>尺寸与对齐</button>
      {showSize && <div className="kw-fold-body">
        <label>对齐<select value={source.align} onChange={e=>change({align:e.target.value as typeof source.align})}>
          <option value="left">起点</option><option value="center">居中</option><option value="right">末端</option>
        </select></label>
        {Object.entries(fields).map(([key,label])=><label key={key}>{label}
          <input type="number" step="any" value={source[key as keyof typeof fields]}
            onChange={e=>change({[key]:Number(e.target.value)})}/></label>)}
      </div>}
    </div>
    <label>填色<select value={fx.gradient} onChange={e=>effect({gradient:e.target.value as typeof fx.gradient})}>
      <option value="none">纯色</option><option value="linear">线性渐变</option><option value="radial">径向渐变</option>
    </select></label>
    {fx.gradient==='none'?<label>文字色<input type="color" value={source.color} onChange={e=>change({color:e.target.value})}/></label>:<>
      <label>起始色<input type="color" value={fx.from} onChange={e=>effect({from:e.target.value})}/></label>
      <label>结束色<input type="color" value={fx.to} onChange={e=>effect({to:e.target.value})}/></label>
      {fx.gradient==='linear' && <label>角度<input type="number" min="-360" max="360" value={fx.angle}
        onChange={e=>effect({angle:Number(e.target.value)})}/></label>}
    </>}
    <label>混合<select value={fx.blend} onChange={e=>effect({blend:e.target.value as typeof fx.blend})}>
      {Object.entries(blends).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>亮度 %<input type="number" min="0" max="200" value={fx.brightness}
      onChange={e=>effect({brightness:Number(e.target.value)})}/></label>
    <label>对比度 %<input type="number" min="0" max="200" value={fx.contrast}
      onChange={e=>effect({contrast:Number(e.target.value)})}/></label>
    <label>导出预检<select value={format} onChange={e=>setFormat(e.target.value as GraphicFormat)}>
      <option value="png">PNG</option><option value="jpg">JPG</option><option value="svg">基础 SVG</option>
    </select></label>
    {typeof draft!=='string' && <ul>{draft.losses.map((l,i)=><li key={i}>{l.layerId} · {l.reason}</li>)}</ul>}
    <small>请保留工程包以继续编辑。导出只生成副本。</small>
    {authorize && <button type="button" disabled={dirty || !ready || !!issues.length}
      onClick={()=>void send(download)}>请求导出副本</button>}
  </fieldset>;
}
