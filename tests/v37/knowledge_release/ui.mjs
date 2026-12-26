// The actual CLI + built workbench. No mocked HTTP, imported sessions or signed user data.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const root = process.env.K12, stage = process.argv[2], project = 'kbwire-poster';
const read = name => JSON.parse(readFileSync(join(root,name+'.json')));
const save = (name,v) => writeFileSync(join(root,name+'.json'),JSON.stringify(v,null,2)+'\n');
const shot = (locator,name) => locator.screenshot({path:join(root,name+'.png')});
const anchor = 'TEXT_ANCHOR_ON_BOARD', field = 'UNCONFIRMED_FIELD';

async function visit(data, task) {
  const name = stage+'-'+data;
  const env = {...process.env, KAIWU_REPO_ROOT:process.cwd(),
    KAIWU_DATA_DIR:join(root,data), KAIWU_TRUST_ROOT_DIR:join(root,'trust-'+data),
    KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34')};
  const cli = spawn(process.env.KAIWU_STUDIO_BIN || join(process.cwd(),'cpp','bin','kaiwu.exe'),
    ['workbench','--control-port','0','--preview-port','0'],
    {env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  let browser, page, stdout = '';
  const errors=[], jobs=[], trace=[], external=[];
  try {
    const origin = await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('startup')),20000);
      cli.stdout.on('data',c=>{
        stdout+=c;
        const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
        if(url){clearTimeout(timeout);resolve(url[1]);}
      });
      cli.once('exit',()=>{clearTimeout(timeout);reject(Error('cli exited'));});
    });
    browser = await chromium.launch({channel:'chrome',args:['--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    page = await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:1100},
      recordVideo:{dir:root,size:{width:1440,height:1100}}});
    page.setDefaultTimeout(18000);
    await page.route('**/*',r=>{
      const req=r.request(), u=new URL(req.url());
      if (u.origin===origin) {
        if (u.pathname.endsWith('/commands') && req.method()==='POST') {
          const action=req.postDataJSON()?.action;
          if (['IMAGE_GENERATE','MEDIA_ANALYZE'].includes(action)) {
            jobs.push(action);return r.abort();
          }
        }
        return r.continue();
      }
      if (['blob:','data:'].includes(u.protocol)) return r.continue();
      if (u.hostname!=='127.0.0.1') external.push(u.hostname);
      return r.abort();
    });
    page.on('pageerror',e=>errors.push(e.message));
    const btn = name=>page.getByRole('button',{name,exact:true});
    const label = name=>page.getByLabel(name,{exact:true});
    async function click(button,key='knowledge') {
      const [res]=await Promise.all([
        page.waitForResponse(r=>r.url().endsWith('/commands') && r.request().postDataJSON()?.[key]!==undefined),
        btn(button).click()
      ]);
      const response=await res.json();
      const {data,error}=response;
      trace.push({button,status:res.status(),error:error?.code,
        data:key==='inspectIncident'?{eventId:data?.eventId,pin:data?.doc?.project?.pinHash,
          origin:data?.origin,title:data?.title,current:data?.current}:data});
      return response;
    }
    async function approve(){
      const dialog=page.getByRole('dialog',{name:'人工核准'});
      const hash=await dialog.locator('code').innerText();
      const code=[...stdout.matchAll(new RegExp('digest='+hash+' code=([0-9a-f]+)','g'))].at(-1)[1];
      await dialog.getByLabel('终端核准码').fill(code);
      await btn('确认写入').click();
      await dialog.waitFor({state:'detached'});
    }
    await page.goto(origin,{waitUntil:'domcontentloaded',timeout:30000});
    await btn('创作工程').click();
    await label('工程编号').fill(project);
    await btn('读取快照').click();
    await page.getByRole('tab',{name:/^错题本/}).click();
    if (data==='anchor') await label('单独检查文字锚点越界').check();
    await task({page,btn,label,click,approve});
    assert.deepEqual([jobs,external,errors],[[],[],[]]);
    console.log(name,'OK');
  } catch(e) {
    console.error(e.message);
    console.error((await page?.locator('body').innerText())?.slice(0,1100));
    throw e;
  } finally {
    save(name,{trace,jobs,errors,external});
    try {
      const video=page?.video();
      await page?.context().close();
      if(video) await video.saveAs(join(root,name+'.webm'));
    } finally {
      if(cli.exitCode===null){const done=once(cli,'exit');cli.kill();await done;}
      await browser?.close();
    }
  }
}

