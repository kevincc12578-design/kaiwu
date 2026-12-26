import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSceneMotionProject, decodeMaskMapPng } from '../../../packages/live2d-runtime/src/scene-motion-schema.js';
import { KAIWU_MCP_TOOL_NAMES } from '../../../packages/mcp-server/src/runtime.js';

const root = mkdtempSync(join(tmpdir(), 'kw37-auto-'));
const portrait = join(root, '偏心肖像.png');
const dots = join(root, 'dot-eyes.png');
const landscape = join(root, 'coast.jpg');
const corrupt = join(root, 'bad.png');
const env = { ...process.env, PYTHONUTF8: '1', GFLOW_BIN: join(root, 'absent-gflow.exe'),
  KAIWU_DATA_DIR: join(root, 'data'), KAIWU_TRUST_ROOT_DIR: join(root, 'trust') };
const run = (...args: string[]) => spawnSync('python', ['-B', ...args], {
  encoding: 'utf8', windowsHide: true, env, timeout: 12000,
});
function ok(result: ReturnType<typeof run>) {
  expect(result.status, result.stderr || String(result.error)).toBe(0);
  return JSON.parse(result.stdout);
}
function rig(kind: 'scene' | 'headrig', name: string, ...args: string[]) {
  return run('scripts/v37/motion/auto-rig-' + kind + '.py', '--json', '--out-dir', join(root, name), ...args);
}
const png = (path: string) => decodeMaskMapPng('data:image/png;base64,' + readFileSync(path, 'base64'));
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

