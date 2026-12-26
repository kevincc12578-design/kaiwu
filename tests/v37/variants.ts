// Node 24. Run from the repository root after the locked CLI and workbench builds.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const [mode,batchDir,perfDir] = process.argv.slice(2);
if (mode === 'perf') await (await import('./E08/perf.mjs')).perf();
else if (mode === 'batch') await (await import('./E08/batch.mjs')).batch();
else if (mode === 'report' && batchDir && perfDir) report(batchDir,perfDir);
else throw Error('node tests/v37/variants.ts batch | perf | report <batchDir> <perfDir>');

function report(batchDir:string,perfDir:string){
  const read=(dir:string,name:string)=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'));
  const a=read(batchDir,'sessions'), b=read(perfDir,'sessions');
  assert.deepEqual(a.machine,b.machine);
  const sessions=[...a.sessions,...b.sessions];
  assert.equal(sessions.length,9);
  for(const session of sessions){
    assert.ok(!session.failure&&session.requests.length);
    assert.deepEqual(session.external,[]);
    assert.deepEqual(session.errors,[]);
  }
  const {checks,...batch}=read(batchDir,'batch');
  assert.equal(batch.verifiedAfterRestore,120);
  assert.deepEqual(batch.failures,[]);
  const rounds=['winter','spring'].map((batchId,i)=>{
    type Check={batchId:string,n:number,records:number,hashes:[string,string,number][],misedits?:number,duplicates?:number};
    const run:Check[]=checks.filter((c:Check)=>c.batchId===batchId);
    assert.deepEqual(run.map(c=>c.n),[6,6,57,60,60,60]);
    assert.ok(run.every(c=>c.n===c.records&&c.n===c.hashes.length));
    assert.deepEqual(run[0],run[1]);
    assert.deepEqual(run[3],run[4]);
    assert.deepEqual(run[4],run[5]);
    assert.deepEqual(batch.replays[i],{batchId,unchanged:60});
    const partial=run[2],complete=run[3];
    assert.ok(partial&&complete);
    assert.equal(complete.misedits,0);
    assert.equal(complete.duplicates,0);
    const before=new Map(partial.hashes.map(([key,h])=>[key,h]));
    const rows=complete.hashes.map(([key,h,bytes])=>{
      if(before.has(key))assert.equal(h,before.get(key));
      return [key,before.get(key)??null,h,bytes];
    });
    const retried=rows.filter(row=>!row[1]).map(row=>row[0]);
    assert.deepEqual(retried,['square','portrait','wide'].map(size=>(i?15:6)+'-'+size));
    return {batchId,records:run.map(c=>c.records),retried,misedits:complete.misedits,duplicates:complete.duplicates,
      columns:['line-size','sha57','sha60','bytes'],rows};
  });
  const perf=read(perfDir,'perf');
  const {frames,changes,...metrics}=perf;
  assert.ok(perf.durationMs>=30000&&changes.length>100&&perf.reopenMs.length===10);
  assert.equal(perf.exports.length,2);
  assert.deepEqual(perf.exports[0],perf.exports[1]);
  for(const [raw,summary] of [[frames,perf.frame],[changes,perf.transform],[perf.reopenMs,perf.reopen]]){
    const sorted:number[]=[...raw].sort((a,b)=>a-b);
    const n=sorted.length;
    assert.ok(n>0&&sorted.every(x=>Number.isFinite(x)&&x>=0));
    assert.equal(summary.n,n);
    assert.equal(summary.p95,sorted[Math.ceil(n*.95)-1]);
    assert.equal(summary.median,(sorted[Math.floor((n-1)/2)]!+sorted[Math.floor(n/2)]!)/2);
  }
  // Keep every interval and request while keeping line lengths reviewable.
  const chunks=(values:number[])=>Array.from({length:Math.ceil(values.length/50)},(_,i)=>values.slice(i*50,i*50+50));
  const samples={frames:chunks(frames),changes:chunks(changes)};
  writeFileSync(join(batchDir,'samples.json'),JSON.stringify(samples,null,2).replace(/\[\s+([\d.,\s]+)\]/g,
    (_,s:string)=>'['+s.replace(/\s/g,'')+']')+'\n');
  writeFileSync(join(batchDir,'report.json'),JSON.stringify({machine:a.machine,batch,rounds,metrics,sessions},null,2)+'\n');
  console.log({p95:metrics.frame.p95,median:metrics.reopen.median,verified:batch.verifiedAfterRestore});
  assert.ok(metrics.frame.p95<=33&&metrics.reopen.median<=2000,'V08 local performance threshold');
}
