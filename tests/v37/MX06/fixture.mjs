import {initial, trusted} from '../MX03/fixture.mjs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(resolve('apps/workbench/package.json'));
const {savePath}=await import(pathToFileURL(require.resolve('@kaiwu/graphic-engine/path')));
export {trusted};
export const input=structuredClone(initial);
const project=input.doc.project;
const base=project.layers[0];
const layer=(id,order,kind,x=0,y=0)=>({...base,id,order,kind,assetIds:[],matrix:[1,0,0,1,x,y]});
const camera=layer('lens',0,'spatial');
const back=layer('sky',1,'path',240,95);
const front=layer('sun',2,'path',380,140);
const rail=layer('guide',3,'path');
rail.visible=false;
project.layers=[camera,back,front,rail];
project.boards[0].layerIds=project.layers.map(l=>l.id);
export const payloads={};
function contour(id,op,points,closed=true){
  return {id,op,closed,points:points.map(at=>({at,incoming:at,outgoing:at}))};
}
function path(l,fill,width,height,...curves){
  const source={version:1,kind:'path',shape:'rect',width,height,fill,stroke:'none',strokeWidth:0};
  const {ref,json}=savePath({version:2,source,curves});
  payloads[ref]=json;
  l.payloadRef=ref;
}
path(back,'#18468c',480,290,contour('ridge','start',[[0,290],[170,0],[300,180],[380,50],[480,290]]));
path(front,'#ff963d',200,200,
  contour('disc','start',[[50,0],[150,0],[200,50],[200,150],[150,200],[50,200],[0,150],[0,50]]),
  contour('hole','subtract',[[80,80],[120,80],[120,120],[80,120]]),
  contour('wipe','mask',[[0,0],[200,0],[200,200],[0,200]]));
const arc=contour('arc','start',[[300,240],[660,240]],false);
arc.points[0].outgoing=[400,120];arc.points[1].incoming=[560,120];
path(rail,'none',960,480,arc);
export const rig={boardId:'main',cameraId:'lens',planes:[{id:'sky'},{id:'sun',follow:{layerId:'guide',curveId:'arc'}}]};
const tracks=project.timelines[0].tracks;
function track(target,property,a,b=a){
  tracks.push({id:'t'+tracks.length,target,property,channel:'visual',priority:0,onReduce:'still',
    interpolation:'linear',keys:[{t:0,v:a},{t:2000000,v:b}]});
}
track('lens','camera.yaw',0,25);
track('lens','camera.distance',960,850);
track('lens','camera.focus',0,180);
track('lens','camera.aperture',12);
track('sky','depth',-100);
track('sun','depth',0,180);
track('sun','path.progress',0,1);
track('sun','mask.wipe.x',-100,0);
input.motion.clips.t7=[0,1500000];
