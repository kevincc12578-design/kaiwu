import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { executePlan } from '../../../scripts/v37/colab/decompose-seethrough.mjs';

const root = mkdtempSync(join(tmpdir(), 'kw37-colab-test-'));
const cli = resolve('scripts/v37/colab/decompose-seethrough.mjs');
const worker = resolve('scripts/v37/colab/seethrough_worker.py');
const input = join(root, '原图 one.png');
const out = join(root, 'output');
const stub = join(root, process.platform === 'win32' ? 'colab.exe' : 'colab');
// An inert executable wins the PATH lookup even on hosts with a logged-in Colab CLI.
writeFileSync(stub, '', { mode: 0o700 });
const env = { ...process.env, PATH: root + delimiter + process.env.PATH, PYTHONPYCACHEPREFIX: join(root, 'cache') };
afterAll(() => rmSync(root, { force: true, recursive: true }));

function dry(path: string, ...args: string[]) {
  return spawnSync(process.execPath, [cli, '--input', path, '--out', out, '--dry-run', '--json', ...args],
    { env, encoding: 'utf8', timeout: 10000 });
}

describe('offline See-through pipeline', () => {
  beforeAll(() => {
    const generate = spawnSync('python', ['-B', '-c', [
      'from PIL import Image', 'import sys', 'img = Image.new("RGB", (18, 9), "blue")',
      'for path in sys.argv[1:]: img.save(path)',
    ].join('\n'), input, input + '.jpg', input + '.webp'], { env, encoding: 'utf8' });
    expect(generate.status, generate.stderr).toBe(0);
  });

  it('compiles the worker and verifies PNG, JPEG and WebP by decoding', () => {
    const compile = spawnSync('python', ['-B', '-m', 'py_compile', worker], { env, encoding: 'utf8' });
    expect(compile.status, compile.stderr).toBe(0);
    for (const path of [input, input + '.jpg', input + '.webp']) {
      const reply = dry(path);
      expect(reply.status, reply.stderr).toBe(0);
    }
  }, 20000);

  it('plans unique isolated stores, T4 cleanup and high-compute retention without creating anything', () => {
    const first = JSON.parse(dry(input).stdout);
    const second = JSON.parse(dry(input, '--gpu', 'T4').stdout);
    expect(first.sessionName).toMatch(/^kw37-st-[0-9a-f]{8}$/);
    expect(second.sessionName).not.toBe(first.sessionName);
    expect(first.config).not.toBe(second.config);
    expect(first.plan.gpu).toBe('L4');
    expect(first.finally.action).toBe('retain');
    expect(first.fallback.at(-1)).toBe('T4');
    expect(second.finally.action).toBe('stop');
    expect(second.finally.stop).toEqual([stub, '--config', second.config, 'stop', '-s', second.sessionName]);
    expect(first.commands.slice(0, 4).map((cmd: string[]) => cmd[3])).toEqual(['new', 'upload', 'exec', 'download']);
    expect(first.commands[2]).toContain(worker);
    expect(first.commands[4]).toContain('--verify-pack');
    for (const path of [out, first.config, second.config, first.stage]) expect(existsSync(path)).toBe(false);
    expect(dry(input, '--session', 'existing').status).toBe(1);
  });

  it('rejects missing and truncated input before any upload', () => {
    const corrupt = join(root, 'truncated.png');
    writeFileSync(corrupt, Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));
    for (const path of [join(root, 'missing'), corrupt]) {
      const reply = dry(path);
      expect(reply.status).toBe(1);
      expect(JSON.parse(reply.stderr).error.code).toBe('INVALID_IMAGE');
    }
  });

  it('rejects a mismatched archive checksum before extraction', () => {
    writeFileSync(join(root, 'live2d-parts.tar.gz'), 'truncated');
    const result = spawnSync('python', ['-B', worker, '--verify-pack', '--input', input, '--out-dir', root,
      '--archive-sha256', '0'.repeat(64)], { env, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Archive SHA-256 mismatch');
    expect(existsSync(join(root, 'manifest.json'))).toBe(false);
  });

  it('preserves authentication errors and never stops an unallocated session', async () => {
    const plan = JSON.parse(dry(input, '--gpu', 'T4').stdout).plan;
    plan.config = join(root, 'auth', 'sessions.json');
    const calls: string[] = [];
    await expect(executePlan(plan, async (argv: string[]) => {
      calls.push(argv[3]!);
      throw Object.assign(new Error('Unauthorized'), { code: 'COLAB_AUTH_REQUIRED' });
    })).rejects.toMatchObject({ code: 'COLAB_AUTH_REQUIRED' });
    expect(calls).toEqual(['new']);
  });

  it.each(['L4', 'A100', 'T4'])('handles an exec failure with isolated %s lifecycle', async gpu => {
    const plan = JSON.parse(dry(input, '--gpu', gpu).stdout).plan;
    plan.config = join(root, gpu, 'sessions.json');
    const calls: string[] = [];
    // Inject a recorder only. No subprocess is started by executePlan in this test.
    const run = executePlan(plan, async (argv: string[]) => {
      const command = argv[3]!;
      calls.push(command);
      if (command === 'new' && argv.at(-1) === 'L4') throw Object.assign(new Error('400'), { quota: true });
      if (command === 'exec') throw Object.assign(new Error('failed'), { code: 'COLAB_FAILED' });
      return '';
    });
    const retain = gpu === 'A100';
    await expect(run).rejects.toMatchObject({
      code: 'COLAB_FAILED', details: { session: {
        status: retain ? 'retained' : 'stopped', gpu: retain ? 'A100' : 'T4',
      } },
    });
    expect(calls).toEqual([...(gpu === 'L4' ? ['new'] : []), 'new', 'upload', 'exec', ...(retain ? [] : ['stop'])]);
  });
});
