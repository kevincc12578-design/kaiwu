import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

function resolveBuildRoot(repoRoot) {
  const dir = resolve(repoRoot);
  const parent = dirname(dir);
  return basename(dir) === 'ctrl-kw37' &&
    (existsSync(join(parent, '.git')) || existsSync(join(parent, 'package.json')))
    ? join(parent, 'build')
    : join(dir, 'build');
}

const { values } = parseArgs({ options: { out: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
if (values.help) {
  console.log('pnpm build:editorial-html [--out <FILE>]  默认 <主仓>/build/开物v3.7-平面与Live2D创作工作室.html');
  process.exit(0);
}
const repo = fileURLToPath(new URL('../../', import.meta.url));
const root = join(repo, 'apps/workbench');
const buildRoot = resolveBuildRoot(repo);
const out = resolve(values.out ?? join(buildRoot, '开物v3.7-平面与Live2D创作工作室.html'));
const require = createRequire(join(root, 'package.json'));
const { build } = require('vite');
const temp = await mkdtemp(join(tmpdir(), 'kaiwu-html-'));

// The 24 runtime textures are ordinary static Vite imports. Preserve the
// unsplit originals and registration evidence once, outside the JS bundle.
async function cyberPack() {
  const root = join(repo,'assets/v37/editorial/headrig-cyber');
  const manifest = JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
  const project = JSON.parse(await readFile(join(root,'headrig-project.json'),'utf8'));
  if (JSON.stringify(project.ccsAnchors)!==JSON.stringify(manifest.ccsAnchors)) throw Error('CCS_REGISTRATION_MISMATCH');
  const extra = { 'manifest.json':manifest, 'headrig-project.json':project };
  const runtime = new Map();
  if (manifest.layers.length!==16 || Object.keys(manifest.parts).length!==24) throw Error('INVALID_CYBER_PACK');
  for (const [key,part] of Object.entries(manifest.parts)) {
    const ref=project.layeredPack.parts[key];
    if (part.path!==ref.path || part.sha256!==ref.sha256) throw Error('CYBER_REFERENCE '+key);
    runtime.set(part.path,part);
  }
  for (const layer of manifest.layers) {
    if (!/^parts\/\w+\.(png|jpe?g)$/.test(layer.path)) throw Error('INVALID_CYBER_PATH');
    if (runtime.has(layer.path)) {
      if (runtime.get(layer.path).sha256!==layer.sha256) throw Error('CYBER_LAYER '+layer.path);
      continue;
    }
    const bytes = await readFile(join(root,layer.path));
    if (createHash('sha256').update(bytes).digest('hex')!==layer.sha256) throw Error('CYBER_LAYER '+layer.path);
    extra[layer.path]=bytes.toString('base64');
  }
  for (const file of ['compare.jpg','contact.jpg','rear_hair.json','rear_hair.png'])
    extra['qa/'+file]=(await readFile(join(root,'qa',file))).toString('base64');
  return { runtime:[...runtime.values()].map(p=>({...p,file:'assets/v37/editorial/headrig-cyber/'+p.path})),
    archive:JSON.stringify(extra).replaceAll('<','\\u003c') };
}

async function verifyAssets(html, cyber) {
  const root = join(repo, 'assets/v37/editorial');
  const read = async (dir) => JSON.parse(await readFile(join(root, dir, 'manifest.json'), 'utf8')).assets;
  const { parts } = JSON.parse(await readFile(join(root, 'live2d-parts/manifest.json'), 'utf8'));
  if (parts.length !== 9) throw Error('INVALID_PART_COUNT');
  const manifest = JSON.parse(await readFile(join(root, 'scene-motion/manifest.json'), 'utf8'));
  const eyes = manifest.eyeKit.layers;
  if (
    eyes.length !== 4 ||
    !['sclera', 'iris', 'upper-lash', 'lower-lash'].every((id) =>
      eyes.some((a) => a.file === 'eye-' + id + '.png'),
    )
  )
    throw Error('INVALID_EYE_KIT');
  const scene = [manifest.masterImage, manifest.depthMap, manifest.maskMap, ...manifest.overlays];
  if (
    scene.length !== 5 ||
    !['master', 'depth', 'masks', 'blink', 'mouth'].every((id) =>
      scene.some((a) => a.file === 'cherry-kiss-' + id + '.png'),
    )
  )
    throw Error('INVALID_SCENE_ASSETS');
  const sources = [
    ...cyber,
    ...[...scene, ...eyes].map((a) => ({ ...a, file: 'assets/v37/editorial/scene-motion/' + a.file })),
    ...parts.map((a) => ({ ...a, file: 'assets/v37/editorial/live2d-parts/' + a.file })),
    ...(await read('.')),
    ...Object.values(await read('packs')).map((a) => ({
      ...a,
      file: 'assets/v37/editorial/packs/' + a.file,
    })),
  ];
  const known = new Set();
  for (const entry of sources) {
    if (!/^assets\/v37\/editorial\/((packs|live2d-parts|scene-motion|headrig-cyber\/(parts|sides))\/)?[\w-]+\.(png|jpe?g)$/.test(entry.file))
      throw Error('INVALID_ASSET_PATH');
    const png = await readFile(join(repo, entry.file));
    if (createHash('sha256').update(png).digest('hex') !== entry.sha256)
      throw Error('INVALID_ASSET ' + entry.file);
    entry.data = png.toString('base64');
    known.add(entry.data);
  }
  const embedded = new Set(
    Array.from(html.matchAll(/data:image\/(?:png|jpeg);base64,([a-z0-9+/]+={0,2})/gi), (m) => m[1]),
  );
  if (
    /data:image\/(?!(?:png|jpeg);)[a-z0-9.+-]+;base64,[a-z0-9+/]+/i.test(html) ||
    embedded.size !== 29 + new Set(cyber.map(a=>a.data)).size ||
    ![...sources]
      .filter((a) => /duality-(sweet|obsess|fang)\.png$|live2d-parts|scene-motion|headrig-cyber/.test(a.file))
      .every((a) => embedded.has(a.data)) ||
    [...embedded].some((data) => !known.has(data))
  )
    throw Error('UNLISTED_ASSET ' + embedded.size);
}

function verify(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const shell = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  if (
    scripts.length !== 1 ||
    scripts[0][1].trim() ||
    !scripts[0][2].trim() ||
    !shell.includes('<style>') ||
    /<(?:link|script)\b|https?:\/\/|@import\b|url\(\s*(?!['"]?data:)/i.test(shell) ||
    /fetch\(\s*['"](?:\/api\/|https?:\/\/)|import\(|<(?:script|link)\b[^>]*(?:src=|stylesheet)/i.test(
      scripts[0][2],
    )
  ) {
    throw Error('离线封装检查失败，请检查外部资源或脚本');
  }
}

try {
  const result = await build({
    root,
    publicDir: false,
    base: './',
    logLevel: 'warn',
    build: {
      chunkSizeWarningLimit: 12000,
      outDir: temp,
      modulePreload: false,
      cssCodeSplit: false,
      assetsInlineLimit: Infinity,
      rollupOptions: {
        input: join(root, 'standalone-editorial.html'),
        output: { format: 'iife', inlineDynamicImports: true },
      },
    },
  });
  const files = result.output;
  const js = files.filter((f) => f.type === 'chunk');
  const css = files.filter((f) => f.fileName.endsWith('.css'));
  if (js.length !== 1 || css.length !== 1 || files.length !== 3) throw Error('预期仅生成 HTML、JS 和 CSS');
  const page = await readFile(join(temp, 'standalone-editorial.html'), 'utf8');
  const cyber = await cyberPack();
  const html = page
    .replace(/<link\b[^>]*rel="stylesheet"[^>]*>/i, () => '<style>' + css[0].source + '</style>')
    .replace(/<script\b[^>]*src="[^"]+"[^>]*><\/script>/i, '')
    .replace(
      '</body>',
      () => '<template id="headrig-cyber-source">'+cyber.archive+'</template><script>' + js[0].code.replace(/<\/script/gi, '<\\/script') + '</script>\n</body>',
    );
  if (!js[0].code.includes('requestIdleCallback')) throw Error('MISSING_IDLE_THUMBNAILS');
  verify(html);
  for (const marker of ['data-motion-mode','regenerate-character','import-scene-project','3.7.5-headrig','data-vowel','body-link','motion-chain','stepMotionIntent','3.7.6-nb3-pack','translucentBrowAlpha'])
    if (!html.includes(marker)) throw Error('Missing offline capability ' + marker);
  await verifyAssets(html,cyber.runtime);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html);
  const bytes = await readFile(out);
  verify(bytes.toString());
  console.log(out, bytes.length, 'bytes', 'SHA-256', createHash('sha256').update(bytes).digest('hex'));
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
