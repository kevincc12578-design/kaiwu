// Run from the wired copy after Vite build and C++20 build. No customer input.
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {join} from 'node:path';
import {mkdtempSync,writeFileSync,readFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const root=mkdtempSync(join(process.env.TEMP,'batch-'));
console.log(root);
const pid='batch-local';
const proof={sessions:[],denials:[],counts:[],external:[]};
let prior,done;
for(const stage of ['create','resume','verify']){
  const env={...process.env,KAIWU_REPO_ROOT:process.cwd(),KAIWU_DATA_DIR:join(root,stage==='create'?'data':'moved'),
    KAIWU_TRUST_ROOT_DIR:join(root,'trust'),KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
    KAIWU_CONTROL_PORT:'0',KAIWU_PREVIEW_PORT:'0',KAIWU_DAEMON_PORT:'0'};
  const cli=spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(),'cpp','bin','kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
    {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  let logs='',browser,page;
  cli.stdout.on('data',v=>{logs+=v});
  try{
    const origin=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('startup')),20000);
      cli.stdout.on('data',()=>{const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(logs);
        if(url){clearTimeout(timer);resolve(url[1])}});
      cli.once('exit',()=>{clearTimeout(timer);reject(Error('exit'))});
    });
    proof.sessions.push({stage,origin,pid:cli.pid});
    browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    page=await browser.newPage({viewport:{width:1360,height:940},serviceWorkers:'block'});
    page.setDefaultTimeout(18000);
    page.on('pageerror',console.error);
    await page.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();
      if(u.hostname!=='127.0.0.1')proof.external.push(u.hostname);
      return r.abort();
    });
    const field=name=>page.getByLabel(name,{exact:true});
    const button=name=>page.getByRole('button',{name,exact:true});
    const code=async locator=>{
      const hash=await locator.innerText();
      return [...logs.matchAll(new RegExp('digest='+hash+' code=([0-9a-f]+)','g'))].at(-1)[1]
    };
    const ws=page.locator('.kw-batches');
    let png;
    await page.goto(origin);
    await button('创作工程').click();
    await field('工程编号').fill(pid);
    if(stage==='create'){
      await button('新建工程').click();
      for(const [key,v] of [['商标文字','北岸'],['展位号','X21'],['原始标题','新品'],['原始日期','06.01'],
        ['人工意见一 · 标题','标题改为展览'],['人工意见二 · 日期','改为 06.02'],['本机使用许可依据','合成素材离线测试']])await field(key).fill(v);
      const image=async color=>Buffer.from(await page.evaluate(color=>{
        const c=document.createElement('canvas');c.width=c.height=96;
        const g=c.getContext('2d');g.fillStyle=color;g.fillRect(8,8,80,80);return c.toDataURL().split(',')[1]
      },color),'base64');
      png=await image('#2178aa');
      await page.locator('input[type=file]').setInputFiles({name:'main.png',mimeType:'image/png',buffer:png});
      await page.locator('[name=licensed]').check();
      await button('核对首稿').click();
      await field('终端核准码').fill(await code(page.getByRole('dialog',{name:'人工核准'}).locator('code')));
      await button('确认写入').click();
      writeFileSync(join(root,'icon.png'),await image('#ad4310'));
      writeFileSync(join(root,'qr-placeholder.png'),await image('#161618'));
      writeFileSync(join(root,'product.png'),png);
    }else await button('读取快照').click();
    await button('治理中心（外发/批次/错题）').click();
    await page.getByRole('tab',{name:'品牌与批次'}).click();
    await field('批次编号').fill('winter');
    const request=async (op,fn)=>{
      const pending=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().postDataJSON()?.batch?.op?.type===op,{timeout:90000});
      await fn();
      const res=await pending;
      const data=await res.json();
      if(!data.ok){proof.denials.push(data.error.code);console.log(op,data.error.code)}
      return data;
    };
    const submit=async (bad=false)=>{
      const digest=ws.locator('.batch-review code');
      const value=await code(digest);
      await field('批次终端核准码').fill(bad?'wrong':value);
      return request('execute',()=>button('核准并执行').click());
    };
    const result=async promise=>{
      const r=await promise;
      assert.ok(r.ok,JSON.stringify(r.error));
      return r.data;
    };
    const counts=(m,n)=>{
      assert.equal(m.items.length,60);
      assert.equal(m.items.filter(i=>i.state==='DONE').length,n);
      proof.counts.push(n);console.log(stage,n);
      writeFileSync(join(root,stage+n+'.json'),JSON.stringify(m,null,2));
    };
    const resume=async()=>{
      await result(request('review',()=>button('补齐并续跑').click()));
      return result(submit())
    };
    if(stage==='create'){
      await field('品牌编号').fill('north');
      await field('本次最多生成').fill('6');
      await ws.getByRole('checkbox').check();
      await field('本机许可依据').fill('离线合成自制图形与数据');
      await field('许可截止日（UTC）').fill('2099-01-01');
      await ws.locator('input[accept="image/png"]').setInputFiles(['icon.png','qr-placeholder.png','product.png'].map(f=>join(root,f)));
      await ws.getByRole('combobox').selectOption({label:'icon.png'});
      const rows=Array.from({length:20},(_,i)=>['A'+i,'产品'+i,'M'+i,'06.01',i===4?'':i+'mm','product.png','qr-placeholder.png'].join('\t'));
      const tsv=(await field('产品表内容').inputValue())+rows.join('\n');
      writeFileSync(join(root,'input.tsv'),tsv);
      await ws.locator('input[accept=".tsv,.txt"]').setInputFiles(join(root,'input.tsv'));
      const preview=()=>result(request('review',()=>button('预览三张样稿').click()));
      await preview();
      await ws.locator('.batch-samples img').first().waitFor();
      assert.equal(await ws.locator('.batch-samples img').evaluateAll(async imgs=>{
        await Promise.all(imgs.map(i=>i.decode()));return imgs.length
      }),3);
      await page.screenshot({path:join(root,'preview.png')});
      assert.equal((await submit(true)).error.code,'DENIED');
      await preview();
      prior=await result(submit());
      counts(prior,6);
    }else{
      const m=await result(request('reopen',()=>button('重开批次').click()));
      assert.deepEqual(m,prior);
      counts(m,stage==='resume'?6:60);
      if(stage==='resume'){
        done=await resume();
        counts(done,57);
        assert.equal(done.items.filter(i=>i.state==='MISSING_PARAMETER').length,3);
        await field('第 6 行 · A4 参数').fill('47mm');
        prior=await resume();counts(prior,60);
        assert.deepEqual(prior.items.filter(i=>i.line!==6),done.items.filter(i=>i.line!==6));
        assert.equal(prior.items.filter(i=>i.retries===1&&i.line===6).length,3);
        assert.equal(new Set(prior.items.map(i=>i.output.sha256)).size,60);
        proof.unchanged=57;
      }else{
        const row=ws.getByRole('row').filter({hasText:'A4'}).first();
        await result(request('read',()=>row.getByRole('button').click()));
        const download=page.waitForEvent('download');
        await ws.getByText('保存 SVG').click();
        const file=join(root,'product.svg');await (await download).saveAs(file);
        const bytes=readFileSync(file);
        assert.equal(createHash('sha256').update(bytes).digest('hex'),m.items.find(i=>i.line===6).output.sha256);
        const fields=await ws.locator('img[alt="已核验成品"]').evaluate(async img=>{
          await img.decode();
          const svg=new DOMParser().parseFromString(decodeURIComponent(img.src.split(',')[1]),'image/svg+xml');
          return Array.from(svg.querySelectorAll('text'),t=>t.textContent)
        });
        assert.deepEqual(fields,['产品4','M4','47mm','06.01','A4']);
        await page.screenshot({path:join(root,'result.png')});
        await ws.getByText('修改工程品牌与撤回').click();
        assert.equal((await request('brandReview',()=>button('预览首次绑定').click())).error.code,'NEED_EVIDENCE');
      }
    }
    assert.deepEqual(proof.external,[]);
  }catch(e){
    if(page)console.log((await page.locator('.kw-batches').innerText()).slice(0,550));
    throw e;
  }finally{
    await browser?.close();
    if(cli.exitCode===null){const closed=once(cli,'exit');cli.kill();await closed}
    writeFileSync(join(root,'proof.json'),JSON.stringify(proof,null,2));
  }
  if(stage==='create')renameSync(join(root,'data'),join(root,'moved'));
}
