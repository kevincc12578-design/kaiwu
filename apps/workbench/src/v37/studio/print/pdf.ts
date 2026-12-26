import { sha256Hex } from '@kaiwu/core-contracts';

export interface Sheet {
  width: number;
  height: number;
  bleed: readonly [number,number,number,number];
  dpi: number;
}

// Millimetres, including a separate 10 mm band for review status and crop marks.
export function geometry(sheet: Sheet) {
  const {width,height,bleed,dpi}=sheet;
  const [t,r,b,l]=bleed;
  const w=l+width+r, h=t+height+b;
  const pixels=[w,h].map(v=>Math.round(v*dpi/25.4));
  if (bleed.length!==4 || ![width,height,dpi,...bleed,w,h].every(Number.isFinite) ||
      width<20 || height<20 || bleed.some(n=>n<0) || dpi<=0 || Math.max(w,h)>5000 ||
      pixels.some(n=>n<1 || n>16384) || pixels[0]!*pixels[1]!>32_000_000)
    throw Error('INVALID_SIZE');
  return {w,h,left:l+10,right:l+10+width,bottom:b+10,top:b+10+height,
    px:pixels[0]!,py:pixels[1]!};
}

// Only tag browser sRGB pixels with a separately licensed and pinned sRGB source profile.
// Never relabel RGB as an output condition or attempt an implicit press conversion.
export interface SourceProfile {
  bytes: Uint8Array;
  srgbSha256: string;
  licenseRef: string;
}

function profileBytes(source: SourceProfile) {
  const data=new Uint8Array(source.bytes);
  const tag=(offset:number)=>String.fromCharCode(...data.subarray(offset,offset+4));
  if (data.length<132 || data.length>4_194_304 || sha256Hex(data)!==source.srgbSha256 ||
      new DataView(data.buffer).getUint32(0)!==data.length || tag(36)!=='acsp' ||
      tag(16)!=='RGB ' || !['mntr','spac'].includes(tag(12))) throw Error('ICC_MISMATCH');
  return data;
}

const pt=(mm:number)=>(mm*72/25.4).toFixed(5);
const coords=(...mm:number[])=>mm.map(pt).join(' ');

async function deflate(canvas: HTMLCanvasElement) {
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error('CAPABILITY_GAP');
  // Strip bands separately to avoid a second full-size RGBA copy.
  let row=0;
  const stream=new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(out) {
      const n=Math.min(128,canvas.height-row);
      const rgba=ctx.getImageData(0,row,canvas.width,n).data;
      const rgb=new Uint8Array(n*canvas.width*3);
      for (let i=0,j=0;i<rgba.length;i+=4) {
        if (rgba[i+3]!==255) throw Error('TRANSPARENT_PLATE');
        rgb[j++]=rgba[i]!;
        rgb[j++]=rgba[i+1]!;
        rgb[j++]=rgba[i+2]!;
      }
      out.enqueue(rgb);
      row+=n;
      if (row===canvas.height) out.close();
    }
  });
  return new Response(stream.pipeThrough(new CompressionStream('deflate'))).blob();
}

function label() {
  const canvas=document.createElement('canvas');
  canvas.width=960;
  canvas.height=80;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#98203c';
  ctx.fillRect(0,0,960,80);
  ctx.fillStyle='white';
  ctx.textAlign='center';
  ctx.font='bold 46px sans-serif';
  ctx.fillText('REVIEW ONLY   /   DO NOT PRINT',480,57);
  return canvas;
}

// Single-page, flattened RGB proof. All PDF syntax is static or numeric.
export async function reviewSheet(canvas:HTMLCanvasElement, sheet:Sheet, source?:SourceProfile) {
  const {w,h,left,right,bottom,top,px,py}=geometry(sheet);
  if (canvas.width!==px || canvas.height!==py) throw Error('BLEED_PIXEL_MISMATCH');
  const icc=source && profileBytes(source);
  const media=coords(0,0,w+20,h+20);
  const labelWidth=Math.min(72,w+12);
  const ops=[
    'q '+pt(w)+' 0 0 '+pt(h)+' '+coords(10,10)+' cm /Plate Do Q',
    'q '+pt(labelWidth)+' 0 0 '+pt(labelWidth/12)+' '+coords((w+20-labelWidth)/2,5-labelWidth/24)+' cm /Status Do Q',
    '0 G 0.35 w'
  ];
  for (const x of [left,right]) for (const y of [bottom,top]) {
    const dx=x===left ? 2 : w+18, dy=y===bottom ? 2 : h+18;
    ops.push(coords(dx,y)+' m '+coords(dx+(x===left?6:-6),y)+' l S',
      coords(x,dy)+' m '+coords(x,dy+(y===bottom?6:-6))+' l S');
  }
  const parts:BlobPart[]=[];
  const offsets:number[]=[];
  let size=0;
  function append(value:string|Blob) {
    parts.push(value);
    size+=typeof value==='string'?value.length:value.size;
  }
  function object(dict:string,body?:Blob) {
    offsets.push(size);
    append(offsets.length+' 0 obj\n<< '+dict);
    if (body) {
      append(' /Length '+body.size+' >>\nstream\n');
      append(body);
      append('\nendstream');
    } else append(' >>');
    append('\nendobj\n');
  }
  append('%PDF-1.6\n');
  append(new Blob([new Uint8Array([37,226,227,207,211,10])]));
  object('/Type /Catalog /Pages 2 0 R');
  object('/Type /Pages /Count 1 /Kids [3 0 R]');
  object('/Type /Page /Parent 2 0 R /MediaBox ['+media+'] /CropBox ['+media+
    '] /TrimBox ['+coords(left,bottom,right,top)+'] /BleedBox ['+coords(10,10,w+10,h+10)+
    '] /Resources << /XObject << /Plate 5 0 R /Status 6 0 R >> >> /Contents 4 0 R');
  object('',new Blob([ops.join('\n')+'\n']));
  const image='/Type /XObject /Subtype /Image /BitsPerComponent 8 /Filter /FlateDecode ';
  object(image+'/Width '+px+' /Height '+py+' /ColorSpace '+(icc?'[/ICCBased 7 0 R]':'/DeviceRGB'),
    await deflate(canvas));
  object(image+'/Width 960 /Height 80 /ColorSpace /DeviceRGB',await deflate(label()));
  if (icc) object('/N 3 /Alternate /DeviceRGB',new Blob([icc]));
  const start=size;
  append('xref\n0 '+(offsets.length+1)+'\n0000000000 65535 f \n');
  for (const pos of offsets) append(String(pos).padStart(10,'0')+' 00000 n \n');
  append('trailer\n<< /Size '+(offsets.length+1)+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
