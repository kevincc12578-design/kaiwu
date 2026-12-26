import {canonicalJson,sha256Hex} from '@kaiwu/core-contracts';
import {inspectVariants,type VariantState} from '@kaiwu/graphic-engine/variants';
import {textRef,type TextFont} from '@kaiwu/graphic-engine';
import {checkPoster,lettering} from '../poster.js';
import {frames,type Snapshot} from '../edit.js';
import {inspectMotion,safeArea} from './check.js';

type Anchors=Record<string,{brand:string;booth:string}>;
export type ResponsivePoster=ReturnType<typeof reflowPoster>[number];

// The host supplies an authorized, reopened snapshot. E04 owns the date
// anchors. Per-board locks must already exist, never write new variants here.
export function reflowPoster(snapshot:Snapshot,font:TextFont,variants:Omit<VariantState,'doc'>,anchors:Anchors) {
  const {doc,motion}=snapshot;
  const {layers,identity}=doc.project;
  if (identity.projectId!==motion.projectId || identity.revision!==motion.revision) throw Error('STALE_BASE');
  const letters=lettering(font);
  const timeline=checkPoster(snapshot,letters);
  const {master,rows,stamp}=inspectVariants({...variants,doc});
  if (master.id!=='date' || rows.some(r=>!r.linked || r.conflict)) throw Error('VARIANT_CONFLICT');
  const layer=(id:string,board:string)=>{
    const l=layers.find(l=>l.id===id && l.boardId===board);
    if (!l || l.parentId!==null || !l.visible || l.opacity!==1 ||
        l.matrix.slice(0,4).join()!=='1,0,0,1') throw Error('INVALID_BINDING '+id);
    return l;
  };
  for (const id of ['title','model','product']) {
    if (layer(id,master.board.id).locked) throw Error('LOCKED_TARGET');
  }
  const positions=timeline.tracks.filter(t=>{
    if (layers.find(l=>l.id===t.target)?.locked) throw Error('LOCKED_TARGET');
    if ((t.target==='title'||t.target==='product') && ['x','y'].includes(t.property)) return true;
    if (t.target==='date' && t.property==='accent' || t.target==='voice' && t.property==='caption') return false;
    throw Error('UNSUPPORTED_MOTION');
  });
  const sample=frames(snapshot);
  const accent=timeline.tracks.findIndex(t=>t.target==='date');
  const caption=timeline.tracks.findIndex(t=>t.target==='voice');
  const masterArea=safeArea(master.board);
  return rows.map(({board,id,payload,locked})=>{
    if (board.unit!=='px'||locked || textRef(payload)!==textRef(letters.fields.date)) throw Error('INVALID_VARIANT');
    const pins=anchors[board.id];
    if (!pins || (id===master.id && (pins.brand!=='brand'||pins.booth!=='booth'))) throw Error('NEED_EVIDENCE');
    function pin(field:'brand'|'booth') {
      const l=layer(pins![field],board.id);
      const text=letters.fields[field];
      if (!l.locked || l.kind!=='text' || l.payloadRef!==textRef(text)) throw Error('LOCKED_TARGET');
      // Include the triangle to the left of the MX04 wordmark.
      const extra=field==='brand'?41:0;
      return {x:l.matrix[4]-extra,y:l.matrix[5],width:text.source.width+extra,height:text.source.height};
    }
    const brand=pin('brand'),booth=pin('booth');
    const dateLayer=layer(id,board.id);
    const date={x:dateLayer.matrix[4],y:dateLayer.matrix[5],width:payload.source.width,height:payload.source.height+10};
    const area=safeArea(board);
    const gain={x:area.width/masterArea.width,y:area.height/masterArea.height};
    const title={x:area.x,y:brand.y+brand.height+10,width:330,height:letters.fields.title.source.height};
    const model={x:area.x,y:title.y+title.height+2,width:330,height:letters.fields.model.source.height};
    const voice={x:area.x,y:area.y+area.height-40,width:330,height:40};
    // Flow the product beside the text column, or between model and date
    // on narrow artboards. Reserve motion headroom and preserve aspect.
    const gutter=title.width+40*gain.x+12;
    const stacked=area.width-gutter<240;
    const left=area.x+(stacked?0:gutter),top=stacked?model.y+model.height:area.y;
    const width=area.x+area.width-left,height=(stacked?date.y:area.y+area.height)-top;
    const scale=Math.min(width/436,(height-48*gain.y)/453);
    if (scale<=0) throw Error('INVALID_LAYOUT');
    const product={x:left+(width-scale*436)/2,y:top+(height-scale*453)/2,width:436*scale,height:453*scale};
    const boxes={brand,title,model,product,date,booth,voice};
    const readingOrder=['brand','title','model',...(stacked?['product']:[]),'date','booth','voice'];
    const report=inspectMotion(board,boxes,['brand','booth'],{...timeline,tracks:positions},motion.clips,gain,readingOrder);
    const sourceHash=sha256Hex(canonicalJson({stamp,motion,pins,boardId:board.id}));
    function frame(index:number|null) {
      if (!report.accepted) throw Error('UNSAFE_MOTION');
      if (index===null) return {...report.still,accent:true,caption:undefined};
      const values=sample(index);
      return {...report.frames[index]!,accent:(values[accent]?.value??0)>.5,
        caption:letters.captions[values[caption]?.value??-1]};
    }
    return {board,sourceHash,letters,scale,stacked,readingOrder,timeline,report,frame};
  });
}
