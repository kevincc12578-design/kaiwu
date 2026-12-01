import {
  EUContractGraphSchema,
  type AtomEntry,
  type AtomRegistry,
  type EpistemicState,
  type EUContractGraph,
  type EUContractNode,
  type EvidenceEntry,
} from '@kaiwu/core-contracts';

function makeEpistemic(
  origin: EpistemicState['origin'],
  validation: EpistemicState['validation'],
  baseSnapshotRev: string,
  sourceRef: string,
  ruleRevRefs: string[],
): EpistemicState {
  return {
    origin,
    validation,
    lineage: {
      sourceRefs: [sourceRef],
      parentRefs: [],
      operatorRef: 'seed.fixture.v3.5',
      ruleRevRefs,
      baseSnapshotRev,
    },
  };
}

function atom(
  atomId: string,
  name: string,
  cssVar: string | null,
  value: AtomEntry['value'],
  unit: string | null,
  usedBy: string[],
  rev: string,
  sourceRef: string,
): AtomEntry {
  return {
    atomId,
    name,
    cssVar,
    value,
    unit,
    usedBy,
    epistemic: makeEpistemic('observed', 'pending', rev, sourceRef, ['GN-03', 'UI-02']),
  };
}

function evidence(
  atomId: string,
  sourceRef: string,
  kind: EvidenceEntry['kind'],
  digest: string,
  usedBy: string[],
): EvidenceEntry {
  return { atomId, sourceRef, kind, digest, usedBy };
}

/**
 * 同步校验并补齐 7 区段原子与节点的单源双索引，确保满足 GN-03（atomRefs ↔ usedBy 严格等价）。
 */
function buildValidatedContract(raw: EUContractGraph): EUContractGraph {
  const nodeMap = new Map<string, EUContractNode>();
  for (const node of raw.nodes) {
    nodeMap.set(node.id, { ...node, atomRefs: [...node.atomRefs] });
  }

  const syncSection = <T extends { usedBy: string[] }>(section: Record<string, T>) => {
    for (const [atomId, entry] of Object.entries(section)) {
      const mergedUsers = new Set<string>(entry.usedBy);
      for (const node of nodeMap.values()) {
        if (node.atomRefs.includes(atomId)) {
          mergedUsers.add(node.id);
        }
      }
      entry.usedBy = Array.from(mergedUsers).sort();
      for (const nodeId of entry.usedBy) {
        const node = nodeMap.get(nodeId);
        if (node && !node.atomRefs.includes(atomId)) {
          node.atomRefs.push(atomId);
        }
      }
    }
  };

  syncSection(raw.atoms.surface);
  syncSection(raw.atoms.typography);
  syncSection(raw.atoms.layout);
  syncSection(raw.atoms.motion);
  syncSection(raw.atoms.spatial3d);
  syncSection(raw.atoms.narrative);
  syncSection(raw.atoms.evidence);

  const normalized: EUContractGraph = {
    ...raw,
    nodes: Array.from(nodeMap.values()),
  };

  return EUContractGraphSchema.parse(normalized);
}

const PRO_REV = 'rev-0001';
const PRO_SRC = 'fixture://kaiwu-pro-workbench/v3.5';

