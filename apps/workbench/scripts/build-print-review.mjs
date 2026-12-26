import { build } from 'vite';
import { copyFile, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const source=join(import.meta.dirname,'../src/v37/studio/print');
const outDir=await mkdtemp(join(tmpdir(),'kw37-review-'));
await build({configFile:false,publicDir:false,cacheDir:join(outDir,'cache'),logLevel:'error',
  build:{outDir,emptyOutDir:false,lib:{entry:join(source,'local.ts'),
    formats:['iife'],name:'LocalReview',fileName:()=> 'local.js'}}});
await copyFile(join(source,'local.html'),join(outDir,'local.html'));
console.log(join(outDir,'local.html'));
