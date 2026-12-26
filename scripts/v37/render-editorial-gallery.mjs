import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { tsImport } from 'tsx/esm/api';
const { values } = parseArgs({
  options: {
    standalone: { type: 'string' },
    out: { type: 'string' },
    'out-dir': { type: 'string' },
    bin: { type: 'string' },
    phase6: {type:'boolean'}, 'static-only': {type:'boolean'},
    phase5a: { type: 'boolean' },
    'capture-headrig': {type:'boolean'},
    phase4: { type: 'boolean' },
    'recheck-mcp': { type: 'boolean' },
    'stranger-dir': { type: 'string' },
    phase3: { type: 'boolean' },
    'motion-bin': { type: 'string' },
    'recheck-opening': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});
if (values.help) {
  console.log(
    'node scripts/v37/render-editorial-gallery.mjs [--out-dir DIR | --out DIR] [--standalone FILE] [--bin KAIWU_EXE] [--recheck-opening] [--phase3 | --phase4 | --phase6 [--static-only] | --phase5a [--capture-headrig]] [--motion-bin EXE] [--stranger-dir DIR]',
  );
  process.exit();
}
const repo = fileURLToPath(new URL('../../', import.meta.url));
function resolveBuildRoot(repoRoot) {
  const dir = resolve(repoRoot);
  const parent = dirname(dir);
  return basename(dir) === 'ctrl-kw37' &&
    (existsSync(join(parent, '.git')) || existsSync(join(parent, 'package.json')))
    ? join(parent, 'build')
    : join(dir, 'build');
}
const buildRoot = resolveBuildRoot(repo);
// The P3 gate supplies just --out-dir. Always use the freshly built delivery files.
if (values.phase6) {
  const {phaseSix}=await import('./motion/rig-qa-matrix.mjs');
  await phaseSix(values);
  process.exit(process.exitCode ?? 0);
}
const delivery = basename(resolve(values['out-dir'] ?? values.out ?? '.')) === 'Kaiwu-v3.7-Motion-P3';
if (delivery) values.phase3 = true;
const defaultFolder = values.phase5a ? 'Kaiwu-v3.7-SkullNB3-P5A' : values.phase4 ? 'Kaiwu-v3.7-Generative-P4' : values.phase3 ? 'Kaiwu-v3.7-Motion-P3' : 'Kaiwu-v3.7-SceneMotion-P2';
const out = resolve(values['out-dir'] ?? values.out ?? join(buildRoot, defaultFolder));
const studio = resolve(
  values.standalone ?? (values.phase3 && !delivery ? join(out, 'studio.html') : join(dirname(out), '开物v3.7-平面与Live2D创作工作室.html')),
);
const motionBin = resolve(values['motion-bin'] ?? (values.phase5a ? join(buildRoot,'Kaiwu-Motion-Engine-P1/kaiwu_motion.exe') : values.phase4 ? join(repo,'native/kaiwu-motion-engine/bin/kaiwu_motion.exe') : join(delivery ? join(dirname(out), 'Kaiwu-Motion-Engine-P1') : join(out, 'native'), 'kaiwu_motion.exe')));
const bin = resolve(
  values.bin ?? process.env.KAIWU_STUDIO_BIN ?? join(repo, 'cpp', 'bin', 'kaiwu.exe'),
);
const require = createRequire(join(repo, 'apps/workbench/package.json'));
const load = (file) => tsImport(pathToFileURL(file).href, import.meta.url);
const engine = await load(require.resolve('@kaiwu/graphic-engine/editorial'));
const { decodePng, encodePng } = await load(join(repo, 'packages/graphic-engine/src/composite/png.ts'));
const sha = (data) => createHash('sha256').update(data).digest('hex');
const json = (b) => JSON.parse(b.toString());
if(values.phase5a){
  await phase5a();
  process.exit(0);
}
const facts = {
  studioSha256: sha(await readFile(studio)),
  items: [],
  frames: [],
  references: [],
  externalRequests: [],
  consoleErrors: [],
  pageErrors: [],
  horizontalOverflowPx: 0,
};
const system = {
  errors: [],
  negative: { corrupt: '未验证' },
  visualSignoff: '待人工签收',
  master: '未核验合入',
  mcp: {},
};
const hints = [];
const report = { ok: false, facts, advisory: {}, hints, system };
const recheck = values['recheck-opening'];
const reportPath = join(out, 'editorial-gallery-report.json');
if (recheck) {
  const previous = json(await readFile(reportPath));
  assert.equal(previous.facts.studioSha256, facts.studioSha256, '单文件已改变，不能复用其他验收结果');
  assert(previous.system.errors.every((e) => e.name === 'cold-open'));
  assert.equal(previous.facts.items.filter((item) => item.exitCode === 0).length, 16);
  assert.equal(previous.facts.frames.length, 5);
  assert.equal(previous.facts.references.length, 2);
  Object.assign(facts, previous.facts);
  Object.assign(system, previous.system, { errors: [] });
  hints.push(...previous.hints);
  (facts.priorOpenings ??= []).push({
    coldOpenMs: facts.coldOpenMs,
    paintMs: facts.paintMs,
    stageReadyMs: facts.stageReadyMs,
    loadMs: facts.loadMs,
    chrome: facts.chrome,
    errors: previous.system.errors,
  });
}
await mkdir(out, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'kw37v4-studio-html-'));
async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    system.errors.push({ name, message: String(e.stack || e).slice(0, 750) });
    console.error('FAIL', name, String(e).slice(0, 250));
  }
}
async function protocol(mode, count) {
  const imagePath = join(temp, 'corrupt.png');
  await writeFile(imagePath, 'broken');
  {
    const env = { ...process.env };
    for (const k in env) if (k.startsWith('KAIWU_')) delete env[k];
    Object.assign(env, {
      KAIWU_NO_BROWSER: '1',
      KAIWU_REPO_ROOT: repo,
      KAIWU_DATA_DIR: join(temp, mode),
      KAIWU_TRUST_ROOT_DIR: join(temp, 'trust' + mode),
      KAIWU_V37_MCP: mode === 'full' ? '1' : '0',
      TMP: temp,
      TEMP: temp,
    });
    const messages = [{ method: 'tools/list' }];
    const assets = join(repo, 'assets/v37/editorial/scene-motion');
    const projectPath = join(assets, 'cherry-kiss-project.json');
    const outPath = join(temp, 'generated-depth.png');
    if (mode === 'full') {
      messages.push({
        method: 'tools/call',
        params: { name: 'kaiwu_style_analyze', arguments: { imagePath } },
      });
      messages.push({
        method: 'tools/call',
        params: {
          name: 'kaiwu_live2d_decompose',
          arguments: { imagePath: join(temp, 'missing.png'), outDir: join(temp, 'invalid'), dryRun: true },
        },
      });
      for (const args of [
        { action: 'inspect', projectPath },
        { action: 'gen-depth', imagePath: join(assets, 'cherry-kiss-master.png'), outPath },
        { action: 'wallpaper-dry-run', projectPath },
        { action: 'inspect', projectPath: join(temp, 'absent.json') },
      ]) messages.push({ method: 'tools/call', params: { name: 'kaiwu_scene_motion_render', arguments: args } });
      if (values.phase4) {
        env.KAIWU_MOTION_BIN = motionBin;
        for (const args of [
          { action: 'auto-generate', imagePath: join(assets, 'cherry-kiss-master.png'), provider: 'offline-local', outDir: join(temp, 'scene') },
          { action: 'headrig-generate', preset: 'bald-studio', provider: 'offline-local', outDir: join(temp, 'rig') },
        ]) messages.push({ method: 'tools/call', params: { name: 'kaiwu_scene_motion_render', arguments: args } });
      }
      if (values.phase3) {
        env.KAIWU_MOTION_BIN = motionBin;
        messages.push({ method: 'tools/call', params: { name: 'kaiwu_scene_motion_render',
          arguments: { action: 'audit-sheet', projectPath, outPath: join(out, 'p3_mcp_audit_sheet.png') } } });
      }
    }
    const input = messages.map((m, i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, ...m }) + '\n').join('');
    const run = spawnSync(bin, ['mcp', '--standalone'], {
      cwd: repo,
      env,
      input,
      encoding: 'utf8',
      timeout: 15000,
      windowsHide: true,
    });
    if (run.error) throw run.error;
    const results = run.stdout
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((x) => JSON.parse(x));
    const tools = results.find((x) => x.id === 1)?.result?.tools;
    system.mcp[mode] = { exitCode: run.status, tools: tools?.map((t) => t.name) };
    assert.equal(run.status, 0);
    if (mode === 'full') {
      const error = results.find((x) => x.id === 2)?.result;
      system.negative.corrupt = error?.content?.[0]?.text?.slice(0, 180) ?? '无响应';
      assert.equal(error?.isError, true);
      assert.match(JSON.stringify(error), /INVALID_IMAGE/);
      system.negative.corrupt = 'INVALID_IMAGE';
      assert.equal(tools?.length, count);
      assert(tools.some((t) => t.name === 'kaiwu_live2d_decompose'));
      assert(tools.some((t) => t.name === 'kaiwu_scene_motion_render'));
      const missing = results.find((x) => x.id === 3)?.result;
      assert.equal(missing?.isError, true);
      assert.match(JSON.stringify(missing), /INVALID_IMAGE/);
      system.negative.decompose = 'INVALID_IMAGE';
      const reply = (id) => results.find((x) => x.id === id)?.result;
      if (values.phase4) {
        for (const id of [8,9]) assert(reply(id)?.structuredContent?.ok, JSON.stringify(reply(id))?.slice(0,500));
        // MCP executes independent lines concurrently. Wait for generation before auditing its result.
        const projectPath = reply(9).structuredContent.projectPath;
        assert.equal(reply(8).structuredContent.modeDetected, 'portrait');
        assert.equal(reply(8).structuredContent.faceProtectionMax8, 0);
        assert.equal(projectPath, join(temp, 'rig', 'headrig-project.json'));
        const args = { action: 'headrig-audit', projectPath, outPath: join(temp, 'rig.png') };
        const request = { jsonrpc:'2.0', id:10, method:'tools/call', params:{ name:'kaiwu_scene_motion_render', arguments:args } };
        const next = spawnSync(bin, ['mcp','--standalone'], {
          cwd:repo, env, input:JSON.stringify(request)+'\n', encoding:'utf8', timeout:15000, windowsHide:true,
        });
        assert.equal(next.status, 0, next.stderr);
        assert(json(next.stdout).result?.structuredContent?.ok, next.stdout.slice(0,500));
        const audit = await inspect(await readFile(join(temp, 'rig.png')));
        assert.deepEqual([audit.width,audit.height],[1600,900]);
        system.mcp.regeneration = { scene: reply(8).structuredContent.modeDetected, preset: reply(9).structuredContent.recipe.presetId, audit };
      }
      if (values.phase3) {
        const audit = system.mcp.audit = reply(8)?.structuredContent;
        assert(audit?.ok && audit.isHardwareGpu && audit.elapsedMs <= 1000, JSON.stringify(reply(8)));
        assert.equal(audit.out, join(out, 'p3_mcp_audit_sheet.png'));
        assert.deepEqual([audit.gridCols, audit.gridRows, audit.panels.length], [4, 3, 12]);
        const decoded = audit.png = await inspect(await readFile(audit.out));
        assert.deepEqual([decoded.width, decoded.height], [1600, 900]);
      }
      const gpu = reply(4)?.structuredContent;
      assert.equal(gpu?.isHardwareGpu, 1);
      assert.match(gpu.adapterName, /Radeon RX 6800 XT/i);
      assert.equal(reply(5)?.structuredContent?.out, outPath);
      const depth = JSON.parse(runTool('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', outPath])).streams[0];
      assert.equal(depth.codec_name, 'png');
      assert.equal(+depth.nb_read_frames, 1);
      assert.deepEqual([depth.width, depth.height], [gpu.width, gpu.height]);
      const desktop = reply(6)?.structuredContent;
      assert.equal(desktop?.dryRun, true);
      assert.equal(reply(7)?.isError, true);
      system.negative.sceneMotion = JSON.parse(reply(7).content[0].text).error.code;
      assert.equal(system.negative.sceneMotion, 'INPUT_NOT_FOUND');
      system.mcp.motion = {
        cliSha256: sha(await readFile(bin)), adapter: gpu.adapterName, hardware: gpu.isHardwareGpu,
        depth: { width: depth.width, height: depth.height, sha256: sha(await readFile(outPath)) },
        dryRun: desktop.dryRun, workerWFound: desktop.workerWFound, progmanFound: desktop.progmanFound,
      };
      const dry = spawnSync(
        bin,
        [
          'editorial',
          'decompose-live2d',
          '--image',
          join(repo, 'assets/v37/editorial/duality-obsess.png'),
          '--out-dir',
          join(temp, 'dry'),
          '--dry-run',
          '--json',
        ],
        { cwd: repo, env, encoding: 'utf8', timeout: 15000, windowsHide: true },
      );
      if (dry.error) throw dry.error;
      assert.equal(dry.status, 0, dry.stderr);
      const plan = json(dry.stdout);
      assert.equal(plan.dryRun, true);
      assert.match(plan.sessionName, /^kw37-st-[a-f0-9]{8}$/);
      assert.equal(plan.gpu, 'L4');
      assert.equal(plan.finally.action, 'retain');
      system.decomposeDryRun = {
        exitCode: dry.status,
        gpu: plan.gpu,
        action: plan.finally.action,
        dryRun: true,
      };
    } else assert.equal(tools?.length, count);
  }
}
async function inspect(bytes) {
  const decoded = await decodePng(new Blob([bytes], { type: 'image/png' }));
  return { width: decoded.width, height: decoded.height, sha256: sha(bytes), pixelSha256: sha(decoded.data) };
}
let browser, page, context;
async function download(selector, file) {
  const [d] = await Promise.all([
    page.waitForEvent('download', { timeout: file?.endsWith('.webm') ? 90000 : 20000 }),
    page.locator(selector).click(),
  ]);
  if (file) await d.saveAs(join(out, file));
  return readFile(await d.path());
}
const output = (ext, file) => download('[data-export="' + ext + '"]', file);
const project = async () => json(await output('json'));
async function overflow(p) {
  const n = await p.evaluate(() =>
    Math.max(
      ...Array.from(
        document.querySelectorAll('html,body,header,.ed-grid,.ed-left,.ed-right,.ed-stage,.sm-layout,.sm-tools,.sm-stage,.hr-modes'),
        (el) => el.scrollWidth - el.clientWidth,
      ),
    ),
  );
  facts.horizontalOverflowPx = Math.max(facts.horizontalOverflowPx, n);
  assert.equal(n, 0);
}
async function reopen(file, layers) {
  const p = await context.newPage();
  try {
    await p.goto(pathToFileURL(join(out, file)).href);
    await overflow(p);
    if (await p.locator('[data-live2d-mount]').count()) {
      const canvas = p.locator('canvas[data-backend=webgl2]');
      await canvas.waitFor();
      const before = await pixels(canvas);
      await p.waitForTimeout(350);
      const after = await pixels(canvas);
      (facts.reopened ??= {})[file] = { before, after };
      assert.notEqual(before, after);
    } else {
      assert(!file.includes('live2d'));
      assert.equal(await p.locator('main svg > [data-layer-id]').count(), layers);
    }
  } finally {
    await p.close();
  }
}
async function choose(pack) {
  await page.locator('[data-family="' + pack.family + '"]').click();
  await page.locator('[data-pack="' + pack.id + '"]').click();
}
async function drag(kind) {
  const target = page.locator('.ed-art [data-layer-kind="' + kind + '"]');
  const point = await target.evaluateAll((nodes) => {
    for (const l of nodes) {
      if (l.dataset.locked === 'true') continue;
      const b = l.getBoundingClientRect();
      for (let i = 1; i < 36; i++)
        for (let j = 1; j < 36; j++) {
          const x = b.left + (b.width * i) / 36,
            y = b.top + (b.height * j) / 36;
          if (document.elementFromPoint(x, y)?.closest('[data-layer-id]') === l)
            return { x, y, id: l.dataset.layerId, old: l.getAttribute('transform') };
        }
    }
  });
  assert(point, '无可见命中点 ' + kind);
  const { x, y, id } = point;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 29, y - 18, { steps: 6 });
  await page.mouse.up();
  const node = page.locator('.ed-art [data-layer-id="' + id + '"]');
  const after = await node.getAttribute('transform');
  assert.notEqual(after, point.old);
  assert.equal(await page.locator('[data-selected=true]').getAttribute('data-row'), id);
  return { ...point, after };
}
async function captureDrag() {
  await page.screenshot({ path: join(out, 'studio_drag_before.png') });
  const movement = await drag('vertical-calligraphy');
  await page.screenshot({ path: join(out, 'studio_drag_after.png') });
  return movement;
}
async function probe() {
  const dial = page.locator('.ed-art [data-layer-kind=astrolabe-dial]').first();
  assert.equal(await dial.evaluate((el) => getComputedStyle(el).mixBlendMode), 'difference');
  assert(await page.locator('.ed-art clipPath').count());
  facts.drag = await captureDrag();
  const id = await dial.getAttribute('data-layer-id');
  await page.locator('[data-row="' + id + '"] .ed-name').click();
  await page.getByLabel('混合模式').selectOption('screen');
  assert.equal(await dial.evaluate((el) => getComputedStyle(el).mixBlendMode), 'screen');
  const doc = await project();
  const svg = (await output('svg', 'edited.svg')).toString();
  assert(svg.includes('mix-blend-mode:screen') && svg.includes(facts.drag.after));
  await output('html', 'edited.html');
  await reopen('edited.html', doc.layers.length);
  const p = await context.newPage();
  try {
    await p.goto(pathToFileURL(join(out, 'edited.html')).href);
    assert.equal(
      await p.locator('[data-layer-id="' + id + '"]').evaluate((el) => getComputedStyle(el).mixBlendMode),
      'screen',
    );
    assert.equal(
      await p.locator('[data-layer-id="' + facts.drag.id + '"]').getAttribute('transform'),
      facts.drag.after,
    );
  } finally {
    await p.close();
  }
  const imported = page.getByLabel('导入工程 JSON');
  for (const [name, patch, code] of [
    ['external', { name: 'https://evil.test/x.js' }, 'EXTERNAL_URL'],
    ['opacity', { opacity: 5 }, 'INVALID_LAYER'],
    ['blend', { blendMode: 'bogus' }, 'INVALID_BLEND_MODE'],
  ]) {
    const bad = structuredClone(doc);
    Object.assign(bad.layers[0], patch);
    await imported.setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(bad)),
    });
    const alert = page.getByRole('alert');
    await alert.waitFor();
    assert.match(await alert.innerText(), new RegExp(code));
    system.negative[name] = code;
    await alert.click();
  }
  await page.keyboard.press('Control+z');
  assert.equal(await dial.evaluate((el) => getComputedStyle(el).mixBlendMode), 'difference');
  await page.keyboard.press('Control+y');
  assert.equal(await dial.evaluate((el) => getComputedStyle(el).mixBlendMode), 'screen');
  await page.getByRole('button', { name: '＋色块层' }).click();
  for (const handle of ['se', 'rotate']) {
    const b = await page.locator('[data-handle=' + handle + ']').boundingBox();
    const old = await page.locator('.ed-art svg > g:last-child').getAttribute('transform');
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x + 31, b.y + 9, { steps: 4 });
    await page.mouse.up();
    assert.notEqual(await page.locator('.ed-art svg > g:last-child').getAttribute('transform'), old);
  }
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('[data-row]').count(), doc.layers.length);
  await imported.setInputFiles({
    name: 'good.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  assert.deepEqual((await project()).layers, doc.layers);
}
async function pixels(canvas) {
  const data = await canvas.evaluate((c) => c.toDataURL().split(',')[1]);
  return (await inspect(Buffer.from(data, 'base64'))).pixelSha256;
}
async function telemetry(p = page) {
  const canvas = p.locator('.ed-paper canvas:visible[data-backend]');
  await canvas.waitFor();
  const info = await canvas.evaluate((c) => ({
    backend: c.dataset.backend,
    meshTriangleCount: +c.dataset.triangles,
    width: c.width,
    height: c.height,
  }));
  assert.equal(info.backend, 'webgl2');
  assert(info.meshTriangleCount >= 2000);
  return info;
}
async function live() {
  await page.locator('[data-action=scene-motion]').click();
  await page.locator('[data-action=layered]').click();
  facts.telemetry = await telemetry();
  const transform = () => pixels(page.locator('.ed-paper canvas:visible'));
  facts.playbackHz = await page.getByLabel('时间轴').evaluate(async (el) => {
    let n = 0,
      old = el.value;
    const start = performance.now();
    while (performance.now() - start < 1100) {
      await new Promise(requestAnimationFrame);
      const val = el.value;
      if (val !== old) n++;
      old = val;
    }
    return +((n * 1000) / (performance.now() - start)).toFixed(1);
  });
  assert(facts.playbackHz > 0);
  if (facts.playbackHz < 60) hints.push('舞台采样频率 ' + facts.playbackHz + ' Hz，目标 60 Hz。录像另计。');
  await page.getByRole('button', { name: '暂停' }).click();
  const timeline = page.getByLabel('时间轴');
  for (const t of [0.14, 0.2, 2.85, 5.5, 5.7]) {
    await timeline.fill(String(t));
    const file = 'live_' + t.toFixed(2) + '.png';
    const frame = await inspect(await output('png', file));
    assert.equal(frame.width, 1280);
    assert.equal(frame.height, 568);
    facts.frames.push({ t, file, ...frame });
  }
  for (const k of ['sha256', 'pixelSha256']) assert.equal(new Set(facts.frames.map((f) => f[k])).size, 5);
  const b = await page.locator('.ed-paper').boundingBox();
  await page.mouse.move(b.x + b.width * 0.2, b.y + 80);
  const before = await transform();
  await page.mouse.move(b.x + b.width * 0.8, b.y + 80);
  facts.parallax = { before, after: await transform() };
  assert.notEqual(before, facts.parallax.after);
  await page.screenshot({ path: join(out, 'studio_live.png') });
}
async function imports() {
  const input = page.locator('.ed-mesh input[type=file]');
  const root = join(repo, 'assets/v37/editorial');
  await input.setInputFiles({
    name: 'broken.psd',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('bad header'),
  });
  const alert = page.getByRole('alert');
  await alert.waitFor();
  assert.match(await alert.innerText(), /INVALID_PSD/);
  system.negative.psd = 'INVALID_PSD';
  await alert.click();
  const sample = join(root, 'live2d-parts/sample-seethrough.psd');
  await input.setInputFiles(sample);
  const rows = page.locator('.ed-mesh [data-role]');
  await rows.first().waitFor();
  const roles = await rows.evaluateAll((a) => a.map((el) => el.dataset.role));
  facts.psd = { roles, sha256: sha(await readFile(sample)), ...(await telemetry()) };
  assert(roles.length >= 4);
  for (const name of ['face_base', 'hair_front', 'body_torso']) assert(roles.includes(name), roles.join(','));
  await overflow(page);
  await page.screenshot({ path: join(out, 'studio_psd_import.png') });
  await rows.first().locator('select').selectOption('hand-pulse');
  await rows.first().locator('input').fill('0.43');
  const edited = (await project()).layers[0].props;
  assert.equal(edited.deformPreset, 'hand-pulse');
  assert.equal(edited.swayAmplitude, 0.43);
  await output('html', 'live2d-psd.html');
  await reopen('live2d-psd.html');
  const start = performance.now();
  await input.setInputFiles(join(root, 'duality-obsess.png'));
  await page.locator('[data-single]').waitFor();
  facts.single = { ...(await telemetry()), loadMs: performance.now() - start };
  await page.screenshot({ path: join(out, 'studio_single.png') });
  await output('html', 'live2d-single.html');
  await reopen('live2d-single.html');
}
async function fallback() {
  const p = await context.newPage();
  try {
    await p.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl2' ? null : original.call(this, kind, ...args);
      };
    });
    await p.goto(pathToFileURL(studio).href + '?template=live2d-cherry-kiss');
    await p.locator('canvas[data-backend=canvas2d-fallback]').waitFor();
    facts.fallback = await p.locator('.ed-backend').innerText();
    assert.match(facts.fallback, /Canvas2D 降级/);
    await p.screenshot({ path: join(out, 'studio_fallback.png') });
    await p.locator('[data-action=scene-motion]').click();
    const badge = p.locator('.sm-layout .ed-backend[data-backend=canvas2d-fallback]');
    facts.sceneFallback = await badge.innerText();
    assert.match(facts.sceneFallback, /Canvas2D 降级/);
    await p.screenshot({ path: join(out, 'p2_fallback.png') });
  } finally {
    await p.close();
  }
}
async function reference(polarity) {
  const width = 128,
    height = 128,
    data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const dark = polarity === 'dark',
        blue = dark ? !(x % 12 && y % 12) : x > 90 && y < 32;
      data.set(blue ? [0, 70, 255, 255] : dark ? [6, 7, 10, 255] : [255, 255, 255, 255], (y * width + x) * 4);
    }
  const ref = join(out, 'reference_' + polarity + '.png');
  await writeFile(ref, Buffer.from(await (await encodePng({ width, height, data })).arrayBuffer()));
  await page.locator('header nav button').nth(1).click();
  const started = performance.now();
  await page.getByLabel(/拖入参考图/).setInputFiles(ref);
  await page.locator('.ed-dna[data-polarity="' + polarity + '"]').waitFor();
  const analysisMs = Math.round(performance.now() - started);
  const dna = json(await download('.ed-dna button', polarity + '.json'));
  const item = { polarity, dna, analysisMs, variants: [] };
  facts.references.push(item);
  assert.equal(dna.sourceSha256, sha(await readFile(ref)));
  assert.equal(dna.palette.polarity, polarity);
  assert.equal(dna.synthesis.topMatches.length, 3);
  assert.equal(dna.synthesis.topMatches[0].family, polarity === 'dark' ? 'collage' : 'ark');
  if (polarity === 'inverted') assert.equal(dna.synthesis.topMatches[0].templateId, 'ark-seashell');
  const industrial = join(repo, 'assets/v37/showcase/industrial-hero.png');
  item.before = (
    await engine.auditEditorialAssetAlpha(
      'data:image/png;base64,' + (await readFile(industrial)).toString('base64'),
    )
  ).report;
  assert.equal(item.before.borderTransparencyRatio, 0);
  await page.getByLabel(/上传产品/).setInputFiles(industrial);
  await page.getByLabel('主标题').fill('动力核心');
  for (const n of [1, 2]) {
    await page.getByRole('button', { name: n === 1 ? /按此风格/ : /再裂变/ }).click();
    await page.getByText('已生成第 ' + n + ' 版', { exact: false }).waitFor();
    const doc = await project();
    const alpha = await engine.auditEditorialAssetAlpha(doc.assets.subject);
    const variant = {
      seed: n,
      alpha: alpha.report,
      layout: sha(JSON.stringify(doc.layers.map((l) => l.transform))),
    };
    item.variants.push(variant);
    assert(alpha.ok && alpha.report.borderTransparencyRatio >= 0.95);
    assert(doc.layers.some((l) => !l.locked && l.props.text === '动力核心'));
    if (n === 1) await page.screenshot({ path: join(out, 'dna_' + polarity + '.png') });
  }
  assert.notEqual(item.variants[0].layout, item.variants[1].layout);
  item.drag = await drag('text-block');
  await page.screenshot({
    path: join(out, polarity === 'inverted' ? 'studio_v4_style_create.png' : 'create_dark.png'),
  });
}

