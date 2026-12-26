import { canonicalJson, hashCanonical } from './hash.js';
import type { Finding, Source } from './v37/generated.js';
import { ensure, WireError, type Scope } from './v37/values.js';
import { schemas, type BriefCatalog, type BriefReceipt, type MediaBrief,
  type Observation, type Suggestion } from './v37/media-brief.generated.js';

export type { BusinessField, BriefCatalog, BriefReceipt, BriefRequest, MediaBrief,
  MediaContent, Observation, Suggestion } from './v37/media-brief.generated.js';

function parse(raw: string): unknown {
  try { return JSON.parse(raw); } catch { throw new WireError('INVALID_WIRE'); }
}

function freeze(value: unknown) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
}

type Region = NonNullable<Source['region']>;
function inside([x,y,w,h]: Region, [a,b,c,d]: Region) {
  return x >= a && y >= b && x+w > x && y+h > y && x+w <= a+c && y+h <= b+d;
}

function excerpt(o: Observation, r: BriefReceipt, src: Source,
  asset: BriefCatalog['assets'][number], scope: Scope): Source {
  const v = o.content;
  ensure(r.target === v.target && r.sourceId === v.sourceId && src.assetId === v.assetId &&
    r.assetId === asset.id && r.sha256 === asset.sha256 && v.sha256 === asset.sha256, 'NEED_EVIDENCE');
  ensure(scope.authorize('Evidence', r.id), 'DENIED');
  const [a,b] = v.spanUs;
  const [start,end] = r.spanUs;
  ensure(start <= a && a < b && b <= end, 'INVALID_SPAN');
  ensure(!src.spanUs || (src.spanUs[0] <= start && end <= src.spanUs[1]), 'DENIED');
  if (src.track === 'video') {
    ensure(asset.mime.startsWith('video/') && !r.opinion && !v.indices &&
      r.framePtsUs.some(p => a <= p && p < b) && !!r.region, 'NEED_EVIDENCE');
    ensure(inside(r.region, src.region ?? [0,0,1,1]), 'DENIED');
    ensure(!!v.region && inside(v.region, r.region), 'INVALID_REGION');
    ensure(v.tone === 'statement' || v.tone === 'uncertain', 'INVALID_WIRE');
  } else {
    ensure(src.track === 'audio' && r.hasAudio && !src.region && !v.region && !r.region, 'NEED_EVIDENCE');
    if (asset.mime.startsWith('audio/')) {
      ensure(canonicalJson(r.opinion) === canonicalJson(v) && !!v.indices?.length, 'NEED_EVIDENCE');
    } else {
      ensure(asset.mime.startsWith('video/') && !r.opinion && !v.indices, 'NEED_EVIDENCE');
    }
  }
  return { ...src, id: o.id, spanUs: v.spanUs, ...(v.region ? {region:v.region} : {}) };
}

function finding(kind: Finding['kind'], target: string, sourceIds: string[], value: string|null): Finding {
  return { id: hashCanonical(['B04', kind, target, sourceIds]), target, sourceIds, kind, value };
}

function indexed<T extends { id: string }>(items: readonly T[]) {
  return new Map(items.map(item => [item.id, item]));
}

const blank = (s: string) => /^\p{White_Space}*$/u.test(s);

/** Pure I04 projection. Supply the catalog from the project service, never the incoming JSON. */
export function buildMediaBrief(raw: string, catalog: BriefCatalog, scope: Scope): MediaBrief {
  const schema = schemas(scope);
  const input = schema.BriefRequest.safeParse(parse(raw));
  ensure(input.success, 'INVALID_WIRE');
  const request = input.data;
  const checked = schema.BriefCatalog.safeParse(catalog);
  ensure(checked.success, 'INVALID_WIRE');
  const c = checked.data;
  ensure(canonicalJson(request.identity) === canonicalJson(c.identity) &&
    c.pin.inputRoot === request.identity.inputRoot, 'RECHECK_REQUIRED');
  ensure(request.observations.length > 0 && request.observations.length === c.receipts.length, 'NEED_EVIDENCE');

  const fields = indexed(c.fields), grants = indexed(c.sources);
  const assets = indexed(c.assets), receipts = indexed(c.receipts);
  const groups = new Map<string, Observation[]>();
  const eligible = new Set<string>();
  const sources: Source[] = [], findings: Finding[] = [], suggestions: Suggestion[] = [];
  for (const o of request.observations) {
    const v = o.content;
    const field = fields.get(v.target), receipt = receipts.get(o.id);
    const src = grants.get(v.sourceId), asset = assets.get(v.assetId);
    ensure(!!field && !!receipt && !!src && !!asset, 'DANGLING_REF');
    ensure(!grants.has(o.id), 'DUPLICATE_ID');
    sources.push(excerpt(o, receipt, src, asset, scope));
    if (receipt.canSuggest && src.track === 'audio') eligible.add(o.id);
    ensure(!blank(v.quote) && (v.value === null || !blank(v.value)), 'INVALID_WIRE');
    ensure(!field.allowedValues || v.value === null || field.allowedValues.includes(v.value), 'INVALID_BUSINESS_VALUE');
    const observed = v.tone === 'statement' || v.tone === 'correction' ? v.value : null;
    findings.push(finding('observed', v.target, [o.id], observed));
    const rows = groups.get(v.target) ?? [];
    rows.push(o);
    groups.set(v.target, rows);
  }

  for (const {id, objectId, current} of c.fields) {
    const rows = groups.get(id);
    if (!rows) continue;
    const sourceIds = rows.map(o => o.id);
    const corrections = new Set<string>(), statements = new Set<string>(), excluded = new Set<string>();
    const values = new Set<string>();
    if (current !== null) values.add(current);
    let conflict = false;
    for (const { id: ref, content: { tone, value } } of rows) {
      conflict ||= tone !== 'statement' || value === null;
      if (value === null) continue;
      values.add(value);
      if (tone === 'negation') excluded.add(value);
      if (!eligible.has(ref)) continue;
      if (tone === 'correction') corrections.add(value);
      if (tone === 'statement') statements.add(value);
    }
    // A hold or an incomplete correction cannot revive a prior statement.
    const options = conflict ? corrections : statements;
    const [only] = options;
    const candidate = options.size === 1 && only && !excluded.has(only) ? only : null;
    findings.push(finding('inferred', id, sourceIds, candidate));
    if (conflict || values.size > 1) findings.push(finding('conflict', id, sourceIds, null));
    suggestions.push({ id, objectId, sourceIds, current, candidate, decision: 'needs_confirmation' });
  }
  const result = schema.MediaBrief.safeParse({
    request, pinHash: hashCanonical(c.pin).slice('sha256:'.length),
    sources, findings, suggestions, unresolved: suggestions.map(f => f.id),
  });
  ensure(result.success, 'INVALID_WIRE');
  freeze(result.data);
  return result.data;
}

/** Recheck current grants and compare with the separately retained original. */
export function reopenMediaBrief(saved: string, original: string, catalog: BriefCatalog, scope: Scope): MediaBrief {
  const expected = buildMediaBrief(original, catalog, scope);
  const actual = schemas(scope).MediaBrief.safeParse(parse(saved));
  ensure(actual.success, 'INVALID_WIRE');
  ensure(canonicalJson(actual.data) === canonicalJson(expected), 'RECHECK_REQUIRED');
  return expected;
}
