import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import type { Box, GraphicProject, Layer, Scene, SceneNode } from './scene.js';

type Frame = { version: 1; width: number; height: number };
export type BitmapObject = Frame & {
  kind: 'bitmap'; assetId: string; sha256: string;
  pixelWidth: number; pixelHeight: number; crop: Box;
};
export type PathObject = Frame & {
  kind: 'path'; shape: 'rect' | 'ellipse' | 'triangle';
  fill: string; stroke: string; strokeWidth: number;
};
export type ObjectPayload = BitmapObject | PathObject;
export type ObjectState = { payload: ObjectPayload; matrix: Layer['matrix']; opacity: number };
type Asset = GraphicProject['project']['assets'][number];
type Board = GraphicProject['project']['boards'][number];

function check(value: unknown, reason = 'INVALID_OBJECT'): asserts value {
  if (!value) throw Error(reason);
}
function exact(value: unknown, fields: string) {
  check(value && typeof value === 'object' && !Array.isArray(value));
  const names = fields.split(' ');
  check(Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value,k)));
}
function positive(n: number) { return Number.isFinite(n) && n > 0; }
function paint(s: string) { return typeof s === 'string' && /^(none|#[0-9a-fA-F]{6})$/.test(s); }

function validate(value: unknown): asserts value is ObjectPayload {
  const p = value as ObjectPayload;
  check(p && p.version === 1 && positive(p.width) && positive(p.height));
  if (p.kind === 'bitmap') {
    exact(p,'version kind width height assetId sha256 pixelWidth pixelHeight crop');
    check(typeof p.assetId === 'string' && p.assetId && typeof p.sha256 === 'string' && /^[a-f0-9]{64}$/.test(p.sha256));
    exact(p.crop,'x y width height');
    const {x,y,width,height} = p.crop;
    check([p.pixelWidth,p.pixelHeight,x,y,width,height].every(Number.isSafeInteger) &&
      x >= 0 && y >= 0 && width > 0 && height > 0 &&
      x + width <= p.pixelWidth && y + height <= p.pixelHeight,'INVALID_CROP');
  } else {
    exact(p,'version kind width height shape fill stroke strokeWidth');
    check(p.kind === 'path' && ['rect','ellipse','triangle'].includes(p.shape) &&
      paint(p.fill) && paint(p.stroke) && Number.isFinite(p.strokeWidth) && p.strokeWidth >= 0);
  }
}

export function objectRef(p: ObjectPayload) {
  validate(p);
  return sha256Hex(canonicalJson(p));
}

// Store alongside project assets, keyed by payloadRef. No source bytes or machine paths.
export function saveObject(p: ObjectPayload) {
  return { ref: objectRef(p), json: canonicalJson(p) };
}
export function openObject(doc: GraphicProject, layer: Layer, json: string): ObjectPayload {
  const p: unknown = JSON.parse(json);
  validate(p);
  check(layer.kind === p.kind && layer.payloadRef === objectRef(p),'RECHECK_REQUIRED');
  if (p.kind === 'bitmap') {
    check(layer.assetIds.includes(p.assetId) && doc.project.assets.some(a =>
      a.id === p.assetId && a.sha256 === p.sha256),'ASSET_MISMATCH');
  }
  return p;
}

export function objectBounds(p: ObjectPayload): Box {
  const pad = p.kind === 'path' && p.stroke !== 'none' ? p.strokeWidth / 2 : 0;
  return {x:-pad,y:-pad,width:p.width+2*pad,height:p.height+2*pad};
}

// Supply only bytes already authorized by the project service. Verify before decoding.
export async function readOriginal(asset: Asset, bytes: Uint8Array) {
  check(asset.bytes === bytes.length && sha256Hex(bytes) === asset.sha256,'ASSET_MISMATCH');
  check(['image/png','image/jpeg','image/webp'].includes(asset.mime),'UNSUPPORTED_IMAGE');
  const blob = new Blob([new Uint8Array(bytes)],{type:asset.mime});
  const decoded = await createImageBitmap(blob);
  const pixelWidth = decoded.width, pixelHeight = decoded.height;
  decoded.close();
  const href = await new Promise<string>((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(String(reader.result));
    reader.onerror = ()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return Object.freeze({assetId:asset.id,sha256:asset.sha256,pixelWidth,pixelHeight,href});
}
export type Original = Awaited<ReturnType<typeof readOriginal>>;

export function effectivePpi(p: BitmapObject, board: Board, [a,b,c,d]: Layer['matrix'], minimum: number) {
  validate(p);
  const units = board.unit === 'mm' ? 25.4 : board.dpi;
  const x = p.crop.width * units / (p.width * Math.hypot(a,b));
  const y = p.crop.height * units / (p.height * Math.hypot(c,d));
  check(positive(x) && positive(y) && positive(minimum) && a*d !== b*c,'INVALID_RESOLUTION');
  return {x,y,minimum,meetsMinimum: Math.min(x,y) >= minimum};
}

export type ObjectChange = {
  base: GraphicProject; candidate: GraphicProject; boardId: string;
  operation: {type:'object'; id:string; before:ObjectState; after:ObjectState};
};

// Candidates keep the base revision. The caller submits to the project service and
// retains previous payloads for undo. Reapply before against the accepted snapshot.
export function editObject(tree: Scene, id: string, current: ObjectPayload, next: ObjectState,
  baseRevision: number, protectedIds: ReadonlySet<string>): ObjectChange {
  const {doc,board,nodes} = tree;
  check(doc.project.identity.revision === baseRevision,'STALE_BASE');
  const node = nodes.get(id);
  check(node,'UNKNOWN_LAYER');
  check(node.visible && !node.locked && !node.protectedChild && !node.children.length,'LOCKED_TARGET');
  for (let n: SceneNode | undefined = node; n; n = n.parent)
    check(!protectedIds.has(n.layer.id),'LOCKED_TARGET');
  const layer = node.layer;
  openObject(doc,layer,saveObject(current).json);
  exact(next,'payload matrix opacity');
  const {matrix,opacity,payload} = next;
  check(Array.isArray(matrix) && matrix.length === 6 && Array.from(matrix).every(Number.isFinite),'INVALID_TRANSFORM');
  const det = matrix[0]*matrix[3]-matrix[1]*matrix[2];
  check(Number.isFinite(det) && det !== 0,'INVALID_TRANSFORM');
  check(Number.isFinite(opacity) && opacity >= 0 && opacity <= 1);
  const payloadRef = objectRef(payload);
  check(current.kind === payload.kind,'INVALID_OBJECT');
  if (current.kind === 'bitmap') {
    check(payload.kind === 'bitmap' && current.assetId === payload.assetId && current.sha256 === payload.sha256 &&
      current.pixelWidth === payload.pixelWidth && current.pixelHeight === payload.pixelHeight,'ASSET_MISMATCH');
  }
  const replacement: Layer = {...layer,matrix:structuredClone(next.matrix),opacity,payloadRef};
  const layers = doc.project.layers.map(l=>l.id === id ? replacement : l);
  const before = {payload:current,matrix:layer.matrix,opacity:layer.opacity};
  return {base:doc,boardId:board.id,candidate:{...doc,project:{...doc.project,layers}},
    operation:structuredClone({type:'object' as const,id,before,after:next})};
}


// History is local to a project. The host records the revision returned by the
// service and invalidates this entry on any intervening write.
export function undoObject(tree: Scene, change: ObjectChange, acceptedRevision: number,
  protectedIds: ReadonlySet<string>): ObjectChange {
  const {id,before,after} = change.operation;
  const {identity} = tree.doc.project;
  check(identity.projectId === change.base.project.identity.projectId &&
    identity.revision === acceptedRevision && acceptedRevision > change.base.project.identity.revision &&
    tree.board.id === change.boardId,'STALE_BASE');
  const layer = tree.nodes.get(id)?.layer;
  check(layer && layer.payloadRef === objectRef(after.payload) && layer.opacity === after.opacity &&
    layer.matrix.every((n,i)=>n === after.matrix[i]),'STALE_BASE');
  return editObject(tree,id,after.payload,before,acceptedRevision,protectedIds);
}