async function overview() {
  const rel = './';
  const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const cards = facts.items
    .map(
      (item) =>
        '<a data-family="' +
        item.family +
        '" href="' +
        rel +
        item.id +
        '.html"><img loading="lazy" src="' +
        rel +
        item.id +
        '.png"><br>' +
        esc(item.title) +
        '<br>' +
        item.width +
        ' × ' +
        item.height +
        '　' +
        item.layers +
        ' 层</a>',
    )
    .join('');
  const pageHtml =
    '<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>开物 v3.7 · 验收</title><style>body{background:#f3f4f8;color:#192133;margin:4vw;font:15px/1.6 system-ui}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px}a,article{padding:12px;background:white;border-radius:10px;color:inherit;text-decoration:none;overflow-wrap:anywhere}a:hover{color:#2058e8}img{width:100%;height:310px;object-fit:contain;background:#ebeef4}button{margin:6px;padding:10px;border:none;border-radius:6px;background:#183dc2;color:white;cursor:pointer}pre{white-space:pre-wrap;font-size:12px;max-height:440px;overflow:auto}</style><h1>开物 v3.7 · 全量复刻与风格创造</h1><p>自动检查' +
    (report.ok ? '通过' : '存在未通过项') +
    '　/　人工视觉待签收　/　点击母版重开离线作品</p><section>' +
    [
      ['客观实测', facts],
      ['设计提示', hints],
      ['系统与协议', system],
    ]
      .map(
        ([name, obj]) =>
          '<article><b>' + name + '</b><pre>' + esc(JSON.stringify(obj, null, 2)) + '</pre></article>',
      )
      .join('') +
    '</section><p><a href="studio.html">打开创作工作室</a> <a href="p2_scene.html">重开动态壁纸</a> <a href="p2_scene.webm">观看 60 fps WebM</a> <a href="wallpaper.zip">Wallpaper Engine 包</a> <a href="cpp.zip">C++ 工程</a></p><h2>母版图库</h2><nav>' +
    ['全部', 'ark', 'collage', 'live2d']
      .map(
        (x, i) =>
          '<button data-k="' +
          (i ? x : '') +
          '">' +
          ['全部', '舟式美学', '概念拼贴', 'Live2D'][i] +
          '</button>',
      )
      .join('') +
    '</nav><section>' +
    cards +
    '</section><h2>图层拖拽、时间轴与风格实验</h2><section>' +
    [
      'p2_studio.png',
      'p2_scene_0.00.png',
      'p2_scene_1.50.png',
      'p2_scene_3.00.png',
      'p2_scene_6.00.png',
      'p2_parallax_left.png',
      'p2_parallax_right.png',
      'p2_mask_paint_after.png',
      'p2_puppet_pin.png',
      'p2_poster_to_motion.png',
      'p2_external_depth.png',
      'p2_invalid_broken.png',
      'p2_fallback.png',
      'p2_cpp_roundtrip.png',
      'studio_drag_before.png',
      'studio_drag_after.png',
      ...facts.frames.map((f) => f.file),
      'studio_live.png',
      'studio_psd_import.png',
      'studio_single.png',
      'studio_fallback.png',
      'dna_dark.png',
      'dna_inverted.png',
      'studio_v4_style_create.png',
      'gallery.png',
    ]
      .map((f) => '<a href="' + rel + f + '"><img src="' + rel + f + '">' + f + '</a>')
      .join('') +
    '</section><script>for(const b of document.querySelectorAll("button"))b.onclick=()=>document.querySelectorAll("[data-family]").forEach(a=>a.hidden=!!b.dataset.k&&a.dataset.family!==b.dataset.k)</script></html>';
  await writeFile(join(out, 'index.html'), pageHtml);
}
if (values['recheck-mcp']) {
  try {
    assert(values.phase4 && !recheck && !values.phase3);
    const previous = json(await readFile(reportPath));
    assert.equal(previous.facts.studioSha256, facts.studioSha256);
    assert.equal(previous.facts.phase4.engineSha256, sha(await readFile(motionBin)));
    assert.deepEqual(previous.system.errors.map(e => e.name), ['MCP full']);
    assert.equal(previous.system.mcp.legacy.tools.length, 10);
    assert.deepEqual([...previous.system.mcp.legacy.tools].sort(), [...previous.system.mcp.toolNames].sort());
    await protocol('full', 19);
    Object.assign(previous.system.mcp, system.mcp);
    Object.assign(previous.system.negative, system.negative);
    previous.system.priorMcpErrors = previous.system.errors;
    previous.system.errors = [];
    previous.ok = true;
    await writeFile(reportPath, JSON.stringify(previous,null,2));
    console.log('PASS MCP full recheck');
  } finally {
    await rm(temp, {recursive:true, force:true, maxRetries:3});
  }
} else try {
  if (!recheck) {
    const copy = join(out, 'studio.html');
    if (copy !== studio) await writeFile(copy, await readFile(studio));
    assert.equal(sha(await readFile(copy)), facts.studioSha256);
    if (!values.phase3 || delivery) {
      await check('MCP legacy', () => protocol('legacy', 10));
      await check('MCP full', () => protocol('full', 19));
      if (delivery || values.phase4) await check('tool names', async () => {
        const { KAIWU_MCP_TOOL_NAMES } = await load(join(repo, 'packages/mcp-server/src/index.ts'));
        system.mcp.toolNames = [...KAIWU_MCP_TOOL_NAMES];
        assert.equal(system.mcp.toolNames.length, 10);
        assert.deepEqual([...system.mcp.legacy.tools].sort(), [...system.mcp.toolNames].sort());
      });
    }
  }
  browser = await chromium.launch({ channel: 'chrome' });
  facts.chrome = browser.version();
  context = await browser.newContext({
    offline: true,
    viewport: { width: 1560, height: 960 },
    acceptDownloads: true,
  });
  context.setDefaultTimeout(20000);
  context.on('request', (r) => {
    if (!/^(file|data|blob):/.test(r.url())) facts.externalRequests.push(r.url().slice(0, 180));
  });
  context.on('page', (p) => {
    p.on('console', (msg) => {
      if (msg.type() === 'error') facts.consoleErrors.push(msg.text().slice(0, 300));
    });
    p.on('pageerror', (e) => facts.pageErrors.push(String(e).slice(0, 300)));
  });
  page = await context.newPage();
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('.ed-paper svg')) {
        performance.mark('stage-ready');
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.goto(pathToFileURL(studio).href);
  await page.locator('.ed-paper svg').waitFor();
  await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length);
  Object.assign(
    facts,
    await page.evaluate(() => ({
      coldOpenMs: performance.getEntriesByName('first-contentful-paint')[0].startTime,
      paintMs: performance.getEntriesByName('first-contentful-paint')[0].paintTime,
      loadMs: performance.getEntriesByType('navigation')[0].loadEventEnd,
      stageReadyMs: performance.getEntriesByName('stage-ready')[0].startTime,
    })),
  );
  console.log('cold open', facts.coldOpenMs, 'stage', facts.stageReadyMs);
  report.advisory = { coldOpenMs: facts.coldOpenMs, stageReadyMs: facts.stageReadyMs, targetMs: 450 };
  if (Math.max(facts.coldOpenMs, facts.stageReadyMs) > 450) hints.push(report.advisory);
  if (recheck) {
    facts.openingDrag = await captureDrag();
    await overflow(page);
    for (const events of [facts.externalRequests, facts.consoleErrors, facts.pageErrors])
      assert.deepEqual(events, []);
  } else if (values.phase4) {
    await phaseFour();
    for (const list of [facts.externalRequests, facts.consoleErrors, facts.pageErrors]) assert.deepEqual(list, []);
  } else if (values.phase3) {
    await sceneProof();
    await check('WebGL2 disabled', fallback);
    await check('offline', () => {
      for (const list of [facts.externalRequests, facts.consoleErrors, facts.pageErrors]) assert.deepEqual(list, []);
    });
  } else await fullGallery();
  report.ok = !system.errors.length;
} catch (e) {
  system.errors.push({ name: 'gallery', message: String(e), stack:e.stack });
  console.error(e);
} finally {
  await context?.close();
  await browser?.close();
  await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  if (!values.phase3 && !values.phase4) await overview();
  if (!report.ok) process.exitCode = 1;
}

