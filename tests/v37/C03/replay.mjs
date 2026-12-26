import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {v37} from '../../../packages/core-contracts/src/index.ts';
import {layoutText,reopenText,textRef} from '../../../packages/graphic-engine/src/text.ts';
import {samples,initial,title} from './samples.mjs';

const out=mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR,'C03-'));
process.env.TEMP=process.env.TMP=out;
console.log(out);
const require=createRequire(resolve('apps/workbench/package.json'));
const {build}=await import(pathToFileURL(require.resolve('vite/package.json').replace('package.json','dist/node/index.js')));
await build({configFile:false,cacheDir:join(out,'cache'),define:{'process.env.NODE_ENV':'"production"'},
  resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
  build:{outDir:out,lib:{entry:resolve('tests/v37/C03/mount.tsx'),formats:['iife'],name:'Replay',fileName:()=> 'app.js',cssFileName:'app'}}});
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {docs:{Project:project},scope}=read('tests/v37/R01/cases.json');
const eu=read('apps/workbench/templates/v34/v34-defined-aurora/contract.json');
const fonts=samples.map(s=>s.font);
const data=layoutText(initial,fonts[0]);
project.unresolved=['event.date'];
Object.assign(project.boards[0],{width:792,height:553});
Object.assign(project.layers[0],{matrix:[1,0,0,1,0,0]});
Object.assign(project.layers[1],{kind:'text',matrix:[1,0,0,1,48,48],assetIds:[],payloadRef:textRef(data)});
const doc={project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:project.layers[1].euId}]};
const path=join(out,'saved.json');
function verify(snapshot) {
  const {doc,payloads}=snapshot;
  v37.decode('GraphicProject',JSON.stringify(doc),{...scope,eu,revision:doc.project.identity.revision,
    authorize:(purpose,id)=>scope.grants[purpose]?.includes(id) ?? false});
  const ref=doc.project.layers[1].payloadRef;
  return reopenText(new Map(payloads).get(ref),ref,fonts);
}
writeFileSync(path,JSON.stringify({doc,payloads:[[textRef(data),data]]}));
verify(read(path));
const calls=[],errors=[],events=[],files=samples.map(({hash,label,license},i)=>({hash,label,license,url:'https://c03.invalid/'+i}));
let deny=false;
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  async function open(resources=files) {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url==='https://c03.invalid/') return route.fulfill({contentType:'text/html',
        body:'<!DOCTYPE html><meta charset="UTF-8"><style>body{margin:0}</style><div id="root"></div>'});
      const i=files.findIndex(f=>f.url===url);
      if(i>=0) return route.fulfill({contentType:'font/ttf',body:samples[i].bytes});
      errors.push(url);
      return route.abort();
    });
    await page.exposeFunction('persist',({base,candidate,operation})=>{
      const snapshot=read(path);
      assert.deepEqual(base,snapshot.doc);
      calls.push({type:operation.type,base:base.project.identity.revision,deny});
      if(deny) throw Error('DENIED');
      const payloads=new Map(snapshot.payloads);
      if(operation.type==='text') payloads.set(textRef(operation.payload),operation.payload);
      candidate.project.identity.revision++;
      const next={doc:candidate,payloads:[...payloads]};
      verify(next);
      writeFileSync(path,JSON.stringify(next));
      return next;
    });
    await page.goto('https://c03.invalid/');
    await page.addStyleTag({path:join(out,'app.css')});
    await page.addScriptTag({path:join(out,'app.js')});
    await page.evaluate(args=>window.mount(...args),[read(path),resources]);
    if (resources!==files) return page;
    await page.locator('[data-row="leaf"]').click();
    await page.getByLabel('文字内容').waitFor();
    return page;
  }
  let page=await open();
  const input=()=>page.getByLabel('文字内容');
  const button=name=>page.getByRole('button',{name,exact:true});
  const rev=async n=>page.getByText('修订 '+n,{exact:false}).waitFor();
  const capture=async name=>{
    await page.getByTestId('kw37-board').click({position:{x:8,y:8}});
    await input().waitFor({state:'detached'});
    await page.locator('[data-text-font]').screenshot({path:join(out,name+'.png')});
    await page.locator('[data-row="leaf"]').click();
    await input().waitFor();
  };
  await capture('before');
  await input().focus();
  await page.keyboard.press('Control+End');
  await input().evaluate(el=>{
    window.events=[];
    for(const type of ['compositionstart','compositionupdate','compositionend','input'])
      el.addEventListener(type,e=>window.events.push([type,e.data,e.isTrusted]));
  });
  const cdp=await page.context().newCDPSession(page);
  for(const text of ['z','zhong','中']) {
    await cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
    assert.ok(await button('保存文字').isDisabled());
    assert.equal(await page.locator('[data-text-font]').getAttribute('aria-label'),initial.text);
  }
  await cdp.send('Input.insertText',{text:'中文'});
  events.push(...await page.evaluate(()=>window.events));
  assert.deepEqual(events[0],['compositionstart','',true]);
  assert.deepEqual(events.at(-1).slice(0,2),['compositionend','中文']);
  assert.deepEqual(events.filter(([t,,trusted])=>t==='input' && trusted).map(e=>e[1]),['z','zhong','中','中文']);
  assert.equal(await input().inputValue(),initial.text+'中文');
  assert.equal(await page.locator('[data-text-font]').getAttribute('aria-label'),initial.text+'中文');
  await page.keyboard.press('Control+z');
  assert.equal(await input().inputValue(),initial.text);
  assert.equal(calls.length,0);
  await input().fill(title);
  await page.locator('[data-row="group"]').click();
  await input().waitFor({state:'detached'});
  await page.locator('[data-row="leaf"]').click();
  assert.equal(await input().inputValue(),title);
  await page.getByLabel('字体',{exact:true}).selectOption(samples[1].hash);
  await page.getByRole('alert').filter({hasText:'缺字'}).waitFor();
  assert.match(await page.getByRole('alert').innerText(),/leaf[\s\S]+黑体/);
  await page.screenshot({path:join(out,'missing.png')});
  await button('撤销文字').click();
  await page.getByLabel('框高').fill('40');
  await page.getByRole('alert').filter({hasText:'裁切'}).waitFor();
  await button('撤销文字').click();
  await page.getByLabel('字距').fill('2');
  deny=true;
  await button('保存文字').click();
  await page.getByText('DENIED',{exact:false}).waitFor();
  assert.equal(verify(read(path)).source.text,initial.text);
  assert.equal(await input().inputValue(),title);
  deny=false;
  await button('保存文字').click();
  await rev(8);
  assert.equal(verify(read(path)).source.text,title);
  await button('撤销').click();
  await rev(9);
  assert.equal(verify(read(path)).source.text,initial.text);
  await capture('undo');
  await input().fill(title);
  await page.getByLabel('字距').fill('2');
  await button('保存文字').click();
  await rev(10);
  await capture('saved');
  const saved=verify(read(path));
  assert.equal(saved.source.tracking,2);
  writeFileSync(join(out,'layout.json'),JSON.stringify(saved,null,2));
  await page.close();
  page=await open();
  assert.equal(await input().inputValue(),title);
  assert.deepEqual(await page.locator('[data-line]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.line)),saved.lines.map(l=>l.start));
  await capture('reopen');
  await page.screenshot({path:join(out,'studio.png')});
  for (const alpha of [false,true]) {
    const png=await page.evaluate(a=>window.canvas(a),alpha);
    writeFileSync(join(out,alpha?'alpha.png':'canvas.png'),Buffer.from(png.split(',')[1],'base64'));
  }
  await input().focus();
  await page.keyboard.press('Control+a');
  const reopened=await page.context().newCDPSession(page);
  await reopened.send('Input.imeSetComposition',{text:'chong',selectionStart:5,selectionEnd:5});
  await reopened.send('Input.insertText',{text:'重开后改字'});
  await button('保存文字').click();
  await rev(11);
  assert.equal(verify(read(path)).source.text,'重开后改字');
  const widths=[360,390,1024,1440,1920];
  for(const width of widths) {
    await page.setViewportSize({width,height:900});
    if(width===360 || width===1024) await button('属性').click();
    assert.ok(await input().isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.close();
  page=await open(files.slice(1));
  await page.getByRole('alert').filter({hasText:'leaf · 缺少已授权字体'}).waitFor();
  assert.equal(await page.locator('[data-text-font]').count(),0);
  assert.deepEqual(calls.map(c=>c.type),['text','text','undo','text','text']);
  assert.deepEqual(errors,[]);
  const pixels=JSON.parse(execFileSync('python',['tests/v37/C03/compare.py',out,samples[0].path],{encoding:'utf8'}));
  const report={browser:browser.version(),events,calls,widths,fonts:fonts.map(f=>f.pin),
    lines:saved.lines.map(l=>[l.start,l.end,l.baseline,l.width]),issues:saved.issues,pixels};
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  console.log(report);
} finally {await browser.close()}
