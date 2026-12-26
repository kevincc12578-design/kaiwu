import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {root,run,field,rev,png,deliver,move} from './host.mjs';

const tools=page=>page.locator('.channel-tools > summary');
await run(async(page,button,approve)=>{
  page.setDefaultTimeout(15000);
  await page.route('**/commands',async route=>{
    const req=route.request().postDataJSON()?.standard;
    if(req?.type!=='preview'||!req.input.draft)return route.fallback();
    const response=await route.fetch();
    const result=await response.json();
    await route.fulfill({response});
    for(const [key,v] of Object.entries(result.data?.payloads??{}))
      assert.deepEqual(v,req.input.draft.payloads[key],'Preview changed the payload '+key);
  });
  await page.locator('[name=image]').setInputFiles(png);
  await field(page,'授权依据').fill('本机测试自制图与本机授权黑体');
  await field(page,'标题').fill('春季新品');
  await button('预览新稿').click();await approve();await rev(page,1);
  await tools(page).click();
  await field(page,'品牌文字').fill('砺川工业');
  await field(page,'人工日期').fill('2027.03.18');
  await page.getByRole('button',{name:/工业新品/}).click();await approve();await rev(page,2);
  await tools(page).click();
  await field(page,'人工日期').fill('2027.03.25');
  await button('同步日期到七版').click();await approve();await rev(page,3);
  await deliver(page,button,'zip');
});
move();
await run(async(page,button,approve)=>{
  page.setDefaultTimeout(15000);
  await button('读取标准工程').click();await rev(page,3);
  await tools(page).click();
  let receipt;
  page.on('response',async r=>{
    if (r.url().endsWith('/commands') && r.ok() && r.request().postDataJSON()?.standard?.type==='approve')
      receipt=(await r.json()).data;
  });
  for(const name of ['静态海报 PNG','离线动态 HTML','网页首屏','大屏循环']){
    receipt=undefined;
    const pending=page.waitForEvent('download');
    await button(name).click();await approve();
    const out=await pending;
    const file=join(root,out.suggestedFilename());
    await out.saveAs(file);
    const hash=createHash('sha256').update(readFileSync(file)).digest('hex');
    assert.equal(receipt?.outputHash,hash);
    assert.ok(receipt.localOnly && receipt.build.records>=42);
    console.log(out.suggestedFilename(),hash,receipt.build);
  }
  await page.screenshot({path:join(root,'channels.png')});
});
console.log('PASS real workbench, authorized four formats, reopen after directory change');
