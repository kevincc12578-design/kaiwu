import {check} from './parse.js';

const crc = Uint32Array.from({length:256},(_,n)=>{
  for (let i=0;i<8;i++) n=(n>>>1)^((n&1) ? 0xedb88320 : 0);
  return n;
});

function png(bytes:Uint8Array, data:DataView) {
  check(data.getUint32(0)===0x89504e47 && data.getUint32(4)===0x0d0a1a0a,'INVALID_IMAGE');
  let pixels=false;
  for(let i=8;i+12<=bytes.length;){
    const length=data.getUint32(i);
    const end=i+8+length;
    check(end+4<=bytes.length,'INVALID_IMAGE');
    const name=String.fromCharCode(...bytes.subarray(i+4,i+8));
    check(name!=='acTL' && (i===8 ? name==='IHDR' && length===13 : name!=='IHDR'),'INVALID_IMAGE');
    let c=0xffffffff;
    for(let j=i+4;j<end;j++) c=(c>>>8)^crc[(c^bytes[j]!)&255]!;
    check((~c>>>0)===data.getUint32(end),'INVALID_IMAGE');
    if(name==='IDAT') pixels=true;
    if(name==='IEND'){
      check(length===0 && end+4===bytes.length && pixels,'INVALID_IMAGE');
      return [data.getUint32(16),data.getUint32(20)] as const;
    }
    i=end+4;
  }
  throw Error('INVALID_IMAGE');
}

function jpeg(data:DataView) {
  check(data.getUint16(0)===0xffd8 && data.getUint16(data.byteLength-2)===0xffd9,'INVALID_IMAGE');
  for(let i=2;i+9<data.byteLength;){
    check(data.getUint8(i++)===255,'INVALID_IMAGE');
    while(i<data.byteLength && data.getUint8(i)===255) i++;
    check(i+8<data.byteLength,'INVALID_IMAGE');
    const marker=data.getUint8(i++), len=data.getUint16(i);
    check(len>=2 && i+len<=data.byteLength && marker!==0xda,'INVALID_IMAGE');
    if([0xc0,0xc1,0xc2].includes(marker))
      return [data.getUint16(i+5),data.getUint16(i+3)] as const;
    i+=len;
  }
  throw Error('INVALID_IMAGE');
}

// Bound work before decoding. C05 will reopen these exact bytes by digest.
export async function dimensions(bytes:Uint8Array,mime:string,remaining:number) {
  check(bytes.length>=24 && ['image/png','image/jpeg'].includes(mime),'INVALID_IMAGE');
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const [width,height]=mime==='image/png' ? png(bytes,data) : jpeg(data);
  check(width>0 && height>0 && width<=16384 && height<=16384 && width*height<=Math.min(16<<20,remaining),'SIZE_LIMIT');
  const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:mime}))
    .catch(()=>{ throw Error('INVALID_IMAGE'); });
  const size={width:image.width,height:image.height};
  image.close();
  check(width*height===size.width*size.height,'INVALID_IMAGE');
  return size;
}
