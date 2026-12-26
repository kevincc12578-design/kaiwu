import {
  v37,
  type EUContractGraph,
  type EpistemicState,
} from '@kaiwu/core-contracts';
import type { Scene, StageGrant } from '../character/stage.js';
import { reopen, type Snapshot } from '../motion/edit.js';

const DEMO_HASH = '1'.repeat(64);
const DEMO_PAYLOAD_HASH = '2'.repeat(64);
const DEMO_PROJECT_ID = 'motion-timeline-studio';

function demoEpistemic(rev: string): EpistemicState {
  return {
    origin: 'observed',
    validation: 'pending',
    lineage: {
      sourceRefs: ['studio:motion-timeline-demo'],
      parentRefs: [],
      operatorRef: 'editorial-motion.timeline.demo',
      ruleRevRefs: ['GN-03'],
      baseSnapshotRev: rev,
    },
  };
}

function buildMotionDemoEuGraph(revision = 1): EUContractGraph {
  const rev = `rev-${String(revision).padStart(4, '0')}`;
  return {
    schemaVersion: '3.6.0',
    projectId: DEMO_PROJECT_ID,
    revision: rev,
    title: '多轨时间轴试算舞台',
    activeDomains: ['visual', 'motion'],
    primaryBranch: 'APP_WORKBENCH',
    recipeId: 'tactile-editorial',
    rootId: 'eu_L0_motion_work',
    nodes: [
      {
        id: 'eu_L0_motion_work',
        level: 'L0',
        name: '多轨动态作品',
        nodeKind: 'workspace.shell',
        role: 'root',
        templateSlot: null,
        parentId: null,
        childrenIds: ['eu_L1_motion_stage'],
        mutable: 'SLOT_ONLY',
        rendered: true,
        atomRefs: [],
        assertions: [],
        epistemic: demoEpistemic(rev),
      },
      {
        id: 'eu_L1_motion_stage',
        level: 'L1',
        name: '动态画布舞台',
        nodeKind: 'workbench.stage',
        role: 'stage',
        templateSlot: null,
        parentId: 'eu_L0_motion_work',
        childrenIds: ['eu_L2_motion_title', 'eu_L2_motion_subject', 'eu_L2_motion_accent'],
        mutable: 'OPEN',
        rendered: true,
        atomRefs: [],
        assertions: [],
        epistemic: demoEpistemic(rev),
      },
      {
        id: 'eu_L2_motion_title',
        level: 'L2',
        name: '主标题动态层',
        nodeKind: 'narrative.manifesto',
        role: 'headline',
        templateSlot: null,
        parentId: 'eu_L1_motion_stage',
        childrenIds: [],
        mutable: 'OPEN',
        rendered: true,
        atomRefs: [],
        assertions: [],
        epistemic: demoEpistemic(rev),
      },
      {
        id: 'eu_L2_motion_subject',
        level: 'L2',
        name: '主体保护层',
        nodeKind: 'workbench.focal_metric',
        role: 'subject',
        templateSlot: null,
        parentId: 'eu_L1_motion_stage',
        childrenIds: [],
        mutable: 'LOCKED',
        rendered: true,
        atomRefs: [],
        assertions: [],
        contentBrief: {
          intent: '核心主体区域，默认启用平静锁区保护',
          domainEntities: ['subject-layer'],
          density: 'hero',
          visualPriority: 'focal',
          lockRationale: '核心视觉主体构图基准，解锁前禁止写入位移关键帧',
        },
        epistemic: demoEpistemic(rev),
      },
      {
        id: 'eu_L2_motion_accent',
        level: 'L2',
        name: '朱砂色带饰件',
        nodeKind: 'feedback.status_bar',
        role: 'accent',
        templateSlot: null,
        parentId: 'eu_L1_motion_stage',
        childrenIds: [],
        mutable: 'OPEN',
        rendered: true,
        atomRefs: [],
        assertions: [],
        epistemic: demoEpistemic(rev),
      },
    ],
    edges: [],
    atoms: {
      surface: {},
      typography: {},
      layout: {},
      motion: {},
      spatial3d: {},
      narrative: {},
      evidence: {},
    },
    opaqueArtifactRefs: [],
    unresolvedRegions: [],
    assumptions: [],
  };
}

export function createTimelineDemoScope(revision: number): v37.Scope {
  const eu = buildMotionDemoEuGraph(revision);
  return {
    projectId: DEMO_PROJECT_ID,
    revision,
    authorize: () => true,
    eu: eu as v37.Scope['eu'],
  };
}

