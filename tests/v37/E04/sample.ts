import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {v37,sha256Hex} from '../../../packages/core-contracts/src/index';
import {layoutText,readTextFont,textRef,objectRef,type BitmapObject} from '../../../packages/graphic-engine/src/scene';
import type {VariantState} from '../../../packages/graphic-engine/src/variants';

export const bytes=readFileSync(join(process.env.WINDIR!,'Fonts','arial.ttf'));
const font=readTextFont(bytes,'Arial','local-test-only',sha256Hex(bytes));
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
export function sample(art?:Buffer) {
  const {docs:{Project:project},scope}=read('tests/v37/R01/cases.json');
  const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
  const leaf=project.layers[1], board=project.boards[0];
  if (art) Object.assign(project.assets[0],{sha256:sha256Hex(art),bytes:art.length});
  project.layers=[];
  project.boards=[];
  project.timelines=[];
  project.unresolved=['event.date'];
  const texts:Record<string,ReturnType<typeof layoutText>>={};
  const images:Record<string,BitmapObject>={};
  for (const [id,boardId,width,height,size,x] of [
    ['wide','横版',480,270,44,0],['square','方版',340,340,40,130],['tall','竖版',270,480,38,250]
  ] as const) {
    const payload=layoutText({text:'12.18',fontHash:font.pin.sha256,size,lineHeight:60,tracking:1,
      width:width-40,height:64,color:'#193655',align:'left'},font);
    texts[textRef(payload)]=payload;
    const image:BitmapObject={version:1,kind:'bitmap',assetId:'still',sha256:project.assets[0].sha256,
      width,height:height-90,pixelWidth:720,pixelHeight:480,crop:{x,y:0,width,height:height-90}};
    const ref=objectRef(image);
    images[ref]=image;
    const bitmap='image-'+id;
    project.boards.push({...board,id:boardId,width,height,layerIds:[bitmap,id]});
    project.layers.push({...leaf,id:bitmap,boardId,parentId:null,order:0,businessRefs:[],matrix:[1,0,0,1,0,90],payloadRef:ref},
      {...leaf,id,boardId,parentId:null,kind:'text',assetIds:[],matrix:[1,0,0,1,20,12],payloadRef:textRef(payload)});
  }
  const doc=v37.decode('GraphicProject',JSON.stringify({project,ruleDomain:'graphic',
    bindings:[{id:'event.date',objectId:'event',euId:leaf.euId}]}),
    {...scope,eu,authorize:(purpose:string,id:string)=>scope.grants[purpose]?.includes(id)??false});
  return {doc:structuredClone(doc),texts,fonts:[font],images,links:{schema:'kw37.variants.1',projectId:project.identity.projectId,
    brand:{id:'mist',version:1},fieldId:'event.date',master:'wide',copies:[{id:'square',linked:true},{id:'tall',linked:true}]}} satisfies VariantState & {images:typeof images};
}
