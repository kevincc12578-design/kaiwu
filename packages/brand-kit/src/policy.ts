import { canonicalJson, sha256Hex, type v37 } from '@kaiwu/core-contracts';
import { ensure, hash, id, nat, time, type Scope } from '@kaiwu/core-contracts/values';
type Asset = v37.Asset;

export interface BrandInput {
  id: string;
  name: string;
  logoId: string;
  logoHash: string;
  minWidthPx: number;
  clearSpacePx: number;
  primary: string;
  font: string;
  licenseRef: string;
  usage: string;
  expiresAt: string;
}

export interface BrandVersion extends BrandInput {
  version: number;
  projectId: string;
  baseRev: number;
  logoLicenseRef: string;
  logoWidth: number;
  logoHeight: number;
  assetDigest: string;
}

// Supply only current, byte-verified B06 selections and independent host permissions.
// permits must check the entire combination (including font, purpose and duration).
export interface BrandContext extends Pick<Scope, 'projectId' | 'revision' | 'authorize'> {
  readonly logos: readonly {
    projectId: string; baseRev: number; asset: Asset; width: number; height: number;
  }[];
  readonly canWrite: boolean;
  permits(brand: Readonly<BrandVersion>): boolean;
}

const digest = (value: unknown) => sha256Hex(canonicalJson(value));
const keys = ['id','name','logoId','logoHash','minWidthPx','clearSpacePx','primary','font',
  'licenseRef','usage','expiresAt','version','projectId','baseRev','logoLicenseRef',
  'logoWidth','logoHeight','assetDigest'];

function validate(b: BrandVersion) {
  ensure(Object.keys(b).length === keys.length && keys.every(k => Object.hasOwn(b,k)), 'INVALID_BRAND');
  for (const s of [b.projectId,b.id,b.logoId,b.licenseRef,b.logoLicenseRef]) id.parse(s);
  for (const s of [b.name,b.font,b.usage]) {
    ensure(typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= 256 &&
      !/[\p{Cc}\p{Cs}]/u.test(s), 'INVALID_TEXT');
  }
  for (const n of [b.version,b.logoWidth,b.logoHeight]) ensure(nat.parse(n) > 0, 'INVALID_SIZE');
  for (const n of [b.minWidthPx,b.clearSpacePx]) {
    ensure(Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER, 'INVALID_SIZE');
  }
  ensure(typeof b.primary === 'string' && /^#[0-9a-f]{6}$/i.test(b.primary), 'INVALID_COLOR');
  hash.parse(b.logoHash);
  hash.parse(b.assetDigest);
  nat.parse(b.baseRev);
  time.parse(b.expiresAt);
}

function logo(c: BrandContext, input: BrandInput) {
  const matches = c.logos.filter(l => l.projectId === c.projectId && l.asset.id === input.logoId);
  const l = matches[0];
  ensure(matches.length === 1 && !!l && nat.parse(l.baseRev) <= nat.parse(c.revision) &&
    l.asset.sha256 === input.logoHash && l.asset.mime === 'image/png' &&
    nat.parse(l.asset.bytes) > 0, 'LOGO_CHANGED');
  return l!;
}

function check(c: BrandContext, b: BrandVersion, now: number) {
  const l = logo(c,b);
  const a = l.asset;
  ensure(b.projectId === c.projectId && b.baseRev <= c.revision &&
    b.logoWidth === l.width && b.logoHeight === l.height && b.logoLicenseRef === a.licenseRef &&
    b.assetDigest === digest(a), 'LOGO_CHANGED');
  ensure(Number.isFinite(now), 'INVALID_TIME');
  if (a.retentionUntil !== undefined)
    ensure(now < Date.parse(time.parse(a.retentionUntil)), 'LOGO_EXPIRED');
  ensure(now < Date.parse(b.expiresAt), 'LICENSE_EXPIRED');
  ensure(c.authorize('Origin',id.parse(a.sourceRef)) === true &&
    c.authorize('License',a.licenseRef) === true && c.authorize('License',b.licenseRef) === true &&
    Array.isArray(a.scope) && a.scope.length > 0 && new Set(a.scope).size === a.scope.length &&
    a.scope.every(s => c.authorize('Permission',id.parse(s)) === true) &&
    c.permits(Object.freeze(b)) === true, 'DENIED');
}

// Local draft history only. The checksum detects damage, never confers approval.
export function readBrands(c: BrandContext, raw: unknown): BrandVersion[] {
  id.parse(c.projectId);
  if (raw === undefined) return [];
  try {
    if (typeof raw !== 'string') throw Error();
    const {schema,projectId,versions,checksum} = JSON.parse(raw);
    const data = {schema,projectId,versions};
    if (schema !== 'brand-library/1' || projectId !== c.projectId || !Array.isArray(versions) ||
      checksum !== digest(data) || raw !== canonicalJson({...data,checksum})) throw Error();
    const heads = new Map<string,number>();
    for (const b of versions) {
      validate(b);
      if (b.projectId !== projectId || b.version !== (heads.get(b.id) ?? 0) + 1) throw Error();
      heads.set(b.id,b.version);
    }
    return versions;
  } catch {
    throw Error('DAMAGED_LIBRARY');
  }
}

export function saveBrand(c: BrandContext, raw: unknown, input: BrandInput, expectedVersion: number,
  now = Date.now()): string {
  ensure(c.canWrite === true, 'DENIED');
  const versions = readBrands(c,raw);
  const prior = versions.filter(b => b.id === input.id).at(-1);
  ensure((prior?.version ?? 0) === expectedVersion && (!prior || prior.baseRev <= c.revision), 'STALE_BASE');
  const l = logo(c,input);
  const b = {...input, version:expectedVersion+1, projectId:c.projectId, baseRev:c.revision,
    logoLicenseRef:l.asset.licenseRef, logoWidth:l.width, logoHeight:l.height, assetDigest:digest(l.asset)};
  validate(b);
  check(c,b,now);
  const data = {schema:'brand-library/1', projectId:c.projectId, versions:[...versions,b]};
  return canonicalJson({...data,checksum:digest(data)});
}

export function brandHeads(c: BrandContext, raw: unknown, now = Date.now()) {
  const heads = new Map(readBrands(c,raw).map(b => [b.id,b]));
  return Array.from(heads.values(), brand => {
    try {
      check(c,brand,now);
      return {brand, issue:''};
    } catch (error) {
      return {brand, issue:error instanceof Error && error.message || 'DENIED'};
    }
  });
}

// E02/E04 must pin both id and version, and recheck against a fresh context before use.
export function resolveBrand(c: BrandContext, raw: unknown, brandId: string, version: number,
  now = Date.now()): Readonly<BrandVersion> {
  const b = readBrands(c,raw).find(v => v.id === brandId && v.version === version);
  if (!b) throw Error('MISSING_BRAND');
  check(c,b,now);
  return Object.freeze(b);
}
