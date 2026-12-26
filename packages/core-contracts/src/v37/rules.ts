import { EUContractGraphSchema } from '../contract.js';
import { hashCanonical } from '../hash.js';
import { ensure, type Scope } from './values.js';
import type {
  Identity, Asset, Source, Finding, Board, Layer, Fps, Track, Timeline, Project,
  Command, Draft, Job, Check, Proof, KnowledgeClaim, KnowledgePin, KnowledgeUse, GraphicProject,
} from './generated.js';

// Compare validated UTC values without losing fractional digits to Date.
function instant(time: string) {
  const utc = time.replace(/(?:Z|\+00:00)$/, '');
  return utc.includes('.') ? utc.replace(/0+$/, '').replace(/\.$/, '') : utc;
}

export function knowledge_claim(v: KnowledgeClaim, s: Scope) {
  ensure(v.audience.includes(s.projectId), 'DENIED');
  ensure(s.authorize('KnowledgeClaim', hashCanonical([s.projectId, v])), 'DENIED');
  ensure(s.authorize('Permission', v.scope), 'DENIED');
  for (const id of v.sourceRefs) ensure(s.authorize('Origin', id), 'DENIED');
  for (const id of [...v.positiveRefs, ...v.negativeRefs]) ensure(s.authorize('Evidence', id), 'DENIED');
  if (v.reviewRef !== undefined) ensure(s.authorize('Review', v.reviewRef), 'DENIED');
  if (v.validTo !== undefined) ensure(instant(v.validFrom) < instant(v.validTo), 'INVALID_SPAN');
  ensure(new Set(v.exceptions).size === v.exceptions.length, 'DUPLICATE_ID');
  const positives = new Set(v.positiveRefs);
  ensure(v.negativeRefs.every(id => !positives.has(id)), 'SAMPLE_CONFLICT');
  ensure(v.sourceRefs.length > 0, 'NEED_EVIDENCE');
  ensure((v.reviewedBy === undefined) === (v.reviewRef === undefined), 'NEED_EVIDENCE');
  ensure(v.reviewedBy !== v.owner, 'DENIED');
  if (v.status === 'PUBLISHED') {
    ensure(v.reviewRef !== undefined && positives.size > 0 && v.negativeRefs.length > 0, 'NEED_EVIDENCE');
  }
  ensure((v.status === 'REVOKED') === (v.revokedAt !== undefined), 'INVALID_STATUS');
}

export function knowledge_use(v: KnowledgeUse, s: Scope) {
  ensure(s.authorize('KnowledgeUse', hashCanonical([s.projectId, v])), 'DENIED');
}

export function knowledge_pin(v: KnowledgePin, s: Scope) {
  ensure(s.authorize('KnowledgePin', hashCanonical([s.projectId, v])), 'DENIED');
  ensure(v.projectRev === s.revision, 'STALE_BASE');
  const uses = new Set<string>();
  for (const item of v.uses) {
    const key = JSON.stringify([item.claimId, item.objectId]);
    ensure(!uses.has(key), 'DUPLICATE_ID');
    uses.add(key);
  }
}

function base(id: string, rev: number, s: Scope) {
  ensure(id === s.projectId, 'DENIED');
  ensure(rev === s.revision, 'STALE_BASE');
}

export function identity(v: Identity, s: Scope) {
  base(v.projectId, v.revision, s);
}

export function successor(previous: Identity, next: Identity) {
  ensure(previous.projectId === next.projectId, 'DENIED');
  ensure(Number.isSafeInteger(next.revision) && next.revision > previous.revision, 'STALE_BASE');
}

export function asset(v: Asset, s: Scope) {
  ensure(s.authorize('Origin', v.sourceRef) && s.authorize('License', v.licenseRef), 'DENIED');
}

export function source(v: Source, s: Scope) {
  ensure(s.authorize('Permission', v.permissionRef), 'DENIED');
  if (v.spanUs) ensure(v.spanUs[0] < v.spanUs[1], 'INVALID_SPAN');
  if (v.region) {
    const [x, y, w, h] = v.region;
    ensure(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1, 'INVALID_REGION');
  }
}

export function finding(v: Finding, s: Scope) {
  if (v.decisionRef !== undefined) ensure(s.authorize('Decision', v.decisionRef), 'DENIED');
  ensure(v.kind !== 'confirmed' || v.decisionRef !== undefined, 'NEED_EVIDENCE');
}

export function board(v: Board, _s: Scope) {
  ensure(v.width > 0 && v.height > 0 && v.dpi > 0, 'INVALID_SIZE');
}

export function layer(v: Layer, _s: Scope) {
  ensure(v.opacity >= 0 && v.opacity <= 1, 'INVALID_OPACITY');
}

export function fps(v: Fps, _s: Scope) {
  ensure(v.num > 0 && v.den > 0, 'INVALID_FPS');
}

export function track(v: Track, _s: Scope) {
  ensure(v.keys.every((key, i) => i === 0 || key.t > v.keys[i - 1]!.t), 'INVALID_TIME');
}

export function timeline(v: Timeline, _s: Scope) {
  ensure(v.tracks.every(t => t.keys.every(k => k.t <= v.durationUs)) &&
    v.markers.every(m => m.atUs <= v.durationUs), 'INVALID_TIME');
}

