import type {Channel} from '@kaiwu/graphic-engine/constraints';

export const templates = {
  industrial: {label:'工业新品', title:'精密传动\n新品发布', align:'left', focus:[.5,.5]},
  exhibition: {label:'品牌展陈', title:'空间与光\n品牌展厅', align:'right', focus:[.48,.5]},
  social: {label:'社交活动', title:'周末见面会\n城市漫游', align:'center', focus:[.52,.5]},
} as const;
export type TemplateId = keyof typeof templates;

export const channels = [
  ['wide',1920,1080,'px'], ['square',1080,1080,'px'], ['story',1080,1920,'px'],
  ['feed',1080,1350,'px'], ['cover',1200,630,'px'], ['a4',210,297,'mm'], ['a3',297,420,'mm'],
] as const;

export function channelLayout([,width,height,unit]:typeof channels[number], id:TemplateId,
  clearance:number, minimum:number):Channel {
  const edge=Math.min(width,height);
  const margin=Math.ceil(edge*clearance);
  const bleed=unit==='mm'?3:0;
  return {width,height,unit,dpi:unit==='mm'?300:96,mode:width>height?'columns':'stack',
    gap:Math.ceil(edge*.04),focus:[...templates[id].focus],
    safe:[margin+Math.ceil(edge*.1),margin,margin,margin],bleed:[bleed,bleed,bleed,bleed],
    minImage:[width*.3,height*.27],minSize:edge*minimum,preferredSize:edge*.14};
}