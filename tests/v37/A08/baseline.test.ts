import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { captureFocus } from './focus.js';
import path from 'node:path';
import { DEFAULT_TEMPLATE_ROOT } from '../../../apps/workbench/server/v34-templates.js';
import { computeObservationCoreHash, type RuntimeObservation } from '../../../packages/core-contracts/src/index.js';
import { allFlagshipIds } from '../../v36-rebirth-flagships.js';
import { plans, readReplay } from './plans.js';

const selected = plans();
const sample = selected.find(p => p.id === 'v34-nothing-dot')!;
function archived(): RuntimeObservation {
  return JSON.parse(readFileSync(path.join(DEFAULT_TEMPLATE_ROOT, sample.id, 'witness.json'), 'utf8')).observation;
}

describe('original plans (archived test inputs only)', () => {
  it('pins 21 distinct contracts with all three original steps', () => {
    expect(selected).toHaveLength(21);
    expect(selected.map(p => p.edge.edgeId)).toContain('edge-nd-focus');
    const original = archived();
    expect(readReplay(sample, original, original.observationHash!).passed).toBe(true);
  });
  it('rejects the wrong observation even with the original edge', () => {
    const original = archived();
    expect(() => readReplay(sample, original, 'sha256:' + '0'.repeat(64))).toThrow();
  });
  it.each(['missing', 'duplicate', 'failed', 'skipped', 'truncated', 'shorter', 'wrong contract'])(
    'rejects %s even with recomputed observation hash', change => {
      const observation = archived();
      const match = observation.interactions.find(r => r.edgeId === sample.edge.edgeId)!;
      switch (change) {
        case 'missing': observation.interactions = []; break;
        case 'duplicate': observation.interactions.push(match); break;
        case 'failed': match.passed = false; break;
        case 'skipped': match.executed = false; break;
        case 'truncated': match.metrics.stepsPassed = 2; break;
        case 'shorter': match.metrics.planSteps = 2; break;
        case 'wrong contract': observation.contractHash = 'sha256:' + '1'.repeat(64); break;
      }
      observation.observationHash = computeObservationCoreHash(observation);
      expect(() => readReplay(sample, observation, observation.observationHash!)).toThrow();
    });
});

describe('A08 frozen readback', () => {
  const load = (file: string) => readFileSync(path.resolve('docs/v37/evidence/A08', file + '.jsonl'), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line));
  it('joins 62 fresh outputs to independent reopens without substituting archived hashes', () => {
    const built = load('dual');
    const opened = load('reopen');
    expect(built).toHaveLength(62);
    expect(opened).toHaveLength(62);
    for (const id of allFlagshipIds) {
      const pair = opened.filter(r => r.id === id);
      expect(pair.map(r => r.target).sort()).toEqual(['react-source', 'single-file-html']);
      expect(pair[0].euHash).toEqual(pair[1].euHash);
      for (const row of pair) {
        const matches = built.filter(r => r.id === id && r.target === row.target);
        expect(matches).toHaveLength(1);
        expect(row.artifactHash).toEqual(matches[0].artifactHash);
        expect(row.archiveVerified && row.reopened && row.euCount > 0).toBe(true);
        expect(matches[0].match).toEqual(row.artifactHash === matches[0].archivedHash);
      }
    }
  });
});

it('captures trusted Shift after the dialog close event (isolated synthetic input)', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'a08-dialog-'));
  try {
    const file = path.join(dir, 'dialog.html');
    await writeFile(file, `<!doctype html>
      <button id="a" aria-expanded="false" onclick="this.setAttribute('aria-expanded','true');document.querySelector('dialog').showModal()">Open</button>
      <dialog onclose="document.querySelector('#a').setAttribute('aria-expanded','false')"><button id="b">Close</button></dialog>`);
    const result = await captureFocus(file, ['#a', '#b', '#a:focus']);
    expect(result.log).toHaveLength(2);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 20000);
