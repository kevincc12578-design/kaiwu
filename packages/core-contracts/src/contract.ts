import { z } from 'zod';
import { AssumptionRecordSchema, EpistemicStateSchema } from './epistemic.js';
import { EULevelSchema, EU_LEVEL_HIERARCHY_INVALID, euLevelViolationsByIndex } from './eu-level.js';
import { ContentBriefSchema, FlagshipSemanticsSchema, getFlagshipNodeIssues } from './semantics.js';

export { EULevelSchema, EU_LEVEL_HIERARCHY_INVALID, euLevelIndex, findEuLevelViolations } from './eu-level.js';
export type { EULevel } from './eu-level.js';

export const MutabilitySchema = z.enum(['LOCKED', 'SLOT_ONLY', 'OPEN']);
export type Mutability = z.infer<typeof MutabilitySchema>;

export const SpatialTierSchema = z.enum(['2D', 'CSS_3D', 'DOM_SYNCED_3D', 'SCROLL_STAGE_3D']);
export type SpatialTier = z.infer<typeof SpatialTierSchema>;

export const RenderBudgetTierSchema = z.enum(['shader_single_pass', 'instanced_mesh']);
export type RenderBudgetTier = z.infer<typeof RenderBudgetTierSchema>;

export const DomainIdSchema = z.enum(['uiux', 'web', '3d', 'kit', 'visual', 'motion']);
export type DomainId = z.infer<typeof DomainIdSchema>;

export const BranchIdSchema = z.enum([
  'APP_WORKBENCH',
  'NARRATIVE_SITE',
  'SPATIAL_3D',
  'WIDGET_ASSET',
]);
export type BranchId = z.infer<typeof BranchIdSchema>;

export const RecipeIdSchema = z.enum(['pro-workbench', 'tactile-editorial']);
export type RecipeId = z.infer<typeof RecipeIdSchema>;

export const CausalEdgeTypeSchema = z.enum([
  'TRIGGERS_STATE',
  'RESTORES_FOCUS',
  'FILTERS_VIEW',
  'MODULATES_NEIGHBOR',
  'SCROLLS_INDEPENDENTLY',
  'DRIVES_SCROLL_PROGRESS',
  'SYNCS_3D_PROXY',
  'SHARES_TOKEN',
]);
export type CausalEdgeType = z.infer<typeof CausalEdgeTypeSchema>;

export const FORBIDDEN_TREE_KIND_PREFIXES = [
  'interaction.',
  'event.',
  'state.',
  'edge.',
  'transition.',
] as const;

export const FSMTransitionSchema = z.object({
  on: z.string().min(1),
  guard: z.string().optional(),
  target: z.string().min(1),
  causalEdge: CausalEdgeTypeSchema,
  targetEuId: z.string().min(1),
});
export type FSMTransition = z.infer<typeof FSMTransitionSchema>;

export const FSMContractSchema = z.object({
  initial: z.string().min(1),
  states: z.array(z.string().min(1)).min(1),
  transitions: z.array(FSMTransitionSchema),
});
export type FSMContract = z.infer<typeof FSMContractSchema>;

export const SpatialContractSchema = z.object({
  tier: SpatialTierSchema,
  scrollAnchor: z
    .object({
      chapterId: z.string().min(1),
      range: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
      drive: z.enum(['css-scroll', 'lenis', 'pin']),
    })
    .optional(),
  a11yMirror: z.boolean(),
  maxDrawCalls: z.number().int().positive().optional(),
  maxTriangles: z.number().int().positive().optional(),
  maxSyncDriftPx: z.number().positive().optional(),
  renderBudgetTier: RenderBudgetTierSchema.optional(),
});
export type SpatialContract = z.infer<typeof SpatialContractSchema>;

export const ParamValueSchema = z.union([z.number(), z.string(), z.boolean()]);
export type ParamValue = z.infer<typeof ParamValueSchema>;

export const ComponentRefContractSchema = z.object({
  registryId: z.string().min(1),
  versionRange: z.string().min(1),
  variant: z.string().min(1),
  paramOverrides: z.record(ParamValueSchema),
});
export type ComponentRefContract = z.infer<typeof ComponentRefContractSchema>;

export const NodeAssertionSchema = z.object({
  ruleId: z.string().min(1),
  params: z.record(z.union([z.number(), z.string(), z.boolean(), z.array(z.string())])),
});
export type NodeAssertion = z.infer<typeof NodeAssertionSchema>;

