import {session,sha,root,save} from './host.mjs';
import {join} from 'node:path';
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">'+
  Array.from({length:199},(_,i)=>`<rect x="${20+i%16*78}" y="${20+Math.floor(i/16)*53}" width="58" height="34" fill="${i?'#20735d':'#165896'}"/>`).join('')+'</svg>';
const id='svg.'+sha(svg).slice(0,16);
writeFileSync(join(root,'layers.svg'),svg);
function stats(values){
  const a=[...values].sort((a,b)=>a-b),n=a.length;
  return {n,median:(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2,p95:a[Math.ceil(.95*n)-1],max:a[n-1]};
}
export async function perf(){
  await session('standard',join(root,'standard'),async({page,button,field,image,approve,requests})=>{
    await field('工程编号').fill('e08-art');
    const open=async()=>{
      await button('标准图形工程').click();
      await page.locator('.standard input[accept=".ttf"]').setInputFiles(join(process.env.WINDIR,'Fonts','simhei.ttf'));
      await page.locator('.standard input[type=checkbox]').check();
    };
    const rev=n=>page.locator('.standard-open header strong').filter({hasText:'修订 '+n}).waitFor();
    const board=page.getByTestId('kw37-board');
    const select=async()=>{
      await field('画板').selectOption(id);
      await board.locator('[data-layer]').nth(199).waitFor();
      assert.equal(await board.locator('[data-layer]').count(),200);
      await board.scrollIntoViewIfNeeded();
    };
    const layers=()=>board.locator('[data-layer]').evaluateAll(els=>els.map(e=>[e.dataset.layer,e.getAttribute('transform')]));
    await open();
    await page.locator('[name=image]').setInputFiles({name:'main.png',mimeType:'image/png',buffer:await image('#2178aa')});
    await field('授权依据').fill('本机测试自制色块与本机字体');
    await field('标题').fill('图层');
    await button('预览新稿').click();await approve();await rev(1);
    await page.getByText('导入分层 SVG',{exact:true}).click();
    await page.locator('.standard input[multiple]').setInputFiles(join(root,'layers.svg'));
    await approve();
    await button('提交导入提案').click();await approve();await rev(2);
    await select();
    const before=await layers();
    await page.locator('[data-row="'+id+'.1"]').first().click();
    await board.scrollIntoViewIfNeeded();
    const [x,y,w,h]=await board.evaluate(el=>{
      const m=el.getScreenCTM(),p=new DOMPoint(40,36).matrixTransform(m);
      return [p.x,p.y,m.a,m.d];
    });
    console.log('drag',x,y,w,h);
    await page.mouse.move(x,y);await page.mouse.down();
    const n=requests.length;
    await board.evaluate(el=>{
      const target=el.querySelectorAll('[data-layer]')[1];
      window.times=[];window.changes=[];
      let last=target.getAttribute('transform');
      function tick(t){
        window.times.push(t);
        const next=target.getAttribute('transform');
        if(next!==last){window.changes.push(t);last=next}
        window.frame=requestAnimationFrame(tick);
      }
      window.frame=requestAnimationFrame(tick);
    });
    let moves=0;
    const start=performance.now();
    while(performance.now()-start<30000){
      const t=(performance.now()-start)/1000;
      await page.mouse.move(x+w*(400+270*Math.sin(t*3)),y+h*(240+180*Math.cos(t*4)));
      moves++;
    }
    const durationMs=performance.now()-start;
    const {frames,changes}=await page.evaluate(()=>{
      cancelAnimationFrame(window.frame);
      const delta=a=>a.slice(1).map((t,i)=>+(t-a[i]).toFixed(3));
      return {frames:delta(window.times),changes:delta(window.changes)};
    });
    const report={id,moves,durationMs,frames,changes,frame:stats(frames),transform:stats(changes),reopenMs:[],exports:[]};
    console.log(report.frame,report.transform);
    save('perf.json',report);
    assert.ok(changes.length>100);
    assert.equal(requests.slice(n).filter(r=>r[2]==='approve').length,0);
    await page.mouse.up();await approve();await rev(3);
    assert.equal(requests.slice(n).filter(r=>r[2]==='approve').length,1);
    const after=await layers();
    assert.deepEqual(after.filter((v,i)=>v[1]!==before[i][1]).map(v=>v[0]),[id+'.1']);
    await page.screenshot({path:join(root,'drag.png')});
    for(let i=0;i<11;i++){
      await button('返回').click();
      await button('确认离开').click();
      await open();
      const t=performance.now();
      await button('读取标准工程').click();await rev(3);await select();
      const elapsed=+(performance.now()-t).toFixed(2);
      assert.deepEqual(await layers(),after);
      if(i)report.reopenMs.push(elapsed);else report.warmupMs=elapsed;
    }
    report.reopen=stats(report.reopenMs);
    console.log(report.reopen);
    save('perf.json',report);
    for(let i=0;i<2;i++){
      const pending=page.waitForEvent('download');
      await button('导出 SVG').click();
      const file=join(root,'repeat'+i+'.svg');
      await (await pending).saveAs(file);
      const bytes=readFileSync(file);
      const dims=await page.evaluate(async b=>{
        const img=new Image();img.src='data:image/svg+xml;base64,'+b;await img.decode();
        return [img.naturalWidth,img.naturalHeight];
      },bytes.toString('base64'));
      report.exports.push({bytes:bytes.length,sha:sha(bytes),dims});
      save('perf.json',report);
      assert.deepEqual(dims,[1280,720]);
    }
    assert.deepEqual(report.exports[0],report.exports[1]);
    assert.equal(requests.filter(r=>r[2]==='download').length,2);
  });
}