export function createTimelineDemoState(): { snapshot: Snapshot; scope: v37.Scope } {
  const scope = createTimelineDemoScope(1);
  const raw = JSON.stringify({
    doc: {
      ruleDomain: 'graphic',
      bindings: [
        { id: 'motion.title', objectId: 'title', euId: 'eu_L2_motion_title' },
        { id: 'motion.subject', objectId: 'subject', euId: 'eu_L2_motion_subject' },
      ],
      project: {
        identity: {
          projectId: DEMO_PROJECT_ID,
          revision: 1,
          schemaVersion: '3.7.0',
          inputRoot: DEMO_HASH,
        },
        branch: 'GRAPHIC_DESIGN',
        euRoot: 'eu_L0_motion_work',
        assets: [
          {
            id: 'still_main',
            sha256: DEMO_HASH,
            bytes: 1024,
            mime: 'image/png',
            sourceRef: 'origin:local-motion-demo',
            licenseRef: 'license:local-demo',
            scope: ['local'],
            retentionUntil: '2029-12-31T23:59:59.000Z',
          },
        ],
        sources: [
          {
            id: 'src_main',
            assetId: 'still_main',
            track: 'image',
            permissionRef: 'permit:local-demo',
            spanUs: [0, 4000000],
          },
        ],
        findings: [
          {
            id: 'finding_title',
            target: 'motion.title',
            sourceIds: ['src_main'],
            kind: 'confirmed',
            decisionRef: 'decision:local-demo',
            value: '开物动态多轨试算',
          },
        ],
        boards: [
          {
            id: 'stage-main',
            width: 1080,
            height: 608,
            unit: 'px',
            dpi: 96,
            safe: [24, 24, 24, 24],
            bleed: [0, 0, 0, 0],
            layerIds: ['title-layer', 'subject-layer', 'accent-layer'],
          },
        ],
        layers: [
          {
            id: 'title-layer',
            euId: 'eu_L2_motion_title',
            boardId: 'stage-main',
            parentId: null,
            order: 0,
            kind: 'text',
            matrix: [1, 0, 0, 1, 96, 150],
            opacity: 1,
            visible: true,
            locked: false,
            payloadRef: DEMO_PAYLOAD_HASH,
            assetIds: [],
            businessRefs: ['finding_title'],
          },
          {
            id: 'subject-layer',
            euId: 'eu_L2_motion_subject',
            boardId: 'stage-main',
            parentId: null,
            order: 1,
            kind: 'bitmap',
            matrix: [1, 0, 0, 1, 560, 120],
            opacity: 1,
            visible: true,
            locked: false,
            payloadRef: DEMO_PAYLOAD_HASH,
            assetIds: ['still_main'],
            businessRefs: [],
          },
          {
            id: 'accent-layer',
            euId: 'eu_L2_motion_accent',
            boardId: 'stage-main',
            parentId: null,
            order: 2,
            kind: 'path',
            matrix: [1, 0, 0, 1, 96, 360],
            opacity: 0.92,
            visible: true,
            locked: false,
            payloadRef: DEMO_PAYLOAD_HASH,
            assetIds: [],
            businessRefs: [],
          },
        ],
        timelines: [
          {
            id: 'tl-main',
            durationUs: 4000000,
            fps: { num: 30, den: 1 },
            clock: 'offline',
            tracks: [
              {
                id: 'trk-title-opacity',
                target: 'title-layer',
                property: 'opacity',
                channel: 'visual',
                priority: 0,
                interpolation: 'cubic',
                onReduce: 'still',
                keys: [
                  { t: 0, v: 0.15, out: [350000, 0.4] },
                  { t: 1200000, v: 1, in: [-300000, 0] },
                  { t: 4000000, v: 1 },
                ],
              },
              {
                id: 'trk-accent-y',
                target: 'accent-layer',
                property: 'y',
                channel: 'visual',
                priority: 0,
                interpolation: 'spring',
                onReduce: 'still',
                keys: [
                  { t: 0, v: 36 },
                  { t: 1600000, v: 0 },
                  { t: 3200000, v: -8 },
                ],
              },
            ],
            markers: [
              { id: 'intro', atUs: 400000, source: 'manual' },
              { id: 'focus', atUs: 1600000, source: 'manual' },
              { id: 'settle', atUs: 3200000, source: 'manual' },
            ],
          },
        ],
        pinHash: DEMO_PAYLOAD_HASH,
        unresolved: [],
      },
    },
    motion: {
      projectId: DEMO_PROJECT_ID,
      revision: 1,
      timelineId: 'tl-main',
      springs: {
        'trk-accent-y': { mass: 1, stiffness: 140, damping: 16 },
      },
      locked: [],
      clips: {},
    },
  });
  return {
    snapshot: reopen(raw, scope),
    scope,
  };
}

