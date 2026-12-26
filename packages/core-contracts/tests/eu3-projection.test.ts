import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EU3_DOMAIN_SOURCES,
  EU3_EPISTEMIC_STATUSES,
  EU3_META_SLOTS,
  EU3_PROJECTION_SCHEMA_VERSION,
  EU3_VISUAL_BUCKETS,
  isEu3MetaSlot,
  mapEu3UnitLock,
  mapEu3UnitName,
  projectAssemblyToEu3,
  projectContractToEu3,
  projectEditorialV1ToEu3,
  projectEditorialV2ToEu3,
  projectGraphicToEu3,
  projectHeadRigToEu3,
  projectLayeredWallpaperToEu3,
  projectSceneMotionToEu3,
  projectShellLensToEu3,
  projectSwissToEu3,
  summarizeEu3EpistemicBucket,
  toEu3VisualBucket,
  validateEu3Projection,
  type EUContractGraph,
  type EUContractNode,
  type EditorialV1Input,
  type EditorialV2Input,
  type Eu3Level,
  type Eu3MetaSlot,
  type Eu3Projection,
  type EuAssemblyDocument,
  type GraphicProjectInput,
  type HeadRigInput,
  type LayeredWallpaperInput,
  type SceneMotionInput,
  type SwissOverprintInput,
} from '../src/index.js';

const sha = (seed: string) => `sha256:${seed.repeat(64).slice(0, 64)}`;
const hex64 = (seed: string) => seed.repeat(64).slice(0, 64);

function makeContractNode(
  id: string,
  name: string,
  level: Eu3Level,
  parentId: string | null,
  childrenIds: string[],
  nodeKind: string,
  overrides: Partial<EUContractNode> = {},
): EUContractNode {
  return {
    id,
    name,
    level,
    parentId,
    childrenIds,
    nodeKind,
    role: nodeKind,
    templateSlot: null,
    rendered: true,
    mutable: 'OPEN',
    atomRefs: [],
    epistemic: {
      origin: 'observed',
      validation: 'verified',
      lineage: {
        sourceRefs: [`fixture://${id}`],
        parentRefs: [],
        operatorRef: 'test.eu3',
        ruleRevRefs: ['GN-01'],
        baseSnapshotRev: 'rev-1',
      },
    },
    assertions: [],
    ...overrides,
  };
}

function makeSixLevelContract(): EUContractGraph {
  const nodes: EUContractNode[] = [
    makeContractNode('eu_root', '开物统一工作台', 'L0', null, ['eu_stage'], 'workspace.shell', {
      mutable: 'SLOT_ONLY',
      atomRefs: ['surf_bg'],
    }),
    makeContractNode('eu_stage', '主工作舞台', 'L1', 'eu_root', ['eu_kpi'], 'workbench.stage', {
      atomRefs: ['lay_grid'],
    }),
    makeContractNode('eu_kpi', '核心指标区', 'L2', 'eu_stage', ['eu_focal'], 'workbench.kpi_strip'),
    makeContractNode('eu_focal', '关键收益焦点', 'L3', 'eu_kpi', ['eu_chart'], 'workbench.focal_metric', {
      mutable: 'LOCKED',
      contentBrief: {
        intent: '展示实时核心指标',
        domainEntities: ['revenue'],
        density: 'hero',
        visualPriority: 'focal',
        lockRationale: '品牌核心数据视觉焦点锁区',
      },
    }),
    makeContractNode('eu_chart', '趋势曲线图', 'L4', 'eu_focal', ['eu_toast'], 'workbench.chart_panel', {
      atomRefs: ['type_num', 'mot_spring'],
      fsm: {
        initial: 'idle',
        states: ['idle', 'hover'],
        transitions: [
          { on: 'pointerenter', target: 'hover', causalEdge: 'TRIGGERS_STATE', targetEuId: 'eu_toast' },
        ],
      },
    }),
    makeContractNode('eu_toast', '实时状态轻提示', 'L5', 'eu_chart', [], 'feedback.toast'),
  ];

  const epistemic = nodes[0]!.epistemic;
  return {
    schemaVersion: '3.6.0',
    projectId: 'eu3-contract-fixture',
    revision: 'rev-12',
    title: '六层完整契约测试',
    activeDomains: ['uiux', 'visual', 'motion'],
    primaryBranch: 'APP_WORKBENCH',
    recipeId: 'pro-workbench',
    rootId: 'eu_root',
    nodes,
    edges: [
      {
        edgeId: 'e_hover_toast',
        edgeType: 'TRIGGERS_STATE',
        sourceEuId: 'eu_chart',
        targetEuId: 'eu_toast',
        label: '悬停触发数值提示',
        evidenceRef: 'ev_dom_1',
      },
      {
        edgeId: 'e_token_share',
        edgeType: 'SHARES_TOKEN',
        sourceEuId: 'eu_root',
        targetEuId: 'eu_chart',
        label: '共享表面与字阶 Token',
        evidenceRef: null,
      },
    ],
    atoms: {
      surface: {
        surf_bg: { atomId: 'surf_bg', name: '宣纸底色', cssVar: '--kw-bg', value: '#F5F4F0', unit: null, usedBy: ['eu_root'], epistemic },
      },
      typography: {
        type_num: { atomId: 'type_num', name: '等宽数值', cssVar: '--kw-font-mono', value: 'JetBrains Mono', unit: null, usedBy: ['eu_chart'], epistemic },
      },
      layout: {
        lay_grid: { atomId: 'lay_grid', name: '网格间距', cssVar: null, value: 12, unit: 'px', usedBy: ['eu_stage'], epistemic },
      },
      motion: {
        mot_spring: { atomId: 'mot_spring', name: '弹簧阻尼', cssVar: null, value: 140, unit: null, usedBy: ['eu_chart'], epistemic },
      },
      spatial3d: {},
      narrative: {},
      evidence: {
        ev_dom_1: { atomId: 'ev_dom_1', sourceRef: 'runtime://dom/toast', kind: 'runtime_dom', digest: sha('1'), usedBy: ['eu_toast'] },
      },
    },
    opaqueArtifactRefs: [],
    unresolvedRegions: [],
    assumptions: [],
    flagshipSemantics: {
      domain: 'workbench',
      audience: 'design-engineers',
      narrativeArc: ['总览核心指标', '深挖曲线波动'],
      artDirectionThesis: '瑞士网格低噪声高清晰工作台',
      contentQualityBar: {
        minInteractiveFlows: 2,
        minDistinctStates: 2,
        supportsMultiPalette: true,
        supportsDualTheme: true,
        supportsLayoutFlip: false,
      },
      slotComposition: [
        { slotEuId: 'eu_chart', primitiveId: '@kaiwu/chart-panel', role: 'primary-chart' },
      ],
    },
  };
}

