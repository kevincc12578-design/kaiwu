import { generateKeyPairSync } from 'node:crypto';
import { collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, hashCanonical, PHYSICS_PRESETS, sha256Hex } from '@kaiwu/core-contracts';
import { signCanonicalPayload } from '@kaiwu/core-contracts/node-signing';
import type {
  AssumptionRecord, ChangeInputEU, ComponentManifest, EUContractGraph, EUContractNode, RuntimeObservation,
} from '@kaiwu/core-contracts';

export function node(id: string, overrides: Partial<EUContractNode> = {}): EUContractNode {
  return {
    id, name: id, level: 'L1', parentId: 'root', childrenIds: [], nodeKind: 'slot', role: id, templateSlot: null,
    rendered: true, mutable: 'OPEN', atomRefs: [], assertions: [],
    epistemic: {
      origin: 'inferred', validation: 'pending',
      lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'rev-1' },
    },
    ...overrides,
  };
}

export const ARTIFACT = hashCanonical('fixture artifact');
export const COMPONENT = '@kaiwu/example-card';
export const TIME = '2026-01-01T00:00:00.000Z';

const keys = generateKeyPairSync('ed25519', {
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const keyId = sha256Hex(keys.publicKey).slice(0, 16);
export const signingFixture = {
  publicKeyPem: keys.publicKey,
  signWitness: (payload: unknown) => signCanonicalPayload(payload, keys.privateKey, keyId, TIME),
};

export function signedObservation(graph: EUContractGraph, raw = observed(graph)) {
  const observation = { ...raw, schemaVersion: '3.6.0' } satisfies RuntimeObservation;
  const withHash = { ...observation, observationHash: computeObservationCoreHash(observation) };
  return {
    ...withHash,
    collectorAttestation: signingFixture.signWitness(collectorAttestationPayload(withHash, computeVisualContractHash(graph))),
  };
}

export function contract(): EUContractGraph {
  const stage = node('stage', {
    atomRefs: ['gap', 'stage-evidence'], spatial: { tier: 'DOM_SYNCED_3D', a11yMirror: true, maxDrawCalls: 60, maxTriangles: 1000 },
    componentRef: { registryId: COMPONENT, versionRange: '^1.0.0', variant: 'default', paramOverrides: {} },
  });
  stage.epistemic.validation = 'verified';
  const nav = node('nav', {
    mutable: 'LOCKED', templateSlot: 'navigation',
    fsm: { initial: 'closed', states: ['closed', 'open'], transitions: [{
      on: 'toggle', target: 'open', causalEdge: 'TRIGGERS_STATE', targetEuId: 'nav',
    }] },
  });
  nav.epistemic.origin = 'observed';
  return {
    schemaVersion: '3.5.0', projectId: 'kernel-fixture', revision: 'rev-1', title: 'Kernel fixture',
    activeDomains: ['uiux', 'web', '3d', 'kit'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench', rootId: 'root',
    nodes: [node('root', { level: 'L0', parentId: null, childrenIds: ['nav', 'stage', 'aux'], rendered: false }),
      nav, stage, node('aux', { rendered: false })],
    edges: [{ edgeId: 'nav-toggle', edgeType: 'TRIGGERS_STATE', sourceEuId: 'nav', targetEuId: 'nav', label: 'toggle', evidenceRef: null }],
    atoms: {
      surface: {}, typography: {}, motion: {}, spatial3d: {}, narrative: {},
      layout: { gap: { atomId: 'gap', name: 'Gap', cssVar: '--kw-space', value: 12, unit: 'px', usedBy: ['stage'], epistemic: stage.epistemic } },
      evidence: { 'stage-evidence': { atomId: 'stage-evidence', sourceRef: 'source#stage', digest: 'sample-digest', kind: 'runtime_dom', usedBy: ['stage'] } },
    },
    opaqueArtifactRefs: ['source#opaque'], unresolvedRegions: [], assumptions: [],
  };
}

export function observed(graph: EUContractGraph): RuntimeObservation {
  const viewports = ['1440x900', '768x1024', '390x844'] as const;
  const presets = ['min', 'default', 'max'] as const;
  return {
    schemaVersion: '3.5.0', observationId: 'fixture-observation', observedAt: TIME,
    contractHash: hashCanonical(graph), artifactHash: ARTIFACT, verifierRev: 'test-verifier',
    env: { chromiumVersion: 'fixture', platform: 'fixture', webglRenderer: 'fixture', headless: true },
    executedProbes: ['static-ast', 'viewport-layout', 'token-computed', 'fsm-replay', 'keyboard-focus', 'scroll-monotonic',
      'webgl-budget', 'webgl-context-loss', 'reduced-motion', 'kit-extremes'],
    missingProbes: [], consoleErrors: [], externalRequestsBlocked: [],
    astAudit: { passed: true, staticTraceIds: ['trace'], forbiddenPatternsFound: [], hasReducedMotionQuery: true },
    viewports: viewports.map((viewport) => {
      const width = Number(viewport.split('x')[0]);
      return {
        viewport, clientWidth: width, scrollWidth: width, horizontalOverflowPx: 0,
        boundEuIds: ['nav', 'stage'], duplicateEuIds: [], textNodeCount: 2, interactiveControlCount: 1,
        nonAllowedBitmapAreaRatio: 0, defensiveMicrocopyHits: [], occludedTextEuIds: [],
        computedTokens: { '--kw-space': { declared: true, referenced: true, resolvedValue: '12px' } },
      };
    }),
    interactions: [{ edgeId: 'nav-toggle', edgeType: 'TRIGGERS_STATE', executed: true, passed: true, detail: 'state changed', metrics: {} }],
    scroll: { samples: [{ scrollY: 0, chapters: { chapter: 0 } }, { scrollY: 120, chapters: { chapter: 1 } }], monotonic: true, reachedEnd: true, detail: 'end' },
    webgl: { activeContexts: 1, maxDrawCallsPerFrame: 60, maxTrianglesPerFrame: 1000, undisposedResourcesDelta: 0,
      pausedWhenHidden: true, maxDomSyncDriftPx: 2, contextLostFallbackMs: 300, contextLostFallbackVisible: true,
      reducedMotionZeroed: true, telemetryP95FrameMs: null },
    kitProbes: [{ componentId: COMPONENT, globalStyleLeaks: 0, extremesTested: presets.map((preset) => ({
      preset, consoleErrors: 0, overflowPx: 0, passed: true,
    })) }],
  };
}

export function change(graph: EUContractGraph, overrides: Partial<ChangeInputEU> = {}): ChangeInputEU {
  return {
    projectId: graph.projectId, expectedBaseRevision: graph.revision, writeSet: ['stage'], impactRefs: [], advisoryReferences: [],
    nodePatches: [{ op: 'update', nodeId: 'stage', partial: { name: 'Updated stage' } }], atomPatches: [], ...overrides,
  };
}

export function assumption(euId: string, overrides: Partial<AssumptionRecord> = {}): AssumptionRecord {
  return {
    assumptionId: `assume-${euId}`, euId, title: 'Assumption', category: 'inferred_token_value',
    assumedValue: '12px', evidenceGap: 'Token value needs approval', boundRuleId: 'UI-02',
    status: 'open', confirmedAt: null, boundSnapshotRev: 'rev-1', ...overrides,
  };
}

export function componentManifest(): ComponentManifest {
  return {
    id: COMPONENT, slug: 'example-card', name: 'Example card', version: '1.0.0', category: 'primitives',
    spatialTier: '2D', description: 'Fixture', entryFile: 'index.tsx', dependencies: [], registryDependencies: [],
    tokensRequired: ['--kw-space'], controls: [], physicsPresets: PHYSICS_PRESETS,
    degradation: { reducedMotion: 'static', lowGpu: 'static' }, assertions: ['UI-04'], defaultEuRole: 'stage',
  };
}
