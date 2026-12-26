import { layoutText, textRef, type TextFont, type TextPayload } from '@kaiwu/graphic-engine';
import { timelineOf, type Snapshot } from './edit.js';
import type { v37 } from '@kaiwu/core-contracts';

export const phrases = ['环照，桌面灯。','六月十八日。','展位，B 十二。'];
export const cues = [400000,3200000,5600000];
export const copy = {
  brand:['弧光   /   ARC',30,44], title:['环照',106,130], model:['桌面灯    H–01',32,48],
  date:['06 / 18',64,80], booth:['展位   B12',38,56],
} as const;
export type Field = keyof typeof copy;

export function lettering(font:TextFont) {
  const line = (text:string,size:number,height:number,color='#FFF6DF')=>{
    const p=layoutText({text,fontHash:font.pin.sha256,size,lineHeight:height,height,
      tracking:1,width:330,align:'left',color},font);
    if (p.issues.length || p.lines.length!==1) throw Error('POSTER_FONT_OR_OVERFLOW');
    return p;
  };
  const fields=Object.fromEntries(Object.entries(copy).map(([id,[text,size,h]])=>
    [id,line(text,size,h,id==='date'?'#FFD080':undefined)])) as Record<Field,TextPayload>;
  return {fields,captions:phrases.map(s=>line(s,24,38,'#102F32'))};
}

// Only for the exhibition sample. Input scene supplies authorized layer and audio identities.
export function posterTimeline(id:string,sourceRef:string):v37.Timeline {
  function track(target:string,property:string,pairs:[number,number][],step=false):v37.Track {
    return {id:target+'-'+property,target,property,channel:'visual',priority:0,
      interpolation:step?'step':'smoothstep',onReduce:'still',keys:pairs.map(([t,v])=>({t,v}))};
  }
  return {id,clock:'audio',durationUs:8000000,fps:{num:30,den:1},
    markers:cues.map((atUs,i)=>({id:['intro','date','stand'][i]!,atUs,source:'audio',sourceRef})),
    tracks:[
      track('product','y',[[0,20],[1500000,-12],[4200000,6],[7000000,0]]),
      track('title','x',[[0,38],[400000,32],[1400000,0]]),
      track('date','accent',[[0,0],[3200000,1],[4900000,0]],true),
      track('voice','caption',[[0,-1],[400000,0],[2500000,-1],[3200000,1],[5100000,-1],[5600000,2],[7800000,-1]],true)
    ]};
}

export function checkPoster(snapshot:Snapshot,letters:ReturnType<typeof lettering>) {
  const timeline=timelineOf(snapshot);
  const layers=snapshot.doc.project.layers;
  for (const [id,p] of Object.entries(letters.fields)) {
    const layer=layers.find(l=>l.id===id);
    if (!layer?.visible || layer.payloadRef!==textRef(p)) throw Error('POSTER_TEXT_MISMATCH');
  }
  const source=snapshot.doc.project.sources.find(s=>s.id===timeline.markers[0]?.sourceRef);
  if (timeline.durationUs!==8000000 || timeline.markers.length!==cues.length ||
      ['intro','date','stand'].some((id,i)=>timeline.markers.find(m=>m.id===id)?.atUs!==cues[i]))
    throw Error('POSTER_CUE_MISMATCH');
  if (!source || source.track!=='audio' || timeline.clock!=='audio' ||
      timeline.markers.some(m=>m.source!=='audio'||m.sourceRef!==source.id) ||
      !layers.find(l=>l.id==='voice')?.assetIds.includes(source.assetId)) throw Error('POSTER_AUDIO_MISMATCH');
  return timeline;
}
