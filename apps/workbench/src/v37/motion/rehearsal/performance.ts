import type { v37 } from '@kaiwu/core-contracts';
import { openLipSync } from '@kaiwu/live2d-runtime';
import type { Scene, StageGrant } from '../../character/stage.js';
import type { Poster } from '../../studio/authoring/poster.js';
import type { Binding } from '../sync.js';

export type Approved = {
  ticket: string;
  approvalRef: string;
  expiresAt: number;
  identity: v37.Identity;
  lines: v37.Finding[];
  windows: [number, number][];
  localDemo: boolean;
  audio: { asset: v37.Asset; source: v37.Source; replayHex: string; replaySha256: string };
};

export async function performanceFor({ doc, view }: Poster, approved: Approved, revoked: AbortSignal) {
  const { identity, lines, windows, approvalRef, expiresAt, localDemo, audio } = approved;
  const { projectId, revision, inputRoot } = identity;
  const { asset, source, replayHex, replaySha256 } = audio;
  if (projectId !== view.projectId || revision !== view.baseRev || inputRoot !== doc.project.identity.inputRoot
    || lines.length !== 2 || lines[0]?.value !== view.title || lines[1]?.value !== view.date
    || !source.spanUs || source.spanUs[0] !== 0) throw Error('STALE_BASE');
  const ref = { projectId, revision, sourceId: source.id, assetSha256: asset.sha256, spanUs: source.spanUs };
  const replay = new Uint8Array(replayHex.length / 2);
  for (let i = 0; i < replay.length; i++) replay[i] = parseInt(replayHex.slice(i * 2, i * 2 + 2), 16);
  const voice = await openLipSync(ref, { ...ref, approvalRef, expiresAt, revoked, replaySha256 }, replay);

  // Keep the original text evidence in the poster. Only the ephemeral scene
  // adds audio evidence for the two console-reviewed manual windows.
  const clips = lines.map((f, i) => ({ ...source, id: 'voice.' + f.target, spanUs: windows[i]! }));
  const scene: Scene = {
    identity, assets: [asset], sources: [source, ...clips], unresolved: doc.project.unresolved,
    findings: lines.map((f, i) => ({ ...f, sourceIds: [clips[i]!.id] })),
  };
  const grant: StageGrant = {
    sceneId: 'stage', identity, approvalRef, expiresAt, revoked, voice,
    visual: localDemo ? 'local-demo' : undefined,
    paragraphs: lines.map((f, i) => ({
      findingId: f.id, decisionRef: f.decisionRef!, sourceId: clips[i]!.id,
      intent: i ? 'highlight' : 'welcome',
    })),
  };
  const bindings: Binding[] = lines.map((f, i) => ({
    markerId: i ? 'date' : 'title', findingId: f.id, label: f.value!,
  }));
  const timeline: v37.Timeline = {
    id: 'stage', clock: 'audio', durationUs: voice.endUs, fps: { num: 30, den: 1 }, tracks: [],
    markers: bindings.map(({ markerId }, i) => ({
      id: markerId, atUs: windows[i]![0], source: 'audio', sourceRef: voice.sourceId,
    })),
  };
  return { scene, sceneId: grant.sceneId, grant, bindings, timeline };
}
