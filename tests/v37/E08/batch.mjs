import {join} from 'node:path';
import {writeFileSync,readFileSync,renameSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {session,sha,root,save} from './host.mjs';
import {isDeepStrictEqual} from 'node:util';

const pid='batch-local';
const proof={replays:[],denials:[],counts:[],checks:[],failures:[]};
let data=join(root,'data');
const asset=hash=>join(data,'jobs-v37/assets',sha(pid),hash);
const ledger=()=>JSON.parse(readFileSync(join(data,'jobs-v37/ledger.json'),'utf8')).index;
const photos=Array.from({length:20},(_,i)=>'product'+i+'.png');
const inputs=['icon.png','qr-placeholder.png',...photos];
const dimensions={square:[1080,1080],portrait:[1080,1440],wide:[1920,1080]};
const seen=new Map();

async function inspect(page,m,batchId,missing,date,correction){
  const index=ledger();
  assert.deepEqual(index.outbound??[],[]);
  const jobs=index.records.filter(r=>r.request.scopeRef===batchId);
  const outputs=m.items.filter(i=>i.state==='DONE');
  assert.equal(jobs.length,outputs.length);
  const keys=new Set(),files=[];
  for(const item of outputs){
    const {line,size,output,requestId}=item;
    const key=line+'-'+size.id;
    assert.ok(!keys.has(key));keys.add(key);
    const job=jobs.find(j=>j.request.command.requestId===requestId);
    assert.equal(job.request.provider,'kaiwu-local');
    assert.equal(job.request.model,'batch-svg-v1');
    assert.equal(job.usage.charge,'NOT_CHARGED');
    assert.equal(job.usage.imageCount,1);
    assert.deepEqual(job.outputs,[output.id]);
    const path=asset(output.sha256),bytes=readFileSync(path);
    assert.equal(sha(bytes),output.sha256);
    assert.equal(bytes.length,output.bytes);
    assert.deepEqual(job.job.outputHashes,[output.sha256]);
    assert.equal(job.history.filter(s=>s==='SENT').length,1);
    assert.equal(item.sku,'A'+(line-2));
    assert.equal(item.retries,Number(line===missing+2));
    assert.deepEqual([size.width,size.height],dimensions[size.id]);
    const stamp={job,item,mtime:statSync(path).mtimeMs};
    if(seen.has(requestId))assert.deepEqual(stamp,seen.get(requestId));
    seen.set(requestId,stamp);
    files.push({key,hash:output.sha256,length:bytes.length,svg:bytes.toString()});
  }
  const result={batchId,n:files.length,records:jobs.length,hashes:files.map(({key,hash,length})=>[key,hash,length])};
  proof.checks.push(result);
  save('batch.json',proof);
  if(files.length!==60)return;
  const source=name=>'data:image/png;base64,'+readFileSync(join(root,name)).toString('base64');
  const decoded=await page.evaluate(async files=>Promise.all(files.map(async ({svg})=>{
    const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),el=doc.documentElement;
    const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    await img.decode();
    return {line:el.dataset.line,size:el.dataset.size,dims:[img.naturalWidth,img.naturalHeight],
      fields:Array.from(doc.querySelectorAll('text'),t=>t.textContent),
      images:['logo','photo','qr'].map(k=>doc.getElementById(k).getAttribute('href')),
      color:doc.querySelectorAll('rect')[1].getAttribute('fill')};
  })),files);
  for(let i=0;i<files.length;i++){
    const [line,size]=files[i].key.split('-'),j=Number(line)-2;
    const images=['icon.png',photos[j],'qr-placeholder.png'].map(source);
    const expected={line,size,dims:dimensions[size],fields:['产品'+j,'M'+j,j===missing?correction:j+'mm',date,'A'+j],images,color:'#165ba8'};
    if(!isDeepStrictEqual(decoded[i],expected))proof.failures.push([batchId,files[i].key,'unexpected SVG']);
    assert.ok(j>=0&&j<20&&Object.hasOwn(dimensions,size));
  }
  result.misedits=proof.failures.filter(f=>f[0]===batchId).length;
  result.duplicates=files.length-new Set(files.map(f=>f.hash)).size;
  save('batch.json',proof);
  assert.equal(result.misedits,0);assert.equal(result.duplicates,0);
}
async function round(batchId,missing,date,correction){
  let prior,done;
  for(const stage of ['create','resume','verify']){
    const tag=batchId+'-'+stage;
    await session(tag,data,async({page,button,field,approve,image,code})=>{
      const ws=page.locator('.kw-batches');
      await field('工程编号').fill(pid);
      if(stage==='create'&&batchId==='winter'){
        await button('新建工程').click();
        for(const [key,v] of [['商标文字','北岸'],['展位号','X21'],['原始标题','新品'],['原始日期','06.01'],
          ['人工意见一 · 标题','标题改为展览'],['人工意见二 · 日期','改为 06.02'],['本机使用许可依据','合成素材离线测试']])await field(key).fill(v);

        const png=await image('#2178aa');
        await page.locator('input[type=file]').setInputFiles({name:'main.png',mimeType:'image/png',buffer:png});
        await page.locator('[name=licensed]').check();
        await button('核对首稿').click();

        await approve();
        writeFileSync(join(root,'icon.png'),await image('#ad4310'));
        writeFileSync(join(root,'qr-placeholder.png'),await image('#161618'));
        for(const [i,name] of photos.entries()){
          writeFileSync(join(root,name),await image('rgb('+(10+i*10)+',120,170)'));
        }

      }else await button('读取快照').click();
      await button('治理中心（外发/批次/错题）').click();
      await page.getByRole('tab',{name:'品牌与批次'}).click();
      await field('批次编号').fill(batchId);
      const request=async (op,fn)=>{
        const pending=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().postDataJSON()?.batch?.op?.type===op,{timeout:90000});
        await fn();
        const res=await pending;
        const data=await res.json();
        if(!data.ok){proof.denials.push([tag,op,data.error.code]);console.log(op,data.error.code)}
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
        proof.counts.push([tag,n]);console.log(tag,n);
        writeFileSync(join(root,tag+n+'.json'),JSON.stringify(m,null,2));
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
        await ws.locator('input[accept="image/png"]').setInputFiles(inputs.map(f=>join(root,f)));
        await ws.getByRole('combobox').selectOption({label:'icon.png'});
        const rows=Array.from({length:20},(_,i)=>['A'+i,'产品'+i,'M'+i,date,i===missing?'':i+'mm',photos[i],'qr-placeholder.png'].join('\t'));
        const tsv=(await field('产品表内容').inputValue())+rows.join('\n');
        writeFileSync(join(root,batchId+'.tsv'),tsv);
        await ws.locator('input[accept=".tsv,.txt"]').setInputFiles(join(root,batchId+'.tsv'));
        const preview=()=>result(request('review',()=>button('预览三张样稿').click()));
        await preview();
        await ws.locator('.batch-samples img').first().waitFor();
        assert.equal(await ws.locator('.batch-samples img').evaluateAll(async imgs=>{
          await Promise.all(imgs.map(i=>i.decode()));return imgs.length
        }),3);

        assert.equal((await submit(true)).error.code,'DENIED');
        await preview();
        prior=await result(submit());
        counts(prior,6);
        await inspect(page,prior,batchId,missing,date,correction);
        await field('产品表内容').fill(tsv.replace('产品0','错改'));
        assert.equal((await request('review',()=>button('预览三张样稿').click())).error.code,'ID_REUSE');
      }else{
        const m=await result(request('reopen',()=>button('重开批次').click()));
        assert.deepEqual(m,prior);
        counts(m,stage==='resume'?6:60);
        await inspect(page,m,batchId,missing,date,correction);
        if(stage==='resume'){
          done=await resume();
          counts(done,57);
          assert.equal(done.items.filter(i=>i.state==='MISSING_PARAMETER'&&i.line===missing+2&&!i.output).length,3);
          await inspect(page,done,batchId,missing,date,correction);
          await field(`第 ${missing+2} 行 · A${missing} 参数`).fill(correction);
          prior=await resume();counts(prior,60);
          assert.deepEqual(prior.items.filter(i=>i.line!==missing+2),done.items.filter(i=>i.line!==missing+2));
          assert.equal(prior.items.filter(i=>i.retries===1&&i.line===missing+2).length,3);
          await inspect(page,prior,batchId,missing,date,correction);
        }else{
          const item=m.items.find(i=>i.line===missing+2);
          await result(request('read',()=>ws.locator('button[title="'+item.output.sha256+'"]').click()));
          const download=page.waitForEvent('download');
          await ws.getByText('保存 SVG').click();
          const file=join(root,batchId+'.svg');await (await download).saveAs(file);
          assert.equal(sha(readFileSync(file)),item.output.sha256);
          await page.screenshot({path:join(root,batchId+'.png')});
          // Re-approve the completed plan through the normal preview and execute buttons.
          await ws.getByRole('checkbox').check();
          const rows=m.plan.rows.map(r=>[r.sku,r.name,r.model,r.date,r.parameter,r.photoId,r.qrId].join('\t'));
          const table=field('产品表内容');
          await table.fill(await table.inputValue()+rows.join('\n'));
          await result(request('review',()=>button('预览三张样稿').click()));
          const priorJobs=ledger().records;
          const replay=await result(submit());
          assert.deepEqual(replay,m);
          assert.deepEqual(ledger().records,priorJobs);
          await inspect(page,replay,batchId,missing,date,correction);
          proof.replays.push({batchId,unchanged:replay.items.length});
          await ws.getByText('修改工程品牌与撤回').click();
          assert.equal((await request('brandReview',()=>button('预览首次绑定').click())).error.code,'NEED_EVIDENCE');
        }
      }
    });
    if(stage==='create'){
      const moved=join(root,batchId+'-moved');
      renameSync(data,moved);data=moved;
    }
  }
  return prior;
}
export async function batch(){
  try{
    const first=await round('winter',4,'06.01','47mm');
    await round('spring',13,'07.03','89mm');
    assert.equal(seen.size,120);
    assert.equal(ledger().records.length,120);
    assert.equal(new Set([...seen.values()].map(v=>v.item.output.id)).size,120);
    assert.equal(new Set([...seen.values()].map(v=>v.item.output.sha256)).size,120);
    const path=asset(first.items[0].output.sha256),original=readFileSync(path);
    const retry=async bad=>session(bad?'corrupt':'restored',data,async({page,field,button})=>{
      await field('工程编号').fill(pid);await button('读取快照').click();
      await button('治理中心（外发/批次/错题）').click();
      await page.getByRole('tab',{name:'品牌与批次'}).click();
      await field('批次编号').fill('winter');
      const pending=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().postDataJSON()?.batch?.op?.type==='reopen');
      await button('重开批次').click();
      const r=await (await pending).json();
      if(bad){
        proof.denials.push(['corrupt','reopen',r.error?.code]);
        assert.ok(['ASSET_MISMATCH','RECHECK_REQUIRED'].includes(r.error?.code));
      }else assert.deepEqual(r.data,first);
    });
    const prior=ledger();
    try{writeFileSync(path,'bad');await retry(true)}
    finally{writeFileSync(path,original)}
    await retry(false);
    assert.deepEqual(ledger(),prior);
    for(const {item} of seen.values())assert.equal(sha(readFileSync(asset(item.output.sha256))),item.output.sha256);
    proof.verifiedAfterRestore=seen.size;
  }finally{save('batch.json',proof)}
}
