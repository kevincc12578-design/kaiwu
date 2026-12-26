import {describe,expect,it} from 'vitest';
import {inflateSync} from 'node:zlib';
import {
  assertHeadRigProject,buildStandaloneHeadRigHtml,createHeadRigPreset,evaluateHeadRigGeometry,
  exportHeadRigForCppEngine,HEADRIG_EXPRESSION_PRESETS as expressions,regenerateHeadRigProject,
  type HeadRigParamState,type HeadRigPrimitive,
} from '../../../packages/live2d-runtime/src/index.js';

const project = createHeadRigPreset();
const mesh = (p: Partial<HeadRigParamState>) => evaluateHeadRigGeometry(project,{...expressions.neutral,...p});
const find = (m: HeadRigPrimitive[],id: string) => m.find(g => g.id===id)!;
const width = (g: HeadRigPrimitive) => {
  const xs = g.points.map(([x]) => x);
  return Math.max(...xs)-Math.min(...xs);
};
describe('HeadRig Keyform2D',() => {
  it('reverses ear visibility, shades only the inner profile and mirrors all 32 jaw nodes',() => {
    const a = mesh({angleX:-1}), b = mesh({angleX:1});
    // Both ears stay behind the face. Occlusion reverses geometrically.
    for (const [m,near,far] of [[a,'R','L'],[b,'L','R']] as const) {
      const edge=(id:string)=>Math.max(...find(m,id).points.map(([x])=>x*(near==='R'?1:-1)));
      expect(find(m,'ear'+near).zOrder).toBeLessThan(find(m,'face').zOrder);
      expect(find(m,'ear'+far).zOrder).toBeLessThan(find(m,'face').zOrder);
      expect(edge('ear'+near)).toBeGreaterThan(edge('face'));
    }
    for (const view of [a,b]) {
      expect(view.some(g=>g.id==='headBackRim')).toBe(false);
      expect(find(view,'profileShade')).toMatchObject({clipMaskId:'face',fade:'inside',color:project.recipe.skinShadowHex});
    }
    expect(find(b,'face').points).toHaveLength(32);
    find(a,'face').points.forEach(([x,y],i) => {
      const q = find(b,'face').points[(48-i)%32]!;
      expect(Math.hypot(q[0]+x,q[1]-y)).toBeLessThan(.001);
    });
  });
  it.each(['L','R'])('closes only the %s eye with a zero-area strip',side => {
    const base = mesh({}), wink = mesh({['eye'+side+'Open']:0,['eye'+side+'Smile']:1});
    const other = side==='L'?'R':'L';
    expect(wink.filter(g => g.id.endsWith(other))).toEqual(base.filter(g => g.id.endsWith(other)));
    const sclera = find(wink,'sclera'+side);
    expect(sclera.writesMaskId).toBe('eye'+side);
    expect(find(wink,'iris'+side).clipMaskId).toBe(sclera.writesMaskId);
    for (let i=0;i<sclera.points.length;i+=2) expect(sclera.points[i]).toEqual(sclera.points[i+1]);
  });
  it('separates five continuous mouth forms, every tooth and tongue requires the cavity',() => {
    const poses = [expressions.neutral,expressions['pout-angry'],expressions['surprised-o'],
      expressions['happy-fang'],expressions['smug-skew']];
    const frames = poses.map(mesh);
    expect(new Set(frames.map(m => JSON.stringify(find(m,'lip').points))).size).toBe(5);
    expect(frames[0]!.some(g => g.id==='mouth' || g.clipMaskId==='mouth')).toBe(false);
    for (const frame of [frames[2]!,frames[3]!]) {
      expect(find(frame,'mouth').writesMaskId).toBe('mouth');
      for (const id of ['teeth','fang-1','fang1','tongue']) expect(find(frame,id).clipMaskId).toBe('mouth');
    }
  });
  it('keeps open and skewed lips inside a lowered, pointed chin at full yaw',() => {
    const pointed = regenerateHeadRigProject(91,{chinSharpness:1});
    for (const angleX of [-1,0,1]) for (const mouthSkew of [-1,1]) for (const mouthForm of [-1,1]) {
      const m = evaluateHeadRigGeometry(pointed,{...expressions.neutral,angleY:-1,angleX,mouthSkew,mouthForm,mouthOpen:1});
      const face = find(m,'face').points;
      const lips = [...find(m,'lip').points,...find(m,'lowerLip').points];
      expect(lips.every(([x,y]) => face.every(([a,b],i) => {
        const [c,d] = face[(i+1)%face.length]!;
        return (x-a)*(d-b) <= (y-b)*(c-a);
      }))).toBe(true);
      expect(find(m,'blushL').clipMaskId).toBe('face');
    }
  });
  it('generates finite, depth-sorted geometry across extreme poses and recipes',() => {
    for (let i=0;i<40;i++) {
      const p = regenerateHeadRigProject(i,{eyeScale:i%2?1.25:.8,chinSharpness:i%2});
      const m = evaluateHeadRigGeometry(p,{...expressions['happy-fang'],angleX:i%2?1:-1,
        angleY:i%3?1:-1,angleZ:i%5?1:-1,mouthSkew:i%7?1:-1});
      expect(m.every((g,j) => (!j || g.zOrder>=m[j-1]!.zOrder) &&
        g.points.every(([x,y]) => Number.isFinite(x+y)))).toBe(true);
      for (const g of m) if (g.clipMaskId)
        expect(m.some(w => w.writesMaskId===g.clipMaskId && w.zOrder<g.zOrder)).toBe(true);
    }
  });
});

