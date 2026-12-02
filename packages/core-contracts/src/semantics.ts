import { z } from 'zod';
import type { EUContractGraph, EUContractNode } from './contract.js';
import { EU_LEVEL_HIERARCHY_INVALID, findEuLevelViolations } from './eu-level.js';
import type { SemanticContentPayload } from './semantic-content-payload.js';

export type { SemanticContentPayload } from './semantic-content-payload.js';

export const STANDARD_SEMANTIC_NODE_KINDS = [
  'workspace.shell',
  'chrome.topbar', 'chrome.brand', 'chrome.nav', 'chrome.search', 'chrome.action',
  'workbench.stage', 'workbench.kpi_strip', 'workbench.focal_metric', 'workbench.chart_panel',
  'workbench.timeline_board', 'workbench.feed_list', 'workbench.inspector_panel', 'workbench.report_panel',
  'narrative.stage', 'narrative.hero', 'narrative.chapter', 'narrative.manifesto',
  'narrative.specimen_grid', 'narrative.specimen_card', 'narrative.comparison_deck',
  'spatial.webgl_stage', 'spatial.dom_proxy', 'spatial.parameter_console', 'spatial.fallback_stage',
  'overlay.dialog', 'overlay.drawer',
  'feedback.toast', 'feedback.status_bar',
] as const;

export const DISALLOWED_LEGACY_NODE_KINDS = [
  'region.semantic', 'semantic.group', 'semantic.button', 'product', 'territory', 'region',
] as const;
const legacyNodeKinds = new Set<string>(DISALLOWED_LEGACY_NODE_KINDS);

export const ContentDensitySchema = z.enum(['hero', 'editorial', 'dense_data', 'ambient']);
export const VisualPrioritySchema = z.enum(['focal', 'primary', 'secondary', 'chrome']);

export const ContentBriefSchema = z.object({
  intent: z.string().min(4),
  domainEntities: z.array(z.string().min(1)).default([]),
  density: ContentDensitySchema.default('editorial'),
  visualPriority: VisualPrioritySchema.default('primary'),
  dataBindingKey: z.string().min(1).optional(),
  lockRationale: z.string().min(4).optional(),
  upgradeNotes: z.string().min(4).optional(),
});
export type ContentBrief = z.infer<typeof ContentBriefSchema>;

export const SlotCompositionEntrySchema = z.object({
  slotEuId: z.string().min(1),
  primitiveId: z.string().regex(/^@kaiwu\/[a-z0-9-]+$/),
  role: z.string().min(1),
});

export const FlagshipSemanticsSchema = z.object({
  domain: z.string().min(2),
  audience: z.string().min(2),
  narrativeArc: z.array(z.string().min(4)).min(2).max(8),
  artDirectionThesis: z.string().min(8),
  contentQualityBar: z.object({
    minInteractiveFlows: z.number().int().min(1),
    minDistinctStates: z.number().int().min(2),
    supportsMultiPalette: z.boolean(),
    supportsDualTheme: z.boolean(),
    supportsLayoutFlip: z.boolean(),
  }),
  slotComposition: z.array(SlotCompositionEntrySchema).default([]),
});
export type FlagshipSemantics = z.infer<typeof FlagshipSemanticsSchema>;

export function extractSemanticContent(contract: EUContractGraph): SemanticContentPayload {
  const { narrative } = contract.atoms;
  const flagship = contract.flagshipSemantics;
  return {
    title: contract.title,
    ...(flagship && { domain: flagship.domain, artDirectionThesis: flagship.artDirectionThesis }),
    narrativeAtoms: Object.fromEntries(
      Object.keys(narrative).sort().map((atomId) => [atomId, narrative[atomId]!.value]),
    ),
    nodeBriefs: Object.fromEntries(contract.nodes.flatMap(({ id, name, contentBrief, mutable }) => {
      if (!contentBrief) return [];
      const { intent, dataBindingKey } = contentBrief;
      return [[id, { name, intent, ...(dataBindingKey !== undefined && { dataBindingKey }), mutable }] as const];
    })),
  };
}

const count = z.number().int().nonnegative();
export const SemanticHealthSchema = z.object({
  ok: z.boolean(),
  score: z.number().int().min(0).max(100),
  issues: z.array(z.object({
    code: z.string(),
    path: z.string(),
    message: z.string(),
    severity: z.enum(['error', 'warning']),
  })),
  stats: z.object({
    euCount: count,
    briefedEuCount: count,
    lockedCount: count,
    lockedWithRationaleCount: count,
    replayableEdgeCount: count,
    disallowedKinds: z.array(z.string()),
    slotCompositionCount: count,
    hasVisualDomain: z.boolean(),
    hasFlagshipSemantics: z.boolean(),
    levelViolationCount: count,
  }),
});
export type SemanticHealth = z.infer<typeof SemanticHealthSchema>;

type SemanticDiagnostic = { code: string; path: Array<string | number>; message: string };

