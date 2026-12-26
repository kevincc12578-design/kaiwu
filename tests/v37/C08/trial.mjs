import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cpSync, mkdtempSync, renameSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const root = mkdtempSync(join(process.env.C08_OUTPUT_DIR||process.env.TEMP,'c08-'));
console.log(root);
let data = join(root,'first');
// C08APP launch and R04 download protocol, with a fresh browser, CLI and port per chapter.
const proof={sessions:[],revisions:[],denials:{},replays:[]};
const save=()=>writeFileSync(join(root,'trial.json'),JSON.stringify(proof,null,2));
async function run(chapter,check) {
  const env = {...process.env, KAIWU_REPO_ROOT:process.cwd(), KAIWU_DATA_DIR:data,
    KAIWU_TRUST_ROOT_DIR:join(root,'trust'), KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
    KAIWU_CONTROL_PORT:'0', KAIWU_PREVIEW_PORT:'0', KAIWU_DAEMON_PORT:'0'};
  const cli = spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(), 'cpp', 'bin', 'kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
    {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  let browser,context,page,stdout='';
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
    browser=await chromium.launch({channel:'chrome',slowMo:100,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    const viewport={width:1440,height:900};
    context=await browser.newContext({viewport,serviceWorkers:'block',recordVideo:{dir:root,size:viewport}});
    page=await context.newPage();
    const session={chapter,pid:cli.pid,origin,blockedLocal:[],external:[],modelRequests:[],actions:{}};
    proof.sessions.push(session);
    const {external,modelRequests,actions}=session;
    context.on('request',req=>{
      if(!req.url().endsWith('/commands'))return;
      const body=req.postDataJSON();
      const action=body.action||body.authoring?.type||Object.keys(body).find(k=>!['projectId','baseRev'].includes(k));
      actions[action]=(actions[action]||0)+1;
      if(['MEDIA_ANALYZE','IMAGE_GENERATE'].includes(action))modelRequests.push(action);
    });
    await context.route('**/*',r=>{
      const url=new URL(r.request().url());
      if (url.origin===origin || ['data:','blob:'].includes(url.protocol)) return r.continue();
      if(url.hostname==='127.0.0.1')session.blockedLocal.push(url.origin);
      else external.push(url.hostname);
      return r.abort();
    });
    page.setDefaultTimeout(10000);
    page.on('pageerror',console.error);
    await page.goto(origin);
    // Hide one-time terminal values from all video frames.
    await page.addStyleTag({content:'input[name=code]{-webkit-text-security:disc!important;color:transparent!important}'});
    const button=name=>page.getByRole('button',{name,exact:true});
    await button('创作工程').click();
    async function approve(bad=false,owner=page){
      const review=owner.getByRole('dialog',{name:'人工核准'});
      const hash=await review.locator('code').innerText();
      const match=new RegExp('digest='+hash+' code=([0-9a-f]+)','g');
      const code=[...stdout.matchAll(match)].at(-1)[1];
      await review.getByLabel('终端核准码').fill(bad?(code==='0000000000'?'1111111111':'0000000000'):code);
      await owner.getByRole('button',{name:'确认写入'}).click();
      await review.waitFor({state:'detached'});
    }
    try { await check(page,button,approve); }
    catch(e){console.log((await page.locator('body').innerText()).slice(0,600)); throw e}
    assert.deepEqual(external,[]);assert.deepEqual(modelRequests,[]);
  } finally {
    try {
      await context?.close();
      if(page)renameSync(await page.video().path(),join(root,chapter+'.webm'));
    } finally {
      await browser?.close();
      if (cli.exitCode===null) {const exited=once(cli,'exit');cli.kill();await exited;}
      save();
    }
  }
}
const field=(page,name)=>page.getByLabel(name,{exact:true});
const tab=(page,name)=>page.getByRole('tab',{name:new RegExp('^'+name)}).click();
const rev=(page,n)=>page.locator('.poster-open header strong').filter({hasText:'修订 '+n}).waitFor();
const read=async page=>{
  await field(page,'工程编号').fill('c08-lamp');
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
  const pending=page.waitForEvent('download',{timeout:15000});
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
    // The reader enforces its own 30s decode budget. An isolated Windows
    // process may need additional time to close the profile after decoding.
    const started=performance.now();
    const result=spawnSync(reader,[output],{windowsHide:true,encoding:'utf8',
      timeout:process.env.C08_ALLOW_SLOW_TEARDOWN==='1'?120000:30000,
      input:JSON.stringify({file,mime,width:1080,height:600,outputHash})});
    console.log('readback',file,Math.round(performance.now()-started),'ms');
    if(result.error)throw result.error;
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
let archive,product;
async function snapshot(page,n){
  await rev(page,n);
  const doc=await page.evaluate(async()=>{
    const headers={'x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content};
    return (await (await fetch('/api/v1/studio/projects/c08-lamp/snapshot',{headers})).json()).data;
  });
  assert.equal(doc.project.identity.revision,n);
  const locked=doc.project.layers.filter(l=>l.locked);
  assert.deepEqual(locked.map(l=>l.id).sort(),['brand.mark','event.booth','product.hero']);
  assert.equal(doc.project.assets.find(a=>a.id==='asset.product.hero').sha256,product);
  proof.revisions.push({n,locked:hash(JSON.stringify(locked)),pending:doc.project.unresolved});
  save();
  if(snapshots.length)assert.deepEqual(locked,snapshots[0]);
  snapshots.push(locked);
  console.log(n,doc.project.unresolved,doc.project.layers[0].matrix);
  return doc.project;
}
const pick=(page,path)=>page.locator('input[accept=".zip"]').setInputFiles(path);
async function refused(page,path,reason,pattern) {
  await pick(page,path);
  const message=page.getByRole('group',{name:'工程与交付'}).getByRole('status');
  await message.filter({hasText:/未完成/}).waitFor();
  proof.denials[reason]=await message.innerText();
  console.log(reason,proof.denials[reason]);
  assert.match(proof.denials[reason],pattern);
  assert.equal(await page.locator('.poster-open header strong').count(),0);
  await page.waitForTimeout(500);
}
async function replay(page,button,index,n,pass) {
  await button('发起复测').nth(index).click();
  const result=page.getByText('复测 r'+n+' · 字段确认'+(pass?'通过':'未通过'),{exact:false});
  await result.waitFor();
  proof.replays.push(await result.innerText());
}
// A failed standalone reader does not authorize replaying edits. Resume only
// the local synthetic trial with five completed receipts, on a fresh copy.
const resume=process.argv[2]==='--resume-svg' && process.argv[3];
if(resume) {
  const prior=JSON.parse(readFileSync(join(resume,'trial.json'),'utf8'));
  const completed=JSON.parse(readFileSync(join(resume,'outputs.json'),'utf8'));
  assert.deepEqual(prior.sessions.map(s=>s.chapter),['01-create','02-zip-only','03-resume']);
  assert.ok(prior.sessions.every(s=>!s.external.length && !s.modelRequests.length));
  assert.equal(prior.denials.oldDownload,'STALE_BASE');
  assert.equal(prior.sessions[2].actions.download,5);
  assert.equal(new Set(prior.revisions.map(r=>r.locked)).size,1);
  assert.deepEqual(completed.map(r=>r.identity.revision),[6,6,7,7,7]);
  assert.notEqual(completed[1].rgbaHash,completed[3].rgbaHash);
  for(const r of completed){
    assert.match(r.file,/^开物-c08-lamp-r[67](?:[.]kw37[.]zip|-poster[.](?:jpg|png))$/);
    const original=join(resume,'delivery',r.file);
    assert.equal(hash(readFileSync(original)),r.outputHash);
    if(r.reader)assert.equal(r.reader,hash(readFileSync(join(process.cwd(),'cpp','bin','kaiwu-readback.exe'))));
    cpSync(original,join(output,r.file));
  }
  for(const name of ['transferred','lamp.png','01-create.webm','02-zip-only.webm','03-resume.webm','03-stale-review.webm'])
    cpSync(join(resume,name),join(root,name),{recursive:true});
  product=hash(readFileSync(join(root,'lamp.png')));
  assert.equal(product,prior.product);
  Object.assign(proof,prior,{resumedAt:'independent SVG readback'});
  receipts.push(...completed);
  archive=join(output,completed[0].file);
  data=join(root,'transferred');
}else{
await run('01-create',async(page,button,approve)=>{
  await button('新建工程').click();
  for(const [label,v] of [['工程编号','c08-lamp'],['商标文字','橙屿造物'],['展位号','D-18'],['原始标题','新灯展'],
    ['原始日期','03.12'],['人工意见一 · 标题','标题改为一盏春光'],['人工意见二 · 日期','开展日改为 03.19'],['本机使用许可依据','C08 自制台灯图与测试文字，仅限本机试用']])
    await field(page,label).fill(v);
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=374;c.height=470;
    const g=c.getContext('2d');
    const bg=g.createLinearGradient(0,0,374,470);
    bg.addColorStop(0,'#fff5dd');bg.addColorStop(1,'#f8c18c');
    g.fillStyle=bg;g.fillRect(0,0,374,470);
    function oval(x,y,w,h,color){
      g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
    }
    oval(207,395,126,18,'#e6a774');
    g.fillStyle='#263748';g.fillRect(179,170,16,210);
    oval(187,381,87,15,'#263748');
    oval(187,206,40,38,'#fffcdf');
    g.fillStyle='#db5428';g.beginPath();g.arc(187,201,125,Math.PI,2*Math.PI);g.fill();
    oval(187,201,125,8,'#953716');
    oval(187,201,101,5,'#fff09b');
    return c.toDataURL().split(',')[1];
  });
  const original=join(root,'lamp.png');
  writeFileSync(original,Buffer.from(png,'base64'));
  product=proof.product=hash(readFileSync(original));
  await page.locator('input[type=file]').setInputFiles(original);
  await button('核对首稿').click();
  assert.equal(await page.locator('[name=licensed]:invalid').count(),1);
  await page.locator('[name=licensed]').check();
  await button('核对首稿').click();await approve(true);
  await page.getByText(/无权操作或核准码有误/).waitFor();
  await button('核对首稿').click();await approve();
  const p=await snapshot(page,1);
  assert.equal(p.findings.length,2);
  assert.deepEqual(p.unresolved,['event.title','event.date']);
  await tab(page,'交付');
  await button('导出 PNG').click();
  const denied=page.getByRole('group',{name:'工程与交付'}).getByRole('status');
  await denied.filter({hasText:/未完成/}).waitFor();
  proof.denials.unconfirmed=await denied.innerText();
  await tab(page,'错题本');
  await button('检查并定位').click();
  await button('登记错题').waitFor();
  await button('登记错题').click();
  await button('发起复测').waitFor();
  const denials=await page.evaluate(async()=>{
    const path='/api/v1/studio/projects/c08-lamp/';
    const headers={'x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content,'Content-Type':'application/json'};
    const base=(await (await fetch(path+'snapshot',{headers})).json()).data;
    const candidate=structuredClone(base);
    candidate.project.layers.find(l=>l.id==='brand.mark').locked=false;
    const sceneChange={base,candidate,boardId:'poster',operation:{type:'lock',id:'brand.mark'}};
    const res=await fetch(path+'commands',{method:'POST',headers,body:JSON.stringify({projectId:'c08-lamp',sceneChange})});
    return [(await fetch(path+'snapshot')).status,(await res.json()).error.code];
  });
  assert.ok([401,403].includes(denials[0]));assert.equal(denials[1],'LOCKED_TARGET');
  proof.denials.noSession=denials[0];proof.denials.unlock=denials[1];
  await tab(page,'内容');
  await button('取消高亮 · event.title').click();
  for(const [key,label,value,text] of [['title','标题','一盏春光','标题改为一盏春光'],['date','日期','03.19','开展日改为 03.19']]){
    const id='event.'+key;
    const note=p.findings.find(f=>f.target===id);
    assert.equal(note.value,text);
    const locate=button('定位'+label+' · '+id);
    assert.equal(await locate.getAttribute('title'),note.sourceIds[0]);
    await locate.click();
    assert.equal(await page.locator('[data-layer="'+id+'"] rect').count(),1);
    await field(page,label).fill(value);
    await field(page,'确认'+label+'内容').check();
  }
  await field(page,'装饰条颜色').fill('#db5428');
  await button('审阅并保存').click();await approve();
  assert.deepEqual((await snapshot(page,2)).unresolved,[]);
  await page.locator('[data-row=accent]').click();
  await page.locator('[data-testid=kw37-board]').press('ArrowRight');
  await button('审阅并提交').click();
  await approve();
  assert.equal((await snapshot(page,3)).layers[0].matrix[4],55);
  await button('撤销上次保存').click();await approve();
  assert.equal((await snapshot(page,4)).layers[0].matrix[4],54);
  await tab(page,'错题本');
  await field(page,'驳回原因').fill('标题需复核');
  await button('核准驳回').click();await approve();
  assert.deepEqual((await snapshot(page,5)).unresolved,['event.title']);
  await button('检查并定位').click();
  await button('登记错题').click();
  await button('发起复测').nth(1).waitFor();
  await button('查找').click();
  await button('查看引用').nth(1).waitFor();
  for(let index=0;index<2;index++){
    await button('查看引用').nth(index).click();
    const article=page.getByRole('article',{name:'原修订'});
    await article.waitFor();
    const citation=await article.innerText();
    proof.citations??=[];
    proof.citations.push(citation);
    console.log(citation);
    await button('收起原修订').click();
  }
  assert.deepEqual(proof.citations.map(c=>c.split('\n')[0]).sort(),['只读 · r1 · event.title','只读 · r4 · event.title']);
  await replay(page,button,0,5,false);
  await tab(page,'内容');
  await field(page,'确认标题内容').check();
  await button('审阅并保存').click();await approve();
  const approved=await snapshot(page,6);
  assert.deepEqual(approved.unresolved,[]);
  await tab(page,'错题本');
  await replay(page,button,1,6,true);
  archive=await deliver(page,button,'zip',approved);
  await deliver(page,button,'png',approved);
});

const transferred=join(root,'transferred');
renameSync(data,transferred);
data=join(root,'empty');
await run('02-zip-only',async page=>{
  const response=page.waitForResponse(r=>r.url().endsWith('/c08-lamp/snapshot'));
  await refused(page,archive,'zipOnly',/本机没有对应的授权工程/);
  const result=await response;
  proof.denials.zipAccess={status:result.status(),code:(await result.json()).error.code};
  console.log(proof.denials.zipAccess);
  assert.ok(!result.ok()&&result.status()<500&&proof.denials.zipAccess.code);
});
data=transferred;
await run('03-resume',async(page,button,approve)=>{
  const truncated=join(root,'truncated.zip');
  writeFileSync(truncated,readFileSync(archive).subarray(0,-32));
  await refused(page,truncated,'damaged',/RECHECK_REQUIRED/);
  await pick(page,archive);
  const base=await snapshot(page,6);
  assert.equal(await field(page,'标题').inputValue(),'一盏春光');
  assert.equal(await field(page,'日期').inputValue(),'03.19');
  await tab(page,'错题本');
  await button('发起复测').nth(1).waitFor();
  // Prepare another editor's review before the latest revision is written.
  const stale=await page.context().newPage();
  await stale.goto(page.url()+'?studio=c08-lamp');
  await stale.addStyleTag({content:'input[name=code]{color:transparent!important;-webkit-text-security:disc!important}'});
  await read(stale);await rev(stale,6);
  await field(stale,'日期').fill('03.30');
  await stale.getByRole('button',{name:'审阅并保存'}).click();
  await stale.getByRole('dialog',{name:'人工核准'}).waitFor();
  await tab(page,'内容');
  await field(page,'标题').fill('一盏春光 · 加场');
  await field(page,'确认标题内容').check();
  await button('审阅并保存').click();await approve();
  const updated=await snapshot(page,7);
  await approve(false,stale);
  const alert=stale.locator('.poster-open > [role=alert]');
  await alert.waitFor();
  proof.denials.staleReview=await alert.innerText();
  assert.match(proof.denials.staleReview,/其他窗口已更新|核准已失效/);
  await stale.close();
  renameSync(await stale.video().path(),join(root,'03-stale-review.webm'));
  assert.deepEqual(await snapshot(page,7),updated);
  proof.denials.oldDownload=await page.evaluate(async({base,outputHash})=>{
    const {projectId,revision:baseRev}=base.identity;
    const headers={'x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content,'Content-Type':'application/json'};
    const authoring={type:'download',baseRev,pinHash:base.pinHash,format:'png',outputHash};
    const res=await fetch('/api/v1/studio/projects/'+projectId+'/commands',{method:'POST',headers,body:JSON.stringify({projectId,authoring})});
    return (await res.json()).error?.code;
  },{base,outputHash:receipts[1].outputHash});
  assert.equal(proof.denials.oldDownload,'STALE_BASE');
  for(const ext of ['zip','png','jpg','svg'])await deliver(page,button,ext,updated);
  assert.notEqual(receipts[1].rgbaHash,receipts[3].rgbaHash);
});
}
await run('04-old',async(page,button)=>{
  await refused(page,archive,'staleZip',/工程已更新/);
  await pick(page,join(output,receipts[2].file));
  const current=await snapshot(page,7);
  if(resume){
    assert.equal(proof.revisions.at(-1).locked,proof.revisions[0].locked);
    assert.deepEqual(current.identity,receipts[4].identity);
    assert.equal(current.pinHash,receipts[4].pinHash);
    const file=await deliver(page,button,'svg',current);
    assert.deepEqual(readFileSync(file),readFileSync(join(resume,'delivery','开物-c08-lamp-r7-poster.svg')));
  }
  assert.equal(await field(page,'标题').inputValue(),'一盏春光 · 加场');
  assert.equal(await field(page,'日期').inputValue(),'03.19');
  await tab(page,'错题本');
  await replay(page,button,0,7,true);
  await page.screenshot({path:join(root,'reopened.png')});
});
proof.jobs=JSON.parse(readFileSync(join(data,'jobs-v37','ledger.json'),'utf8')).index;
assert.deepEqual(proof.jobs,{records:[],assets:[]});
save();
console.log('C08 trial passed');
