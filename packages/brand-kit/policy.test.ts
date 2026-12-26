import { expect, test } from 'vitest';
import { saveBrand, resolveBrand, readBrands, type BrandContext, type BrandInput } from './src/policy';

const now = Date.parse('2026-01-01T00:00:00Z');
const asset = { id:'mark', sha256:'a'.repeat(64), bytes:120, mime:'image/png',
  sourceRef:'origin', licenseRef:'logo-use', scope:['design'], retentionUntil:'2028-01-01T00:00:00Z' };
const context: BrandContext = {
  projectId:'p1', revision:4, canWrite:true, authorize:()=>true, permits:()=>true,
  logos:[{projectId:'p1', baseRev:3, asset, width:120, height:60}]
};
const kit: BrandInput = {id:'mist', name:'雾屿工坊', logoId:'mark', logoHash:asset.sha256,
  minWidthPx:64, clearSpacePx:12, primary:'#226655', font:'虚构黑体',
  licenseRef:'kit-use', usage:'内部设计', expiresAt:'2027-01-01T00:00:00Z'};
const first = () => saveBrand(context, undefined, kit, 0, now);
test('品牌分库、历史版本与项目隔离', () => {
  const second = saveBrand(context, first(), {...kit,id:'tide',name:'潮汐织造',primary:'#ab3100'}, 0, now);
  const raw = saveBrand(context, second, {...kit,minWidthPx:72}, 1, now);
  expect(readBrands(context,raw).map(b=>b.name)).toEqual(['雾屿工坊','潮汐织造','雾屿工坊']);
  expect(resolveBrand(context,raw,'mist',1,now).minWidthPx).toBe(64);
  expect(resolveBrand(context,raw,'mist',2,now).minWidthPx).toBe(72);
  expect(resolveBrand(context,raw,'tide',1,now).primary).toBe('#ab3100');
  expect(()=>readBrands({...context,projectId:'p2'},raw)).toThrow();
  expect(()=>saveBrand({...context,projectId:'p2'},undefined,kit,0,now)).toThrow();
});
test('授权撤回、只读和未授权用途不能越权', () => {
  const raw = first();
  for (const ref of ['origin','logo-use','kit-use','design']) {
    const denied: BrandContext = {...context,authorize:(_,r)=>r!==ref};
    expect(()=>resolveBrand(denied,raw,kit.id,1,now)).toThrow('DENIED');
    expect(()=>saveBrand(denied,raw,kit,1,now)).toThrow('DENIED');
  }
  expect(()=>saveBrand({...context,canWrite:false},raw,kit,1,now)).toThrow('DENIED');
  expect(()=>resolveBrand({...context,permits:()=>false},raw,kit.id,1,now)).toThrow('DENIED');
  expect(()=>saveBrand({...context,permits:b=>b.usage==='内部设计'},raw,
    {...kit,usage:'外发'},1,now)).toThrow('DENIED');
});

test('许可和标志分别在截止时失效，仍可查历史', () => {
  const raw = first();
  expect(()=>resolveBrand(context,raw,kit.id,1,Date.parse(kit.expiresAt))).toThrow('LICENSE_EXPIRED');
  const later = saveBrand(context,raw,{...kit,expiresAt:'2029-01-01T00:00:00Z'},1,now);
  expect(()=>resolveBrand(context,later,kit.id,2,Date.parse(asset.retentionUntil))).toThrow('LOGO_EXPIRED');
  expect(readBrands(context,later)).toHaveLength(2);
});

test('冲突、摘要变化、撤回素材与损坏库均不能静默覆盖', () => {
  const raw = first();
  expect(()=>saveBrand(context,raw,kit,0,now)).toThrow('STALE_BASE');
  for (const bad of [raw.slice(0,-1),raw.replace(kit.primary,'#000000'),null,'']) {
    expect(()=>saveBrand(context,bad,kit,1,now)).toThrow('DAMAGED_LIBRARY');
  }
  for (const logos of [[],[...context.logos,...context.logos],
    [{...context.logos[0]!,asset:{...asset,sha256:'b'.repeat(64)}}],
    [{...context.logos[0]!,asset:{...asset,licenseRef:'other'}}]]) {
    expect(()=>resolveBrand({...context,logos},raw,kit.id,1,now)).toThrow('LOGO_CHANGED');
  }
  expect(resolveBrand(context,raw,kit.id,1,now).primary).toBe(kit.primary);
});

test('无效尺寸、颜色、字体、日期和许可均拒绝', () => {
  for (const patch of [{minWidthPx:NaN},{clearSpacePx:-1},{primary:'red'},{font:' '},
    {expiresAt:'2027-02-30T00:00:00Z'},{licenseRef:'../bad'},{unknown:true}]) {
    expect(()=>saveBrand(context,undefined,{...kit,...patch},0,now)).toThrow();
  }
});
