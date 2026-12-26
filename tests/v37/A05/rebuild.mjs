import { chromium } from 'playwright-core';
import { build } from '../../../apps/workbench/node_modules/vite/dist/node/index.js';
import { compileProjectScaffold } from '../../../packages/compiler/src/index.ts';
import { mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const app = resolve('apps/workbench');
const contract = JSON.parse(readFileSync(join(app, 'templates/v34/flagship-veltrix-revenue/contract.json'), 'utf8'));
const result = await compileProjectScaffold(contract);
const out = resolve(process.argv[2] || mkdtempSync(join(tmpdir(), 'a05-proof-')));
mkdirSync(out, { recursive: true });
console.log(out, result.artifactHash, result.files.length);
const entry = join(app, 'test-inspector.tsx').replaceAll('\\', '/');
const bundle = await build({
  root: app, configFile: false, esbuild: { jsx: 'automatic' },
  plugins: [{
    name: 'inspector-test',
    resolveId(id) { if (id === entry) return entry; },
    load(id) {
      if (id === entry) return `
        import { createRoot } from 'react-dom/client';
        import { InspectorAssumptionsTab } from './src/components/InspectorAssumptionsTab';
        const root = createRoot(document.body);
        window.show = props => root.render(<InspectorAssumptionsTab {...props} />);
      `;
    },
  }],
  build: { write: false, rollupOptions: { input: entry } },
});
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
const cwd = mkdtempSync(join(tmpdir(), 'a05-rebuild-'));
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto('https://inspector.test/');
  await page.addScriptTag({ content: bundle.output[0].code });
  const show = overrides => page.evaluate(props => window.show(props), {
    mode: 'projects', contract, permissions: { productionExport: false },
    projectFormat: 'v36-dual', exportResult: result, ...overrides,
  });
  const button = page.getByTestId('kw37-export-source');
  await show({});
  await page.getByText('生产导出许可为 BLOCKED', {exact:false}).first().waitFor();
  assert.equal(await button.count(), 0);
  await show({projectFormat:'legacy-html', exportResult:{...result, files:[...result.files, result.files[0]]}});
  await button.click();
  await page.getByRole('alert').filter({hasText:'冲突'}).waitFor();
  assert.match(await button.innerText(), /非原站/);
  await show({ mode: 'registry', exportResult: {...result, files: [{path:'components/Test.tsx',content:'export const Test = 1'}]} });
  await page.getByText('下载组件源码', {exact:false}).waitFor();
  await download(button, join(cwd,'component.zip'));
  execFileSync('python',['tests/v37/A05/verify.py',join(cwd,'component.zip')],{stdio:'inherit'});
  await show({ permissions: { productionExport: true } });
  await page.getByText('下载全部源码', {exact:false}).waitFor();
  async function download(locator, file) {
    const pending = page.waitForEvent('download');
    await locator.click();
    await (await pending).saveAs(file);
  }
  await download(page.getByText('下载文件', {exact:true}), join(cwd,'single'));
  assert.equal(readFileSync(join(cwd,'single'),'utf8'),result.files[0].content);
  const zip = join(out,'source.zip');
  await download(button,zip);
  execFileSync('python',['tests/v37/A05/verify.py',zip],{stdio:'inherit'});
  execFileSync('python',['-m','zipfile','-e',zip,cwd]);
  const manifest = JSON.parse(readFileSync(join(cwd,'kaiwu-source-manifest.json')));
  assert.equal(manifest.artifactHash,result.artifactHash);
  for (const file of result.files) assert.equal(readFileSync(join(cwd,file.path),'utf8'),file.content);
  for (const command of ['pnpm install --offline --frozen-lockfile --ignore-scripts','pnpm run typecheck','pnpm run build']) {
    execFileSync(command, { shell:true, cwd, stdio:'inherit' });
  }
  const site = await browser.newPage();
  site.on('pageerror', e => errors.push(e.message));
  await site.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://rebuild.test') return route.abort();
    return route.fulfill({ path: join(cwd,'dist',url.pathname === '/' ? 'index.html' : url.pathname) });
  });
  await site.goto('https://rebuild.test/');
  await site.reload();
  await site.locator('#root > *').first().waitFor({timeout:8000});
  const visible = await site.locator('#root').innerText();
  console.log(visible.slice(0,120));
  assert.ok(visible.trim().length > 20);
  assert.deepEqual(errors,[]);
  await site.getByText('Active signups', {exact:true}).first().waitFor();
  await site.waitForFunction(() => document.getAnimations().every(a =>
    a.effect.getTiming().iterations === Infinity || a.playState === 'finished'), null, { timeout: 8000 });
  await site.screenshot({ path: join(out,'rebuild.png') });
} finally {
  await browser.close();
  rmSync(cwd,{recursive:true,force:true});
}