describe('HeadRig offline factory',() => {
  it('keeps the warm skin hue of procedural recipes across seeds', () => {
    for (let i=0;i<64;i++) {
      const { skinBaseHex, skinShadowHex } = regenerateHeadRigProject(i).recipe;
      for (const hex of [skinBaseHex,skinShadowHex]) {
        const rgb = parseInt(hex.slice(1),16);
        expect(rgb >> 16).toBeGreaterThan((rgb >> 8) & 255);
        expect((rgb >> 8) & 255).toBeGreaterThan(rgb & 255);
      }
    }
  });
  it('replays seeds, varies the actual palette and supports overrides',() => {
    const a = regenerateHeadRigProject(17), b = regenerateHeadRigProject(18);
    expect(regenerateHeadRigProject(17)).toEqual(a);
    expect(a.recipe.irisPrimaryHex).not.toBe(b.recipe.irisPrimaryHex);
    expect(a.recipe.hairHex).not.toBe(b.recipe.hairHex);
    const replacement = {hairStyle:'bald',fangsEnabled:false,pupilStyle:'cat',skinBaseHex:'#FADED0'} as const;
    expect(regenerateHeadRigProject(18,replacement).recipe).toMatchObject(replacement);
    expect(createHeadRigPreset('silver-frost').recipe.pupilStyle).toBe('star');
    expect(createHeadRigPreset('cherry-vamp').recipe.earringStyle).toBe('gem-heart');
    expect(Object.keys(expressions).sort()).toEqual([
      'neutral','happy-fang','wink-l','wink-r','smug-skew','surprised-o','pout-angry','sleepy-smile',
      'vowel-a','vowel-i','vowel-u','vowel-e','vowel-o',
    ].sort());
  });
  it('rejects missing, nonfinite, malformed and remote project fields',() => {
    for (const bad of [null,{}, {...project,defaultParams:{}},{...project,pendulum:{...project.pendulum,damping:17}},
      {...project,recipe:{...project.recipe,lipHex:'red'}},{...project,defaultParams:{...project.defaultParams,eyeLOpen:-1}},
      {...project,width:NaN},{...project,fps:0},{...project,customTextures:{faceSkinPath:'https://example.invalid/a.png'}},
      {...project,customTextures:{irisRightPath:'../a.png'}},{...project,customTextures:{hairFrontDataUri:'data:text/html,x'}},
      {...project,sourceProvenance:{mode:'fake'}}]) {
      expect(() => assertHeadRigProject(bad)).toThrow('INVALID_HEADRIG_PROJECT');
    }
  });
  it('embeds the same offline runtime and escapes script termination',() => {
    const html = buildStandaloneHeadRigHtml({...project,title:'</script><img src=x>'});
    expect(html.match(/<\/script>/gi)).toHaveLength(1);
    expect(html).not.toMatch(/https?:\/\//);
    const js = html.split('<script>')[1]!.split('</script>')[0]!;
    expect(() => new Function(js)).not.toThrow();
    expect(js).toContain('STENCIL_TEST');
    expect(js).toContain('canvas2d-fallback');
  });
  it('can independently unpack project.json and byte-identical texture data',async () => {
    const uri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const bundle = exportHeadRigForCppEngine({...project,customTextures:{irisLeftDataUri:uri}});
    const zip = Buffer.from(await bundle.arrayBuffer());
    expect(zip.readUInt32LE(zip.length-22)).toBe(0x06054b50);
    const files = new Map<string,Buffer>();
    let pos = 0;
    while (zip.readUInt32LE(pos)===0x04034b50) {
      expect(zip.readUInt16LE(pos+8)).toBe(0);
      const start = pos+30+zip.readUInt16LE(pos+26), end = start+zip.readUInt32LE(pos+18);
      files.set(zip.subarray(pos+30,start).toString(),zip.subarray(start,end));
      pos = end;
    }
    const disk = JSON.parse(files.get('project.json')!.toString());
    assertHeadRigProject(disk);
    const bytes = files.get(disk.customTextures!.irisLeftPath!)!;
    expect(bytes.toString('base64')).toBe(uri.split(',')[1]);
    expect(inflateSync(bytes.subarray(41,52))).toHaveLength(3);
    expect(bundle.projectJson).not.toContain('data:image');
    expect(() => buildStandaloneHeadRigHtml(disk)).toThrow('MISSING_HEADRIG_TEXTURE');
  });
});
