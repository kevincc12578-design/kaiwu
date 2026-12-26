import type { v37 } from '@kaiwu/core-contracts';
import type { openLipSync, PerformanceCue, PreviewHost } from '@kaiwu/live2d-runtime';

export type Voice = Awaited<ReturnType<typeof openLipSync>>;
export type Scene = Pick<v37.Project, 'identity' | 'sources' | 'assets' | 'findings' | 'unresolved'>;

// Supplied only by the trusted host after review of this scene and revision.
export interface StageGrant {
  sceneId: string;
  identity: v37.Identity;
  approvalRef: string;
  expiresAt: number;
  revoked: AbortSignal;
  paragraphs: readonly {
    findingId: string;
    decisionRef: string;
    sourceId: string;
    intent: 'welcome' | 'detail' | 'highlight' | 'closing';
  }[];
  voice?: Voice;
  visual?: 'local-demo' | (Pick<PreviewHost, 'authorize' | 'framework' | 'lipSync'> & {
    motions: Record<PerformanceCue['motion'], string>;
    expressions: Record<PerformanceCue['expression'], string>;
  });
}

export function stagePlan(scene: Scene, sceneId: string, grant: StageGrant) {
  const { projectId, revision, inputRoot } = scene.identity;
  if (!grant.approvalRef.trim() || grant.revoked.aborted || !Number.isSafeInteger(grant.expiresAt)
    || grant.expiresAt <= Date.now()) throw Error('DENIED');
  if (!sceneId || grant.sceneId !== sceneId || grant.identity.projectId !== projectId
    || grant.identity.revision !== revision || grant.identity.inputRoot !== inputRoot) throw Error('STALE_BASE');
  const seen = new Set<string>();
  let end = 0, assetId = '';
  const cues = grant.paragraphs.map(({ findingId, decisionRef, sourceId, intent }) => {
    const f = scene.findings.find(x => x.id === findingId);
    const source = scene.sources.find(x => x.id === sourceId);
    if (seen.has(findingId) || f?.kind !== 'confirmed' || !f.value?.trim() || !decisionRef.trim()
      || f.decisionRef !== decisionRef || scene.unresolved.includes(f.target)
      || !f.sourceIds.includes(sourceId) || !source?.spanUs || !['audio','video'].includes(source.track)
      || (assetId && assetId !== source.assetId)) throw Error('NEED_EVIDENCE');
    seen.add(findingId);
    assetId = source.assetId;
    const [startUs, endUs] = source.spanUs;
    if (!Number.isSafeInteger(startUs) || !Number.isSafeInteger(endUs) || startUs < end
      || endUs <= startUs || !['welcome','detail','highlight','closing'].includes(intent)) throw Error('INVALID_CUE');
    end = endUs;
    const motion: PerformanceCue['motion'] = intent === 'welcome' ? 'greet' : intent === 'closing' ? 'idle' : 'explain';
    const expression: PerformanceCue['expression'] = intent === 'highlight' ? 'emphasis'
      : intent === 'detail' ? 'natural' : 'smile';
    return { startUs, endUs, motion, expression, findingId, text: f.value };
  });
  const asset = scene.assets.find(a => a.id === assetId);
  if (!asset || !cues.length) throw Error('NEED_EVIDENCE');
  const v = grant.voice;
  const track = scene.sources.find(s => s.id === v?.sourceId);
  const voice = v && v.projectId === projectId && v.revision === revision && v.assetSha256 === asset.sha256
    && track?.assetId === assetId && track.spanUs?.[0] === v.startUs && track.spanUs[1] === v.endUs
    && v.startUs <= cues[0]!.startUs && v.endUs >= end && v.allowed() ? v : undefined;
  return { cues, voice };
}
