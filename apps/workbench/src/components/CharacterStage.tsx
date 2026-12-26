import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { openPreview } from '@kaiwu/live2d-runtime';
import { mountLipSync } from '../v37/character/LipSync';
import { localGuide } from '../v37/character/localGuide';
import { stagePlan, type Scene, type StageGrant } from '../v37/character/stage';

export type { StageGrant } from '../v37/character/stage';
type Mode = 'idle' | 'greet' | 'talk' | 'paused';
export interface CharacterStageProps {
  scene: Scene;
  sceneId: string;
  grant?: StageGrant;
  still: ReactNode;
  product: ReactNode;
  onEvent?: (event: { sceneId: string; action: string; sourceUs: number }) => void;
}

export function CharacterStage({ scene, sceneId, grant, still, product, onEvent }: CharacterStageProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const seek = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const backup = useRef<HTMLDivElement>(null);
  const demo = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const controls = useRef<{ greet(): void; play(): void; stop(): void } | null>(null);
  const events = useRef(onEvent);
  events.current = onEvent;
  const [mode, setMode] = useState<Mode>('idle');
  const [captions, setCaptions] = useState<string[]>([]);
  const [line, setLine] = useState('');
  const [reason, setReason] = useState('');
  const [sound, setSound] = useState(false);
  const [captionsOpen, setCaptionsOpen] = useState(true);

  useLayoutEffect(() => {
    const media = audio.current!, image = backup.current!, guide = demo.current!, info = status.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const life = new AbortController();
    const { signal } = life;
    let state: Mode = 'idle', frame = 0, timer = 0, generation = 0;
    let start = performance.now(), us = 0, level = 0, last = '';
    let preview: ReturnType<typeof openPreview> | undefined;
    let local: Awaited<ReturnType<typeof localGuide>> | undefined;
    let unmount: (() => void) | undefined;
    const log = (action: string) => events.current?.({ sceneId, action, sourceUs: us });
    function staticView(message: string) {
      preview?.dispose();
      preview = undefined;
      local = undefined;
      guide.shadowRoot?.replaceChildren();
      guide.hidden = true;
      image.hidden = false;
      info.textContent = message;
    }
    function close() {
      if (signal.aborted) return;
      life.abort();
      controls.current = null;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      unmount?.();
      staticView('静态展示');
      setSound(false);
      setCaptions([]);
      setLine('');
      setMode('idle');
    }
    function expire() {
      if (signal.aborted) return;
      close();
      setReason('舞台授权已失效，请重新确认');
      log('revoked');
    }
    staticView('静态展示');
    let plan: ReturnType<typeof stagePlan>;
    try {
      if (!grant) throw Error('DENIED');
      plan = stagePlan(scene, sceneId, grant);
    } catch {
      setReason('请确认讲解段落并批准当前场景');
      return close;
    }
    const { cues, voice } = plan;
    const { visual, expiresAt } = grant;
    const origin = voice?.startUs ?? cues[0]!.startUs;
    us = origin;
    setCaptions(cues.map(c => c.text));
    setReason(voice ? '' : '无可用的已批准音轨，请阅读字幕');
    grant.revoked.addEventListener('abort', expire, { signal });
    if (seek.current) {
      seek.current.max = String((voice?.endUs ?? origin) - origin);
      seek.current.value = '0';
    }
    function check() {
      if (Date.now() >= expiresAt) return expire();
      timer = window.setTimeout(check, Math.min(expiresAt - Date.now(), 2147483647));
    }
    check();
    if (signal.aborted) return close;

    function render(forceSelection = false) {
      if (signal.aborted) return;
      const elapsed = Math.max(0, Math.round((performance.now() - start) * 1000));
      const talking = state === 'talk' || state === 'paused';
      const cue = talking ? cues.find(c => c.startUs <= us && us < c.endUs) : undefined;
      const greeting = state === 'greet';
      const key = greeting ? 'greet' : cue ? 'cue:' + cue.findingId : 'idle';
      if (key !== last) {
        last = key;
        setLine(greeting ? '您好，欢迎了解我们的产品。' : cue?.text ?? '');
        log(key);
        forceSelection = true;
      }
      if (forceSelection) {
        if (preview?.active && visual && visual !== 'local-demo') {
          const motion = greeting ? 'greet' : cue?.motion ?? 'idle';
          const expression = greeting ? 'smile' : cue?.expression ?? 'natural';
          if (!preview.motion(visual.motions[motion]) || !preview.expression(visual.expressions[expression])) {
            staticView('动作或表情不可用 · 静态展示');
          }
        }
      }
      if (seek.current && voice) seek.current.value = String(us - origin);
      preview?.setPaused(state === 'paused');
      preview?.setLevel(level);
      local?.draw(talking ? 'talk' : greeting ? 'greet' : 'idle', talking ? us : elapsed, level);
    }
    function change(next: Mode) {
      if (Date.now() >= expiresAt) return expire();
      generation++;
      state = next;
      start = performance.now();
      level = 0;
      setMode(next);
      render();
    }
    function stop() {
      media.pause();
      us = origin;
      change('idle');
      if (media.hasAttribute('src') && media.currentTime) media.currentTime = 0;
    }
    function pause() {
      if (state === 'talk') {
        media.pause();
        change('paused');
        log('pause');
      } else if (state === 'greet') stop();
    }
    function tick() {
      if (signal.aborted) return;
      if (Date.now() >= expiresAt) return expire();
      if (state === 'greet' && performance.now() - start >= 1900) stop();
      else if (local && state !== 'talk' && state !== 'paused') render();
      if (local || state === 'greet') frame = requestAnimationFrame(tick);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    }
    window.addEventListener('blur', pause, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });
    media.addEventListener('ended', stop, { signal });
    if (voice) {
      try {
        setSound(true);
        unmount = mountLipSync(media, voice, (time, mouth) => {
          if (signal.aborted || (state !== 'talk' && state !== 'paused')) return;
          us = time;
          level = state === 'talk' ? mouth : 0;
          render();
        }, message => {
          setSound(false);
          setReason(message);
          stop();
        });
      } catch { setSound(false); setReason('音轨冲突或授权失效，请查看字幕'); }
    }
    controls.current = {
      greet() {
        if (state !== 'idle' || document.hidden) return;
        change('greet');
        if (!signal.aborted) schedule();
      },
      play() {
        if (state === 'talk') return pause();
        if (!voice?.allowed() || !media.hasAttribute('src') || document.hidden) return;
        change('talk');
        if (signal.aborted) return;
        log('play');
        const id = generation;
        media.play().catch(() => {
          if (!signal.aborted && generation === id) {
            stop();
            setReason('播放失败，请重试或阅读字幕');
          }
        });
      },
      stop,
    };
    let stoppedVisual = false;
    const reduce = () => {
      if (reduced.matches) {
        stoppedVisual = true;
        staticView('减少动效 · 静态展示');
      }
    };
    reduced.addEventListener('change', reduce, { signal });
    if (reduced.matches) reduce();
    else if (visual === 'local-demo') {
      info.textContent = '正在加载本地演示';
      localGuide(guide, cues, origin).then(run => {
        if (signal.aborted || stoppedVisual) return;
        local = run;
        run.mount();
        image.hidden = true;
        guide.hidden = false;
        info.textContent = '小禾 · 本地矢量演示';
        render();
        schedule();
      }).catch(() => { if (!signal.aborted) staticView('本地演示不可用 · 静态展示'); });
    } else if (visual) {
      preview = openPreview({ ...visual, canvas: canvas.current!, still: image, status: info,
        lipSync: voice ? visual.lipSync ?? {} : undefined });
      void preview.ready.then(ready => {
        if (ready && !signal.aborted) render(true);
      });
    }
    return close;
  }, [scene, sceneId, grant]);

  return <section
    aria-label="讲解舞台"
    style={{
      overflowWrap: 'anywhere',
      padding: 14,
      lineHeight: 1.6,
      background: 'var(--kw-surface, #FFFFFF)',
      color: 'var(--kw-ink, #171513)',
      border: '1px solid var(--kw-border, #E2DFD7)',
      borderRadius: 'var(--kw-radius-md, 10px)',
      fontFamily: 'var(--kw-font-sans, "Inter", "Noto Sans SC", system-ui, sans-serif)',
    }}
  >
    <div style={{ maxWidth: 270, margin: 'auto', textAlign: 'center' }}>
      <div ref={backup}>{still}</div>
      <div ref={demo} hidden style={{ aspectRatio: '9 / 10' }} />
      <canvas ref={canvas} hidden width={540} height={600} style={{ width: '100%' }} />
    </div>
    <div role="status" ref={status} style={{ fontSize: 12, color: 'var(--kw-ink-muted, #5C564E)', marginTop: 8 }} />
    <div style={{ marginTop: 6 }}>{product}</div>
    <p
      aria-live="polite"
      style={{
        margin: '8px 0',
        padding: '8px 10px',
        borderRadius: 'var(--kw-radius-sm, 6px)',
        background: 'var(--kw-surface-elevated, #FAF9F6)',
        border: '1px solid var(--kw-border, #E2DFD7)',
      }}
    >
      {line || (mode === 'idle' ? '待机' : '讲解中')}
    </p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button type="button" disabled={!captions.length || mode !== 'idle'} onClick={() => controls.current?.greet()}>问候</button>
      <button type="button" disabled={!sound} onClick={e => { if (e.detail < 2) controls.current?.play(); }}>
        {mode === 'talk' ? '暂停' : mode === 'paused' ? '继续' : '播报'}
      </button>
      <button type="button" disabled={mode === 'idle'} onClick={() => controls.current?.stop()}>回到待机</button>
    </div>
    <audio ref={audio} />
    <div hidden={!sound} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 8 }}>
      <label>进度 <input type="range" ref={seek} min={0} step={10000}
        disabled={mode === 'idle' || mode === 'greet'}
        style={{ accentColor: 'var(--kw-accent, #C84B31)' }}
        onChange={e => { if (audio.current) audio.current.currentTime = Number(e.target.value) / 1e6; }} /></label>
      <label>倍速 <select defaultValue="1" onChange={e => {
        if (audio.current) audio.current.defaultPlaybackRate = audio.current.playbackRate = Number(e.target.value);
      }}>{[.75, 1, 1.5, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
    </div>
    <p role="status" style={{ fontSize: 12, color: 'var(--kw-ink-muted, #5C564E)', margin: '6px 0' }}>{reason}</p>
    {captions.length > 0 && (
      <div
        role="region"
        aria-label="完整字幕"
        style={{
          marginTop: 10,
          paddingTop: 8,
          borderTop: '1px solid var(--kw-border, #E2DFD7)',
        }}
      >
        <button
          type="button"
          aria-expanded={captionsOpen}
          onClick={() => setCaptionsOpen(v => !v)}
          style={{
            background: 'var(--kw-surface-elevated, #FAF9F6)',
            color: 'var(--kw-ink, #171513)',
            border: '1px solid var(--kw-border, #E2DFD7)',
            borderRadius: 'var(--kw-radius-sm, 6px)',
            padding: '4px 10px',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          完整字幕（{captions.length}）{captionsOpen ? ' ▾' : ' ▸'}
        </button>
        {captionsOpen && (
          <div style={{ marginTop: 6, color: 'var(--kw-ink-muted, #5C564E)', fontSize: 13 }}>
            {captions.map((text, i) => <p key={i} style={{ margin: '4px 0' }}>{text}</p>)}
          </div>
        )}
      </div>
    )}
  </section>;
}
