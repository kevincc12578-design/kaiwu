import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { executePlan } from '../../../scripts/v37/colab/decompose-seethrough.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'kw37-bridge-'));
const imagePath = resolve('assets/v37/editorial/scene-motion/cherry-kiss-master.png');
const depthPath = resolve('assets/v37/editorial/scene-motion/cherry-kiss-depth.png');
const projectPath = resolve('assets/v37/editorial/scene-motion/cherry-kiss-project.json');
const worker = resolve('scripts/v37/colab/depth_worker.py');
const script = resolve('scripts/v37/colab/decompose-seethrough.mjs');
const tool = 'kaiwu_scene_motion_render';
const outDir = join(scratch, 'plan');
const kaiwu = [process.env.KAIWU_STUDIO_BIN, resolve('cpp/bin/kaiwu.exe')].find(path => path && existsSync(path));
const env: NodeJS.ProcessEnv = { ...process.env, KAIWU_V37_MCP: '1', KAIWU_REPO_ROOT: process.cwd(),
  KAIWU_DATA_DIR: join(scratch, 'data'), KAIWU_TRUST_ROOT_DIR: join(scratch, 'trust'),
  PATH: scratch + delimiter + process.env.PATH, PYTHONUTF8: '1' };
delete env.KAIWU_RUNTIME_MODULE;
beforeAll(() => {
  for (const name of ['colab', 'gflow'])
    writeFileSync(join(scratch, name + (process.platform === 'win32' ? '.exe' : '')), '', { mode: 0o700 });
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function run(file: string, args: string[], input = '', overrides: NodeJS.ProcessEnv = {}) {
  return spawnSync(file, args, { encoding: 'utf8', input, env: { ...env, ...overrides }, timeout: 15000, windowsHide: true });
}
function ok(response: ReturnType<typeof run>) {
  expect(response.status, response.stderr || String(response.error)).toBe(0);
  return JSON.parse(response.stdout);
}

describe('offline depth', () => {
  // These cases launch several isolated interpreters. Allow for Windows cold starts
  // under the full editorial suite while retaining the timeout on each child.
  it('checks Sobel alignment and contrast and rejects corrupt, black and shifted maps', { timeout: 20000 }, () => {
    const test = join(scratch, 'edges.png');
    const black = join(scratch, 'black.png');
    const shifted = join(scratch, 'shift.png');
    const bad = join(scratch, 'bad.png');
    writeFileSync(bad, 'broken');
    expect(run('python', ['-B', '-c', [
      'import sys', 'from PIL import Image', 'im=Image.new("L",(64,64))', 'im.save(sys.argv[2])',
      'im.paste(230,(12,0,64,64))', 'im.save(sys.argv[1])',
      'im.paste(0,(0,0,40,64))', 'im.save(sys.argv[3])',
    ].join('\n'), test, black, shifted]).status).toBe(0);
    const verify = (depth: string, source = test) => run('python',
      ['-B', worker, '--verify-depth', '--input', source, '--depth', depth]);
    expect(ok(verify(test)).edgeAlignmentScore).toBe(1);
    const stats = ok(verify(depthPath, imagePath));
    expect(stats.stdDev).toBeCloseTo(69.753, 2);
    expect(stats.edgeAlignmentScore).toBeGreaterThan(0.6);
    expect(run('python', ['-B', '-c', 'from PIL import Image, ImageChops; import sys; ' +
      'ImageChops.offset(Image.open(sys.argv[1]),200,0).save(sys.argv[2])', depthPath, shifted]).status).toBe(0);
    expect(verify(shifted, imagePath).stderr).toContain('INVALID_DEPTH_MAP');
    for (const path of [black, shifted, bad]) {
      const result = verify(path);
      expect(result.status).toBe(1);
      expect(JSON.parse(result.stderr).error.code).toBe('INVALID_DEPTH_MAP');
    }
  });

  const dry = (...args: string[]) => run(process.execPath,
    [script, '--dry-run', '--input', imagePath, '--out', outDir, ...args]);
  it.each(['auto', 'gflow-nano-pro', 'colab-depth-anything'])('plans %s with no side effects', provider => {
    const { plan } = ok(dry('--depth-provider', provider));
    expect(plan).toMatchObject({ includeDepthMap: true, depthProvider: provider, depthOnly: false });
    expect(plan.commands.flat()).toContain('--verify-pack');
    expect(plan.commands.flat()).toContain('--verify-depth');
    expect(plan.commands.flat()).toContain(provider === 'gflow-nano-pro' ? 'nano-pro' : 'KW_DEPTH=/content/depth.png');
    const only = ok(dry('--include-depth', '--depth-only', '--depth-provider', provider));
    expect(only.needsColab).toBe(provider === 'colab-depth-anything');
    expect(only.commands.flat()).not.toContain('--verify-pack');
    for (const path of [outDir, plan.config, plan.stage, only.stage]) expect(existsSync(path)).toBe(false);
  });
  it('can disable depth and rejects invalid controls', { timeout: 15000 }, () => {
    expect(ok(dry('--no-include-depth')).commands.flat()).not.toContain('--verify-depth');
    expect(dry('--depth-provider', 'unlisted').status).toBe(1);
    expect(dry('--include-depth=false', '--depth-only').status).toBe(1);
  });
  it.each(['colab-depth-anything', 'gflow-nano-pro'])('verifies and publishes a fixture from %s offline', async provider => {
    const { plan } = ok(dry('--depth-only', '--depth-provider', provider, '--gpu', 'T4'));
    plan.config = join(scratch, provider + '-config', 'sessions.json');
    plan.out = join(scratch, provider);
    const digest = createHash('sha256').update(readFileSync(depthPath)).digest('hex');
    // Replace only the network steps. The real local verifier must accept the staged PNG.
    const result = await executePlan(plan, async (args: string[]) => {
      if (args.includes('--verify-depth')) {
        const check = run('python', args.slice(1));
        expect(check.status, check.stderr).toBe(0);
        return check.stdout;
      }
      if (args.includes('nano-pro')) copyFileSync(depthPath, args[args.indexOf('--out-file') + 1]!);
      else if (args[3] === 'exec') return 'KW_DEPTH_SHA256=' + digest;
      else if (args[3] === 'download') copyFileSync(depthPath, args.at(-1)!);
      else expect(['new', 'upload', 'stop']).toContain(args[3]);
      return '';
    });
    expect(result).toMatchObject({ ok: true, depthSource: provider, depthMapPath: join(plan.out, 'depth.png') });
    expect(createHash('sha256').update(readFileSync(result.depthMapPath)).digest('hex')).toBe(result.depthMap.sha256);
    expect(existsSync(plan.stage)).toBe(false);
  });
});

describe.runIf(process.platform === 'win32')('native D3D11 motion bridge', () => {
  beforeAll(() => expect(kaiwu, 'Build C++20 kaiwu.exe (pnpm build:cpp) and/or set KAIWU_STUDIO_BIN').toBeTruthy());
  const motion = (...args: string[]) => run(kaiwu!, ['scene-motion', ...args, '--json']);
  function inspect(result: Record<string, unknown>) {
    expect(result).toMatchObject({ ok: true, isHardwareGpu: 1, width: 1280, height: 720 });
    expect(result.adapterName).toMatch(/Radeon RX 6800 XT/i);
  }
  function checkDepth(file: string) {
    const decoded = run('python', ['-B', '-c', [
      'from PIL import Image, ImageStat', 'import sys', 'im=Image.open(sys.argv[1],formats=("PNG",))',
      'assert im.size==(1280,720) and ImageStat.Stat(im.convert("L")).stddev[0]>1',
    ].join('\n'), file]);
    expect(decoded.status, decoded.stderr).toBe(0);
  }
  it('executes CLI actions and rejects missing sources, absent engines and unsafe actions', () => {
    inspect(ok(motion('inspect', '--project', projectPath)));
    const png = join(scratch, '深度 cli.png');
    expect(ok(motion('gen-depth', '--image', imagePath, '--out', png)).out).toBe(png);
    checkDepth(png);
    expect(ok(motion('wallpaper-dry-run', '--project', projectPath))).toMatchObject({ ok: true, dryRun: true });
    expect(motion('inspect', '--project', join(scratch, 'missing.json')).stderr).toContain('INPUT_NOT_FOUND');
    expect(motion('wallpaper', '--project', join(scratch, 'missing.json')).status).not.toBe(0);
    expect(run(kaiwu!, ['scene-motion', 'inspect', '--project', projectPath], '',
      { KAIWU_REPO_ROOT: join(scratch, 'empty'), KAIWU_MOTION_BIN: '' }).stderr).toContain('CPP_ENGINE_NOT_FOUND');
  }, 15000);

  it.each(['Native', 'TS'])('checks %s stdio discovery, native rendering and offline depth routing', backend => {
    const png = join(scratch, backend + '.png');
    const call = (args: object, name = tool) => ({ method: 'tools/call', params: { name, arguments: args } });
    const requests = [
      { method: 'tools/list' },
      call({ action: 'inspect', projectPath }),
      call({ action: 'gen-depth', imagePath, outPath: png }),
      call({ action: 'wallpaper-dry-run', projectPath }),
      call({ action: 'render-frames', projectPath, outDir: join(scratch, backend) }),
      call({ action: 'inspect', projectPath: join(scratch, 'missing.json') }),
      call({ action: 'inspect', projectPath, extra: '--restore' }),
      call({ action: 'render-video', projectPath, fps: 121, outPath: join(scratch, 'bad.mp4') }),
      call({ imagePath, outDir, depthOnly: true, depthProvider: 'gflow-nano-pro', dryRun: true }, 'kaiwu_live2d_decompose'),
      call({ imagePath, outDir, includeDepthMap: false, dryRun: true }, 'kaiwu_live2d_decompose'),
      call({ imagePath, outDir, depthProvider: 'unknown', dryRun: true }, 'kaiwu_live2d_decompose'),
    ];
    const input = requests.map((r, id) => JSON.stringify({ jsonrpc: '2.0', id, ...r }) + '\n').join('');
    const reply = backend === 'Native' ? run(kaiwu!, ['mcp', '--standalone'], input)
      : run(process.execPath, ['--import', 'tsx', 'packages/mcp-server/src/cli.ts', 'mcp'], input);
    expect(reply.status, reply.stderr).toBe(0);
    const results = reply.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line))
      .sort((a, b) => a.id - b.id).map(r => r.result);
    expect(results, reply.stderr).toHaveLength(requests.length);
    expect(results[0].tools).toHaveLength(22);
    expect(results[0].tools).toContainEqual(expect.objectContaining({ name: tool, annotations: { readOnlyHint: false },
      inputSchema: expect.objectContaining({ additionalProperties: false }) }));
    inspect(results[1].structuredContent);
    expect(results[2].structuredContent.out).toBe(png);
    checkDepth(png);
    expect(results[3].structuredContent).toMatchObject({ ok: true, dryRun: true, progmanFound: true });
    const frame = results[4].structuredContent.frames[0];
    expect(frame).toMatchObject({ timeSec: 0, isHardwareGpu: 1 });
    expect(readFileSync(frame.path).subarray(1, 4).toString()).toBe('PNG');
    expect(JSON.parse(results[5].content[0].text).error.code).toBe('INPUT_NOT_FOUND');
    for (const id of [5, 6, 7, 10]) expect(results[id].isError).toBe(true);
    expect(results[8].structuredContent.plan).toMatchObject({ depthOnly: true, depthProvider: 'gflow-nano-pro' });
    expect(results[9].structuredContent.includeDepthMap).toBe(false);
    expect(existsSync(outDir)).toBe(false);
  }, 20000);
});
