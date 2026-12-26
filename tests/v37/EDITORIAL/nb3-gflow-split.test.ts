import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { assertHeadRigProject } from '../../../packages/live2d-runtime/src/headrig-schema.js';
import { decodeMaskMapPng } from '../../../packages/live2d-runtime/src/scene-motion-schema.js';
import { KAIWU_MCP_TOOL_NAMES, type KaiwuRuntimeDeps } from '../../../packages/mcp-server/src/runtime.js';
import { createKaiwuMcpServer } from '../../../packages/mcp-server/src/server.js';

const root = mkdtempSync(join(tmpdir(), 'kw37-nb3-'));
const stub = join(root, 'gflow-stub.py');
const imagePath = join(root, '偏心人物.png');
const bad = join(root, 'bad.png');
const script = 'scripts/v37/motion/nb3-gflow-split.py';
const env = { ...process.env, PYTHONUTF8: '1', GFLOW_BIN: join(root, 'missing.exe'),
  GFLOW_PROFILE: '', GFLOW_PROJECT: '', KAIWU_DATA_DIR: join(root, 'data'), KAIWU_TRUST_ROOT_DIR: join(root, 'trust') };
const run = (...args: string[]) => spawnSync('python', ['-B', ...args], {
  encoding: 'utf8', env, timeout: 20000, windowsHide: true,
});
function ok(result: ReturnType<typeof run>) {
  expect(result.status, result.stderr || String(result.error)).toBe(0);
  return JSON.parse(result.stdout);
}
function fails(result: ReturnType<typeof run>, code: string) {
  expect(result.status, result.stdout).toBe(1);
  expect(JSON.parse(result.stderr).error.code).toBe(code);
}
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const split = (profile: string, ...args: string[]) => run(script, '--image', imagePath, '--json',
  '--out-dir', join(root, profile), '--gflow-stub', stub, '--profile', profile, ...args);

