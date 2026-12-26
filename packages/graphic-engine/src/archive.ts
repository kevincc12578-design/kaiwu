import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import { openObject, reopenText, type GraphicProject, type TextFont } from './scene.js';
import { readZip, storeZip } from './archive-zip.js';

export { archiveLimit } from './archive-zip.js';
export interface GraphicInput {
  doc: GraphicProject;
  /** Canonical JSON values, including any history needed by extension. */
  payloads: ReadonlyMap<string, unknown>;
  /** Original bytes keyed by SHA-256. Only include authorized project assets. */
  assets: ReadonlyMap<string, Uint8Array>;
  /** Host-versioned JSON. Never a source of local grants or approval. */
  extension?: unknown;
}
export interface GraphicAccess {
  /** Only supplied from the authorized local poster snapshot, never from ZIP. */
  posterDocumentHash?: string;
  scope: v37.Scope;
  fonts: readonly TextFont[];
  /** Optional independent pin for a previously accepted handoff. */
  expectedSha256?: string;
}

const projectPath = 'contracts/graphic.json';
const extensionPath = 'business/extension.json';
const utf8 = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
const hash = /^[a-f0-9]{64}$/;

function validateJson(value: unknown, depth = 0) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return;
  if (typeof value !== 'object' || depth > 128) throw Error('INVALID_JSON');
  if (Array.isArray(value)) {
    for (const child of value) validateJson(child,depth+1);
  } else {
    if (![Object.prototype,null].includes(Object.getPrototypeOf(value))) throw Error('INVALID_JSON');
    for (const child of Object.values(value)) validateJson(child,depth+1);
  }
}
function json(value: unknown): Uint8Array {
  // Do not silently discard a Map, binary buffer, undefined field or non-finite number.
  validateJson(value);
  return utf8.encode(canonicalJson(value));
}
function parse(bytes: Uint8Array) {
  const raw = decoder.decode(bytes);
  const value = JSON.parse(raw);
  validateJson(value);
  if (canonicalJson(value) !== raw) throw Error('INVALID_JSON');
  return value;
}
function manifest(files: Map<string, Uint8Array>, identity: v37.Identity) {
  const entries = Array.from(files, ([path, data]) => ({path, bytes:data.length, sha256:sha256Hex(data)}));
  return json({format:'kw37.graphic.1', identity, entries, contentHash:sha256Hex(json(entries))});
}

export class MissingDependencies extends Error {
  constructor(readonly missing: string[]) {
    super('请补齐：' + missing.join('、'));
  }
}

function unpack(bytes: Uint8Array) {
  const files = readZip(bytes);
  const index = files.get('manifest.json');
  const raw = files.get(projectPath);
  if (!index) throw new MissingDependencies(['manifest.json']);
  files.delete('manifest.json');
  const meta = parse(index);
  if (meta?.format !== 'kw37.graphic.1') throw Error('UNSUPPORTED_VERSION');
  if (!Array.isArray(meta.entries)) throw Error('INVALID_ARCHIVE');
  const missing = meta.entries.flatMap((entry:{path?:unknown}) => typeof entry?.path === 'string' && !files.has(entry.path)
    ? [entry.path] : []);
  if (!raw || missing.length) throw new MissingDependencies(missing.length ? missing : [projectPath]);
  const project = parse(raw)?.project;
  const identity = project?.identity;
  const manual = project?.euRoot === 'eu.manual.poster.v1';
  if (decoder.decode(manifest(files,identity)) !== decoder.decode(index)) throw Error('RECHECK_REQUIRED');
  const payloads = new Map<string,unknown>();
  const assets = new Map<string,Uint8Array>();
  for (const [path, data] of files) {
    if (path.startsWith('payloads/')) {
      const ref = path.slice(9,-5);
      if (sha256Hex(data) !== ref) throw Error('PAYLOAD_MISMATCH');
      if (payloads.has(ref)) throw Error('DUPLICATE_PAYLOAD');
      if (manual !== path.endsWith('.utf8')) throw Error('INVALID_ARCHIVE_PATH');
      payloads.set(ref, manual ? decoder.decode(data) : parse(data));
    }
    if (path.startsWith('assets/')) {
      const ref = path.slice(7);
      if (sha256Hex(data) !== ref) throw Error('ASSET_MISMATCH');
      assets.set(ref, new Uint8Array(data));
    }
  }
  return {identity, raw, payloads, assets, files};
}

