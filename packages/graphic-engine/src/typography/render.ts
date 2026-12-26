import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import type { GraphicInput, GraphicAccess } from '../archive.js';
import type { GraphicFormat } from '../export.js';
import { openObject, scene, type SceneNode } from '../scene.js';
import { requireTextFont, type TextFont } from '../text.js';
import { compositeEffects, paintShape, surface } from '../effects.js';
import { openTypography } from './project.js';
import type { Layout } from './layout.js';

export function paintTypography(ctx:CanvasRenderingContext2D,layout:Layout,font:TextFont,scale=1) {
  const {text,rows,options}=layout;
  if (canonicalJson(font.pin)!==canonicalJson(text.font)) throw Error('FONT_HASH_MISMATCH');
  requireTextFont(font);
  const s=text.source;
  const plate=surface(Math.ceil(s.width*scale),Math.ceil(s.height*scale));
  plate.scale(plate.canvas.width/s.width,plate.canvas.height/s.height);
  plate.font=s.size+'px '+font.family;
  plate.textBaseline='alphabetic';
  plate.textAlign='left';
  plate.direction='ltr';
  plate.textRendering='geometricPrecision';
  plate.fillStyle=s.color;
  plate.strokeStyle='#a72843';
  for (const row of rows) for (const g of row.glyphs) {
    plate.save();
    plate.translate(g.x,g.y);
    plate.rotate(g.angle);
    if (g.id) plate.fillText(s.text.slice(g.start,g.end).normalize('NFC'),0,0);
    else plate.strokeRect(s.size*.1,-s.size*.8,s.size*.8,s.size*.8);
    plate.restore();
  }
  compositeEffects(ctx,plate.canvas,s.width,s.height,options.effects);
}

export function typographyLosses(id:string,layout:Layout,format:GraphicFormat) {
  if (!['svg','png','jpg'].includes(format)) throw Error('UNSUPPORTED_FORMAT');
  const e=layout.options.effects;
  const changes=['文字与分行栅格化，字体不嵌入'];
  if (layout.options.mode==='path') changes.push('曲线和字向不可再调');
  if (layout.options.mode==='vertical') changes.push('竖排列向不可再调');
  if (e.gradient!=='none') changes.push('渐变色标栅格化');
  if (e.blend!=='source-over') changes.push('混合模式与下层合成');
  if (e.brightness!==100 || e.contrast!==100) changes.push('亮度与对比度调整固化');
  return changes.map(reason=>({layerId:id,format,reason}));
}

export function boardLosses(input:GraphicInput,boardId:string,format:GraphicFormat,access:GraphicAccess) {
  const {nodes}=scene(input.doc,boardId,()=>undefined);
  if (!['svg','png','jpg'].includes(format)) throw Error('UNSUPPORTED_FORMAT');
  const losses=[{layerId:boardId,format,reason:format==='svg'
    ? '基础 SVG 内嵌整板 PNG，矢量和层级栅格化，白底' : '整板合并为白底像素图'}];
  if (format==='jpg') losses.push({layerId:boardId,format,reason:'JPEG 有损压缩'});
  for (const {visible,layer} of nodes.values()) if (visible && layer.kind==='text')
    losses.push(...typographyLosses(layer.id,openTypography(input,layer.id,access).layout,format));
  return losses;
}

