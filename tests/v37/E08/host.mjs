import {chromium} from 'playwright-core';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {join,resolve} from 'node:path';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cpus,totalmem,release} from 'node:os';
import assert from 'node:assert/strict';

const base=resolve(process.env.E08_ROOT);
assert.equal(resolve(process.env.TEMP),join(base,'tmp'));
const exe=resolve(process.env.KAIWU_STUDIO_BIN ?? 'cpp/bin/kaiwu.exe');
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const root=mkdtempSync(join(process.env.TEMP,'E08-'));
console.log(root);
export const save=(file,data)=>writeFileSync(join(root,file),JSON.stringify(data,null,2));
const sessions=[];
const machine={cpu:cpus()[0].model,threads:cpus().length,ram:totalmem(),windows:release(),node:process.version,
  head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cli:sha(readFileSync(exe)),
  index:sha(readFileSync('apps/workbench/dist/index.html')),viewport:{width:1440,height:900}};

export async function session(stage,data,check){
  const env={...process.env,KAIWU_REPO_ROOT:process.cwd(),KAIWU_DATA_DIR:data,
    KAIWU_TRUST_ROOT_DIR:join(root,'trust'),KAIWU_TEMPLATES_ROOT:resolve('apps/workbench/templates/v34'),
    KAIWU_CONTROL_PORT:'0',KAIWU_PREVIEW_PORT:'0',KAIWU_DAEMON_PORT:'0'};
  const cli=spawn(exe,['workbench','--control-port','0','--preview-port','0'],
    {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  let logs='',browser,page;
  const requests=[],errors=[],external=[];
  const record={stage,pid:cli.pid,requests,errors,external};
  sessions.push(record);
  try{
    const origin=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('startup')),20000);
      cli.stdout.on('data',v=>{
        logs+=v;
        const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(logs);
        if(url){clearTimeout(timer);resolve(url[1])}
      });
      cli.once('exit',()=>{clearTimeout(timer);reject(Error('exit'))});
    });
    record.origin=origin;
    browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    machine.browser=browser.version();
    page=await browser.newPage({viewport:machine.viewport,serviceWorkers:'block'});
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      if(['data:','blob:'].includes(u.protocol))return r.continue();
      if(u.origin!==origin){
        if(u.hostname!=='127.0.0.1')external.push(u.hostname);
        return r.abort();
      }
      const body=u.pathname.endsWith('/commands')?req.postDataJSON():null;
      requests.push([req.method(),u.pathname,body?.batch?.op?.type??body?.standard?.type??'']);
      return r.continue();
    });
    const field=name=>page.getByLabel(name,{exact:true});
    const button=name=>page.getByRole('button',{name,exact:true});
    const code=async locator=>{
      const hash=await locator.innerText();
      return [...logs.matchAll(new RegExp('digest='+hash+' code=([0-9a-f]+)','g'))].at(-1)[1];
    };
    const approve=async()=>{
      const dialog=page.getByRole('dialog',{name:'人工核准'});
      await dialog.getByLabel('终端核准码').fill(await code(dialog.locator('code')));
      await button('确认写入').click();
      await dialog.waitFor({state:'detached'});
    };
    const image=async color=>Buffer.from(await page.evaluate(color=>{
      const c=document.createElement('canvas');c.width=c.height=96;
      const g=c.getContext('2d');g.fillStyle=color;g.fillRect(8,8,80,80);return c.toDataURL().split(',')[1]
    },color),'base64');
    await page.goto(origin);
    await button('创作工程').click();
    await check({page,field,button,code,approve,image,requests});
    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
  }catch(e){
    record.failure=e.message;
    if(page&&!page.isClosed()){
      console.log((await page.locator('[role=alert]').allTextContents()).join(' ').slice(0,500));
      await page.screenshot({path:join(root,stage+'-error.png')}).catch(()=>{});
    }
    throw e;
  }finally{
    await browser?.close();
    if(cli.exitCode===null){const closed=once(cli,'exit');cli.kill();await closed}
    save('sessions.json',{machine,sessions});
  }
}
