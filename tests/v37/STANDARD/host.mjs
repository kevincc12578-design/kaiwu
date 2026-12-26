import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, renameSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const root = mkdtempSync(join(process.env.TEMP,'standard-'));
console.log(root);
let data = join(root,'first');
async function run(check) {
  const env = {...process.env, KAIWU_REPO_ROOT:process.cwd(), KAIWU_DATA_DIR:data,
    KAIWU_TRUST_ROOT_DIR:join(root,'trust'), KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
    KAIWU_CONTROL_PORT:'0', KAIWU_PREVIEW_PORT:'0', KAIWU_DAEMON_PORT:'0'};
  const cli = spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(),'cpp','bin','kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
    {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  let browser,stdout='';
  cli.stdout.on('data',chunk=>{stdout+=chunk});
  try {
    const origin = await new Promise((resolve,reject)=>{
      let out='';
      const timer=setTimeout(()=>reject(Error('startup')),20000);
      cli.stdout.on('data', chunk=>{
        out+=chunk;
        const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(out);
        if (url) { clearTimeout(timer);resolve(url[1]); }
      });
      cli.once('exit',()=>{clearTimeout(timer);reject(Error('cli exited'))});
    });
    browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    const page=await context.newPage();
    const external=[];
    await context.route('**/*',r=>{
      const url=new URL(r.request().url());
      if (url.hostname==='127.0.0.1' || ['data:','blob:'].includes(url.protocol)) return r.continue();
      external.push(url.hostname);
      return r.abort();
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror',console.error);
    const start=performance.now();
    await page.goto(origin,{timeout:process.env.KW37_SLOW_NAVIGATION==='1'?60000:5000});
    console.log('workbench navigation',Math.round(performance.now()-start),'ms');
    const button=name=>page.getByRole('button',{name,exact:true});
    await button('创作工程').click();
    await page.getByLabel('工程编号',{exact:true}).fill('std-test');
    await button('标准图形工程').click();
    assert.equal(await page.getByLabel('标准工程编号',{exact:true}).inputValue(),'std-test');
    await page.locator('.standard input[accept=".ttf"]').setInputFiles(join(process.env.WINDIR,'Fonts','simhei.ttf'));
    await page.locator('.standard input[type="checkbox"]').check();
    page.on('response',async r=>{if(r.status()>=400&&r.url().includes('commands'))console.log(r.status(),(await r.text()).slice(0,180))});
    async function approve(bad=false){
      const review=page.getByRole('dialog',{name:'人工核准'});
      const hash=await review.locator('code').innerText();
      const match=new RegExp('digest='+hash+' code=([0-9a-f]+)','g');
      const code=[...stdout.matchAll(match)].at(-1)[1];
      await review.getByLabel('终端核准码').fill(bad?'0000000000':code);
      await button('确认写入').click();
      await review.waitFor({state:'detached'});
    }
    try { await check(page,button,approve); }
    catch(e){console.log((await page.locator('.standard').innerText()).slice(0,1200)); throw e}
    assert.deepEqual(external,[]);
  } finally {
    await browser?.close();
    if (cli.exitCode===null) {const exited=once(cli,'exit');cli.kill();await exited;}
  }
}
const field=(page,name)=>page.getByLabel(name,{exact:true});
const rev=(page,n)=>page.locator('.standard-open header strong').filter({hasText:'修订 '+n}).waitFor();

const png=join(root,'source.png');
assert.equal(spawnSync('python',['-c','from PIL import Image; import sys; Image.new("RGB",(64,64),(40,140,70)).save(sys.argv[1])',png],{windowsHide:true}).status,0);
const layer=(page,id)=>page.locator('[data-row="'+id+'"]');
async function deliver(page,button,ext){
  const pending=page.waitForEvent('download');
  const name=ext==='zip'?'工程另存为':'导出 '+ext.toUpperCase();
  const [download]=await Promise.all([pending,button(name).click()]);
  const path=join(root,download.suggestedFilename());
  await download.saveAs(path);
  console.log(download.suggestedFilename(),createHash('sha256').update(readFileSync(path)).digest('hex'));
  return path;
}
export function move(){renameSync(data,join(root,'moved'));data=join(root,'moved');}
export {root,run,field,rev,png,deliver,layer};
