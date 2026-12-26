import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPerformance } from '../../../packages/live2d-runtime/src/performance.ts';

const dir = process.argv[2];
const read = path => readFileSync(path, 'utf8');
const asset = 'assets/v37/character/xiaohe/';
const config = JSON.parse(read(asset + 'performance.json'));
const rig = read(asset + 'rig.json');
const cues = [
  { startUs: 0, endUs: 2500000, motion: 'idle', expression: 'natural' },
  { startUs: 2500000, endUs: 4400000, motion: 'greet', expression: 'smile' },
  { startUs: 4400000, endUs: 7700000, motion: 'explain', expression: 'emphasis' },
  { startUs: 7700000, endUs: 10200000, motion: 'idle', expression: 'natural' },
];
const open = (c, list = cues) => openPerformance(c, rig, list);
const run = await open(config);
const output = join(dir, 'performance.json');
writeFileSync(output, run.exportConfig(), { flag: 'wx' });
const reopened = JSON.parse(read(output));
assert.deepEqual(reopened, config);
const replay = await open(reopened);
const frames = Array.from({length: 253}, (_, i) => {
  const tUs = Math.round(i * 1e6 / 24);
  return { tUs, frame: run.sample(tUs) };
});
for (const { tUs, frame } of frames.toReversed()) {
  assert.deepEqual(replay.sample(tUs), frame);
  assert.deepEqual(replay.sample(tUs), frame);
}
assert.deepEqual(frames[0].frame, frames.at(-1).frame);
const edited = structuredClone(config);
edited.expressions.emphasis.browY = -4;
edited.motions.explain[2][1] = 12;
edited.physics.damping = 10;
const revision = await open(edited);
writeFileSync(join(dir, 'revision.json'), revision.exportConfig(), { flag: 'wx' });
const reread = await open(JSON.parse(read(join(dir, 'revision.json'))));
edited.physics.damping = 7;
const before = run.sample(5300000), after = reread.sample(5300000);
assert.deepEqual(after, revision.sample(5300000));
assert.equal(after.shape.browY, -4);
assert.equal(after.values.ParamAngleX, 12);
assert.notEqual(before.dropDeg, after.dropDeg);
assert.deepEqual(run.sample(2920000).values, reread.sample(2920000).values);
assert.notEqual(run.sample(2920000).dropDeg, reread.sample(2920000).dropDeg);
assert.equal(before.values.ParamMouthOpenY, .88);
for (const m of [0, .45, 1]) {
  const target = structuredClone(before);
  target.values.ParamMouthOpenY = m;
  assert.deepEqual(run.sample(5300000, m), target);
}
for (const t of [-1, .1, NaN, Infinity]) assert.throws(() => run.sample(t));
for (const m of [-.01, 1.01, null, NaN]) assert.throws(() => run.sample(0, m));

// Abrupt cut while the head is turning, interrupt again during the blend, then a gap.
const cuts = [
  { ...cues[1], startUs: 0, endUs: 420000 },
  { ...cues[2], startUs: 420000, endUs: 530000 },
  { ...cues[0], startUs: 530000, endUs: 810000 },
  { ...cues[1], startUs: 3100000, endUs: 5000000 },
];
const cut = await open(config, cuts);
for (const t of [420000, 530000, 810000, 3100000, 5000000]) {
  const a = cut.sample(t - 1), b = cut.sample(t);
  for (const section of ['values', 'shape']) {
    for (const k in a[section]) assert.ok(Math.abs(a[section][k] - b[section][k]) < .001);
  }
  assert.ok(Math.abs(a.dropDeg - b.dropDeg) < .001);
}
assert.deepEqual(cut.sample(3000000).values, run.sample(0).values);
assert.ok(Math.abs(cut.sample(3000000).dropDeg) < .01);
const hold = await open(config, [{ ...cues[1], startUs: 0, endUs: 4000000 }]);
assert.equal(hold.sample(2320000).values.ParamAngleX, 0);
const loop = await open(config, [{ ...cues[0], endUs: 6000000 }]);
assert.deepEqual(loop.sample(3200000).values, loop.sample(700000).values);
const tail = Array.from({ length: 451 }, (_, i) => hold.sample(1615000 + 5000 * i).dropDeg);
assert.ok(Math.max(...tail) > .15 && Math.min(...tail) < -.15);
assert.ok(Math.abs(tail.at(-1)) < .005);
assert.ok(Math.max(...tail.map(Math.abs)) < 10);

for (const damage of [
  c => delete c.expressions.smile, c => delete c.motions.idle,
  c => c.releaseAuthorized = true, c => c.rigSha256LF = '0'.repeat(64),
  c => c.physics.mass = 0, c => c.physics.damping = Infinity,
  c => c.physics.limitDeg = 11, c => c.physics.target = 'face',
  c => c.motions.idle[1][0] = 0, c => c.motions.greet[1][1] = 26,
  c => c.motions.greet.at(-1)[2] = 1, c => c.expressions.smile.mouthOpen = -1,
  c => c.expressions.natural.editor = true,
]) {
  const bad = structuredClone(config);
  damage(bad);
  await assert.rejects(open(bad), /Xiaohe/);
}
await assert.rejects(openPerformance(config, rig + ' ', cues), /rig digest/);
for (const bad of [{motion:'constructor'}, {expression:'welcome'}, {startUs:1}, {endUs:2500000}]) {
  await assert.rejects(open(config, [cues[0], {...cues[1], ...bad}]), /cue/);
}
writeFileSync(join(dir, 'frames.json'), JSON.stringify({ cues, frames, before, after, tail }), {flag:'wx'});
console.log('local export, edit, seeks, cuts, mouth override, negative inputs OK',
  'tail degrees', Math.min(...tail), Math.max(...tail), tail.at(-1));