export const EUContractNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  level: EULevelSchema,
  parentId: z.string().nullable(),
  childrenIds: z.array(z.string()),
  nodeKind: z.string().min(1),
  role: z.string().min(1),
  templateSlot: z.string().nullable(),
  rendered: z.boolean(),
  mutable: MutabilitySchema,
  atomRefs: z.array(z.string()),
  epistemic: EpistemicStateSchema,
  fsm: FSMContractSchema.optional(),
  spatial: SpatialContractSchema.optional(),
  componentRef: ComponentRefContractSchema.optional(),
  assertions: z.array(NodeAssertionSchema),
  contentBrief: ContentBriefSchema.optional(),
});
export type EUContractNode = z.infer<typeof EUContractNodeSchema>;

export const ReplayPlanStepSchema = z.object({
  selector: z.string().min(1).optional(),
  action: z.enum(['click', 'hover', 'input', 'keypress', 'drag']),
  inputValue: z.string().optional(),
  key: z.string().optional(),
  dragDelta: z.object({ dx: z.number(), dy: z.number() }).optional(),
  expectAttr: z.string().min(1).optional(),
  expectAttrValue: z.string().optional(),
  expectTextDelta: z.boolean().optional(),
});
export type ReplayPlanStep = z.infer<typeof ReplayPlanStepSchema>;

export const ReplayPlanSchema = z.object({ steps: z.array(ReplayPlanStepSchema).min(1).max(8) });
export type ReplayPlan = z.infer<typeof ReplayPlanSchema>;

export const CausalEdgeSchema = z.object({
  edgeId: z.string().min(1),
  edgeType: CausalEdgeTypeSchema,
  sourceEuId: z.string().min(1),
  targetEuId: z.string().min(1),
  label: z.string().min(1),
  evidenceRef: z.string().nullable(),
  replayPlan: ReplayPlanSchema.optional(),
});
export type CausalEdge = z.infer<typeof CausalEdgeSchema>;

export const AtomEntrySchema = z.object({
  atomId: z.string().min(1),
  name: z.string().min(1),
  cssVar: z.string().nullable(),
  value: z.union([z.string(), z.number(), z.boolean(), z.record(z.unknown())]),
  unit: z.string().nullable(),
  usedBy: z.array(z.string()),
  epistemic: EpistemicStateSchema,
});
export type AtomEntry = z.infer<typeof AtomEntrySchema>;

export const EvidenceEntrySchema = z.object({
  atomId: z.string().min(1),
  sourceRef: z.string().min(1),
  kind: z.enum(['runtime_dom', 'runtime_webgl', 'ast_static', 'manifest_anchor', 'human_signoff']),
  digest: z.string().min(1),
  usedBy: z.array(z.string()),
});
export type EvidenceEntry = z.infer<typeof EvidenceEntrySchema>;

export const AtomRegistrySchema = z.object({
  surface: z.record(AtomEntrySchema),
  typography: z.record(AtomEntrySchema),
  layout: z.record(AtomEntrySchema),
  motion: z.record(AtomEntrySchema),
  spatial3d: z.record(AtomEntrySchema),
  narrative: z.record(AtomEntrySchema),
  evidence: z.record(EvidenceEntrySchema),
});
export type AtomRegistry = z.infer<typeof AtomRegistrySchema>;

export const UnresolvedRegionSchema = z.object({
  regionId: z.string().min(1),
  sourceRef: z.string().min(1),
  reason: z.string().min(1),
  blocksRelease: z.boolean(),
});
export type UnresolvedRegion = z.infer<typeof UnresolvedRegionSchema>;

export const ProjectIdSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{1,63}$/);
const graphObject = z.object({
  schemaVersion: z.enum(['3.5.0', '3.6.0']),
  projectId: ProjectIdSchema,
  revision: z.string().min(1),
  title: z.string().min(1),
  activeDomains: z.array(DomainIdSchema).min(1),
  primaryBranch: BranchIdSchema,
  recipeId: RecipeIdSchema,
  rootId: z.string().min(1),
  nodes: z.array(EUContractNodeSchema).min(1),
  edges: z.array(CausalEdgeSchema),
  atoms: AtomRegistrySchema,
  opaqueArtifactRefs: z.array(z.string()),
  unresolvedRegions: z.array(UnresolvedRegionSchema),
  assumptions: z.array(AssumptionRecordSchema),
  flagshipSemantics: FlagshipSemanticsSchema.optional(),
});

