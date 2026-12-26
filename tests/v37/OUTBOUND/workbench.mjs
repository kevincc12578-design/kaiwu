// Reuses the C08APP launch and synthetic poster fixture.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const root = mkdtempSync(join(process.env.TEMP,'handoff-'));
console.log(root);
let data = join(root,'first');
async function run(check) {
  const env = {...process.env, KAIWU_REPO_ROOT:process.cwd(), KAIWU_DATA_DIR:data,
    KAIWU_TRUST_ROOT_DIR:join(root,'trust'), KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
    KAIWU_CONTROL_PORT:'0', KAIWU_PREVIEW_PORT:'0', KAIWU_DAEMON_PORT:'0'};
  delete env.KAIWU_PROVIDER_ROOT; delete env.KAIWU_MEDIA_TOKEN;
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
    await page.goto(origin);
    const button=name=>page.getByRole('button',{name,exact:true});
    await button('创作工程').click();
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
    catch(e){console.log((await page.locator('body').innerText()).slice(-1000)); throw e}
    assert.deepEqual(external,[]);
  } finally {
    await browser?.close();
    if (cli.exitCode===null) {const exited=once(cli,'exit');cli.kill();await exited;}
  }
}
const field=(page,name)=>page.getByLabel(name,{exact:true});
const rev=(page,n)=>page.locator('.poster-open header strong').filter({hasText:'修订 '+n}).waitFor();
const read=async page=>{
  await field(page,'工程编号').fill('poster-test');
  await page.getByRole('button',{name:'读取快照'}).click();
};
const snapshots=[];
async function snapshot(page,n){
  await rev(page,n);
  const doc=await page.evaluate(async()=>{
    const headers={'x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content};
    return (await (await fetch('/api/v1/studio/projects/poster-test/snapshot',{headers})).json()).data;
  });
  assert.equal(doc.project.identity.revision,n);
  const locked=doc.project.layers.filter(l=>l.locked);
  assert.equal(locked.length,3);
  if(snapshots.length)assert.deepEqual(locked,snapshots[0]);
  snapshots.push(locked);
  console.log(n,doc.project.unresolved,doc.project.layers[0].matrix);
  return doc.project;
}
await run(async(page,button,approve)=>{
  await button('新建工程').click();
  for(const [label,v] of [['工程编号','poster-test'],['商标文字','森屿'],['展位号','B-07'],['原始标题','春季展'],
    ['原始日期','05.16'],['人工意见一 · 标题','改为向光生长'],['人工意见二 · 日期','改为 05.20'],['本机使用许可依据','测试自制图']])
    await field(page,label).fill(v);
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=180;c.height=240;
    const ctx=c.getContext('2d');ctx.fillStyle='#d1e8e5';ctx.fillRect(0,0,180,240);
    ctx.fillStyle='#106854';ctx.fillRect(55,60,70,130);ctx.fillRect(68,25,44,31);
    ctx.fillStyle='white';ctx.fillRect(68,92,44,41);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('input[type=file]').setInputFiles({name:'product.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('[name=licensed]').check();

  await button('核对首稿').click();await approve();
  const before=await snapshot(page,1);
  await button('治理中心（外发/批次/错题）').click();
  const panel=page.locator('.kw-providers');
  await panel.getByText(/此工程仅可本机核对/).waitFor();
  await panel.locator('input[type=file]').setInputFiles('tests/fixtures/media/cohort/conflict-01.wav');
  await panel.getByRole('checkbox').check();
  await panel.getByLabel('开始（毫秒）').fill('500');
  await button('本机核对范围').click();
  await panel.getByText(/实际切片 500000 – 1000000 微秒/).waitFor({timeout:15000});
  assert.equal(await button('授权此请求').count(),0);
  await panel.locator('input[type=file]').setInputFiles('tests/fixtures/media/cohort/conflict-01.mp4');
  await panel.getByLabel(/有权将原件/).check();
  await panel.getByLabel('结束（毫秒）').fill('2000');
  await button('本机核对范围').click();
  await panel.getByText(/实际切片 500000 – 2000000 微秒/).waitFor({timeout:15000});
  assert.equal(await button('授权此请求').count(),0);
  await panel.screenshot({path:join(root,'panel.png')});
  await button('查回执').click();
  await panel.getByText(/NEED_EVIDENCE/).waitFor();
  await button('撤销全部外发授权').click();
  await panel.getByRole('status').waitFor({state:'hidden'});
  await button('创作工程').click();
  await read(page);
  assert.deepEqual(await snapshot(page,1),before);

});
await run(async page=>{
  await read(page);
  await snapshot(page,1);
});
console.log('PASS local-only clip, missing receipt, unchanged locks, cold reopen, no external browser requests');
