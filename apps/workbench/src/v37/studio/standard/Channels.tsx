import {useState} from 'react';
import {changeVariants,inspectVariants} from '@kaiwu/graphic-engine/variants';
import type {GraphicInput} from '../delivery/index.js';
import {createTemplate,templateVariants,TemplateGallery} from '../templates/index.js';
import {MotionOutputs,type Authorize} from '../../motion/outputs/index.js';
import type {Artwork} from './model.js';

type Props={art:Artwork;busy:boolean;save:(input:GraphicInput)=>Promise<unknown>;authorize:Authorize};
export function Channels({art,busy,save,authorize}:Props){
  const {input,access,font}=art;
  const {doc}=input;
  const p=doc.project;
  const [brand,setBrand]=useState('');
  const [date,setDate]=useState('');
  const [error,setError]=useState('');
  const manual=(input.extension as {variants?:{schema:string}})?.variants?.schema==='kw37.manual-date.1';
  if(!manual&&(p.assets.length!==1||p.layers.some(l=>l.locked)||Object.keys(art.view.resources.extension).length))return null;
  const canEdit=()=>access.scope.authorize('Permission','local.edit');
  return <details className="channel-tools">
    <summary><span>{manual?'多尺寸日期与网页交付':'用当前图片制作七种尺寸'}</span></summary>
    <p>{manual?'日期来自本机人工输入。下载仅供本机审阅。':'选择模板会用当前原图重排整个工程。核准后保存为新修订，原修订保留。'}</p>
    <fieldset disabled={busy}>
      {!manual&&<label>品牌文字<input value={brand} maxLength={24} onChange={e=>setBrand(e.target.value)}/></label>}
      <label>人工日期<input value={date} maxLength={24} placeholder="2027.03.18" onChange={e=>setDate(e.target.value)}/></label>
      {!manual?<TemplateGallery disabled={!date.trim()||!brand.trim()} onChoose={async id=>{
        const blank={...doc,project:{...p,layers:[],boards:[]}};
        const candidate=await createTemplate({blank,id,date:date.trim(),fieldId:'local.date',
          image:input.assets.get(p.assets[0]!.sha256)!,brand:{id:'manual',version:1,name:brand.trim(),
            fontHash:font.pin.sha256,ink:'#102745',paper:'#e7f1f7',clearance:.055,minTitle:.045}},
          access,{canEdit,canResize:canEdit,protectedIds:new Set()});
        await save(candidate);
      }}/>:<>
        <button type="button" disabled={!date.trim()} onClick={async()=>{
          setError('');
          try{
            const state=templateVariants(input,access);
            const {master,stamp}=inspectVariants(state);
            const next=changeVariants(state,{type:'write',id:master.id,value:date.trim()},stamp);
            await save({...input,doc:next.doc,payloads:new Map([...input.payloads,...Object.entries(next.texts)]),
              extension:{...art.view.resources.extension,variants:next.links}});
          }catch(e){setError(String(e))}
        }}>同步日期到七版</button>
        <MotionOutputs input={input} access={access} font={font} authorize={authorize}/>
        {error&&<span role="alert">{error}</span>}
      </>}
    </fieldset>
  </details>;
}
