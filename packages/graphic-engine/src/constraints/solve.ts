import type { Box, GraphicProject } from '../scene.js';
import { layoutTypography } from '../typography/layout.js';
import type { openTypography } from '../typography/project.js';

type Board = GraphicProject['project']['boards'][number];
type Mode = 'columns' | 'stack';
export type Channel = Pick<Board,'width'|'height'|'unit'|'dpi'|'safe'|'bleed'> & {
  mode: Mode | 'auto';
  /** Frame dimensions, gap and type sizes are in target board units. */
  minImage: [number,number];
  gap: number;
  minSize: number;
  preferredSize: number;
  /** Normalized point in the original asset, constrained to the approved crop. */
  focus: [number,number];
};
export type Fixed = {id:string; box:Box};

export function frames(c:Channel) {
  const valid=(v:readonly number[])=>Array.isArray(v) && Array.from(v).every(x=>Number.isFinite(x) && x>=0);
  if (!valid(c.safe) || !valid(c.bleed) || c.safe.length!==4 || c.bleed.length!==4 ||
      !valid(c.focus) || c.focus.length!==2 || c.focus.some(x=>x>1) ||
      !valid(c.minImage) || c.minImage.length!==2 || c.minImage.some(x=>x<=0) ||
      !valid([c.minSize,c.preferredSize,c.gap,c.width,c.height,c.dpi]) ||
      c.minSize<.1 || c.preferredSize<c.minSize || c.preferredSize>4096 ||
      c.width<=0 || c.height<=0 || Math.max(c.width,c.height)>1e6 || c.dpi<=0 ||
      !['auto','columns','stack'].includes(c.mode) || !['px','mm'].includes(c.unit))
    throw Error('INVALID_CHANNEL');
  const [t,r,b,l]=c.safe, [top,right,bottom,left]=c.bleed;
  const safe={x:l,y:t,width:c.width-l-r,height:c.height-t-b};
  const bleed={x:-left,y:-top,width:c.width+left+right,height:c.height+top+bottom};
  if (![safe.width,safe.height,bleed.width,bleed.height].every(Number.isFinite)) throw Error('INVALID_CHANNEL');
  return {safe,bleed};
}

export function inside(a:Box,b:Box) {
  return a.x>=b.x && a.y>=b.y && a.x+a.width<=b.x+b.width && a.y+a.height<=b.y+b.height;
}

// Keep fixed marks in place. Each obstacle leaves up to four maximal usable strips.
function remaining(safe:Box,fixed:Fixed[],gap:number) {
  let spaces=[safe];
  for (const {box:f} of fixed) {
    const next:Box[]=[];
    for (const s of spaces) {
      const end=s.x+s.width, bottom=s.y+s.height;
      const x=f.x+f.width+gap,y=f.y+f.height+gap;
      if (x<=s.x || y<=s.y || f.x-gap>=end || f.y-gap>=bottom) next.push(s);
      else {
        if (x<end) next.push({...s,x,width:end-x});
        if (y<bottom) next.push({...s,y,height:bottom-y});
        if (f.x-gap>s.x) next.push({...s,width:f.x-gap-s.x});
        if (f.y-gap>s.y) next.push({...s,height:f.y-gap-s.y});
      }
    }
    spaces=next.filter((a,i)=>!next.some((b,j)=>i!==j && inside(a,b) && (j<i || !inside(b,a))));
    if (spaces.length>64) throw Error('CAPABILITY_GAP');
  }
  return spaces.sort((a,b)=>b.width*b.height-a.width*a.height);
}

export function solve(c:Channel,safe:Box,fixed:Fixed[],title:ReturnType<typeof openTypography>) {
  const {layout,font}=title;
  const source=layout.text.source;
  const modes:Mode[]=c.mode==='auto' ? (safe.width>safe.height ? ['columns','stack'] : ['stack','columns']) : [c.mode];
  const [minW,minH]=c.minImage;
  const attempts:Array<{mode:Mode; title:Box; size:number; issues:string[]}>=[];
  const spaces=remaining(safe,fixed,c.gap);
  for (const mode of modes) for (const area of spaces) {
    if (area.width<minW || area.height<minH) continue;
    const columns=mode==='columns';
    const available=(columns?area.width:area.height)-c.gap;
    const minimum=columns?minW:minH;
    // Prefer balanced frames, then give the headline all space above the image minimum.
    for (const span of new Set([Math.max(available/2,minimum),minimum])) {
      if (available-span<.1) continue;
      const image=columns?{...area,width:span}:{...area,height:span};
      const box=columns?{...area,x:area.x+span+c.gap,width:available-span}
        :{...area,y:area.y+span+c.gap,height:available-span};
      function measure(size:number) {
        const ratio=size/source.size;
        const text={...source,width:box.width,height:box.height,size,
          lineHeight:source.lineHeight*ratio,tracking:source.tracking*ratio};
        return layoutTypography(text,font,layout.options);
      }
      let best=measure(c.preferredSize);
      if (best.issues.length) {
        best=measure(c.minSize);
        if (best.issues.length) {
          attempts.push({mode,title:box,size:c.minSize,issues:[...new Set(best.issues.map(i=>i.code))]});
          continue;
        }
        // Only accept measured fits. A failed larger size never replaces the known good one.
        let low=c.minSize, high=c.preferredSize;
        for (let i=0;i<12 && high-low>.001;i++) {
          const mid=(low+high)/2;
          const trial=measure(mid);
          if (trial.issues.length) high=mid;
          else { low=mid; best=trial; }
        }
      }
      return {ok:true as const,mode,image,title:box,source:best.text.source,rows:best.rows.length};
    }
  }
  return {ok:false as const,attempts};
}
