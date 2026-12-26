import {useEffect,useState} from 'react';
import {SvgText} from '../../studio/TextInspector.js';
import {Lamp} from '../composition.js';
import {SpatialStage,type SpatialProps} from '../spatial/index.js';
import type {ResponsivePoster} from './poster.js';
export * from './poster.js';
export * from './check.js';

export type ResponsiveProps={
  poster:ResponsivePoster;
  index:number|null; // null requests the static export
  // Optional MX06 decoration, already bound to the same frame grid.
  spatial?:Omit<SpatialProps,'index'>;
};

// Host MX03/MX07 drives the index, including after a resize or seek.
export function ResponsiveStage({poster,index,spatial}:ResponsiveProps) {
  const [paused,setPaused]=useState(()=>document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setPaused(media.matches || document.hidden);
    update();
    media.addEventListener('change',update);
    document.addEventListener('visibilitychange',update);
    return ()=>{
      media.removeEventListener('change',update);
      document.removeEventListener('visibilitychange',update);
    };
  },[]);
  const {board,report,letters,scale}=poster;
  if (!report.accepted) return <p role="alert">轨迹越界或遮挡，请先调整版式。</p>;
  const current=paused?null:index;
  const {boxes,caption,accent}=poster.frame(current);
  const {width,height}=board;
  const p=boxes.product!,v=boxes.voice!;
  const word=(id:keyof typeof letters.fields)=>{
    const {x,y}=boxes[id]!;
    return <g data-field={id} transform={`translate(${x} ${y})`}>
      {id==='brand' && <path d="M0 31 l14 -24 14 24 Z" fill="#FFB454"/>}
      <g transform={id==='brand'?'translate(41 0)':undefined}><SvgText payload={letters.fields[id]}/></g>
      {id==='date' && <rect x={2} y={83} width={228} height={7} fill="#FFB454" opacity={Number(accent)}/>}
    </g>;
  };
  return <div data-responsive={board.id} data-index={current??'still'}
    style={{position:'relative',background:'#103438',width:'100%',aspectRatio:width+'/'+height}}>
    {spatial && index!==null && <div style={{position:'absolute',overflow:'hidden',opacity:.45,
      display:'grid',alignContent:'center',willChange:'transform',
      left:p.x/width*100+'%',top:p.y/height*100+'%',width:p.width/width*100+'%',height:p.height/height*100+'%'}}>
      <div style={{aspectRatio:spatial.scene.width+'/'+spatial.scene.height,overflow:'hidden',width:'100%',borderRadius:'50%'}}>
        <SpatialStage {...spatial} index={current??0}/>
      </div>
    </div>}
    <svg role="img" aria-label="环照桌面灯展会海报" viewBox={`0 0 ${width} ${height}`}
      style={{position:'absolute',inset:0,width:'100%',height:'100%'}}>
      {word('brand')}{word('title')}{word('model')}
      <g data-field="product" transform={`translate(${p.x} ${p.y}) scale(${scale}) translate(218 256)`}><Lamp/></g>
      {word('date')}
      {word('booth')}
      {caption && <g transform={`translate(${v.x} ${v.y})`}>
        <rect width="244" height="40" rx="6" fill="#FFDA9E"/>
        <g transform="translate(10 1)"><SvgText payload={caption}/></g>
      </g>}
    </svg>
  </div>;
}
