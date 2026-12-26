// The STANDARD scenario creates r3, moves its store, and checks four download receipts.
import '../STANDARD/channels.mjs';
import {root,run,field,rev,deliver,layer} from '../STANDARD/host.mjs';
import {cpSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

cpSync(join(root,'moved'),join(root,'start-r3'),{recursive:true,errorOnExist:true,force:false});
const boards=['wide','square','story'];
await run(async(page,button,approve)=>{
  page.setDefaultTimeout(15000);
  await button('读取标准工程').click();
  await rev(page,3);
  let n=3;
  for(const [i,id] of boards.entries()){
    await field(page,'画板').selectOption({index:i});
    await layer(page,id+'-title').click();
    await page.getByText('高级排版与效果',{exact:true}).click();
    await page.locator('.kw-typography textarea').fill('春季\n新品');
    await button('提交提案').click();await approve();await rev(page,++n);
    const [y,h]=[[1,62],[19,27],[5,55]][i];
    const png=await page.evaluate(([i,h])=>{
      const canvas=document.createElement('canvas');
      canvas.width=64;canvas.height=h;
      const g=canvas.getContext('2d');
      g.fillStyle=['#205273','#176861','#984820'][i];g.fillRect(0,0,64,64);
      g.strokeStyle='#fff';g.lineWidth=4;
      for(const r of [.16,.39]){g.beginPath();g.arc(32,h/2,h*r,0,2*Math.PI);g.stroke()}
      return canvas.toDataURL().split(',')[1];
    },[i,h]);
    const path=join(root,id+'.png');
    writeFileSync(path,Buffer.from(png,'base64'));
    await layer(page,id+'-image').click();
    await page.getByText('限定区域重绘 · 本机 PNG',{exact:true}).click();
    await page.getByLabel('我获准在此图片').check();
    const panel=page.locator('.gs-redraw');
    for(const [j,v] of [0,y,64,h,0].entries())await panel.locator('input[type=number]').nth(j).fill(String(v));
    await button('裁切授权区域').click();
    await panel.locator('input[type=file]').setInputFiles(path);
    await panel.locator('input[type=checkbox]').check();
    await button('合成预览').click();
    await button('交给工程审阅').click();await approve();await rev(page,++n);
  }
  assert.equal(n,9);
  await deliver(page,button,'zip');
});
await run(async(page,button,approve)=>{
  page.setDefaultTimeout(15000);
  await button('读取标准工程').click();await rev(page,9);
  for(const i of boards.keys()){
    await field(page,'画板').selectOption({index:i});
    await layer(page,boards[i]+'-title').click();
    const panel=page.locator('.kw-typography');
    if(!await panel.isVisible())await page.getByText('高级排版与效果',{exact:true}).click();
    await panel.getByLabel('导出预检').selectOption('png');
    const pending=page.waitForEvent('download');
    await button('请求导出副本').click();
    const file=await pending;
    await file.saveAs(join(root,file.suggestedFilename()));
  }
  await page.locator('.channel-tools > summary').click();
  for(const name of ['静态海报 PNG','离线动态 HTML','网页首屏','大屏循环']){
    const pending=page.waitForEvent('download');
    await button(name).click();await approve();
    const file=await pending;
    assert.match(file.suggestedFilename(),/-r9-/);
    await file.saveAs(join(root,file.suggestedFilename()));
  }
});