beforeAll(() => {
  writeFileSync(bad, 'bad');
  writeFileSync(stub, String.raw`"""Offline gflow image layers fixture. Use --fixture input.png to regenerate the source."""
import json
import random
import sys
from pathlib import Path
from PIL import Image, ImageDraw

size = (400, 360)
blank = lambda: Image.new("RGBA", size)
bg, rear, patch, body, face, mouth, white, iris, shine, upper, lower, brow, left, right, fringe, hat = [blank() for _ in range(16)]
draw = ImageDraw.Draw
rng = random.Random(907)
bg.paste("#98cbd1", (0, 0, *size))
for _ in range(600):
    x, y = rng.randrange(400), rng.randrange(360)
    draw(bg).ellipse((x, y, x+4, y+4), rng.choice(["#ffffff", "#356782", "#316267"]))
draw(rear).ellipse((96, 14, 344, 310), "#43304d")
draw(rear).ellipse((112, 30, 328, 278), (0,0,0,0))
draw(patch).ellipse((108, 26, 332, 282), "#43304d")
draw(body).polygon([(198,240),(242,240),(246,283),(352,320),(374,359),(66,359),(88,320),(194,283)], "#41518e")
draw(face).ellipse((120,38,319,267), "#fac5ab")
for _ in range(210):
    x, y = rng.randrange(145,290), rng.randrange(90,211)
    draw(face).ellipse((x,y,x+3,y+3), rng.choice(["#de8069","#feecce"]))
draw(mouth).arc((201,193,239,213),0,180,"#bf314c",4)
for x in (174,266):
    draw(white).ellipse((x-26,137,x+25,168), "white")
    draw(iris).ellipse((x-15,138,x+14,167), "#256592")
    draw(iris).ellipse((x-8,141,x+7,160), "#141834")
    for i in range(20):
        u,v = rng.randrange(x-9,x+9),rng.randrange(144,162)
        draw(iris).ellipse((u,v,u+1,v+1), "#82e2ee")
    draw(shine).ellipse((x-9,141,x-3,147), "white")
    draw(upper).arc((x-26,137,x+25,168), 180,360,"#251530",4)
    draw(lower).arc((x-26,137,x+25,168), 16,164,"#422034",2)
    draw(brow).arc((x-26,117,x+25,136), 190,340,"#4a2c38",4)
for layer, x in [(left,105),(right,302)]:
    draw(layer).ellipse((x,83,x+33,267),"#593461")
draw(fringe).polygon([(109,95),(146,40),(238,18),(314,59),(327,103),(248,68),(230,106),(196,76),(145,109)], "#663965")
draw(hat).ellipse((264,40,302,78),"#f5993c","#fff5be",5)

def stack(*items):
    result = blank()
    for item in items:
        result.alpha_composite(item)
    return result

eyes = stack(white,iris,shine,upper,lower)
head = stack(face,mouth,eyes,brow)
hair = stack(left,right,fringe)
if sys.argv[1] == "--fixture":
    stack(bg,rear,patch,body,head,hair,hat).save(sys.argv[2])
    sys.exit()
assert sys.argv[1:3] == ["image","layers"] and "--json" in sys.argv
source = Image.open(sys.argv[3]).convert("RGBA")
out = Path(sys.argv[sys.argv.index("--out-dir")+1])
stage = sys.argv[sys.argv.index("--prompt")+1].split()[0]
mode = sys.argv[sys.argv.index("--profile")+1] if "--profile" in sys.argv else "ok"
log = Path(__file__).parent / (mode + ".log")
with log.open("a") as calls:
    calls.write(stage + "\n")
if mode == "retry" and stage == "P3" and log.read_text().count("P3") == 1:
    sys.exit("interrupted")
if mode == "flex":
    assert sys.argv[sys.argv.index("--project")+1] == "existing-project"
if mode == "expired":
    sys.exit("401 AUTH_EXPIRED")
if mode in ("gap", "bypass", "fill"):
    patch = blank()
    assert mode != "gap" or stage != "P4", "P4 must not run after a gap"
if stage == "P1":
    if mode == "paired":
        hat = blank()
        for x in (120,320):
            draw(hat).ellipse((x-4,155,x+3,162),"#cdefff")
            draw(hat).line((x,163,x,207),"#cccccc",3)
    layers = [bg,rear,body,head,hair,hat]
    if mode == "flat":
        layers = [blank() for _ in layers]
elif stage in ("P2","P3"):
    assert source.size == (1536,1536)
    layers = [face,mouth,eyes,brow] if stage == "P2" else [patch,left,right,fringe]
    layers = [source] + [part.crop((82,15,358,291)).resize(source.size) for part in layers]
else:
    assert stage == "P4" and source.width < 400
    x,y = 220-source.width//2,153-source.height//2
    layers = [source] + [part.crop((x,y,x+source.width,y+source.height)) for part in (white,iris,shine,upper,lower)]
if mode == "short":
    layers = layers[:1]
if mode == "flex":
    if stage == "P1":
        layers.pop()
    if stage == "P3":
        glint = Image.new("RGBA", source.size)
        draw(glint).ellipse((762,225,780,240), "#ffffff")
        layers.insert(4, glint)
    if stage == "P4":
        layers = [*layers[:3], layers[4]]
rows = []
for i, part in enumerate(layers):
    if i == 0 and mode == "jpg":
        path = out / "layer_00_background.jpg"
        part.convert("RGB").save(path, quality=95)
    else:
        path = out / f"layer_{i:02d}.png"
        part.save(path, compress_level=1)
    rows.append(dict(index=i,path=path.name if i%2 else str(path)))
print(json.dumps(dict(status="ok", folder=str(out), layers=rows)))
`);
  const result = run(stub, '--fixture', imagePath);
  expect(result.status, result.stderr).toBe(0);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const calls = (profile: string) => readFileSync(join(root, profile + '.log'), 'utf8').trim().split(/\r?\n/);
it('maps missing ornaments, merged eye details and a stray highlight without changing painter order', () => {
  const reply = ok(split('flex', '--project', 'existing-project'));
  expect(reply.concurrency).toBe(1);
  expect(calls('flex')).toEqual(['P1','P2','P3','P4']);
  const pack = json(reply.manifestPath);
  expect(pack.layerWarnings).toEqual(reply.layerWarnings);
  expect(reply.layerWarnings.synthesizedEmptyLayers).toEqual(['headwear', 'eye_highlight', 'eye_lower_lash']);
  expect(reply.layerWarnings.mergedExtraLayers).toEqual([{ stage: 'p3_hair', index: 4, into: 'hair_front' }]);
  expect(pack.parts.headwear.bbox).toEqual([0,0,0,0]);
  // Remove one required layer at a time from the anonymous stub responses.
  const rejected = ok(run('-c', String.raw`
import json, runpy, sys
from pathlib import Path
from PIL import Image
nb = runpy.run_path(sys.argv[1])
rejected = []
for stage, keys in nb["ANCHORS"].items():
    if not keys: continue
    directory = Path(sys.argv[2]) / stage
    paths = json.loads((directory / "stage-result.json").read_text())["raw"]
    images = [Image.open(directory / "raw" / f).convert("RGBA") for f in paths]
    for key in keys:
        index = nb["ROUNDS"][stage].index(key)
        partial = images[:index] + images[index+1:]
        try:
            nb["classify"](stage, partial, [None]*len(partial))
        except nb["SplitError"] as exc:
            assert exc.code == "NB3_LAYER_COUNT_MISMATCH"
            rejected.append(key)
print(json.dumps(rejected))
`, script, reply.cacheDir));
  expect(rejected).toEqual(['body','head','face_base','eye_sclera','eye_iris']);
}, 25000);

it('persists two completed stages on P3 failure and resumes only unfinished stages', () => {
  fails(split('retry'), 'GFLOW_FAILED');
  const out = join(root, 'retry');
  const hash = createHash('sha256').update(readFileSync(imagePath)).digest('hex');
  for (const stage of ['p1_body','p2_face']) {
    const folder = join(out, '.nb3-cache', stage);
    expect(json(join(folder, 'stage-result.json')).sourceImageSha256).toBe(hash);
    expect(readdirSync(join(folder, 'raw')).length).toBeGreaterThan(1);
    expect(readdirSync(join(folder, 'registered')).length).toBeGreaterThan(1);
  }
  expect(existsSync(join(out, 'manifest.json'))).toBe(false);
  const reply = ok(split('retry', '--resume'));
  expect(reply.reusedStages).toEqual(['p1_body','p2_face']);
  expect(calls('retry')).toEqual(['P1','P2','P3','P3','P4']);
}, 25000);

it('runs only the requested stage and repairs a damaged registration from intact downloads', () => {
  const first = ok(split('single', '--stage','p1_body'));
  expect(first).toMatchObject({ stageCompleted: 'p1_body', nextStage: 'p2_face', projectJsonPath: null });
  expect(readdirSync(first.cacheDir)).toEqual(['p1_body']);
  expect(ok(split('single', '--resume', '--stage','p1_body')).reusedStages).toEqual(['p1_body']);
  expect(calls('single')).toEqual(['P1']);
  writeFileSync(join(first.cacheDir, 'p1_body/registered/body.png'), 'corrupt');
  expect(ok(split('single', '--resume', '--stage','p1_body')).reusedStages).toEqual(['p1_body']);
  expect(readFileSync(join(first.cacheDir, 'p1_body/registered/body.png')).length).toBeGreaterThan(100);
  expect(calls('single')).toEqual(['P1']);
}, 10000);

it('registers all four canvases, reopens every layer and verifies HeadRig anchors', () => {
  const reply = ok(split('ok'));
  const out = join(root, 'ok');
  const project = json(reply.projectJsonPath);
  expect(project.sourceProvenance?.sourceImageSha256).toBe(createHash('sha256').update(readFileSync(imagePath)).digest('hex'));
  expect(project.layeredPack?.parts.eyeIrisL?.path).toBe('sides/eye_iris_L.png');
  expect(project.skullSurface?.enabled).toBe(true);
  const pack = json(reply.manifestPath);
  expect(pack).toMatchObject({ schemaVersion: '3.7.6-nb3-pack', canvasWidth: 400, canvasHeight: 360,
    faceCenter: [.55, .425], eyeLCenter: [.435, .425], eyeRCenter: [.665, .425],
    rearHair: { passed: true, patchedByP3: true, missingPixels: 0 } });
  expect(pack.rounds.map((r: {stage: string}) => r.stage)).toEqual(['p1_body','p2_face','p3_hair','p4_eyes']);
  expect(readdirSync(join(out, 'parts'))).toHaveLength(16);
  expect(pack.layers).toHaveLength(16);
  expect(pack.parts.background.path).toBe('parts/00_background.png');
  expect(pack.parts.headwear.path).toBe('parts/15_headwear.png');
  expect(Object.keys(pack.parts)).toHaveLength(22);
  expect(pack.parts.headwearL).toBeUndefined();
  expect(pack.parts.headwearR).toBeUndefined();
  expect(pack.parts.eyeIrisL.path).toContain('_L.png');
  expect(pack.parts.eyeIrisR.path).toContain('_R.png');
  for (const layer of [...pack.layers, ...Object.values(pack.parts)]) {
    const bytes = readFileSync(join(out, layer.path));
    const png = decodeMaskMapPng('data:image/png;base64,' + bytes.toString('base64'));
    expect([png.width, png.height]).toEqual([400, 360]);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(layer.sha256);
    expect(layer.bbox).toHaveLength(4);
    expect(layer.pivot.every((v: number) => v >= 0 && v <= 1)).toBe(true);
    expect(layer.siftInliers).toBeGreaterThanOrEqual(12);
  }
  expect(readdirSync(join(out, 'qa')).sort()).toEqual(['compare.jpg','contact.jpg','rear_hair.json','rear_hair.png']);
  expect(run('-c', 'from PIL import Image; import sys; [Image.open(p).load() for p in sys.argv[1:]]',
    ...['compare.jpg','contact.jpg','rear_hair.png'].map(p => join(out, 'qa', p))).status).toBe(0);
  assertHeadRigProject(project);
  const binary = [process.env.KAIWU_MOTION_BIN, 'native/kaiwu-motion-engine/bin/kaiwu_motion.exe',
    '../build/Kaiwu-Motion-Engine-P1/kaiwu_motion.exe'].find(path => path && existsSync(path));
  if (binary) {
    const inspect = spawnSync(binary, ['headrig-inspect', '--project', reply.projectJsonPath],
      { env, encoding: 'utf8', windowsHide: true, timeout: 5000 });
    expect(inspect.status, inspect.stderr).toBe(0);
    expect(JSON.parse(inspect.stdout)).toMatchObject({ ok: true, schemaVersion: '3.7.5-headrig' });
  } else console.warn('Native headrig-inspect unavailable');
}, 25000);

it('accepts a JPEG background and recovers raw downloads with or without a relocated log', () => {
  const stage = 'p1_body';
  const first = ok(split('jpg', '--stage', stage));
  const directory = join(first.cacheDir, stage);
  const file = join(directory, 'stage-result.json');
  const raw: string[] = json(file).raw;
  expect(raw[0]).toBe('layer_00_background.jpg');
  for (const withLog of [false, true]) {
    rmSync(file);
    rmSync(join(directory, 'registered'), { recursive: true });
    if (withLog) writeFileSync(join(directory, 'gflow_out.json'), JSON.stringify({
      status: 'ok', layers: raw.map((name, index) => ({ index, path: join(root, 'old-copy', name) })),
    }));
    expect(ok(split('jpg', '--stage', stage, '--resume')).reusedStages).toEqual([stage]);
    expect(json(file).raw).toEqual(raw);
    expect(json(file).registration.siftInliers).toBeGreaterThanOrEqual(12);
  }
  expect(calls('jpg')).toEqual(['P1']);
}, 10000);

it('blocks strict gaps, then fills from sampled dark hair inside the face on resume', () => {
  fails(split('fill', '--strict-rear-hair'), 'REAR_HAIR_GAP_BLOCKED');
  expect(calls('fill')).toEqual(['P1','P2','P3']);
  const reply = ok(split('fill', '--auto-fill-rear-hair', '--resume'));
  expect(reply.rearHair).toMatchObject({ passed: true, missingPixels: 0 });
  expect(reply.rearHair.autoFilledPixels).toBeGreaterThan(100);
  expect(calls('fill')).toEqual(['P1','P2','P3','P4']);
  const raster = (file: string) => decodeMaskMapPng('data:image/png;base64,' +
    readFileSync(join(root, 'fill/parts', file)).toString('base64')).data;
  const patch = raster('02_hair_shadow_patch.png'), face = raster('04_face_base.png');
  const center = 4 * (153 * 400 + 220);
  expect(Array.from(patch.slice(center, center + 4))).toEqual([60,43,69,255]);
  let spills = 0, feather = 0;
  for (let i = 3; i < patch.length; i += 4) {
    if (face[i]! < 128 && patch[i]) spills++;
    if (patch[i]! > 0 && patch[i]! < 255) feather++;
  }
  expect(spills).toBe(0);
  expect(feather).toBeGreaterThan(0);
  fails(split('fill', '--strict-rear-hair', '--resume'), 'REAR_HAIR_GAP_BLOCKED');
}, 25000);

it('publishes the mouth and two independent hanging ornaments in the complete HeadRig project', () => {
  const reply = ok(split('paired'));
  const project = json(reply.projectJsonPath);
  const { parts } = json(reply.manifestPath);
  expect(parts.mouth).toMatchObject({ path: 'parts/05_mouth.png', zBase: 5 });
  expect(parts.mouth.pivot).toEqual(project.layeredPack.mouthCenter);
  expect(parts.headwear.path).toBe('parts/15_headwear.png');
  for (const side of ['L', 'R']) {
    const item = parts['headwear' + side];
    expect(item.path).toBe('sides/headwear_' + side + '.png');
    const [x, y, r] = item.bbox;
    expect(item.pivot).toEqual([(x+r)/800, y/360]);
    expect(item.pivot[0] < .55).toBe(side === 'L');
    expect(createHash('sha256').update(readFileSync(join(root, 'paired', item.path))).digest('hex')).toBe(item.sha256);
  }
  expect(project.layeredPack.parts).toEqual(parts);
  assertHeadRigProject(project);
}, 25000);

it('blocks a rear hair gap before P4 and preserves the diagnostic card only', () => {
  fails(split('gap', '--strict-rear-hair'), 'REAR_HAIR_GAP_BLOCKED');
  const report = json(join(root, 'gap/qa/rear_hair.json'));
  expect(report.passed).toBe(false);
  expect(report.missingPixels).toBeGreaterThan(100);
  expect(existsSync(join(root, 'gap/qa/rear_hair.png'))).toBe(true);
  expect(readdirSync(join(root, 'gap')).sort()).toEqual(['.nb3-cache','qa']);
}, 25000);

it('preserves failed QA when bypassing the gate explicitly', () => {
  const result = ok(split('bypass', '--no-rear-hair'));
  expect(json(result.manifestPath)).toMatchObject({
    noRearHair: true, rearHair: { passed: false, patchedByP3: false },
  });
}, 25000);

it('fits the inverse of a 6 degree, 5% and 12px transform and preserves fractional edges', () => {
  const result = ok(run('-c', String.raw`
import cv2, json, numpy as np, runpy, sys
from PIL import Image
qa = runpy.run_path('scripts/v37/motion/sift-register-qa.py')
im = np.asarray(Image.open(sys.argv[1]))
move = cv2.getRotationMatrix2D((200,180),6,1.05)
move[:,2] += (12,-12)
layer = cv2.warpAffine(im,move,(400,360))
aligned, n, fit = qa["register_layer_sift"](im,layer)
points = np.float32([[[50,50],[200,180],[350,310],[50,310],[350,50]]])
restored = cv2.transform(cv2.transform(points, move), fit)
error = np.linalg.norm(restored-points, axis=2).max()
tile = np.zeros((30,30,4),np.uint8)
tile[5:25,5:25] = (255,160,120,255)
edge = qa["warp_rgba"](tile,np.float32([[1,0,.4],[0,1,.6]]),(30,30))
partial = edge[(edge[:,:,3]>0)&(edge[:,:,3]<255)]
assert len(partial) and np.all(partial[:,:3] == [255,160,120])
try:
    qa["register_layer_sift"](im, np.zeros_like(im))
    raise AssertionError("blank accepted")
except qa["RegistrationError"] as exc:
    assert exc.code == "SIFT_LOW_INLIERS"
print(json.dumps(dict(error=float(error), inliers=n)))
`, imagePath));
  expect(result.inliers).toBeGreaterThanOrEqual(12);
  expect(result.error).toBeLessThan(1.5);
});

it('validates images and reports missing gflow, authentication and layer count failures', () => {
  const args = ['--out-dir', join(root, 'unavailable'), '--json'];
  fails(run(script, '--image', bad, ...args, '--dry-run'), 'INVALID_IMAGE');
  fails(run(script, '--image', imagePath, ...args), 'GFLOW_NOT_FOUND');
  fails(split('expired'), 'GFLOW_AUTH_EXPIRED');
  fails(split('short'), 'NB3_LAYER_COUNT_MISMATCH');
  fails(split('flat'), 'NB3_LAYER_COUNT_MISMATCH');
  expect(ok(run(script, '--image', imagePath, ...args, '--dry-run')).plan).toHaveLength(4);
  expect(existsSync(join(root, 'unavailable'))).toBe(false);
}, 10000);

it.each(['scene', 'headrig'])('plans nano3 by default and warns for legacy %s', kind => {
  const plan = (...args: string[]) => ok(run('scripts/v37/motion/auto-rig-' + kind + '.py',
    '--prompt', 'portrait', '--out-dir', join(root,'dry'), '--dry-run', '--json', ...args));
  expect(plan()).toMatchObject({ provider: 'gflow-nano3', model: 'nano3', dryRun: true });
  expect(plan('--provider','gflow-nano3').model).toBe('nano3');
  expect(plan('--provider','gflow-nano-pro')).toMatchObject({ model: 'nano-pro',
    deprecationWarning: 'nano-pro retires on 2026-12-22; migrate to gflow-nano3' });
  expect(existsSync(join(root, 'dry'))).toBe(false);
});

it('serves nb3-split, dry runs nano3 and propagates errors through MCP with 19/10/10 discovery', async () => {
  expect(KAIWU_MCP_TOOL_NAMES).toHaveLength(10);
  vi.stubEnv('KAIWU_RUNTIME_MODULE', 'legacy');
  vi.stubEnv('KAIWU_REPO_ROOT', process.cwd());
  vi.stubEnv('GFLOW_BIN', env.GFLOW_BIN);
  try {
    for (const count of [10, 19]) {
      vi.stubEnv('KAIWU_V37_MCP', count === 19 ? '1' : '0');
      const server = createKaiwuMcpServer({} as KaiwuRuntimeDeps);
      const client = new Client({ name: 'nb3-offline', version: '1' });
      const [a,b] = InMemoryTransport.createLinkedPair();
      try {
        await server.connect(b);
        await client.connect(a);
        expect((await client.listTools()).tools).toHaveLength(count);
        if (count === 10) continue;
        const outDir = join(root, 'mcp');
        const call = (args: Record<string, unknown>) => client.callTool({ name: 'kaiwu_scene_motion_render',
          arguments: { outDir, dryRun: true, provider: 'gflow-nano3', ...args } });
        const options = { action: 'nb3-split', project: 'existing-id', profile: 'offline', resume: true, stage: 'p1_body' };
        const split = await call({ ...options, imagePath, noRearHair: true });
        expect(split.structuredContent).toMatchObject({ ok: true, dryRun: true, noRearHair: true,
          project: options.project, profile: options.profile, stage: options.stage, resume: true,
          plan: [{ stage: 'p1_body' }], projectJsonPath: join(outDir, 'headrig-project.json') });
        const viaDecompose = await client.callTool({ name: 'kaiwu_live2d_decompose',
          arguments: { ...options, imagePath, outDir, dryRun: true, provider: 'gflow-nano3', noRearHair: true } });
        expect(viaDecompose.structuredContent).toEqual(split.structuredContent);
        for (const invalid of [{ project: '--json' }, { profile: 'x\0y' }, { stage: 'p5' }])
          expect((await call({ ...options, imagePath, ...invalid })).isError).toBe(true);
        expect((await call({ action: 'auto-generate', prompt: 'sky' })).structuredContent)
          .toMatchObject({ provider: 'gflow-nano3', model: 'nano3' });
        const failure = await call({ action: 'nb3-split', imagePath: bad });
        expect(failure.isError).toBe(true);
        expect(JSON.stringify(failure.content)).toContain('INVALID_IMAGE');
        expect(existsSync(outDir)).toBe(false);
      } finally {
        await client.close();
        await server.close();
      }
    }
  } finally {
    vi.unstubAllEnvs();
  }
}, 10000);