function makeGraphicFixture(): GraphicProjectInput {
  return {
    ruleDomain: 'graphic',
    project: {
      identity: {
        projectId: 'proj_poster_01',
        revision: 7,
        schemaVersion: '3.7.0',
        inputRoot: sha('a'),
      },
      branch: 'GRAPHIC_DESIGN',
      euRoot: 'eu_root_graphic',
      assets: [
        {
          id: 'asset_hero',
          sha256: sha('b'),
          bytes: 4096,
          mime: 'image/png',
          sourceRef: 'src_media_1',
          licenseRef: 'lic_owned',
          scope: ['poster'],
        },
      ],
      sources: [
        {
          id: 'src_media_1',
          assetId: 'asset_hero',
          track: 'image',
          permissionRef: 'perm_1',
        },
      ],
      findings: [
        { id: 'f_title', target: 'layer_title', sourceIds: ['src_media_1'], kind: 'confirmed', value: '主标题合规' },
        { id: 'f_hero', target: 'layer_hero', sourceIds: ['src_media_1'], kind: 'observed', value: '主体抠图待人工核对' },
      ],
      boards: [
        {
          id: 'board_main',
          width: 1080,
          height: 1440,
          unit: 'px',
          dpi: 300,
          safe: [48, 48, 48, 48],
          bleed: [12, 12, 12, 12],
          layerIds: ['layer_group', 'layer_hero', 'layer_title', 'layer_mask'],
        },
      ],
      layers: [
        {
          id: 'layer_group',
          euId: 'eu_grp_main',
          boardId: 'board_main',
          parentId: null,
          order: 0,
          kind: 'group',
          matrix: [1, 0, 0, 1, 0, 0],
          opacity: 1,
          visible: true,
          locked: false,
          payloadRef: sha('c'),
          assetIds: [],
          businessRefs: [],
        },
        {
          id: 'layer_hero',
          euId: 'eu_hero_char',
          boardId: 'board_main',
          parentId: 'layer_group',
          order: 1,
          kind: 'character',
          matrix: [1, 0, 0, 1, 100, 120],
          opacity: 1,
          visible: true,
          locked: true,
          payloadRef: sha('d'),
          assetIds: ['asset_hero'],
          businessRefs: ['f_hero'],
        },
        {
          id: 'layer_title',
          euId: 'eu_title_text',
          boardId: 'board_main',
          parentId: 'layer_group',
          order: 2,
          kind: 'text',
          matrix: [1, 0, 0, 1, 60, 80],
          opacity: 1,
          visible: true,
          locked: false,
          payloadRef: sha('e'),
          assetIds: [],
          businessRefs: ['f_title'],
        },
        {
          id: 'layer_mask',
          euId: 'eu_mask_soft',
          boardId: 'board_main',
          parentId: 'layer_hero',
          order: 3,
          kind: 'mask',
          matrix: [1, 0, 0, 1, 0, 0],
          opacity: 0.85,
          visible: true,
          locked: false,
          payloadRef: sha('f'),
          assetIds: [],
          businessRefs: [],
        },
      ],
      timelines: [
        {
          id: 'tl_main',
          durationUs: 6_000_000,
          fps: { num: 60, den: 1 },
          clock: 'monotonic',
          tracks: [
            {
              id: 'trk_1',
              target: 'layer_hero',
              property: 'opacity',
              keys: [{ t: 0, v: 0.8 }, { t: 6_000_000, v: 1 }],
              channel: 'alpha',
              interpolation: 'linear',
              onReduce: 'still',
              priority: 1,
            },
          ],
          markers: [],
        },
      ],
      pinHash: sha('9'),
      unresolved: [],
    },
    bindings: [
      { id: 'bind_headline', objectId: 'layer_title', euId: 'eu_title_text' },
    ],
  };
}

function makeEditorialV1Fixture(): EditorialV1Input {
  return {
    schemaVersion: '3.7.0',
    templateId: 'ark-chronos',
    aspect: '3:4',
    polarity: 'dark',
    dualityState: 'sweet',
    palette: {
      backdrop: '#0E1014',
      backdropAlt: '#161922',
      accent: '#C84B31',
      accentSecondary: '#E8684A',
      ink: '#F1F4F9',
      inkMuted: '#94A0B8',
      stroke: '#FFFFFF',
    },
    copy: {
      primaryTitle: '时序',
      secondaryTitle: '流转',
      backdropDisplay: 'CHRONOS',
      tagline: 'TIME HAS ITS ORDER',
      microNote: 'SPEC 01',
      stampCode: 'ARK-01 // 05.30',
    },
    knobs: {
      halftoneDensity: 0.4,
      glitchIntensity: 0.2,
      dialOpacity: 0.7,
      stickerCount: 6,
      backdropTypeScale: 1.0,
      subjectScale: 1.0,
      seed: 42,
    },
    subjectPrimaryRef: 'chronos-wings',
    primitives: ['DepthStack', 'AstrolabeDial', 'SubjectLockZone'],
    euNodes: [
      { id: 'eu_L0_poster', level: 'L0', displayName: '平面母版', mutable: 'OPEN', layerRole: 'backdrop' },
      { id: 'eu_L1_backdrop', level: 'L1', displayName: '暗底与天文星盘', mutable: 'OPEN', layerRole: 'backdrop' },
      { id: 'eu_L2_backdrop', level: 'L2', displayName: '暗底与天文星盘内容', mutable: 'OPEN', layerRole: 'backdrop' },
      { id: 'eu_L1_subject_lock', level: 'L1', displayName: '透明主体锁区', mutable: 'LOCKED', layerRole: 'midSubject' },
      { id: 'eu_L2_midSubject', level: 'L2', displayName: '透明主体锁区内容', mutable: 'LOCKED', layerRole: 'midSubject' },
      { id: 'eu_L1_fgTypography', level: 'L1', displayName: '前景标尺与竖排字', mutable: 'OPEN', layerRole: 'fgTypography' },
      { id: 'eu_L2_fgTypography', level: 'L2', displayName: '前景标尺与竖排字内容', mutable: 'OPEN', layerRole: 'fgTypography' },
    ],
  };
}

