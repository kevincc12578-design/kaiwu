import { escapeXml as xml, heavy, mono, mulberry32, n, repeat, serif, typeLine } from './primitives.js';
import { isDocColor, type EditorialLayerDocV2, type EditorialLayerNodeV2, type LayerOutlineEffect } from './doc-schema.js';
import { renderLive2DLayerSvg } from './cherry-kiss-rig.js';

const tau = Math.PI * 2;
const star = 'M0 -50Q3 -3 37 0Q3 3 0 50Q-3 3 -37 0Q-3 -3 0 -50Z';
const heart = 'M50 96C-53 20 30 -20 50 18C70 -20 153 20 50 96Z';
const bird = 'M0 14Q27 17 46 44L52 35Q74 11 100 10L83 22L96 20L74 33L88 30L68 45L79 42L62 56L69 55L83 84L57 72L45 91L46 69L25 63L14 56L27 55L8 44L22 47L4 31L18 36Z';
const butterfly = 'M49 39C20 -5 -13 -9 7 39L19 54C-4 69 25 120 48 69L50 88L52 69C75 120 104 69 81 54L93 39C113 -9 80 -5 51 39L62 12L50 33L38 12Z';

function context(doc: EditorialLayerDocV2, layer: EditorialLayerNodeV2) {
  const { props, transform: t } = layer;
  const w = t.width * doc.width, h = t.height * doc.height, e = Math.min(w,h);
  const str = (key: string, fallback = '') => typeof props[key] === 'string' ? props[key] : fallback;
  const num = (key: string, fallback: number, lo = -10000, hi = 10000) =>
    Math.min(hi, Math.max(lo, typeof props[key] === 'number' ? props[key] : fallback));
  const density = num('density', 1, 0, 400);
  const count = (base: number, min = 1, max = 256) =>
    Math.round(num('count', density > 1 ? density : base*density, min, max));
  const paint = (key: string, fallback: string) => {
    const value = props[key];
    return value === 'none' || isDocColor(value) ? value : fallback;
  };
  const palette = props.colors ?? props.palette;
  const colors = Array.isArray(palette) ? palette.filter(isDocColor) : [];
  const p = doc.palette, color = paint('color', paint('fill', colors[0] ?? p.ink));
  const alt = paint('color2', paint('secondaryColor', colors[1] ?? p.accentSecondary));
  const variant = str('variant', str('mode', str('shape', str('style')))).toLowerCase();
  const text = str('text', Array.isArray(props.text) ? props.text.join('\n') : '');
  const size = (base: number) => num('fontSize', base, .1, 8192);
  // Code-point encoding keeps fragment IDs unique and safe in CSS url(#...) references.
  const id = Array.from(layer.id, c => c.codePointAt(0)!.toString(36)).join('_');
  const rand = mulberry32(num('seed', 37, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER));
  const rect = (fill: string, attrs = '') => `<rect width="${w}" height="${h}" fill="${fill}" ${attrs}/>`;
  const centered = (body: string, scale = 1) =>
    `<g transform="translate(${w/2} ${h/2}) scale(${scale})">${body}</g>`;
  return { w,h,e,p,id,props,variant,str,num,count,paint,color,alt,text,size,colors,rect,centered,rand,
    pageHeight: doc.height };
}
type C = ReturnType<typeof context>;

