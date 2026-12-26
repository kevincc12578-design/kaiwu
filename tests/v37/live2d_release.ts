// Node 24. Evidence collector only. No signing, export or release action.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, ...args] = process.argv.slice(2);
const evidence = 'docs/v37/evidence';
const read = (path: string) => readFileSync(join(evidence, path));
const json = (path: string) => JSON.parse(read(path).toString('utf8'));
const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');

function localChecks() {
  // Check the actual L04 rerun, not its previous README verdict.
  const run = JSON.parse(readFileSync(args[1]!, 'utf8'));
  assert.equal(run.synthetic.sdk, 'SIM');
  assert.equal(run.created, 16);
  assert.equal(run.released, run.created);
  for (const [name, reason] of Object.entries({
    missing: 'cast/atlas.png', rename: 'cast/hello.motion3.json', tamper: 'cast/demo.moc3',
    revoke: '许可撤销', reduce: '减少动效', 'context-lost': '图形上下文丢失', exit: '已退出'
  })) {
    const event = run.events.find((e: {case: string}) => e.case === name);
    assert.ok(event.status.includes(reason) && event.active === false && event.live === 0 && event.textures === 0);
  }

  const poses = json('L06/poses.json');
  const images = new Set<string>();
  for (const [i, turn] of [-25, 0, 25].entries()) {
    for (let state = 0; state < 4; state++) {
      const key = 'p' + state + i;
      const v = poses[key].values;
      const eye = Number(state < 2);
      assert.deepEqual([v.ParamAngleX, v.ParamEyeLOpen, v.ParamEyeROpen, v.ParamMouthOpenY],
        [turn, eye, eye, state % 2]);
      images.add(digest(read('L06/' + key + '.png')));
    }
  }
  assert.equal(images.size, 12);

  const editor = json('L07/loopback.json');
  assert.deepEqual(editor.denied.setRequests, []);
  assert.deepEqual(editor.preview.snapshots[0], editor.preview.snapshots[2]);
  assert.notDeepEqual(editor.preview.snapshots[0], editor.preview.snapshots[1]);
  assert.equal(editor.conflict.setRequests.length, 1);
  assert.equal(editor.conflict.events.at(-1).result, 'Err(Conflict)');

  const samples = read('L09/voice-01.csv').toString().trim().split(/\r?\n/).slice(1);
  const levels = samples.map((line, i) => {
    const [us, , , level] = line.split(',').map(Number);
    assert.equal(us, 3823537 + 10000 * i);
    assert.ok(level !== undefined && level >= 0 && level <= 1);
    return level;
  });
  assert.equal(samples.length, 356);
  assert.ok(levels.some(v => v > 0) && levels.at(-1) === 0);
  return { simulatedWebGL: run.events.length, uniqueRigImages: images.size,
    editor: 'loopback-only', parameterSamples: levels.length };
}

if (!(mode === '--local' && args.length === 2 || mode === '--device' && args.length === 5)) {
  throw Error('Use --local MOVED L04_RESULTS or --device RUNTIME ASSETS LEDGER MANIFEST_SHA256 INDEX_SHA256');
}
const indirect = mode === '--local' ? localChecks() : undefined;
const probe = execFileSync('python', ['-B', '-X', 'utf8', 'tests/v37/L12/reopen.py',
  mode, ...(mode === '--local' ? args.slice(0, 1) : args)], { encoding: 'utf8', stdio: ['ignore','pipe','inherit'] });
const gaps = [
  '原创模型及匹配 SDK/Core 的可动录像和损坏副本实测',
  '真实网格十二姿态、连续扫值及角色师签收',
  '获批 Editor、源工程重开修改与再导出',
  '真实语音十分钟外录、人工标注、漏触发及闭口测量',
  '实模热点、后台恢复、音轨互斥和资源释放记录',
  '双机断网录像、双清单及逐件许可复核'
];
console.log(JSON.stringify({ at: new Date().toISOString(), mode, indirect, fallback: JSON.parse(probe),
  releaseAuthorized: false, checks: gaps.map((pending, i) =>
    ({ id: 'L2D0' + (i + 1), verdict: 'UNKNOWN', release: 'BLOCKED', pending })) }, null, 2));
