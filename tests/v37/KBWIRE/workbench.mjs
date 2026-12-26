// Run against the isolated CLI built with ctrl.patch and the built workbench.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const root=mkdtempSync(join(process.env.TEMP,'kbwire-'));
console.log(root);
const env={...process.env,KAIWU_REPO_ROOT:process.cwd(),KAIWU_DATA_DIR:join(root,'data'),
  KAIWU_TRUST_ROOT_DIR:join(root,'trust'),KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
  KAIWU_CONTROL_PORT:'0',KAIWU_PREVIEW_PORT:'0',KAIWU_DAEMON_PORT:'0'};
const cli=spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(),'cpp','bin','kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
  {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser,page,stdout='';
const trace=[],blocked=[],jobs=[],errors=[];
try {
  const origin=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('startup')),20000);
    cli.stdout.on('data',c=>{
      stdout+=c;
      const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
      if(url){clearTimeout(timeout);resolve(url[1]);}
    });
    cli.once('exit',()=>{clearTimeout(timeout);reject(Error('cli exited'));});
  });
  browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:900}});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();
    blocked.push(u.hostname);return r.abort();
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',async r=>{
    if(!r.url().endsWith('/commands'))return;
    const req=r.request().postDataJSON();
    if(['IMAGE_GENERATE','MEDIA_ANALYZE'].includes(req.action))jobs.push(req.action);
    if(req.knowledge)trace.push({request:req.knowledge,result:await r.json()});
  });
  page.setDefaultTimeout(8000);
  const btn=name=>page.getByRole('button',{name,exact:true});
  const field=name=>page.getByLabel(name,{exact:true});
  const tab=name=>page.getByRole('tab',{name:new RegExp('^'+name)}).click();
  const approve=async()=>{
    const dialog=page.getByRole('dialog',{name:'人工核准'});
    const hash=await dialog.locator('code').innerText();
    const code=[...stdout.matchAll(new RegExp('digest='+hash+' code=([0-9a-f]+)','g'))].at(-1)[1];
    await dialog.getByLabel('终端核准码').fill(code);
    await btn('确认写入').click();
    await dialog.waitFor({state:'detached'});
  };
  await page.goto(origin);
  await btn('创作工程').click();
  await btn('新建工程').click();
  for(const [label,v] of [['工程编号','kbwire-demo'],['商标文字','试样'],['展位号','D-18'],['原始标题','灯展'],
    ['原始日期','03.12'],['人工意见一 · 标题','春灯展'],['人工意见二 · 日期','改日期'],['本机使用许可依据','本地生成色块']])
    await field(label).fill(v);
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.getContext('2d').fillRect(0,0,80,80);return c.toDataURL().split(',')[1];
  });
  await page.locator('input[type=file]').setInputFiles({name:'block.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('[name=licensed]').check();
  await btn('核对首稿').click();await approve();
  await tab('错题本');
  await btn('检查并定位').click();
  await btn('登记错题').click();
  await field('根因').selectOption('KNOWLEDGE');
  await btn('提交归因').click();
  await btn('核验脱敏复现').click();
  await page.getByText(/只在原工程保留/).waitFor();
  await tab('内容');
  await field('标题').fill('春灯展');
  await field('确认标题内容').check();
  await btn('审阅并保存').click();await approve();
  await tab('错题本');
  await btn('发起复测').click();
  await page.getByText(/字段确认通过，未自动结案/).waitFor();
  await btn('复现旧错并提交修复').click();
  await btn('运行正反例复测').click();
  await btn('核验签核并结案').click();
  await page.getByText(/缺少独立签核/).waitFor();
  await btn('打开原修订').click();
  await page.getByText(/只读 · r1/).waitFor();
  await page.locator('.kw-notebook').screenshot({path:join(root,'resolved.png')});
  await btn('收起原修订').click();
  await field('驳回原因').fill('核对标题');
  await btn('核准驳回').click();await approve();
  await btn('检查并定位').click();await btn('登记错题').click();
  await field('根因').selectOption('CONFLICT');
  await btn('提交归因').click();
  await page.getByText(/根因 · 资料冲突/).waitFor();
  await tab('内容');
  await field('标题').fill('春季灯展');
  await field('确认标题内容').check();
  await btn('审阅并保存').click();await approve();
  await tab('错题本');
  await btn('复现旧错并提交修复').click();
  await btn('运行正反例复测').click();
  await btn('核验签核并结案').nth(1).waitFor();
  await page.reload();await btn('创作工程').click();
  await field('工程编号').fill('kbwire-demo');await btn('读取快照').click();
  await tab('错题本');
  await btn('核验签核并结案').nth(1).waitFor();
  await page.locator('.kw-notebook article').filter({hasText:'人工驳回'}).getByText('打开原修订').click();
  await page.getByText(/只读 · r2/).waitFor();
  await page.screenshot({path:join(root,'reopen.png')});
  assert.deepEqual(trace.map(t=>t.result.error?.code??t.result.data.state??t.result.data.oldFailure),
    ['TRIAGED','PRIVATE_ONLY','UNCONFIRMED_FIELD','RESOLVED','NEED_EVIDENCE','TRIAGED','REVIEW_REJECTED','RESOLVED']);
  assert.deepEqual(jobs,[]);assert.deepEqual(errors,[]);assert.ok(blocked.every(h=>h==='127.0.0.1'));
  console.log('KBWIRE OK');
} catch(e){
  console.error((await page?.locator('body').innerText())?.slice(0,1200));throw e;
} finally {
  writeFileSync(join(root,'trace.json'),JSON.stringify({trace,jobs,errors,blocked},null,2));
  await browser?.close();
  if(cli.exitCode===null){const done=once(cli,'exit');cli.kill();await done;}
}
