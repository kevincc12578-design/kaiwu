import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const root = mkdtempSync(join(process.env.TEMP,'stage-'));
console.log(root);
const data = join(root,'first');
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
    async function approve(){
      const review=page.getByRole('dialog',{name:'人工核准'});
      const hash=await review.locator('code').innerText();
      const match=new RegExp('digest='+hash+' code=([0-9a-f]+)','g');
      const code=[...stdout.matchAll(match)].at(-1)[1];
      await review.getByLabel('终端核准码').fill(code);
      await button('确认写入').click();
      await review.waitFor({state:'detached'});
    }
    try { await check(page,button,approve,()=>stdout); }
    catch(e){console.log((await page.locator('body').innerText()).slice(0,1200)); throw e}
    assert.deepEqual(external,[]);
  } finally {
    await browser?.close();
    if (cli.exitCode===null) {const exited=once(cli,'exit');cli.kill();await exited;}
  }
}
const field=(page,name)=>page.getByLabel(name,{exact:true});
const rev=(page,n)=>page.locator('.poster-open header strong').filter({hasText:'修订 '+n}).waitFor();

await run(async(page,button,approve,log)=>{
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
  await button('核对首稿').click();await approve();await rev(page,1);
  const panel=page.getByTestId('kw37-rehearsal');
  const submit=(baseRev,op,session=true)=>page.evaluate(async({baseRev,op,session})=>{
    const headers={'content-type':'application/json'};
    if(session)headers['x-kaiwu-session']=document.querySelector('meta[name=kaiwu-session]').content;
    const res=await fetch('/api/v1/studio/projects/poster-test/commands',{method:'POST',headers,
      body:JSON.stringify({projectId:'poster-test',stage:{baseRev,op}})});
    const json=await res.json();
    return {status:res.status,error:json.error?.code,data:json.data};
  },{baseRev,op,session});
  const probe={type:'preview',plan:{license:'synthetic',wavSha256:'0'.repeat(64),
    windows:[[100000,1500000],[1700000,3800000]],localDemo:false}};
  assert.equal((await submit(1,probe)).error,'NEED_EVIDENCE');
  await field(page,'标题').fill('向光生长');await field(page,'日期').fill('05.20');
  await field(page,'确认标题内容').check();await field(page,'确认日期内容').check();
  await button('审阅并保存').click();await approve();await rev(page,2);
  assert.equal((await submit(1,probe)).error,'STALE_BASE');
  assert.ok([401,403].includes((await submit(2,probe,false)).status));
  assert.equal((await submit(2,{...probe,approved:true})).error,'INVALID_WIRE');
  assert.equal((await submit(2,{...probe,plan:{...probe.plan,windows:[[0,500],[499,700]]}})).error,'INVALID_SPAN');
  const code=digest=>[...log().matchAll(new RegExp('digest='+digest+' code=([0-9a-f]+)','g'))].at(-1)[1];
  const {ticket,digest}=(await submit(2,probe)).data;
  const forged={type:'approve',ticket,code:code(digest),wavHex:'00',plan:{...probe.plan,localDemo:true}};
  assert.equal((await submit(2,forged)).error,'DENIED');
  const next=(await submit(2,probe)).data;
  assert.equal((await submit(2,{...forged,plan:probe.plan,ticket:next.ticket,code:code(next.digest)})).error,'NEED_EVIDENCE');
  assert.equal((await submit(2,{...forged,plan:probe.plan})).error,'RECHECK_REQUIRED');
  console.log('PASS permission, revision, overlap, substitution, one-shot challenge');

  // Synthetic PCM16, two sections of different pitch. No speech or user input.
  const wav=Buffer.alloc(44+8000*4*2);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  for(let i=0;i<32000;i++)wav.writeInt16LE(Math.round(2500*Math.sin(i*(i<13600?.18:.31))),44+i*2);
  await page.getByRole('tab',{name:/^核验/}).click();
  await panel.locator('summary').first().click();

  await field(page,'配音本机使用许可依据').fill('合成测试音');
  for(const [i,t] of [100,1500,1700,3800].entries())await panel.locator('input[type=number]').nth(i).fill(String(t));
  const audio=panel.locator('audio');
  async function start(demo){
    await panel.locator('input[type=file]').setInputFiles({name:'tone.wav',mimeType:'audio/wav',buffer:wav});
    await panel.getByRole('checkbox').setChecked(demo);
    await button('核对讲解授权').click();
    await field(page,'讲解核准码').fill(code(await panel.locator('code').innerText()));
    const pending=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().postDataJSON()?.stage?.op.type==='approve');
    await button('授权本次演练').click();
    const reply=await (await pending).json();
    assert.ok(reply.ok,reply.error?.code);
    await panel.getByText(demo?'小禾 · 本地矢量演示':'静态展示',{exact:true}).waitFor();
    await button('播报').click();
    await panel.locator('[data-marker=title][aria-current=step]').waitFor();
    return reply.data.ticket;
  }
  const lease=await start(true);
  await button('暂停').click();
  assert.ok(await audio.evaluate(el=>el.paused && el.currentTime>0));
  await panel.locator('select').selectOption('1.5');
  await button('继续').click();
  await panel.locator('[data-marker=date][aria-current=step]').waitFor();
  assert.equal(await audio.evaluate(el=>el.playbackRate),1.5);
  await panel.getByText('标记偏差 · 首次连续经过').click();
  const table=await panel.locator('details').filter({hasText:'标记偏差'}).innerText();
  writeFileSync(join(root,'sync.txt'),table);
  console.log(table);
  assert.match(table,/日期 · 1700 ms · [0-9.]+ ms · 1\.5× · PASS/);
  await panel.getByRole('status').first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:join(root,'stage.png')});
  await panel.locator('input[type=range]').fill('400000');
  await panel.locator('[data-marker=title][aria-current=step]').waitFor();
  const handle=await audio.elementHandle();
  assert.equal((await submit(2,{type:'revoke',ticket:lease})).data.active,false);
  await panel.getByRole('alert').waitFor();
  assert.ok(await handle.evaluate(el=>el.paused&&!el.hasAttribute('src')));
  assert.equal((await submit(2,{type:'check',ticket:lease})).error,'DENIED');
  console.log('PASS Xiaohe, pause/rate/seek, remote revocation');
  await start(false);
  assert.ok(await panel.getByRole('img',{name:/产品静态稿/}).isVisible());
  await button('撤回演练授权').click();
  await audio.waitFor({state:'detached'});
  assert.equal(await button('核对讲解授权').isDisabled(),true);
  const last=await start(false);
  const still=await audio.elementHandle();
  await button('切换工程').click();
  assert.ok(await still.evaluate(el=>el.paused&&!el.hasAttribute('src')));
  await field(page,'工程编号').fill('poster-test');
  await button('读取快照').click();await rev(page,2);
  assert.equal((await submit(2,{type:'check',ticket:last})).error,'DENIED');
  await page.getByRole('tab',{name:/^核验/}).click();
  await panel.locator('summary').first().click();
  await panel.locator('input[type=file]').waitFor();
  assert.equal(await audio.count(),0);
  console.log('PASS static audio, manual revoke, switch + reopen without lease or revision change');
});