function euTree(root: string, graph: Scope['eu']) {
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  ensure(graph.rootId === root && nodes.size === graph.nodes.length &&
    EUContractGraphSchema.safeParse(graph).success, 'INVALID_EU');
  const seen = new Set<string>();
  const stack: [string, string | null][] = [[root, null]];
  while (stack.length) {
    const [id, parent] = stack.pop()!;
    const node = nodes.get(id);
    ensure(!!node && !seen.has(id) && node.parentId === parent, 'INVALID_EU');
    seen.add(id);
    for (const child of node.childrenIds) stack.push([child, id]);
  }
  ensure(seen.size === nodes.size, 'INVALID_EU');
  return seen;
}

export function project(v: Project, s: Scope) {
  ensure(s.eu.projectId === s.projectId, 'DENIED');
  const eu = euTree(v.euRoot, s.eu);
  const assets = new Set(v.assets.map(a => a.id));
  const sources = new Set(v.sources.map(a => a.id));
  const findings = new Set(v.findings.map(a => a.id));
  for (const src of v.sources) ensure(assets.has(src.assetId), 'DANGLING_REF');
  for (const f of v.findings) ensure(f.sourceIds.every(id => sources.has(id)), 'DANGLING_REF');
  const layers = new Map(v.layers.map(l => [l.id, l]));
  const listed = new Set<string>();
  for (const b of v.boards) {
    for (const id of b.layerIds) {
      ensure(layers.get(id)?.boardId === b.id, 'DANGLING_REF');
      listed.add(id);
    }
  }
  ensure(listed.size === layers.size, 'DANGLING_REF');
  const done = new Set<string>();
  for (const l of v.layers) {
    ensure(eu.has(l.euId) && l.assetIds.every(id => assets.has(id)) &&
      l.businessRefs.every(id => findings.has(id)), 'DANGLING_REF');
    const path = new Set<string>();
    let cursor = l;
    while (!done.has(cursor.id)) {
      ensure(!path.has(cursor.id), 'LAYER_CYCLE');
      path.add(cursor.id);
      if (cursor.parentId === null) break;
      const parent = layers.get(cursor.parentId);
      ensure(!!parent, 'DANGLING_REF');
      ensure(parent.boardId === l.boardId, 'CROSS_BOARD');
      cursor = parent;
    }
    for (const id of path) done.add(id);
  }
  for (const t of v.timelines) {
    for (const tr of t.tracks) ensure(layers.has(tr.target) || eu.has(tr.target), 'DANGLING_REF');
    for (const m of t.markers) ensure(m.sourceRef === undefined || sources.has(m.sourceRef), 'DANGLING_REF');
  }
}

export function graphic_project(v: GraphicProject, s: Scope) {
  const p = v.project;
  const eu = new Set(s.eu.nodes.map(n => n.id));
  const fields = new Map<string, string>();
  for (const b of v.bindings) {
    ensure(eu.has(b.euId), 'DANGLING_REF');
    fields.set(b.id, b.euId);
  }
  const pending = new Set(p.unresolved);
  const targets = new Set<string>();
  const findings = new Map<string, string>();
  for (const f of p.findings) {
    const anchor = fields.get(f.target);
    ensure(anchor !== undefined, 'DANGLING_REF');
    targets.add(f.target);
    findings.set(f.id, anchor);
    if (f.kind === 'conflict') ensure(pending.has(f.target), 'NEED_EVIDENCE');
  }
  for (const id of pending) ensure(targets.has(id), 'DANGLING_REF');
  const positions = new Set<string>();
  for (const l of p.layers) {
    ensure(!eu.has(l.id), 'DUPLICATE_ID');
    const key = JSON.stringify([l.boardId, l.parentId, l.order]);
    ensure(!positions.has(key), 'DUPLICATE_ORDER');
    positions.add(key);
    for (const id of l.businessRefs) ensure(findings.get(id) === l.euId, 'BUSINESS_MISMATCH');
  }
}

export function command(v: Command, s: Scope) {
  base(v.projectId, v.baseRev, s);
  if (v.approvalRef !== undefined) ensure(s.authorize('Approval', v.approvalRef), 'DENIED');
  ensure(!['COMMIT', 'REQUEST_EXPORT'].includes(v.action) || v.approvalRef !== undefined, 'NEED_EVIDENCE');
}

export function draft(v: Draft, s: Scope) {
  base(v.projectId, v.baseRev, s);
  for (const id of v.evidenceRefs) ensure(s.authorize('Evidence', id), 'DENIED');
  const writes = new Set(v.writeSet);
  ensure(!v.preserve.some(id => writes.has(id)), 'LOCKED_TARGET');
  ensure(v.ops.every(op => writes.has(op.target)), 'DENIED');
}

export function job(v: Job, s: Scope) {
  base(v.projectId, v.baseRev, s);
}

export function check(v: Check, s: Scope) {
  for (const id of v.evidence) ensure(s.authorize('Evidence', id), 'DENIED');
  ensure(v.verdict !== 'PASS' || v.evidence.length > 0, 'NEED_EVIDENCE');
}

export function proof(v: Proof, s: Scope) {
  ensure(v.revision === s.revision, 'STALE_BASE');
  if (v.reviewRef !== undefined) ensure(s.authorize('Review', v.reviewRef), 'DENIED');
}
