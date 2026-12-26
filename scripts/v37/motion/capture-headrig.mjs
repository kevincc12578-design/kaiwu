import { chromium } from 'playwright-core';
import { tsImport } from 'tsx/esm/api';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { basename, dirname } from 'node:path';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const repoDir = resolve(repo);
const parentDir = dirname(repoDir);
const buildRoot = basename(repoDir) === 'ctrl-kw37' &&
  (existsSync(join(parentDir, '.git')) || existsSync(join(parentDir, 'package.json')))
  ? join(parentDir, 'build') : join(repoDir, 'build');
const { values } = parseArgs({ options: { 'out-dir': { type: 'string' } } });
const out = resolve(values['out-dir'] ?? join(buildRoot, 'Kaiwu-v3.7-Generative-P4/headrig-video'));
await mkdir(out, { recursive: true });
const src = join(repo, 'packages/live2d-runtime/src');
const { build } = await import(
  pathToFileURL(createRequire(join(repo, 'apps/workbench/package.json')).resolve('vite')).href
);
const {
  HEADRIG_EXPRESSION_PRESETS: poses,
  createHeadRigPreset,
} = await tsImport(pathToFileURL(join(src, 'headrig-presets.ts')).href, import.meta.url);
const projects = [
  createHeadRigPreset(),
  createHeadRigPreset('silver-frost'),
];
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  build: { write: false, lib: { entry: join(src, 'headrig-stage.ts'), formats: ['iife'], name: 'HeadRig' } },
});
const files = ['headrig_showcase_60fps.mp4', 'headrig_two_characters_60fps.mp4'];
const report = { ok: false, projects, errors: [], videos: [] };
const browser = await chromium.launch({ channel: 'chrome' });
let encoder;
try {
  report.chrome = browser.version();
  const page = await browser.newPage({ offline: true });
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  page.on('request', (r) => report.errors.push(r.url()));
  await page.addScriptTag({ content: bundle[0].output[0].code });
  report.backends = await page.evaluate(
    async ({ projects, poses }) => {
      const stages = projects.map((p) =>
        window.HeadRig.mountHeadRigStage(document.createElement('canvas'), p),
      );
      await Promise.all(stages.map((s) => s.ready));
      const pair = document.createElement('canvas');
      pair.width = 1440;
      pair.height = 720;
      const ctx = pair.getContext('2d', { alpha: false });
      // Frame, yaw, pitch, roll and facial key. Hand the solver exactly one fixed step per sample.
      const keys = [
        [0, 0, 0, 0],
        [38, -1, 0.1, 0],
        [98, 1, -0.08, 0],
        [128, 0.1, 1, 0],
        [162, -0.12, -1, 0],
        [181, -0.22, 0, 0.1],
        [195, -0.3, 0.1, 0.22, 'wink-l'],
        [211, 0, 0, 0],
        [226, 0.32, 0.1, -0.22, 'wink-r'],
        [242, 0.14, 0.14, 0],
        [252, -.1, .1, .1, 'vowel-a'],
        [263, -.15, .15, .12, 'vowel-i'],
        [274, -.2, .2, .15, 'vowel-u'],
        [280, -.18, .2, .16, 'vowel-e'],
        [286, -0.11, 0.09, 0, 'happy-fang'],
        [309, 0.13, -0.15, -0.12, 'vowel-o'],
        [336, 0.3, 0.14, 0.06, 'happy-fang'],
        [370, -0.29, -0.1, 0.21, 'smug-skew'],
        [393, -0.2, 0.06, -0.5],
        [407, 0.04, 0.1, 1, 'happy-fang'],
        [440, 0.21, 0.16, 1, 'happy-fang'],
        [480, 0, 0, 0],
      ];
      window.renderMs = [[], []];
      window.frameAt = (n) => {
        const j = keys.findIndex((k) => k[0] > n),
          a = keys[j - 1],
          b = keys[j];
        const u = (n - a[0]) / (b[0] - a[0]),
          t = u * u * (3 - 2 * u),
          mix = (x, y) => x + (y - x) * t;
        const p = {},
          left = poses[a[4] ?? 'neutral'],
          right = poses[b[4] ?? 'neutral'];
        for (const k of new Set([...Object.keys(left), ...Object.keys(right)])) p[k] = mix(left[k] ?? 0, right[k] ?? 0);
        p.angleX = mix(a[1], b[1]);
        p.angleY = mix(a[2], b[2]);
        p.angleZ = mix(a[3], b[3]);
        p.bodyAngleX = .46 * p.angleX;
        p.bodyAngleY = .36 * p.angleY;
        p.bodyAngleZ = .42 * p.angleZ;
        p.eyeBallX = 0.69 * p.angleX + 0.21 * Math.sin(n * 0.053);
        p.eyeBallY = 0.63 * p.angleY + 0.17 * Math.sin(n * 0.042);
        stages.forEach((s, i) => {
          s.renderFrame(p, s.stepPhysics(1 / 60, p));
          if (n >= 30) window.renderMs[i].push(s.telemetry.lastFrameMs);
          ctx.drawImage(s.canvas, 720 * i, 0);
        });
        return pair.toDataURL('image/png').split(',')[1];
      };
      return stages.map((s) => s.telemetry.backend);
    },
    { projects, poses },
  );
  assert.deepEqual(report.backends, ['webgl2', 'webgl2']);
  encoder = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      '60',
      '-i',
      'pipe:0',
      '-filter_complex',
      '[0:v]split=2[both][left];[left]crop=720:720:0:0[solo]',
      ...files.flatMap((file, i) => [
        '-map',
        i ? '[both]' : '[solo]',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '14',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        join(out, file),
      ]),
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const closed = once(encoder, 'close');
  encoder.stdin.on('error', (e) => report.errors.push(e.message));
  for (let n = 0; n < 480; n++) {
    const png = Buffer.from(await page.evaluate((n) => window.frameAt(n), n), 'base64');
    if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain');
  }
  encoder.stdin.end();
  report.warmRenderSubmissionMs = await page.evaluate(() => window.renderMs.map((xs) => {
    xs.sort((a, b) => a - b);
    return { samples: xs.length, mean: xs.reduce((a, b) => a + b, 0) / xs.length, p95: xs[Math.ceil(.95 * xs.length) - 1] };
  }));
  assert.equal((await closed)[0], 0);
  for (const file of files) {
    const path = join(out, file);
    const run = (cmd, args) =>
      execFileSync(cmd, ['-v', 'error', ...args], { windowsHide: true, encoding: 'utf8' });
    const stream = JSON.parse(run('ffprobe', ['-show_streams', '-of', 'json', path])).streams[0];
    const hashes = run('ffmpeg', ['-i', path, '-f', 'framemd5', '-'])
      .split(/\r?\n/)
      .filter((l) => /^\d/.test(l))
      .map((l) => l.split(',').at(-1).trim());
    const frames = hashes.length,
      unique = new Set(hashes).size;
    report.videos.push({
      file,
      width: stream.width,
      height: stream.height,
      codec: stream.codec_name,
      fps: stream.avg_frame_rate,
      duration: stream.duration,
      frames,
      unique,
    });
    assert.equal(stream.codec_name, 'h264');
    assert.equal(stream.avg_frame_rate, '60/1');
    assert.equal(+stream.duration, 8);
    assert.equal(frames, 480);
    assert.equal(unique, 480);
  }
  assert.deepEqual(report.errors, []);
  report.ok = true;
} finally {
  if (encoder?.exitCode === null) encoder.kill();
  await browser.close();
  await writeFile(join(out, 'capture-headrig-report.json'), JSON.stringify(report, null, 2));
  console.log(report.videos);
}
