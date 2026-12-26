import { createRoot } from 'react-dom/client';
import { openLipSync } from '@kaiwu/live2d-runtime';
import { Lamp } from '../composition';
import { posterTimeline, phrases, cues } from '../poster';
import { SynchronizedStage } from '../SynchronizedStage';

const root = createRoot(document.getElementById('root'));
const bytes = Uint8Array.from(atob(window.wav), c => c.charCodeAt(0));
async function init() {
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2,'0')).join('');
  const origin = 9000000;
  const identity = { projectId: 'mx07', revision: 2, inputRoot: digest, schemaVersion: '3.7.0' };
  const ref = { projectId: 'mx07', revision: 2, sourceId: 'voice', assetSha256: digest,
    spanUs: [origin, origin + 8000000] };
  const ids = ['intro','date','stand'];
  const scene = { identity, assets: [{ id: 'asset', sha256: digest }], unresolved: [],
    sources: [...ids,'voice'].map((id,i) => ({ id, assetId: 'asset', track: 'audio',
      spanUs: i === 3 ? ref.spanUs : [origin + cues[i], origin + [2500000,5100000,7800000][i]] })),
    findings: ids.map((id,i) => ({ id, target: id, sourceIds: [id], kind: 'confirmed',
      decisionRef: id, value: phrases[i] })) };
  const bindings = ids.map((id,i) => ({ markerId: id, findingId: id,
    label: ['环照桌面灯','06 / 18','展位 B12'][i], accentTarget: i === 1 ? 'date' : undefined }));
  const still = <svg viewBox="-240 -260 480 480" role="img" aria-label="环照桌面灯静态稿"
    style={{width:'100%',background:'#103438'}}><Lamp/></svg>;

  async function mount(mode = 'still', device = '本机离线演示') {
    const controller = new AbortController();
    const voiceControl = new AbortController();
    const approval = { approvalRef: 'fixture-only', expiresAt: Date.now() + 600000 };
    const voice = await openLipSync(ref, { ...ref, ...approval, replaySha256: digest,
      revoked: voiceControl.signal }, bytes);
    const grant = { ...approval, sceneId: 'guide', identity, revoked: controller.signal, voice,
      visual: mode === 'still' ? undefined : 'local-demo',
      paragraphs: ids.map((id,i) => ({ findingId: id, sourceId: id, decisionRef: id,
        intent: ['welcome','highlight','closing'][i] })) };
    const timeline = posterTimeline('demo','voice');
    if (mode === 'late') timeline.tracks.find(t => t.target === 'date').keys[1].t += 240000;
    if (mode === 'stale') grant.identity = { ...identity, revision: 1 };
    const manual = [{ startUs: 3400000, endUs: 4000000, level: .25 }];
    if (mode === 'conflict') manual.push(manual[0]);
    const run = window.run = { mode, frames: [], tables: [], events: [],
      revoke: () => controller.abort(), mute: () => voiceControl.abort() };
    root.render(<SynchronizedStage scene={scene} grant={grant} sceneId="guide" timeline={timeline}
      bindings={bindings} manual={manual} device={device} still={still}
      product={<strong>弧光 · 环照桌面灯 H–01 · 06 / 18 · 展位 B12</strong>}
      onEvent={e => run.events.push(e)} onMix={m => run.frames.push(m)} onSync={r => run.tables.push(r)} />);
  }
  window.mount = mount;
  void mount();
}
void init();