const PRO_ATOMS: AtomRegistry = {
  surface: {
    'atom-surface-bg': atom('atom-surface-bg', '宣纸画布底色', '--kw-bg', '#F6F4EF', null, ['eu-pro-root', 'eu-pro-shell'], PRO_REV, PRO_SRC),
    'atom-surface-card': atom('atom-surface-card', '面板表层白', '--kw-surface', '#FFFFFF', null, ['eu-pro-topbar', 'eu-pro-data-panel', 'eu-pro-folder-shelf', 'eu-pro-metric-throughput', 'eu-pro-metric-latency'], PRO_REV, PRO_SRC),
    'atom-surface-elevated': atom('atom-surface-elevated', '悬浮面板表层', '--kw-surface-elevated', '#FDFCFA', null, ['eu-pro-cmd-palette', 'eu-pro-async-form'], PRO_REV, PRO_SRC),
    'atom-surface-border': atom('atom-surface-border', '精工发丝边框', '--kw-border', '#E2DDD4', null, ['eu-pro-shell', 'eu-pro-nav-rail', 'eu-pro-data-panel'], PRO_REV, PRO_SRC),
    'atom-surface-accent': atom('atom-surface-accent', '朱砂聚焦主色', '--kw-accent', '#C84B31', null, ['eu-pro-cmd-trigger', 'eu-pro-form-submit', 'eu-pro-folder-shelf'], PRO_REV, PRO_SRC),
  },
  typography: {
    'atom-type-sans': atom('atom-type-sans', '正文无衬线字体', '--kw-font-sans', '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif', null, ['eu-pro-root', 'eu-pro-main'], PRO_REV, PRO_SRC),
    'atom-type-mono': atom('atom-type-mono', '指标等宽字体', '--kw-font-mono', '"JetBrains Mono", "Cascadia Code", ui-monospace, monospace', null, ['eu-pro-metric-throughput', 'eu-pro-metric-latency', 'eu-pro-data-panel'], PRO_REV, PRO_SRC),
    'atom-type-ink': atom('atom-type-ink', '主墨色文字', '--kw-ink', '#171513', null, ['eu-pro-root', 'eu-pro-topbar', 'eu-pro-async-form'], PRO_REV, PRO_SRC),
  },
  layout: {
    'atom-layout-rail': atom('atom-layout-rail', '导轨标准宽', '--kw-rail-width', 220, 'px', ['eu-pro-shell', 'eu-pro-nav-rail'], PRO_REV, PRO_SRC),
    'atom-layout-radius': atom('atom-layout-radius', '中号圆角', '--kw-radius-md', '10px', 'px', ['eu-pro-data-panel', 'eu-pro-folder-shelf', 'eu-pro-cmd-palette'], PRO_REV, PRO_SRC),
  },
  motion: {
    'atom-motion-snappy': atom('atom-motion-snappy', 'Snappy 物理弹簧', '--kw-motion-snappy', { stiffness: 420, damping: 32, mass: 0.85 }, 'spring', ['eu-pro-shell', 'eu-pro-cmd-palette', 'eu-pro-async-form'], PRO_REV, PRO_SRC),
    'atom-motion-glass': atom('atom-motion-glass', 'Heavy-Glass 3D 弹簧', '--kw-motion-glass', { stiffness: 220, damping: 26, mass: 1.35 }, 'spring', ['eu-pro-folder-shelf'], PRO_REV, PRO_SRC),
  },
  spatial3d: {
    'atom-3d-folder-perspective': atom('atom-3d-folder-perspective', '文件夹透视景深', '--kw-folder-perspective', 900, 'px', ['eu-pro-folder-shelf'], PRO_REV, PRO_SRC),
  },
  narrative: {
    'atom-narrative-workbench-copy': atom('atom-narrative-workbench-copy', '工作台语义语境', null, 'high-density-pro-workbench', null, ['eu-pro-root'], PRO_REV, PRO_SRC),
  },
  evidence: {
    'ev-pro-manifest': evidence('ev-pro-manifest', PRO_SRC, 'manifest_anchor', 'sha256:seed-pro-workbench-anchor-v35', ['eu-pro-root', 'eu-pro-shell']),
  },
};

