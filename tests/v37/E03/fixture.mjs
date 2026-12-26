import {input,access,seedSource} from '../D05/fixture.mjs';
import {execFileSync} from 'node:child_process';
import {sha256Hex} from '../../../packages/core-contracts/src/index.ts';
import {objectRef} from '../../../packages/graphic-engine/src/objects.ts';
import {defaultTypography,openTypography,proposeTypography} from '../../../packages/graphic-engine/src/typography.ts';
export {access};
export const guard={canResize:id=>id==='main',canEdit:()=>true,protectedIds:new Set()};
export const roles={boardId:'main',titleId:'title',imageId:'leaf',backgroundId:'shape'};
export const headline='开物智造（精密传动系列）新品发布会暨技术交流日';
const seed=structuredClone(input);
const [,image,bg]=seed.doc.project.layers;
const png=execFileSync('python',['-c',`
from PIL import Image, ImageDraw
import sys
im=Image.new("RGB",(800,400),"#193454")
d=ImageDraw.Draw(im)
for x in range(0,800,40): d.line((x,0,x,400),"#28527c",2)
d.ellipse((702,22,738,58),"#ff4000")
im.save(sys.stdout.buffer,"PNG")
`]);
const sha256=sha256Hex(png);
const bitmap={...seed.payloads.get(image.payloadRef),sha256,pixelWidth:800,pixelHeight:400,
  crop:{x:0,y:0,width:800,height:400}};
seed.assets=new Map([[sha256,new Uint8Array(png)]]);
Object.assign(seed.doc.project.assets[0],{sha256,bytes:png.length});
seed.payloads.delete(image.payloadRef);
image.payloadRef=objectRef(bitmap);
seed.payloads.set(image.payloadRef,bitmap);
Object.assign(image,{locked:false,order:2});
Object.assign(bg,{locked:false,order:1});
const style=defaultTypography();
style.effects.gradient='linear';
export const master=proposeTypography(seed,openTypography(seed,'title',access).base,
  {...seedSource,text:headline},style,access,guard);
export const landscape={width:960,height:540,unit:'px',dpi:96,safe:[30,40,30,40],bleed:[0,0,0,0],
  mode:'auto',gap:24,minImage:[240,160],focus:[.9,.1],minSize:28,preferredSize:64};
export const tiny={...landscape,width:340,height:260};
export const channels={
  landscape,
  portrait:{...landscape,width:540,height:960},
  square:{...landscape,width:600,height:600},
  paper:{...landscape,width:210,height:297,unit:'mm',dpi:127,safe:[10,12,14,16],bleed:[3,4,3,4],
    gap:6,minImage:[80,70],minSize:5,preferredSize:16},
  tiny,
};
