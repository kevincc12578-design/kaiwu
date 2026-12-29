// Smoke-test both the published native MCP component library and the real workbench.
// Usage: node scripts/v37/verify-work-components.mjs [http://127.0.0.1:4360] [evidenceDir]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve, dirname } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from 'playwright-core';
import ts from 'typescript';

const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = process.argv[2] || 'http://127.0.0.1:4360';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error('Expected a local workbench.');
const out = resolve(process.argv[3] || 'build/work-components-qa');
await mkdir(out, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'kw-piece-'));
const bin = process.env.KAIWU_BIN || join(root, 'cpp/bin/kaiwu.exe');
const client = new Client({ name: 'kaiwu-parts-readback', version: '1.0.0' });
const env = { ...process.env, KAIWU_NO_BROWSER: '1', KAIWU_REPO_ROOT: root,
  KAIWU_DATA_DIR: join(temp, 'store'), KAIWU_TRUST_ROOT_DIR: join(temp, 'trust'),
  KAIWU_TEMPLATES_ROOT: join(root, 'apps/workbench/templates/v34'), KAIWU_V37_MCP: '1' };
const transport = new StdioClientTransport({ command: bin, args: ['mcp','--standalone'], env, cwd:root, stderr:'inherit' });
const browser = await chromium.launch({ channel:'chrome' });
const context = await browser.newContext({ viewport: { width:1440, height:900 }, reducedMotion:'reduce', acceptDownloads:true });
const page = await context.newPage();
const runtimeErrors = [];
const report = { parts: [], errors: runtimeErrors };
const require = createRequire(join(root,'packages/compiler/package.json'));
const esbuild = require('esbuild');
const nodePaths = ['registry','compiler'].map(name => join(root,'packages',name,'node_modules'));
const creations = [];
let checking = 'startup';
page.setDefaultTimeout(8500);
page.on('pageerror', error => runtimeErrors.push(checking + ' ' + error.message.slice(0,180)));
page.on('response', response => { if (response.status() >= 400) runtimeErrors.push(response.status() + ' ' + response.url().split('?')[0]); });
await context.route(/^https?:\/\//, route => {
  if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
  runtimeErrors.push(checking + ' remote request');
  return route.abort();
});
async function call(name, args = {}) {
  const result = await client.callTool({ name:'kaiwu_' + name, arguments:args }, undefined, { timeout:120000 });
  const text = result.content.find(part => part.type === 'text')?.text;
  if (result.isError) throw Error(name + ': ' + text?.slice(0,220));
  return result.structuredContent ?? JSON.parse(text);
}
async function verifyGeometry(scope) {
  const metrics = await scope.evaluate(el => {
    const doc = el.ownerDocument.documentElement;
    const clipped = [...el.querySelectorAll('button, input, [role=option], select, .sc-history-bubble')].filter(child => {
      if (!child.getClientRects().length) return false;
      const r = child.getBoundingClientRect();
      return r.left < -2 || r.right > doc.clientWidth + 2;
    });
    return [doc.scrollWidth - doc.clientWidth, el.scrollWidth - el.clientWidth,
      clipped.map(node => (node.className || node.tagName).toString().slice(0,45))];
  });
  assert(metrics[0] <= 2 && metrics[1] <= 2 && !metrics[2].length, checking + ' overflow ' + JSON.stringify(metrics));
}
const part = slug => '[data-part="' + slug + '"]';
const btn = (ctx, name) => ctx.getByRole('button', { name, exact:typeof name === 'string' });
async function exercise(slug) {
  const node = page.locator(part(slug));
  const press = name => btn(node, name).click();
  const visible = text => node.getByText(text, { exact:false }).first().waitFor();
  switch (slug) {
    case 'mo-revenue-trend':
      await node.getByRole('slider').press('Home');
      await visible('$162,400');
      break;
    case 'mo-metric-grid':
      await press(/赢单率/); await visible('已赢商机'); break;
    case 'mo-agenda':
      await press('标记完成'); await press('恢复待办'); await visible('待办 4'); break;
    case 'mo-target-bars':
      await press('周'); await press(/W1 /); await visible('$18,200'); break;
    case 'mo-pipeline':
      await press('数量'); await visible('142 单'); await press(/谈判/); await visible('$114,800'); break;
    case 'mo-seller-ranking':
      await press('达成率'); await visible('117%'); break;
    case 'mo-deal-editor':
      await press('预览商机'); await visible('请输入商机名称');
      await node.getByRole('textbox').nth(0).fill('季度续约');
      await node.getByRole('textbox').nth(1).fill('示例客户');
      await node.getByRole('spinbutton').fill('2100.25');
      await press('谈判'); await press('预览商机'); await visible('$2,100.25'); await press('继续编辑');
      assert.equal(await node.getByRole('textbox').first().inputValue(), '季度续约');
      break;
    case 'sculpt-card-stack':
      await press('下一张卡'); await visible('Sapphire Mist'); await press('上一张卡'); await visible('Platinum Silk'); break;
    case 'sculpt-score-dial':
      await node.getByRole('slider').press('ArrowRight'); await visible('+11 分'); break;
    case 'sculpt-factor-grid':
      await press(/查询记录/); await visible('近 24 个月'); break;
    case 'sculpt-score-growth':
      await press('3 个月'); await press(/10月 /); await visible('558 分'); break;
    case 'sculpt-balance':
      await press('隐藏金额'); await visible('••••••'); await press('显示金额'); await visible('$137,036'); break;
    case 'sculpt-offers':
      await press('利率'); assert.match(await node.locator('.sc-offer').first().innerText(), /Tidora/);
      await press(/Tidora/); await visible('额度区间'); break;
    case 'sculpt-utilization':
      await node.getByRole('slider').press('Home'); await visible('0%'); await press('恢复原值'); await visible('16%'); break;
    case 'studio-glass-nav':
      await press(/^收件箱/); await node.locator('[aria-current=page]').filter({hasText:'收件箱'}).waitFor();
      await node.getByRole('switch',{name:'专注模式'}).click(); await press('退出专注'); break;
    case 'studio-space-switcher':
      await node.getByRole('searchbox').fill('Nordic'); await press(/Nordic Lab/);
      await node.locator('.st-toggle-space').filter({hasText:'Nordic Lab'}).waitFor(); break;
    case 'studio-command-search': {
      const field = node.getByRole('combobox');
      await field.fill('Brand'); await field.press('ArrowDown'); await field.press('Enter');
      await visible('已选择 Brand v3'); await field.press('Escape'); assert.equal(await field.inputValue(),''); break;
    }
    case 'studio-project-grid':
      await press('列表'); await node.getByRole('searchbox').fill('不存在'); await press('清除搜索');
      await press(/Spring launch/);
      assert(await node.locator('img').evaluateAll(imgs => imgs.length === 4 && imgs.every(el => el.naturalWidth > 0)));
      break;
    case 'studio-activity-feed':
      await press('未读'); await press(/Mia/); await press('标记已读'); assert.equal(await node.locator('.st-event').count(),1); break;
    case 'studio-metric-strip':
      await press('14 天'); await press(/投入工时/); await visible('日最高'); break;
    default: throw Error('Add a real interaction test for ' + slug);
  }
}

