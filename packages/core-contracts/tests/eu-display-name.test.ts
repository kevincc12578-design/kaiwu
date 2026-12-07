import { describe, expect, it } from 'vitest';
import { findRawEuDisplayNameViolations } from '../src/index.js';
import type { EUContractNode } from '../src/index.js';

const node: EUContractNode = {
  id: 'eu_L3_xxx',
  name: '左侧导航栏',
  level: 'L3',
  parentId: 'stage',
  childrenIds: [],
  nodeKind: 'chrome.nav',
  role: 'navigation',
  templateSlot: null,
  rendered: true,
  mutable: 'OPEN',
  atomRefs: [],
  assertions: [],
  epistemic: {
    origin: 'observed',
    validation: 'pending',
    lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'rev-1' },
  },
};

describe('findRawEuDisplayNameViolations', () => {
  it('accepts a readable Chinese display name on a node with a raw ID', () => {
    expect(findRawEuDisplayNameViolations({ nodes: [node] })).toEqual([]);
  });

  it.each(['eu_L3_xxx', '  左侧导航栏 (eu_L3_xxx)  '])('reports the original display name %j containing a raw ID', (name) => {
    expect(findRawEuDisplayNameViolations({ nodes: [{ ...node, name }] })).toEqual([{
      euId: 'eu_L3_xxx',
      name,
      message: `EU "eu_L3_xxx" display name "${name}" must be human-readable instead of a raw eu_L* identifier`,
    }]);
  });

  it.each(['', ' \t\n '])('reports the original empty or whitespace-only display name %j', (name) => {
    expect(findRawEuDisplayNameViolations({ nodes: [{ ...node, name }] })).toEqual([{
      euId: 'eu_L3_xxx',
      name,
      message: 'EU "eu_L3_xxx" display name must not be empty',
    }]);
  });
});
