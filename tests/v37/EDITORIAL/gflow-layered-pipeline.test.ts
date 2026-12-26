import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

const root = mkdtempSync(join(tmpdir(), 'p7a-offline-'));
const stub = join(root, 'offline.py');
const script = 'scripts/v37/motion/gflow-layered-pipeline.py';
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const env = { ...process.env, PYTHONUTF8: '1', GFLOW_PROJECT: 'offline-test',
  GFLOW_PROFILE: 'synthetic', GFLOW_BIN: join(root, 'no-gflow'),
  KAIWU_DATA_DIR: join(root, 'data'), KAIWU_TRUST_ROOT_DIR: join(root, 'trust') };
function python(args: string[]) {
  return spawnSync('python', ['-B', ...args], { env, encoding: 'utf8', windowsHide: true, timeout: 15000 });
}
function run(profile: string, ...args: string[]) {
  return python([script, '--json', '--out-dir', join(root, profile), '--gflow-stub', stub,
    '--profile', profile, ...(args.includes('--image') || args.includes('--prompt') ? [] : ['--preset-benchmark']), ...args]);
}
function success(result: ReturnType<typeof run>) {
  expect(result.status, result.stderr || String(result.error)).toBe(0);
  return JSON.parse(result.stdout);
}
function calls(profile: string) {
  return readFileSync(join(root, profile + '.log'), 'utf8').trim().split(/\r?\n/);
}
function project(profile: string) {
  return read(join(root, profile, 'layered-wallpaper.json'));
}
function layer(profile: string, role: string) {
  return project(profile).layers.find((l: { id: string }) => l.id === role);
}

