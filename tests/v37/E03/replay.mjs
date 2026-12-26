import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';
import {permissions} from '../D05/fixture.mjs';
import {packGraphic} from '../../../packages/graphic-engine/src/archive.ts';
import {proposeChannel} from '../../../packages/graphic-engine/src/constraints.ts';
import {master,access,guard,roles,channels} from './fixture.mjs';

const dir=mkdtempSync(join(tmpdir(),'E03-'));
console.log(dir);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
const entry=join(dir,'render.js');
const src=resolve('packages/graphic-engine/src').replaceAll('\\','/');
writeFileSync(entry,`
import {installTextFont} from '${src}/text.ts';
import {openGraphic} from '${src}/archive.ts';
import {renderTypographyBoard} from '${src}/typography.ts';
const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
window.start=async({scope,f})=>{
  const {font}=await installTextFont(decode(f.bytes),f.label,f.license,f.hash);
  const access={fonts:[font],scope:{...scope,authorize:(kind,id)=>scope.grants[kind]?.includes(id)??false}};
  window.render=async zip=>{
    const {canvas,issues}=await renderTypographyBoard(openGraphic(decode(zip),access),'main',access);
    if (issues.length) throw Error(JSON.stringify(issues));
    return canvas.toDataURL().split(',')[1];
  };
};`);
await build({configFile:false,cacheDir:join(dir,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  build:{outDir:join(dir,'bundle'),lib:{entry,formats:['iife'],name:'Render',fileName:()=> 'app.js'}}});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage();
  await page.context().setOffline(true);
  await page.addScriptTag({path:join(dir,'bundle/app.js')});
  const {label,license,hash,bytes}=samples[0];
  await page.evaluate(d=>window.start(d),{scope:permissions,f:{label,license,hash,bytes:bytes.toString('base64')}});
  const snapshots={};
  for (const [name,c] of Object.entries(channels)) {
    const {input,...report}=proposeChannel(master,roles,c,access,guard);
    const zip=join(dir,name+'.zip');
    writeFileSync(zip,packGraphic(input,access));
    snapshots[name]={channel:c,report};
    if (report.status!=='PROPOSED') {
      assert.deepEqual(readFileSync(zip),Buffer.from(packGraphic(master,access)));
      continue;
    }
    const png=await page.evaluate(data=>window.render(data),readFileSync(zip).toString('base64'));
    writeFileSync(join(dir,name+'.png'),Buffer.from(png,'base64'));
  }
  writeFileSync(join(dir,'channels.json'),JSON.stringify(snapshots,null,2)+'\n');
  execFileSync('python',[resolve('tests/v37/E03/check.py')],{cwd:dir,stdio:'inherit'});
} finally { await browser.close(); }
