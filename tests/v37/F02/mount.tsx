import '../E07/mount';
import {createRoot} from 'react-dom/client';
import {installTextFont} from '../../../packages/graphic-engine/src/scene';
import {openGraphic,packGraphic} from '../../../packages/graphic-engine/src/archive';
import {sha256Hex} from '../../../packages/core-contracts/src/index';
import {MotionOutputs,prepareFrames,output,verifyOutput} from '../../../apps/workbench/src/v37/motion/outputs';

const w=window as any;
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
w.prepare=async({scope,f}:any)=>{
  const {font}=await installTextFont(decode(f.bytes),f.label,f.license,f.hash);
  const access={fonts:[font],scope:{...scope,authorize:(k:string,id:string)=>scope.grants[k]?.includes(id)??false}};
  const input=openGraphic(decode(w.zip),access);
  const source={input,access,font};
  const hash=()=>sha256Hex(packGraphic(input,access));
  const initial=hash();
  const errors=[];
  const detached=structuredClone(input);
  (detached.extension as any).variants.copies[0].linked=false;
  const locked=structuredClone(input);
  (locked.doc.project.layers.find(l=>l.id==='wide-image') as any).locked=true;
  const mutated=structuredClone(input);
  const before=await prepareFrames(source);
  for (const attempt of [
    ()=>prepareFrames({...source,access:{...access,scope:{...access.scope,authorize:()=>false}}}),
    ()=>prepareFrames({...source,access:{...access,scope:{...access.scope,revision:89}}}),
    ()=>prepareFrames({...source,input:detached}),
    ()=>prepareFrames({...source,input:locked}),
    ()=>output(source,'poster',()=>false),
    ()=>output({...source,input:mutated},'motion',()=>{(mutated.extension as any).extra=true;return true}),
    ()=>before.frame(before.samples.length),
    ()=>verifyOutput(new Blob(['replacement']),sha256Hex('original'))
  ]) try {await attempt();errors.push('accepted')} catch(e){errors.push(String(e))}
  w.calls=[];
  w.expected=async(board:any,n:number|null)=>{
    const frames=board==='wide'?before:await prepareFrames(source,board);
    return frames.frame(n).toDataURL();
  };
  createRoot(document.body.appendChild(document.createElement('div'))).render(
    <MotionOutputs {...source} authorize={async r=>{
      w.calls.push([r.format,r.boardId,r.sourceHash,r.sha256]);
      return r.sourceHash===initial && r.sha256===sha256Hex(new Uint8Array(await r.blob.arrayBuffer()));
    }}/>);
  return {errors,unchanged:hash()===initial,initial};
};