function makeEditorialV2Fixture(): EditorialV2Input {
  return {
    schemaVersion: '3.7.2',
    docId: 'doc_chronos_01',
    templateId: 'ark-chronos',
    family: 'ark',
    title: '时序星盘封面',
    aspect: '3:4',
    width: 900,
    height: 1200,
    polarity: 'dark',
    palette: {
      backdrop: '#0E1014',
      backdropAlt: '#161922',
      accent: '#C84B31',
      accentSecondary: '#E8684A',
      ink: '#F1F4F9',
      inkMuted: '#94A0B8',
      stroke: '#FFFFFF',
    },
    layers: [
      {
        id: 'layer_bg',
        name: '夜空渐变底',
        kind: 'backdrop-gradient',
        euRole: 'backdrop',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        transform: { x: 0.5, y: 0.5, width: 1, height: 1, scaleX: 1, scaleY: 1, rotation: 0 },
        props: {},
      },
      {
        id: 'layer_dial',
        name: '差值罗马星盘',
        kind: 'astrolabe-dial',
        euRole: 'fgAccent',
        visible: true,
        locked: false,
        opacity: 0.85,
        blendMode: 'difference',
        transform: { x: 0.5, y: 0.48, width: 0.72, height: 0.54, scaleX: 1, scaleY: 1, rotation: 15 },
        parallaxDepth: 0.25,
        props: {},
      },
      {
        id: 'layer_subject',
        name: '双翼角色主体',
        kind: 'subject-image',
        euRole: 'midSubject',
        visible: true,
        locked: true,
        opacity: 1,
        blendMode: 'normal',
        transform: { x: 0.5, y: 0.55, width: 0.78, height: 0.82, scaleX: 1, scaleY: 1, rotation: 0 },
        props: { assetKey: 'primary_subject' },
      },
      {
        id: 'layer_title',
        name: '右侧竖排主标题',
        kind: 'vertical-calligraphy',
        euRole: 'fgTypography',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        transform: { x: 0.86, y: 0.42, width: 0.14, height: 0.52, scaleX: 1, scaleY: 1, rotation: 0 },
        props: { text: '时序流转' },
      },
    ],
    sourceStyleDna: {
      dnaId: 'dna_ark_01',
      sourceSha256: hex64('7'),
    },
    assets: { primary_subject: 'data:image/png;base64,iVBORw0KGgo=' },
  };
}

function makeSceneMotionFixture(): SceneMotionInput {
  return {
    schemaVersion: '3.7.4',
    projectId: 'scene_cherry_01',
    title: '樱吻动态景深壁纸',
    width: 1920,
    height: 1080,
    durationSec: 6.0,
    fps: 60,
    baseImagePath: 'base.png',
    depthMapPath: 'depth.png',
    depthSource: 'heuristic-auto',
    maskMapPath: 'mask.png',
    baseImageKey: 'base',
    depthMapKey: 'depth',
    maskMapKey: 'mask',
    depthParallax: { enabled: true, strength: 0.015, mouseFollow: true, dofEnabled: true, focusDepth: 0.45 },
    localDynamics: { windAmplitude: 0.01, rippleAmplitude: 0.0012, breathAmplitude: 0.015, glowIntensity: 0.85 },
    puppetPins: [
      { id: 'pin_hair_l', label: '左发梢摆动点', kind: 'sway', x: 0.34, y: 0.62, radius: 0.14, ampX: 0.012, ampY: 0.004, phaseRad: 0, cyclesPerLoop: 2 },
    ],
    microExpression: { enabled: true, blinkBounds: { x: 0.4, y: 0.3, width: 0.2, height: 0.1 } },
    eyeKit: { enabled: true, bounds: { x: 0.4, y: 0.3, width: 0.2, height: 0.1 }, depth: 0.65, followPointer: true },
    atmosphere: { particlePreset: 'petal-drift', particleCount: 48, particleColor: '#FFD2A6', vignette: 0.26, exposure: 1.03 },
    assets: { base: 'data:image/png;base64,AAAA', depth: 'data:image/png;base64,BBBB', mask: 'data:image/png;base64,CCCC' },
  };
}

function makeHeadRigFixture(evidenceStatus?: 'VERIFIED' | 'LIMITED' | 'AMBIGUOUS' | 'REJECTED'): HeadRigInput {
  return {
    schemaVersion: '3.7.5-headrig',
    projectId: 'rig_cyber_01',
    title: '赛博雨夜角色骨骼',
    width: 720,
    height: 720,
    fps: 60,
    durationSec: 6.0,
    backgroundHex: '#0E1014',
    recipe: {
      seed: 101,
      presetId: 'cyber-rain-live2d',
      skinBaseHex: '#FBE5D6',
      irisPrimaryHex: '#3B82F6',
      hairHex: '#1E293B',
      lipHex: '#E07A7A',
    },
    ...(evidenceStatus
      ? {
          ccsAnchors: {
            schemaVersion: '3.7.7-ccs-anchors',
            ipdPx: 206,
            pivotHeadCcs: [0, -0.15, -0.82] as const,
            evidenceStatus,
            yawMaxSafeDeg: 26,
            pitchUpMaxSafeDeg: 18,
            pitchDownMaxSafeDeg: 20,
          },
        }
      : {}),
    layeredPack: {
      schemaVersion: '3.7.6-nb3-pack',
      canvasWidth: 720,
      canvasHeight: 720,
      parts: {
        background: { path: 'parts/background.jpg', pivot: [0.5, 0.5], zBase: 0 },
        body: { path: 'parts/body.png', pivot: [0.5, 0.8], zBase: 10 },
        faceBase: { path: 'parts/faceBase.png', pivot: [0.5, 0.5], zBase: 20 },
        hairFront: { path: 'parts/hairFront.png', pivot: [0.5, 0.25], zBase: 50 },
        eyeIrisL: { path: 'parts/eyeIrisL.png', pivot: [0.36, 0.54], zBase: 32 },
        headwear: { path: 'parts/headwear.png', pivot: [0.5, 0.12], zBase: 65 },
      },
    },
    pendulum: { enabled: true, stiffness: 38, damping: 4.6, maxAngleRad: 0.68 },
    sourceProvenance: {
      mode: 'gflow-nano3',
      prompt: 'cyber rain portrait',
      sourceImageSha256: hex64('a'),
    },
  };
}