async function fullGallery() {
  await check('scene', sceneProof);
  await page.reload();
  await page.locator('.ed-paper svg').waitFor();
  await check('edit', probe);
  const packs = engine.listEditorialPacks();
  assert.equal(packs.length, 16);
  for (const pack of packs)
    await check(pack.id, async () => {
      const { id, title, family } = pack;
      const item = { id, title, family, exitCode: 1 };
      facts.items.push(item);
      await choose(pack);
      await overflow(page);
      const doc = await project();
      assert.equal(doc.templateId, id);
      const audit = engine.assertEditorialDocV2(doc);
      hints.push(...audit.warnings.map((w) => ({ id, ...w })));
      item.layers = doc.layers.length;
      assert(item.layers >= 6 && item.layers <= 16);
      Object.assign(item, await inspect(await output('png', id + '.png')));
      assert.equal(item.width, doc.width);
      assert.equal(item.height, doc.height);
      if (id === 'ark-branch-bird') {
        // Isolate the branch over the cobalt plate from intentional white birds and labels.
        const subset = {
          ...doc,
          layers: doc.layers.filter((l) => ['layer_cobalt_square', 'layer_subject_branch'].includes(l.id)),
        };
        assert.equal(subset.layers.length, 2);
        const png = await page.evaluate(async (svg) => {
          const image = new Image();
          image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
          await image.decode();
          const c = document.createElement('canvas');
          c.width = image.width;
          c.height = image.height;
          c.getContext('2d').drawImage(image, 0, 0);
          return c.toDataURL().split(',')[1];
        }, engine.renderEditorialDocSvg(subset));
        const { width, data } = await decodePng(
          new Blob([Buffer.from(png, 'base64')], { type: 'image/png' }),
        );
        const t = subset.layers[0].transform;
        let white = 0,
          blue = 0,
          ink = 0;
        for (
          let y = Math.ceil((t.y - t.height * 0.46) * doc.height);
          y < (t.y + t.height * 0.46) * doc.height;
          y++
        )
          for (let x = Math.ceil((t.x - t.width * 0.46) * width); x < (t.x + t.width * 0.46) * width; x++) {
            const i = 4 * (y * width + x);
            if (data[i] > 230 && data[i + 1] > 230 && data[i + 2] > 230) white++;
            if (data[i + 2] > 220 && data[i] < 50) blue++;
            if (data[i + 2] < 100 && data[i + 3] > 200) ink++;
          }
        facts.branch = { white, blue, ink };
        assert(white === 0 && blue > 100 && ink > 100, JSON.stringify(facts.branch));
      }
      await output('html', id + '.html');
      await reopen(id + '.html', item.layers);
      item.exitCode = 0;
      await check('motion ' + id, async () => {
        await page.locator('[data-action=to-scene-motion]').click();
        try {
          const c = page.locator('.sm-paper canvas:visible');
          await page.locator('.sm-layout .ed-backend[data-backend=webgl2]').waitFor();
          const before = await pixels(c);
          await page.waitForTimeout(280);
          const after = await pixels(c);
          assert.notEqual(before, after);
          item.motion = { before, after };
        } finally {
          await page.locator('header nav button').first().click();
        }
      });
    });
  await check('mosaic', async () => {
    const grid = await context.newPage();
    try {
      await grid.setViewportSize({ width: 3200, height: 4000 });
      const path = join(out, 'gallery.html');
      await writeFile(
        path,
        '<!doctype html><meta charset=utf-8><style>body{margin:0;background:#191b23;display:grid;grid-template-columns:repeat(4,1fr);color:white;text-align:center;font:28px/65px system-ui}img{display:block;margin:15px auto 0;width:770px;height:915px;object-fit:contain}</style>' +
          packs.map((p) => '<div><img src="' + p.id + '.png">' + p.title + '</div>').join(''),
      );
      await grid.goto(pathToFileURL(path).href);
      await grid.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
      await grid.screenshot({ path: join(out, 'gallery.png') });
    } finally {
      await grid.close();
    }
  });
  await check('motion', live);
  await check('recording', async () => {
    const path = join(out, 'cherry-kiss.webm');
    const bytes = await output('webm', 'cherry-kiss.webm');
    const video = await context.newPage();
    try {
      await video.goto(pathToFileURL(path).href, { waitUntil: 'domcontentloaded' });
      facts.recording = await video.locator('video').evaluate(async (el) => {
        el.muted = true;
        await el.play();
        await new Promise((resolve) => el.requestVideoFrameCallback(resolve));
        el.pause();
        return { width: el.videoWidth, height: el.videoHeight };
      });
      assert.equal(facts.recording.width, 1280);
      assert.equal(facts.recording.height, 568);
    } finally {
      await video.close();
    }
    facts.recording.sha256 = sha(bytes);
    const decoded = spawnSync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=pts_time', '-of', 'json', path],
      { windowsHide: true, timeout: 12000 },
    );
    if (decoded.status === 0) {
      const pts = json(decoded.stdout).frames.map((x) => Number(x.pts_time));
      const duration = pts.at(-1) - pts[0];
      Object.assign(facts.recording, {
        frames: pts.length,
        duration,
        averageFps: (pts.length - 1) / duration,
      });
      assert(pts.length > 2 && duration > 6);
      const samples = spawnSync(
        'ffmpeg',
        ['-v', 'error', '-i', path, '-vf', 'fps=5,scale=160:-2', '-f', 'framemd5', '-'],
        { windowsHide: true, timeout: 15000, encoding: 'utf8' },
      );
      if (samples.status === 0) {
        const hashes = samples.stdout
          .split(/\r?\n/)
          .filter((l) => l.startsWith('0,'))
          .map((l) => l.split(',').at(-1).trim());
        facts.recording.uniqueSamples = new Set(hashes).size;
        assert(facts.recording.uniqueSamples >= 3, 'WebM 无画面变化');
      } else system.videoSampleHash = 'ffmpeg 未取得采样像素哈希';

      if (facts.recording.averageFps < 59.5)
        hints.push('WebM 实测 ' + facts.recording.averageFps.toFixed(2) + ' fps，目标 60 fps。');
    } else system.videoTiming = 'ffprobe 未取得帧时间戳';
  });
  await check('hybrid', async () => {
    await page.getByRole('button', { name: '＋文字层' }).click();
    await telemetry();
    facts.liveDrag = await drag('text-block');
    await telemetry();
    await output('html', 'live2d-edit.html');
    await reopen('live2d-edit.html');
  });
  await check('imports', imports);
  await check('fallback', fallback);
  for (const tone of ['dark', 'inverted']) await check(tone, () => reference(tone));
  await check('offline', () => {
    for (const events of [facts.externalRequests, facts.consoleErrors, facts.pageErrors])
      assert.deepEqual(events, []);
  });
  const status = spawnSync(
    'git',
    [
      'diff',
      '--name-only',
      '274e027',
      '--',
      'docs/v37/evidence',
      'docs/v37/release-matrix',
      'docs/v37/status',
      'docs/specs/changes/kaiwu-v37',
      'apps/workbench/templates/v34',
      'scratch/originals',
    ],
    { cwd: repo, encoding: 'utf8', windowsHide: true },
  );
  system.frozenDiff = status.stdout?.trim();
  await check('frozen', () => {
    assert.equal(status.status, 0);
    assert.equal(system.frozenDiff, '');
  });
}