export function commitTimelineDemoSnapshot(candidate: Snapshot): { snapshot: Snapshot; scope: v37.Scope } {
  const nextRevision = candidate.doc.project.identity.revision + 1;
  const scope = createTimelineDemoScope(nextRevision);
  const nextRaw = JSON.stringify({
    doc: {
      ...candidate.doc,
      project: {
        ...candidate.doc.project,
        identity: {
          ...candidate.doc.project.identity,
          revision: nextRevision,
        },
      },
    },
    motion: {
      ...candidate.motion,
      revision: nextRevision,
    },
  });
  return {
    snapshot: reopen(nextRaw, scope),
    scope,
  };
}

export interface CharacterStageDemoBundle {
  readonly sceneId: string;
  readonly scene: Scene;
  readonly grant: StageGrant;
  readonly revoke: () => void;
}

export function createCharacterStageDemo(visualMode: 'local-demo' | 'still' = 'local-demo'): CharacterStageDemoBundle {
  const controller = new AbortController();
  const identity: v37.Identity = {
    projectId: 'xiaohe-character-stage',
    revision: 1,
    schemaVersion: '3.7.0',
    inputRoot: DEMO_HASH,
  };
  const scene: Scene = {
    identity,
    assets: [
      {
        id: 'xiaohe-demo-audio',
        sha256: DEMO_HASH,
        bytes: 4096,
        mime: 'audio/wav',
        sourceRef: 'origin:local-xiaohe-demo',
        licenseRef: 'license:local-demo',
        scope: ['local'],
        retentionUntil: '2029-12-31T23:59:59.000Z',
      },
    ],
    sources: [
      {
        id: 'cue-welcome',
        assetId: 'xiaohe-demo-audio',
        track: 'audio',
        permissionRef: 'permit:local-demo',
        spanUs: [0, 2200000],
      },
      {
        id: 'cue-highlight',
        assetId: 'xiaohe-demo-audio',
        track: 'audio',
        permissionRef: 'permit:local-demo',
        spanUs: [2200000, 4800000],
      },
      {
        id: 'cue-closing',
        assetId: 'xiaohe-demo-audio',
        track: 'audio',
        permissionRef: 'permit:local-demo',
        spanUs: [4800000, 7200000],
      },
    ],
    findings: [
      {
        id: 'f-welcome',
        target: 'stage.welcome',
        sourceIds: ['cue-welcome'],
        kind: 'confirmed',
        decisionRef: 'dec-welcome',
        value: '欢迎进入开物 v3.7 动态与角色舞台，支持无外链本地演示与平静护栏。',
      },
      {
        id: 'f-highlight',
        target: 'stage.highlight',
        sourceIds: ['cue-highlight'],
        kind: 'confirmed',
        decisionRef: 'dec-highlight',
        value: '所有角色动作、字幕段落与 EU 3.0 证据状态均可在单壳内联审阅。',
      },
      {
        id: 'f-closing',
        target: 'stage.closing',
        sourceIds: ['cue-closing'],
        kind: 'confirmed',
        decisionRef: 'dec-closing',
        value: visualMode === 'local-demo'
          ? '点击“问候”即可预览本地矢量角色动作，或按需撤回演示授权回归静态稿。'
          : '当前场景使用静态预览。',
      },
    ],
    unresolved: [],
  };
  const grant: StageGrant = {
    sceneId: 'stage-xiaohe-demo',
    identity,
    approvalRef: 'local-demo-preview',
    expiresAt: Date.now() + 60 * 60 * 1000,
    revoked: controller.signal,
    visual: visualMode === 'local-demo' ? 'local-demo' : undefined,
    paragraphs: [
      { findingId: 'f-welcome', decisionRef: 'dec-welcome', sourceId: 'cue-welcome', intent: 'welcome' },
      { findingId: 'f-highlight', decisionRef: 'dec-highlight', sourceId: 'cue-highlight', intent: 'highlight' },
      { findingId: 'f-closing', decisionRef: 'dec-closing', sourceId: 'cue-closing', intent: 'closing' },
    ],
  };
  return {
    sceneId: 'stage-xiaohe-demo',
    scene,
    grant,
    revoke: () => controller.abort(),
  };
}
