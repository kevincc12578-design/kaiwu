import { useState, type FormEvent } from 'react';
import type { Scene, Layer } from '@kaiwu/graphic-engine';
import { editObject, effectivePpi, objectRef, type ObjectChange, type ObjectPayload,
  type Original, type PathObject } from '@kaiwu/graphic-engine';
import './objects.css';

// Local geometry only. GraphicStudio supplies visibility, opacity and nested matrices.
export function SvgObject({payload:p,original:o}:{payload:ObjectPayload; original?:Original}) {
  const {width:w,height:h} = p;
  if (p.kind === 'bitmap') {
    if (!o || o.assetId !== p.assetId || o.sha256 !== p.sha256 || o.pixelWidth !== p.pixelWidth ||
      o.pixelHeight !== p.pixelHeight || !/^data:image\/(png|jpeg|webp);base64,/.test(o.href))
      throw Error('ASSET_MISMATCH');
    const {x,y,width,height} = p.crop;
    return <svg width={w} height={h} viewBox={`${x} ${y} ${width} ${height}`} preserveAspectRatio="none" overflow="hidden">
      <image href={o.href} width={o.pixelWidth} height={o.pixelHeight} preserveAspectRatio="none"/>
    </svg>;
  }
  return <g fill={p.fill} stroke={p.stroke} strokeWidth={p.strokeWidth} strokeLinejoin="round">
    {p.shape === 'ellipse' ? <ellipse cx={w/2} cy={h/2} rx={w/2} ry={h/2}/> :
      p.shape === 'triangle' ? <polygon points={`${w/2},0 ${w},${h} 0,${h}`}/> : <rect width={w} height={h}/>}
  </g>;
}

export interface ObjectInspectorProps {
  tree: Scene;
  id: string;
  payload: ObjectPayload;
  protectedIds: ReadonlySet<string>;
  minimumPpi?: number;
  pending?: boolean;
  commit: (change:ObjectChange)=>Promise<unknown>;
  undoSaved?: ()=>Promise<unknown>;
}

function field(label:string,name:string,value:number,step:number|'any'='any') {
  return <label>{label}<input type="number" name={name} required step={step} defaultValue={value}/></label>;
}

function rotated([a,b,c,d]:Layer['matrix'],x:number,y:number,degrees:number):Layer['matrix'] {
  const r = degrees*Math.PI/180, s = Math.sin(r), t = Math.cos(r);
  return [a*t-b*s,a*s+b*t,c*t-d*s,c*s+d*t,x,y];
}

export function ObjectInspector(props:ObjectInspectorProps) {
  const {tree,id,payload,protectedIds} = props;
  const node = tree.nodes.get(id);
  if (!node || node.layer.payloadRef !== objectRef(payload)) return <p role="alert">请重新载入图层内容。</p>;
  for (let n: typeof node | undefined = node; n; n = n.parent) {
    if (n.locked || !n.visible || protectedIds.has(n.layer.id) || node.children.length)
      return <p role="status">图层受保护或不可见，无法修改。</p>;
  }
  return <Fields key={JSON.stringify([tree.doc.project.identity,id,node.layer.payloadRef])} {...props}/>;
}

function Fields({tree,id,payload:p,protectedIds,minimumPpi,pending,commit,undoSaved}:ObjectInspectorProps) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const node = tree.nodes.get(id)!;
  const {matrix,opacity} = node.layer;
  const resolution = p.kind === 'bitmap' && minimumPpi !== undefined
    ? effectivePpi(p,tree.board,node.world,minimumPpi) : undefined;
  async function run(action:()=>Promise<unknown>) {
    if (pending || busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : '提交失败，请重试'); }
    finally { setBusy(false); }
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const number = (name:string)=>Number(data.get(name));
    const frame = {width:number('width'),height:number('height')};
    const payload:ObjectPayload = p.kind === 'bitmap'
      ? {...p,...frame,crop:{x:number('left'),y:number('top'),width:number('cw'),height:number('ch')}}
      : {...p,...frame,shape:data.get('shape') as PathObject['shape'],fill:String(data.get('fill')),
        stroke:String(data.get('stroke')),strokeWidth:number('strokeWidth')};
    void run(()=>commit(editObject(tree,id,p,{
      payload,opacity:number('opacity'),matrix:rotated(matrix,number('x'),number('y'),number('rotation'))
    },tree.doc.project.identity.revision,protectedIds)));
  }
  return <form className="gs-objects" onSubmit={submit}>
    <fieldset disabled={pending || busy}>
      <legend>{p.kind === 'bitmap' ? '图片裁切 · 原图像素' : '基础形状'}</legend>
      {p.kind === 'bitmap' ? <>
        {field('左边距','left',p.crop.x,1)}{field('上边距','top',p.crop.y,1)}
        {field('裁切宽','cw',p.crop.width,1)}{field('裁切高','ch',p.crop.height,1)}
        {resolution && <span role="status">当前 {resolution.x.toFixed(1)} × {resolution.y.toFixed(1)} PPI
          · {resolution.meetsMinimum ? '达到' : '低于'} {resolution.minimum} PPI</span>}
      </> : <>
        <label>形状<select name="shape" defaultValue={p.shape}>
          <option value="rect">矩形</option><option value="ellipse">椭圆</option><option value="triangle">三角形</option>
        </select></label>
        {field('描边宽度','strokeWidth',p.strokeWidth)}
        <label>填充<input name="fill" required defaultValue={p.fill}/></label>
        <label>描边<input name="stroke" required defaultValue={p.stroke}/></label>
        <small>颜色用 #RRGGBB，透明用 none</small>
      </>}
      {field('横坐标','x',matrix[4])}{field('纵坐标','y',matrix[5])}
      {field('放置宽','width',p.width)}{field('放置高','height',p.height)}
      {field('再旋转（度）','rotation',0)}{field('不透明度 0–1','opacity',opacity)}
      <button type="submit">应用修改</button>
      {undoSaved && <button type="button" onClick={()=>void run(undoSaved)}>撤销修改</button>}
    </fieldset>
    {error && <p role="alert">未保存 · {error}</p>}
  </form>;
}
