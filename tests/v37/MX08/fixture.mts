import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {initial,trusted} from '../MX03/fixture.mjs';
import {readTextFont,textRef} from '../../../packages/graphic-engine/src/scene.ts';
import {sha256Hex} from '../../../packages/core-contracts/src/index.ts';
import {reopen} from '../../../apps/workbench/src/v37/motion/edit.ts';
import {lettering,posterTimeline} from '../../../apps/workbench/src/v37/motion/poster.ts';
import {reflowPoster} from '../../../apps/workbench/src/v37/motion/responsive/poster.ts';
export {trusted};

export const bytes=readFileSync(join(process.env.WINDIR!,'Fonts','simhei.ttf'));
export const font=readTextFont(bytes,'黑体','local-test-only',sha256Hex(bytes));
const {fields}=lettering(font);
export const source=structuredClone(initial);
const p=source.doc.project, leaf=p.layers[0], base=p.boards[0];
p.layers=[];
p.boards=[];
export const anchors={};
for (const [boardId,width,height,safe,dateY] of [
  ['main',960,540,[20,32,24,44],284],
  ['square',720,720,[24,36,40,36],374],
  ['tall',540,960,[20,32,30,40],678],
] as const) {
  const master=boardId==='main';
  const name=id=>master?id:boardId+'-'+id;
  anchors[boardId]={brand:name('brand'),booth:name('booth')};
  const coords={brand:[89,25],title:[safe[3],79],model:[safe[3],211],date:[48,dateY],
    booth:[50,dateY+101],product:[687,256],voice:[0,0]};
  const ids=master?Object.keys(coords):['date','brand','booth'];
  p.boards.push({...base,id:boardId,width,height,safe,layerIds:ids.map(name)});
  ids.forEach((id,order)=>p.layers.push({...leaf,id:name(id),boardId,order,kind:fields[id]?'text':'path',
    locked:id==='brand'||id==='booth',assetIds:id==='voice'?['wav']:[],matrix:[1,0,0,1,...coords[id]],
    payloadRef:fields[id]?textRef(fields[id]):'d'.repeat(64)}));
}
// Timing only. No voice or user assets are loaded by the geometry test.
p.assets.push({...p.assets[0],id:'wav',mime:'audio/wav',bytes:1});
p.sources.push({id:'speech',assetId:'wav',track:'audio',permissionRef:'permit',spanUs:[0,8000000]});
p.timelines=[posterTimeline('tl','speech')];
export const links={schema:'kw37.variants.1',projectId:p.identity.projectId,
  brand:{id:'arc',version:1},fieldId:'event.date',master:'date',
  copies:['square-date','tall-date'].map(id=>({id,linked:true}))};
export const scope={...trusted,authorize:(purpose,id)=>trusted.grants[purpose]?.includes(id)??false};
export function open(input=source,sidecar=links,auth=scope) {
  return reflowPoster(reopen(JSON.stringify(input),auth),font,{
    links:sidecar,texts:{[textRef(fields.date)]:fields.date},fonts:[font]
  },anchors);
}
