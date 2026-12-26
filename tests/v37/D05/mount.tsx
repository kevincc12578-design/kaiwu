import {createRoot} from 'react-dom/client';
import {TypographyInspector} from '../../../apps/workbench/src/v37/studio/typography';
import {installTextFont} from '../../../packages/graphic-engine/src/text';
import {packGraphic,openGraphic} from '../../../packages/graphic-engine/src/archive';
import {openTypography,proposeTypography,exportTypographyBoard,renderTypographyBoard} from '../../../packages/graphic-engine/src/typography';

const w=window as any;
const decode=(data:string)=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
const encode=(bytes:Uint8Array)=>btoa(Array.from(bytes,n=>String.fromCharCode(n)).join(''));
w.mount=async({zip,scope,files}:any)=>{
  const fonts=await Promise.all(files.map(async(f:any)=>
    (await installTextFont(decode(f.bytes),f.label,f.license,f.hash)).font));
  const access={fonts,scope:{...scope,authorize:(kind:string,id:string)=>scope.grants[kind]?.includes(id)??false}};
  const guard={protectedIds:new Set(['shape','leaf']),canEdit:()=>true};
  const input=openGraphic(decode(zip),access);
  const {layout,base}=openTypography(input,'title',access);
  createRoot(document.querySelector('main')!).render(<TypographyInspector input={input} layerId="title"
    access={access} guard={guard} pending={false} authorize={request=>{
      w.requestedHash=request.sha256;
      return w.allowDownload===true;
    }} onPropose={async candidate=>{
      w.zip=encode(packGraphic(candidate,access));
    }}/>);
  w.run=async(mode:string,patch:any)=>{
    const source=mode==='strict'?{...layout.text.source,text:'甲乙丙，丁（戊）',width:110}:layout.text.source;
    const options={...layout.options,mode,effects:{...layout.options.effects,...patch}};
    const draft=proposeTypography(input,base,source,options,access,guard);
    const saved=packGraphic(draft,access);
    const reopened=openGraphic(saved,access);
    const {rows,text}=openTypography(reopened,'title',access).layout;
    const {canvas}=await renderTypographyBoard(draft,'main',access);
    const out:any={preview:canvas.toDataURL().split(',')[1],zip:encode(saved),losses:[],rows,font:text.font};
    for (const format of ['png','jpg','svg'] as const) {
      const {blob,losses}=await exportTypographyBoard(reopened,'main',format,access);
      out[format]=encode(new Uint8Array(await blob.arrayBuffer()));
      out.losses.push(...losses);
    }
    return out;
  };
  w.reject=async()=>{
    const errors=[];
    for (const source of [{...layout.text.source,fontHash:fonts[1].pin.sha256},
      {...layout.text.source,height:5},{...layout.text.source,text:'KW-2026-123456789',width:85}]) {
      const draft=proposeTypography(input,base,source,layout.options,access,guard);
      try { await exportTypographyBoard(draft,'main','png',access); }
      catch(e) {errors.push(String(e));}
    }
    return errors;
  };
};
