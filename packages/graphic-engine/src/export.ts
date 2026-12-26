import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import type { GraphicInput, GraphicAccess } from './archive.js';
import { openObject, paintText, reopenText, scene, type SceneNode } from './scene.js';

export type GraphicFormat = 'svg' | 'png' | 'jpg';
const ns = 'http://www.w3.org/2000/svg';
function check(value: unknown, code='STALE_CANVAS'): asserts value {
  if (!value) throw Error(code);
}
function canvas(width: number, height: number) {
  check(width > 0 && height > 0 && width <= 16384 && height <= 16384 &&
    width * height <= 64_000_000, 'INVALID_SIZE');
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}
function element(tag: string, attrs: Record<string,string|number>) {
  const result = document.createElementNS(ns,tag);
  for (const [k,v] of Object.entries(attrs)) result.setAttribute(k,String(v));
  return result;
}

// Compare against the live C05 subtree. Copy only the exact, payload-bound
// elements. No event handlers, CSS, external resources or control overlays.
function match(node: Element | undefined, tag: string, attrs: Record<string,string|number>, children=0) {
  check(node?.namespaceURI === ns && node.localName === tag && node.children.length === children &&
    node.attributes.length === Object.keys(attrs).length);
  for (const [k,v] of Object.entries(attrs)) check(node.getAttribute(k) === String(v));
  return element(tag,attrs);
}