function makeLayeredWallpaperFixture(overrides: {
  mode?: 'live-gflow-nano3' | 'stub-offline';
  filledHoleRisk?: boolean;
  backingStatus?: 'VERIFIED_CLEAN' | 'INPAINTED_CLEAN' | 'NEEDS_INPAINT';
  holeEvaluated?: boolean;
} = {}): LayeredWallpaperInput {
  const backingStatus = overrides.backingStatus ?? 'VERIFIED_CLEAN';
  return {
    schemaVersion: '3.7.7-layered-wallpaper-v1',
    projectId: 'wp_earring_01',
    title: '发丝耳坠独立分层壁纸',
    width: 1920,
    height: 1080,
    durationSec: 6.0,
    fps: 60,
    sourceImagePath: 'source.png',
    layers: [
      {
        id: 'bg_clean',
        label: '干净补底背景',
        role: 'background_clean',
        zIndex: 0,
        imagePath: 'layers/bg.png',
        visibleByDefault: true,
        bboxPx: [0, 0, 1920, 1080],
        alphaCoverageRatio: 1,
        registrationResidualPx: 0.1,
        anchor: { parentLayerId: null, pivotPx: [960, 540], tipPx: [960, 540], inheritParentMotion: 0 },
        motion: { kind: 'camera_bg', maxAngleDeg: 0, stiffness: 10, damping: 0.8, phaseOffsetRad: 0, segments: 1, cyclesPerLoop: 1 },
        holeAudit: { evaluated: true, externalContours: 1, interiorHoleCount: 0, interiorHolePixels: 0, filledHoleRisk: false, edgeSpillScore: 0.01 },
        backingAudit: { status: 'VERIFIED_CLEAN', maxAllowedSwingScale: 1, occlusionCoveragePx: 0, backingResidualScore: 0.02, inpaintTriggered: false, inpaintColorDeltaMad: 0 },
      },
      {
        id: 'subject_main',
        label: '静体核心人物',
        role: 'subject_body',
        zIndex: 10,
        imagePath: 'layers/body.png',
        visibleByDefault: true,
        bboxPx: [520, 120, 880, 960],
        alphaCoverageRatio: 0.65,
        registrationResidualPx: 0.4,
        anchor: { parentLayerId: null, pivotPx: [960, 540], tipPx: [960, 400], inheritParentMotion: 0 },
        motion: { kind: 'head_base', maxAngleDeg: 2, stiffness: 20, damping: 0.7, phaseOffsetRad: 0, segments: 1, cyclesPerLoop: 1 },
        holeAudit: { evaluated: true, externalContours: 1, interiorHoleCount: 0, interiorHolePixels: 0, filledHoleRisk: false, edgeSpillScore: 0.02 },
        backingAudit: { status: 'VERIFIED_CLEAN', maxAllowedSwingScale: 1, occlusionCoveragePx: 1200, backingResidualScore: 0.05, inpaintTriggered: false, inpaintColorDeltaMad: 2 },
      },
      {
        id: 'hair_left',
        label: '左侧飘逸长发',
        role: 'hair_left',
        zIndex: 20,
        imagePath: 'layers/hair_left.png',
        visibleByDefault: true,
        bboxPx: [540, 220, 260, 540],
        alphaCoverageRatio: 0.32,
        registrationResidualPx: 0.7,
        anchor: { parentLayerId: 'subject_main', pivotPx: [680, 260], tipPx: [610, 720], inheritParentMotion: 1 },
        motion: { kind: 'ribbon_chain', maxAngleDeg: 6, stiffness: 36, damping: 0.65, phaseOffsetRad: 0.4, segments: 6, cyclesPerLoop: 2 },
        holeAudit: {
          evaluated: overrides.holeEvaluated ?? true,
          externalContours: 1,
          interiorHoleCount: overrides.filledHoleRisk ? 0 : 3,
          interiorHolePixels: overrides.filledHoleRisk ? 0 : 1850,
          filledHoleRisk: overrides.filledHoleRisk ?? false,
          edgeSpillScore: 0.05,
        },
        backingAudit: {
          status: backingStatus,
          maxAllowedSwingScale: backingStatus === 'NEEDS_INPAINT' ? 0.25 : 1,
          occlusionCoveragePx: 980,
          backingResidualScore: 0.09,
          inpaintTriggered: backingStatus === 'INPAINTED_CLEAN',
          inpaintColorDeltaMad: 4.5,
        },
      },
      {
        id: 'pendant_left',
        label: '左侧银坠耳环',
        role: 'pendant_left',
        zIndex: 30,
        imagePath: 'layers/pendant_left.png',
        visibleByDefault: true,
        bboxPx: [710, 410, 64, 128],
        alphaCoverageRatio: 0.18,
        registrationResidualPx: 0.3,
        anchor: { parentLayerId: 'subject_main', pivotPx: [740, 420], tipPx: [740, 530], inheritParentMotion: 1 },
        motion: { kind: 'pendulum_rigid', maxAngleDeg: 12, stiffness: 42, damping: 0.55, phaseOffsetRad: 0.9, segments: 1, cyclesPerLoop: 2 },
        holeAudit: { evaluated: true, externalContours: 1, interiorHoleCount: 1, interiorHolePixels: 140, filledHoleRisk: false, edgeSpillScore: 0.03 },
        backingAudit: { status: 'INPAINTED_CLEAN', maxAllowedSwingScale: 1, occlusionCoveragePx: 320, backingResidualScore: 0.06, inpaintTriggered: true, inpaintColorDeltaMad: 3.1 },
      },
    ],
    isolationRois: [
      { id: 'roi_cheek_l', label: '左颊静体隔离区', kind: 'cheek_static', targetLayerId: 'pendant_left', rectPx: [680, 390, 120, 160] },
    ],
    provenance: {
      mode: overrides.mode ?? 'live-gflow-nano3',
      gflowVersion: '3.7.7',
      sourceMode: 't2i-generated',
      sourcePrompt: 'portrait with flowing hair',
      sourceSha256: hex64('c'),
      warnings: [],
    },
  };
}

