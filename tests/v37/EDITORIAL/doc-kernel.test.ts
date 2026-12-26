import { describe, expect, it } from 'vitest';
import {
  DOC_BLEND_MODES, DOC_LAYER_KINDS, DOC_V2_DIMENSIONS, auditEditorialDocAlpha, auditEditorialDocV2,
  createEditorialDocV2, createEditorialSpec, fromEditorialSpecV1, getRegisteredPacks, listEditorialPacks,
  registerEditorialPack, renderEditorialDocHtml, renderEditorialDocSvg, toEditorialSpecV1,
  type EditorialLayerDocV2, type EditorialLayerNodeV2, type LayerKind,
} from '../../../packages/graphic-engine/src/editorial.js';
import { encodePng } from '../../../packages/graphic-engine/src/composite/png.js';

const inline = (svg: string) => 'data:image/svg+xml;base64,' + btoa(svg);
const shell = inline('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>');

function layer(kind: LayerKind, props: EditorialLayerNodeV2['props'] = {}): EditorialLayerNodeV2 {
  const locked = kind==='subject-image';
  return { id:'test_'+kind, kind, name:'图层 '+kind, locked, visible:true, opacity:1, blendMode:'normal',
    euRole:locked?'midSubject':'fgAccent', props:{ assetKey:'shell',seed:19,text:'潮起 & 潮落', ...props },
    transform:{ x:.5,y:.5,width:1,height:1,scaleX:1,scaleY:1,rotation:0 } };
}

function doc(...layers: EditorialLayerNodeV2[]): EditorialLayerDocV2 {
  return { schemaVersion:'3.7.2', docId:'doc', templateId:'custom-style-created', family:'ark',
    title:'潮 & 月', aspect:'3:4', ...DOC_V2_DIMENSIONS['3:4'], polarity:'dark',
    palette:createEditorialSpec('ark-chronos').palette, assets:{ shell }, layers };
}

function body(kind: LayerKind, props: EditorialLayerNodeV2['props'] = {}) {
  return renderEditorialDocSvg(doc(layer(kind,props))).split('</metadata>')[1]!;
}

