import assert from 'node:assert/strict';
import { checkSource } from '../../../scripts/v37/boundaries/check.mjs';

const studio = 'apps/workbench/src/v37/editorial/EditorialStudio.tsx';
const asset = '../../../../../assets/v37/editorial/';
const guide = 'apps/workbench/src/v37/character/localGuide.ts';
const pack = '../../../../../assets/v37/character/xiaohe/';
const optionalPack = "import.meta.glob(" + JSON.stringify(
  ['performance.json', 'rig.json', 'master.svg'].map(name => pack + name)
) + ", { eager: true, query: '?raw', import: 'default' })";
assert.deepEqual(checkSource(guide, optionalPack), []);
assert.equal(checkSource(studio, optionalPack).length, 3);
assert.equal(checkSource(guide, optionalPack.replace('master.svg', '*.svg')).length, 1);
assert.equal(checkSource(guide, optionalPack.replace('rig.json', 'other.json')).length, 1);
assert.equal(checkSource(guide, 'import.meta.glob(externalFiles)').length, 1);
for (const dep of [
  '@kaiwu/graphic-engine/editorial',
  '@kaiwu/graphic-engine/editorial-motion',
  ...['chronos-wings', 'fracture-bust', 'duality-sweet', 'duality-obsess'].map(id => asset + id + '.png?inline'),
  ...['crow-wings', 'cyber-suit', 'ink-branch', 'seashell-line', 'shrine-palace', 'statue-hands']
    .map(id => asset + 'packs/' + id + '.png?inline'),
]) {
  const source = `import value from '${dep}'`;
  assert.deepEqual(checkSource(studio, source), []);
  assert.equal(checkSource(studio.replace('EditorialStudio', 'Other'), source).length, 1);
  assert.equal(checkSource(studio, `import('${dep}')`).length, 1);
  assert.equal(checkSource(studio, `require('${dep}')`).length, 1);
  assert.equal(checkSource(studio, `export * from '${dep}'`).length, 1);
}
for (const dep of [
  asset + 'other.png?inline', asset + 'chronos-wings.png?raw', '@kaiwu/graphic-engine/editorial/internal',
  asset + 'packs/other.png?inline', asset + 'packs/crow-wings.png?raw', asset + 'packs/manifest.json',
  asset + 'crow-wings.png?inline', '@kaiwu/graphic-engine/editorial-motion/internal',
]) {
  assert.equal(checkSource(studio, `import value from '${dep}'`).length, 1);
}
