import type { openLipSync } from '@kaiwu/live2d-runtime';

type Voice = Awaited<ReturnType<typeof openLipSync>>;
const active = new WeakSet<HTMLAudioElement>();
// Chrome can retain currentSrc after removeAttribute('src') + load().
const released = new WeakMap<HTMLAudioElement, string>();
const mounted = new Set<string>();

/** Attach to an empty, dedicated audio control. Keep captions and still outside this lifetime. */
export function mountLipSync(audio: HTMLAudioElement, voice: Voice,
  render: (sourceUs: number, level: number) => void, fallback: (reason: string) => void) {
  if (active.has(audio) || mounted.has(voice.playbackKey) || audio.hasAttribute('src')
    || (audio.currentSrc && audio.currentSrc !== released.get(audio))
    || audio.srcObject || audio.querySelector('source') || audio.autoplay) throw Error('AUDIO_CONFLICT');
  const url = URL.createObjectURL(voice.audioBlob());
  const events = new AbortController();
  const options = { signal: events.signal };
  let raf = 0, timer = 0, playing = false, sourceUs = voice.startUs;
  active.add(audio);
  mounted.add(voice.playbackKey);

  function dispose(reason?: string) {
    if (events.signal.aborted) return;
    events.abort();
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    active.delete(audio);
    mounted.delete(voice.playbackKey);
    if (audio.src === url) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      released.set(audio, url);
    }
    URL.revokeObjectURL(url);
    try { render(sourceUs, 0); } catch { reason ||= '角色不可用，请查看静态角色和字幕'; }
    if (reason) fallback(reason);
  }

  function draw() {
    if (events.signal.aborted) return;
    cancelAnimationFrame(raf);
    if (!voice.allowed()) return dispose('语音授权已失效，请重新确认');
    if (audio.src !== url || audio.srcObject) return dispose('音轨已更换，请重新绑定');
    // currentTime already includes rate changes and seeks. Never accumulate wall time.
    sourceUs = Math.min(voice.endUs, voice.startUs + Math.round(audio.currentTime * 1e6));
    const live = playing && !audio.paused && !audio.seeking && !audio.ended && !document.hidden;
    try {
      render(sourceUs, voice.sample(sourceUs, live));
    } catch (e) {
      return dispose(e instanceof Error && e.message.includes('手工校准')
        ? e.message : '角色不可用，请查看静态角色和字幕');
    }
    if (live && !events.signal.aborted) raf = requestAnimationFrame(draw);
  }

  function checkExpiry() {
    if (!voice.allowed()) return dispose('语音授权已失效，请重新确认');
    timer = window.setTimeout(checkExpiry, Math.min(2147483647, voice.expiresAt - Date.now()));
  }

  for (const event of ['pause', 'ended', 'waiting', 'seeking']) {
    audio.addEventListener(event, () => { playing = false; draw(); }, options);
  }
  for (const event of ['playing', 'seeked']) {
    audio.addEventListener(event, () => { playing = !audio.paused; draw(); }, options);
  }
  audio.addEventListener('error', () => dispose('音轨不可用，请查看字幕'), options);
  audio.addEventListener('ratechange', draw, options);
  document.addEventListener('visibilitychange', draw, options);
  voice.revoked.addEventListener('abort', checkExpiry, options);
  audio.src = url;
  checkExpiry();
  draw();
  return () => dispose();
}
