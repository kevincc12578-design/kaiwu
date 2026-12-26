import {useId,useRef,useState,type PointerEvent,type ReactNode} from 'react';
import type {Original,Scene} from '@kaiwu/graphic-engine';
import {SvgObject} from '../ObjectInspector.js';
import {
  beginPath,stepPath,curveData,pathBounds,pathPlan,editPath,
  type PathPayload,type PathValue,type PathChange,type Point,type Combine,type PathAction
} from '@kaiwu/graphic-engine/path';
import './paths.css';

// Boolean coverage in a luminance mask. White adds, black removes, difference
// inverts the covered region. Intersections clip the accumulated result.
export function SvgPath({payload,original}:{payload:PathPayload;original?:Original}) {
  const prefix='curve'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const source=payload.source;
  const plan=pathPlan(payload);
  const first=plan[0]!;
  const defs:ReactNode[]=[];
  const clip=(index:number,body:ReactNode)=>{
    const id=prefix+'clip'+index;
    defs.push(<clipPath key={id} id={id}><path d={plan[index]!.d}/></clipPath>);
    return <g clipPath={'url(#'+id+')'}>{body}</g>;
  };
  const box=pathBounds(payload);
  const paint=source.kind==='path' ? source.fill==='none'?source.stroke:source.fill : 'none';
  let body:ReactNode;
  const maskStart=plan.findIndex(c=>c.op==='mask');
  const end=maskStart<0?plan.length:maskStart;
  if(end===1 && source.kind==='path') {
    const stroke=first.closed || source.stroke!=='none'?source.stroke:paint;
    body=<path d={first.d} fill={first.closed?source.fill:'none'} stroke={stroke}
      strokeWidth={first.closed?source.strokeWidth:source.strokeWidth||2} strokeLinejoin="round"/>;
  } else {
    const mask=prefix+'boolean';
    let coverage:ReactNode=<rect {...box} fill="black"/>;
    for(let i=0;i<end;i++) {
      const c=plan[i]!;
      coverage=c.op==='intersect'?clip(i,coverage):<>
        {coverage}
        <path d={c.d} fill={c.op==='subtract'?'black':'white'}
          style={c.op==='xor'?{mixBlendMode:'difference'}:undefined}/>
      </>;
    }
    defs.push(<mask key={mask} id={mask} maskUnits="userSpaceOnUse" {...box} style={{maskType:'luminance'}}>
      <g style={{isolation:'isolate'}} stroke="none">{coverage}</g>
    </mask>);
    body=<g mask={'url(#'+mask+')'}>{source.kind==='bitmap'
      ?<SvgObject payload={source} original={original}/>:<rect {...box} fill={paint}/>}</g>;
  }
  for(let i=end;i<plan.length;i++) body=clip(i,body);
  return <g><defs>{defs}</defs>{body}</g>;
}

export interface PathInspectorProps {
  tree:Scene;
  id:string;
  payload:PathValue;
  original?:Original;
  protectedIds:ReadonlySet<string>;
  pending?:boolean;
  commit:(change:PathChange)=>Promise<unknown>;
  undoSaved?:()=>Promise<unknown>;
}

export function PathInspector(props:PathInspectorProps) {
  const {tree,id,protectedIds}=props;
  const node=tree.nodes.get(id);
  if(!node || node.locked || !node.visible || node.children.length) return <p>此图层不可编辑</p>;
  for(let n:typeof node|undefined=node;n;n=n.parent)
    if(protectedIds.has(n.layer.id)) return <p>此图层受保护</p>;
  const identity=tree.doc.project.identity;
  return <Panel key={JSON.stringify([identity.projectId,identity.revision,id,node.layer.payloadRef])} {...props}/>;
}

const labels={start:'起始路径',union:'并集',subtract:'差集',intersect:'交集',xor:'异或',mask:'嵌套蒙版'};
const options=(Object.keys(labels) as (keyof typeof labels)[]).slice(1)
  .map(op=><option key={op} value={op}>{labels[op]}</option>);
type Drag={pointer:number;start:Point;action:PathAction};

