// Keep straight alpha, including hidden RGB. Canvas readback would round these bytes.
export type Raster = { width:number; height:number; data:Uint8Array };
const signature = Uint8Array.of(137,80,78,71,13,10,26,10);
const table = Uint32Array.from({length:256}, (_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function crc(bytes:Uint8Array) {
  let c=-1;
  for(const b of bytes) c=table[(c^b)&255]!^(c>>>8);
  return (~c)>>>0;
}
function requirePng(ok:unknown):asserts ok {
  if(!ok) throw Error('INVALID_IMAGE');
}
export function pixels(w:number,h:number) {
  requirePng(Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0&&w*h<=8_000_000);
  return w*h;
}
function chunk(tag:string,data:Uint8Array) {
  const buf=new Uint8Array(12+data.length);
  const view=new DataView(buf.buffer);
  view.setUint32(0,data.length);
  buf.set(new TextEncoder().encode(tag),4);
  buf.set(data,8);
  view.setUint32(buf.length-4,crc(buf.subarray(4,-4)));
  return buf;
}
export async function encodePng({width,height,data}:Raster) {
  requirePng(data.length===pixels(width,height)*4);
  const head=new Uint8Array(13);
  const view=new DataView(head.buffer);
  view.setUint32(0,width);
  view.setUint32(4,height);
  head.set([8,6],8);
  const row=width*4;
  const raw=new Uint8Array((row+1)*height);
  for(let y=0;y<height;y++) raw.set(data.subarray(y*row,(y+1)*row),y*(row+1)+1);
  const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
  return new Blob([signature,chunk('IHDR',head),chunk('IDAT',compressed),chunk('IEND',new Uint8Array())],
    {type:'image/png'});
}
function paeth(a:number,b:number,c:number) {
  const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-2*c);
  return x<=y&&x<=z?a:y<=z?b:c;
}
async function inflate(chunks:Uint8Array<ArrayBuffer>[],limit:number) {
  const stream=new Blob(chunks).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader=stream.getReader();
  const raw=new Uint8Array(limit);
  let cursor=0;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      requirePng(cursor+value.length<=limit);
      raw.set(value,cursor);
      cursor+=value.length;
    }
    requirePng(cursor===limit);
    return raw;
  } catch {
    await reader.cancel().catch(()=>{});
    throw Error('INVALID_IMAGE');
  }
}

// Static 8-bit RGB(A) only. Reject alternate transparency, transforms and
// colour profiles rather than changing the unedited part of an original.
export async function decodePng(file:Blob):Promise<Raster> {
  requirePng(file.type==='image/png'&&file.size<=50*1024*1024);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const view=new DataView(bytes.buffer);
  requirePng(signature.every((n,i)=>bytes[i]===n));
  let width=0,height=0,bpp=0,ended=false,closed=false;
  const chunks:Uint8Array<ArrayBuffer>[]=[];
  for(let p=8;p<bytes.length;) {
    requirePng(p+12<=bytes.length&&!ended);
    const size=view.getUint32(p),end=p+8+size;
    requirePng(end+4<=bytes.length&&crc(bytes.subarray(p+4,end))===view.getUint32(end));
    const tag=String.fromCharCode(...bytes.subarray(p+4,p+8));
    const d=bytes.subarray(p+8,end);
    if(p===8) {
      requirePng(tag==='IHDR'&&size===13);
      width=view.getUint32(p+8);
      height=view.getUint32(p+12);
      pixels(width,height);
      if(d[8]!==8||(d[9]!==2&&d[9]!==6)||d[10]||d[11]||d[12]) throw Error('CAPABILITY_GAP');
      bpp=d[9]===6?4:3;
    } else if(tag==='IDAT') {
      requirePng(!closed&&chunks.length<16384);
      chunks.push(d);
    } else {
      closed=chunks.length>0;
      if(tag==='IEND') {
        requirePng(size===0&&closed);
        ended=true;
      } else if(!['sRGB','pHYs','tEXt','iTXt','zTXt','tIME'].includes(tag)
        &&!(tag==='gAMA'&&size===4&&view.getUint32(p+8)===45455)) throw Error('CAPABILITY_GAP');
    }
    p=end+4;
  }
  requirePng(ended);
  const stride=width*bpp+1;
  const raw=await inflate(chunks,height*stride);
  const data=new Uint8Array(width*height*4);
  let dest=0;
  for(let y=0;y<height;y++) {
    const filter=raw[y*stride]!;
    requirePng(filter<=4);
    for(let x=0;x<stride-1;x++) {
      const pos=y*stride+1+x;
      const a=x>=bpp?raw[pos-bpp]!:0,b=y?raw[pos-stride]!:0,c=y&&x>=bpp?raw[pos-stride-bpp]!:0;
      const pred=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>>1:paeth(a,b,c);
      raw[pos]=raw[pos]!+pred;
      data[dest++]=raw[pos]!;
      if(bpp===3&&x%3===2) data[dest++]=255;
    }
  }
  return {width,height,data};
}
