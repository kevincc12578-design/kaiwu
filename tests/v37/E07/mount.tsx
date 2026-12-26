import React from 'react';
import {createRoot} from 'react-dom/client';
import {TemplateGallery,createTemplate,templateVariants,roles} from '../../../apps/workbench/src/v37/studio/templates';
import {sha256Hex} from '../../../packages/core-contracts/src/index';
import {installTextFont} from '../../../packages/graphic-engine/src/scene';
import {packGraphic,openGraphic} from '../../../packages/graphic-engine/src/archive';
import {renderTypographyBoard} from '../../../packages/graphic-engine/src/typography';
import {changeVariants,inspectVariants} from '../../../packages/graphic-engine/src/variants';

const w=window as any;
const decode=(data:string)=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
const encode=async(data:Uint8Array)=>new Promise<string>(resolve=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).split(',')[1]!);
  reader.readAsDataURL(new Blob([new Uint8Array(data)]));
});

function sample(id:string) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1500;
  const g=canvas.getContext('2d')!;
  const industrial=id==='industrial', show=id==='exhibition';
  g.fillStyle=industrial?'#102745':show?'#a7482b':'#5844bc';
  g.fillRect(0,0,1500,1500);
  g.translate(750,750);
  if (!show) g.scale(.85,.85);
  if (industrial) {
    for (let i=0;i<48;i++) {
      g.rotate(Math.PI/24);
      g.fillStyle=i%4?'#78b6df':'#f8fcff';
      g.fillRect(-10,168,20,i%4?110:146);
    }
    for (const r of [120,152,342]) {
      g.beginPath(); g.arc(0,0,r,0,Math.PI*2);
      g.strokeStyle=r===120?'#ff8326':'#bad9f0'; g.lineWidth=r===120?28:4; g.stroke();
    }
  } else if (show) {
    for (let i=0;i<9;i++) {
      g.fillStyle=i%2?'#ffe8c7':'#421e21';
      g.fillRect(-480+i*94,-520+i*52,960-i*116,1040-i*104);
    }
  } else {
    for (let i=0;i<10;i++) {
      g.rotate(Math.PI/5); g.fillStyle=i%2?'#ffb3ad':'#ffdd42';
      g.beginPath();g.ellipse(0,198,70,165,0,0,Math.PI*2);g.fill();
    }
  }
  return decode(canvas.toDataURL().split(',')[1]!);
}

w.start=async({scope,f,project}:any)=>{
  const {font}=await installTextFont(decode(f.bytes),f.label,f.license,f.hash);
  const access={fonts:[font],scope:{...scope,authorize:(kind:string,id:string)=>scope.grants[kind]?.includes(id)??false}};
  const guard={canEdit:()=>true,canResize:()=>true,protectedIds:new Set<string>()};
  const leaf=project.layers[1];
  const blank={project:{...project,boards:[],layers:[],timelines:[],unresolved:['event.date']},
    ruleDomain:'graphic' as const,bindings:[{id:'event.date',objectId:'event',euId:leaf.euId}]};
  const brands=[['砺川工业','#102745','#e7f1f7'],['弧光展览','#542420','#f4e7cf'],['晴日社','#32186a','#fff2cc']]
    .map(([name,ink,paper],i)=>({name,ink,paper,id:'brand'+i,version:1,clearance:.055,minTitle:.045,fontHash:f.hash}));
  createRoot(document.body.appendChild(document.createElement('div'))).render(
    <TemplateGallery onChoose={async id=>{
      const image=sample(id);
      Object.assign(project.assets[0],{bytes:image.length,sha256:sha256Hex(image)});
      const brand=brands[['industrial','exhibition','social'].indexOf(id)]!;
      const req={blank,image,brand,date:'2027.03.18',fieldId:'event.date',id};
      const candidate=await createTemplate(req,access,guard);
      w.zip=await encode(packGraphic(candidate,access));
      w.negative=async()=>{
        const failures=[];
        function moveTitle(x:number) {
          const doc=structuredClone(candidate.doc) as any;
          const title=doc.project.layers.find((l:any)=>l.id===roles('wide').titleId);
          title.matrix[4]=x;
          templateVariants({...candidate,doc},access);
        }
        for (const run of [
          ()=>moveTitle(-1),()=>moveTitle(100),
          ()=>createTemplate(req,{...access,scope:{...access.scope,authorize:()=>false}},guard),
          ()=>createTemplate(req,access,{...guard,canResize:()=>false}),
          ()=>createTemplate({...req,blank:candidate.doc},access,guard),
          ()=>createTemplate({...req,title:'超长'.repeat(90)},access,guard),
          ()=>createTemplate(req,{...access,scope:{...access.scope,revision:8}},guard),
        ]) try {await run(); failures.push('accepted')} catch(e) {failures.push(String(e))}
        const changed=await createTemplate({...req,brand:brands[1]!},access,guard);
        return [failures,templateVariants(changed,access).links.brand.id,
          await encode(packGraphic(candidate,access))===w.zip];
      };
    }}/>);
  w.open=async(data:string)=>{
    const input=openGraphic(decode(data),access);
    const state=templateVariants(input,access);
    const action={type:'write' as const,id:state.links.master,value:'2027.03.19'};
    const changed=changeVariants(state,action,inspectVariants(state).stamp);
    const edited=openGraphic(packGraphic({...input,doc:changed.doc,
      payloads:new Map([...input.payloads,...Object.entries(changed.texts)])},access),access);
    const after=templateVariants(edited,access);
    const doc=structuredClone(after.doc) as any;
    doc.project.identity.revision++;
    const undo=changed.undo({...after,doc});
    w.render=async(key:string)=>{
      const {canvas,issues}=await renderTypographyBoard(input,key,access);
      if (issues.length) throw Error(JSON.stringify(issues));
      return canvas.toDataURL().split(',')[1];
    };
    return [inspectVariants(after).rows.map(r=>r.value),inspectVariants({...undo,fonts:[font]}).rows.map(r=>r.value)];
  };
};