function outline(o: LayerOutlineEffect, id: string, body: string, w: number, h: number) {
  const pad = Math.ceil(o.strokeWidth + Math.max(Math.abs(o.offsetX),Math.abs(o.offsetY)) + o.glowBlur*4 + 2);
  return `<defs><filter id="edge_${id}" filterUnits="userSpaceOnUse" x="-${pad}" y="-${pad}" width="${w+2*pad}" height="${h+2*pad}" color-interpolation-filters="sRGB">
    ${o.strokeWidth ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${o.strokeWidth}" result="expanded"/>` : ''}
    <feOffset in="${o.strokeWidth ? 'expanded' : 'SourceAlpha'}" dx="${o.offsetX}" dy="${o.offsetY}" result="offset"/>
    <feFlood flood-color="${o.color}" result="tint"/><feComposite in="tint" in2="offset" operator="in" result="edge"/>
    ${o.glowBlur ? `<feGaussianBlur in="edge" stdDeviation="${o.glowBlur}" result="glow"/>` : ''}
    <feMerge>${o.glowBlur ? '<feMergeNode in="glow"/>' : ''}<feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter></defs><g filter="url(#edge_${id})">${body}</g>`;
}

function dial({ centered, variant, props, color, alt, e, num, str }: C) {
  const watch = /watch|pocket|roman/.test(variant + str('dialStyle')) ||
    !!(props.crown || props.pocketWatch || props.showCrown);
  const roman = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  const crown = `<g stroke="${color}" fill="none">
    <circle cy="-547" r="56" stroke-width="14"/><circle cy="-547" r="44" stroke-width="3"/>
    <rect x="-43" y="-526" width="86" height="48" rx="12" stroke-width="7"/>
    <path d="M-29 -478V-454H29V-478${repeat(9,i=>`M${8*i-32} -521v38`)}" stroke-width="5"/></g>`;
  const rings = `<g stroke="${color}" fill="none">
    <circle r="451" stroke-width="${watch?16:2}"/><circle r="433" stroke-width="4"/>
    <circle r="306" stroke-width="${watch?6:2}"/><circle r="293" stroke-dasharray="2 6" stroke-width="2"/>
    ${watch ? '<circle r="468" stroke-width="3"/>' : '<ellipse rx="290" ry="120"/><ellipse rx="120" ry="290"/><path d="M-460 0H460M0 -460V460" stroke-dasharray="6 8"/>'}
    ${repeat(60,i=>`<path transform="rotate(${6*i})" d="M0 -425v${i%5?12:33}" stroke-width="${i%5?2:7}"/>`)}</g>`;
  const numbers = repeat(12,i=>`<g transform="rotate(${30*i})">
    ${typeLine(roman[i]!,0,-322,watch?72:40, (watch?25:15)*roman[i]!.length+10,serif,`fill="${color}" font-weight="900"`)}
    <circle cy="-442" r="4" fill="${alt}"/></g>`);
  const hands = props.hands === false ? '' : `<g fill="${color}"><path transform="rotate(${num('hourAngle',-55)})" d="M0 -235L-12 -55L0 40L12 -55Z"/>
    <path transform="rotate(${num('minuteAngle',59)})" d="M0 -315L-7 -25L0 65L7 -25Z"/>
    <circle r="16"/><circle r="6" fill="${alt}"/></g>`;
  return centered(`<g transform="translate(0 ${watch?70:0})">${watch?crown:''}${rings}${numbers}${hands}</g>`, e/(watch?1092:950));
}

function ringText({ id, e, centered, num, color, text, str, size, props }: C) {
  const rings = Math.round(num('rings',num('ringCount',2),1,8));
  const fs = Math.min(size(e*.033), e*.35/rings);
  return centered(repeat(rings, i => {
    const r = (e*.49-fs) * (1-i*.78/rings);
    const value = i ? str('innerText', str('text2', text)) : str('outerText',text);
    const label = (value || '潮汐 · 月光 · 拾贝') + '　';
    const words = label.repeat(Math.max(1,Math.round(tau*r/(fs*Array.from(label).length))));
    const ref = `ringPath_${id}_${i}`;
    const sweep = i%2 ? 0 : 1;
    return `<g transform="rotate(${num('startAngle',0)+i*21})">
      <path id="${ref}" fill="none" stroke="${color}" stroke-width="${props.showRing===false?0:num('strokeWidth',.8,0,32)}" d="M0 -${r}A${r} ${r} 0 1 ${sweep} 0 ${r}A${r} ${r} 0 1 ${sweep} 0 -${r}Z"/>
      <text fill="${color}" font-family="${serif}" font-size="${fs}" dy="${-fs*.2}"><textPath href="#${ref}" textLength="${tau*r*.992}" lengthAdjust="spacingAndGlyphs">${xml(words)}</textPath></text></g>`;
  }));
}

function clippedText({ w,h,e,id,variant,str,color,size,text,num }: C) {
  const shape = str('silhouette',str('shape',variant));
  const path = /heart/.test(shape) ? heart : /butterfly/.test(shape) ? butterfly : bird;
  const clip = /disc|disk|circle|moon/.test(shape)
    ? `<circle cx="${w/2}" cy="${h/2}" r="${e/2}"/>`
    : `<path transform="scale(${w/100} ${h/100})" d="${path}"/>`;
  const fs = Math.max(h/180, size(e*.047));
  const line = fs*num('lineHeight',1.04,.8,3);
  const label = (text || '云从长空来　风向远山去').replace(/\s+/g,' ') + ' ';
  const row = label.repeat(Math.max(1, Math.ceil(1.6*w/fs/Array.from(label).length)));
  return `<defs><clipPath id="sil_${id}">${clip}</clipPath>
    <text id="poem_${id}" font-size="${fs}" font-family="${serif}" font-weight="700" fill="${color}" textLength="${w*1.3}" lengthAdjust="spacingAndGlyphs">${xml(row)}</text></defs>
    <g clip-path="url(#sil_${id})">${repeat(Math.ceil(h/line)+1,i=>
      `<use href="#poem_${id}" x="${-(i%4)*w*.07}" y="${n((i+.8)*line)}"/>`)}</g>`;
}

function typography(c: C, kind: EditorialLayerNodeV2['kind']) {
  const { w,h,color,p,text,str,num,paint,props,size,variant } = c;
  const value = text || str('title');
  const sub = str('subtitle',str('tagline'));
  const caption = str('caption');
  const vertical = kind === 'vertical-calligraphy';
  const display = kind === 'stroked-display-type';
  const lines = vertical ? Array.from(value.replace(/\s/g,'')) : value.split(/\r?\n/);
  const family = xml(str('fontFamily')) || (/script/.test(variant) ? 'Segoe Script, cursive' : display ? heavy : serif);
  const corner = vertical && sub.includes('\n');
  const width = vertical && sub && !corner ? w*.75 : w;
  const height = vertical && caption ? h*.85 : !vertical && sub ? h*.78 : h;
  const spacing = num('lineHeight',1.1,.2,5);
  const fs = size(Math.min(vertical?width:h,height/Math.max(lines.length*spacing,1)));
  const stroke = paint('stroke',paint('strokeColor',display?p.stroke:'none'));
  const weight = num('fontWeight',display?900:500,100,1000);
  const anchor = /left|start/.test(str('align'))?'start':/right|end/.test(str('align'))?'end':'middle';
  const x = anchor==='middle'?width/2:anchor==='end'?width:0;
  const fill = props.hollow || /outline|hollow/.test(variant) ? 'none' : color;
  const captionColor = paint('captionColor', color);
  function block(s: string, x: number, y: number, fontSize: number, maxWidth: number, end: boolean, ink: string) {
    return s.split('\n').map((line,i) => typeLine(line,x,y+i*fontSize*1.08,fontSize,
      Math.min(maxWidth,Array.from(line).length*fontSize*(/^[\x00-\x7f]+$/.test(line)?.58:1)),
      family,`fill="${ink}"`,end?'end':'start')).join('');
  }
  if (!vertical && (variant==='spire' || variant==='stamp')) {
    const stamp = variant==='stamp';
    // Leave room for the large script lockup at the foot of a spire composition.
    const bottom = num('captionY',c.pageHeight*(stamp?.88:.66),0,2*c.pageHeight);
    const capSize = num('captionSize',fs*.64,1);
    return block(value,stamp?w:0,fs,fs,stamp?w:w*.52,stamp,color) +
      block(sub,w,fs*.7,fs*.7,w*.45,true,paint('subtitleColor',color)) +
      block(caption,w,bottom,capSize,stamp?w:w*.35,true,captionColor);
  }
  const rule = props.rule ? `<path d="M0 ${h*.92}H${w}" stroke="${color}" stroke-width=".8"/>` : '';
  const foot = caption ? `<g transform="translate(0 ${h*.87})">
    <rect width="${w}" height="${h*.13}" fill="${paint('captionBackground','none')}"/>
    ${typeLine(caption,w/2,h*.091,num('captionSize',Math.min(w/Array.from(caption).length,h*.08),1),w*.88,
      family,`fill="${captionColor}"`)}</g>` : '';
  return `<g stroke="${stroke}" stroke-linejoin="round" stroke-width="${num('strokeWidth',display?fs*.035:1,0,200)}" fill="${fill}" font-weight="${weight}" paint-order="stroke fill">
    ${lines.map((s,i)=>typeLine(s,x,height/2+fs*(.34+(i-(lines.length-1)/2)*spacing),fs,
      display ? width : Math.min(width,fs*Array.from(s).reduce((a,ch)=>a+(ch.charCodeAt(0)>255?1:.62),0)),family,'',anchor)).join('')}</g>
    ${rule}${foot}${corner ? block(sub,-w*.48,fs*.18,fs*.18,w*.46,false,paint('subtitleColor',color)) :
      sub ? `<g fill="${paint('subtitleColor',color)}" transform="${vertical?`translate(${w*.95} 0) rotate(90)`:`translate(0 ${h*.96})`}">
      ${typeLine(sub,(vertical?h:w)/2,0,num('subtitleSize',(vertical?w:h)*.13,1), (vertical?h:w)*.92,mono)}</g>`:''}`;
}

function landscape(c: C, waves: boolean) {
  const { w,h,count,color,alt,rand,num,paint,p } = c;
  if (waves) {
    const rows = count(36,2,112), phase = rand()*tau, amplitude = num('amplitude',.16,0,.4);
    const height = (t:number,j:number) => .24+j*.7/rows + amplitude*(Math.sin(t*9+phase+j*.07)+.34*Math.cos(t*20-j*.11));
    return `<g transform="scale(${w/1000} ${h/500})" shape-rendering="crispEdges">
      ${repeat(rows,i=>`<path stroke="${i%6?color:alt}" fill="none" stroke-width="${n(140/rows)}" opacity="${n(.45+i*.55/rows)}" d="M0 ${n(500*height(0,i))}${repeat(125,j=>`h8V${Math.round(500*height((j+1)/125,i))}`)}"/>`)}
      <path stroke="${color}" opacity=".5" d="${repeat(rows*5,()=>{const t=rand();return `M${n(t*1000)} ${n(500*height(t,rand()*rows))}v${n(rand()*112)}`;})}"/></g>`;
  }
  const peaks = count(9,3,40), span = 1000/peaks;
  if (c.variant==='ink') {
    return `<g transform="scale(${w/1000} ${h/400})" fill="${color}">${repeat(4,i=>{
      const phase = rand()*tau;
      const y = (x:number) => n(114+i*62+Math.sin(x*.01+phase)*64+Math.sin(x*.032)*18+rand()*12);
      const ridge = repeat(101,j=>`L${j*10} ${y(j*10)}`);
      const stipple = repeat(peaks*24,()=>{
        const x=n(rand()*1000);
        return `<ellipse cx="${x}" cy="${y(x)}" rx="${n(1+rand()*4)}" ry="${n(1+rand()*9)}"/>`;
      });
      return `<g opacity="${.18+i*.16}"><path d="M0 400${ridge}L1000 400Z"/>${stipple}</g>`;
    })}</g>`;
  }
  const snow = paint('snowColor',p.stroke);
  return `<g transform="scale(${w/1000} ${h/400})">${repeat(peaks,i=>{
    const x = span*(i+.24+rand()*.5), y = 16+rand()*126+92*Math.sin(i*Math.PI/peaks);
    return `<g transform="translate(${n(x)} ${n(y)}) scale(${span/100} ${(400-y)/300})">
      <path fill="${color}" d="M-155 300L-81 134 -71 139 -45 67 -31 62 0 0 17 41 28 44 63 127 68 116 135 300Z"/>
      <path fill="${snow}" d="M0 0L-31 62 -45 67 -84 157 -42 93 -52 129 -18 63 -23 99 1 37 16 90 11 51 46 119 17 41Z"/>
      <path stroke="${snow}" stroke-width="1.8" d="${repeat(18,()=>`M${n(-rand()*58)} ${n(120+rand()*92)}l${n(-rand()*22)} ${n(rand()*65)}`)}"/></g>`;
  })}</g>`;
}

function particles({ w,h,e,count,rand,color,alt,variant,str,num,props,colors }: C, orbit: boolean) {
  const mode = str('arc',variant);
  const start = num('startAngle',mode==='back'?180:0);
  const span = num('endAngle',start+(/front|back/.test(mode)?180:360))-start;
  const total = count(orbit?18:23,0);
  const rx = w*.46, ry = h*.43, shape = str('shape',str('particle',variant));
  const point = (i:number) => {
    const theta = (start + i*span/Math.max(total,1))*Math.PI/180;
    return `${n(w/2+rx*Math.cos(theta))} ${n(h/2+ry*Math.sin(theta))}`;
  };
  const line = orbit && props.showOrbit!==false && total ?
    `<path d="M${repeat(97,i=>point(i*total/96)+' ')}" fill="none" stroke="${color}" stroke-width="${num('strokeWidth',1,0,64)}"/>` : '';
  return line+repeat(total,i=>{
    const [x,y] = Array.isArray(props.positions) ? props.positions[i]?.split(',').map(Number) ?? [] : [];
    const at = orbit ? point(i) : x!==undefined && y!==undefined && x>=0 && x<=1 && y>=0 && y<=1 ?
      `${n(x*w)} ${n(y*h)}` : `${n(w*(.07+.86*rand()))} ${n(h*(.08+.84*rand()))}`;
    const scale = num('size',e*(orbit?.13:.07),.1,5000)*(.48+rand()*.72)/100;
    const ink = colors[i%colors.length] ?? (i%4===3 && (props.color2 || props.secondaryColor) ? alt : color);
    const glyph = /cross/.test(shape) ? '<path d="M-4 -50H4V-18H34V-10H4V50H-4V-10H-34V-18H-4Z"/>' :
      /heart/.test(shape) ? `<path transform="translate(-50 -50)" d="${heart}"/>` :
      /flower/.test(shape) ? repeat(6,j=>`<ellipse cy="-25" rx="13" ry="25" transform="rotate(${60*j})"/>`) :
      /bead|dot/.test(shape) && i%3 ? '<circle r="17"/>' :
      /moon|phase/.test(shape) ? `<circle r="45" fill="none" stroke="${ink}" stroke-width="3"/><path d="M0 -45A45 45 0 0 0 0 45A${n(Math.abs(45*Math.cos(i*tau/total)))} 45 0 0 ${i<total/2?1:0} 0 -45"/>` :
      orbit || /star/.test(shape) ? `<path d="${star}"/>` :
      `<path transform="translate(-50 -50)" d="${bird}"/>`;
    return `<g transform="translate(${at}) rotate(${orbit?0:n(rand()*70-35)}) scale(${scale})" fill="${ink}" ${props.hollow?'fill-opacity="0" stroke="'+ink+'" stroke-width="4"':''}>${glyph}</g>`;
  });
}

function cascade({ w,h,count,num,text,str,paint }: C) {
  const total = count(8,1,40);
  const step = num('step',Math.min(w*.045,h*.065));
  const dx = num('stepX',num('offsetX',step)), dy = num('stepY',num('offsetY',step));
  const width = Math.max(w*.25,w-Math.abs(dx)*(total-1)), height = Math.max(h*.25,h-Math.abs(dy)*(total-1));
  const title = str('title',str('titleBar','Windows 95')), message = str('message',text||'Not found.');
  return repeat(total,i=>`<g transform="translate(${i*dx} ${i*dy}) scale(${width/320} ${height/145})" font-family="Tahoma, sans-serif">
    <rect width="320" height="145" fill="#c0c0c0" stroke="#111" stroke-width="2"/>
    <path d="M1 144V1H319M124 127V102H196M291 24V8H310" fill="none" stroke="white" stroke-width="3"/>
    <rect x="5" y="5" width="310" height="24" fill="${paint('titleColor',paint('color','#000080'))}"/>
    <text x="10" y="23" fill="white" font-weight="700">${xml(title)}</text>
    <rect x="291" y="8" width="19" height="17" fill="#ccc" stroke="black"/>
    <path d="M295 11l11 11m0 -11l-11 11" stroke="black" stroke-width="2"/>
    <circle cx="37" cy="64" r="18" fill="#d92119"/><path d="M28 55l18 18m0 -18l-18 18" stroke="white" stroke-width="5"/>
    ${typeLine(message,71,70,15,Math.min(227,Array.from(message).length*8),'Tahoma, sans-serif','','start')}
    <path d="M124 126H196V102" stroke="black" fill="none" stroke-width="2"/>
    <rect x="128" y="105" width="64" height="17" fill="none" stroke="black" stroke-dasharray="2 2"/>
    <text x="160" y="119" font-size="14" text-anchor="middle">${xml(str('buttonText','OK'))}</text></g>`);
}

function recordDisc({ centered, e, id, p, text, count, paint, rand }: C) {
  const total = count(74,6,220);
  return centered(`<defs><linearGradient id="vinyl_${id}" x2="1" y2=".6">
      ${['#070709','#494953','#0a0b10','#17171c','#505159','#070708'].map((v,i)=>`<stop offset="${i/5}" stop-color="${v}"/>`).join('')}
    </linearGradient></defs><circle r="498" fill="url(#vinyl_${id})"/>
    <g stroke="${paint('grooveColor','#b9bace')}" fill="none">${repeat(total,i=>
      `<circle r="${n(170+i*321/total)}" opacity="${n(rand()*.5+.17)}" stroke-width="${i%14?.68:2.7}"/>`)}</g>
    <circle r="158" fill="${paint('labelColor',paint('color',p.accent))}"/><circle r="138" fill="none" stroke="#101014"/>
    <circle r="20" fill="#121218"/>${typeLine(text,0,81,32,190,mono)}`,e/1000);
}

function glass({ w,h,id,text,str,paint,p,num,rand,count }: C) {
  const progress = num('progress',.48,0,1), bars = count(30,3,60);
  const tint = paint('color',p.accent);
  return `<g transform="scale(${w/400} ${h/160})">
    <defs><linearGradient id="glass_${id}" x2="1" y2=".9"><stop stop-color="#545363" stop-opacity=".83"/><stop offset="1" stop-color="#0e1018" stop-opacity=".82"/></linearGradient></defs>
    <rect width="400" height="160" rx="23" fill="url(#glass_${id})" stroke="#ffffff85" stroke-width="2" style="backdrop-filter:blur(14px)"/>
    <g fill="${tint}"><rect x="18" y="20" width="116" height="120" rx="12"/>
      <path stroke="#171721" d="${repeat(bars,i=>{const r=n(4+rand()*34);return `M${n(29+i*94/bars)} ${80-r}v${2*r}`;})}" stroke-width="${64/bars}"/></g>
    <g fill="white">${typeLine(str('label','NOW PLAYING'),151,32,11,111,mono,'','start')}
      ${typeLine(str('title',text||'Side A'),151,67,23,223,'Arial, sans-serif','font-weight="700"','start')}
      <rect x="151" y="86" width="224" height="4" opacity=".34"/><rect x="151" y="86" width="${224*progress}" height="4" fill="${tint}"/>
      <circle cx="${151+224*progress}" cy="88" r="5"/>
      ${typeLine(str('subtitle','01:42 / 03:28'),151,129,12,100,mono,'','start')}
      <path d="M302 114l-14 9 14 9ZM321 112l18 11 -18 11ZM364 114l14 9 -14 9Z"/></g></g>`;
}

// Parametrize a half-twisted strip. Sort projected facets back to front at the crossover.
function mobius({ w,h,color,alt,id,count,num,rand,p }: C) {
  const segments = count(144,32,320), breadth = num('thickness',.29,.04,.48);
  const phase = num('twistAngle',rand()*.5);
  const point = (t:number,side:number) => {
    const offset = side*breadth*Math.cos(t*.5+phase);
    return `${n(500+369*(1+offset)*Math.cos(t))} ${n(300+170*Math.sin(2*t)+side*104*Math.sin(t*.5+phase))}`;
  };
  const facets = Array.from({ length: segments },(_,i)=>{
    const a = i*tau/segments, b = (i+1.02)*tau/segments;
    const d = `M${point(a,-1)}L${point(a,1)} ${point(b,1)} ${point(b,-1)}Z`;
    return { z:Math.sin(a), svg:`<path d="${d}" fill="url(#metal_${id})" stroke="url(#metal_${id})" stroke-width="1"/>
      <path d="${d}" fill="#08091c" opacity="${n(.33+.3*Math.sin(3*a+phase))}"/>
      <path d="M${point(a,1)}L${point(b,1)}M${point(a,-1)}L${point(b,-1)}" stroke="${p.stroke}" stroke-width="1.6"/>` };
  });
  return `<defs><linearGradient id="metal_${id}" gradientUnits="userSpaceOnUse" x2="870" y2="480">
    <stop stop-color="${color}"/><stop offset=".28" stop-color="${p.stroke}"/><stop offset=".4" stop-color="${alt}"/>
    <stop offset=".73" stop-color="${color}"/><stop offset="1" stop-color="${alt}"/></linearGradient></defs>
    <g transform="scale(${w/1000} ${h/600})">${facets.sort((a,b)=>a.z-b.z).map(f=>f.svg).join('')}</g>`;
}

function palace({ w,h,color,alt,variant,count,rand }: C) {
  const total = count(8,2,26);
  if (/spire|gothic|tower/.test(variant)) {
    const tower = `<path d="M-54 600V263L-43 272L-38 145L-22 212L0 0L22 212L38 145L43 272L54 263V600Z"/>
      <path d="M-30 560V326L0 262L30 326V560M0 326V560M-24 121H24" stroke="${alt}" fill="none" stroke-width="6"/>`;
    return `<g transform="scale(${w/400} ${h/600})" fill="${color}"><g transform="translate(116 0)">${tower}</g>
      <g transform="translate(281 100) scale(.84)">${tower}</g><path d="M0 600V526L200 360L400 526V600Z"/></g>`;
  }
  return `<g transform="scale(${w/1000} ${h/600})">
    <g fill="${color}">${repeat(3,i=>`<g transform="translate(500 ${32+i*120}) scale(${.7+.22*i} 1)">
      <rect x="-179" width="358" y="96" height="120"/><path d="M-324 53Q-230 133 0 0Q230 133 324 53Q302 112 190 127H-190Q-302 112 -324 53Z" stroke="${alt}" stroke-width="5"/>
      <path d="${repeat(9,j=>`M${(j-4)*36} 138v78`)}" stroke="${alt}" stroke-width="9"/></g>`)}</g>
    ${repeat(total,i=>`<g transform="translate(0 ${n(356+i*212/total+rand()*22)})">
      <path d="M0 0Q125 -117 250 0T500 0T750 0T1000 0V161H0Z" fill="${i%2?alt:color}"/>
      <path d="M0 6Q125 -111 250 6T500 6T750 6T1000 6" stroke="${i%2?color:alt}" fill="none" stroke-width="3"/></g>`)}</g>`;
}

function figure(c: C, key: string, character: boolean) {
  const { w,h,color,alt,variant,str,p,num } = c;
  const shape = str('fallback',str('silhouette',key || variant));
  const frame = (s:string) => `<g transform="scale(${w/100} ${h/100})" fill="${color}" data-fallback="vector">${s}</g>`;
  if (/shell/.test(shape)) return frame(`<g stroke="${color}" fill="none" stroke-width="1.5">
    ${repeat(25,i=>`<path d="M50 96Q${i*7-34} 33 ${25+i*2} ${10-Math.sin(i*Math.PI/24)*8}Q${68+i} 48 50 96Z"/>`)}</g>`);
  if (/branch/.test(shape)) return frame(`<path d="M3 100L35 56L28 17L39 51L60 32L97 4L61 39L77 36L96 20L76 39L59 42L41 61L9 100ZM33 74L70 59L82 41L72 61Z"/>`);
  if (/bird|crow|dove|wing/.test(shape)) return frame(`<path d="${bird}"/>`);
  if (character) {
    const eyes = num('eyeOpen',num('ParamEyeLOpen',.9),0,1);
    const mouth = num('mouthOpen',num('ParamMouthOpenY',.25),0,1);
    return frame(`<path d="M12 95Q-7 8 45 6Q105 0 88 95Z"/><path d="M10 100Q17 69 50 69Q83 69 90 100Z" fill="${alt}"/>
      <ellipse cx="50" cy="42" rx="29" ry="32" fill="#ffd8c2"/><path d="M16 48Q13 2 52 4Q87 6 84 49L58 22L49 36L44 21Z"/>
      ${[38,62].map(x=>`<ellipse cx="${x}" cy="46" rx="4" ry="${.6+5*eyes}" fill="${p.backdrop}"/>`).join('')}
      <ellipse cx="50" cy="60" rx="4" ry="${.6+3*mouth}" fill="${alt}"/>`);
  }
  return frame(`<path d="M3 97L9 73L36 61L41 50Q16 19 41 6Q69 -4 72 21L78 36L70 37L66 53L57 54L66 65L94 78L98 97Z"/>
    <path d="M52 9L61 24L48 28L57 36L45 48L36 28ZM17 82L38 64L45 91L66 73L54 97H36Z" fill="${alt}" opacity=".65"/>`);
}

function inset(c: C, uri: string | undefined) {
  const { w,h,id,num,rect,color } = c;
  const zoom = num('zoom',2,1,32), x = num('cropX',.5,0,1), y = num('cropY',.5,0,1);
  let ratio = w/h;
  if (uri?.startsWith('data:image/png;base64,')) {
    const bytes = Uint8Array.from(atob(uri.slice(22,54)),s=>s.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const width = view.getUint32(16), height = view.getUint32(20);
    if (width && height) ratio = width/height;
  } else if (uri?.startsWith('data:image/svg+xml')) {
    const data = uri.slice(uri.indexOf(',')+1);
    const source = uri.includes(';base64,') ? atob(data) : decodeURIComponent(data);
    const dims = source.match(/viewBox\s*=\s*["']([^"']+)["']/)?.[1]?.trim().split(/[\s,]+/).map(Number);
    if (dims?.[2] && dims[3] && dims.every(Number.isFinite) && dims[2]>0 && dims[3]>0) ratio=dims[2]/dims[3];
  }
  if (!Number.isFinite(ratio) || ratio < .0001 || ratio > 10000) ratio = w/h;
  const width = Math.max(w,h*ratio)*zoom, height = width/ratio;
  const image = uri ? `<image href="${xml(uri)}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>` :
    figure({...c,w:width,h:height},c.str('assetKey'),false);
  return `<defs><clipPath id="crop_${id}">${rect('#fff')}</clipPath></defs>${rect(color)}
    <g clip-path="url(#crop_${id})"><g transform="translate(${w/2-x*width} ${h/2-y*height})">${image}</g></g>`;
}