export const FLAGSHIP_PRO_WORKBENCH: EUContractGraph = buildValidatedContract({
  schemaVersion: '3.5.0',
  projectId: 'kaiwu-pro-workbench',
  revision: PRO_REV,
  title: '旗舰样板 ① · 高密 Pro 应用工作台',
  activeDomains: ['uiux', '3d'],
  primaryBranch: 'APP_WORKBENCH',
  recipeId: 'pro-workbench',
  rootId: 'eu-pro-root',
  nodes: [
    {
      id: 'eu-pro-root',
      name: '高密 Pro 工作台根节点',
      level: 'L0',
      parentId: null,
      childrenIds: ['eu-pro-shell'],
      nodeKind: 'workspace.root',
      role: 'application.root',
      templateSlot: 'slot-root',
      rendered: true,
      mutable: 'SLOT_ONLY',
      atomRefs: ['atom-surface-bg', 'atom-type-sans', 'atom-type-ink', 'atom-narrative-workbench-copy', 'ev-pro-manifest'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['GN-01', 'GN-02', 'UI-01', 'UI-02']),
      assertions: [
        { ruleId: 'GN-01', params: { maxDegree: 7 } },
        { ruleId: 'UI-01', params: { maxOverflowPx: 0 } },
        { ruleId: 'UI-02', params: { requireReducedMotion: true } },
        { ruleId: 'UI-04', params: { maxNonAllowedBitmapRatio: 0 } },
      ],
    },
    {
      id: 'eu-pro-shell',
      name: '自适应邻近导轨外壳',
      level: 'L1',
      parentId: 'eu-pro-root',
      childrenIds: ['eu-pro-topbar', 'eu-pro-nav-rail', 'eu-pro-main'],
      nodeKind: 'layout.workbench_shell',
      role: 'shell.workbench',
      templateSlot: 'slot-shell',
      rendered: true,
      mutable: 'LOCKED',
      atomRefs: ['atom-surface-bg', 'atom-surface-border', 'atom-layout-rail', 'atom-motion-snappy', 'ev-pro-manifest'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['GN-04', 'UI-01', 'UI-03']),
      componentRef: {
        registryId: '@kaiwu/adaptive-workbench-shell',
        versionRange: '^3.5.0',
        variant: 'default',
        paramOverrides: { railExpandedPx: 220, railCollapsedPx: 64, proximityGain: 0.24 },
      },
      assertions: [
        { ruleId: 'GN-04', params: { preserveLocked: true } },
        { ruleId: 'UI-01', params: { maxOverflowPx: 0 } },
      ],
    },
    {
      id: 'eu-pro-topbar',
      name: '顶栏状态与命令条',
      level: 'L2',
      parentId: 'eu-pro-shell',
      childrenIds: ['eu-pro-cmd-trigger'],
      nodeKind: 'chrome.topbar',
      role: 'navigation.topbar',
      templateSlot: 'slot-topbar',
      rendered: true,
      mutable: 'LOCKED',
      atomRefs: ['atom-surface-card', 'atom-type-ink'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['GN-04', 'UI-01']),
      assertions: [{ ruleId: 'UI-01', params: { maxOverflowPx: 0 } }],
    },
    {
      id: 'eu-pro-nav-rail',
      name: '锁定核心导航导轨',
      level: 'L2',
      parentId: 'eu-pro-shell',
      childrenIds: [],
      nodeKind: 'navigation.rail',
      role: 'navigation.primary_rail',
      templateSlot: 'slot-nav-rail',
      rendered: true,
      mutable: 'LOCKED',
      atomRefs: ['atom-surface-border', 'atom-layout-rail'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['GN-04', 'UI-03']),
      assertions: [{ ruleId: 'UI-03', params: { requireKeyboardFocus: true } }],
    },
    {
      id: 'eu-pro-main',
      name: '独立滚动业务主舞台',
      level: 'L2',
      parentId: 'eu-pro-shell',
      childrenIds: ['eu-pro-kpi-strip', 'eu-pro-data-panel', 'eu-pro-folder-shelf', 'eu-pro-async-form', 'eu-pro-cmd-palette'],
      nodeKind: 'region.main_stage',
      role: 'main.workspace',
      templateSlot: 'slot-main',
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-type-sans'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-01', 'UI-04']),
      assertions: [{ ruleId: 'UI-01', params: { maxOverflowPx: 0 } }],
    },
    {
      id: 'eu-pro-kpi-strip',
      name: '核心指标总览带',
      level: 'L3',
      parentId: 'eu-pro-main',
      childrenIds: ['eu-pro-metric-throughput', 'eu-pro-metric-latency'],
      nodeKind: 'layout.metric_strip',
      role: 'region.metrics',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: [],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-01']),
      assertions: [{ ruleId: 'UI-01', params: { maxOverflowPx: 0 } }],
    },
    {
      id: 'eu-pro-metric-throughput',
      name: '吞吐率矢量折线卡',
      level: 'L4',
      parentId: 'eu-pro-kpi-strip',
      childrenIds: [],
      nodeKind: 'display.metric_card',
      role: 'display.metric_card',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-card', 'atom-type-mono'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-02', 'UI-04']),
      componentRef: {
        registryId: '@kaiwu/data-metric-card',
        versionRange: '^3.5.0',
        variant: 'throughput',
        paramOverrides: { sparklineSmooth: 0.4, elevation: 1, compact: false },
      },
      assertions: [{ ruleId: 'UI-04', params: { maxNonAllowedBitmapRatio: 0 } }],
    },
    {
      id: 'eu-pro-metric-latency',
      name: 'P95 延迟矢量折线卡',
      level: 'L4',
      parentId: 'eu-pro-kpi-strip',
      childrenIds: [],
      nodeKind: 'display.metric_card',
      role: 'display.metric_card',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-card', 'atom-type-mono'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-02', 'UI-04']),
      componentRef: {
        registryId: '@kaiwu/data-metric-card',
        versionRange: '^3.5.0',
        variant: 'latency',
        paramOverrides: { sparklineSmooth: 0.5, elevation: 1, compact: false },
      },
      assertions: [{ ruleId: 'UI-04', params: { maxNonAllowedBitmapRatio: 0 } }],
    },
    {
      id: 'eu-pro-data-panel',
      name: '过滤与检视数据表',
      level: 'L3',
      parentId: 'eu-pro-main',
      childrenIds: [],
      nodeKind: 'data.table_panel',
      role: 'data.filter_table',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-card', 'atom-surface-border', 'atom-type-mono', 'atom-layout-radius'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-01', 'UI-03']),
      componentRef: {
        registryId: '@kaiwu/filter-table-panel',
        versionRange: '^3.5.0',
        variant: 'default',
        paramOverrides: { density: 'default', pageSize: 6 },
      },
      fsm: {
        initial: 'all',
        states: ['all', 'filtered', 'empty'],
        transitions: [
          { on: 'FILTER_QUERY', target: 'filtered', causalEdge: 'FILTERS_VIEW', targetEuId: 'eu-pro-data-panel' },
          { on: 'CLEAR_FILTER', target: 'all', causalEdge: 'FILTERS_VIEW', targetEuId: 'eu-pro-data-panel' },
        ],
      },
      assertions: [{ ruleId: 'UI-03', params: { requireFsmReplay: true } }],
    },
    {
      id: 'eu-pro-folder-shelf',
      name: 'CSS 3D 磁吸归档夹',
      level: 'L3',
      parentId: 'eu-pro-main',
      childrenIds: [],
      nodeKind: 'card.tactile_folder',
      role: 'card.tactile_folder',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-card', 'atom-surface-accent', 'atom-layout-radius', 'atom-motion-glass', 'atom-3d-folder-perspective'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-03', 'UI-04']),
      spatial: {
        tier: 'CSS_3D',
        a11yMirror: true,
      },
      componentRef: {
        registryId: '@kaiwu/magnetic-folder-card',
        versionRange: '^3.5.0',
        variant: 'archive',
        paramOverrides: { flapTilt: -20, sheetLift: 20, stiffness: 220, damping: 26 },
      },
      assertions: [{ ruleId: 'UI-03', params: { requireKeyboardFocus: true } }],
    },
    {
      id: 'eu-pro-async-form',
      name: '异步工单表单与校验区',
      level: 'L3',
      parentId: 'eu-pro-main',
      childrenIds: ['eu-pro-form-submit'],
      nodeKind: 'form.async_editor',
      role: 'form.validated_panel',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-elevated', 'atom-type-ink', 'atom-motion-snappy'],
      epistemic: makeEpistemic('inferred', 'pending', PRO_REV, PRO_SRC, ['UI-03']),
      assertions: [{ ruleId: 'UI-03', params: { requireFsmReplay: true } }],
    },
    {
      id: 'eu-pro-form-submit',
      name: '异步校验提交按钮',
      level: 'L5',
      parentId: 'eu-pro-async-form',
      childrenIds: [],
      nodeKind: 'control.button',
      role: 'button.submit',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-accent'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-03']),
      fsm: {
        initial: 'idle',
        states: ['idle', 'submitted'],
        transitions: [
          { on: 'SUBMIT', guard: 'hasValidPayload', target: 'submitted', causalEdge: 'TRIGGERS_STATE', targetEuId: 'eu-pro-async-form' },
        ],
      },
      assertions: [{ ruleId: 'UI-03', params: { requireFocusRing: true } }],
    },
    {
      id: 'eu-pro-cmd-palette',
      name: '快捷命令弹窗',
      level: 'L3',
      parentId: 'eu-pro-main',
      childrenIds: [],
      nodeKind: 'overlay.command_palette',
      role: 'dialog.command_palette',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-elevated', 'atom-layout-radius', 'atom-motion-snappy'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-03']),
      componentRef: {
        registryId: '@kaiwu/command-palette',
        versionRange: '^3.5.0',
        variant: 'modal',
        paramOverrides: { blurPx: 10, maxItems: 6, showShortcuts: true },
      },
      fsm: {
        initial: 'closed',
        states: ['closed', 'open'],
        transitions: [
          { on: 'ESCAPE_CLOSE', target: 'closed', causalEdge: 'RESTORES_FOCUS', targetEuId: 'eu-pro-cmd-trigger' },
        ],
      },
      assertions: [{ ruleId: 'UI-03', params: { requireFocusRestore: true } }],
    },
    {
      id: 'eu-pro-cmd-trigger',
      name: '命令面板唤起键',
      level: 'L5',
      parentId: 'eu-pro-topbar',
      childrenIds: [],
      nodeKind: 'control.button',
      role: 'button.command_trigger',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-surface-accent'],
      epistemic: makeEpistemic('observed', 'pending', PRO_REV, PRO_SRC, ['UI-03']),
      fsm: {
        initial: 'idle',
        states: ['idle', 'open'],
        transitions: [
          { on: 'OPEN_PALETTE', target: 'open', causalEdge: 'TRIGGERS_STATE', targetEuId: 'eu-pro-cmd-palette' },
        ],
      },
      assertions: [{ ruleId: 'UI-03', params: { requireFocusRestore: true } }],
    },
  ],
  edges: [
    {
      edgeId: 'edge-pro-cmd-open',
      edgeType: 'TRIGGERS_STATE',
      sourceEuId: 'eu-pro-cmd-trigger',
      targetEuId: 'eu-pro-cmd-palette',
      label: '点击唤起命令面板',
      evidenceRef: 'ev-pro-manifest',
    },
    {
      edgeId: 'edge-pro-cmd-focus-restore',
      edgeType: 'RESTORES_FOCUS',
      sourceEuId: 'eu-pro-cmd-palette',
      targetEuId: 'eu-pro-cmd-trigger',
      label: '按 Esc 关闭并归还触发器焦点',
      evidenceRef: 'ev-pro-manifest',
    },
    {
      edgeId: 'edge-pro-table-filter',
      edgeType: 'FILTERS_VIEW',
      sourceEuId: 'eu-pro-data-panel',
      targetEuId: 'eu-pro-data-panel',
      label: '关键词实时筛选数据表',
      evidenceRef: 'ev-pro-manifest',
    },
    {
      edgeId: 'edge-pro-form-submit',
      edgeType: 'TRIGGERS_STATE',
      sourceEuId: 'eu-pro-form-submit',
      targetEuId: 'eu-pro-async-form',
      label: '提交异步工单表单并触发结构化校验反馈',
      evidenceRef: 'ev-pro-manifest',
    },
    {
      edgeId: 'edge-pro-rail-proximity',
      edgeType: 'MODULATES_NEIGHBOR',
      sourceEuId: 'eu-pro-nav-rail',
      targetEuId: 'eu-pro-nav-rail',
      label: '导轨指针邻近缩放相邻导航项',
      evidenceRef: 'ev-pro-manifest',
    },
    {
      edgeId: 'edge-pro-main-scroll',
      edgeType: 'SCROLLS_INDEPENDENTLY',
      sourceEuId: 'eu-pro-main',
      targetEuId: 'eu-pro-shell',
      label: '主舞台与导轨独立纵向滚动',
      evidenceRef: 'ev-pro-manifest',
    },
  ],
  atoms: PRO_ATOMS,
  opaqueArtifactRefs: ['opaque://legacy-billing-widget-v1'],
  unresolvedRegions: [],
  assumptions: [
    {
      assumptionId: 'asm-pro-async-latency',
      euId: 'eu-pro-async-form',
      title: '异步工单校验接口响应窗口假设',
      category: 'unobserved_interaction_payload',
      assumedValue: '本地校验与模拟回执在 180ms 内完成并返回结构化字段错误。',
      evidenceGap: '尚无生产后端校验接口的真实 P99 延迟观测。',
      boundRuleId: 'UI-03',
      status: 'open',
      confirmedAt: null,
      boundSnapshotRev: PRO_REV,
    },
  ],
});