/** Shared by graph parsing and the semantic audit. */
export function getFlagshipNodeIssues(node: EUContractNode, index: number): SemanticDiagnostic[] {
  const issues: SemanticDiagnostic[] = [];
  if (node.mutable === 'LOCKED' && !node.contentBrief?.lockRationale) {
    issues.push({
      code: 'MISSING_LOCK_RATIONALE', path: ['nodes', index, 'contentBrief', 'lockRationale'],
      message: `Locked EU ${node.id} requires a lock rationale.`,
    });
  }
  if (legacyNodeKinds.has(node.nodeKind)) {
    issues.push({
      code: 'DISALLOWED_LEGACY_NODE_KIND', path: ['nodes', index, 'nodeKind'],
      message: `EU ${node.id} uses the legacy nodeKind "${node.nodeKind}".`,
    });
  }
  const { spatial } = node;
  if (node.rendered && (spatial?.tier === 'DOM_SYNCED_3D' || spatial?.tier === 'SCROLL_STAGE_3D') && !spatial.renderBudgetTier) {
    issues.push({
      code: 'MISSING_RENDER_BUDGET_TIER', path: ['nodes', index, 'spatial', 'renderBudgetTier'],
      message: `Rendered GPU EU ${node.id} requires a render budget tier.`,
    });
  }
  return issues;
}

function reportIfMissing(passed: boolean, code: string, path: string, message: string): SemanticDiagnostic[] {
  return passed ? [] : [{ code, path: [path], message }];
}

export function auditContractSemantics(
  contract: EUContractGraph,
  { strict = false }: { strict?: boolean } = {},
): SemanticHealth {
  const { nodes, edges, flagshipSemantics } = contract;
  const locked = nodes.filter(({ mutable }) => mutable === 'LOCKED');
  const levelViolations = findEuLevelViolations(contract);
  const stats = {
    euCount: nodes.length,
    briefedEuCount: nodes.filter(({ contentBrief }) => contentBrief !== undefined).length,
    lockedCount: locked.length,
    lockedWithRationaleCount: locked.filter(({ contentBrief }) => Boolean(contentBrief?.lockRationale)).length,
    replayableEdgeCount: edges.filter(({ replayPlan }) => (replayPlan?.steps.length ?? 0) > 0).length,
    disallowedKinds: [...new Set(nodes.map(({ nodeKind }) => nodeKind).filter((kind) => legacyNodeKinds.has(kind)))].sort(),
    slotCompositionCount: flagshipSemantics?.slotComposition.length ?? 0,
    hasVisualDomain: contract.activeDomains.includes('visual'),
    hasFlagshipSemantics: flagshipSemantics !== undefined,
    levelViolationCount: levelViolations.length,
  };

  const nodeIssues = nodes.flatMap(getFlagshipNodeIssues);
  const checks = [
    reportIfMissing(contract.schemaVersion === '3.6.0', 'SCHEMA_VERSION', 'schemaVersion', 'Expected schemaVersion 3.6.0.'),
    reportIfMissing(stats.hasVisualDomain, 'MISSING_VISUAL_DOMAIN', 'activeDomains', 'Activate the visual domain.'),
    reportIfMissing(stats.hasFlagshipSemantics, 'MISSING_FLAGSHIP_SEMANTICS', 'flagshipSemantics', 'Declare flagship semantics.'),
    nodeIssues.filter(({ code }) => code === 'DISALLOWED_LEGACY_NODE_KIND'),
    nodes.flatMap(({ id, rendered, contentBrief }, index) => rendered && !contentBrief ? [{
      code: 'MISSING_CONTENT_BRIEF', path: ['nodes', index, 'contentBrief'],
      message: `Rendered EU ${id} requires a content brief.`,
    }] : []),
    [
      ...reportIfMissing(stats.lockedCount >= 2, 'LOCKED_EU_COUNT', 'nodes', `Expected at least 2 locked EUs, found ${stats.lockedCount}.`),
      ...nodeIssues.filter(({ code }) => code === 'MISSING_LOCK_RATIONALE'),
    ],
    reportIfMissing(stats.replayableEdgeCount >= 3, 'REPLAYABLE_EDGE_COUNT', 'edges',
      `Expected at least 3 edges with replay plans, found ${stats.replayableEdgeCount}.`),
    nodeIssues.filter(({ code }) => code === 'MISSING_RENDER_BUDGET_TIER'),
  ];
  const severity = strict ? 'error' : 'warning';
  const issues: SemanticHealth['issues'] = checks.flat().map(
    ({ path, ...issue }) => ({ ...issue, path: path.join('.'), severity }),
  );
  const nodeIndices = new Map(nodes.map(({ id }, index) => [id, index]));
  for (const { nodeId, reason } of levelViolations) {
    issues.push({
      code: EU_LEVEL_HIERARCHY_INVALID, path: `nodes.${nodeIndices.get(nodeId)!}.level`, message: reason, severity: 'error',
    });
  }
  const passed = checks.filter((failures) => failures.length === 0).length;
  const score = Math.round(100 * passed / checks.length);
  return {
    ok: issues.every(({ severity }) => severity !== 'error'),
    score: levelViolations.length === 0 ? score : Math.min(score, 99),
    issues,
    stats,
  };
}
