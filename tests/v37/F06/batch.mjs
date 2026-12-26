import {root,session,sha,save} from '../E08/host.mjs';
import {cpSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const [poster,standard]=process.argv.slice(2);
const data=join(root,'data');
cpSync(join(poster,'transferred'),data,{recursive:true});
let before;
for(const stage of ['create','resume']){
  await session(stage,data,async({page,field,button,code})=>{
    await field('工程编号').fill('c08-lamp');await button('读取快照').click();
    await button('治理中心（外发/批次/错题）').click();
    await page.getByRole('tab',{name:'品牌与批次'}).click();
    const ws=page.locator('.kw-batches');
    await field('批次编号').fill('ring-01');
    const request=async(type,name)=>{
      const response=page.waitForResponse(r=>r.url().endsWith('/commands')&&
        r.request().postDataJSON()?.batch?.op?.type===type);
      await button(name).click();
      const result=await (await response).json();
      assert.ok(result.ok,JSON.stringify(result.error));
      return result.data;
    };
    const submit=async()=>{
      await field('批次终端核准码').fill(await code(ws.locator('.batch-review code')));
      return request('execute','核准并执行');
    };
    if(stage==='create'){
      await field('品牌编号').fill('ring');
      await field('本次最多生成').fill('12');
      await ws.getByRole('checkbox').check();
      await field('本机许可依据').fill('F06 本地合成练习');
      await field('许可截止日（UTC）').fill(new Date(Date.now()+86400000*30).toISOString().slice(0,10));
      await ws.locator('input[accept="image/png"]').setInputFiles(
        ['source','wide','square','story'].map(n=>join(standard,n+'.png')));
      await ws.getByRole('combobox').selectOption({label:'square.png'});
      await ws.locator('input[accept=".tsv,.txt"]').setInputFiles('docs/v37/handbook/练习.tsv');
      await request('review','预览三张样稿');
      assert.equal(await ws.locator('.batch-samples img').count(),3);
      before=await submit();
      assert.equal(before.items.filter(i=>i.state==='DONE').length,9);
      assert.equal(before.items.filter(i=>i.state==='MISSING_PARAMETER').length,3);
      save('before.json',before);
    }else{
      assert.deepEqual(await request('reopen','重开批次'),before);
      await field('第 5 行 · A4 参数').fill('47mm');
      await request('review','补齐并续跑');
      const after=await submit();
      assert.equal(after.items.length,12);
      assert.ok(after.items.every(i=>i.state==='DONE'));
      assert.deepEqual(after.items.filter(i=>i.line!==5),before.items.filter(i=>i.line!==5));
      assert.equal(new Set(after.items.map(i=>i.output.id)).size,12);
      save('after.json',after);
      const item=after.items.find(i=>i.line===5);
      await ws.locator('button[title="'+item.output.sha256+'"]').click();
      const pending=page.waitForEvent('download');
      await ws.getByText('保存 SVG').click();
      const path=join(root,'A4.svg');
      await (await pending).saveAs(path);
      assert.equal(sha(readFileSync(path)),item.output.sha256);
      assert.match(readFileSync(path,'utf8'),/47mm/);
      console.log('PASS 9 preserved + 3 resumed');
    }
  });
}
