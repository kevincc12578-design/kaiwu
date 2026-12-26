// Use an empty scratch directory (~2.7 GB per take). Run once per revision/preset:
// node scripts/v37/motion/capture-spring.mjs DIR standard before
// Preserves bottom-up RGBA for lossless comparisons. The reference pass has
// identical time, gaze and parallax. Only the modal offsets are zeroed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { tsImport } from 'tsx/esm/api';

// Add --crown to record the top 170 rows, the final UV field and its rigid
// counterpart. Add --layers to isolate wind, mesh and depth on that path.
const [dir, mode = 'standard', label = mode] = process.argv.slice(2);
const crown = process.argv.includes('--crown'), height = crown ? 170 : 720;
assert(dir && /^[a-z0-9_-]+$/i.test(label), 'Expected output directory, preset and take name');
const load = path => tsImport(new URL('../../../packages/' + path, import.meta.url).href, import.meta.url);
const { createCherryKissSceneMotionPreset } = await load('graphic-engine/src/editorial.ts');
const { PHYSICS_PRESETS, buildStandaloneSceneMotionHtml, buildWallpaperEngineWebPackage } =
  await load('live2d-runtime/src/index.ts');
assert(mode === 'off' || Object.hasOwn(PHYSICS_PRESETS, mode));
const images = {};
for (const key of ['master', 'depth', 'masks', 'blink', 'mouth', 'sclera', 'iris', 'upperLash', 'lowerLash']) {
  const name = key.endsWith('Lash') ? 'eye-' + key.replace('Lash', '-lash') :
    ['sclera', 'iris'].includes(key) ? 'eye-' + key : 'cherry-kiss-' + key;
  images[key] = 'data:image/png;base64,' + await readFile(
    new URL('../../../assets/v37/editorial/scene-motion/' + name + '.png', import.meta.url), 'base64');
}
const project = createCherryKissSceneMotionPreset(images);
project.physics = mode === 'off' ? { ...PHYSICS_PRESETS.standard, enabled: false } : PHYSICS_PRESETS[mode];
const html = buildStandaloneSceneMotionHtml(project);
assert(html === buildWallpaperEngineWebPackage(project, images.master).indexHtml);
await mkdir(dir, { recursive: true });
const file = resolve(dir, label + '.html');
await writeFile(file, html);
const trace = {
  physics: project.physics, htmlSha256: createHash('sha256').update(html).digest('hex'), frames: [],
};
// Normal playback and a slow pan, then two hard stops and gentle vertical motion.
function crownPath(n) {
  if (n < 45) return [0,0];
  if (n < 153) {
    const a = Math.PI*(n-45)/108;
    return [.32*Math.sin(a*2)*Math.sin(a), .16*Math.sin(a)**2];
  }
  if (n < 180) return [0,0];
  if (n < 195) return [.92*((n-180)/15)**2,0];
  if (n < 231) return [.92,0];
  if (n < 246) return [.92-1.84*((n-231)/15)**2,0];
  if (n < 288) return [-.92,0];
  if (n < 336) {
    const a = Math.PI*(n-288)/48;
    return [-.46*(1+Math.cos(a)),.34*Math.sin(2*a)];
  }
  return [0,0];
}
const targets = Array.from({ length: 360 }, (_, n) => {
  if (crown) return crownPath(n);
  if (n <= 30) return [0, 0];
  if (n < 51) return [.92 * ((n - 30) / 21) ** 2, 0];
  if (n <= 126) return [.92, 0];
  if (n < 147) return [.92 - 1.84 * ((n - 126) / 21) ** 2, 0];
  if (n <= 222) return [-.92, 0];
  if (n >= 258) return [0, 0];
  const a = Math.PI * (n - 222) / 36;
  return [-.46 * (1 + Math.cos(a)) + .72 * Math.sin(a) ** 2, -.78 * Math.sin(2 * a)];
});
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1280, height: 720 } });
  const issues = [];
  ctx.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) issues.push(r.url()); });
  const passes = crown ? ['live','field','rigid'] : mode === 'off' ? ['live'] : ['live','ref'];
  if (crown && process.argv.includes('--layers')) passes.push('noWind','noMesh','noDepth');
  for (const pass of passes) {
    const page = await ctx.newPage();
    page.on('pageerror', e => issues.push(String(e)));
    await page.addInitScript(pass => {
      performance.now = () => 0;
      window.requestAnimationFrame = fn => { window.stepFrame = fn; return 1; };
      if (pass === 'live') return;
      const proto = WebGL2RenderingContext.prototype, submit = proto.bufferSubData;
      if (pass !== 'ref') {
        // Probe only. Leave the production UV path intact, and encode source
        // offset relative to the breathing camera as two 12-bit pixel values.
        const shaderSource = proto.shaderSource;
        proto.shaderSource = function (shader, source) {
          if (source.includes('vec3 eyeKit(')) {
            source = source.replace(/}\s*$/, `
              vec2 screen = vec2(gl_FragCoord.x*invSize.x,1.0-gl_FragCoord.y*invSize.y);
              vec2 camera = .5+(screen-.5)/max(1.001,1.045+cameraBreatheAmp*sin(phase))+cameraSwayAmp*drift;
              vec2 code = clamp(floor((uv-camera)/invSize*32.0+2048.5),0.0,4095.0);
              vec2 high = floor(code/16.0);
              vec2 low = code-16.0*high;
              outColor = vec4(high,low.x*16.0+low.y,255.0)/255.0;
            }`);
          }
          shaderSource.call(this,shader,source);
        };
        proto.drawArraysInstanced = () => {};
      }
      if (pass === 'field') return;
      proto.bufferSubData = function (target, offset, data, ...rest) {
        if (target === this.UNIFORM_BUFFER && offset === 0) {
          data = data.slice();
          data.fill(0, 48, 50);
          data.fill(0, 61, 64);
          if (pass === 'noWind') data[13] = 0;
          if (pass === 'noMesh') data.fill(0,128);
          if (pass === 'noDepth') data[8] = 0;
        }
        return submit.call(this, target, offset, data, ...rest);
      };
    }, pass);
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => window.__KAIWU_SCENE_MOTION__.ready);
    const renderer = await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
    });
    trace.renderer = renderer;
    const output = join(dir, label + (pass === 'live' ? '' : '-' + pass) + '.rgba');
    await writeFile(output, '');
    for (let start = 0; start < 360; start += 30) {
      const pending = page.waitForEvent('download');
      const frames = await page.evaluate(({ start, batch, height }) => {
        const gl = document.querySelector('canvas').getContext('webgl2');
        const pixels = new Uint8Array(1280 * height * 4), parts = [], frames = [];
        const u = new Float32Array(64);
        for (const [i, [x, y]] of batch.entries()) {
          window.dispatchEvent(new PointerEvent('pointermove', { clientX: (x+1)*640, clientY: (y+1)*360 }));
          window.stepFrame((start+i) * 1000/60);
          gl.getBufferSubData(gl.UNIFORM_BUFFER, 0, u);
          gl.readPixels(0, 720-height, 1280, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (gl.getError() || gl.isContextLost()) throw Error('WebGL readback failed');
          parts.push(new Blob([pixels]));
          frames.push({ x, y, t: u[0]*6, px: u[2], py: u[3], dx: u[48], dy: u[49],
            gx: u[50], gy: u[51], hx: u[62], hy: u[63] });
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(parts));
        a.download = 'frames.rgba';
        a.click();
        window.chunk = a.href;
        return frames;
      }, { start, batch: targets.slice(start, start+30), height });
      const download = await pending, bytes = await readFile(await download.path());
      assert.equal(bytes.length, 1280*height*4*30);
      await appendFile(output, bytes);
      await download.delete();
      await page.evaluate(() => URL.revokeObjectURL(window.chunk));
      for (const [i, f] of frames.entries()) {
        assert(Math.abs(f.t - (start+i)/60) < 1e-6);
        if (pass === 'live') trace.frames.push(f);
        else if (pass === 'field') assert.deepEqual(f,trace.frames[start+i]);
        else assert.deepEqual(f, { ...trace.frames[start+i], dx: 0, dy: 0, hx: 0, hy: 0 });
      }
    }
    console.log(output, renderer, trace.frames.length);
    await page.close();
  }
  assert.deepEqual(issues, []);
  await writeFile(join(dir, label + '.json'), JSON.stringify(trace));
} finally {
  await browser.close();
}
const movie = join(dir,label + '.mp4');
execFileSync('ffmpeg', ['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','1280x'+height,
  '-framerate','60','-i',join(dir,label + '.rgba'),'-vf',crown ? 'vflip,crop=800:170:240:0,scale=2400:510' : 'vflip',
  '-c:v','libx264','-crf','14',
  '-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',movie], {windowsHide:true});
const pts = JSON.parse(execFileSync('ffprobe', ['-v','error','-select_streams','v:0',
  '-show_entries','frame=pts_time','-of','json',movie], {windowsHide:true,encoding:'utf8'})).frames;
assert.equal(pts.length,360);
assert(pts.every((frame,i) => Math.abs(Number(frame.pts_time) - i/60) < 1e-6));
