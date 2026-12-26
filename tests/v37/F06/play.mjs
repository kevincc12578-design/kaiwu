import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage({offline:true,reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const id of ['wide-motion','cover-hero','wide-screen']){
    const file=join(process.argv[2],'开物-std-test-r9-'+id+'.html');
    await page.goto(pathToFileURL(file).href);
    await page.locator('main[data-mode="playing"] canvas').waitFor({timeout:5000});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('main[data-mode="reduced"] img').waitFor({timeout:5000});
    console.log(id,'playing → reduced');
    await page.emulateMedia({reducedMotion:'no-preference'});
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