function Panel({tree,id,payload,original,pending,protectedIds,commit,undoSaved}:PathInspectorProps) {
  const [base]=useState(()=>payload.version===2?payload:beginPath(payload));
  const [history,setHistory]=useState<PathPayload[]>([base]);
  const [op,setOp]=useState<Combine>('mask');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState(false);
  const [preview,setPreview]=useState<PathPayload>();
  const drag=useRef<Drag|undefined>(undefined);
  const current=history.at(-1)!;
  const draft=preview??current;
  const {source,curves}=draft;
  const last=curves.at(-1);
  const open=last && !last.closed;
  const disabled=pending||busy;
  const scale=Math.max(source.width,source.height)/420;
  const gap=scale*24;
  const view=[-gap,-gap,source.width+2*gap,source.height+2*gap].join(' ');
  const complete=open && !(result && curves.length===1 && source.kind==='path' && last.points.length>=2)
    ?curves.slice(0,-1):curves;
  const dirty=current!==base;
  const message=(e:unknown)=>setError(e instanceof Error?e.message:'操作失败');
  function apply(action:PathAction) {
    if(disabled) return;
    try {
      const next=stepPath(current,action);
      setHistory([...history.slice(-99),next]);
      setError('');
    } catch(e) {message(e);}
  }
  async function run(fn:()=>Promise<unknown>) {
    if(disabled) return;
    setBusy(true);setError('');
    try {await fn();}
    catch(e) {message(e);}
    finally {setBusy(false);}
  }
  function local(e:PointerEvent<SVGSVGElement>):Point {
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return [p.x,p.y];
  }
  function down(e:PointerEvent<SVGSVGElement>) {
    if(disabled || result || drag.current || e.button!==0) return;
    const point=local(e);
    const {curve,index,part}=(e.target as SVGElement).dataset;
    const action:PathAction=part?{type:'move',curve:Number(curve),index:Number(index),
      part:e.shiftKey?'outgoing':e.altKey?'incoming':part as 'at'|'incoming'|'outgoing',point}
      :{type:'pen',point,op,id:crypto.randomUUID()};
    drag.current={pointer:e.pointerId,start:point,action};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function update(e:PointerEvent<SVGSVGElement>,finish:boolean) {
    const d=drag.current;
    if(!d || d.pointer!==e.pointerId) return;
    const point=local(e);
    const moved=Math.hypot(point[0]-d.start[0],point[1]-d.start[1])>2*scale;
    const action=d.action.type==='pen'?{...d.action,handle:moved?point:undefined}
      :{...d.action,point};
    if(finish) {
      cancel();
      if(moved || action.type==='pen') apply(action);
    } else {
      try {setPreview(stepPath(current,action));}
      catch {setPreview(undefined);}
    }
  }
  function cancel() {drag.current=undefined;setPreview(undefined);}
  return <fieldset className="kw-path" disabled={disabled}>
    <legend>钢笔与蒙版</legend>
    <p>点击落点，按住拖出手柄。拖动锚点可移动，按住 Shift 或 Alt 拖动可调出、入手柄。</p>
    <svg aria-label="钢笔画布" viewBox={view} onPointerDown={down} onPointerMove={e=>update(e,false)}
      onPointerUp={e=>update(e,true)} onPointerCancel={cancel} onLostPointerCapture={cancel}>
      <rect width={source.width} height={source.height} stroke="#acbaca" strokeWidth={scale} fill="white"/>
      {complete.length?<SvgPath payload={{...draft,curves:complete}} original={original}/>:
        <g opacity=".38"><SvgObject payload={source} original={original}/></g>}
      {!result && curves.map((c,i)=><g key={c.id} fill="none" stroke="#0959bf" strokeWidth={scale*1.4}>
        <path d={curveData(c)} strokeDasharray={c.closed?String(scale*4):undefined}/>
        {c.points.map((a,j)=><g key={j}>
          <polyline points={[a.incoming,a.at,a.outgoing].join(' ')} stroke="#d76117"/>
          {(['incoming','outgoing','at'] as const).map(part=>
            <circle key={part} data-curve={i} data-index={j} data-part={part}
              cx={a[part][0]} cy={a[part][1]} r={scale*(part==='at'?5:4)}
              fill={part==='at'?'white':'#ffbc69'}/>)}
        </g>)}
      </g>)}
    </svg>
    <div className="kw-path-row">
      <button type="button" aria-pressed={result} onClick={()=>setResult(!result)}>{result?'继续绘制':'查看结果'}</button>
      <label>下一条 <select disabled={!last||open} value={op} onChange={e=>setOp(e.target.value as Combine)}>{options}</select></label>
      <button type="button" disabled={!open} onClick={()=>apply({type:'close'})}>闭合路径</button>
    </div>
    {curves.map((c,i)=><div className="kw-path-row" key={c.id}>
      <span>路径 {i+1} · {c.points.length} 点 · {c.closed?'已闭合':'绘制中'}</span>
      {i===0?<span>{source.kind==='bitmap'?'图片蒙版':labels.start}</span>:
        <select aria-label={'路径 '+(i+1)+' 运算'} value={c.op}
          onChange={e=>apply({type:'combine',curve:i,op:e.target.value as Combine})}>{options}</select>}
    </div>)}
    {source.kind==='path' && curves.some(c=>c.op!=='start'&&c.op!=='mask') &&
      <p>布尔结果按填充显示，原描边保留在母稿。</p>}
    <div className="kw-path-row">
      <button type="button" disabled={history.length<2} onClick={()=>{setHistory(history.slice(0,-1));setError('');}}>撤销一步</button>
      <button type="button" disabled={!last} onClick={()=>apply({type:'removeLast'})}>移除末条</button>
      <button type="button" disabled={!dirty} onClick={()=>run(()=>commit(editPath(tree,id,payload,current.curves.length?current:source,
        tree.doc.project.identity.revision,protectedIds)))}>应用路径</button>
      {undoSaved&&<button type="button" disabled={dirty} onClick={()=>run(undoSaved)}>撤销已保存</button>}
    </div>
    {error&&<p role="alert">{error==='DEGENERATE_PATH'?'路径退化，请调整锚点或手柄。':
      error==='MASK_ORDER'?'嵌套蒙版须放在布尔运算之后。':error==='OPEN_PATH'?'请先闭合路径。':error}</p>}
  </fieldset>;
}