function makeSwissFixture(): SwissOverprintInput {
  return {
    schemaVersion: '2.0.0',
    studioMode: 'local-collage',
    id: 'swiss_bridge_01',
    sourceName: '红枫拱桥套印',
    sampleId: 'bridge-maples',
    topologyId: 'arch-disc',
    palette: {
      primary: '#C84B31',
      secondary: '#2E5E63',
      accent: '#D59536',
      deep: '#22201D',
      paper: '#F3E7D1',
    },
    crop: {
      scale: 1.12,
      offsetX: 0,
      offsetY: 0,
      marginTop: 0.04,
      marginRight: 0.04,
      marginBottom: 0.16,
      marginLeft: 0.04,
    },
    shapes: [
      {
        id: 'shape_disc',
        label: '朱砂拱圆色块',
        enabled: true,
        kind: 'circle',
        layer: 'overprint',
        inkRole: 'primary',
        blendMode: 'multiply',
        opacity: 0.88,
        x: 0.5,
        y: 0.4,
        w: 0.45,
        h: 0.45,
        r: 0.22,
        rotationDeg: 0,
      },
    ],
    boundaryZones: [
      {
        id: 'zone_branch',
        label: '枝干纸白镂空区',
        enabled: true,
        shape: 'rect',
        x: 0.2,
        y: 0.2,
        w: 0.4,
        h: 0.3,
        effectMode: 'paper-knockout',
        targetMode: 'dark-silhouette',
        strength: 0.9,
      },
    ],
    lines: [
      {
        id: 'line_axis',
        label: '中轴构造细线',
        enabled: true,
        kind: 'vertical',
        colorRole: 'deep',
        widthPx: 1.2,
        opacity: 0.7,
        x1: 0.5,
        y1: 0.05,
        x2: 0.5,
        y2: 0.85,
      },
    ],
    paper: { paperPreset: 'warm-cotton', fiberStrength: 0.42, inkGrain: 0.28 },
    title: {
      enabled: true,
      text: 'BRIDGE MAPLES',
      uppercase: true,
      fontFamily: 'Space Grotesk',
      fontWeight: 600,
      fontSizeNorm: 0.06,
      trackingEm: 0.12,
      lineHeight: 1.05,
      align: 'left',
      x: 0.06,
      y: 0.92,
      colorRole: 'deep',
    },
  };
}

