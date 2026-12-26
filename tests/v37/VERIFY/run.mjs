// All sources and authority fixtures are created here, in a new temporary root.
// Provision new copies offline, never change the original project or trust store.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const root=mkdtempSync(join(process.env.TEMP,'VERIFY-'));
console.log(root);
const bin=join(process.cwd(),'cpp','bin');
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>sha(JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
const reader=join(bin,'kaiwu-readback.exe');
const validatorHash=sha(readFileSync(reader));
const results=[];
const actor='Workbench';
const statePath=(data,id)=>join(data,'projects-v37',sha(id));
const source=join(root,'source');
const write=(name,bytes)=>writeFileSync(name,bytes,{flag:'wx'});
const img=join(root,'original.png');
assert.equal(spawnSync('python',['-c','from PIL import Image;import sys;Image.new("RGB",(374,470),(19,88,179)).save(sys.argv[1])',img],{windowsHide:true}).status,0);

async function session(data,fn){
  const env={...process.env,KAIWU_REPO_ROOT:process.cwd(),KAIWU_DATA_DIR:data,KAIWU_TRUST_ROOT_DIR:join(root,'trust'),
    KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),KAIWU_CONTROL_PORT:'0',KAIWU_PREVIEW_PORT:'0',KAIWU_DAEMON_PORT:'0'};
  const cli=spawn(join(bin,'kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
    {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  let stdout='',browser;
  try{
    const origin=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('startup')),20000);
      cli.stdout.on('data',chunk=>{
        stdout+=chunk;
        const match=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
        if(match){clearTimeout(timer);resolve(match[1])}
      });
      cli.once('exit',()=>{clearTimeout(timer);reject(Error('early exit'))});
    });
    browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
    const page=await browser.newPage({viewport:{width:1440,height:950},serviceWorkers:'block'});
    const unexpected=[];
    page.on('pageerror',e=>unexpected.push(e.message));
    await page.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(r.request().url().endsWith('/commands')&&!r.request().postDataJSON().graphicVerify&&['MEDIA_ANALYZE','IMAGE_GENERATE'].includes(r.request().postDataJSON().action))unexpected.push('job');
      if(u.hostname==='127.0.0.1'||['data:','blob:'].includes(u.protocol))return r.continue();
      unexpected.push(u.hostname);return r.abort();
    });
    page.setDefaultTimeout(12000);
    const button=name=>page.getByRole('button',{name,exact:true});
    const field=name=>page.getByLabel(name,{exact:true});
    async function approve(){
      const dialog=page.getByRole('dialog',{name:'人工核准'});
      const hash=await dialog.locator('code').innerText();
      const code=new RegExp('digest='+hash+' code=([0-9a-f]+)').exec(stdout)[1];
      await dialog.getByLabel('终端核准码').fill(code);
      await button('确认写入').click();
      await dialog.waitFor({state:'detached'});
    }
    await page.goto(origin);
    await button('创作工程').click();
    try{await fn(page,button,field,approve)}
    catch(e){console.log((await page.locator('body').innerText()).slice(-800));throw e}
    assert.deepEqual(unexpected,[]);
  }finally{
    await browser?.close();
    if(cli.exitCode===null){const exit=once(cli,'exit');cli.kill();await exit}
  }
}

async function post(page,id,body){
  return page.evaluate(async ({id,body})=>{
    const headers={'Content-Type':'application/json','x-kaiwu-session':document.querySelector('meta[name=kaiwu-session]').content};
    return (await fetch('/api/v1/studio/projects/'+id+'/commands',{method:'POST',headers,body:JSON.stringify(body)})).json();
  },{id,body});
}

