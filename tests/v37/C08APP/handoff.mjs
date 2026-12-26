import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, renameSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const root = mkdtempSync(join(process.env.TEMP,'handoff-'));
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
    catch(e){console.log((await page.locator('body').innerText()).slice(0,600)); throw e}
    assert.deepEqual(external,[]);
  } finally {
    await browser?.close();
    if (cli.exitCode===null) {const exited=once(cli,'exit');cli.kill();await exited;}
  }
}
const field=(page,name)=>page.getByLabel(name,{exact:true});
const tab=(page,name)=>page.getByRole('tab',{name:new RegExp('^'+name)}).click();
const rev=(page,n)=>page.locator('.poster-open header strong').filter({hasText:'修订 '+n}).waitFor();
const read=async page=>{
  await field(page,'工程编号').fill('poster-test');
  await page.getByRole('button',{name:'读取快照'}).click();
};
const snapshots=[];
const output=join(root,'delivery');
mkdirSync(output);
const receipts=[];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function deliver(page,button,ext,project){
  await tab(page,'交付');
  const group=page.getByRole('group',{name:'工程与交付'});
  const pending=page.waitForEvent('download',{timeout:6500});
  const name=ext==='zip'?'工程另存为':'导出 '+ext.toUpperCase();
  const [download]=await Promise.all([pending,button(name).click()]).catch(async e=>{
    console.error(await group.innerText());throw e;
  });
  const file=download.suggestedFilename();
  assert.ok(file.endsWith('.'+ext) && file.includes('-r'+project.identity.revision));
  const path=join(output,file);
  await download.saveAs(path);
  const outputHash=hash(readFileSync(path));
  if(ext!=='zip'){
    const reader=join(process.cwd(),'cpp','bin','kaiwu-readback.exe');
    const mime={png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml'}[ext];
    const result=spawnSync(reader,[output],{windowsHide:true,encoding:'utf8',timeout:30000,
      input:JSON.stringify({file,mime,width:1080,height:600,outputHash})});
    assert.equal(result.status,0,result.stdout+result.stderr);
    const reply=JSON.parse(result.stdout);
    assert.equal(reply.code,'OK');assert.equal(reply.outputHash,outputHash);
    assert.equal(hash(readFileSync(path)),outputHash);
    receipts.push({file,identity:project.identity,pinHash:project.pinHash,
      reader:hash(readFileSync(reader)),...reply});
  } else receipts.push({file,identity:project.identity,outputHash});
  writeFileSync(join(root,'outputs.json'),JSON.stringify(receipts,null,2));
  return path;
}
let archive;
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
  await button('核对首稿').click();await approve(true);
  await page.locator('.kw-studio-open [role=alert]').first().waitFor();
  await button('核对首稿').click();await approve();
  const p=await snapshot(page,1);
  assert.equal(p.findings.length,2);
  assert.deepEqual(p.unresolved,['event.title','event.date']);
  await tab(page,'错题本');
  await button('检查并定位').click();
  await button('登记错题').waitFor();
  const tamper = await page.evaluate(async()=>{
    const path='/api/v1/studio/projects/poster-test/commands';
    const headers={'x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content,'Content-Type':'application/json'};
    const post=async b=>(await fetch(path,{method:'POST',headers,body:JSON.stringify({projectId:'poster-test',baseRev:1,...b})})).json();
    const o=(await post({posterCheck:{target:'event.title'}})).data.candidate;
    const forged=await post({stageReport:{...o,actual:'forged'}});
    const a=await post({stageReport:o}), b=await post({stageReport:o});
    return [forged.error.code,a.data?.payloadRef===b.data?.payloadRef && !!b.data?.eventId];
  });
  assert.deepEqual(tamper,['NEED_EVIDENCE',true]);
  await button('登记错题').click();
  await button('发起复测').waitFor();
  const denials=await page.evaluate(async()=>{
    const path='/api/v1/studio/projects/poster-test/';
    const headers={'x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content,'Content-Type':'application/json'};
    const base=(await (await fetch(path+'snapshot',{headers})).json()).data;
    const candidate=structuredClone(base);
    candidate.project.layers.find(l=>l.id==='brand.mark').locked=false;
    const sceneChange={base,candidate,boardId:'poster',operation:{type:'lock',id:'brand.mark'}};
    const res=await fetch(path+'commands',{method:'POST',headers,body:JSON.stringify({projectId:'poster-test',sceneChange})});
    return [(await fetch(path+'snapshot')).status,(await res.json()).error.code];
  });
  assert.ok([401,403].includes(denials[0]));assert.equal(denials[1],'LOCKED_TARGET');
  const other=await page.context().newPage();
  await other.goto(page.url()+'?studio=poster-test');
  await read(other);await rev(other,1);
  await tab(page,'内容');
  await button('取消高亮 · event.title').click();
  await button('定位标题 · event.title').click();
  assert.equal(await page.locator('[data-layer="event.title"] rect').count(),1);
  await field(page,'标题').fill('向光生长');await field(page,'日期').fill('05.20');
  await field(page,'确认标题内容').check();await field(page,'确认日期内容').check();
  await field(page,'装饰条颜色').fill('#106854');
  await button('审阅并保存').click();await approve();
  assert.deepEqual((await snapshot(page,2)).unresolved,[]);
  await field(other,'标题').fill('过期意见');
  await other.getByRole('button',{name:'审阅并保存'}).click();
  await other.getByText(/其他窗口已更新/).waitFor({timeout:5000});
  await other.close();
  await page.screenshot({path:join(root,'r2.png')});
  await page.locator('[data-row=accent]').click();
  await page.locator('[data-testid=kw37-board]').press('ArrowRight');
  await button('审阅并提交').click();
  await approve();
  assert.equal((await snapshot(page,3)).layers[0].matrix[4],55);
  await page.route('**/commands',route=>route.request().postDataJSON().action==='COMMIT'?route.abort():route.continue());
  await field(page,'日期').fill('06.01');
  await button('审阅并保存').click();await approve();
  await page.locator('.poster-open > [role=alert]').waitFor();
  await snapshot(page,3);
});
const moved=join(root,'moved');
renameSync(data,moved);data=moved;
await run(async(page,button,approve)=>{
  await read(page);await snapshot(page,3);
  assert.equal(await field(page,'标题').inputValue(),'向光生长');
  await button('撤回未完成核准').click();await approve();
  await button('撤回未完成核准').waitFor({state:'detached'});
  await button('撤销上次保存').click();await approve();
  assert.equal((await snapshot(page,4)).layers[0].matrix[4],54);
  await field(page,'日期').fill('05.21');
  await button('审阅并保存').click();await approve();
  assert.deepEqual((await snapshot(page,5)).unresolved,['event.date']);
  await button('撤销上次保存').click();await approve();
  assert.deepEqual((await snapshot(page,6)).unresolved,['event.date']);
  assert.equal(await field(page,'日期').inputValue(),'05.20');
  await page.screenshot({path:join(root,'r6.png')});
  await tab(page,'错题本');
  await field(page,'驳回原因').fill('标题需复核');
  await button('核准驳回').click();await approve();
  assert.deepEqual((await snapshot(page,7)).unresolved,['event.date','event.title']);
  await button('检查并定位').click();
  await button('登记错题').click();
  await button('发起复测').nth(1).waitFor();
  await button('查找').click();
  await button('查看引用').nth(1).waitFor();
  await button('打开原修订').first().click();
  await page.getByRole('article',{name:'原修订'}).waitFor();
  await button('发起复测').first().click();
  await page.getByText(/复测 r7 · 字段确认未通过/).waitFor();
  await tab(page,'内容');
  await field(page,'确认标题内容').check();await field(page,'确认日期内容').check();
  await button('审阅并保存').click();await approve();
  const approved=await snapshot(page,8);
  assert.deepEqual(approved.unresolved,[]);
  await tab(page,'错题本');
  await button('发起复测').nth(1).click();
  await page.getByText(/复测 r8 · 字段确认通过/).waitFor();
  archive=await deliver(page,button,'zip',approved);
  for(const ext of ['png','jpg','svg'])await deliver(page,button,ext,approved);
  await page.setViewportSize({width:390,height:844});
  await button('属性').click();
  await tab(page,'内容');
  await field(page,'标题').waitFor();
  assert.ok(await page.locator('.poster-open').evaluate(el=>el.scrollWidth<=el.clientWidth));
});
const transferred=join(root,'transferred');
renameSync(archive,join(root,'transfer.zip'));
renameSync(data,transferred);data=transferred;
await run(async(page,button,approve)=>{
  const pick=page.locator('input[accept=".zip"]');
  await pick.setInputFiles(join(root,'transfer.zip'));
  await snapshot(page,8);
  await field(page,'标题').fill('向光生长 · 续展');
  await field(page,'确认标题内容').check();
  await button('审阅并保存').click();await approve();
  const updated=await snapshot(page,9);
  await deliver(page,button,'zip',updated);
  await deliver(page,button,'png',updated);
  assert.notEqual(receipts[1].rgbaHash,receipts.at(-1).rgbaHash);
});
console.log('C08APP passed');