function artwork(input: GraphicInput, access: GraphicAccess, node: SceneNode, dom: Element, scale: number) {
  const l = node.layer;
  const children = node.children.filter(c => c.visible);
  const manual = input.doc.project.euRoot==='eu.manual.poster.v1';
  const highlight=manual && l.kind==='text' && dom.children[0]?.localName==='rect';
  const group = match(dom,'g',{'data-layer':l.id,'data-eu-id':l.euId,
    transform:'matrix(' + l.matrix.join(' ') + ')', opacity:l.opacity},children.length + Number(l.kind !== 'group')+Number(highlight));
  const content = dom.children[Number(highlight)];
  const data = input.payloads.get(l.payloadRef);
  if (manual) {
    check(typeof data==='string' && sha256Hex(data)===l.payloadRef,'PAYLOAD_MISMATCH');
    if (l.id==='product.hero') {
      const href=content?.getAttribute('href');
      check(href && href.startsWith('data:image/png;base64,') &&
        sha256Hex(Uint8Array.from(atob(href.slice(22)),c=>c.charCodeAt(0)))===data,'ASSET_MISMATCH');
      group.append(match(content,'image',{width:374,height:470,href,preserveAspectRatio:'xMidYMid meet'}));
    } else if(l.id==='accent'){
      check(/^#[a-f0-9]{6}$/i.test(data));
      group.append(match(content,'rect',{width:170,height:12,rx:6,fill:data}));
    } else {
      const size:Record<string,[number,number]>={'brand.mark':[540,40],'event.booth':[540,45],
        'event.title':[546,92],'event.date':[546,64]};
      const box=size[l.id];
      check(box && content?.localName==='text' && content.textContent===data);
      const [width,height]=box;
      const font=Math.min(height*0.72,width/Math.max(1,Array.from(data).length));
      const weight=l.id==='event.title'?800:550;
      const fill=l.id==='event.date'?'#365570':'#172338';
      match(content,'text',{y:height*0.76,'font-size':font,'font-family':'system-ui,sans-serif',
        'font-weight':weight,fill});
      const plate=canvas(width*2,height*2);
      const ctx=plate.getContext('2d')!;
      ctx.scale(2,2);
      ctx.font=weight+' '+font+'px system-ui,sans-serif';
      ctx.fillStyle=fill;
      ctx.fillText(data,0,height*0.76,width);
      group.append(element('image',{width,height,href:plate.toDataURL(),'aria-label':data}));
    }
  } else if (l.kind === 'text') {
    const {fonts,scope} = access;
    const payload = reopenText(data,l.payloadRef,fonts);
    check(scope.authorize('License',payload.font.licenseRef),'DENIED');
    const s = payload.source;
    check(content?.getAttribute('data-text-font') === s.fontHash && content.getAttribute('aria-label') === s.text);
    const run = content.children[2] as SVGGElement;
    check(run?.getAttribute('fill') === s.color && run.style.fontSize === s.size+'px' &&
      content.children[1]?.getAttribute('width') === String(s.width) &&
      content.children[1]?.getAttribute('height') === String(s.height));
    check(!payload.issues.length, l.id + '：' + payload.issues.map(i=>i.code).join(', '));
    const glyphs = run.querySelectorAll('text');
    let pos = 0;
    for (const line of payload.lines) for (const glyph of line.glyphs) {
      const el = glyphs[pos++];
      check(el?.getAttribute('x') === String(glyph.x) && el.getAttribute('y') === String(line.baseline) &&
        el.textContent === s.text.slice(glyph.start,glyph.end).normalize('NFC'));
    }
    check(pos === glyphs.length);
    // A transparent plate per text layer preserves offline appearance without
    // shipping a font or relying on the receiver's fallback. Source stays in ZIP.
    const ratio = Math.max(1, scale * Math.hypot(...node.world.slice(0,4)));
    const c = canvas(Math.ceil(s.width*ratio),Math.ceil(s.height*ratio));
    const ctx = c.getContext('2d')!;
    ctx.scale(c.width/s.width,c.height/s.height);
    paintText(ctx,payload,fonts.find(f=>f.pin.sha256 === s.fontHash)!);
    const href = c.toDataURL();
    check(href.startsWith('data:image/png;base64,'),'ENCODE_FAILED');
    group.append(element('image',{width:s.width,height:s.height,href,preserveAspectRatio:'none','aria-label':s.text}));
  } else if (l.kind !== 'group') {
    check(l.kind === 'path' || l.kind === 'bitmap','UNSUPPORTED_LAYER ' + l.id);
    const p = openObject(input.doc,l,canonicalJson(data));
    const {width:w,height:h} = p;
    if (p.kind === 'bitmap') {
      const {x,y,width,height} = p.crop;
      const crop = match(content,'svg',{width:w,height:h,viewBox:[x,y,width,height].join(' '),
        preserveAspectRatio:'none',overflow:'hidden'},1);
      const image = content!.children[0];
      const href = image?.getAttribute('href');
      const asset = input.doc.project.assets.find(a=>a.id === p.assetId)!;
      check(href && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(href) &&
        href.startsWith('data:' + asset.mime + ';') &&
        sha256Hex(Uint8Array.from(atob(href.split(',')[1]!),c=>c.charCodeAt(0))) === p.sha256,'ASSET_MISMATCH');
      crop.append(match(image,'image',{href,width:p.pixelWidth,height:p.pixelHeight,preserveAspectRatio:'none'}));
      group.append(crop);
    } else {
      const shape = match(content,'g',{fill:p.fill,stroke:p.stroke,'stroke-width':p.strokeWidth,'stroke-linejoin':'round'},1);
      const child = content!.children[0];
      shape.append(p.shape === 'ellipse' ? match(child,'ellipse',{cx:w/2,cy:h/2,rx:w/2,ry:h/2}) :
        p.shape === 'triangle' ? match(child,'polygon',{points:w/2+',0 '+w+','+h+' 0,'+h}) :
        match(child,'rect',{width:w,height:h}));
      group.append(shape);
    }
  }
  children.forEach((child,i)=>group.append(artwork(input,access,child,dom.children[i+Number(l.kind!=='group')]!,scale)));
  return group;
}

export async function exportGraphic(svg: SVGSVGElement, input: GraphicInput, boardId: string,
  format: GraphicFormat, access: GraphicAccess) {
  const doc = v37.decode('GraphicProject',JSON.stringify(input.doc),access.scope);
  if (doc.project.euRoot==='eu.manual.poster.v1')
    check(access.posterDocumentHash===sha256Hex(canonicalJson(doc)),'RECHECK_REQUIRED');
  for (const a of doc.project.assets)
    check(!a.retentionUntil || Date.parse(a.retentionUntil) > Date.now(),'DENIED');
  const {board,roots} = scene(doc,boardId,()=>undefined);
  const scale = board.unit === 'mm' ? board.dpi/25.4 : 1;
  const width = Math.round(board.width*scale), height = Math.round(board.height*scale);
  const c = canvas(width,height);
  const result = element('svg',{width,height,viewBox:'0 0 '+board.width+' '+board.height});
  const visible = roots.filter(n=>n.visible);
  check(svg.children.length === visible.length + 2 &&
    svg.lastElementChild?.getAttribute('pointer-events') === 'none');
  result.append(match(svg.children[0],'rect',{width:board.width,height:board.height,fill:'white'}));
  visible.forEach((node,i)=>result.append(artwork({...input,doc},access,node,svg.children[i+1]!,scale)));
  const blob = new Blob([new XMLSerializer().serializeToString(result)],{type:'image/svg+xml'});
  if (format === 'svg') return blob;
  check(format === 'png' || format === 'jpg','UNSUPPORTED_FORMAT');
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(img,0,0);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    return await new Promise<Blob>((resolve,reject)=>c.toBlob(
      b=>b?.type === mime ? resolve(b) : reject(Error('ENCODE_FAILED')),mime,0.96));
  } finally { URL.revokeObjectURL(url); }
}
