// Invoke with a stopped, synthetic STANDARD data root. Never opens the original in the app.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';

const source=resolve(process.argv[2]);
const project=process.argv[3]??'std-test';
const root=mkdtempSync(join(tmpdir(),'trial-gate-'));
const run=join(root,'migration');
const bin=resolve(process.env.KAIWU_MIGRATE_BIN ?? 'cpp/bin/kaiwu-migrate.exe');
const call=(exe,args,status=0,pin='')=>{
  const result=spawnSync(exe,args,{encoding:'utf8',timeout:30000,windowsHide:true,
    env:{...process.env,KAIWU_TRIAL_PIN:pin,KAIWU_PROVIDER_ROOT:'',KAIWU_MEDIA_TOKEN:''}});
  assert.equal(result.status,status,String(result.error??result.stderr).slice(-450));
  if(status)assert.match(result.stderr,/DENIED|STALE_BASE/);
  return result.stdout;
};
const pin=JSON.parse(call(bin,['backup',source,run])).backupSha256;
call(bin,['migrate',run,pin]);
const open=(folder,key,status=1)=>call(process.execPath,['scripts/v37/open-c08.mjs','--check',
  '--project',project,'--root',join(root,'runtime'),'--data',join(run,folder)],status,key);
open('backup',pin);
open('trial/store','');
open('trial/store','0'.repeat(64));
const first=open('trial/store',pin,0);
assert.equal(open('trial/store',pin,0),first);
call(bin,['rollback',run,pin]);
open('trial/store',pin);
open('restored/store',pin);
const after=JSON.parse(call(bin,['replay',run,pin,'--project','studio:'+project]));
assert.equal(after.mode,'read-only');
assert.equal(after.snapshot.document.project.identity.projectId,project);
console.log('PASS',first.trim(),'trial reopened, rollback closed writers, verified read-only replay',root);