beforeAll(() => {
  writeFileSync(stub, String.raw`"""Offline, full-canvas scene with known occlusions. No gflow or network access."""
import json, random, sys
from pathlib import Path
from PIL import Image, ImageDraw
args = sys.argv[1:]
def option(name):
    return args[args.index(name)+1]
profile = option("--profile")
root = Path(__file__).parent
action = args[1]
with (root/(profile+".log")).open("a") as log:
    print(action, file=log)
if action == "status":
    assert args[:2] == ["auth", "status"]
    print("Signed in to Google, but not to the Flow app." if profile == "expired" else "Flow app session verified.")
    sys.exit()
assert args[0] == "image" and "--json" in args and option("--project") == "offline-test"
media = "a18b732a-e0c9-4aba-bfe1-0fcfea207416"
body_id = "39b14c03-eb78-46ab-be01-cd2e4037e727"
if profile == "drift":
    print(json.dumps({"error_type":"ui-selector-drift"}))
    sys.exit(23)
if action != "layers":
    assert option("--model") == "nano3" and option("--aspect") == "16:9"
size = (448,252)
bg = Image.new("RGBA", size, "#193250")
blank = lambda: Image.new("RGBA", size)
body, left, right, pl, pr, deco = [blank() for _ in range(6)]
draw = ImageDraw.Draw
rng = random.Random(1234)
for i in range(600):
    x,y = rng.randrange(448),rng.randrange(252)
    draw(bg).ellipse((x,y,x+3,y+3), "#8ed8ee" if i%2 else "#535198")
draw(body).ellipse((130,16,318,224), "#ffcbac")
draw(body).rectangle((160,194,288,251), "#593b63")
for i in range(170):
    x,y = rng.randrange(162,286),rng.randrange(60,170)
    draw(body).ellipse((x,y,x+2,y+2), "#db9c8f")
for x,im in [(28,left),(302,right)]:
    draw(im).ellipse((x,48,x+118,205), "#b597db")
    if profile not in ("solid", "input"):
        draw(im).ellipse((x+22,78,x+96,175), (0,0,0,0))
for x,im in [(156,pl),(292,pr)]:
    draw(im).rectangle((x-2,78,x+2,140), "#f4b729")
    draw(im).ellipse((x-6,135,x+6,154), "#20d1ee")
draw(deco).polygon([(32,220),(41,233),(28,240)], "#11d1ab")
def merge(base,*items):
    for item in items:
        base = Image.alpha_composite(base,item)
    return base
with_earrings = merge(body,pl,pr)
dirty = merge(bg,left)
if profile == "clean":
    dirty = bg
if profile == "retry":
    # A tiny transparent puncture must trigger repair even below the RGB score limit.
    dirty = bg.copy()
    draw(dirty).rectangle((32,120,35,124), (0,0,0,0))
source = merge(bg,with_earrings,left,right,deco)
if action == "layers":
    if profile == "v118":
        assert args[2] == (media if "hair_left" in option("--prompt") else body_id)
    else:
        assert Path(args[2]).is_file()
    out = Path(option("--out-dir"))
    scene = "hair_left" in option("--prompt")
    if not scene and profile == "redirect":
        print("<html>redirect to https://accounts.google.com/login</html>")
        sys.exit()
    if not scene and profile == "retry" and not (root/"once").exists():
        (root/"once").touch()
        print(json.dumps({"ok":False,"message":"cookie expired"}))
        sys.exit(1)
    if scene:
        parts = [("layer_4",right), ("layer_1",with_earrings), ("layer_2",left), ("layer_0",dirty)]
        if profile != "solid":
            parts.append(("foreground_deco",deco))
    else:
        parts = [("layer_2",pr), ("subject_body",with_earrings), ("layer_1",pl)]
        if profile == "clean":
            parts[1]=("subject_body",body)
        if profile == "v118":
            parts = [("layer_00_background",body), ("layer_01_fg1",pl), ("layer_02_fg2",pr)]
        if profile == "solid":
            parts = [("subject_body",body)]
    rows = []
    for i,(name,img) in enumerate(parts):
        if profile=="v118" and not scene and img is pl:
            img.putpixel((1,1),(140,100,100,1))
        ext = (".webp" if profile == "retry" else ".jpeg") if img is dirty else ".png"
        path = out/(name+ext)
        (img.convert("RGB") if ext == ".jpeg" else img).save(path, quality=97)
        rows.append(dict(index=i,path=str(path)))
        if profile == "v118" and scene and img is with_earrings:
            rows[-1]["media_id"]=body_id
    print(json.dumps(dict(layers=rows, status="ok", out_dir=str(out))))
else:
    if action == "t2i":
        image = source
    else:
        assert action == "i2i" and Path(option("--ref")).is_file()
        image = (bg if Path(option("--ref")).name == "source.png" else body).copy()
        # Adversarial unrelated edit must not leak through the occlusion mask.
        draw(image).rectangle((0,0,10,10), "#ff00ff")
        if profile == "still_dirty":
            image = source
    if profile in ("v118","unsafe","ambiguous"):
        file = Path(option("--out-file")).with_suffix(".jpg" if action=="t2i" else ".webp")
        image.convert("RGB").save(file, quality=98)
        row = dict(media_name=media, local_path=str(file) if profile!="unsafe" else str(root/"unexpected.jpg"),
                   fife_url="https://example.invalid/private-url", model_name_type="BELUGA_THINKING_MED")
        print(json.dumps(dict(status="ok", project_id="offline-test", images=[row]*(2 if profile=="ambiguous" else 1))))
        sys.exit()
    image.save(option("--out-file"))
    print(json.dumps({"status":"ok","path":option("--out-file")}))
`);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('uses the CLI receipt for JPG and WebP, reuses the source ID and strips temporary URLs',()=>{
  success(run('v118','--stage','generate'));
  const out=success(run('v118','--resume'));
  expect(out.gflowCallCount).toEqual({t2i:0,layers:2,i2i:1});
  expect(layer('v118','pendant_left').backingAudit.status).toBe('VERIFIED_CLEAN');
  expect(layer('v118','pendant_left').bboxPx).toEqual([150,78,13,77]);
  const folder=join(root,'v118','.p7a-cache','generate','source');
  const rec=read(join(folder,readdirSync(folder).find(f=>f.endsWith('.json'))!));
  expect(rec.images[0][1]).toBe('image.jpg');
  expect(JSON.stringify(read(join(folder,rec.folder,'response.json')))).not.toContain('private-url');
  expect(project('v118').provenance.mode).toBe('stub-offline');
},15000);

it('retains completed downloads on invalid receipts and refuses to resend on resume',()=>{
  for(const profile of ['unsafe','ambiguous']){
    const args=['--stage','generate','--resume'];
    expect(run(profile,...args).status).toBe(1);
    const dir=join(root,profile,'.p7a-cache','generate','source');
    expect(readdirSync(dir).some(d=>existsSync(join(dir,d,'image.jpg')))).toBe(true);
    expect(run(profile,...args).status).toBe(1);
    expect(calls(profile).filter(v=>v==='t2i')).toHaveLength(1);
  }
});

it('distinguishes editor drift from an expired sign-in',()=>{
  expect(JSON.parse(run('drift').stderr).code).toBe('GFLOW_UI_SELECTOR_DRIFT');
});

it('exercises I2I once on clean input without replacing a clean backing or resending',()=>{
  const args=['--verify-i2i','--resume','--auto-editor'];
  const r=success(run('clean',...args));
  expect(r.gflowCallCount).toEqual({t2i:1,layers:2,i2i:1});
  expect(r.i2iCheck.applied).toBe(false);
  expect(r.i2iCheck.changed).toBe(true);
  expect(layer('clean','hair_left').backingAudit.inpaintTriggered).toBe(false);
  expect(success(run('clean',...args)).gflowCallCount).toEqual({t2i:0,layers:0,i2i:0});
  expect(calls('clean')).toEqual(['status','t2i','layers','layers','i2i']);
},15000);

it('plans the end-to-end run offline and never starts the browser on dry-run',()=>{
  const r=success(run('e2eplan','--end-to-end','--verify-i2i','--dry-run'));
  expect(r.plan.at(-1)).toBe('verify-layered-isolation.mjs');
  expect(existsSync(join(root,'e2eplan.log'))).toBe(false);
});

it('restores after a generation failure and recovers a pending restoration before a cached run',()=>{
  const result=python(['-c',String.raw`
import runpy,sys
from pathlib import Path
from types import SimpleNamespace
ns=runpy.run_path(sys.argv[1])
main=ns["main"]
state=main.__globals__
out=Path(sys.argv[2])/"recovery"
marker=out/".p7a-cache"/"restore-editor.json"
marker.parent.mkdir(parents=True)
args=SimpleNamespace(out_dir=out,gflow_stub=None,profile="demo",project="demo",
                     source_media_id=None,auto_editor=True,end_to_end=False,dry_run=False,stage="all")
state["arguments"]=lambda:args
events=[]
def preflight(flow):
    events.append("auth")
    flow.real_version="0.118.0"
def select(flow,action):
    events.append(action)
    assert action=="restore" and flow.marker==marker
    marker.unlink()
state["Flow"].preflight=preflight
state["Flow"].select_editor=select
def fail(flow):
    preflight(flow)
    marker.touch()
    raise ValueError("generation failed")
state["execute"]=fail
try:
    main()
except ValueError as error:
    assert str(error)=="generation failed"
assert events==["auth","restore"] and not marker.exists()
events.clear()
marker.touch()
def cached(flow):
    events.append("cache")
    return {"ok":True}
state["execute"]=cached
assert main()["ok"] and events==["auth","restore","cache"] and not marker.exists()
`,script,root]);
  expect(result.status,result.stderr).toBe(0);
});

it('runs serial Nano3, maps shuffled unnamed layers, registers and inpaints only dirty regions', () => {
  const result = success(run('full'));
  expect(calls('full')).toEqual(['status', 't2i', 'layers', 'layers', 'i2i', 'i2i']);
  expect(result.gflowCallCount).toEqual({ t2i: 1, layers: 2, i2i: 2 });
  const p = read(result.projectPath);
  expect(p.schemaVersion).toBe('3.7.7-layered-wallpaper-v1');
  expect(p.provenance.mode).toBe('stub-offline');
  expect(Math.max(...p.layers.map((l: { registrationResidualPx: number }) => l.registrationResidualPx))).toBeLessThanOrEqual(1.5);
  expect(result.zeroMotionMad).toBeLessThan(3);
  expect(p.layers).toHaveLength(7);
  expect(p.isolationRois).toHaveLength(4);
  for (const side of ['left', 'right']) {
    const hair = layer('full', 'hair_' + side);
    expect(hair.holeAudit.interiorHoleCount).toBe(1);
    expect(hair.holeAudit.interiorHolePixels).toBeGreaterThan(3000);
    expect(hair.holeAudit.filledHoleRisk).toBe(false);
    expect(hair.motion).toMatchObject({ kind: 'ribbon_chain', segments: 6 });
    expect(hair.anchor.parentLayerId).toBe('subject_body');
    const pendant = layer('full', 'pendant_' + side);
    expect(pendant.motion.kind).toBe('pendulum_rigid');
    expect(pendant.anchor.pivotPx[1]).toBe(78);
    expect(pendant.anchor.tipPx[1]).toBe(154);
    expect(pendant.backingAudit).toMatchObject({ status: 'INPAINTED_CLEAN', maxAllowedSwingScale: 1 });
  }
  expect(layer('full', 'hair_left').backingAudit.status).toBe('INPAINTED_CLEAN');
  expect(layer('full', 'hair_right').backingAudit.status).toBe('VERIFIED_CLEAN');
  success(python(['-c', String.raw`
from PIL import Image
from pathlib import Path
import sys,json
root = Path(sys.argv[1])
p = json.loads((root/"layered-wallpaper.json").read_text(encoding="utf8"))
images = {l["id"]:Image.open(root/l["imagePath"]).convert("RGBA") for l in p["layers"]}
assert Image.open(root/"p7a_pipeline_layers_sheet.png").width == 1440
original = Image.open(next((root/".p7a-cache"/"decompose").rglob("*.jpeg"))).convert("RGBA")
assert original.crop((0,0,16,16)).tobytes() == images["background_clean"].crop((0,0,16,16)).tobytes()
for roi in p["isolationRois"]:
    assert roi["samplePointsPx"]
    for x,y in roi["samplePointsPx"]:
        assert images[roi["targetLayerId"]].getpixel((x,y))[3] == 0
        body = images["subject_body"].getpixel((x,y))
        if roi["kind"] == "cheek_static":
            assert body[3] == 255 and body[0] >= body[1] > body[2]
        else:
            assert body[3] == 0 and images["background_clean"].getpixel((x,y))[3] == 255
print("{}")
`, join(root, 'full')]));
}, 15000);

it('resumes after cookie expiry on the second round and reuses every completed call', () => {
  const failed = run('retry');
  expect(failed.status).toBe(1);
  expect(JSON.parse(failed.stderr).code).toBe('GFLOW_AUTH_EXPIRED');
  expect(success(run('retry', '--resume')).gflowCallCount).toEqual({ t2i: 0, layers: 1, i2i: 2 });
  expect(layer('retry', 'hair_left').backingAudit.status).toBe('INPAINTED_CLEAN');
  const prior = calls('retry');
  expect(success(run('retry', '--resume')).gflowCallCount).toEqual({ t2i: 0, layers: 0, i2i: 0 });
  expect(calls('retry')).toEqual(prior);
}, 15000);

it('blocks stale auth and successful-exit login redirects without publishing a project', () => {
  for (const profile of ['expired', 'redirect']) {
    const result = run(profile);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject({ ok: false, code: 'GFLOW_AUTH_EXPIRED' });
    expect(existsSync(join(root, profile, 'layered-wallpaper.json'))).toBe(false);
  }
  expect(calls('expired')).toEqual(['status']);
}, 15000);

it('limits skipped repairs, flags solid hair and reports absent optional parts for an external image', () => {
  const image = success(run('input', '--stage', 'generate', '--prompt', 'offline')).sourceImagePath;
  const result = success(run('solid', '--skip-inpaint', '--image', image));
  expect(calls('solid')).toEqual(['status', 'layers', 'layers']);
  expect(layer('solid', 'hair_left').backingAudit).toMatchObject({
    status: 'NEEDS_INPAINT', maxAllowedSwingScale: .25, inpaintTriggered: false,
  });
  expect(layer('solid', 'hair_left').holeAudit.filledHoleRisk).toBe(true);
  expect(result.warnings).toContain('Missing layer: pendant_left');
  expect(layer('solid', 'pendant_left')).toBeUndefined();
  expect(layer('solid', 'foreground_deco')).toBeUndefined();
}, 15000);

it('retests the actual patch and limits a dirty i2i result', () => {
  success(run('still_dirty'));
  const audit = layer('still_dirty', 'hair_left').backingAudit;
  expect(audit.status).toBe('NEEDS_INPAINT');
  expect(audit.maxAllowedSwingScale).toBeLessThanOrEqual(.25);
  expect(audit.inpaintTriggered).toBe(true);
}, 15000);

it('makes no calls or output on dry-run and returns JSON on argument errors', () => {
  expect(success(run('plan', '--dry-run')).dryRun).toBe(true);
  expect(existsSync(join(root, 'plan.log'))).toBe(false);
  expect(existsSync(join(root, 'plan'))).toBe(false);
  const failed = run('bad', '--skip-inpaint', '--force-inpaint');
  expect(failed.status).toBe(1);
  expect(JSON.parse(failed.stderr).code).toBe('INVALID_ARGUMENT');
});

it('links the twelfth issue and rule while preserving historical entries', () => {
  const ledger = read('docs/v37/knowledge/scene-motion-error-ledger.json');
  expect(ledger.issues).toHaveLength(12);
  expect(ledger.rules).toHaveLength(12);
  expect(ledger.issues[11]).toMatchObject({ id: 'SM-ERR-12', promotedRuleId: 'SM-RULE-12' });
  expect(ledger.rules[11]).toMatchObject({ id: 'SM-RULE-12', refIssues: ['SM-ERR-12'] });
});