describe('EU 3.0 封闭六元槽、七细态五视觉桶与全 8+1 源无损投影', () => {
  it('永久封闭 6 槽与 7 细态 -> 5 态视觉桶映射完整无遗漏', () => {
    expect(EU3_META_SLOTS).toEqual(['work', 'surface', 'region', 'subject', 'content', 'decorator']);
    expect(EU3_VISUAL_BUCKETS).toEqual(['verified', 'unknown', 'unevaluated', 'blocked', 'stale']);
    for (const slot of EU3_META_SLOTS) expect(isEu3MetaSlot(slot)).toBe(true);
    expect(isEu3MetaSlot('hair_left')).toBe(false);
    expect(isEu3MetaSlot('midSubject')).toBe(false);

    const mapped = Object.fromEntries(EU3_EPISTEMIC_STATUSES.map((s) => [s, toEu3VisualBucket(s)]));
    expect(mapped).toEqual({
      verified: 'verified',
      unknown: 'unknown',
      not_evaluated: 'unevaluated',
      conflict: 'blocked',
      infeasible: 'blocked',
      action_forbidden: 'blocked',
      stale: 'stale',
    });
  });

  it('全部 9 源与工作台单壳投影（含 eu3_assembly）均满足 6 槽封闭、绝对参照树与 0 裸 eu_L* 展示名', () => {
    const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
    const goldenAssembly = JSON.parse(
      readFileSync(
        path.join(repoRoot, 'tests', 'fixtures', 'eu3-assemblies', 'supply-chain-ops.eu3.json'),
        'utf8',
      ),
    ) as EuAssemblyDocument;
    const projections: Eu3Projection[] = [
      projectContractToEu3(makeSixLevelContract()),
      projectGraphicToEu3(makeGraphicFixture()),
      projectEditorialV1ToEu3(makeEditorialV1Fixture()),
      projectEditorialV2ToEu3(makeEditorialV2Fixture()),
      projectSceneMotionToEu3(makeSceneMotionFixture()),
      projectHeadRigToEu3(makeHeadRigFixture('VERIFIED')),
      projectLayeredWallpaperToEu3(makeLayeredWallpaperFixture()),
      projectSwissToEu3(makeSwissFixture(), { validation: { ok: true, errors: [] } }),
      projectShellLensToEu3({
        activeLens: 'graphic',
        theme: 'dark',
        activeProjectTitle: '平面创作示例',
        pendingChangesetCount: 2,
        engineeringPassed: true,
        visualSignedOff: false,
      }),
      projectAssemblyToEu3(goldenAssembly),
    ];

    expect(projections).toHaveLength(EU3_DOMAIN_SOURCES.length);
    const coveredSources = new Set(projections.flatMap((p) => p.units.map((u) => u.domainSource)));
    expect(coveredSources.size).toBe(EU3_DOMAIN_SOURCES.length);
    expect(coveredSources.has('eu3_assembly')).toBe(true);

    for (const projection of projections) {
      expect(projection.schemaVersion).toBe(EU3_PROJECTION_SCHEMA_VERSION);
      const validation = validateEu3Projection(projection);
      expect(validation.issues, `source=${projection.units[0]?.domainSource}`).toEqual([]);
      expect(validation.ok).toBe(true);

      for (const unit of projection.units) {
        expect(EU3_META_SLOTS).toContain(unit.metaSlot);
        expect(unit.identity.chash.startsWith('sha256:')).toBe(true);
        expect(unit.displayName).not.toMatch(/\beu_L\d+_[a-zA-Z0-9_]+/);
      }
    }
  });

  it('全量真实仓库 v3.6 模板 contract.json 均可无损投影且 100% 通过 validateEu3Projection', () => {
    const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
    const templatesRoot = path.join(repoRoot, 'apps', 'workbench', 'templates', 'v34');
    const templateDirs = readdirSync(templatesRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(templateDirs.length).toBeGreaterThanOrEqual(31);

    for (const dir of templateDirs) {
      const raw = readFileSync(path.join(templatesRoot, dir, 'contract.json'), 'utf8');
      const graph = JSON.parse(raw) as EUContractGraph;
      const projection = projectContractToEu3(graph);
      const result = validateEu3Projection(projection);
      expect(result.issues, `template ${dir}`).toEqual([]);
      expect(result.ok, `template ${dir}`).toBe(true);
    }
  });
});

describe('EU 3.0 绝对参照层级变异检出（对齐 kaiwu.mjs 不变量）与封闭校验', () => {
  it('6 槽封闭校验拒绝任何自造槽位名与裸 eu_L* 展示名', () => {
    const base = projectContractToEu3(makeSixLevelContract());
    const badSlot: Eu3Projection = {
      ...base,
      units: base.units.map((u, idx) =>
        idx === 1 ? { ...u, metaSlot: 'custom_hero_slot' as unknown as Eu3MetaSlot } : u,
      ),
    };
    const slotResult = validateEu3Projection(badSlot);
    expect(slotResult.ok).toBe(false);
    expect(slotResult.issues.some((i) => i.code === 'INVALID_META_SLOT')).toBe(true);

    const rawNameGraph = makeSixLevelContract();
    rawNameGraph.nodes[1] = { ...rawNameGraph.nodes[1]!, name: 'eu_L1_main_stage' };
    const rawNameResult = validateEu3Projection(projectContractToEu3(rawNameGraph));
    expect(rawNameResult.ok).toBe(false);
    expect(rawNameResult.issues.some((i) => i.code === 'RAW_EU_DISPLAY_NAME')).toBe(true);
  });

  it('对 6 层树所有节点实施穷举层级变异与父锚改写，检出率 100%', () => {
    const base = makeSixLevelContract();
    expect(validateEu3Projection(projectContractToEu3(base)).ok).toBe(true);

    const allLevels: readonly Eu3Level[] = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'];
    let mutationCount = 0;
    let detectedCount = 0;

    // 1. 单节点 level 穷举变异（每个节点替换成其他 5 个错误 level）
    for (let i = 0; i < base.nodes.length; i += 1) {
      const original = base.nodes[i]!;
      for (const mutatedLevel of allLevels) {
        if (mutatedLevel === original.level) continue;
        mutationCount += 1;
        const mutatedGraph: EUContractGraph = {
          ...base,
          nodes: base.nodes.map((n, idx) => (idx === i ? { ...n, level: mutatedLevel } : n)),
        };
        const result = validateEu3Projection(projectContractToEu3(mutatedGraph));
        if (!result.ok && result.issues.some((issue) =>
          issue.code === 'ROOT_LEVEL_INVALID' ||
          issue.code === 'LEVEL_HIERARCHY_VIOLATION' ||
          issue.code === 'DEPTH_OVERFLOW',
        )) {
          detectedCount += 1;
        }
      }
    }

    // 2. 非根节点 parentEid 篡改（保持自身 level 不变，制造跨层/平级/倒挂/断链变异）
    for (let i = 1; i < base.nodes.length; i += 1) {
      const original = base.nodes[i]!;
      for (const candidateParent of base.nodes) {
        if (candidateParent.id === original.parentId || candidateParent.id === original.id) continue;
        mutationCount += 1;
        const mutatedGraph: EUContractGraph = {
          ...base,
          nodes: base.nodes.map((n, idx) => (idx === i ? { ...n, parentId: candidateParent.id } : n)),
        };
        const result = validateEu3Projection(projectContractToEu3(mutatedGraph));
        if (!result.ok) detectedCount += 1;
      }
    }

    expect(mutationCount).toBe(50);
    expect(detectedCount).toBe(mutationCount);
  });

  it('检出环引用、不可达孤儿节点与超出 L5 的深度溢出', () => {
    const base = projectContractToEu3(makeSixLevelContract());

    // 孤儿不可达
    const orphanProjection: Eu3Projection = {
      ...base,
      units: [
        ...base.units,
        {
          ...base.units[5]!,
          identity: { ...base.units[5]!.identity, eid: 'eu_orphan' },
          parentEid: 'eu_missing_parent',
          childrenEids: [],
        },
      ],
    };
    const orphanResult = validateEu3Projection(orphanProjection);
    expect(orphanResult.ok).toBe(false);
    expect(orphanResult.issues.some((i) => i.code === 'MISSING_PARENT')).toBe(true);
    expect(orphanResult.issues.some((i) => i.code === 'UNREACHABLE_UNIT')).toBe(true);

    // 超出 L5 深度
    const overflowProjection: Eu3Projection = {
      ...base,
      units: [
        ...base.units.slice(0, 5),
        { ...base.units[5]!, childrenEids: ['eu_too_deep'] },
        {
          ...base.units[5]!,
          identity: { ...base.units[5]!.identity, eid: 'eu_too_deep' },
          parentEid: base.units[5]!.identity.eid,
          childrenEids: [],
        },
      ],
    };
    const overflowResult = validateEu3Projection(overflowProjection);
    expect(overflowResult.ok).toBe(false);
    expect(overflowResult.issues.some((i) => i.code === 'DEPTH_OVERFLOW')).toBe(true);

    // 环
    const cycleProjection: Eu3Projection = {
      ...base,
      units: base.units.map((u) =>
        u.identity.eid === 'eu_toast' ? { ...u, childrenEids: ['eu_kpi'] } : u,
      ),
    };
    const cycleResult = validateEu3Projection(cycleProjection);
    expect(cycleResult.ok).toBe(false);
    expect(cycleResult.issues.some((i) => i.code === 'CYCLE_DETECTED')).toBe(true);
  });
});

describe('EU 3.0 投影交换律（先改名/改锁再投影 === 先投影再映射）', () => {
  it('改名交换律：project(rename(graph)) 深度全等于 mapEu3UnitName(project(graph))', () => {
    const baseGraph = makeSixLevelContract();
    const renamedGraph: EUContractGraph = {
      ...baseGraph,
      nodes: baseGraph.nodes.map((node) =>
        node.id === 'eu_chart' ? { ...node, name: '季度营收趋势折线图' } : node,
      ),
    };

    const projectAfterRename = projectContractToEu3(renamedGraph);
    const mapAfterProject = mapEu3UnitName(
      projectContractToEu3(baseGraph),
      'eu_chart',
      '季度营收趋势折线图',
    );

    expect(projectAfterRename).toEqual(mapAfterProject);

    // 四维身份验证：eid 保持稳定，chash 随内容变化而更新
    const beforeUnit = projectContractToEu3(baseGraph).units.find((u) => u.identity.eid === 'eu_chart')!;
    const afterUnit = projectAfterRename.units.find((u) => u.identity.eid === 'eu_chart')!;
    expect(afterUnit.identity.eid).toBe(beforeUnit.identity.eid);
    expect(afterUnit.identity.chash).not.toBe(beforeUnit.identity.chash);
  });

  it('改锁交换律（带理由锁定 + 无理由锁定降级 + 解锁）：project(setLock(graph)) === mapEu3UnitLock(project(graph))', () => {
    const baseGraph = makeSixLevelContract();

    // 场景 A：OPEN -> LOCKED（带明确理由，保持 verified，无 gap）
    const lockedWithReasonGraph: EUContractGraph = {
      ...baseGraph,
      nodes: baseGraph.nodes.map((node) =>
        node.id === 'eu_chart'
          ? {
              ...node,
              mutable: 'LOCKED',
              contentBrief: {
                intent: '主营收趋势图',
                domainEntities: ['chart'],
                density: 'dense_data',
                visualPriority: 'primary',
                lockRationale: '审定版季度口径禁止改动坐标轴',
              },
            }
          : node,
      ),
    };
    expect(projectContractToEu3(lockedWithReasonGraph)).toEqual(
      mapEu3UnitLock(projectContractToEu3(baseGraph), 'eu_chart', {
        mutability: 'LOCKED',
        rationale: '审定版季度口径禁止改动坐标轴',
      }),
    );

    // 场景 B：OPEN -> LOCKED（无锁定理由，双方同步产生 unknown migrationGap 并降级 guard）
    const lockedWithoutReasonGraph: EUContractGraph = {
      ...baseGraph,
      nodes: baseGraph.nodes.map((node) =>
        node.id === 'eu_chart' ? { ...node, mutable: 'LOCKED', contentBrief: undefined } : node,
      ),
    };
    const projectedNoReason = projectContractToEu3(lockedWithoutReasonGraph);
    const mappedNoReason = mapEu3UnitLock(projectContractToEu3(baseGraph), 'eu_chart', {
      mutability: 'LOCKED',
    });
    expect(projectedNoReason).toEqual(mappedNoReason);
    expect(projectedNoReason.migrationGaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ eid: 'eu_chart', field: 'lockGuard.rationale', status: 'unknown' }),
      ]),
    );
    expect(projectedNoReason.units.find((u) => u.identity.eid === 'eu_chart')?.guard.status).toBe('unknown');

    // 场景 C：LOCKED(无理由) -> OPEN（解除锁定后，gap 清除并恢复 verified）
    expect(projectContractToEu3(baseGraph)).toEqual(
      mapEu3UnitLock(projectedNoReason, 'eu_chart', { mutability: 'OPEN' }),
    );
  });
});

