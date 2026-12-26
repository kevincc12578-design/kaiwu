import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {sha256Hex} from '../../../packages/core-contracts/src/index.ts';
import {layoutText,textRef,objectRef} from '../../../packages/graphic-engine/src/scene.ts';
import {samples,initial} from '../C03/samples.mjs';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const {docs:{Project:project},scope}=read('tests/v37/R01/cases.json');
const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
scope.grants.License.push(samples[0].license);
export const permissions={...scope,eu};
export const access={fonts:samples.map(s=>s.font),scope:{...permissions,
  authorize:(kind,id)=>scope.grants[kind]?.includes(id)??false}};
export const guard={protectedIds:new Set(['shape','leaf']),canEdit:l=>l.id==='title'};
export const seedSource={...initial,text:'开物（精密）',width:420,height:260};
const text=layoutText(seedSource,samples[0].font);
const image=execFileSync('python',['-c',"from PIL import Image;import sys;Image.new('RGB',(8,8),'#193454').save(sys.stdout.buffer,'PNG')"]);
const sha256=sha256Hex(image);
Object.assign(project.assets[0],{bytes:image.length,sha256});
const bitmap={kind:'bitmap',version:1,assetId:'still',sha256,width:12,height:12,
  pixelWidth:8,pixelHeight:8,crop:{x:0,y:0,width:8,height:8}};
const path={kind:'path',version:1,shape:'rect',width:460,height:300,
  fill:'#e2c489',stroke:'none',strokeWidth:0};
const [group,leaf]=project.layers;
group.matrix=[1,0,0,1,0,0];
Object.assign(leaf,{locked:true,payloadRef:objectRef(bitmap),matrix:[1,0,0,1,4,4]});
const base={...leaf,assetIds:[],businessRefs:[]};
project.layers.push({...base,id:'shape',kind:'path',order:2,payloadRef:objectRef(path),matrix:[1,0,0,1,20,20]},
  {...base,id:'title',kind:'text',order:3,locked:false,payloadRef:textRef(text),matrix:[1,0,0,1,40,40]});
project.unresolved=['event.date'];
Object.assign(project.boards[0],{width:500,height:340,layerIds:project.layers.map(l=>l.id)});
export const input={doc:{project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:leaf.euId}]},
  extension:{notes:['原有批注']},assets:new Map([[sha256,image]]),
  payloads:new Map([[objectRef(bitmap),bitmap],[objectRef(path),path],[textRef(text),text]])};