function starMap(c: C) {
  const { w,h,e,id,props,color,alt,rect,rand,count } = c;
  return `<defs><linearGradient id="map_${id}" x2=".24" y2="1">
    <stop stop-color="${color}"/><stop offset="1" stop-color="${alt}"/></linearGradient></defs>
    ${rect(`url(#map_${id})`)}
    ${props.grid===false?'':`<g opacity=".37">${primitive('grid-mesh',{...c,color:alt},{})}</g>`}
    <g fill="${alt}">${repeat(count(96),()=>`<circle cx="${n(w*rand())}" cy="${n(h*rand())}" r="${n(.4+rand()*1.6)}"/>`)}
    ${props.moon===false?'':`<circle cx="${w*.6}" cy="${h*.27}" r="${e*.18}"/>`}</g>
    <rect x="${w*.02}" y="${h*.016}" width="${w*.96}" height="${h*.968}" fill="none" stroke="${alt}"/>`;
}

function primitive(kind: EditorialLayerNodeV2['kind'], c: C, assets: EditorialLayerDocV2['assets']): string {
  const { w,h,e,id,p,num,paint,color,alt,rect,variant,count,rand,str,props,text,colors } = c;
  switch (kind) {
    case 'backdrop-gradient': {
      const from = paint('from',paint('color',colors[0]??p.backdrop)), to = paint('to',paint('color2',colors[1]??p.backdropAlt));
      const stops = `<stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/>`;
      if (variant==='solid') return rect(from);
      const gradient = /radial/.test(variant)
        ? `<radialGradient id="bg_${id}" r=".72">${stops}</radialGradient>`
        : `<linearGradient id="bg_${id}" gradientTransform="rotate(${num('angle',90)} .5 .5)">${stops}</linearGradient>`;
      return `<defs>${gradient}</defs>`+rect(`url(#bg_${id})`);
    }
    case 'split-plane': {
      const split = num('split',num('ratio',variant==='horizontal' && !props.color2?0:.5),0,1);
      const slope = num('slope',/horizontal|bottom|band|vertical/.test(variant)?0:.34,-2,2);
      const d = /vertical/.test(variant)?`M${w*split} 0H${w}V${h}H${w*(split+slope)}Z`:
        `M0 ${n(h*num('left',split+slope/2,-1,2))}L${w} ${n(h*num('right',split-slope/2,-1,2))}V${h}H0Z`;
      const texture = props.texture==='spire' ?
        `<defs><clipPath id="wall_${id}"><path d="${d}"/></clipPath></defs>
        <g clip-path="url(#wall_${id})" opacity=".16">${palace({...c,variant:'spire',color:p.ink,alt:p.stroke})}</g>` : '';
      return (props.color2 || props.background ? rect(paint('background',alt)) : '')+`<path d="${d}" fill="${color}"/>`+texture;
    }
    case 'grid-mesh':
    case 'halftone-field': {
      const grid = kind==='grid-mesh';
      const step = num('spacing',num('step',e/count(grid?16:68)),.5,4000);
      const radius = num('radius',step*.28,.1,step);
      const tile = grid ? `<path d="M0 ${step}V0H${step}" stroke="${color}" stroke-width="${2*num('strokeWidth',1,0,60)}" fill="none"/>`:
        `<rect x="${step/2-radius}" y="${step/2-radius}" width="${2*radius}" height="${2*radius}" rx="${/square|pixel/.test(variant)?0:radius}" fill="${color}"/>`;
      return `<defs><pattern id="tile_${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(${num('angle',grid?0:-15)})">${tile}</pattern></defs>`+rect(`url(#tile_${id})`);
    }
    case 'astrolabe-dial': return dial(c);
    case 'subject-image':
    case 'live2d-character': {
      const key = str('assetKey'), uri = Object.hasOwn(assets,key) && assets[key];
      const fit = str('fit');
      return uri ? `<image width="${w}" height="${h}" preserveAspectRatio="${fit==='stretch'?'none':fit==='cover'?'xMidYMid slice':'xMidYMid meet'}" href="${xml(uri)}"/>` :
        figure(c,key,kind==='live2d-character');
    }
    case 'text-block':
    case 'vertical-calligraphy':
    case 'stroked-display-type': return typography(c,kind);
    case 'path-ring-text': return ringText(c);
    case 'clipped-text-silhouette': return clippedText(c);
    case 'orbit-stars':
    case 'particle-flock': return particles(c,kind==='orbit-stars');
    case 'wave-landscape':
    case 'mountain-silhouette': return landscape(c,kind==='wave-landscape');
    case 'win95-cascade': return cascade(c);
    case 'vinyl-disc': return recordDisc(c);
    case 'glass-player-card': return glass(c);
    case 'mobius-ribbon': return mobius(c);
    case 'palace-wave-motif': return palace(c);
    case 'glitch-bands': {
      const strength = num('intensity',.8,0,1);
      return repeat(count(35,0),i=>{
        const x = w*rand()*.73, y = h*rand(), length = w*(.06+rand()*.27);
        return `<g transform="translate(${n(x)} ${n(y)})" opacity="${n(strength*(.3+.7*rand()))}">
          <rect width="${n(length)}" height="${n(h*(.005+.035*rand()))}" fill="${i%2?alt:color}"/>
          <path stroke="${i%2?color:alt}" d="M${n(length*.18)} -3h${n(length*.9)}"/></g>`;
      });
    }
    case 'pop-rays': {
      const total = count(32,3), x = num('originX',num('cx',.5),0,1)*w, y = num('originY',num('cy',.5),0,1)*h;
      const r = 2*Math.hypot(w,h);
      const inks = colors.length?colors:[color,alt,p.accent,p.stroke];
      return `<defs><clipPath id="burst_${id}">${rect('#fff')}</clipPath></defs><g clip-path="url(#burst_${id})">${repeat(total,i=>{
        const half = r*Math.tan(Math.PI/total*num('duty',.4+rand()*.45,.05,1));
        return `<path transform="translate(${x} ${y}) rotate(${n(i*360/total)})" fill="${inks[i%inks.length]}" d="M0 0L${r} ${half}V-${half}Z"/>`;
      })}</g>`;
    }
    case 'accent-plate': {
      if (variant==='star-map') return starMap(c);
      const key = str('assetKey');
      if (variant==='crop') return inset(c,Object.hasOwn(assets,key)?assets[key]:undefined);
      const fill = paint('color',paint('fill',p.accent));
      const sw = num('strokeWidth',1,0,300);
      const attrs = `stroke="${paint('stroke',p.stroke)}" stroke-width="${sw}"`;
      const plate = /disc|circle|moon/.test(variant) ? `<ellipse cx="${w/2}" cy="${h/2}" rx="${w/2}" ry="${h/2}" fill="${fill}" ${attrs}/>` :
        /heart/.test(variant) ? `<path transform="scale(${w/100} ${h/100})" d="${heart}" fill="${fill}" ${attrs}/>` :
        rect(/frame/.test(variant)?'none':fill,attrs+` rx="${num('radius',0,0)}"`);
      const frame = props.frame ? `<rect x="${-.025*w}" y="${-.025*h}" width="${1.05*w}" height="${1.05*h}" fill="none" stroke="${fill}"/>` : '';
      return plate+frame+(text?`<g fill="${paint('textColor',p.ink)}">${typeLine(text,w/2,h*.67,c.size(h*.48),w*.88,mono)}</g>`:'');
    }
  }
}