/** Untrusted hints for locating independent target-side scope and font pins only. */
export function inspectGraphic(bytes: Uint8Array) {
  const {identity,payloads} = unpack(bytes);
  const fonts = new Set<string>();
  for (const value of payloads.values()) {
    const pin = (value as {font?:{sha256?:string}} | null)?.font?.sha256;
    if (pin && hash.test(pin)) fonts.add(pin);
  }
  return {projectId:String(identity.projectId), revision:Number(identity.revision),
    fontHashes:[...fonts], sha256:sha256Hex(bytes)};
}

/** Read a candidate only. The project service must check the document and extension
 * against its own history before adopting them. No approval is transferable. */
export function openGraphic(bytes: Uint8Array, access: GraphicAccess): GraphicInput {
  if (access.expectedSha256 !== undefined && access.expectedSha256 !== sha256Hex(bytes))
    throw Error('RECHECK_REQUIRED');
  const {raw,payloads,assets,files} = unpack(bytes);
  const {scope,fonts} = access;
  const doc = v37.decode('GraphicProject',decoder.decode(raw),scope);
  const manual = doc.project.euRoot==='eu.manual.poster.v1';
  if (manual && access.posterDocumentHash!==sha256Hex(raw)) throw Error('RECHECK_REQUIRED');
  const missing = new Set<string>();
  const originals = new Set(doc.project.assets.map(a => a.sha256));
  for (const key of assets.keys()) if (!originals.has(key)) throw Error('FOREIGN_ASSET');
  for (const a of doc.project.assets) {
    const data = assets.get(a.sha256);
    if (!data) missing.add('素材 ' + a.id + ' ' + a.sha256);
    else if (data.length !== a.bytes) throw Error('ASSET_MISMATCH');
    if (a.retentionUntil && Date.parse(a.retentionUntil) <= Date.now()) throw Error('DENIED');
  }
  for (const layer of doc.project.layers) {
    // C02 groups have a sentinel ref and carry their structure on Layer itself.
    const ref = layer.payloadRef;
    if (layer.kind === 'group') continue;
    if (!payloads.has(ref)) {
      missing.add('图层 ' + layer.id + ' ' + ref);
      continue;
    }
    const value = payloads.get(ref);
    if (manual) {
      if(typeof value!=='string' || sha256Hex(value)!==ref) throw Error('PAYLOAD_MISMATCH');
      continue;
    }
    if (layer.kind === 'path' || layer.kind === 'bitmap') openObject(doc,layer,canonicalJson(value));
    if (layer.kind === 'text') {
      const pin = (value as {font?:{sha256:string; licenseRef:string}} | null)?.font;
      if (!pin || !hash.test(pin.sha256)) throw Error('INVALID_TEXT');
      if (!scope.authorize('License',pin.licenseRef)) throw Error('DENIED');
      if (!fonts.some(f => f.pin.sha256 === pin.sha256)) missing.add('字体 ' + pin.sha256);
      else reopenText(value,ref,fonts);
    }
  }
  if (missing.size) throw new MissingDependencies([...missing]);
  const extension = files.get(extensionPath);
  return {doc,payloads,assets,...(extension ? {extension:parse(extension)} : {})};
}

export function packGraphic(input: GraphicInput, access: GraphicAccess) {
  const files = new Map<string,Uint8Array>([[projectPath,json(input.doc)]]);
  if (input.extension !== undefined) files.set(extensionPath,json(input.extension));
  for (const [key,value] of [...input.payloads].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) {
    if (!hash.test(key)) throw Error('INVALID_ARCHIVE_PATH');
    if (input.doc.project.euRoot==='eu.manual.poster.v1') {
      if (typeof value!=='string') throw Error('INVALID_WIRE');
      files.set('payloads/' + key + '.utf8',utf8.encode(value));
    } else files.set('payloads/' + key + '.json', json(value));
  }
  for (const key of [...input.assets.keys()].sort()) {
    if (!hash.test(key)) throw Error('INVALID_ARCHIVE_PATH');
    files.set('assets/' + key, input.assets.get(key)!);
  }
  files.set('manifest.json',manifest(files,input.doc.project.identity));
  const bytes = storeZip(files);
  openGraphic(bytes,access);
  return bytes;
}