async function locate({page,btn,click,label},code){
  await btn('核验脱敏复现').waitFor();
  const fail=(await click('检查并定位','posterCheck')).data.candidate;
  assert.equal(fail.checkId,code===field?'confirmation.event.title':code);
  assert.equal(fail.verdict,'FAIL');
  await page.getByText('此修订的检查结果已登记。').waitFor();
  await label('同类知识与错题').fill(code);
  const hits=(await click('查找','queryKnowledge')).data.hits;
  assert.equal(hits.length,1);
  const [{citation}]=hits;
  assert.equal(citation.type,'INCIDENT');
  const old=(await click('查看引用','inspectIncident')).data;
  assert.equal(old.eventId,citation.eventId);
  assert.deepEqual(old.origin,fail);
  assert.equal(old.doc.project.identity.revision,1);
  if(code===anchor) assert.equal(old.doc.project.pinHash,read('old').pin);
  await page.getByText(/只读 · r1/).waitFor();
  await shot(page,code);
  await btn('收起原修订').click();
}

async function replay({page,btn,click},code){
  const fix=(await click('复现旧错并提交修复')).data;
  const green=(await click('运行正反例复测')).data;
  assert.equal(green.revision,2);
  assert.equal(green.state,'RESOLVED');
  assert.equal(green.positivePassed,true);
  assert.equal(fix.oldFailure,code);
  assert.equal(green.negativeFailure,code===anchor?'Left':code);
  assert.equal((await click('核验签核并结案')).error.code,'NEED_EVIDENCE');
  await page.getByText(/缺少独立签核/).waitFor();
  const old=(await click('打开原修订','inspectIncident')).data;
  assert.equal(old.origin.revision,1);
  assert.equal(old.origin.verdict,'FAIL');
  if(code===field) assert.deepEqual([old.title,old.current],['A','B']);
  else assert.equal(old.doc.project.pinHash,read('old').pin);
  await btn('收起原修订').click();
  await shot(page.locator('.kw-notebook article').filter({hasText:'服务端正反例复测'}),code+'-replay');
}