/** Called after document audit. Use local pixels so an outline stays in the same frame as its subject. */
export function renderLayer(doc: EditorialLayerDocV2, layer: EditorialLayerNodeV2) {
  const c = context(doc,layer), t = layer.transform;
  const { live2dPart, assetKey } = layer.props;
  const joint = doc.live2d?.rigId === 'cherry-kiss-v1' && typeof live2dPart === 'string' &&
    (!assetKey || assetKey === 'ck_' + live2dPart);
  let body = joint ? renderLive2DLayerSvg(layer, c.w, c.h) : primitive(layer.kind,c,doc.assets);
  if (c.text && ['orbit-stars','mobius-ribbon','pop-rays','palace-wave-motif','glitch-bands'].includes(layer.kind)) {
    const fs = c.size(c.e*.055);
    body += typeLine(c.text,c.w/2,c.h*.94,fs,Math.min(c.w*.92,Array.from(c.text).length*fs*.85),
      mono,`fill="${c.paint('textColor',c.p.ink)}"`);
  }
  if (layer.outline?.enabled) body = outline(layer.outline,c.id,body,c.w,c.h);
  const transform = `translate(${t.x*doc.width} ${t.y*doc.height}) rotate(${t.rotation}) scale(${t.scaleX} ${t.scaleY}) translate(${-c.w/2} ${-c.h/2})`;
  return `<g data-layer-id="${xml(layer.id)}" data-layer-kind="${layer.kind}" data-eu-role="${layer.euRole}" data-locked="${layer.locked}" style="mix-blend-mode:${layer.blendMode};opacity:${layer.opacity}" transform="${transform}" data-parallax-depth="${layer.parallaxDepth??0}"${layer.visible?'':' display="none"'}>
    <title>${xml(layer.name)}</title>${body}</g>`;
}
