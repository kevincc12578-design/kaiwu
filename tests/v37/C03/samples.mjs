import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {readTextFont} from '../../../packages/graphic-engine/src/text.ts';

export const samples = ['simhei.ttf','arial.ttf'].map((file,i)=>{
  const path = join(process.env.WINDIR,'Fonts',file);
  const bytes = readFileSync(path);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const label = i ? 'Arial' : '黑体';
  const license = 'local-test-only';
  return {path,hash,label,license,bytes,font:readTextFont(bytes,label,license,hash)};
});
export const initial = {
  text:'精密传动（系列一）\nKW-2026 / 120 mm', fontHash:samples[0].hash,
  size:36, tracking:1, lineHeight:52, width:496, height:320, align:'left', color:'#172338'
};
export const title = '开物智造（精密传动系列）新品发布会\nKW-2026-12345678901234567890-A / 120 mm，第二版。';
