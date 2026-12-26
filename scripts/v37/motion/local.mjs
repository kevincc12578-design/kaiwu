import {chromium} from 'playwright-core';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {exportMovie} from './export.mjs';

// Call from the project host, with independent service data (no grants read
// from the filesystem). Run from the repository root. All writes are local.
export async function exportLocal({destination,dir,pins,archive,font,scope,grant,
  boardId='wide',mode='motion',authorize}) {
  const {revoked,...voice}=grant;
  pins=structuredClone(pins);
  if (!(revoked instanceof AbortSignal) || revoked.aborted || !/^[a-f0-9]{64}$/.test(pins.sourceHash))
    throw Error('DENIED');
  const work=mkdtempSync(join(tmpdir(),'movie-'));
  let browser,handle;
  const revoke=()=>handle?.evaluate(m=>m.revoke()).catch(()=>{});
  revoked.addEventListener('abort',revoke);
  try {
    async function prepare(runtime) {
      const require=createRequire(resolve('apps/workbench/package.json'));
      const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
      await build({configFile:false,publicDir:false,cacheDir:join(work,'cache'),logLevel:'error',
        define:{'process.env.NODE_ENV':'"production"'},build:{outDir:join(work,'bundle'),
          lib:{entry:resolve('apps/workbench/src/v37/motion/export/local.ts'),
            formats:['iife'],name:'MX09',fileName:()=> 'app.js'}}});
      browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
      const page=await browser.newPage({offline:true});
      writeFileSync(join(work,'blank.html'),'<!doctype html>');
      await page.goto(pathToFileURL(join(work,'blank.html')).href);
      await page.addScriptTag({path:join(work,'bundle/app.js')});
      if (revoked.aborted) throw Error('DENIED');
      const snapshot={archive:readFileSync(archive).toString('base64'),sourceHash:pins.sourceHash,
        manifestSha256:pins.manifestSha256,scope,grant:voice,font,boardId,mode};
      handle=await page.evaluateHandle(([s,r])=>window.MX09.openLocal(s,r),[snapshot,runtime]);
      return handle;
    }
    return await exportMovie({destination,dir,pins,prepare,signal:revoked,
      authorize:async req=>{
        if (revoked.aborted || await authorize(req)!==true || revoked.aborted) return false;
        if (req.phase==='handoff' &&
            createHash('sha256').update(readFileSync(archive)).digest('hex')!==pins.sourceHash)
          throw Error('STALE_BASE');
        return true;
      }});
  } finally {
    revoked.removeEventListener('abort',revoke);
    await browser?.close();
    rmSync(work,{recursive:true,force:true});
  }
}