function runTool(command, args) {
  const r = spawnSync(command, args, { windowsHide: true, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, String(r.error || r.stderr || r.stdout));
  return r.stdout;
}
async function unpack(name) {
  const path = join(temp, name);
  await mkdir(path);
  await output(name, name + '.zip');
  const zip = join(out, name + '.zip');
  const entries = runTool('tar', ['-tf', zip]).trim().split(/\r?\n/);
  assert(entries.every((f) => /^[\w-][\w.-]*$/.test(f)));
  runTool('tar', ['-xf', zip, '-C', path]);
  return { path, doc: json(await readFile(join(path, 'project.json'))) };
}
async function sceneProof() {
  const proof = (facts.scene = {});
  const click = (selector) => page.locator(selector).click();
  await click('[data-action=scene-motion]');
  const badge = page.locator('.sm-layout [data-telemetry]');
  const stats = async () => JSON.parse(await badge.getAttribute('data-telemetry'));
  const shot = (name) => page.screenshot({ path: join(out, name + '.png') });
  const capture = async (name) => {
    const url = await page.locator('.sm-paper canvas:visible').evaluate((c) => c.toDataURL());
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    if (name) await writeFile(join(out, name + '.png'), bytes);
    return (await decodePng(new Blob([bytes], { type: 'image/png' }))).data;
  };
  const diff = (a, b) => {
    assert.equal(a.length, b.length);
    let total = 0;
    for (let i = 0; i < a.length; i++) if (i % 4 !== 3) total += Math.abs(a[i] - b[i]);
    return total / (a.length * 0.75);
  };
  const seek = async (t) => {
    await page.getByLabel('壁纸时间轴').evaluate((el, v) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, t);
    await page.getByRole('button', { name: '播放', exact: true }).waitFor();
  };
  proof.initial = await stats();
  assert.equal(proof.initial.backend, 'webgl2');
  assert.equal(proof.initial.meshTriangleCount, 2048);
  if (values.phase3) return phaseThree({ click, shot, capture, seek, diff });
  await shot('p2_studio');
  await click('[data-action=play]');
  await seek(0.33); // force a change even when the initial slider value was 0
  const frames = [];
  for (const t of [0, 1.5, 3, 6]) {
    await seek(t);
    frames.push(await capture('p2_scene_' + t.toFixed(2)));
  }
  proof.loopDifference = diff(frames[0], frames[3]);
  proof.animation = frames.slice(1, 3).map((f) => diff(f, frames[0]));
  assert(proof.loopDifference < 1.5 && proof.animation.every((d) => d > 0.1));
  const box = await page.locator('.sm-paper').boundingBox();
  const move = (x, y) => page.mouse.move(box.x + x * box.width, box.y + y * box.height);
  await move(0.1, 0.5);
  const left = await capture('p2_parallax_left');
  await move(0.9, 0.5);
  proof.parallax = diff(left, await capture('p2_parallax_right'));
  assert(proof.parallax > 0.5);
  await click('[data-tool=mask-paint]');
  await seek(1.5);
  const before = await capture();
  for (const [channel, y] of [
    ['wind', 0.1],
    ['glow', 0.84],
  ]) {
    await click('[data-channel=' + channel + ']');
    await move(0.05, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 0.94 * box.width, box.y + y * box.height, { steps: 12 });
    await page.mouse.up();
  }
  proof.painted = await stats();
  for (const k of ['wind', 'glow'])
    assert(proof.painted.maskNonZeroRatios[k] > proof.initial.maskNonZeroRatios[k]);
  proof.paintDifference = diff(before, await capture());
  assert(proof.paintDifference > 0);
  await shot('p2_mask_paint_after');
  await click('[data-tool=puppet-pin]');
  await move(0.21, 0.52);
  await page.mouse.down();
  await page.mouse.up();
  proof.pinned = await stats();
  assert.equal(proof.pinned.activePinCount, proof.initial.activePinCount + 1);
  await shot('p2_puppet_pin');
  const currentPin = page.locator('.sm-paper [data-selected=true]');
  const pinBefore = await currentPin.boundingBox();
  await page.mouse.down();
  await move(0.24, 0.56);
  await page.mouse.up();
  assert((await currentPin.boundingBox()).x > pinBefore.x);
  await page.getByLabel(/水平摆幅/).fill('0.022');
  await page.getByRole('button', { name: /固定钉 Fixed/ }).click();
  await move(0.18, 0.5);
  await page.mouse.down();
  await page.mouse.up();
  assert.equal((await stats()).activePinCount, proof.pinned.activePinCount + 1);
  await page.getByRole('button', { name: '删除选中钉' }).click();
  await check('cpp roundtrip', async () => {
    const { path, doc } = await unpack('cpp');
    assert.equal(doc.puppetPins.length, proof.pinned.activePinCount);
    assert.equal(doc.puppetPins.at(-1).ampX, 0.022);
    assert(Math.abs(doc.puppetPins.at(-1).x - 0.24) < 0.005);
    const exe = join(buildRoot, 'Kaiwu-Motion-Engine-P1/kaiwu_motion.exe');
    const render = JSON.parse(
      runTool(exe, [
        'render-frames',
        '--project',
        join(path, 'project.json'),
        '--out-dir',
        path,
        '--times',
        '1.50',
      ]),
    );
    proof.cpp = render.frames[0];
    assert.equal(proof.cpp.isHardwareGpu, 1);
    assert.match(proof.cpp.adapterName, /6800 XT/i);
    const bytes = await readFile(join(path, 'frame_1.50.png'));
    proof.cpp.decoded = await inspect(bytes);
    assert.equal(proof.cpp.decoded.width, doc.width);
    assert.equal(proof.cpp.decoded.height, doc.height);
    await writeFile(join(out, 'p2_cpp_roundtrip.png'), bytes);
  });
  await check('wallpaper', async () => {
    const { path, doc } = await unpack('wallpaper');
    assert.equal(doc.type, 'web');
    assert.equal(doc.file, 'index.html');
    await inspect(await readFile(join(path, 'preview.png')));
    await output('html', 'p2_scene.html');
    for (const file of [join(path, doc.file), join(out, 'p2_scene.html')]) {
      const p = await context.newPage();
      try {
        await p.goto(pathToFileURL(file).href);
        await p.evaluate(() => window.__KAIWU_SCENE_MOTION__.ready);
        const a = await pixels(p.locator('canvas'));
        await p.waitForTimeout(500);
        const b = await pixels(p.locator('canvas'));
        assert.notEqual(a, b);
        proof[basename(file)] = [a, b];
      } finally {
        await p.close();
      }
    }
  });
  await check('scene video', async () => {
    const file = 'p2_scene.webm';
    await output('webm', file);
    const stream = JSON.parse(
      runTool('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', join(out, file)]),
    ).streams[0];
    proof.video = {
      frames: +stream.nb_read_frames,
      fps: stream.avg_frame_rate,
      width: stream.width,
      height: stream.height,
    };
    assert.equal(proof.video.frames, 360);
    assert.equal(proof.video.fps, '60/1');
    const samples = runTool('ffmpeg', [
      '-v',
      'error',
      '-i',
      join(out, file),
      '-vf',
      'fps=3,scale=160:-2',
      '-f',
      'framemd5',
      '-',
    ])
      .split('\n')
      .filter((s) => s.startsWith('0,'))
      .map((s) => s.split(',').at(-1));
    proof.video.unique = new Set(samples).size;
    assert(proof.video.unique > 3);
  });
  const depth = page.locator('[data-input=depth-upload]');
  const ramp = Uint8Array.from({ length: 256 * 144 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i >>> 2) % 256));
  const sample = Buffer.from(await (await encodePng({ width: 256, height: 144, data: ramp })).arrayBuffer());
  await depth.setInputFiles({ name: 'depth.png', mimeType: 'image/png', buffer: sample });
  await page.getByText(/深度:external-upload/).waitFor();
  await shot('p2_external_depth');
  await page.getByRole('button', { name: '遮罩画笔' }).click();
  await page.getByRole('button', { name: '深度图 Depth' }).click();
  await shot('p2_depth_overlay');
  await page.getByRole('button', { name: '深度图 Depth' }).click();
  await click('[data-channel=ripple]');
  await page.getByRole('button', { name: '清空当前通道' }).click();
  assert.equal((await stats()).maskNonZeroRatios.ripple, 0);
  await move(0.4, 0.6);
  await page.mouse.down();
  await page.mouse.up();
  assert((await stats()).maskNonZeroRatios.ripple > 0);
  await page.getByRole('button', { name: '热图叠加' }).click();
  await page.getByRole('button', { name: '擦除' }).click();
  await seek(1);
  const hot = await capture();
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.6);
  proof.erased = diff(hot, await capture());
  assert(proof.erased > 0);
  const flat = Buffer.from(
    await (await encodePng({ width: 64, height: 64, data: new Uint8Array(64 * 64 * 4) })).arrayBuffer(),
  );
  for (const [name, buffer] of [
    ['flat', flat],
    ['broken', Buffer.from('broken')],
  ]) {
    await depth.setInputFiles({ name: name + '.png', mimeType: 'image/png', buffer });
    const alert = page.getByRole('alert');
    proof[name] = await alert.innerText();
    assert.match(proof[name], /INVALID_DEPTH_MAP/);
    await shot('p2_invalid_' + name);
    await alert.click();
  }
  await page.locator('[data-input=image-upload]').setInputFiles(join(out, 'p2_scene_1.50.png'));
  await page.getByText(/深度:heuristic-auto/).waitFor();
  await page
    .locator('[data-input=psd-upload]')
    .setInputFiles(join(repo, 'assets/v37/editorial/live2d-parts/sample-seethrough.psd'));
  await page.locator('.ed-mesh [data-role]').first().waitFor();
  proof.psdLayers = await page.locator('.ed-mesh [data-role]').count();
  assert(proof.psdLayers >= 4);
  await page.locator('header nav button').first().click();
  await choose({ family: 'ark', id: 'ark-chronos' });
  await click('[data-action=to-scene-motion]');
  assert.equal((await stats()).backend, 'webgl2');
  await shot('p2_poster_to_motion');
  await click('[data-action=play]');
  await seek(0);
  const still = await capture();
  await seek(1.5);
  proof.poster = diff(still, await capture());
  assert(proof.poster > 0);
}
async function phaseThree({ click, shot, capture, seek, diff }) {
  const data = (facts.phase3 = {});
  const action = (key) => click('[data-action=' + key + ']');
  const physics = (key) => click('[data-physics=' + key + ']');
  const paper = page.locator('.sm-paper');
  const move = (x) =>
    paper.evaluate((el, x) => {
      const r = el.getBoundingClientRect();
      el.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          clientX: r.x + r.width * x,
          clientY: r.y + r.height / 2,
        }),
      );
    }, x);
  // Fixed CHERRY KISS eye regions at 0.33 s. Include zoom, drift and filtered edges.
  function split(rgba) {
    assert.equal(rgba.length, 1280 * 720 * 4);
    const outside = Buffer.from(rgba),
      inside = [];
    for (const [x, y, w, h] of [
      [474, 205, 130, 78],
      [665, 185, 135, 78],
    ]) {
      for (let j = y; j < y + h; j++) {
        const start = (1280 * j + x) * 4;
        inside.push(rgba.subarray(start, start + w * 4));
        outside.fill(0, start, start + w * 4);
      }
    }
    return { eye: sha(Buffer.concat(inside)), outside: sha(outside) };
  }
  async function sheet(bytes) {
    const info = await inspect(bytes);
    assert.deepEqual([info.width, info.height], [1600, 900]);
    const { data } = await decodePng(new Blob([bytes], { type: 'image/png' }));
    info.cells = [];
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        const body = [];
        for (let y = row * 300 + 30; y < row * 300 + 270; y++) {
          const i = (y * 1600 + col * 400) * 4;
          body.push(data.subarray(i, i + 1600));
        }
        const rgb = Buffer.concat(body);
        assert(new Set(rgb).size > 32, 'empty cell');
        info.cells.push(sha(rgb));
      }
    return info;
  }
  await check('web audit', async () => {
    data.web = await sheet(await download('[data-action=export-audit-sheet]', 'p3_web_audit_sheet.png'));
  });
  await check('native audit', async () => {
    const { path, doc } = await unpack('cpp');
    assert(doc.eyeKit.enabled && doc.eyeKit.followPointer && doc.physics.enabled);
    const exe = motionBin;
    const dest = join(out, 'p3_cpp_audit_sheet.png');
    const native = (data.native = JSON.parse(
      runTool(exe, ['audit-sheet', '--project', join(path, 'project.json'), '--out', dest, '--mode', 'all']),
    ));
    native.exeSha256 = sha(await readFile(exe));
    assert.equal(native.isHardwareGpu, 1);
    assert(native.elapsedMs <= 1000);
    assert.match(native.adapterName, /6800 XT/i);
    assert.deepEqual([native.gridCols, native.gridRows, native.panels.length], [4, 3, 12]);
    const bytes = await readFile(dest);
    native.sheet = await sheet(bytes);
    if (system.mcp.audit) assert.equal(native.sheet.pixelSha256, system.mcp.audit.png.pixelSha256);
  });
  await page.locator('.sm-tools').evaluate((el) => (el.scrollTop = 0));
  await action('play');
  await check('loop endpoints', async () => {
    await seek(0);
    const start = await capture();
    await seek(6);
    data.loopMad8 = diff(start, await capture());
    assert.equal(data.loopMad8, 0);
  });
  await seek(0.34);
  await seek(0.33);
  await physics('off');
  await action('toggle-parallax');
  await check('gaze', async () => {
    const hashes = (data.gaze = []);
    const frames = [];
    for (const [name, x] of [
      ['left', 0.05],
      ['center', 0.5],
      ['right', 0.95],
    ]) {
      await move(x);
      const pixels = await capture('p3_gaze_' + name);
      frames.push(pixels);
      hashes.push(split(pixels));
    }
    assert.equal(new Set(hashes.map((h) => h.eye)).size, 3);
    assert.equal(new Set(hashes.map((h) => h.outside)).size, 1);
    // Independently rasterize the bilinear alpha footprint with the same UV,
    // mesh, time and viewport. The three measured images use the unmodified app.
    const probe = await context.newPage();
    try {
      await probe.addInitScript(() => {
        const proto = WebGL2RenderingContext.prototype;
        const original = proto.shaderSource;
        proto.shaderSource = function (shader, source) {
          if (source.includes('vec3 eyeKit(')) {
            source = source.replace(/}\s*$/, `
              if (uTNorm >= 0.) {
                float a = eyeLayer(tSclera, (uv-uEyeKitBounds.xy)/uEyeKitBounds.zw).a;
                outColor = vec4(vec3(a > 0. ? 1. : 0.),1.);
              }
            }`);
          }
          original.call(this, shader, source);
        };
        proto.drawArraysInstanced = () => {}; // exclude overlay particles
      });
      await probe.goto(pathToFileURL(studio).href);
      for (const selector of ['[data-action=scene-motion]', '[data-action=play]', '[data-physics=off]', '[data-action=toggle-parallax]'])
        await probe.locator(selector).click();
      await probe.getByLabel('壁纸时间轴').evaluate(el => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '0.33');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const url = await probe.locator('.sm-paper canvas:visible').evaluate(c => c.toDataURL());
      const mask = (await decodePng(new Blob([Buffer.from(url.split(',')[1], 'base64')], { type: 'image/png' }))).data;
      assert.equal(mask.length, frames[0].length);
      let outsideMax8 = 0, insidePixels = 0;
      const eye = frames.map(() => []);
      for (let i = 0; i < mask.length; i += 4) {
        assert(mask[i] === 0 || mask[i] === 255);
        if (mask[i]) {
          insidePixels++;
          frames.forEach((f,j) => eye[j].push(f[i], f[i+1], f[i+2]));
        } else for (let c = i; c < i + 3; c++)
          outsideMax8 = Math.max(outsideMax8, Math.abs(frames[0][c]-frames[1][c]), Math.abs(frames[2][c]-frames[1][c]));
      }
      const eyeHashes = eye.map(p => sha(Buffer.from(p)));
      data.sclera = { insidePixels, outsideMax8, eyeHashes };
      assert(insidePixels > 1000 && insidePixels < 40000);
      assert.equal(new Set(eyeHashes).size, 3);
      assert.equal(outsideMax8, 0);
    } finally { await probe.close(); }
  });
  await action('toggle-parallax');
  await check('permission denied', async () => {
    await page.evaluate(
      () =>
        (navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException('Denied', 'NotAllowedError');
        }),
    );
    await action('toggle-camera');
    await page.getByRole('alert').filter({ hasText: 'CAMERA_UNAVAILABLE' }).waitFor();
    system.negative.camera = 'CAMERA_UNAVAILABLE';
    assert.equal(await page.locator('[data-action=camera-center]').count(), 0);
    await shot('p3_camera_denied');
  });
  await check('camera stream', async () => {
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 240;
      const ctx = c.getContext('2d');
      window.spot = 160;
      window.paint = setInterval(() => {
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, 320, 240);
        ctx.fillStyle = '#d69778';
        ctx.beginPath();
        ctx.arc(window.spot, 120, 46, 0, Math.PI * 2);
        ctx.fill();
      }, 30);
      navigator.mediaDevices.getUserMedia = async () => (window.stream = c.captureStream(30));
    });
    await action('toggle-camera');
    await page.locator('[data-action=camera-center]').waitFor();
    await page.waitForTimeout(200);
    const base = await capture();
    await page.evaluate(() => (window.spot = 45));
    await page.waitForTimeout(900);
    const tracked = await capture('p3_camera_tracked');
    data.camera = { source: 'canvas.captureStream', parallax: diff(base, tracked) };
    await action('toggle-gaze');
    await page.waitForTimeout(300);
    const fixed = split(await capture());
    await action('toggle-gaze');
    await physics('standard');
    await page.waitForTimeout(250);
    await action('camera-center');
    await page.waitForTimeout(350);
    data.camera.center = diff(base, await capture());
    report.advisory.camera = await page.locator('.sm-paper canvas:visible').evaluate(c => ({
      frames: Number(c.dataset.cameraFrames), meanMs: Number(c.dataset.cameraMeanMs), targetMs: 2,
    }));
    assert(report.advisory.camera.frames > 0 && Number.isFinite(report.advisory.camera.meanMs));
    await shot('p3_studio_camera_physics');
    await action('toggle-camera');
    assert(
      await page.evaluate(() => {
        clearInterval(window.paint);
        return !window.stream.active;
      }),
    );
    assert(data.camera.parallax > 0.5 && data.camera.center === 0);
    assert.notEqual(split(tracked).eye, fixed.eye);
    assert.equal(split(tracked).outside, fixed.outside);
    data.camera.gazeVerified = true;
    data.camera.streamReleased = true;
  });
  await check('invalid depth', async () => {
    await page.locator('[data-input=depth-upload]').setInputFiles({
      name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken'),
    });
    const alert = page.getByRole('alert').filter({ hasText: 'INVALID_DEPTH_MAP' });
    system.negative.depth = await alert.innerText();
    await alert.click();
  });
  await check('offline reopen', async () => {
    const fresh = await context.newPage();
    try {
      await fresh.goto(pathToFileURL(join(out, 'studio.html')).href);
      await fresh.locator('[data-action=scene-motion]').click();
      await fresh.locator('[data-action=toggle-gaze][aria-pressed=true]').waitFor();
      await fresh.locator('[data-physics=standard][aria-pressed=true]').waitFor();
      await fresh.locator('[data-action=toggle-camera][aria-pressed=false]').waitFor();
      data.reopened = true;
    } finally {
      await fresh.close();
    }
  });
  await check('spring after stop', async () => {
    // Only advance RAF timestamps. Chrome renders the real studio and its own solver.
    await page.evaluate(() => {
      const raf = window.requestAnimationFrame.bind(window);
      let queue = [],
        now;
      window.requestAnimationFrame = (fn) => queue.push(fn);
      window.advance = (ms) => {
        now += ms;
        const batch = queue;
        queue = [];
        batch.forEach((fn) => fn(now));
      };
        // Read uSpringImpulse.x from the actual std140 frame buffer.
        window.impulse = () => {
          const gl = document.querySelector('.sm-paper canvas').getContext('webgl2');
          const value = new Float32Array(1);
          gl.getBufferSubData(gl.UNIFORM_BUFFER, 48 * 4, value);
          return value[0];
        };
      return new Promise((resolve) =>
        raf((t) => {
          now = t;
          resolve();
        }),
      );
    });
    const advance = (ms) => page.evaluate((ms) => window.advance(ms), ms);
    // Remove view displacement and gaze lag to isolate the mesh and mask response.
    await action('toggle-parallax');
    await action('toggle-gaze');
    let baseline;
    for (const mode of ['off', 'soft', 'standard', 'bouncy']) {
      await seek(0.34);
      await seek(0.33);
      await physics('off');
      await action('play');
      await advance(20);
      await physics(mode);
      await move(0.03);
      await advance(20);
      await move(0.97);
      await advance(20);
      await move(0.5);
      for (let i = 0; i < 6; i++) await advance(20);
      const pixels = await capture(mode === 'bouncy' ? 'p3_physics_after_stop' : undefined);
      if (mode === 'off') baseline = pixels;
      else {
        data.physics ??= { stopMs: 120 };
        data.physics[mode] = diff(baseline, pixels);
        assert(data.physics[mode] > 0.1);
        // The crown must stay attached while the lower curls and pendants rebound.
        let crownMax = 0;
        for (let y = 0; y < 60; y++) {
          const start = (1280*y + 436)*4, end = (1280*y + 830)*4;
          for (let i = start; i < end; i++) crownMax = Math.max(crownMax, Math.abs(pixels[i]-baseline[i]));
        }
        (data.physics.crownMax8 ??= {})[mode] = crownMax;
        assert.equal(crownMax, 0);
      }
    }
    await seek(0.33);
    await physics('off');
    await move(0.5);
    await action('play');
    await advance(1000/60);
    await physics('standard');
    for (const x of [0.1, 0.9]) { await move(x); await advance(1000/60); }
    await move(0.5);
    const samples = data.physics.impulseAt50_150_300_2000ms = await page.evaluate(() => {
      const values = [];
      for (let i = 1; i <= 120; i++) {
        window.advance(1000/60);
        if ([3,9,18,120].includes(i)) values.push(window.impulse());
      }
      return values;
    });
    assert(samples[0] > samples[1] && samples[1] > 0 && samples[2] < 0 && Math.abs(samples[3]) < .001);
    const measured = delivery
      ? json(await readFile(join(dirname(motionBin), 'verify-report.json'))).facts.engine
      : JSON.parse(runTool(join(dirname(motionBin), 'engine_tests.exe'), []));
    data.physics.native = measured.impulseAt50_150_300ms;
    data.physics.maxDelta = Math.max(...data.physics.native.map((n,i) => Math.abs(n - samples[i])));
    assert(data.physics.maxDelta < 1e-6);
  });
  await check('paused motion in studio, HTML and Wallpaper Engine web export', async () => {
    await seek(.33);
    await action('toggle-parallax');
    await action('toggle-gaze');
    const exercise = async (p, host) => {
      const result = await p.evaluate(async host => {
        const studio = host === 'studio';
        if (!studio) {
          const api = window.__KAIWU_SCENE_MOTION__;
          await api.ready;
          api.seek(.33);
          if (host === 'wallpaper') window.wallpaperPropertyListener.setPaused(true);
          else api.pause();
        }
        const canvas = document.querySelector(studio ? '.sm-paper canvas' : 'canvas');
        const gl = canvas.getContext('webgl2'), frame = new Float32Array(64);
        const r = canvas.getBoundingClientRect(), target = studio ? canvas : window;
        const move = x => target.dispatchEvent(new PointerEvent('pointermove', {
          bubbles: true, clientX: r.left + (x+1)*r.width/2, clientY: r.top + r.height/2,
        }));
        const step = () => {
          window.advance(1000/60);
          gl.getBufferSubData(gl.UNIFORM_BUFFER,0,frame);
          if (Math.abs(frame[0]*6-.33) > 1e-6) throw Error('Paused timeline drifted');
          return [frame[2],frame[48],frame[62]];
        };
        for (let i=1; i<=60; i++) { move(i*.005); step(); }
        const slow = step();
        move(-.92);
        const swing = Array.from({length:40},step);
        if (studio) canvas.dispatchEvent(new PointerEvent('pointerout',{bubbles:true}));
        else document.dispatchEvent(new PointerEvent('pointerleave'));
        const exit = Array.from({length:120},step);
        return { slow, swing:swing[6], rebound:swing[21], exit:exit[6], rest:exit.at(-1) };
      },host);
      assert(result.slow[0] > .25 && result.slow[1] > 0);
      assert(result.swing[1] < -.01 && result.swing[2] < -.01 && result.rebound[1] > .003);
      assert(result.exit[1] > .01 && result.rest.every(n => Math.abs(n) < .0001));
      return result;
    };
    data.paused = {studio: await exercise(page,'studio')};
    const standalone = await output('html'), zip = await output('wallpaper');
    const archive = join(temp,'wallpaper.zip');
    await writeFile(archive,zip);
    runTool('tar',['-xf',archive,'-C',temp,'index.html','project.json']);
    assert.equal(json(await readFile(join(temp,'project.json'))).file,'index.html');
    assert.equal(sha(standalone),sha(await readFile(join(temp,'index.html'))));
    await writeFile(join(temp,'scene.html'),standalone);
    for (const [host,file] of [['html','scene.html'],['wallpaper','index.html']]) {
      const player = await context.newPage();
      try {
        await player.addInitScript(() => {
          let now = 0, tick;
          performance.now = () => 0;
          window.requestAnimationFrame = fn => { tick = fn; return 1; };
          window.advance = ms => tick(now += ms);
        });
        await player.goto(pathToFileURL(join(temp,file)).href);
        data.paused[host] = await exercise(player,host);
      } finally { await player.close(); }
    }
    assert.deepEqual(data.paused.html,data.paused.wallpaper);
  });
}

