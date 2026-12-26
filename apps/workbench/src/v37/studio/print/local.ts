import { geometry, reviewSheet } from './pdf.js';

const form=document.querySelector('form')!;
const status=document.querySelector('output')!;
const button=document.querySelector('button')!;
const link=document.querySelector('a')!;
function clear() {
  if (!link.hidden) URL.revokeObjectURL(link.href);
  link.hidden=true;
  link.removeAttribute('href');
  status.textContent='';
}
form.oninput=clear;
form.onsubmit=async event=>{
  event.preventDefault();
  if (button.disabled) return;
  clear();
  const data=new FormData(form);
  const n=(name:string)=>Number(data.get(name));
  const sheet={width:n('width'),height:n('height'),dpi:n('dpi'),
    bleed:[n('top'),n('right'),n('bottom'),n('left')] as const};
  const fields=document.querySelector('fieldset')!;
  fields.disabled=button.disabled=true;
  try {
    const {px,py}=geometry(sheet);
    const file=data.get('art');
    if (data.get('license')!=='on' || !(file instanceof File)) throw Error('请确认本地审阅许可');
    if (file.size>64*1024*1024) throw Error('文件超过 64 MiB');
    const header=new DataView(await file.slice(0,24).arrayBuffer());
    if (header.byteLength!==24 || header.getUint32(0)!==0x89504e47 ||
        header.getUint32(4)!==0x0d0a1a0a || header.getUint32(12)!==0x49484452)
      throw Error('请选择 PNG 文件');
    if (header.getUint32(16)!==px || header.getUint32(20)!==py)
      throw Error('含出血原图应为 '+px+' × '+py+' px，请核对成品尺寸和出血');
    const image=await createImageBitmap(file);
    const c=document.createElement('canvas');
    try {
      if (image.width!==px || image.height!==py) throw Error('请核对图片方向');
      c.width=px;
      c.height=py;
      const ctx=c.getContext('2d')!;
      ctx.fillStyle='white';
      ctx.fillRect(0,0,px,py);
      ctx.drawImage(image,0,0);
    } finally {image.close();}
    const blob=await reviewSheet(c,sheet);
    link.href=URL.createObjectURL(blob);
    link.hidden=false;
    status.textContent='已生成 '+px+' × '+py+' px 审阅件。'+
      (sheet.bleed.includes(0)?'有边未留出血。':'请复核出血区确有图像。');
  } catch (e) { status.textContent=e instanceof Error?e.message:String(e); }
  finally {fields.disabled=button.disabled=false;}
};