describe('document kernel', () => {
  it('renders all 24 primitives in paint order without mutating the document', () => {
    expect(DOC_V2_DIMENSIONS['21:9']).toEqual({ width:1680,height:720 });
    expect(Object.keys(DOC_V2_DIMENSIONS)).toHaveLength(5);
    const d = doc(...DOC_LAYER_KINDS.map(k=>layer(k)));
    const before = structuredClone(d);
    expect(auditEditorialDocV2(d)).toMatchObject({ ok:true, externalUrlCount:0, visibleLayerCount:24,
      lockedLayerIds:['test_subject-image'] });
    const svg = renderEditorialDocSvg(d);
    expect([...svg.matchAll(/data-layer-kind="([^"]+)"/g)].map(m=>m[1])).toEqual(DOC_LAYER_KINDS);
    expect(svg).not.toMatch(/NaN|Infinity|undefined|https?:\/\//i);
    expect(svg).toEqual(renderEditorialDocSvg(d));
    expect(d).toEqual(before);
    expect(body('pop-rays',{seed:3})).not.toEqual(body('pop-rays',{seed:4}));
    expect(body('win95-cascade',{count:3,title:'Error',message:'Retry?'}).match(/Retry\?/g)).toHaveLength(3);
  });

  it('uses real blend groups, local path references, clipping and alpha dilation', () => {
    const dial = layer('astrolabe-dial',{variant:'pocket-watch'});
    const subject = layer('subject-image');
    subject.outline = { enabled:true, color:'#0B28FF', offsetX:-6, offsetY:5, strokeWidth:5, glowBlur:2 };
    const ring = layer('path-ring-text');
    dial.blendMode = 'difference';
    const svg = renderEditorialDocSvg(doc(dial,subject,ring,{...ring,id:'环.2'},layer('clipped-text-silhouette')));
    expect(svg).toContain('data-eu-role="fgAccent" data-locked="false" style="mix-blend-mode:difference;opacity:1"');
    expect(svg).toContain('XII');
    expect(svg).toContain('cy="-547"');
    expect(svg).toMatch(/<clipPath id="sil_[^>]+><path/);
    expect(svg).toMatch(/clip-path="url\(#sil_[^)]+\)"><use href="#poem_/);
    expect(svg).toContain('潮起 &amp; 潮落');
    expect(svg).toContain('<feMorphology in="SourceAlpha" operator="dilate" radius="5"');
    expect(svg).toContain('<feFlood flood-color="#0B28FF"');
    expect(svg).toContain('<feComposite in="tint" in2="offset" operator="in"');
    const refs = [...svg.matchAll(/<textPath href="#(ringPath_[^"]+)"/g)].map(m=>m[1]);
    expect(new Set(refs).size).toBe(4);
    refs.forEach(id=>expect(svg).toContain(`<path id="${id}"`));
    for (const blendMode of DOC_BLEND_MODES)
      expect(renderEditorialDocSvg(doc({...dial,blendMode}))).toContain('mix-blend-mode:'+blendMode);
  });

  it('updates geometry, stacking and visibility in painted groups', () => {
    const a = layer('text-block'), b = layer('grid-mesh');
    const d = doc(a,b);
    const paint = () => renderEditorialDocSvg(d).split('</metadata>')[1]!;
    const before = paint();
    a.transform.x = .25;
    expect(paint()).toContain('translate(225 600)');
    expect(paint()).not.toBe(before);
    a.visible = false;
    expect(paint()).toContain('display="none"');
    d.layers.reverse();
    expect(paint().indexOf(b.id)).toBeLessThan(paint().indexOf(a.id));
    b.visible = false;
    expect(auditEditorialDocV2(d).issues[0]?.code).toBe('NO_VISIBLE_LAYER');
  });

  it('separates explicit unlock and decoded opaque-box warnings from fatal errors', async () => {
    const d = doc({...layer('subject-image'),locked:false});
    const png = async (alpha:number) => {
      const data = new Uint8Array(8*8*4).fill(alpha);
      const blob = await encodePng({width:8,height:8,data});
      return 'data:image/png;base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64');
    };
    d.assets.shell = await png(255);
    const report = await auditEditorialDocAlpha(d);
    expect(report.ok).toBe(true);
    expect(report.warnings.map(w=>w.code)).toEqual(['SUBJECT_UNLOCKED','OPAQUE_SUBJECT_BOX']);
    d.assets.shell = await png(0);
    expect((await auditEditorialDocAlpha(d)).warnings.map(w=>w.code)).toEqual(['SUBJECT_UNLOCKED']);
  });

  it('rejects untrusted data even on hidden and unused layers/assets', () => {
    const a = layer('accent-plate');
    const bad: EditorialLayerDocV2[] = [
      doc(a,a), doc({...a,opacity:-1}), doc({...a,blendMode:'bogus' as never}),
      ...[{x:1.51},{y:NaN},{width:0},{height:Infinity},{rotation:361},{scaleX:.01},{scaleY:5}]
        .map(o=>doc({...a,transform:{...a.transform,...o}})),
      doc(layer('text-block',{onclick:'alert(1)'})), doc(layer('text-block',{text:'<script>alert(1)</script>'})),
      doc(a,{...layer('text-block',{rows:['https://external.invalid/']}),visible:false}),
      {...doc(a),assets:{unused:'//example.org/x'}},
      {...doc(a),assets:{unused:inline('<svg><image href="https://external.invalid"/></svg>')}},
      {...doc(a),assets:{unused:'data:image/svg+xml,'+encodeURIComponent('<svg onload="alert(1)"/>')}},
    ];
    for (const d of bad) {
      expect(auditEditorialDocV2(d).ok).toBe(false);
      expect(()=>renderEditorialDocHtml(d)).toThrow(RangeError);
      expect(()=>renderEditorialDocSvg(d)).toThrow(RangeError);
    }
  });

  it('escapes XML and provides offline controls and a data-only Live2D hook', () => {
    const d = doc(layer('live2d-character'));
    d.title = '风 < 山 & "云"';
    d.live2d = { rigId:'demo',fps:60,durationSec:7.125,loop:true,mouseTracking:true,mode:'procedural-layered',
      expressionPreset:'gentle-breathe',springDamping:14,springStiffness:140,tracks:[],
      partBindings:{headLayerId:d.layers[0]!.id} };
    const html = renderEditorialDocHtml(d,{live2dAutoplay:false});
    expect(html).toContain('风 &lt; 山 &amp; &quot;云&quot;');
    expect(html).toContain('id="live2d-rig" data-autoplay="false"');
    expect(html).toContain('editorial:live2d-ready');
    expect(html).toContain('canvas.toBlob');
    expect(html).not.toMatch(/https?:\/\/|<script src=/);
    expect(renderEditorialDocHtml(d,{interactive:false})).not.toContain('<nav');
  });

  it('registers factories atomically and isolates metadata and overrides', () => {
    const id = 'ark-chronos';
    const entry = { meta:{id,family:'ark',title:'时序'} as const,
      create:(overrides?:Partial<EditorialLayerDocV2>):EditorialLayerDocV2=>({...doc(layer('astrolabe-dial')),templateId:id,...overrides}) };
    const before = getRegisteredPacks();
    expect(()=>registerEditorialPack([entry,entry])).toThrow('DUPLICATE_PACK');
    expect(getRegisteredPacks()).toEqual(before);
    if (!before.some(e=>e.meta.id===id)) registerEditorialPack([entry]);
    const original = listEditorialPacks();
    listEditorialPacks()[0]!.title = 'mutated';
    expect(listEditorialPacks()).toEqual(original);
    expect(createEditorialDocV2(id,{title:'changed'}).title).toBe('changed');
    expect(()=>createEditorialDocV2('unknown' as never)).toThrow('UNREGISTERED_PACK');
  });

  it('preserves original v1 settings across conversion and maps edited copy back', () => {
    for (const id of ['ark-chronos','kinetic-collage','anime-duality'] as const) {
      const spec = createEditorialSpec(id);
      const migrated = fromEditorialSpecV1(spec,{primaryDataUri:shell});
      expect(toEditorialSpecV1(migrated)).toEqual(spec);
      migrated.layers.find(l=>l.kind==='text-block')!.props.text = '新标题';
      expect(toEditorialSpecV1(migrated).copy.primaryTitle).toBe('新标题');
    }
  });
});

describe('Ark composition parameters', () => {
  it('clips the supplied asset at a normalized crop point and zoom', () => {
    const crop = body('accent-plate',{variant:'crop',cropX:.25,cropY:.5,zoom:3});
    expect(crop).toContain('<clipPath id="crop_');
    expect(crop).toContain('translate(-450 -1200)');
    expect(crop).toContain(`<image href="${shell}" width="3600" height="3600"`);
    expect(body('accent-plate',{frame:true})).toContain('x="-22.5"');
    const map = body('accent-plate',{variant:'star-map',grid:true,moon:true});
    expect(map).toContain('<linearGradient');
    expect(map).toContain('<pattern');
    expect(map).toContain('r="162"');
  });

  it('uses independent lines, titles, signatures, rules and escaped captions', () => {
    const captions = {text:'鸦守孤',subtitle:'CROW\nSPIRE',caption:'暮色 & 风',captionColor:'#ffeedd'};
    const spire = body('text-block',{variant:'spire',...captions});
    expect(spire).toMatch(/x="0"[^>]+text-anchor="start"[^>]+>鸦守孤/);
    expect(spire).toMatch(/x="900"[^>]+text-anchor="end"[^>]+>CROW/);
    expect(spire).toContain('fill="#ffeedd">暮色 &amp; 风');
    const stamp = body('text-block',{variant:'stamp',...captions});
    expect(stamp).toMatch(/text-anchor="end"[^>]+>鸦守孤/);
    expect(stamp).toContain('暮色 &amp; 风');
    expect(body('text-block',{rule:true})).toContain('stroke-width=".8"');
    const tag = body('vertical-calligraphy',{...captions,captionBackground:'#000000'});
    expect(tag).toContain('fill="#000000"');
    expect(tag).toContain('暮色 &amp; 风');
    expect(tag).toContain('x="-432"');
  });

  it('renders specified plane edges, spires, dry ink, crosses and placed flowers', () => {
    expect(body('split-plane',{left:.69,right:.39})).toContain('M0 828L900 468');
    expect(body('split-plane',{variant:'horizontal',texture:'spire'})).toContain('clip-path="url(#wall_');
    expect(body('mountain-silhouette',{variant:'ink'})).toContain('<ellipse');
    expect(body('orbit-stars',{variant:'cross'})).toContain('M-4 -50H4');
    expect(body('particle-flock',{shape:'flower',positions:['0.09,0.16']})).toContain('translate(81 192)');
  });
});