const refinedGraph = graphObject.superRefine((graph, ctx) => {
  const issue = (path: Array<string | number>, message: string) => ctx.addIssue({ code: 'custom', path, message });
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const atoms = new Map(Object.values(graph.atoms).flatMap((section) => Object.entries(section)));
  if (nodes.get(graph.rootId)?.parentId !== null) issue(['rootId'], 'The root must name an existing parentless EU.');
  for (const [index, { reason }] of euLevelViolationsByIndex(graph)) {
    ctx.addIssue({ code: 'custom', path: ['nodes', index, 'level'], message: reason, params: { code: EU_LEVEL_HIERARCHY_INVALID } });
  }
  for (const [i, node] of graph.nodes.entries()) {
    if (node.childrenIds.length > 7) issue(['nodes', i, 'childrenIds'], 'An EU can have at most seven children.');
    for (const [j, transition] of (node.fsm?.transitions ?? []).entries()) {
      if (transition.causalEdge === 'DRIVES_SCROLL_PROGRESS') {
        issue(['nodes', i, 'fsm', 'transitions', j, 'causalEdge'], 'Scroll progress belongs on a graph edge.');
      }
    }
    for (const [j, id] of node.atomRefs.entries()) {
      if (!atoms.get(id)?.usedBy.includes(node.id)) issue(['nodes', i, 'atomRefs', j], `Atom ${id} must list ${node.id} in usedBy.`);
    }
  }
  for (const [i, edge] of graph.edges.entries()) {
    if (!nodes.has(edge.sourceEuId)) issue(['edges', i, 'sourceEuId'], 'Edge source must be an existing EU.');
    if (!nodes.has(edge.targetEuId)) issue(['edges', i, 'targetEuId'], 'Edge target must be an existing EU.');
  }
  for (const [section, entries] of Object.entries(graph.atoms)) {
    for (const [id, atom] of Object.entries(entries)) {
      for (const [i, euId] of atom.usedBy.entries()) {
        const node = nodes.get(euId);
        if (!node || (section !== 'evidence' && !node.atomRefs.includes(id))) {
          issue(['atoms', section, id, 'usedBy', i], `EU ${euId} must exist and reference atom ${id} when required.`);
        }
      }
    }
  }
  if (graph.schemaVersion === '3.6.0' && graph.flagshipSemantics) {
    for (const [index, node] of graph.nodes.entries()) {
      for (const { path, message } of getFlagshipNodeIssues(node, index)) issue(path, message);
    }
    for (const [index, { slotEuId }] of graph.flagshipSemantics.slotComposition.entries()) {
      if (!nodes.get(slotEuId)?.rendered) {
        issue(['flagshipSemantics', 'slotComposition', index, 'slotEuId'], `Slot ${slotEuId} must name a rendered EU.`);
      }
    }
  }
});
// Keep field access available to callers that reuse an individual graph field schema.
export const EUContractGraphSchema = Object.assign(refinedGraph, { shape: graphObject.shape });
export type EUContractGraph = z.infer<typeof EUContractGraphSchema>;

export const PatchActorRoleSchema = z.enum(['patch_agent', 'gate_admin', 'human']);
export type PatchActorRole = z.infer<typeof PatchActorRoleSchema>;

export const StylePatchSchema = z.object({
  targetEuId: z.string().min(1),
  css: z.string().min(1).max(32_768),
});
export type StylePatch = z.infer<typeof StylePatchSchema>;

export const ChangeInputEUSchema = z.object({
  projectId: ProjectIdSchema,
  expectedBaseRevision: z.string().min(1),
  writeSet: z.array(z.string().min(1)),
  impactRefs: z.array(z.string()),
  advisoryReferences: z.array(
    z.object({
      refId: z.string().min(1),
      role: z.enum(['style_example', 'motion_example', 'layout_hint']),
      binding: z.literal('advisory'),
    }),
  ),
  nodePatches: z.array(
    z.object({
      op: z.enum(['add', 'update', 'remove']),
      nodeId: z.string().min(1),
      node: EUContractNodeSchema.optional(),
      partial: EUContractNodeSchema.pick({
        name: true,
        role: true,
        componentRef: true,
        fsm: true,
        spatial: true,
        assertions: true,
        atomRefs: true,
      })
        .strict()
        .partial()
        .optional(),
    }),
  ),
  atomPatches: z.array(
    z.object({
      section: z.enum(['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative']),
      atomId: z.string().min(1),
      value: z.union([z.string(), z.number(), z.boolean(), z.record(z.unknown())]),
    }),
  ),
  actorRole: PatchActorRoleSchema.default('patch_agent'),
  stylePatches: z.array(StylePatchSchema).default([]),
  edgePatches: z.array(z.object({
    op: z.enum(['add', 'update', 'remove']),
    edgeId: z.string().min(1),
    edge: CausalEdgeSchema.optional(),
  })).default([]),
});
export type ChangeInputEU = z.input<typeof ChangeInputEUSchema>;

export const SparseDeltaLedgerSchema = z.object({
  baseRevision: z.string().min(1),
  nextRevision: z.string().min(1),
  changedIds: z.array(z.string()),
  lostIds: z.array(z.string()),
  derivedIds: z.array(z.string()),
  unresolvedIds: z.array(z.string()),
  preservedLockedIds: z.array(z.string()),
  opaquePreservedRefs: z.array(z.string()),
});
export type SparseDeltaLedger = z.infer<typeof SparseDeltaLedgerSchema>;
