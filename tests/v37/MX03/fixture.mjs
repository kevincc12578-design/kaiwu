import {readFileSync} from 'node:fs';
const read = path=>JSON.parse(readFileSync(path,'utf8'));
const {docs:{Project:project},scope} = read('tests/v37/R01/cases.json');
const eu = read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
const leaf = project.layers[1];
project.layers=['title','date'].map((id,order)=>({...leaf,id,order,parentId:null,kind:'text',
  matrix:[1,0,0,1,120,150+order*100]}));
for (const b of project.boards) Object.assign(b,{width:960,height:480,layerIds:b.id==='main'?['title','date']:[]});
project.unresolved=['event.date'];
project.timelines=[{id:'tl',clock:'offline',fps:{num:30,den:1},durationUs:6000000,tracks:[],
  markers:[{id:'date',source:'manual',atUs:1600000}]}];
export const initial={doc:{project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:leaf.euId}]},
  motion:{timelineId:'tl',projectId:scope.projectId,revision:scope.revision,locked:[],clips:{},springs:{}}};
export const trusted={...scope,eu};
