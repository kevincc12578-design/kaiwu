// An isolated real CLI, the built workbench, and a synthetic authorized R03 project.
import { strict as assert } from 'node:assert';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR, 'R03-ui-'));
const data = join(out, 'data');
const env = {
  ...process.env, R03_UI_ROOT:data, KAIWU_DATA_DIR:data, KAIWU_TRUST_ROOT_DIR:join(out,'trust'),
  KAIWU_REPO_ROOT:process.cwd(), KAIWU_TEMPLATES_ROOT:join(process.cwd(),'apps/workbench/templates/v34'),
  TEMP:out, TMP:out, TMPDIR:out, KAIWU_CONTROL_PORT:'0', KAIWU_PREVIEW_PORT:'0', KAIWU_DAEMON_PORT:'0',
};
console.log(out);
const domainOut = execFileSync(join(process.cwd(), 'cpp/bin', process.platform === 'win32' ? 'test_v37_domain.exe' : 'test_v37_domain'),
  [], { env, encoding: 'utf8', windowsHide: true });
assert.match(domainOut, /\[PASS\] project_incidents_and_r03_snapshots/);
const proc = spawn(env.KAIWU_STUDIO_BIN || join(process.cwd(), 'cpp/bin', process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu'),
  ['workbench','--control-port','0','--preview-port','0'], {env,windowsHide:true,stdio:['ignore','pipe','pipe']});
let browser;
try {
  const origin = await new Promise((resolve,reject)=>{
    const timer = setTimeout(()=>reject(Error('Control startup timed out')),30000);
    const fail = error => {clearTimeout(timer);reject(error)};
    proc.once('exit',code=>fail(Error('CLI exited '+code)));
    proc.once('error',fail);
    let text = '';
    proc.stderr.on('data',chunk=>console.error(String(chunk).slice(-220)));
    proc.stdout.on('data',chunk=>{
      text+=String(chunk);
      const match=/Control Server: (http:\/\/127\.0\.0\.1:\d+)/.exec(text);
      if(match){clearTimeout(timer);resolve(match[1]);}
    });
  });
  browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  console.log('CLI',proc.pid,origin,'Chrome',browser.version());
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(10000);
  const errors=[], reads=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{
    if(r.url().includes('/api/v1/studio/')) reads.push([r.request().method(),r.status()]);
  });
  await page.goto(origin);
  const button=name=>page.getByRole('button',{name,exact:true});
  const launch=button('创作工程');
  const studio=page.getByRole('region',{name:'创作工程'});
  const field=studio.getByLabel('工程编号');
  const read=async id=>{await field.fill(id);await button('读取快照').click()};
  await page.locator('select[aria-label="切换项目契约"] optgroup').first().waitFor({state:'attached'});
  const toolbar = page.getByRole('banner');
  const overflow = await toolbar.evaluate(el => el.scrollWidth - el.clientWidth);
  assert.equal(overflow, 0, 'Export should remain visible at 1440px');
  await launch.click();
  await read('../other');
  assert.match(await studio.getByRole('alert').innerText(),/路径/);
  assert.equal(reads.length,0);
  await read('v34-defined-aurora');
  await studio.getByRole('status').waitFor();
  assert.match(await studio.innerText(),/修订 7/);
  assert.match(await studio.innerText(),/event.date/);
  await studio.locator('.kw-fold-toggle, summary').first().click();
  await studio.locator('li').first().waitFor();
  await page.screenshot({path:join(out,'snapshot.png')});
  await read('unknown-project');
  await studio.getByRole('alert').waitFor();
  assert.equal(await studio.locator('article').count(),0);
  await page.keyboard.press('Escape');
  await studio.waitFor({state:'detached'});
  assert.ok(await launch.evaluate(el=>el===document.activeElement));
  await page.reload();
  await launch.click();
  await read('v34-defined-aurora');
  await studio.getByRole('status').waitFor();
  assert.match(await studio.innerText(),/修订 7/);
  assert.deepEqual(reads,[['GET',200],['GET',403],['GET',200]]);
  assert.deepEqual(errors,[]);
  console.log('R03 snapshot, refusal, focus, reload', reads);
} finally {
  try { await browser?.close(); } finally { proc.kill(); }
}