describe('EU 3.0 诚实迁移：旧类分裂缺口显式落入 migrationGaps，绝不静默伪造 verified', () => {
  it('Editorial V2 锁定图层缺少 lockRationale 时落入 migrationGaps 且标 unknown（即使文档审计 ok）', () => {
    const projection = projectEditorialV2ToEu3(makeEditorialV2Fixture(), {
      audit: { ok: true, issues: [], warnings: [] },
    });
    expect(validateEu3Projection(projection).ok).toBe(true);
    const subjectUnit = projection.units.find((u) => u.identity.eid === 'doc_chronos_01:layer_subject')!;
    expect(subjectUnit.metaSlot).toBe('subject');
    expect(subjectUnit.guard.status).toBe('unknown');
    expect(subjectUnit.guard.blockedActions).toContain('export');
    expect(subjectUnit.guard.allowedActions).toContain('draft_edit');
    expect(projection.migrationGaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          eid: 'doc_chronos_01:layer_subject',
          field: 'lockGuard.rationale',
          status: 'unknown',
        }),
      ]),
    );
  });

  it('v3.6 契约旧类 nodeKind、pending 验证与未确认假设均不得伪造为 verified', () => {
    const graph = makeSixLevelContract();
    graph.nodes[1] = {
      ...graph.nodes[1]!,
      nodeKind: 'region.semantic',
      epistemic: { ...graph.nodes[1]!.epistemic, validation: 'verified' },
    };
    graph.nodes[2] = {
      ...graph.nodes[2]!,
      epistemic: { ...graph.nodes[2]!.epistemic, validation: 'pending' },
    };
    graph.assumptions.push({
      assumptionId: 'asm_1',
      euId: 'eu_chart',
      title: '指标口径待确认',
      category: 'scope_boundary',
      assumedValue: 'CNY',
      evidenceGap: '缺财务批复',
      boundRuleId: 'GN-02',
      status: 'open',
      confirmedAt: null,
      boundSnapshotRev: 'rev-12',
    });

    const projection = projectContractToEu3(graph);
    expect(validateEu3Projection(projection).ok).toBe(true);
    expect(projection.units.find((u) => u.identity.eid === 'eu_stage')?.guard.status).toBe('unknown');
    expect(projection.units.find((u) => u.identity.eid === 'eu_kpi')?.guard.status).toBe('not_evaluated');
    expect(projection.units.find((u) => u.identity.eid === 'eu_chart')?.guard.status).toBe('unknown');
    expect(projection.migrationGaps.some((g) => g.eid === 'eu_stage' && g.status === 'unknown')).toBe(true);
  });

  it('GraphicProject 锁定图层缺失 lockRationale 与 SceneMotion heuristic-auto 均诚实标 unknown', () => {
    const graphic = projectGraphicToEu3(makeGraphicFixture());
    expect(validateEu3Projection(graphic).ok).toBe(true);
    expect(graphic.units.find((u) => u.identity.eid === 'eu_hero_char')?.guard.status).toBe('unknown');
    expect(graphic.migrationGaps.some((g) => g.eid === 'eu_hero_char' && g.field === 'lockGuard.rationale')).toBe(true);
    expect(graphic.units.find((u) => u.identity.eid === 'eu_mask_soft')?.guard.status).toBe('not_evaluated');

    const scene = projectSceneMotionToEu3(makeSceneMotionFixture());
    expect(validateEu3Projection(scene).ok).toBe(true);
    expect(scene.units.find((u) => u.identity.eid === 'scene:scene_cherry_01:stage')?.guard.status).toBe('unknown');
    expect(scene.migrationGaps.some((g) => g.field === 'depthSource' && g.status === 'unknown')).toBe(true);
  });

  it('HeadRig CCS 四级证据与 LayeredWallpaper 透孔/补底/离线桩精准映射', () => {
    expect(projectHeadRigToEu3(makeHeadRigFixture('VERIFIED')).units[0]?.guard.status).toBe('verified');
    expect(projectHeadRigToEu3(makeHeadRigFixture('LIMITED')).units[0]?.guard.status).toBe('unknown');
    expect(projectHeadRigToEu3(makeHeadRigFixture('AMBIGUOUS')).units[0]?.guard.status).toBe('conflict');
    expect(projectHeadRigToEu3(makeHeadRigFixture('REJECTED')).units[0]?.guard.status).toBe('infeasible');
    expect(projectHeadRigToEu3(makeHeadRigFixture(undefined)).units[0]?.guard.status).toBe('not_evaluated');

    const wpHoleRisk = projectLayeredWallpaperToEu3(makeLayeredWallpaperFixture({ filledHoleRisk: true }));
    expect(wpHoleRisk.units[0]?.guard.status).toBe('conflict');
    expect(summarizeEu3EpistemicBucket(wpHoleRisk).overallBucket).toBe('blocked');

    const wpNeedsInpaint = projectLayeredWallpaperToEu3(makeLayeredWallpaperFixture({ backingStatus: 'NEEDS_INPAINT' }));
    expect(wpNeedsInpaint.units[0]?.guard.status).toBe('unknown');
    expect(wpNeedsInpaint.units.find((u) => u.domainTag === 'hair_left')?.traits.lockGuard?.maxAllowedSwingScale).toBe(0.25);

    const wpStub = projectLayeredWallpaperToEu3(makeLayeredWallpaperFixture({ mode: 'stub-offline' }));
    expect(wpStub.units[0]?.guard.status).toBe('unknown');
    expect(wpStub.migrationGaps.some((g) => g.field === 'provenance.mode' && g.status === 'unknown')).toBe(true);
  });

  it('Swiss v2 静默缺口显式标 not_evaluated、桥接过期标 stale，且验证器拦截伪造 verified', () => {
    const swissExpired = projectSwissToEu3(makeSwissFixture(), { bridgeState: 'auth-expired' });
    expect(validateEu3Projection(swissExpired).ok).toBe(true);
    expect(swissExpired.units[0]?.guard.status).toBe('stale');
    expect(summarizeEu3EpistemicBucket(swissExpired).overallBucket).toBe('stale');
    expect(swissExpired.migrationGaps.some((g) => g.field === 'lockGuard' && g.status === 'not_evaluated')).toBe(true);
    expect(swissExpired.migrationGaps.some((g) => g.field === 'motionRig' && g.status === 'not_evaluated')).toBe(true);

    // 伪造 verified 与 unknown gap 共存 -> 必须被 validateEu3Projection 拒绝
    const dishonest: Eu3Projection = {
      ...projectEditorialV2ToEu3(makeEditorialV2Fixture()),
      units: projectEditorialV2ToEu3(makeEditorialV2Fixture()).units.map((u) =>
        u.identity.eid === 'doc_chronos_01:layer_subject'
          ? { ...u, guard: { ...u.guard, status: 'verified' } }
          : u,
      ),
    };
    const result = validateEu3Projection(dishonest);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.code === 'DISHONEST_VERIFIED_WITH_GAP')).toBe(true);
  });

  it('summarizeEu3EpistemicBucket 严格遵循最严守门优先级与锁区计数', () => {
    const contractProj = projectContractToEu3(makeSixLevelContract());
    const summary = summarizeEu3EpistemicBucket(contractProj);
    expect(summary.totalUnits).toBe(6);
    expect(summary.overallBucket).toBe('verified');
    expect(summary.lockedUnitCount).toBe(1);
    expect(summary.counts.verified).toBe(6);
  });
});