for(const manual of [true,false]){
  const id=manual?'verify-poster':'verify-standard';
  const boardId=manual?'poster':'main',baseRev=manual?2:1;
  const file=id+'.svg',path=join(root,file);
  const cmd=(bytes,format='svg')=>({projectId:id,graphicVerify:{baseRev,boardId,format,content:bytes.toString('base64')}});
  async function open(page,button,field,approve,create){
    if(manual && create){
      await button('新建工程').click();
      for(const [k,v] of Object.entries({mark:'开物',booth:'D-7',title:'春季',date:'03.01',titleNote:'改为春日',dateNote:'改为03.02',license:'本机自制色块试验'}))
        await page.locator('[name='+k+']').fill(v);
      await page.locator('[name=image]').setInputFiles(img);
      await page.locator('[name=licensed]').check();
    }
    await field('工程编号').fill(id);
    if(!manual){
      await button('标准图形工程').click();
      await page.locator('.standard input[accept=".ttf"]').setInputFiles(join(process.env.WINDIR,'Fonts','simhei.ttf'));
      await page.locator('.standard input[type="checkbox"]').check();
      if(create){
        await page.locator('[name=image]').setInputFiles(img);
        await field('授权依据').fill('本机自制色块与本机字体');
        await field('标题').fill('春日');
        await button('预览新稿').click();await approve();
      }else await button('读取标准工程').click();
    }else if(create){
      await button('核对首稿').click();await approve();
      await field('标题').fill('春日');await field('日期').fill('03.02');
      await field('确认标题内容').check();await field('确认日期内容').check();
      await button('审阅并保存').click();await approve();
    }else await button('读取快照').click();
    if(manual) await page.getByRole('tab',{name:/^核验/}).click();
    await page.getByText('独立核验 · '+boardId+' · r'+baseRev,{exact:true}).click();
  }
  await session(source,async(page,button,field,approve)=>{
    await open(page,button,field,approve,true);
    if(manual) await page.getByRole('tab',{name:/^交付/}).click();
    for(const format of ['svg','png','jpg']){
      const [dl]=await Promise.all([page.waitForEvent('download'),button('导出 '+format.toUpperCase()).click()]);
      await dl.saveAs(join(root,id+'.'+format));
    }
    const denied=await post(page,id,cmd(readFileSync(path)));
    assert.equal(denied.error.code,'DENIED');
  });
  const bytes=readFileSync(path);
  const changed=Buffer.from(bytes.toString().replace('春日','春光'));
  assert.notEqual(sha(bytes),sha(changed));
  // Keep the accessible name intact but replace the title plate itself.
  const swapped=Buffer.from(bytes.toString().replace(/base64,[^"]+("[^>]*aria-label="春日")/,
    'base64,'+readFileSync(img).toString('base64')+'$1'));
  assert.notEqual(sha(swapped),sha(bytes));
  const dir=statePath(source,id);
  const state=JSON.parse(readFileSync(join(dir,'state'),'utf8').split('\n').slice(1).join('\n'));
  const snap=state.graphic.revisions.at(-1),p=snap.document.project;
  const {width,height,dpi}=p.boards[0],epoch=state.policy.epoch;
  const {pinHash,identity}=p;
  // Independently reconstruct the plan, readback, known pixel geometry and exact
  // E06 grants before the first authorized request. No browser reply is trusted.
  function fixture(data,input,approveEvidence){
    const outputHash=sha(input),mime='image/svg+xml';
    const binding={projectId:id,revision:baseRev,pinHash,epoch,boardId,width,height,mime,outputHash,validatorHash};
    const digests={document:digest(snap.document),eu:digest(state.eu),original:sha(snap.original),catalog:digest(snap.catalog),bindings:digest(snap.bindings)};
    const environmentHash=digest(['VERIFY/1',digests,validatorHash,sha(readFileSync('cpp/src/cli/ops/verify_svg.cpp'))]);
    const targets=[],probes=[],copy=structuredClone(state);
    const a=copy.policy.access.find(a=>a.actor===actor);
    a.actions.push('VERIFY');
    a.decisions.push(digest(['VERIFY-output/1',id,baseRev,pinHash,epoch,boardId,mime])+outputHash);
    for(const layer of p.layers){
      if(layer.kind==='bitmap'){
        const original=sha(readFileSync(img));
        const inches=(manual?[374,470]:[374*(300/470),300]).map(v=>v*(1/dpi));
        targets.push([layer.id,{image:{original,minPpi:dpi}}]);
        probes.push(['GD04',layer.id,{image:{original,pixels:[374,470],inches}}]);
      }else if(layer.kind==='text'){
        const raw=Buffer.from(snap.payloads[layer.payloadRef]).toString();
        const text=manual?raw:JSON.parse(raw).source.text;
        const group=bytes.toString().split('data-layer="'+layer.id+'"')[1].split('</g>')[0];
        const plate=sha(Buffer.from(group.match(/base64,([^"]+)/)[1],'base64'));
        a.decisions.push(digest(['VERIFY-plate/1',identity,pinHash,epoch,boardId,layer.id,layer.payloadRef,plate]));
        targets.push([layer.id,{field:text}]);
        probes.push(['GD05',layer.id,{field:input===changed?text.replace('春日','春光'):text}]);
      }
    }
    const decision='sha256:'+digest(['E06-plan/1',{binding,environmentHash,targets}]);
    if(data!=='no-decision')a.decisions.push(decision);
    const copyFile=id+'-'+data+'.svg';
    write(join(root,copyFile),input);
    const r=spawnSync(reader,[root],{input:JSON.stringify({file:copyFile,mime,width,height,outputHash}),windowsHide:true});
    assert.equal(r.status,0,r.stdout.toString());
    const readback={exit:0,reply:JSON.parse(r.stdout)};
    const evidence='sha256:'+digest(['E06-observations/1',decision,{binding,environmentHash,readback,probes}]);
    if(approveEvidence)a.evidence.push(evidence);
    const dest=statePath(join(root,data),id);
    mkdirSync(dest,{recursive:true});
    for(const name of ['graphic-v1','writer.lock'])copyFileSync(join(dir,name),join(dest,name));
    const json=JSON.stringify(copy);
    write(join(dest,'state'),sha(json)+'\n'+json);
    return {decision,evidence,dest};
  }
  for(const [data,input] of [['review',bytes],['changed',changed],['no-evidence',bytes],['no-decision',bytes]]){
    const {decision,evidence,dest}=fixture(data,input,data!=='no-evidence');
    const before=sha(readFileSync(join(dest,'state')));
    await session(join(root,data),async(page,button,field,approve)=>{
      await open(page,button,field,approve,false);
      const pending=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().postDataJSON().graphicVerify,{timeout:45000});
      await field('选择交付文件核验').setInputFiles(join(root,id+'-'+data+'.svg'));
      const res=await (await pending).json();
      assert.ok(res.data,JSON.stringify(res.error));
      const r=res.data;
      console.log(id,data,r.code,r.measurements);
      write(join(root,id+'-'+data+'.json'),JSON.stringify(r,null,2));
      assert.equal(r.decisionId,decision);
      assert.equal(r.evidenceId,evidence);
      assert.equal(r.checks.length,8);
      await page.getByText(/GD08 重开/).waitFor();
      assert.equal(r.code,data==='no-evidence'?'NEED_EVIDENCE':data==='no-decision'?'NEED_DECISION':'MEASURED');
      assert.deepEqual(r.checks.map(c=>c.verdict),r.checks.map(c=>data.startsWith('no-')?'UNKNOWN':
        c.id==='GD04'?'PASS':c.id==='GD05'?(input===changed?'FAIL':'PASS'):'UNKNOWN'));
      results.push({id,data,hash:r.outputHash,checks:r.checks.map(c=>[c.id,c.verdict,c.reason])});
      if(data==='review'){
        const replaced=await post(page,id,cmd(changed));
        assert.equal(replaced.data.code,'RECHECK_REQUIRED');
        assert.ok(replaced.data.checks.every(c=>c.verdict==='UNKNOWN'));
        const swap=await post(page,id,cmd(swapped));
        assert.equal(swap.data.code,'RECHECK_REQUIRED');
        assert.notEqual(swap.data.readback.rgbaHash,r.readback.rgbaHash);
        assert.ok(swap.data.measurements.some(m=>m.labelMatch && !m.plateApproved));
        assert.ok(swap.data.checks.every(c=>c.verdict==='UNKNOWN'));
        for(const format of ['png','jpg']){
          const image=readFileSync(join(root,id+'.'+format));
          const got=await post(page,id,cmd(image,format));
          assert.equal(got.data.code,'OUTPUT_UNBOUND');
          assert.equal(got.data.readback.code,'OK');
          assert.equal(got.data.readback.outputHash,sha(image));
          assert.ok(got.data.checks.every(c=>c.verdict==='UNKNOWN'));
        }
        const body=cmd(bytes);
        for(const extra of [{path:'other.svg'},{signature:'client'},{checks:[]},{baseRev:0}]){
          const bad=await post(page,id,{...body,graphicVerify:{...body.graphicVerify,...extra}});
          assert.equal(bad.error.code,extra.baseRev===0?'STALE_BASE':'INVALID_WIRE');
        }
        const mixed=await post(page,id,{...body,action:'IMAGE_GENERATE'});
        assert.equal(mixed.error.code,'INVALID_WIRE');
        assert.deepEqual((await post(page,id,body)).data,r);
      }
    });
    assert.equal(sha(readFileSync(join(dest,'state'))),before);
  }
}
write(join(root,'results.json'),JSON.stringify(results,null,2));
console.log('PASS',results.length);
