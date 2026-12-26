/// <reference types="vite/client" />
import { openPerformance, type PerformanceCue } from '@kaiwu/live2d-runtime';

// This local-only pack is absent from public source distributions. Match only
// its three known files, never a whole directory or a project-provided path.
const files = import.meta.glob<string>([
  '../../../../../assets/v37/character/xiaohe/performance.json',
  '../../../../../assets/v37/character/xiaohe/rig.json',
  '../../../../../assets/v37/character/xiaohe/master.svg',
], { eager: true, query: '?raw', import: 'default' });
const base = '../../../../../assets/v37/character/xiaohe/';
const [performanceText, rig, art] = ['performance.json', 'rig.json', 'master.svg'].map(name => files[base + name]);
export const hasLocalGuide = Boolean(performanceText && rig && art);

// Only the bundled original artwork enters the isolated SVG tree.
export async function localGuide(node: HTMLElement, cues: readonly PerformanceCue[], origin: number) {
  if (!performanceText || !rig || !art) throw Error('LOCAL_GUIDE_UNAVAILABLE');
  const score: unknown = JSON.parse(performanceText);
  const [talk, greet, idle] = await Promise.all([
    openPerformance(score, rig, cues.map(({ startUs, endUs, motion, expression }) =>
      ({ startUs: startUs - origin, endUs: endUs - origin, motion, expression }))),
    openPerformance(score, rig, [{ startUs: 0, endUs: 1900000, motion: 'greet', expression: 'smile' }]),
    openPerformance(score, rig, [{ startUs: 0, endUs: 2500000, motion: 'idle', expression: 'natural' }]),
  ]);
  const svg = new DOMParser().parseFromString(art, 'image/svg+xml').documentElement;
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  const parts = Array.from(svg.children, el => ({
    el, id: el.id.slice(5), base: el.getAttribute('transform') ?? '',
  }));
  return {
    mount() { (node.shadowRoot ?? node.attachShadow({ mode: 'open' })).replaceChildren(svg); },
    draw(mode: 'idle' | 'greet' | 'talk', time: number, level: number) {
      const frame = mode === 'talk' ? talk.sample(time - origin, level)
        : mode === 'greet' ? greet.sample(time, 0) : idle.sample(time % 2500000, 0);
      const { values: p, shape, dropDeg } = frame;
      for (const { el, id, base } of parts) {
        let transform = 'rotate(' + p.ParamBodyAngleZ + ' 180 395) ';
        if (!/^(arm|torso|neck|collar|tie|badge)/.test(id)) {
          transform += 'translate(' + p.ParamAngleX * .45 + ' 0) ';
        }
        transform += base;
        if (id === 'drop') transform += ' rotate(' + dropDeg + ')';
        if (id.startsWith('brow')) transform += ' translate(0 ' + shape.browY + ')';
        if (/^(white|iris|lid)/.test(id)) transform += ' scale(1 ' + Math.max(.04, p.ParamEyeLOpen) + ')';
        if (/^(cavity|teeth|tongue|lip)/.test(id)) {
          const open = p.ParamMouthOpenY;
          transform += ' scale(' + shape.mouthWidth + ' ' + (open * shape.mouthHeight) + ')';
          if (id === 'lipTop') {
            if (!open) transform = transform.slice(0, transform.lastIndexOf(' scale'));
            el.firstElementChild!.setAttribute('d', open ? 'M-17 -3Q0 -6 17 -3'
              : 'M-15 0Q0 ' + (4 + 8 * shape.smile) + ' 15 0');
          }
        }
        el.setAttribute('transform', transform);
      }
    },
  };
}