async function phaseFour() {
  const inputs = resolve(
    values['stranger-dir'] ?? join(buildRoot, 'Kaiwu-v3.7-Generative-P4/stranger-inputs'),
  );
  const p4 = (facts.phase4 = {
    scenes: [],
    heads: [],
    variants: [],
    sheets: {},
    engineSha256: sha(await readFile(motionBin)),
  });
  const click = (selector) => page.locator(selector).click();
  const shot = (name) => page.screenshot({ path: join(out, name + '.png') });
  const gpu = () => page.locator('.ed-backend[data-backend="webgl2"]').waitFor();
  const projects = await mkdtemp(join(out, 'projects-'));
  const rig = (kind, name, args) =>
    json(
      runTool('python', [
        '-B',
        join(repo, 'scripts/v37/motion/auto-rig-' + kind + '.py'),
        '--provider',
        'offline-local',
        '--out-dir',
        join(projects, name),
        ...args,
      ]),
    );
  async function audit(file, project) {
    if (project)
      runTool(motionBin, [
        file.includes('headrig') ? 'headrig-audit-sheet' : 'audit-sheet',
        '--project',
        project,
        '--out',
        join(out, file),
      ]);
    const stream = json(runTool('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', join(out, file)]))
      .streams[0];
    assert.deepEqual([stream.width, stream.height, stream.codec_name], [1600, 900, 'png']);
    const raw = spawnSync(
      'ffmpeg',
      ['-v', 'error', '-i', join(out, file), '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
      { windowsHide: true, maxBuffer: 5000000 },
    );
    assert.equal(raw.status, 0);
    assert.equal(raw.stdout.length, 1600 * 900 * 3);
    const tiles = new Set();
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) {
        const hash = createHash('sha256');
        for (let y = 35; y < 295; y++) {
          const offset = ((300 * j + y) * 1600 + i * 400 + 60) * 3;
          hash.update(raw.stdout.subarray(offset, offset + 840));
        }
        tiles.add(hash.digest('hex'));
      }
    p4.sheets[file] = {
      width: stream.width,
      height: stream.height,
      pixels: sha(raw.stdout),
      uniqueTiles: tiles.size,
    };
    assert(tiles.size > 1, 'Static sheet ' + file);
    if (file.includes('headrig') && file.includes('_audit')) {
      assert.equal(tiles.size, 12);
      const oppositeEyeMax8 = [];
      for (const [column, left, right] of [[1,208,300],[2,100,192]]) {
        let peak = 0;
        for (let y = 115; y < 200; y++) {
          for (let k = (y*1600+left)*3; k < (y*1600+right)*3; k++)
            peak = Math.max(peak, Math.abs(raw.stdout[k] - raw.stdout[k+(300*1600+column*400)*3]));
        }
        oppositeEyeMax8.push(peak);
      }
      p4.sheets[file].oppositeEyeMax8 = oppositeEyeMax8;
      assert.deepEqual(oppositeEyeMax8,[0,0],file);
    }
  }
  await click('[data-action=scene-motion]');
  await gpu();
  const sceneInput = page.locator('[data-action=import-scene-project] input');
  const sources = [
    ['portrait', 'cyber', '482fa8c0eec2f3cceb5a15f2e509d58fdffb04d8ca05530152d8ad7b6a74821c'],
    ['landscape', 'shrine', '9e3ad06a74c57da411076415e1bdbc6408d9716b5cb92b2c2dd5292a2074c228'],
  ];
  for (const [kind, id, hash] of sources) {
    const image = join(inputs, 'stranger_' + kind + '_' + id + '.png');
    assert.equal(sha(await readFile(image)), hash);
    const gen = rig('scene', kind, ['--image', image]);
    const scene = json(await readFile(gen.projectPath));
    const inspection = json(runTool(motionBin, ['inspect','--project',gen.projectPath]));
    assert(inspection.ok && inspection.isHardwareGpu);
    assert.equal(scene.schemaVersion, '3.7.4');
    assert.equal(gen.modeDetected, kind);
    if (kind === 'portrait') assert.equal(gen.faceProtectionMax8, 0);
    assert.equal(gen.crownRootProtection.topMax8, 0);
    const prefix = 'p4_stranger_' + kind;
    await audit(prefix + '_audit.png', gen.projectPath);
    const result = {
      kind,
      hash,
      title: scene.title,
      projectPath: gen.projectPath,
      inspection,
      faceProtectionMax8: gen.faceProtectionMax8,
      crown: gen.crownRootProtection,
      hasEyeKit: gen.hasEyeKit,
    };
    p4.scenes.push(result);
    await sceneInput.setInputFiles(gen.projectPath);
    await page.getByText(scene.title, { exact: true }).waitFor();
    await gpu();
    await overflow(page);
    await shot(prefix + '_loaded');
    if (kind === 'portrait') await shot('p4_stranger_loaded_in_studio');
    await download('[data-action=export-audit-sheet]', prefix + '_web.png');
    await audit(prefix + '_web.png');
    const zip = join(temp, kind + '.zip');
    await writeFile(zip, await output('cpp'));
    await page.getByText('重载 CHERRY KISS', { exact: true }).click();
    await gpu();
    await sceneInput.setInputFiles(zip);
    await page.getByText(scene.title, { exact: true }).waitFor();
    await gpu();
    result.zipReopened = true;
  }
  // Direct image import exercises the local estimator independently of Python.
  await page.locator('[data-input=image-upload]').setInputFiles(join(inputs, 'stranger_portrait_cyber.png'));
  await page.getByText('stranger_portrait_cyber.png', { exact: true }).waitFor();
  await gpu();
  const single = join(temp, 'single.zip');
  await writeFile(single, await output('cpp'));
  p4.singleImage = json(
    runTool('python', [
      '-c',
      [
        'import json,sys,zipfile,io',
        'from PIL import Image',
        'z=zipfile.ZipFile(sys.argv[1])',
        'p=json.loads(z.read("project.json"))',
        'm=Image.open(io.BytesIO(z.read(p["maskMapPath"]))).convert("RGBA")',
        'print(json.dumps(dict(extrema=m.getextrema(),top=m.crop((0,0,m.width,1)).getextrema())))',
      ].join('\n'),
      single,
    ]),
  );
  assert(p4.singleImage.extrema.every(([lo, hi]) => lo === 0 && hi > 0));
  assert(p4.singleImage.top.every(([, hi]) => hi === 0));
  await click('[data-motion-mode=headrig]');
  await gpu();
  await overflow(page);
  await shot('p4_studio_headrig');
  for (const [i, args] of [
    ['', ['--preset', 'bald-studio']],
    ['_custom', ['--image', join(inputs, 'stranger_portrait_cyber.png'), '--seed', '3741']],
  ]) {
    const gen = rig('headrig', 'head' + i, args);
    const head = json(await readFile(gen.projectPath));
    await page.locator('[data-input=headrig]').setInputFiles(gen.projectPath);
    await page.getByText(head.title, { exact: true }).waitFor();
    await gpu();
    await audit('p4_headrig' + i + '_cpp_audit.png', gen.projectPath);
    const web = 'p4_headrig' + i + '_web_audit.png';
    await output('audit', web);
    await audit(web);
    p4.heads.push({ title: head.title, projectPath: gen.projectPath, sha256: sha(await readFile(gen.projectPath)), recipe: head.recipe });
  }
  assert.notDeepEqual(p4.heads[0].recipe, p4.heads[1].recipe);
  for (let i = 0; i < 2; i++) {
    await click('[data-action=regenerate-character]');
    const seed = await page.locator('[data-seed]').getAttribute('data-seed');
    const file = join(temp, 'variant' + i + '.png');
    await page.locator('.sm-paper').screenshot({ path: file });
    p4.variants.push({ seed, sha256: sha(await readFile(file)) });
  }
  assert.notEqual(p4.variants[0].seed, p4.variants[1].seed);
  assert.notEqual(p4.variants[0].sha256, p4.variants[1].sha256);
  runTool('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    join(temp, 'variant0.png'),
    '-i',
    join(temp, 'variant1.png'),
    '-filter_complex',
    'hstack',
    '-frames:v',
    '1',
    join(out, 'p4_headrig_regen_variants.png'),
  ]);
  const zip = join(temp, 'character.zip');
  await writeFile(zip, await output('cpp'));
  assert.deepEqual(runTool('tar', ['-tf', zip]).trim().split(/\r?\n/), ['project.json']);
  runTool('tar', ['-xf', zip, '-C', temp]);
  await audit('p4_headrig_export_cpp.png', join(temp, 'project.json'));
  const html = join(temp, 'character.html');
  await writeFile(html, await output('html'));
  const standalone = await context.newPage();
  await standalone.goto(pathToFileURL(html).href);
  await standalone.locator('canvas[data-backend=webgl2]').waitFor();
  await standalone.mouse.move(340, 360);
  await standalone.waitForTimeout(250);
  await standalone.close();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          throw new DOMException('denied', 'NotAllowedError');
        },
      },
    }),
  );
  await click('[data-action=toggle-camera]');
  await page.locator('[role=alert]').filter({ hasText: 'CAMERA_UNAVAILABLE' }).waitFor();
  await shot('p4_camera_denied');
  system.negative.camera = 'CAMERA_UNAVAILABLE';
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (k, ...args) {
      return k === 'webgl2' ? null : get.call(this, k, ...args);
    };
  });
  await page.reload();
  await click('[data-action=scene-motion]');
  await click('[data-motion-mode=headrig]');
  await page.getByText('Canvas2D 降级', { exact: true }).waitFor();
  await shot('p4_headrig_fallback');
  system.negative.webgl2 = 'Canvas2D 降级';
  await overflow(page);
  const bad = join(temp, 'invalid.png');
  await writeFile(bad, 'broken');
  const rejected = spawnSync(
    'python',
    [
      '-B',
      join(repo, 'scripts/v37/motion/auto-rig-scene.py'),
      '--image',
      bad,
      '--provider',
      'offline-local',
      '--out-dir',
      join(temp, 'broken'),
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  assert(rejected.status !== 0 && /INVALID_IMAGE/.test(rejected.stdout + rejected.stderr));
  system.negative.corrupt = 'INVALID_IMAGE';
  const invalid = json(await readFile(join(temp, 'project.json')));
  invalid.customTextures = { faceSkinPath: 'https://example.invalid/face.png' };
  const external = join(temp, 'external.json');
  await writeFile(external, JSON.stringify(invalid));
  const blocked = spawnSync(motionBin, ['headrig-inspect', '--project', external], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert(blocked.status !== 0 && /KM_ERR_EXTERNAL_URL/.test(blocked.stdout + blocked.stderr));
  system.negative.external = 'KM_ERR_EXTERNAL_URL';
}

// Adapt licensed cropped See-through pieces to a shared 536-square UV canvas.
// The two painted eyes are split at the centre, not fabricated iris/lash layers.
async function phase5a() {
  const { withStudio, closeups } = await import('./motion/rig-qa-matrix.mjs');
  const { createHeadRigPreset } = await load(join(repo, 'packages/live2d-runtime/src/headrig-presets.ts'));
  const project = createHeadRigPreset('silver-frost');
  const root = join(repo, 'assets/v37/editorial/live2d-parts');
  const manifest = json(await readFile(join(root, 'manifest.json')));
  const files = {};
  for (const a of manifest.parts.filter(a => ['face_base', 'hair_front', 'body_torso', 'hands_gesture', 'hair_back', 'eyes_obsess'].includes(a.id))) {
    const bytes = await readFile(join(root, a.file));
    assert.equal(sha(bytes), a.sha256);
    files[a.id] = { ...a, uri: 'data:image/png;base64,' + bytes.toString('base64') };
  }
  await mkdir(out, { recursive: true });
  const projectPath = join(out, 'p5a-silver.json');
  await writeFile(projectPath, JSON.stringify(project));
  const result = await withStudio(studio, async (page, install) => {
    await page.waitForFunction(()=>document.querySelector('.hr-layout[data-preset=cyber-rain-live2d] canvas[data-backend=webgl2]')?.rigQA);
    const stage = page.locator('.hr-layout canvas');
    assert.deepEqual(await stage.evaluate(c=>[c.width,c.height]),[1280,720]);
    await page.mouse.move(0,0);
    await page.screenshot({path:join(out,'p5a2_studio_cyber_cinema.png'),fullPage:true});
    const audit = async file => {
      const pending = page.waitForEvent('download');
      await page.click('[data-export=audit]');
      await (await pending).saveAs(join(out, file));
    };
    await audit('p5a2_cyber_web_audit.png');
    const gpu = await install(project);
    await audit('p5a_headrig_web_audit.png');
    await page.click('[data-vowel=O]');
    await page.waitForSelector('[data-vowel=O][aria-pressed=true]');
    await page.waitForSelector('[data-action=bangs][aria-pressed=true]');
    await page.mouse.move(0, 0);
    await page.screenshot({ path: join(out, 'p5a_studio_headrig_skull.png') });
    const { file: closeup } = await closeups(page, out);
    const layeredPack = await page.evaluate(async ({ files, width, height }) => {
      const size = height, parts = {};
      const point = (x, y) => [(x - (width - size) / 2) / size, y / size];
      const faceCenter = point(480, 188), eyeLCenter = point(436, 203), eyeRCenter = point(524, 203);
      async function layer(key, ids, pivot, side = 0) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        if (side) { ctx.rect(side < 0 ? 0 : size / 2, 0, size / 2, size); ctx.clip() }
        for (const id of ids) {
          const f = files[id], img = new Image();
          img.src = f.uri; await img.decode();
          ctx.drawImage(img, Math.round(f.bounds.x * width) - (width - size) / 2, Math.round(f.bounds.y * height));
        }
        if (key === 'rearHair') {
          // The See-through cutout omits hair entirely behind the resting face.
          // Extend its dark inner contour beneath the strands before deformation.
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = '#42211d';
          ctx.beginPath();
          ctx.ellipse(size / 2, 178, 101, 129, 0, 0, 2 * Math.PI);
          ctx.fill();
        }
        parts[key] = { dataUri: c.toDataURL(), pivot, zBase: files[ids[0]].zIndex };
      }
      await layer('rearHair', ['hair_back'], faceCenter);
      await layer('body', ['body_torso', 'hands_gesture'], point(480, 300));
      await layer('faceBase', ['face_base'], faceCenter);
      await layer('hairFront', ['hair_front'], faceCenter);
      await layer('eyeScleraL', ['eyes_obsess'], eyeLCenter, -1);
      await layer('eyeScleraR', ['eyes_obsess'], eyeRCenter, 1);
      return { schemaVersion: '3.7.6-nb3-pack', canvasWidth: size, canvasHeight: size, faceCenter, eyeLCenter, eyeRCenter, mouthCenter: point(484, 259), collarTopY: 310 / size, parts };
    }, { files, width: manifest.width, height: manifest.height });
    const layered = { ...project, title: 'See-through · duality-obsess', layeredPack, sourceProvenance: { mode: 'external-image', sourceImageSha256: manifest.sourceSha256 } };
    await install(layered);
    await audit('p5a_layered_skull_audit.png');
    const { file: layeredCloseup } = await closeups(page, out, true);
    return { gpu, closeup, layeredCloseup, closeupPreset: 'silver-frost', layeredSkullSource: 'repository-demo',
      studioSha256: sha(await readFile(studio)), source: manifest.sourceAsset, generator: manifest.generator, parts: Object.values(files).map(({ file, sha256 }) => ({ file, sha256 })), adaptation: 'See-through PNG crops, rear hair shadow fill, merged torso/hands, split painted eyes, procedural closed lids and mouth. No live NB3 call.' };
  });
  runTool(motionBin, ['headrig-audit-sheet', '--project', projectPath, '--out', join(out, 'p5a_headrig_cpp_audit.png')]);
  const nativeCyber=json(runTool(motionBin,['headrig-audit-sheet','--project',
    join(repo,'assets/v37/editorial/headrig-cyber/headrig-project.json'),'--out',join(out,'p5a2_cyber_cpp_audit.png')]));
  assert(nativeCyber.isHardwareGpu && /6800 XT/i.test(nativeCyber.adapterName));
  assert.match(result.gpu.renderer,/6800 XT/i);
  const panels = {};
  for (const backend of ['cpp','web']) {
    const png=await decodePng(new Blob([await readFile(join(out,'p5a2_cyber_'+backend+'_audit.png'))],{type:'image/png'}));
    assert.deepEqual([png.width,png.height],[1600,900]);
    panels[backend]=png.data;
  }
  for (const kind of ['headrig_cpp', 'headrig_web', 'layered_skull']) {
    const png = await decodePng(new Blob([await readFile(join(out, 'p5a_' + kind + '_audit.png'))], { type: 'image/png' }));
    assert.deepEqual([png.width, png.height], [1600, 900]);
    panels[kind] = png.data;
  }
  // Compare the complete native viewport, excluding localized labels and separators.
  const panelMad8 = (cpp,web) => Array.from({ length: 12 }, (_, n) => {
    const left = (n % 4) * 400 + 1, top = Math.floor(n / 4) * 300 + 27;
    let total = 0;
    for (let y = top; y < top + 272; y++) for (let x = left; x < left + 398; x++) {
      const offset = 4 * (1600 * y + x);
      for (let k = offset; k < offset + 3; k++)
        total += Math.abs(cpp[k] - web[k]);
    }
    return total / (398 * 272 * 3);
  });
  result.cyberPanelMad8=panelMad8(panels.cpp,panels.web);
  result.cyberAdapter=nativeCyber.adapterName;
  assert(Math.max(...result.cyberPanelMad8)<1,'Cyber RGB MAD '+result.cyberPanelMad8);
  result.auditPanelMad8=panelMad8(panels.headrig_cpp,panels.headrig_web);
  assert(Math.max(...result.auditPanelMad8) < .5, 'HeadRig audit RGB MAD ' + result.auditPanelMad8);
  if (values['capture-headrig']) {
    const capture = spawnSync(process.execPath, [join(repo, 'scripts/v37/motion/capture-headrig.mjs'), '--out-dir', join(out, 'headrig-video')], { windowsHide: true, stdio: 'inherit' });
    assert.equal(capture.status, 0);
  }
  const cards = [
    ['p5a2_studio_cyber_cinema.png','赛博雨夜 · 工作室默认首屏'],
    ['p5a2_cyber_web_audit.png','赛博雨夜 · WebGL2 姿态表'],
    ['p5a2_cyber_cpp_audit.png','赛博雨夜 · D3D11 姿态表'],
    [result.closeup, '01　Silver Frost · 2× 特写（点击查看原图）'],
    [result.layeredCloseup, '仓内演示贴图 · 2× 特写 · 仰俯 ±30° 与歪头底边'],
    ['p5a_headrig_web_audit.png', '02　WebGL2 姿态表'],
    ['p5a_headrig_cpp_audit.png', '03　D3D11 姿态表'],
    ['p5a_layered_skull_audit.png', '04　layered_skull · 仓内演示素材，未执行在线 NB3 拆件'],
    ['p5a_studio_headrig_skull.png', '05　离线工作室'],
  ];
  for (const [file, caption] of [
    ['cyber-cinema-qa/qa-closeup-2x.png','赛博雨夜 · 2× 特写'],
    ['cyber-cinema-qa/qa-matrix-5x5.png','赛博雨夜 · 仰俯与侧转'],
    ['cyber-cinema-qa/qa-expressions-strip.png','赛博雨夜 · 表情与口型'],
    ['rig-qa-bald/qa-closeup-2x.png', 'Bald Studio · 2× 特写'],
    ['rig-qa-silver/qa-matrix-5x5.png', 'Silver Frost · 25 组仰俯与侧转'],
  ]) {
    const metrics = join(out, dirname(file), 'qa-metrics.json');
    if (!existsSync(metrics) || !existsSync(join(out, file))) continue;
    const qa = json(await readFile(metrics));
    if (qa.passed && qa.studioSha256 === result.studioSha256) cards.push([file, caption]);
  }
  const video='cyber-cinema-qa/p5a_live2d_5chapter_showcase.mp4';
  if (cards.some(([file])=>file.startsWith('cyber-cinema-qa/'))) {
    const qa=json(await readFile(join(out,'cyber-cinema-qa/qa-metrics.json')));
    if (qa.video && qa.video.sha256===sha(await readFile(join(out,video)))) {
      result.cyberVideo=video;
      result.cyberCapture=qa.video;
      const frames='cyber-cinema-qa/qa-5chapter-decoded.png';
      if (existsSync(join(out,frames))) cards.push([frames,'赛博雨夜 · 五章解码抽帧']);
    }
  }
  cards.sort(([a],[b])=>Number(b.includes('cyber'))-Number(a.includes('cyber')));
  const closeupSha256 = sha(await readFile(join(out, result.closeup)));
  await writeFile(join(out, 'p5a-gallery-report.json'), JSON.stringify({ ...result, closeupSha256,
    images: cards.map(([file, caption]) => ({ file, caption })),
    motionSha256: sha(await readFile(motionBin)), captured: !!values['capture-headrig'] }, null, 2));
  await writeFile(join(out, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>开物 3.7 · 赛博雨夜</title>
    <style>body{max-width:1280px;margin:auto;background:#f7f5ee;color:#182139;padding:3vw;font:16px/1.6 system-ui}
    h1{border-top:6px solid;padding-top:.6em;margin-bottom:.2em}figure{margin:2em 0}img{width:100%;display:block}figcaption{font-weight:700;margin-bottom:.5em}
    a{color:#0f6179}nav{display:flex;gap:1.4em;flex-wrap:wrap;margin:1em 0 2em}img[src*="decoded"]{max-width:640px;margin:auto}</style>
    <h1>赛博雨夜　·　映画厚涂 Live2D</h1>
    <p>开物 3.7　/　HeadRig　/　WebGL2 与 D3D11 的 12 格画面最大平均色差为 ${Math.max(...result.cyberPanelMad8).toFixed(4)} / 255。点击图片查看原尺寸。</p>
    <nav><a href="p5a2_studio_cyber_cinema.png">工作室首屏</a><a href="p5a-gallery-report.json">采集记录</a>
    ${result.cyberVideo?'<a href="cyber-cinema-qa/qa-metrics.json">姿态与像素检测</a><a href="'+result.cyberVideo+'">五章演出 · 60 fps</a>':''}</nav>
    ${result.cyberVideo?'<video controls preload="metadata" style="width:100%" src="'+result.cyberVideo+'"></video>':''}
    ${cards.map(([file, caption]) => `<figure><figcaption>${caption}</figcaption><a href="${file}"><img src="${file}" alt="${caption}"></a></figure>`).join('')}
    <a href="p5a-gallery-report.json">查看采集记录</a></html>`);
}
