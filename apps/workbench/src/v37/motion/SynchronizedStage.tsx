import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CharacterStage, type CharacterStageProps } from '../../components/CharacterStage.js';
import { stagePlan } from '../character/stage.js';
import { coordinate, offset, type Binding, type Manual, type Mix } from './sync.js';
import type { v37 } from '@kaiwu/core-contracts';

type Mark = ReturnType<typeof coordinate>['marks'][number];
export type SyncRow = {
  device: string;
  markerId: string;
  expectedUs: number;
  captionUs: number;
  planned: ReturnType<typeof offset>;
  observed: ReturnType<typeof offset>;
  rate?: number;
};
export interface SynchronizedStageProps extends CharacterStageProps {
  /** Stable immutable inputs from the reviewed project, replaced together on revision change. */
  timeline: v37.Timeline;
  bindings: readonly Binding[];
  manual?: readonly Manual[];
  device: string;
  onMix?: (sample: Mix) => void;
  /** First continuous crossing per marker per mount/revision. DOM commit vs media
   * clock only. Remount with a new key for an independent measurement run. */
  onSync?: (rows: SyncRow[]) => void;
}

const noPatches: Manual[] = [];

function row(device: string, mark: Mark, observedUs?: number, rate?: number): SyncRow {
  return { device, markerId: mark.markerId, expectedUs: mark.atUs, captionUs: mark.captionUs,
    planned: offset(mark.markerId, mark.atUs, mark.startUs),
    observed: offset(mark.markerId, mark.atUs, observedUs), rate };
}

export function SynchronizedStage(props: SynchronizedStageProps) {
  const { scene, sceneId, grant, timeline, bindings, manual = noPatches, device, product } = props;
  const callbacks = useRef(props);
  callbacks.current = props;
  const media = useRef<HTMLAudioElement | null>(null);
  const [view, display] = useState<{ marks: Mark[]; active: string[]; live: boolean }>();
  const session = useMemo(() => {
    if (!grant) return;
    try {
      const plan = stagePlan(scene, sceneId, grant);
      if (!plan.voice) return;
      if (!device.trim()) throw Error('MISSING_DEVICE');
      const { marks, sample } = coordinate(plan, timeline, bindings, manual);
      const rows = marks.map(m => row(device, m));
      let last = '', boundary = -1;
      // L10 owns playback, the sole media element and all permission/teardown checks.
      // Its sample call precedes caption selection, pose and the final mouth pass.
      const voice = { ...plan.voice, sample(sourceUs: number, live: boolean) {
        if (grant.revoked.aborted || Date.now() >= grant.expiresAt) return 0;
        const mixed = sample(sourceUs, live);
        const active = mixed.active;
        if (!live && mixed.us) boundary = mixed.us;
        const key = JSON.stringify([live, active]);
        if (key !== last) {
          last = key;
          display({ marks, active: [...active], live });
        }
        callbacks.current.onMix?.(mixed);
        return mixed.level;
      } };
      return { marks, rows, grant: { ...grant, voice },
        seek(us: number) { boundary = us; },
        reset() { last = ''; display({ marks, active: [], live: false }); },
        observe(active: string[], audio: HTMLAudioElement) {
          if (audio.paused || audio.seeking || document.hidden) return;
          const us = Math.round(audio.currentTime * 1e6);
          let changed = false;
          marks.forEach((m, i) => {
            if (rows[i]!.observed.deltaUs === null && active.includes(m.markerId)
              && boundary < m.startUs && m.startUs <= us) {
              rows[i] = row(device, m, us, audio.playbackRate);
              changed = true;
            }
          });
          if (changed) callbacks.current.onSync?.(structuredClone(rows));
        },
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'INVALID_STAGE' };
    }
  }, [scene, sceneId, grant, timeline, bindings, manual, device]);

  useLayoutEffect(() => {
    callbacks.current.onSync?.(structuredClone(session?.rows ?? []));
  }, [session]);
  const current = view?.marks === session?.marks ? view : undefined;
  useLayoutEffect(() => {
    if (current?.live && media.current) session?.observe?.(current.active, media.current);
  }, [session, current]);

  // Keep authorized speech and the transcript usable when a visual track is invalid.
  const fallback = useMemo(() => session?.error && grant
    ? { ...grant, visual: undefined } : grant, [session, grant]);
  return <div data-testid="kw37-synchronized-stage"
    onSeekingCapture={e => {
      if (e.target instanceof HTMLAudioElement) session?.seek?.(Math.round(e.target.currentTime * 1e6));
    }}
    onPlayingCapture={e => { if (e.target instanceof HTMLAudioElement) media.current = e.target; }}>
    {session?.error && <p role="alert">指示轨不可用，请核对段落及时间线（{session.error}）</p>}
    <CharacterStage scene={scene} sceneId={sceneId} grant={session?.grant ?? fallback} still={props.still}
      onEvent={event => {
        // 'idle' can also mean a gap between two paragraphs during playback.
        if (event.action === 'revoked' || event.action === 'greet' ||
          (event.action === 'idle' && event.sourceUs === grant?.voice?.startUs))
          session?.reset?.();
        callbacks.current.onEvent?.(event);
      }}
      product={<>
        {product}
        {session?.marks && grant && !grant.revoked.aborted && Date.now() < grant.expiresAt &&
          <ul aria-label="产品要点"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: 0, listStyle: 'none' }}>
          {session.marks.map(m => {
            const active = current?.active.includes(m.markerId);
            return <li key={m.markerId} data-marker={m.markerId} aria-current={active ? 'step' : undefined}
              style={{ borderBottom: '3px solid ' + (active ? 'currentColor' : 'transparent') }}>
              {m.label}
            </li>;
          })}
        </ul>}
      </>} />
  </div>;
}