// For validated, authorized graphic snapshots. The manual poster has a separate C07 renderer.
export async function renderTypographyBoard(input:GraphicInput,boardId:string,access:GraphicAccess) {
  const doc=v37.decode('GraphicProject',JSON.stringify(input.doc),access.scope);
  if (doc.project.euRoot==='eu.manual.poster.v1') throw Error('UNSUPPORTED_POSTER');
  if (doc.project.assets.some(a=>a.retentionUntil && Date.parse(a.retentionUntil)<=Date.now()))
    throw Error('DENIED');
  const {board,roots}=scene(doc,boardId,()=>undefined);
  const scale=board.unit==='mm'?board.dpi/25.4:1;
  const ctx=surface(Math.round(board.width*scale),Math.round(board.height*scale));
  ctx.fillStyle='white';
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.scale(ctx.canvas.width/board.width,ctx.canvas.height/board.height);
  const issues:Array<Layout['issues'][number] & {layerId:string}>=[];
  async function draw(n:SceneNode) {
    if (!n.visible) return;
    const l=n.layer;
    ctx.save();
    try {
      ctx.transform(...l.matrix);
      ctx.globalAlpha=l.opacity;
      if (l.kind==='group') {
        if (l.opacity!==1) throw Error(l.id+'：暂不支持透明组，请保留母稿');
      } else if (l.kind==='text') {
        const {layout,font}=openTypography(input,l.id,access);
        issues.push(...layout.issues.map(i=>({...i,layerId:l.id})));
        const [a,b,c,d,x,y]=n.world;
        const {width,height}=layout.text.source;
        for (const row of layout.rows) for (const g of row.glyphs) {
          const value=layout.text.source.text.slice(g.start,g.end).normalize('NFC');
          const ink=g.id && font.glyph(value.codePointAt(0)!).ink;
          if (!ink) continue;
          const unit=layout.text.source.size/font.units,cos=Math.cos(g.angle),sin=Math.sin(g.angle);
          const clipped=[ink[0],ink[2]].some(u=>[ink[1],ink[3]].some(v=>{
            const px=g.x+unit*(u*cos+v*sin), py=g.y+unit*(u*sin-v*cos);
            const bx=a*px+c*py+x, by=b*px+d*py+y;
            return px<0 || py<0 || px>width || py>height || bx<0 || by<0 || bx>board.width || by>board.height;
          }));
          if (clipped) issues.push({code:'CLIPPED',layerId:l.id,start:g.start,end:g.end});
        }
        paintTypography(ctx,layout,font,scale*Math.max(1,Math.hypot(a,b),Math.hypot(c,d)));
      } else if (l.kind==='path' || l.kind==='bitmap') {
        const p=openObject(doc,l,canonicalJson(input.payloads.get(l.payloadRef)));
        if (p.kind==='path') paintShape(ctx,p,l.payloadRef);
        else {
          const asset=doc.project.assets.find(a=>a.id===p.assetId)!;
          const data=input.assets.get(asset.sha256);
          if (!data || data.length!==asset.bytes || sha256Hex(data)!==asset.sha256 ||
              !['image/png','image/jpeg','image/webp'].includes(asset.mime)) throw Error('ASSET_MISMATCH');
          const bitmap=await createImageBitmap(new Blob([new Uint8Array(data)],{type:asset.mime}));
          try {
            if (bitmap.width!==p.pixelWidth || bitmap.height!==p.pixelHeight) throw Error('ASSET_MISMATCH');
            const {x,y,width,height}=p.crop;
            ctx.drawImage(bitmap,x,y,width,height,0,0,p.width,p.height);
          } finally { bitmap.close(); }
        }
      } else throw Error('UNSUPPORTED_LAYER '+l.id);
      for (const child of n.children) await draw(child);
    } finally { ctx.restore(); }
  }
  for (const root of roots) await draw(root);
  return {canvas:ctx.canvas,issues};
}

export async function exportTypographyBoard(input:GraphicInput,boardId:string,format:GraphicFormat,access:GraphicAccess) {
  const losses=boardLosses(input,boardId,format,access);
  const {canvas,issues}=await renderTypographyBoard(input,boardId,access);
  if (issues.length) throw Error([...new Set(issues.map(i=>i.layerId+'：'+i.code))].join('、'));
  const {width,height}=canvas;
  if (format==='svg') {
    const href=canvas.toDataURL();
    if (!href.startsWith('data:image/png;base64,')) throw Error('ENCODE_FAILED');
    const dimensions='width="'+width+'" height="'+height+'"';
    const svg='<svg xmlns="http://www.w3.org/2000/svg" '+dimensions+'><image '+dimensions+' href="'+href+'"/></svg>';
    return {blob:new Blob([svg],{type:'image/svg+xml'}),losses};
  }
  const type=format==='png'?'image/png':'image/jpeg';
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
    b=>b?.type===type?resolve(b):reject(Error('ENCODE_FAILED')),type,.96));
  return {blob,losses};
}