if(stage==='handoff'){
  await visit('anchor',async ui=>{
    await locate(ui,anchor);
    const sample=(await ui.click('核验脱敏复现')).data.sample;
    assert.equal(sample.anchorPx[0],-1);
    const card=(await ui.click('影子试跑 · 前提')).data.candidate;
    assert.deepEqual(card.differences.map(d=>d.after),['PASS','FAIL','EXEMPT']);
    assert.equal(card.withdrawn,false);
    await ui.btn('查看候选').waitFor();
    await ui.click('查看候选');
    await ui.page.getByText(/项目内候选 · 未发布/).waitFor();
    await shot(ui.page.locator('.kw-notebook details').filter({hasText:'项目内候选'}),'candidate');
    await ui.page.locator('[data-row="event.title"]').click();
    const denial=ui.page.waitForResponse(r=>r.url().endsWith('/commands') && r.status()>=400);
    await ui.page.locator('[data-testid=kw37-board]').press('ArrowRight');
    const error=(await (await denial).json()).error.code;
    assert.equal(error,'LOCKED_TARGET');
    await ui.page.getByText(/仅允许在标题上方/).first().waitFor();
    await shot(ui.page,'locked');
    await ui.page.getByRole('tab',{name:/^内容/}).click();
    await ui.btn('还原标题锚点').click();
    await ui.approve();
    await ui.btn('还原标题锚点').waitFor({state:'detached'});
    save('title-move',{error,restored:true});
  });
  await visit('field',async ui=>{
    await locate(ui,field);
    assert.equal((await ui.click('核验脱敏复现')).error.code,'PRIVATE_ONLY');
    await ui.page.getByRole('tab',{name:/^内容/}).click();
    await ui.label('标题').fill('B');
    await ui.label('确认标题内容').check();
    await ui.btn('审阅并保存').click();
    await ui.approve();
    await ui.page.getByRole('tab',{name:/^错题本/}).click();
    await replay(ui,field);
  });
}
if(stage==='replay') await visit('anchor',async ui=>{
  await ui.btn('复现旧错并提交修复').waitFor();
  assert.equal((await ui.click('检查并定位','posterCheck')).data.candidate,null);
  await replay(ui,anchor);
  const card=(await ui.click('查看候选')).data.candidate;
  assert.equal(card.claimId,read('correction').claim);
  assert.equal(card.withdrawn,false);
  assert.equal((await ui.click('撤回候选')).data.candidate.withdrawn,true);
  await ui.btn('查看候选（已撤回）').waitFor();
});
if(stage==='reopen') await visit('field',async ui=>{
  await ui.page.getByText(/已结案/).waitFor();
  await ui.btn('检查并定位').click();
  await ui.btn('登记错题').click();
  await ui.label('根因').selectOption('KNOWLEDGE');
  await ui.click('提交归因');
  const cmd=await ui.click('关联 r3 复发并重开');
  assert.equal(cmd.data.state,'REOPENED');
  await ui.btn('回看早期失败 · r1').waitFor();
  await ui.page.reload({waitUntil:'domcontentloaded'});
  await ui.btn('创作工程').click();
  await ui.label('工程编号').fill(project);
  await ui.btn('读取快照').click();
  await ui.page.getByRole('tab',{name:/^错题本/}).click();
  const prior=(await ui.click('回看早期失败 · r1','inspectIncident')).data;
  assert.equal(prior.origin.revision,1);
  assert.equal(prior.origin.verdict,'FAIL');
  await ui.page.getByText(read('closure').issue+' · 复发重开',{exact:true}).waitFor();
  await ui.btn('收起原修订').click();
  await shot(ui.page.locator('.kw-notebook article').filter({hasText:'复发重开'}),'recurrence');
});

