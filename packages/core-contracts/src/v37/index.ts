import { schemas, type Wire, type FieldBinding, type GraphicProject } from './generated.js';
import { ensure, WireError, type Scope } from './values.js';
import { canonicalJson } from '../hash.js';
import { buildMediaBrief, type BriefCatalog } from '../media-brief.js';
export type * from './generated.js';
export { WireError, type Scope } from './values.js';
export { successor } from './rules.js';

function freeze(value: unknown) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
}

export function decode<K extends keyof Wire>(kind: K, raw: string, scope: Scope): Wire[K] {
  const schema = schemas(scope);
  if (!Object.hasOwn(schema, kind)) throw new WireError('INVALID_WIRE');
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new WireError('INVALID_WIRE');
  }
  const result = schema[kind].safeParse(value);
  if (!result.success) throw new WireError('INVALID_WIRE');
  freeze(result.data);
  return result.data as Wire[K];
}

/** Rebuild B04 from trusted inputs. The service separately checks the revision's document hash. */
export function reopenGraphicBrief(raw: string, original: string, catalog: BriefCatalog,
  bindings: readonly FieldBinding[], scope: Scope): GraphicProject {
  const doc = decode('GraphicProject', raw, scope);
  const brief = buildMediaBrief(original, catalog, scope);
  const p = doc.project;
  const owners = new Map(catalog.fields.map(f => [f.id, f.objectId]));
  ensure(canonicalJson(doc.bindings) === canonicalJson(bindings) &&
    bindings.every(b => owners.get(b.id) === b.objectId) &&
    p.pinHash === brief.pinHash &&
    canonicalJson([p.identity, p.assets, p.sources, p.findings, p.unresolved]) ===
    canonicalJson([brief.request.identity, catalog.assets, brief.sources, brief.findings, brief.unresolved]),
  'RECHECK_REQUIRED');
  return doc;
}