const SPATIAL_REV = 'rev-0001';
const SPATIAL_SRC = 'fixture://kaiwu-spatial-showcase/v3.5';

const SPATIAL_ATOMS: AtomRegistry = {
  surface: {
    'atom-sp-bg': atom('atom-sp-bg', '黑曜石画布底', '--kw-bg', '#090B10', null, ['eu-sp-root', 'eu-sp-hero'], SPATIAL_REV, SPATIAL_SRC),
    'atom-sp-surface': atom('atom-sp-surface', '黑曜石卡片表层', '--kw-surface', '#111520', null, ['eu-sp-prism-stage', 'eu-sp-bookmark-deck', 'eu-sp-bento-grid'], SPATIAL_REV, SPATIAL_SRC),
    'atom-sp-border': atom('atom-sp-border', '镜面高光边界', '--kw-border', '#253047', null, ['eu-sp-prism-stage', 'eu-sp-bookmark-deck'], SPATIAL_REV, SPATIAL_SRC),
    'atom-sp-accent': atom('atom-sp-accent', '聚焦电蓝高光', '--kw-accent', '#3B82F6', null, ['eu-sp-prism-stage', 'eu-sp-story-cta', 'eu-sp-dial'], SPATIAL_REV, SPATIAL_SRC),
    'atom-sp-specular': atom('atom-sp-specular', '3D 边缘折射光晕', '--kw-specular', 'rgba(148, 197, 255, 0.28)', null, ['eu-sp-prism-stage', 'eu-sp-bookmark-deck'], SPATIAL_REV, SPATIAL_SRC),
  },
  typography: {
    'atom-sp-ink': atom('atom-sp-ink', '展陈主白文字', '--kw-ink', '#F8FAFC', null, ['eu-sp-root', 'eu-sp-hero', 'eu-sp-bento-grid'], SPATIAL_REV, SPATIAL_SRC),
    'atom-sp-muted': atom('atom-sp-muted', '展陈说明灰', '--kw-ink-muted', '#94A3B8', null, ['eu-sp-prism-proxy-meta'], SPATIAL_REV, SPATIAL_SRC),
  },
  layout: {
    'atom-sp-bento-gap': atom('atom-sp-bento-gap', 'Bento 网格间距', '--kw-bento-gap', 16, 'px', ['eu-sp-bento-grid'], SPATIAL_REV, SPATIAL_SRC),
  },
  motion: {
    'atom-sp-motion-silk': atom('atom-sp-motion-silk', 'Silk 滚动叙事曲线', '--kw-motion-silk', { stiffness: 150, damping: 24, mass: 1.0 }, 'spring', ['eu-sp-hero', 'eu-sp-bookmark-deck'], SPATIAL_REV, SPATIAL_SRC),
  },
  spatial3d: {
    'atom-sp-3d-budget': atom('atom-sp-3d-budget', 'Tier 2 单 Canvas 预算', null, { maxContexts: 1, maxDrawCalls: 24, maxTriangles: 32000, maxSyncDriftPx: 2.0 }, null, ['eu-sp-prism-stage'], SPATIAL_REV, SPATIAL_SRC),
    'atom-sp-3d-fallback': atom('atom-sp-3d-fallback', 'WebGL 失联回退上限', null, { maxFallbackMs: 300 }, 'ms', ['eu-sp-prism-fallback'], SPATIAL_REV, SPATIAL_SRC),
  },
  narrative: {
    'atom-sp-chapters': atom('atom-sp-chapters', '三幕滚动叙事锚点', null, { chapters: ['ch-01', 'ch-02', 'ch-03'], monotonic: true }, null, ['eu-sp-hero', 'eu-sp-ch1', 'eu-sp-ch2'], SPATIAL_REV, SPATIAL_SRC),
  },
  evidence: {
    'ev-sp-manifest': evidence('ev-sp-manifest', SPATIAL_SRC, 'manifest_anchor', 'sha256:seed-spatial-showcase-anchor-v35', ['eu-sp-root', 'eu-sp-prism-stage']),
  },
};