async function artifacts(manifest) {
  const { slug, id:componentId } = manifest;
  const row = { slug, work:manifest.sourceWorkId };
  const paramOverrides = { finish:'实色' };
  const original = await call('artifact_export', {componentId, target:'single-file-html', paramOverrides});
  assert.equal(original.files.length, 1);
  const source = original.files[0].content;
  assert(!/<iframe\b/i.test(source), 'No embedded original allowed');
  const folder = join(temp, slug);
  await mkdir(folder, {recursive:true});
  const standalone = join(folder,'index.html');
  await writeFile(standalone, source);
  const react = await call('artifact_export', {componentId, target:'react-source', paramOverrides});
  const filenames = new Set(react.files.map(item => item.path));
  for (const file of ['components/index.ts','components/'+slug+'/index.tsx','shared/WorkSurface.tsx','styles/kaiwu-tokens.css']) {
    assert(filenames.has(file), slug + ' missing ' + file);
  }
  for (const file of react.files) {
    assert(/^[a-zA-Z0-9_/-]+\.(tsx?|css)$/.test(file.path) && !file.path.startsWith('/'));
    assert(!/from\s*['"]@kaiwu\//.test(file.content), slug + ' private import');
    const target = join(folder, file.path);
    await mkdir(dirname(target), {recursive:true});
    await writeFile(target, file.content);
  }
  const name = slug.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');
  creations.push({name, slug});
  await page.setViewportSize({width:1440,height:900});
  await page.goto(pathToFileURL(standalone).href);
  const widget = page.locator(part(slug));
  await widget.waitFor();
  assert.equal(await widget.getAttribute('data-finish'),'实色');
  assert.equal(await widget.getAttribute('data-eu-id'),'eu-comp-'+slug);
  for (const [width,height] of [[1440,900],[768,1024],[390,844]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(() => document.fonts.ready);
    await verifyGeometry(widget);
  }
  await exercise(slug);
  row.html = original.artifactHash; row.files = react.files.length; row.interactive = true;
  report.parts.push(row);
  console.log('PASS',slug, row.files);
}

function checkPortableTypes() {
  const modules = nodePaths[0];
  const entries = creations.map(({slug}) => join(temp,slug,'components','index.ts'));
  const program = ts.createProgram(entries, {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    noEmit:true, strict:true, skipLibCheck:true, noUncheckedIndexedAccess:true, esModuleInterop:true, jsx:ts.JsxEmit.ReactJSX,
    typeRoots: [join(modules,'@types')], paths:{
      react:[join(modules,'@types/react/index.d.ts')], 'react/*':[join(modules,'@types/react/*')],
      'lucide-react':[join(modules,'lucide-react/dist/lucide-react.d.ts')],
    },
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics.slice(0,4), {
    getCanonicalFileName: name => name, getCurrentDirectory: () => temp, getNewLine: () => '\n',
  }));
  console.log('PASS strict TypeScript checks of all exported source trees');
}

async function testHost() {
  checkPortableTypes();
  const app = [
    "import React from 'react';import {createRoot} from 'react-dom/client';",
    ...creations.map(({name,slug}) => 'import { '+name+' } from "./'+slug+'/components/index";'),
    "createRoot(document.getElementById('root')).render(<main>",
    ...creations.map(({name,slug}) => '<'+name+' euId="host-'+slug+'" />'),
    '<MoRevenueTrend euId="host-second" goal={790000} points={[{label:"one",value:2350}]} finish="原作" />',
    '</main>);',
  ].join('\n');
  await esbuild.build({ stdin:{contents:app,loader:'tsx',resolveDir:temp}, nodePaths, platform:'browser', bundle:true,
    outfile:join(temp,'host.js'), minify:true, define:{'process.env.NODE_ENV':'"production"'} });
  await writeFile(join(temp,'host.html'), '<!doctype html><meta charset="utf-8"><div id="root"></div><script src="host.js"></script>');
  await page.goto(pathToFileURL(join(temp,'host.html')).href);
  await page.locator('[data-eu-id=host-second]').waitFor();
  assert.equal(await page.locator('.kw-piece').count(),21);
  assert.equal(await page.locator('[data-finish="实色"]').count(),20);
  assert.match(await page.locator('[data-eu-id=host-second]').innerText(),/2,350/);
  assert.match(await page.locator('[data-eu-id=host-second]').innerText(),/790,000/);
  assert.equal(await page.locator('[data-eu-id=host-second]').getAttribute('data-finish'),'原作');
  report.host = 21;
  console.log('PASS clean React host, 20 installed exports + independent second instance');
}

function zipContents(bytes) {
  // The workbench emits a deterministic, UTF-8 STORE archive without descriptors.
  const result = new Map();
  let at = 0;
  while (bytes.readUInt32LE(at) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(at + 8), 0);
    const n = bytes.readUInt16LE(at + 26);
    const size = bytes.readUInt32LE(at + 18);
    const name = bytes.subarray(at + 30, at + 30 + n).toString('utf8');
    const start = at + 30 + n + bytes.readUInt16LE(at + 28);
    assert(!result.has(name));
    result.set(name, bytes.subarray(start, start + size));
    at = start + size;
  }
  assert.equal(bytes.readUInt32LE(at), 0x02014b50);
  return result;
}

async function download(button) {
  const ready = page.waitForEvent('download');
  await button.click();
  return await readFile(await (await ready).path());
}
async function workbenchExport(manifest) {
  const {slug} = manifest;
  const side = page.locator('.kw-pane-right');
  await btn(page,'导出').click();
  await btn(side,'生成 react-source').click();
  const archive = zipContents(await download(side.getByTestId('kw37-export-source')));
  const contract = JSON.parse(archive.get('kaiwu-source-manifest.json').toString('utf8'));
  assert.equal(contract.files.length,archive.size-1);
  assert(archive.has('components/' + slug + '/index.tsx'));
  assert(archive.has('shared/WorkSurface.tsx'));
  const wrapper = archive.get('components/index.ts').toString('utf8');
  assert.match(wrapper, /实色/);
  if (slug === 'mo-revenue-trend') assert.match(wrapper, /620000/);
  if (slug === 'sculpt-card-stack') assert.match(wrapper, /"showDigits":\s*false/);
  if (slug === 'studio-glass-nav') assert.match(wrapper, /"clearGlass":\s*true/);
  await btn(side,'单文件 HTML').click();
  const response = page.waitForResponse(res => res.url().endsWith('/api/v1/registry/export') && res.request().method() === 'POST');
  await btn(side,'生成 single-file-html').click();
  assert.equal((await response).status(),200);
  await side.locator('pre code').filter({hasText:/<!doctype html/i}).waitFor();
  const html = await download(btn(side,'下载文件'));
  const file = join(temp,'workbench-'+slug+'.html');
  await writeFile(file,html);
  const standalone = await page.context().newPage();
  try {
    await standalone.goto(pathToFileURL(file).href);
    const target = standalone.locator(part(slug));
    await target.waitFor({timeout:8000});
    assert.equal(await target.getAttribute('data-finish'),'实色');
    if (slug === 'mo-revenue-trend') assert.match(await target.innerText(),/620,000/);
    if (slug === 'sculpt-card-stack') assert(!/4856/.test(await target.innerText()));
    if (slug === 'studio-glass-nav') assert.equal(await target.locator('.st-panel').getAttribute('data-clear'),'true');
  } finally { await standalone.close(); }
  await page.getByRole('tab',{name:'参数调优'}).click();
  console.log('PASS edited defaults in downloaded ZIP and HTML',slug);
}

async function workbench(catalog) {
  const sources = catalog.works;
  const all = catalog.components.filter(c => c.sourceWorkId);
  const frame = page.frameLocator('.kw-stage-frame iframe');
  const left = page.locator('.kw-pane-left');
  const right = page.locator('.kw-pane-right');
  const choices = left.getByRole('option').and(left.locator('button'));
  const library = origin + '/?library=works';
  const evidence = name => page.screenshot({path:join(out,name+'.jpg'),quality:90,animations:'disabled'});
  async function connected(slug) {
    await frame.locator(part(slug)).waitFor();
    await page.locator('.kw-stage-telemetry').getByText('已连接').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('componentId'),slug);
    assert.equal(await page.locator('.kw-calm-guard-bar').count(),0);
    assert.equal(await page.locator('.kw-axis-trigger').count(),0);
    assert.equal(await right.getByRole('tab',{name:'实机门禁'}).count(),0);
    await verifyGeometry(frame.locator(part(slug)));
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto(library);
  await page.locator('.kw-work-parts:enabled').first().waitFor();
  await evidence('library');
  for (const [index,source] of sources.entries()) {
    const family = all.filter(c => c.sourceWorkId === source.projectId);
    checking = source.projectId;
    await page.locator('.kw-work-parts:enabled').nth(index).click();
    await connected(family[0].slug);
    assert.equal(await choices.count(),family.length);
    assert.equal(await left.getByLabel('按原作筛选').inputValue(),source.projectId);
    for (const [i,c] of family.entries()) {
      const {slug} = c;
      checking = 'preview ' + slug;
      await choices.filter({hasText:c.id}).click();
      await connected(slug);
      assert.equal(await page.locator('.kw-stage-selection').textContent(),c.name);
      assert(await right.getByRole('heading',{name:c.name}).isVisible());
      await btn(right,'实色').click();
      await frame.locator(part(slug)+'[data-finish=实色]').waitFor();
      if (i === 0) {
        if (index === 0) {
          await right.locator('#param-goal').press('ArrowRight');
          await frame.getByText(/620,000/).waitFor();
        } else if (index === 1) {
          await right.locator('#param-showDigits').click();
          await frame.locator('.sc-card-digits').first().filter({hasText:'•••• ••••'}).waitFor();
        } else {
          await right.locator('#param-clearGlass').click();
          await frame.locator('.st-panel[data-clear=true]').waitFor();
        }
        await workbenchExport(c);
        await btn(right,'原作').click();
        await frame.locator(part(slug)+'[data-finish=原作]').waitFor();
        await evidence(slug);
        for (const width of [390,768,1440]) {
          await page.getByRole('group',{name:'预览视口断点'}).getByRole('button',{name:String(width),exact:true}).click();
          await frame.locator('html').evaluate(el => el.ownerDocument.fonts.ready);
          assert.equal(await frame.locator('html').evaluate(el => el.ownerDocument.defaultView.innerWidth),width);
          await verifyGeometry(frame.locator(part(slug)));
        }
        await btn(page,'适应').click();
      }
    }
    await choices.first().click();
    await connected(family[0].slug);
    if (index === 0) await frame.getByText(/620,000/).waitFor();
    await btn(page,'查看原作').click();
    await page.locator('.kw-work-frame iframe[src*="'+source.projectId+'"]').waitFor();
    await btn(page,'整页作品库').click();
    await page.locator('.kw-work-parts:enabled').first().waitFor();
    console.log('PASS source round trip', source.projectId);
  }
  await page.goto(origin + '/?library=components');
  await connected(all[0].slug);
  assert.equal(await choices.count(),20);
  const query = left.getByRole('searchbox');
  await query.fill('不存在的组件');
  await left.getByText('无匹配活体组件').waitFor();
  assert.equal(await page.locator('.kw-axis-trigger').count(),0);
  await query.fill('信用刻度盘');
  await connected('sculpt-score-dial');
  await query.clear();
  await left.getByLabel('按原作筛选').selectOption('glassmorphic-studio-menu');
  await connected('studio-glass-nav');
  await choices.filter({hasText:'studio-project-grid'}).click();
  await connected('studio-project-grid');
  await page.reload();
  await connected('studio-project-grid');
  await page.getByTestId('kw-env-prefs-trigger').click();
  await page.getByRole('menuitemcheckbox').last().click();
  await page.keyboard.press('Escape');
  await page.locator('.kw-stage-frame iframe').waitFor();
  await frame.locator('[data-low=true]').waitFor();
  await evidence('low-gpu');
  for (const width of [768,390]) {
    await page.setViewportSize({width,height:width === 390 ? 844 : 1024});
    await page.goto(origin+'/?library=components&work=glassmorphic-studio-menu&componentId=studio-glass-nav');
    await connected('studio-glass-nav');
    await page.waitForTimeout(220);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await evidence('phone-'+width);
    await page.getByRole('button',{name:'展开左侧语义面板'}).click();
    await choices.filter({hasText:'studio-command-search'}).click();
    await connected('studio-command-search');
  }
  report.workbench = { realPreviews: all.length, downloadedPairs:3 };
  console.log('PASS 20 workbench previews, source selection, overrides, back, reload and compact screens');
}

async function run() {
  await client.connect(transport);
  const reg = await call('registry_search');
  const list = await call('templates_list');
  assert.equal(reg.components.length,88);
  assert.equal(list.totalCount,31);
  const badParam = await client.callTool({ name: 'kaiwu_artifact_export', arguments: {
    componentId:'@kaiwu/mo-revenue-trend', target:'react-source', paramOverrides:{ goal:-1 },
  }});
  assert(badParam.isError && JSON.stringify(badParam.content).includes('INVALID_COMPONENT_PARAM'));
  assert.equal(reg.components.filter(c => !c.sourceWorkId).length,68);
  const parts = reg.components.filter(c => c.sourceWorkId);
  assert.deepEqual(reg.works.map(w => w.componentIds.length), [7,7,6]);
  assert.deepEqual(reg.works,list.works);
  assert.deepEqual(reg.works.flatMap(w => w.componentIds), parts.map(c => c.id));
  for (const work of reg.works) {
    const matches = await call('registry_search',{query:work.projectId});
    assert.deepEqual(matches.components.map(item => item.id),work.componentIds);
    assert(matches.components.every(item => item.sourceWorkId === work.projectId));
  }
  for (const item of parts) {
    checking = item.slug;
    await artifacts(item);
  }
  checking = 'independent react host';
  await testHost();
  await workbench(reg);
  assert.deepEqual(runtimeErrors, []);
}
try {
  await run();
  report.ok = true;
} catch (error) {
  console.error('FAIL', checking, String(error.stack || error).slice(0,850),runtimeErrors);
  await page.screenshot({path:join(out,'failure-'+checking.replace(/[^a-z-]/g,'_')+'.png')}).catch(()=>{});
  report.ok = false;
  process.exitCode=1;
} finally {
  await client.close();
  await browser.close();
  await writeFile(join(out,'components.json'),JSON.stringify(report,null,2));
  await rm(temp,{recursive:true,force:true});
}