if(stage==='statistics') await visit('stats',async ({page,click})=>{
  const {data}=await click('知识效果统计');
  assert.deepEqual(data,read('metrics'));
  assert.equal(data.versions.length,1);
  const v=data.versions[0], {alpha,beta,gamma}=read('jobs');
  const {receipt:r}=read('impact'), w=v.withdrawal;
  assert.deepEqual([v.claim,v.version,w.epoch,w.binding],[r.claim,r.version,r.epoch,r.binding]);
  const count=(jobs,key)=>jobs.filter(j=>j[key].includes(r.epoch)).length;
  assert.deepEqual(alpha.map(j=>j.output.job).sort(),['delivered','export','second']);
  assert.equal(alpha.filter(j=>!j.delivered && j.recheck.includes(r.epoch)).length,2);
  assert.equal(alpha.filter(j=>j.delivered && j.advisory.includes(r.epoch)).length,1);
  assert.equal(beta.length,1);
  assert.equal(gamma.length,1);
  assert.deepEqual([beta[0].recheck,gamma[0].dependencies,gamma[0].hintHistory],[[],[],[]]);
  const jobs=[...alpha,...beta,...gamma];
  const impact=['recheck','advisory','hintHistory'].map(k=>count(jobs,k));
  assert.deepEqual(impact,[2,1,1]);
  assert.deepEqual(impact,[r.affectedPending,r.deliveredAdvisories,r.historicalHints]);
  assert.deepEqual(impact,[w.pending,w.delivered,w.hints]);

  const stats=page.locator('.kw-metrics');
  await stats.getByText(/已停用/).waitFor();
  assert.match(await stats.innerText(),/在途复核 2 · 交付提示 1 · 提示留档 1/);
  const rows=stats.locator('tbody tr');
  assert.equal(await rows.count(),5);
  const study=read('study'), paired=read('cohort');
  assert.deepEqual([study.baseline,study.candidate],[v.baseline,v.candidate]);
  for(const [col,arm] of ['baseline','candidate'].entries()){
    const tasks=paired.tasks.map(p=>p[arm]), clusters=paired.clusters.map(p=>p[arm]);
    const observed=clusters.filter(c=>Date.parse(c.through)-Date.parse(c.closed)>=30*86400000);
    const shown=tasks.filter(t=>t.presented);
    const checks=[
      [v.field[arm].recurrence,observed.filter(c=>c.firstReopen &&
        Date.parse(c.firstReopen)-Date.parse(c.closed)<=30*86400000).length,
        observed.length,clusters.length-observed.length],
      [v.field[arm].recall,tasks.filter(t=>t.rank>=1&&t.rank<=3).length,tasks.length,0],
      [v.field[arm].adoption,shown.filter(t=>t.adopted).length,shown.length,0],
    ];
    for(const key of ['real','synthetic']){
      const positives=study.rows.filter(row=>row.synthetic===(key==='synthetic')&&row.label==='ALLOW');
      checks.push([v.holdout[key][arm],positives.filter(row=>row[arm]==='FAIL').length,positives.length,0]);
    }
    for(const [i,[rate,n,d,missing]] of checks.entries()){
      const ready=d>0 && missing===0;
      assert.deepEqual(rate,{numerator:n,denominator:d,missing,status:ready?'MEASURED':'NEED_EVIDENCE'});
      const cell=rows.nth(i).locator('td').nth(col);
      assert.equal(await cell.locator('small').innerText(),n+' / '+d+(missing?' · 缺 '+missing:''));
      assert.ok((await cell.innerText()).startsWith(ready?(100*n/d).toFixed(1)+'%':'待测'));
    }
  }
  await shot(stats,'metrics');
  await stats.getByText(/留出审查样本/).click();
  const listed=await stats.locator('.kw-metrics-detail li').allInnerTexts();
  assert.equal(listed.length,42);
  for(const key of ['project','master']){
    const ids=study.rows.map(row=>createHash('sha256').update(v.binding+':'+key+':'+row.lineage[key]).digest('hex'));
    assert.equal(new Set(ids).size,42);
    assert.deepEqual(v.holdout.samples.map(s=>s[key]),ids);
    assert.ok(ids.every((id,i)=>listed[i].includes(id.slice(0,8))));
  }
  for(const [i,sample] of v.holdout.samples.entries()){
    for(const key of ['synthetic','label','baseline','candidate','regression'])
      assert.equal(sample[key],study.rows[i][key]);
  }
  const loss=read('loss'),late=read('late');
  const pendingAfterLoss=loss.alpha.Ok && count(loss.alpha.Ok,'recheck');
  const reported=loss.metrics.Ok?.pending;
  const blocked=[];
  if(!read('title-move').restored) blocked.push('TITLE_MOVE_LOCKED');
  if(loss.alpha.Err!=='CORRUPT_INDEX' || loss.metrics.Err!=='CORRUPT_INDEX' || (reported!==undefined && reported!==pendingAfterLoss)) blocked.push('WITHDRAWAL_MISMATCH');
  if(!late.resolved.Ok?.candidate && !late.triaged.Ok?.candidate) blocked.push('NO_POST_REPLAY_TRIAL');
  save('decision',{revision:process.env.REV,syntheticOnly:true,humanReview:'UNKNOWN',
    businessRelease:'BLOCKED',blocked,impact,late,pendingAfterLoss,reported,
    scope:'fixture classified arm only',rates:{baseline:v.field.baseline,candidate:v.field.candidate,
      holdout:v.holdout.real,empty:v.holdout.synthetic}});
});
