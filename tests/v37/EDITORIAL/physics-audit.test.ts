import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const scratch = mkdtempSync(join(tmpdir(), 'kw37-physics-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const script = resolve('scripts/v37/assets/restore-part-pixels.py');
const engine = resolve('native/kaiwu-motion-engine/bin/kaiwu_motion.exe');
const projectPath = resolve('assets/v37/editorial/scene-motion/cherry-kiss-project.json');
const cli = [process.env.KAIWU_STUDIO_BIN, resolve('cpp/bin/kaiwu.exe')].find(p => p && existsSync(p));
const env: NodeJS.ProcessEnv = { ...process.env, PYTHONUTF8: '1', KAIWU_MOTION_BIN: engine,
  KAIWU_REPO_ROOT: process.cwd(), KAIWU_V37_MCP: '1', KAIWU_DATA_DIR: join(scratch, 'data'),
  KAIWU_TRUST_ROOT_DIR: join(scratch, 'trust') };
delete env.KAIWU_RUNTIME_MODULE;

function run(file: string, args: string[], input = '', overrides: NodeJS.ProcessEnv = {}) {
  return spawnSync(file, args, { input, cwd: process.cwd(), env: { ...env, ...overrides },
    windowsHide: true, encoding: 'utf8', timeout: 15000 });
}

function stdout(r: ReturnType<typeof run>) {
  expect(r.status, r.stderr || String(r.error)).toBe(0);
  return r.stdout.trim();
}

function python(source: string, ...args: string[]) {
  return stdout(run('python', ['-B', '-c', source, ...args]));
}

describe('part restoration', () => {
  it('restores only visible owners, preserves feathering and detects shared contours with either backend', () => {
    python(String.raw`
import sys, os
from PIL import Image
os.chdir(sys.argv[1])
master = Image.new("RGBA", (64, 64), (235, 147, 69, 255))
master.save("source.png")
back = Image.new("RGBA", master.size, (30, 50, 60, 255))
back.paste((240, 0, 0, 255), (16, 16, 48, 48))
back.save("back.png")
front = Image.new("RGBA", master.size)
front.paste((12, 255, 44, 255), (16, 16, 48, 48))
front.putpixel((20, 20), (12, 255, 44, 220))
front.putpixel((15, 20), (12, 255, 44, 100))
front.save("front.png")
`, scratch);
    const file = (name: string) => join(scratch, name + '.png');
    const args = [script, '--source', file('source'), '--parts', [file('back'), file('front')].join(','),
      '--out-dir', join(scratch, 'restored'), '--overlap-png', file('overlap'),
      '--overlap-report', join(scratch, 'report.json')];
    const fallback = 'import sys, runpy; sys.modules["numpy"]=None; sys.argv=sys.argv[1:]; runpy.run_path(sys.argv[0], run_name="__main__")';
    const dry = JSON.parse(stdout(run('python', ['-B', '-c', fallback, ...args, '--dry-run'])));
    expect(existsSync(join(scratch, 'restored'))).toBe(false);
    expect(existsSync(file('overlap'))).toBe(false);
    const report = JSON.parse(stdout(run('python', ['-B', ...args])));
    expect(report).toEqual(JSON.parse(readFileSync(join(scratch, 'report.json'), 'utf8')));
    expect(report).toEqual({ ...dry, reportPng: file('overlap') });
    expect(report.compositeIoU).toBe(1);
    expect(report.restoredPixelCounts).toEqual([3072, 1024]);
    expect(report.overlapPairs[0].overlapPixels).toBeGreaterThan(0);
    expect(report.overlapPairs[0].overlapPixels).toBeLessThan(1024);
    const mae = python(String.raw`
import os, sys
from PIL import Image, ImageChops, ImageStat
os.chdir(sys.argv[1])
back, front = [Image.open("restored/"+name+".png") for name in ("back","front")]
assert back.getpixel((22,22)) == (240,0,0,255)
assert front.getpixel((20,20)) == (235,147,69,220)
assert front.getpixel((15,20)) == (12,255,44,100)
assert Image.open("overlap.png").getpixel((16,16)) == (255,0,255,255)
delta = ImageChops.difference(Image.alpha_composite(back, front), Image.open("source.png"))
print(sum(ImageStat.Stat(delta.convert("RGB")).mean)/3)
`, scratch);
    expect(Number(mae)).toBeLessThan(.5);
  }, 15000);

  it('aligns a common fractional offset only when silhouette error improves', () => {
    const source = join(scratch, 'shifted.png'), part = join(scratch, 'part.png');
    python([
      'import sys', 'from PIL import Image',
      'p=Image.new("RGBA",(48,48))', 'p.paste((10,20,30,255),(8,8,40,40))', 'p.save(sys.argv[1])',
      'p.transform(p.size,Image.Transform.AFFINE,(1,0,-.5,0,1,0),Image.Resampling.BILINEAR).save(sys.argv[2])',
    ].join('\n'), part, source);
    const report = JSON.parse(stdout(run('python', ['-B', script, '--source', source, '--parts', part,
      '--out-dir', join(scratch, 'aligned')])));
    expect(report.registrationOffset).toEqual([.5, 0]);
    expect(report.compositeIoU).toBe(1);
  });

  it('rejects corrupt and mismatched parts before writing', () => {
    const bad = join(scratch, 'broken.png'), small = join(scratch, 'tiny.png');
    writeFileSync(bad, 'invalid');
    python('import sys; from PIL import Image; Image.new("RGBA",(2,2)).save(sys.argv[1])', small);
    const out = join(scratch, 'invalid');
    for (const [file, code] of [[small, 'SIZE_MISMATCH'], [bad, 'INVALID_IMAGE']] as const) {
      const reply = run('python', ['-B', script, '--source', resolve('assets/v37/editorial/scene-motion/eye-iris.png'),
        '--parts', file, '--out-dir', out]);
      expect(reply.status).toBe(1);
      expect(reply.stderr).toContain(code);
      expect(existsSync(out)).toBe(false);
    }
  });
});

describe.runIf(process.platform === 'win32')('native audit-sheet', () => {
  function checkSheet(path: string) {
    python(String.raw`
import sys
from PIL import Image
im = Image.open(sys.argv[1], formats=("PNG",))
im.load()
assert im.size == (1600,900)
def cell(i):
    x, y = i%4*400, i//4*300
    return im.crop((x+1,y+27,x+399,y+299)).tobytes()
assert len(set(cell(i) for i in range(12))) >= 10
`, path);
  }

  it('renders twelve indexed panels on hardware and WARP with a separate impulse opt-in', () => {
    for (const mode of ['all', 'face']) {
      const out = join(scratch, mode + '.png');
      const args = ['audit-sheet', '--project', projectPath, '--out', out];
      if (mode === 'face') args.push('--mode', mode, '--force-warp');
      const report = JSON.parse(stdout(run(engine, args)));
      expect(report).toMatchObject({ ok: true, out, mode, gridCols: 4, gridRows: 3, isHardwareGpu: +(mode === 'all') });
      expect(report.panels).toHaveLength(12);
      if (mode === 'all' && /RX 6800 XT/i.test(report.adapterName)) expect(report.elapsedMs).toBeLessThanOrEqual(1000);
      checkSheet(out);
    }
    const frames = ['render-frames', '--project', projectPath, '--times', '0,0.15,6', '--out-dir'];
    const render = (name: string, ...extra: string[]) => JSON.parse(stdout(run(engine,
      [...frames, join(scratch, name), ...extra]))).frames.map((frame: { path: string }) => readFileSync(frame.path));
    const plain = render('plain'), stop = render('stop', '--physics-impulse');
    expect(plain[0].equals(plain[2])).toBe(true);
    expect(plain[1].equals(stop[1])).toBe(false);
  }, 20000);

  it.each(['Native', 'TS'])('runs %s stdio audit-sheet and preserves 22/10 discovery', backend => {
    expect(cli, 'Build C++20 kaiwu.exe (pnpm build:cpp) first').toBeTruthy();
    const native = backend === 'Native';
    const outPath = join(scratch, '质检 ' + backend + '.png');
    const mode = native ? 'gaze' : 'parallax';
    const name = 'kaiwu_scene_motion_render';
    const request = (m: string) => ({ method: 'tools/call', params: { name,
      arguments: { action: 'audit-sheet', mode: m, projectPath, outPath } } });
    const legacy = join(scratch, 'legacy.mjs');
    writeFileSync(legacy, 'export default {};');
    function rpc(full: boolean) {
      const messages: object[] = [{ method: 'tools/list' }];
      if (full) messages.push(request(mode), request('unknown'));
      const input = messages.map((msg, id) => JSON.stringify({ jsonrpc: '2.0', id, ...msg }) + '\n').join('');
      const response = run(native ? cli! : process.execPath,
        native ? ['mcp', '--standalone'] : ['--import', 'tsx', 'packages/mcp-server/src/cli.ts', 'mcp'],
        input, full ? {} : { KAIWU_V37_MCP: '0', KAIWU_RUNTIME_MODULE: legacy, KAIWU_DATA_DIR: join(scratch, 'legacy') });
      return stdout(response).split(/\r?\n/).map(line => JSON.parse(line)).sort((a, b) => a.id - b.id);
    }
    const [list, sheet, invalid] = rpc(true);
    expect(list.result.tools).toHaveLength(22);
    expect(sheet.result.structuredContent).toMatchObject({ ok: true, mode, out: outPath, gridCols: 4, gridRows: 3 });
    expect(invalid.result?.isError || !!invalid.error).toBe(true);
    checkSheet(outPath);
    expect(rpc(false)[0].result.tools).toHaveLength(10);
  }, 20000);
});
