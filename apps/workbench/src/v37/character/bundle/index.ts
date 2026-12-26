import { canonicalJson, type v37 } from '@kaiwu/core-contracts';
import { textRef, type TextPayload } from '@kaiwu/graphic-engine';
import type { GraphicInput } from '@kaiwu/graphic-engine/archive';
import { stagePlan, type Scene, type StageGrant } from '../stage.js';
import { roles } from '../../studio/templates/project.js';
import { channels } from '../../studio/templates/catalog.js';

export type Target = {
  identity: v37.Identity;
  channel: 'local-demo' | 'offline-delivery';
  recipient: string;
};
type Role = 'source' | 'still' | 'captions' | 'copy' | 'performance' | 'voice'
  | 'material' | 'texture' | 'model' | 'sound' | 'sdk' | 'core';
export type Part = { path: string; role: Role; data: Uint8Array };
type Credit = { sourceRef: string; licenseRef: string };
const bytes = (text: string) => new TextEncoder().encode(text);
async function digest(data: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(data));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

// C07-decoded E07 input. Copy only the visible text, never the font or picture.
export function templateCopy(input: GraphicInput, boardId: string) {
  if (!channels.some(([key]) => key === boardId)) throw Error('INVALID_BOARD');
  const { brandId, titleId, dateId } = roles(boardId);
  const lines = [brandId, titleId, dateId].map(id => {
    const layer = input.doc.project.layers.find(l => l.id === id && l.boardId === boardId);
    if (!layer?.visible || !layer.opacity || layer.kind !== 'text') throw Error('NEED_EVIDENCE');
    const payload = input.payloads.get(layer.payloadRef) as TextPayload;
    if (!payload?.source?.text?.trim() || textRef(payload) !== layer.payloadRef) throw Error('NEED_EVIDENCE');
    for (const ref of layer.businessRefs) {
      const finding = input.doc.project.findings.find(f => f.id === ref);
      if (finding?.kind !== 'confirmed' || !finding.decisionRef || finding.value !== payload.source.text ||
        input.doc.project.unresolved.includes(finding.target)) throw Error('NEED_EVIDENCE');
    }
    return payload.source.text;
  });
  return { identity: input.doc.project.identity, text: lines.join('\n') };
}

function stamp(us: number) {
  const ms = Math.floor(us / 1000);
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
    .map(n => String(n).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0');
}

// Accepts performanceFor() directly. No ticket, grant, Core handle or demo
// state crosses the boundary. Replay and original have separate digests.
export async function stageParts(stage: { scene: Scene; sceneId: string; grant: StageGrant },
  copy: { identity: v37.Identity; text: string }, still: Uint8Array, includeVoice: boolean) {
  const { scene, sceneId, grant } = stage;
  const { cues, voice } = stagePlan(scene, sceneId, grant);
  const identity = structuredClone(scene.identity);
  if (canonicalJson(identity) !== canonicalJson(copy.identity)) throw Error('STALE_BASE');
  if (!copy.text.trim() || !still.length) throw Error('NEED_EVIDENCE');
  if (includeVoice && !voice) throw Error('DENIED');
  const startUs = voice?.startUs ?? 0;
  const endUs = voice?.endUs ?? cues[cues.length - 1]!.endUs;
  const captions = cues.map(c => {
    const begin = stamp(c.startUs - startUs), end = stamp(c.endUs - startUs);
    if (begin === end) throw Error('INVALID_SPAN');
    const plain = c.text.trim().replace(/[\r\n]+/g, ' ').replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return begin + ' --> ' + end + '\n' + plain + '\n\n';
  }).join('');
  const score = { sceneId, startUs, endUs, cues,
    ...(includeVoice && voice ? { track: { sourceId: voice.sourceId, assetSha256: voice.assetSha256 } } : {}) };
  const parts: Part[] = [
    { path: 'standby.png', role: 'still', data: still.slice() },
    { path: 'product.txt', role: 'copy', data: bytes(copy.text) },
    { path: 'guide.vtt', role: 'captions', data: bytes('WEBVTT\n\n' + captions) },
    { path: 'performance.json', role: 'performance', data: bytes(canonicalJson(score)) },
  ];
  if (includeVoice && voice) {
    const data = new Uint8Array(await voice.audioBlob().arrayBuffer());
    if (!voice.allowed() || stagePlan(scene, sceneId, grant).voice !== voice) throw Error('DENIED');
    parts.push({ path: 'guide.wav', role: 'voice', data });
  }
  return { identity, parts };
}

// Candidate only. Credit references are lookup keys, never grants. Use a
// separate call/store per handoff and independently pin the exact manifest.
export async function candidate(target: Target, route: 'source' | 'static' | 'cubism', entry: string,
  input: { identity: v37.Identity; parts: readonly Part[] }, credits: ReadonlyMap<string, Credit>) {
  if (canonicalJson(target.identity) !== canonicalJson(input.identity)) throw Error('STALE_BASE');
  const { identity, channel, recipient } = structuredClone(target);
  const store = new Map<string, Uint8Array>();
  const seen = new Set<string>();
  const pending = input.parts.map(({ path, role, data }) => {
    if (seen.has(path.toLowerCase())) throw Error('ID_REUSE');
    seen.add(path.toLowerCase());
    if ((route === 'source') !== (role === 'source')) throw Error('DENIED');
    const credit = credits.get(path);
    if (!credit?.sourceRef || !credit.licenseRef) throw Error('NEED_EVIDENCE');
    return { path, role, sourceRef: credit.sourceRef, licenseRef: credit.licenseRef, data: new Uint8Array(data) };
  });
  const files = [];
  for (const { data, ...item } of pending) {
    const sha256 = await digest(data);
    store.set(sha256, data);
    files.push({ ...item, sha256, bytes: data.length });
  }
  const manifest = bytes(canonicalJson({ identity, channel, recipient, route, entry, files }));
  return { manifest, manifestSha256: await digest(manifest), store };
}
