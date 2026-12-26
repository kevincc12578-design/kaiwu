import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,readdirSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {samples} from '../C03/samples.mjs';
import {exportMovie,readRuntime} from '../../../scripts/v37/motion/export.mjs';
import {exportLocal} from '../../../scripts/v37/motion/local.mjs';
import {createHash} from 'node:crypto';

const root=mkdtempSync(join(tmpdir(),'MX09-'));
console.log(root);
const dir=join(root,'runtime'), destination=join(root,'delivery');
const dest=process.argv[2]?resolve(process.argv[2]):join(root,'moved');
if (existsSync(dest)) throw Error('ID_REUSE');
execFileSync('python',['-B','-m','zipfile','-e','docs/v37/evidence/L11/local-demo.zip',root]);
const pins={channel:'local-demo',recipient:'l11-isolated-test',
  manifestSha256:'8e65260ee45181aec0549f28614a17576b2421c9a1735b524bb1a2d5c8e55315',
  indexSha256:'923f12b6f2ad248b53ff7a8e3e0f074fa783d5fb1d00b292b1987b64a6b87f3a',
  voice:'28ad08c62d11ba736e3fd09a6dc37ba912e39c8fd6578c75d1e8c34b68cee914'};
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(root,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  esbuild:{jsx:'automatic'},build:{outDir:join(root,'bundle'),lib:{entry:resolve('tests/v37/MX09/mount.ts'),
    formats:['iife'],name:'MX09',fileName:()=> 'app.js'}}});
const {label,license,hash,bytes}=samples[0];
const {scope}=require(resolve('tests/v37/R01/cases.json'));
scope.grants.License.push(license);
scope.eu=require(resolve('apps/workbench/templates/v34/v34-defined-aurora/contract.json'));
const zip=readFileSync('docs/v37/evidence/E07/industrial.zip').toString('base64');
const launch=()=>chromium.launch({channel:'chrome',args:['--disable-background-networking']});
const browser=await launch();
try {
  const page=await browser.newPage({offline:true});
  writeFileSync(join(root,'blank.html'),'<!doctype html>');
  await page.goto(pathToFileURL(join(root,'blank.html')).href);
  await page.addScriptTag({path:join(root,'bundle/app.js')});
  await page.evaluate(d=>window.init(d),{scope,zip,f:{label,license,hash,bytes:bytes.toString('base64')}});
  const {runtime}=readRuntime(dir,pins);
  const prepare=(runtime,variant)=>page.evaluateHandle(args=>window.prepare(args),{runtime,pins,variant});
  for (const [variant,error] of [['original',/NEED_EVIDENCE/],['clock',/CLOCK_MISMATCH/],
    ['unsafe',/UNSAFE_MOTION/],['stale',/STALE_BASE/]]) {
    await assert.rejects(prepare(runtime,variant),error);
    console.log('blocked',variant);
  }
  assert.throws(()=>readRuntime(dir,{...pins,recipient:'foreign'}),/DENIED/);
  assert.throws(()=>readRuntime(dir,{...pins,manifestSha256:'0'.repeat(64)}),/RECHECK_REQUIRED/);
  const request={dir,destination,pins,prepare,authorize:({phase})=>phase!=='handoff'};
  await assert.rejects(exportMovie({...request,authorize:()=>false}),/DENIED/);
  await assert.rejects(exportMovie(request),/DENIED/);
  assert.ok(!existsSync(destination));
  writeFileSync(join(root,'synthetic.zip'),Buffer.from(await page.evaluate(()=>window.project),'base64'));
  await page.evaluate(()=>window.revoke());
  await assert.rejects(prepare(runtime),/DENIED/);
  assert.ok(!readdirSync(root).some(f=>f.includes('.partial-')));
} finally {await browser.close()}
const archive=join(root,'synthetic.zip');
const projectId='l11-synthetic';
const phases=[];
const sourceHash=createHash('sha256').update(readFileSync(archive)).digest('hex');
const request={dir,destination:process.argv[2]?dest:destination,archive,pins:{...pins,sourceHash},
  scope:{...scope,projectId,eu:{...scope.eu,projectId},grants:{...scope.grants,Decision:['test-1']}},
  grant:{projectId,revision:7,sourceId:'stage.voice',assetSha256:pins.voice,replaySha256:pins.voice,
    spanUs:[0,2000000],revoked:new AbortController().signal,approvalRef:'isolated-test',expiresAt:Date.now()+120000},
  font:{label,license,hash,bytes:bytes.toString('base64')},
  authorize:({phase,meta})=>{
    phases.push(phase);
    return phase==='read'||(meta.identity.projectId===projectId && meta.fontHash===hash && meta.sourceHash===sourceHash);
  }};
const job=exportLocal(request);
await assert.rejects(exportLocal(request),/ID_REUSE/);
const result=await job;
await assert.rejects(exportLocal(request),/ID_REUSE/);
assert.deepEqual(phases,['read','render','handoff']);
writeFileSync(join(root,'trusted.sha256'),result.sha256);
if (!process.argv[2]) renameSync(destination,dest);
console.log(dest,result.sha256);
execFileSync('node',['tests/v37/MX09/reopen.mjs',root,dest],{stdio:'inherit'});
