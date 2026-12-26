import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {cpSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const work=process.argv[2],root=mkdtempSync(join(work,'browser-'));
console.log(root);
const env={...process.env,KAIWU_REPO_ROOT:process.cwd(),KAIWU_DATA_DIR:join(root,'data'),
  KAIWU_TRUST_ROOT_DIR:join(root,'trust'),KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
  KAIWU_CONTROL_PORT:'0',KAIWU_PREVIEW_PORT:'0',KAIWU_DAEMON_PORT:'0'};
cpSync(join(work,'source'),env.KAIWU_DATA_DIR,{recursive:true});
const ledger=join(env.KAIWU_DATA_DIR,'jobs-v37','ledger.json');
const before=readFileSync(ledger);
const cli=spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(),'cpp','bin','kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
  {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser,page,stdout='';
const errors=[],jobs=[],trace=[];
try {
  const origin=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('startup')),20000);
    cli.stdout.on('data',c=>{
      stdout+=c;
      const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
      if(url){clearTimeout(timer);resolve(url[1]);}
    });
    cli.once('exit',()=>{clearTimeout(timer);reject(Error('cli exited'));});
  });
  browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:1400}});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();
    return r.abort();
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',async r=>{
    if(!r.url().endsWith('/commands'))return;
    const req=r.request().postDataJSON();
    if(['IMAGE_GENERATE','MEDIA_ANALYZE'].includes(req.action))jobs.push(req.action);
    if(req.knowledge)trace.push(await r.json());
  });
  page.setDefaultTimeout(8000);
  const btn=name=>page.getByRole('button',{name,exact:true});
  await page.goto(origin);
  await btn('创作工程').click();
  await page.getByLabel('工程编号',{exact:true}).fill('kbwire-poster');
  await btn('读取快照').click();
  await page.getByRole('tab',{name:/^错题本/}).click();
  await btn('知识效果统计').click();
  const stats=page.locator('.kw-metrics');
  await stats.getByText(/已停用/).waitFor();
  assert.deepEqual(trace[0].data,JSON.parse(readFileSync(join(work,'report.json'))));
  for(const label of ['2 / 2','0 / 21','待测','在途复核 1','提示留档 1'])assert.ok((await stats.innerText()).includes(label));
  await stats.screenshot({path:join(root,'metrics.png')});
  await stats.getByText(/留出审查样本/).click();
  assert.equal(await stats.locator('.kw-metrics-detail li').count(),42);
  await btn('收起统计').click();
  assert.equal(await stats.locator('table').count(),0);
  const denied=await page.evaluate(async()=>{
    const post=async(projectId,metrics)=>{
      const r=await fetch('/api/v1/studio/projects/kbwire-poster/commands',{
        method:'POST',headers:{'content-type':'application/json',
          'x-kaiwu-session':document.querySelector('meta[name="kaiwu-session"]').content},
        body:JSON.stringify({projectId,knowledge:{metrics}}),
      });
      return (await r.json()).error?.code;
    };
    return [await post('kbwire-poster',{baseRev:1}),await post('alpha',{baseRev:2}),
      await post('kbwire-poster',{baseRev:2,reviewer:'forged'})];
  });
  assert.deepEqual(denied,['STALE_BASE','DENIED','INVALID_WIRE']);
  assert.deepEqual(errors,[]);assert.deepEqual(jobs,[]);
  assert.deepEqual(readFileSync(ledger),before);
  console.log('K11 UI OK');
} catch(e) {
  console.error((await page?.locator('body').innerText())?.slice(-1000),trace[0]?.error);
  throw e;
} finally {
  writeFileSync(join(root,'trace.json'),JSON.stringify({trace,jobs,errors}));
  await browser?.close();
  if(cli.exitCode===null){const done=once(cli,'exit');cli.kill();await done;}
}