export const FLAGSHIP_SPATIAL_SHOWCASE: EUContractGraph = buildValidatedContract({
  schemaVersion: '3.5.0',
  projectId: 'kaiwu-spatial-showcase',
  revision: SPATIAL_REV,
  title: '旗舰样板 ② · 活体组件与 3D 棱镜叙事舞台',
  activeDomains: ['web', '3d'],
  primaryBranch: 'NARRATIVE_SITE',
  recipeId: 'tactile-editorial',
  rootId: 'eu-sp-root',
  nodes: [
    {
      id: 'eu-sp-root',
      name: '空间叙事展陈根节点',
      level: 'L0',
      parentId: null,
      childrenIds: ['eu-sp-hero', 'eu-sp-spatial-section', 'eu-sp-editorial-section'],
      nodeKind: 'page.narrative_root',
      role: 'document.root',
      templateSlot: 'slot-root',
      rendered: true,
      mutable: 'SLOT_ONLY',
      atomRefs: ['atom-sp-bg', 'atom-sp-ink', 'ev-sp-manifest'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['GN-01', 'WB-01', 'WB-02']),
      assertions: [
        { ruleId: 'GN-01', params: { maxDegree: 7 } },
        { ruleId: 'WB-01', params: { requireMonotonic: true } },
        { ruleId: 'WB-02', params: { maxOverflowPx: 0 } },
      ],
    },
    {
      id: 'eu-sp-hero',
      name: '滚动驱动叙事主视觉',
      level: 'L1',
      parentId: 'eu-sp-root',
      childrenIds: ['eu-sp-ch1', 'eu-sp-ch2', 'eu-sp-story-cta'],
      nodeKind: 'section.scroll_hero',
      role: 'narrative.scroll_hero',
      templateSlot: 'slot-hero',
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-bg', 'atom-sp-ink', 'atom-sp-motion-silk', 'atom-sp-chapters'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-01', 'WB-02']),
      spatial: {
        tier: 'CSS_3D',
        scrollAnchor: { chapterId: 'ch-01', range: [0, 0.45], drive: 'css-scroll' },
        a11yMirror: true,
      },
      componentRef: {
        registryId: '@kaiwu/scroll-story-hero',
        versionRange: '^3.5.0',
        variant: 'editorial',
        paramOverrides: { parallaxDepth: 24, stickySpanVh: 160, chapterCount: 3 },
      },
      assertions: [{ ruleId: 'WB-01', params: { requireMonotonic: true } }],
    },
    {
      id: 'eu-sp-ch1',
      name: '第一幕 · 语义骨架入关',
      level: 'L3',
      parentId: 'eu-sp-hero',
      childrenIds: [],
      nodeKind: 'narrative.chapter',
      role: 'narrative.chapter_card',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-chapters'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-01']),
      assertions: [{ ruleId: 'WB-02', params: { requireVisibleText: true } }],
    },
    {
      id: 'eu-sp-ch2',
      name: '第二幕 · 单 Canvas 物理同步',
      level: 'L3',
      parentId: 'eu-sp-hero',
      childrenIds: [],
      nodeKind: 'narrative.chapter',
      role: 'narrative.chapter_card',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-chapters'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-01']),
      assertions: [{ ruleId: 'WB-02', params: { requireVisibleText: true } }],
    },
    {
      id: 'eu-sp-story-cta',
      name: '跳转至 3D 棱镜舞台按钮',
      level: 'L5',
      parentId: 'eu-sp-hero',
      childrenIds: [],
      nodeKind: 'control.anchor_cta',
      role: 'button.scroll_jump',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-accent'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-02']),
      assertions: [{ ruleId: 'WB-02', params: { requireVisibleText: true } }],
    },
    {
      id: 'eu-sp-spatial-section',
      name: 'Tier 2 空间舞台展区',
      level: 'L1',
      parentId: 'eu-sp-root',
      childrenIds: ['eu-sp-prism-stage'],
      nodeKind: 'section.spatial_stage',
      role: 'region.spatial_stage',
      templateSlot: 'slot-spatial',
      rendered: true,
      mutable: 'SLOT_ONLY',
      atomRefs: [],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['S3D-01', 'S3D-02']),
      assertions: [{ ruleId: 'S3D-01', params: { maxContexts: 1 } }],
    },
    {
      id: 'eu-sp-prism-stage',
      name: '单 Canvas 同步 3D 棱镜舞台',
      level: 'L2',
      parentId: 'eu-sp-spatial-section',
      childrenIds: ['eu-sp-prism-proxy-meta', 'eu-sp-prism-fallback'],
      nodeKind: 'canvas.synced_prism',
      role: '3d_stage',
      templateSlot: 'slot-prism-canvas',
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-surface', 'atom-sp-border', 'atom-sp-accent', 'atom-sp-specular', 'atom-sp-3d-budget', 'ev-sp-manifest'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['S3D-01', 'S3D-02', 'S3D-03', 'S3D-04']),
      spatial: {
        tier: 'DOM_SYNCED_3D',
        scrollAnchor: { chapterId: 'ch-02', range: [0.45, 0.78], drive: 'css-scroll' },
        a11yMirror: true,
        maxDrawCalls: 24,
        maxTriangles: 32000,
        maxSyncDriftPx: 2.0,
      },
      componentRef: {
        registryId: '@kaiwu/synced-prism-stage',
        versionRange: '^3.5.0',
        variant: 'obsidian-prism',
        paramOverrides: { metalness: 0.65, roughness: 0.25, rotationSpeed: 0.6, wireframe: false },
      },
      assertions: [
        { ruleId: 'S3D-01', params: { maxContexts: 1 } },
        { ruleId: 'S3D-02', params: { maxDrawCalls: 24, maxTriangles: 32000 } },
        { ruleId: 'S3D-03', params: { maxSyncDriftPx: 2.0 } },
        { ruleId: 'S3D-04', params: { maxFallbackMs: 300 } },
      ],
    },
    {
      id: 'eu-sp-prism-proxy-meta',
      name: 'DOM Proxy 投影注解面板',
      level: 'L3',
      parentId: 'eu-sp-prism-stage',
      childrenIds: [],
      nodeKind: 'overlay.dom_proxy',
      role: 'a11y.3d_proxy_label',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-muted'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['S3D-03']),
      assertions: [{ ruleId: 'S3D-03', params: { maxSyncDriftPx: 2.0 } }],
    },
    {
      id: 'eu-sp-prism-fallback',
      name: '低 GPU 与失联 2D 矢量回退层',
      level: 'L4',
      parentId: 'eu-sp-prism-stage',
      childrenIds: [],
      nodeKind: 'fallback.vector_prism',
      role: 'fallback.webgl_2d',
      templateSlot: null,
      rendered: true,
      mutable: 'LOCKED',
      atomRefs: ['atom-sp-3d-fallback'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['S3D-04']),
      assertions: [{ ruleId: 'S3D-04', params: { maxFallbackMs: 300 } }],
    },
    {
      id: 'eu-sp-editorial-section',
      name: '触感活体组件展陈矩阵',
      level: 'L1',
      parentId: 'eu-sp-root',
      childrenIds: ['eu-sp-bookmark-deck', 'eu-sp-bento-grid'],
      nodeKind: 'section.editorial_showcase',
      role: 'region.editorial_showcase',
      templateSlot: 'slot-editorial',
      rendered: true,
      mutable: 'OPEN',
      atomRefs: [],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-02']),
      assertions: [{ ruleId: 'WB-02', params: { maxOverflowPx: 0 } }],
    },
    {
      id: 'eu-sp-bookmark-deck',
      name: '浮升 3D 书签卡组',
      level: 'L2',
      parentId: 'eu-sp-editorial-section',
      childrenIds: [],
      nodeKind: 'deck.lifting_bookmarks',
      role: 'deck.lifting_bookmarks',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-surface', 'atom-sp-border', 'atom-sp-specular', 'atom-sp-motion-silk'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-02']),
      spatial: {
        tier: 'CSS_3D',
        a11yMirror: true,
      },
      componentRef: {
        registryId: '@kaiwu/lifting-bookmark-deck',
        versionRange: '^3.5.0',
        variant: 'obsidian',
        paramOverrides: { hoverLift: 14, rotateX: 8, glowAlpha: 0.45 },
      },
      assertions: [{ ruleId: 'WB-02', params: { requireVisibleText: true } }],
    },
    {
      id: 'eu-sp-bento-grid',
      name: 'Bento 活体组件矩阵',
      level: 'L2',
      parentId: 'eu-sp-editorial-section',
      childrenIds: ['eu-sp-dial'],
      nodeKind: 'layout.bento_grid',
      role: 'narrative.bento_grid',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-surface', 'atom-sp-ink', 'atom-sp-bento-gap'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-02']),
      componentRef: {
        registryId: '@kaiwu/bento-reveal-grid',
        versionRange: '^3.5.0',
        variant: 'editorial',
        paramOverrides: { columns: 3, gapPx: 16, staggerMs: 40 },
      },
      assertions: [{ ruleId: 'WB-02', params: { maxOverflowPx: 0 } }],
    },
    {
      id: 'eu-sp-dial',
      name: 'Halo 声学增益旋钮样本',
      level: 'L3',
      parentId: 'eu-sp-bento-grid',
      childrenIds: [],
      nodeKind: 'control.tactile_dial',
      role: 'control.tactile_dial',
      templateSlot: null,
      rendered: true,
      mutable: 'OPEN',
      atomRefs: ['atom-sp-accent'],
      epistemic: makeEpistemic('observed', 'pending', SPATIAL_REV, SPATIAL_SRC, ['WB-02']),
      spatial: {
        tier: 'CSS_3D',
        a11yMirror: true,
      },
      componentRef: {
        registryId: '@kaiwu/halo-gain-dial',
        versionRange: '^3.5.0',
        variant: 'obsidian',
        paramOverrides: { gainDb: 3, auraIntensity: 0.65, tickCount: 24 },
      },
      assertions: [{ ruleId: 'WB-02', params: { requireVisibleText: true } }],
    },
  ],
  edges: [
    {
      edgeId: 'edge-sp-scroll-progress',
      edgeType: 'DRIVES_SCROLL_PROGRESS',
      sourceEuId: 'eu-sp-hero',
      targetEuId: 'eu-sp-prism-stage',
      label: '页面滚动进度单调驱动 3D 棱镜视角',
      evidenceRef: 'ev-sp-manifest',
    },
    {
      edgeId: 'edge-sp-3d-sync',
      edgeType: 'SYNCS_3D_PROXY',
      sourceEuId: 'eu-sp-prism-stage',
      targetEuId: 'eu-sp-prism-proxy-meta',
      label: '单 Canvas 棱镜投影框实时同步 DOM Proxy',
      evidenceRef: 'ev-sp-manifest',
    },
    {
      edgeId: 'edge-sp-cta-jump',
      edgeType: 'TRIGGERS_STATE',
      sourceEuId: 'eu-sp-story-cta',
      targetEuId: 'eu-sp-prism-stage',
      label: '点击主按钮聚焦至 3D 棱镜展区',
      evidenceRef: 'ev-sp-manifest',
    },
    {
      edgeId: 'edge-sp-token-share',
      edgeType: 'SHARES_TOKEN',
      sourceEuId: 'eu-sp-root',
      targetEuId: 'eu-sp-bookmark-deck',
      label: '共享黑曜石/白瓷双模 Token',
      evidenceRef: 'ev-sp-manifest',
    },
  ],
  atoms: SPATIAL_ATOMS,
  opaqueArtifactRefs: [],
  unresolvedRegions: [],
  assumptions: [],
});

export const SEED_PROJECTS: EUContractGraph[] = [
  FLAGSHIP_PRO_WORKBENCH,
  FLAGSHIP_SPATIAL_SHOWCASE,
];

export function cloneSeedProjects(): EUContractGraph[] {
  return SEED_PROJECTS.map((project) => structuredClone(project));
}
