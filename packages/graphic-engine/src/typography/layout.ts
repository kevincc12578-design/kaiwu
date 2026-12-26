import { layoutText, type TextFont, type TextGlyph, type TextIssue, type TextSource } from '../text.js';
import { defaultEffects, validateEffects, type Effects } from '../effects.js';

export interface Typography {
  mode:'horizontal'|'strict'|'vertical'|'path';
  // Cubic start, two handles and end, in fractions of the text frame.
  curve:[number,number,number,number,number,number,number,number];
  effects:Effects;
}
export function defaultTypography():Typography {
  return {mode:'strict',curve:[.05,.66,.32,.12,.68,.12,.95,.66],effects:defaultEffects()};
}

export interface Placement extends TextGlyph { y:number; angle:number }
export interface Row {start:number; end:number; glyphs:Placement[]}
const opening=/^[（〔［｛《〈「『【〖“‘(\[{]$/u;
const closing=/^[，。、！？：；％…）〕］｝》〉」』】〗”’.,!?:;%)\]}]$/u;
const word=/^[A-Za-z0-9_.+%/-]$/;
const round=(x:number)=>Math.round(x*1e6)/1e6;
const point=(x:number,y:number)=>({x,y});

function arc(s:TextSource,c:Typography['curve']) {
  const points=[point(c[0]*s.width,c[1]*s.height)];
  const lengths=[0];
  let length=0;
  for (let i=1;i<=512;i++) {
    const t=i/512,u=1-t;
    const coord=(j:number)=>u**3*c[j]!+3*u*u*t*c[j+2]!+3*u*t*t*c[j+4]!+t**3*c[j+6]!;
    const p=point(s.width*coord(0),s.height*coord(1)), q=points[i-1]!;
    length+=Math.hypot(p.x-q.x,p.y-q.y);
    lengths.push(length);
    points.push(p);
  }
  if (length<.01) throw Error('INVALID_CURVE');
  function sample(distance:number) {
    let lo=0,hi=points.length-1;
    while (hi-lo>1) {
      const mid=(lo+hi)>>1;
      if (lengths[mid]!<distance) lo=mid;
      else hi=mid;
    }
    const p=points[lo]!,q=points[hi]!,dx=q.x-p.x,dy=q.y-p.y;
    const f=(distance-lengths[lo]!)/(lengths[hi]!-lengths[lo]! || 1);
    return {x:p.x+dx*f,y:p.y+dy*f,angle:Math.atan2(dy,dx)};
  }
  return {length,sample};
}