beforeAll(() => {
  writeFileSync(corrupt, 'not a PNG');
  const setup = run('-c', [
    'import sys', 'from PIL import Image,ImageDraw',
    'p=Image.new("RGB",(720,540),"#68BEBF")', 'd=ImageDraw.Draw(p)',
    'd.ellipse((298,25,656,524),"#53375B")',
    'd.ellipse((340,83,610,408),"#F9C3AB")',
    'for x in [416,534]:',
    ' d.ellipse((x-32,196,x+32,236),"white","#231936",4)',
    ' d.ellipse((x-15,200,x+15,232),"#397CCB")',
    ' d.ellipse((x-7,209,x+7,223),"#180A17")',
    ' d.ellipse((x-6,206,x,212),"white")',
    'd.arc((438,290,512,337),0,180,"#B72541",6)', 'p.save(sys.argv[1])',
    's=Image.new("RGB",(1600,800),"#338BDC")', 'd=ImageDraw.Draw(s)',
    'd.ellipse((180,100,360,280),"#F9EDCA")',
    'd.polygon([(0,600),(800,130),(1050,480),(1450,320),(1600,580)],"#264D5D")',
    'd.rectangle((0,550,1600,800),"#0D888A")', 's.save(sys.argv[2])',
    'p=Image.new("RGB",(500,400),"#256890")', 'd=ImageDraw.Draw(p)',
    'd.ellipse((135,100,225,190),"#FFDAB9")',
    'for x in (162,198): d.ellipse((x-5,140,x+5,150),"black")',
    'p.save(sys.argv[3])',
  ].join('\n'), portrait, landscape, dots);
  expect(setup.status, setup.stderr).toBe(0);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('automatic SceneMotion regeneration', () => {
  it.each(['portrait', 'landscape'])('opens an unfamiliar %s in the runtime and decodes its PNGs', name => {
    const person = name === 'portrait';
    const reply = ok(rig('scene', name, '--provider', 'offline-local', '--image', person ? portrait : landscape));
    expect(reply).toMatchObject({ ok: true, modeDetected: name, hasEyeKit: person, depthSource: 'heuristic-auto' });
    expect(json(reply.manifestPath)).toEqual(reply);
    const project = json(reply.projectPath);
    assertSceneMotionProject(project);
    expect(project.physics?.preset).toBe('standard');
    expect(project.puppetPins.map(pin => pin.kind)).toEqual(['fixed','sway','sway']);
    const { width, height, data } = png(join(root, name, project.maskMapPath));
    expect([width, height]).toEqual(person ? [720,540] : [1280,640]);
    const depth = png(join(root, name, project.depthMapPath));
    expect([depth.width, depth.height]).toEqual([width,height]);
    let sum = 0, squares = 0, topViolation = 0, faceMax = 0;
    const box = reply.faceBox;
    for (let i = 0; i < width*height; i++) {
      const z = depth.data[4*i]!;
      sum += z;
      squares += z*z;
      const y = Math.floor(i/width)/height, x = (i%width)/width;
      if (y < .14) {
        const t = y/.14;
        topViolation = Math.max(topViolation, data[4*i+1]!, data[4*i]!-Math.round(255*t*t*(3-2*t)));
      }
      if (box && x >= box.x && x < box.x+box.width && y >= box.y && y < box.y+box.height) {
        for (let c=0;c<4;c++) faceMax = Math.max(faceMax, data[4*i+c]!);
      }
    }
    expect(Math.sqrt(squares/(width*height)-(sum/(width*height))**2)).toBeGreaterThan(18);
    expect(topViolation).toBe(0);
    if (!person) {
      expect(box).toBeNull();
      expect(project.eyeKit).toBeUndefined();
      expect(project.microExpression.enabled).toBe(false);
      return;
    }
    expect(box.x).toBeGreaterThan(.36);
    expect(box.x+box.width).toBeGreaterThan(534/width);
    expect(faceMax).toBe(0);
    expect(reply.faceProtectionMax8).toBe(0);
    expect(reply.restoredReport.overlapPairs).toHaveLength(3);
    expect(reply.restoredReport.restoredPixelCounts.every((n: number) => n > 0)).toBe(true);
    expect(project.eyeKit?.bounds).toEqual(reply.eyeBounds);
    expect(project.microExpression.enabled).toBe(true);
    const ref = png(join(root, name, 'eye-reference.png'));
    expect(ref.width*9).toBe(ref.height*16);
    const layers = ['eye-sclera','eye-iris','eye-upper-lash','eye-lower-lash'].map(part =>
      png(join(root,name,part+'.png')).data);
    let differences = 0;
    for (let i = 0; i < ref.width*ref.height; i++) {
      if (!layers[0]![4*i+3]) continue;
      const owner = layers.findLast(layer => layer[4*i+3] === 255)!;
      for (let c=0;c<3;c++) differences += +(owner[4*i+c] !== ref.data[4*i+c]);
    }
    expect(differences).toBe(0);
  }, 15000);

  it('keeps a restorable aperture around simple dot eyes with no highlights', () => {
    const r = ok(rig('scene','dots','--image',dots,'--provider','offline-local'));
    expect(r.hasEyeKit).toBe(true);
    expect(Math.min(...r.restoredReport.restoredPixelCounts)).toBeGreaterThan(0);
  });
  it('honors skip-eye-kit on the original offline prompt fixture', () => {
    const r = ok(rig('scene','prompt','--provider','offline-local','--prompt','orange portrait','--skip-eye-kit'));
    expect(r).toMatchObject({ modeDetected:'portrait', hasEyeKit:false, faceProtectionMax8:0 });
    expect(r.eyeBounds).toBeTruthy();
  });
  it.each([corrupt, join(root,'missing.png')])('rejects invalid input %s before publication', image => {
    const result = rig('scene','bad','--image',image);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error.code).toBe('INVALID_IMAGE');
    expect(existsSync(join(root,'bad'))).toBe(false);
  });
  it('never silently falls back from gflow and dry-run does not contact it', () => {
    const args = ['--prompt','unknown character','--provider','gflow-nano-pro'];
    expect(ok(rig('scene','dry',...args,'--dry-run')).dryRun).toBe(true);
    expect(existsSync(join(root,'dry'))).toBe(false);
    for (const kind of ['scene','headrig'] as const) {
      const result = rig(kind,'failed',...args);
      expect(result.status).toBe(1);
      expect(JSON.parse(result.stderr).error.code).toBe('GFLOW_FAILED');
      expect(existsSync(join(root,'failed'))).toBe(false);
    }
  });
});

describe('HeadRig regeneration', () => {
  it('preserves prompt semantics and regenerates deterministically by seed', () => {
    const make = (seed: string, dir: string) => json(ok(rig('headrig',dir,'--provider','offline-local',
      '--prompt','银发蓝瞳，星瞳，虎牙','--hair','twin-side','--seed',seed)).projectPath);
    const first = make('13','one'), second = make('15','two');
    expect(first).toEqual(make('13','repeat'));
    expect(first.schemaVersion).toBe('3.7.5-headrig');
    expect(Object.keys(first.defaultParams)).toHaveLength(16);
    expect(first.pendulum).toMatchObject({ enabled:true, stiffness:38, irisJellyGain:.12 });
    expect(first.recipe).toMatchObject({ seed:13, pupilStyle:'star', hairStyle:'twin-side', fangsEnabled:true });
    expect(first.recipe.irisPrimaryHex).not.toBe(second.recipe.irisPrimaryHex);
  }, 10000);
  it('samples external colors and preserves the source digest', () => {
    const reply = ok(rig('headrig','sample','--image',portrait,'--provider','offline-local'));
    expect(reply.sourceProvenance.sourceImageSha256).toBe(createHash('sha256').update(readFileSync(portrait)).digest('hex'));
    expect(reply.recipe).toMatchObject({ skinBaseHex:'#F9C3AB', hairHex:'#53375B', irisPrimaryHex:'#397CCB' });
    const preset = ok(rig('headrig','preset','--preset','bald-studio'));
    expect(preset.recipe.hairStyle).toBe('bald');
    expect(preset.recipe.skinBaseHex).not.toBe(reply.recipe.skinBaseHex);
    expect(KAIWU_MCP_TOOL_NAMES).toHaveLength(10);
  });
});