export function layoutTypography(s:TextSource,font:TextFont,options:Typography) {
  const text=layoutText(s,font);
  if (!options || Object.keys(options).sort().join()!=='curve,effects,mode' ||
      !['horizontal','strict','vertical','path'].includes(options.mode) ||
      !Array.isArray(options.curve) || options.curve.length!==8 ||
      !Array.from(options.curve).every(n=>Number.isFinite(n) && n>=0 && n<=1))
    throw Error('INVALID_TYPOGRAPHY');
  validateEffects(options.effects);
  const rows:Row[]=[];
  const issues:(TextIssue|{code:'PATH_NEWLINE';start:number;end:number})[]=text.issues.filter(i=>i.code==='MISSING_GLYPH' || i.code==='UNSUPPORTED_CLUSTER');
  const result={text,options:structuredClone(options),rows,issues};
  if (options.mode==='horizontal') {
    result.issues=text.issues;
    result.rows=text.lines.map(l=>({start:l.start,end:l.end,
      glyphs:l.glyphs.map(g=>({...g,y:l.baseline,angle:0}))}));
    return result;
  }

  const vertical=options.mode==='vertical';
  const path=options.mode==='path' ? arc(s,options.curve) : undefined;
  const limit=path?.length ?? (vertical?s.height:s.width);
  const scale=s.size/font.units;
  const shift=(font.ascent+font.descent)*scale/2;
  const char=(g:TextGlyph)=>s.text.slice(g.start,g.end).normalize('NFC');
  const span=(g:TextGlyph)=>vertical?s.size:g.advance;
  const glyphs=text.lines.flatMap(l=>l.glyphs);
  const badBreak=(i:number)=>opening.test(char(glyphs[i-1]!)) || closing.test(char(glyphs[i]!));

  function emit(first:number,last:number,start:number) {
    const part=glyphs.slice(first,last);
    const end=part.at(-1)?.end ?? start;
    const used=part.reduce((x,g,i)=>x+span(g)+(i?s.tracking:0),0);
    let pos=(limit-used)*(s.align==='left'?0:s.align==='center'?.5:1);
    const line=(rows.length+.5)*s.lineHeight;
    let clipped=used>limit || (!path && (rows.length+1)*s.lineHeight>(vertical?s.width:s.height));
    if (part.length && (closing.test(char(part[0]!)) || opening.test(char(part.at(-1)!))))
      issues.push({code:'PUNCTUATION',start,end});
    const placed:Placement[]=[];
    for (const g of part) {
      const value=char(g);
      let x=pos,y=line+shift,angle=0;
      if (vertical) {
        const rotate=/^[\x21-\x7e（）〔〕《》「」『』【】…—]$/u.test(value);
        const dot=/^[、，。]$/.test(value);
        angle=rotate?Math.PI/2:0;
        x=s.width-line-(rotate?shift:g.advance/2)+(dot?s.size*.5:0);
        y=pos+s.size/2+(rotate?-g.advance/2:shift)-(dot?s.size*.5:0);
      } else if (path) {
        const p=path.sample(pos+g.advance/2);
        angle=p.angle;
        x=p.x-Math.cos(angle)*g.advance/2;
        y=p.y-Math.sin(angle)*g.advance/2;
      }
      const ink=g.id && font.glyph(value.codePointAt(0)!).ink;
      if (ink) {
        for (const a of [ink[0],ink[2]]) for (const b of [ink[1],ink[3]]) {
          const px=x+scale*(a*Math.cos(angle)+b*Math.sin(angle));
          const py=y+scale*(a*Math.sin(angle)-b*Math.cos(angle));
          if (px<0 || px>s.width || py<0 || py>s.height) clipped=true;
        }
      }
      placed.push({...g,x:round(x),y:round(y),angle:round(angle)});
      pos+=span(g)+s.tracking;
    }
    if (clipped) issues.push({code:'CLIPPED',start,end});
    rows.push({start,end,glyphs:placed});
  }

  // C03 supplies grapheme offsets and advances. Only hard breaks survive reflow.
  function paragraph(first:number,stop:number,start:number) {
    if (path || first===stop) {
      if (path && rows.length) issues.push({code:'PATH_NEWLINE',start,end:start});
      emit(first,stop,start);
      return;
    }
    while (first<stop) {
      let i=first,used=0,preferred=first,legal=first;
      for (;i<stop;i++) {
        const next=used+span(glyphs[i]!)+(i===first?0:s.tracking);
        if (i>first && next>limit) break;
        used=next;
        if (i+1<stop && !badBreak(i+1)) {
          legal=i+1;
          if (!(word.test(char(glyphs[i]!)) && word.test(char(glyphs[i+1]!)))) preferred=legal;
        }
      }
      const last=i===stop?i:preferred>first?preferred:legal>first?legal:i;
      if (last<stop && word.test(char(glyphs[last-1]!)) && word.test(char(glyphs[last]!)))
        issues.push({code:'WORD_SPLIT',start:glyphs[last-1]!.start,end:glyphs[last]!.end});
      emit(first,last,glyphs[first]!.start);
      first=last;
    }
  }
  let first=0,start=0;
  for (const match of s.text.matchAll(/\r\n|[\r\n]/g)) {
    let stop=first;
    while (stop<glyphs.length && glyphs[stop]!.start<match.index!) stop++;
    paragraph(first,stop,start);
    first=stop;
    start=match.index!+match[0].length;
  }
  paragraph(first,glyphs.length,start);
  return result;
}
export type Layout=ReturnType<typeof layoutTypography>;
