import { SCROLLTIDE_MEDIA } from './scrolltide-media.js';

export const FOLDERS = [
  { num: '01', title: 'Simple and easy to use', description: 'Fully customizable to suit your brand.', tag: 'PURPLE' },
  { num: '02', title: 'Number two for example', description: 'The description of the second example is still easy to add.', tag: 'CORAL' },
  { num: '03', title: 'The third number, which shows ease', description: 'This description needs to be a bit longer to show space.', tag: 'CYAN' },
];
export const BOOKMARKS = [
  { brand: 'Archive Studio®', headline: "Let's Talk.", caption: "It's high time to discuss the details.", image: SCROLLTIDE_MEDIA.wave_blue },
  { brand: 'Level Up®', headline: '+190%', caption: 'A new level of quality for your brand.', image: SCROLLTIDE_MEDIA.wave_red },
  { brand: "Spider's Lair®", headline: 'One Call.', caption: 'The spiders are ready to work.', image: SCROLLTIDE_MEDIA.wave_purple },
];
export const CLAYS = [
  ['Raw Clay', 'Earthy pigments grounded in natural mineral warmth.', '#d8c3a5', '#8c6d4e'],
  ['Linen Ochre', 'Woven textures with soft diffused studio bounce.', '#e2cfb4', '#967859'],
  ['Warm Neutrals', 'A palette that steps out of the way and lets the work speak.', '#ebd9c0', '#9c7e5e'],
  ['Shaped by Hand', 'Tactile forms sculpted with natural light.', '#d5be9e', '#836546'],
  ['Soft Bronze', 'Metallic warmth with a brushed bronze finish.', '#dfc9aa', '#8d6e4f'],
  ['Brushed Brass', 'Subtle specular highlights along a continuous circular path.', '#ceb595', '#7c5f40'],
  ['Smoked Umber', 'Deep umber shadows anchoring the peripheral vision.', '#d9c2a3', '#886a4b'],
] as const;
export const CYLINDER = [
  { title: 'Sprint Velocity', subtitle: 'Cycle time reduced by 38% across 6 squads.', meta: 'Elena Rostova', skin: 'dark' },
  { title: 'Northbound', subtitle: 'Automated release notes & real-time telemetry.', meta: 'Metrics +42%', skin: 'light' },
  { title: '"Rolled out to 200 people without a single ticket."', subtitle: 'Zero-config onboarding.', meta: 'Ravi Chandran', skin: 'dark' },
  { title: 'Version History', subtitle: 'Every design token & layout branch tracked.', meta: 'v3.2 Live Sync', skin: 'copper' },
  { title: '"Our team ships 3x faster with live states."', subtitle: 'Direct from canvas to JSX.', meta: 'Alex Lindqvist', skin: 'dark' },
  { title: 'Meridian CRM', subtitle: 'Pipeline overview & multi-stage conversion.', meta: 'Q4 Forecast', skin: 'light' },
  { title: 'Token Studio', subtitle: 'Bi-directional variables & spring curves.', meta: 'Design Systems', skin: 'copper' },
  { title: 'Cloud Edge', subtitle: 'Global preview nodes in <25ms latency.', meta: '99.99% Uptime', skin: 'dark' },
];
export const PORTRAITS = [
  { title: 'Velvet Shadow', detail: 'Editorial profile with soft edge fade.', image: SCROLLTIDE_MEDIA.port_left },
  { title: 'Quiet Confidence', detail: 'Design that holds its line without raising its voice.', image: SCROLLTIDE_MEDIA.port_main },
  { title: 'Chromatic Pulse', detail: 'Warm halation and tactile film response.', image: SCROLLTIDE_MEDIA.port_right1 },
  { title: 'Horizon Glow', detail: 'Anamorphic lens flare with spring focus.', image: SCROLLTIDE_MEDIA.port_right2 },
  { title: 'Studio Daylight', detail: 'Balanced key light and a soft edge.', image: SCROLLTIDE_MEDIA.port_left },
];
export const RING_COLORS = [
  '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#10b981', '#14b8a6',
  '#06b6d4', '#0ea5e9', '#6366f1', '#a855f7', '#d946ef', '#f43f5e', '#fb923c', '#facc15', '#2dd4bf',
] as const;

export interface Dial {
  key: string;
  label: string;
  min: number;
  max: number;
  initial: number;
  unit: '°' | 'px' | '×';
  step: number;
}
function dial(key: string, label: string, min: number, max: number, initial: number, unit: Dial['unit'], step = 1): Dial {
  return { key, label, min, max, initial, unit, step };
}
export function dialReading(value: number, unit: Dial['unit']): string {
  return unit === '×' ? value.toFixed(2) : value + unit;
}
export type SceneId = 'folder' | 'bookmark' | 'arc' | 'slider' | 'spotlight' | 'ring';
export interface Exhibit {
  id: SceneId;
  component: string;
  number: string;
  title: string;
  material: 'light' | 'white' | 'copper';
  cue: string;
  initialIndex: number;
  titles: string[];
  presets: { index: number; label: string; zoom?: boolean; rotation?: number }[];
  dials: [Dial, Dial, Dial];
}
export const EXHIBITS: Exhibit[] = [
  {
    id: 'folder', component: 'CardFolder', number: '01', title: 'Card — Folder', material: 'light',
    cue: '悬停或点击卡片', initialIndex: 0, titles: FOLDERS.map(item => item.title),
    presets: FOLDERS.map((item, index) => ({ index, label: item.tag })),
    dials: [dial('tilt', 'Flap Tilt', -35, -5, -18, '°'), dial('lift', 'Sheet Lift', 8, 38, 22, 'px'), dial('scale', 'Active Scale', 1, 1.15, 1.06, '×', 0.01)],
  },
  {
    id: 'bookmark', component: 'CardBookmark', number: '02', title: 'Card — Bookmark', material: 'light',
    cue: '悬停或点击卡片', initialIndex: 0, titles: BOOKMARKS.map(item => item.headline),
    presets: [{ index: 0, label: 'SAVE · TALK' }, { index: 1, label: 'LEVEL +190%' }, { index: 2, label: 'ONE CALL' }],
    dials: [dial('lift', 'Hover Lift', 6, 32, 18, 'px'), dial('rotate', '3D RotateX', 0, 18, 6, '°'), dial('wave', 'Wave Scale', 1, 1.35, 1.18, '×', 0.01)],
  },
  {
    id: 'arc', component: 'ArcFocusCarousel', number: '03', title: 'Arc Focus Carousel', material: 'white',
    cue: '拖动、点击或按方向键', initialIndex: 2, titles: CLAYS.map(item => item[0]),
    presets: [2, 3, 4].map(index => ({ index, label: CLAYS[index]![0] })),
    dials: [dial('radius', 'Arc Radius', 110, 240, 165, 'px'), dial('spacing', 'Spacing', 12, 32, 21.5, '°', 0.5), dial('scale', 'Active Scale', 1.10, 1.55, 1.34, '×', 0.01)],
  },
  {
    id: 'slider', component: 'CircularUISlider', number: '04', title: 'Circular UI Slider', material: 'copper',
    cue: '拖动、点击或按方向键', initialIndex: 3, titles: CYLINDER.map(item => item.title),
    presets: [3, 5, 1].map(index => ({ index, label: CYLINDER[index]!.title })),
    dials: [dial('radius', 'Ring Radius', 90, 180, 138, 'px'), dial('tilt', 'Ring Tilt', -22, 10, -7, '°'), dial('turn', 'Perspective', 15, 60, 38, '°')],
  },
  {
    id: 'spotlight', component: 'SpotlightCarousel', number: '05', title: 'Spotlight Carousel', material: 'light',
    cue: '拖动、点击或按方向键', initialIndex: 1, titles: PORTRAITS.map(item => item.title),
    presets: [1, 2, 3].map(index => ({ index, label: PORTRAITS[index]!.title })),
    dials: [dial('spacing', 'Card Spacing', 40, 95, 66, 'px'), dial('scale', 'Hero Scale', 1.05, 1.4, 1.22, '×', 0.01), dial('side', 'Side Scale', 0.6, 0.95, 0.82, '×', 0.01)],
  },
  {
    id: 'ring', component: 'ImageCarouselRing', number: '06', title: 'Image Carousel Ring', material: 'white',
    cue: '拖动或按方向键旋转，点击放大', initialIndex: 4, titles: RING_COLORS.map((_, index) => '图片卡片 ' + String(index + 1).padStart(2, '0')),
    presets: [{ index: 4, label: 'Cascade Ring', rotation: 0 }, { index: 4, label: 'Zoom Card #05', rotation: 4, zoom: true }, { index: 13, label: 'Studio Orbit', rotation: 9 }],
    dials: [dial('roll', 'Ring Roll', -25, 35, 16, '°'), dial('zoom', 'Zoom Scale', 1.2, 1.85, 1.55, '×', 0.01), dial('radius', 'Orbit Radius', 75, 145, 112, 'px')],
  },
];
// The exported module reuses the production stylesheet and original card faces. Keep geometry in CSS
// so a tuned pose and its copy use identical perspective, pivot points, materials and media queries.
function faceJsx(node: Node, indent: string): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ? indent + '{' + JSON.stringify(node.textContent) + '}' : '';
  if (!(node instanceof Element)) return '';
  const tag = node.localName;
  if (!['span','strong','small','img','svg','path','circle','rect','g'].includes(tag)) return '';
  const attributes = Array.from(node.attributes, ({ name, value }) => {
    const prop = name === 'class' ? 'className' : /^(aria|data)-/.test(name) ? name :
      name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    return ' ' + prop + '={' + JSON.stringify(value) + '}';
  }).join('');
  const children = Array.from(node.childNodes, child => faceJsx(child, indent + '  ')).filter(Boolean);
  const start = indent + '<' + tag + attributes;
  return children.length ? start + '>\n' + children.join('\n') + '\n' + indent + '</' + tag + '>' : start + ' />';
}

const samplePlayer = `function Specimen({ config, faces }) {
  const { id, title, number, material, cue, titles, dials, presets, captured } = config;
  const [values, setValues] = useState(captured.values);
  const [active, setActive] = useState(captured.index);
  const [open, setOpen] = useState(captured.open);
  const [shift, setShift] = useState(0);
  const [rotation, setRotation] = useState(captured.rotation);
  const drag = useRef(null);
  const suppress = useRef(false);
  const linear = id === "folder" || id === "bookmark";
  const count = titles.length;
  const wrap = n => ((n % count) + count) % count;
  const select = (n, opened = id === "folder") => { setActive(wrap(n)); setOpen(opened); };
  const vars = Object.fromEntries(dials.map((dial, i) => ["--" + dial.key, values[i]]));
  function reset() {
    setValues(dials.map(dial => dial.initial));
    select(config.initialIndex);
    setRotation(0);
    setShift(0);
  }
  function step(delta) {
    const nextRotation = wrap(rotation + delta);
    const next = wrap(id === "ring" ? config.initialIndex - nextRotation : active + delta);
    if (id === "ring") setRotation(nextRotation);
    select(next);
    return next;
  }
  function track(event) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!start.moved && (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(event.clientY - start.y))) return;
    start.moved = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setShift(Math.max(-1, Math.min(1, -dx / 105)));
  }
  function release(event, commit) {
    if (drag.current?.id !== event.pointerId) return;
    const { x, moved } = drag.current;
    drag.current = null;
    setShift(0);
    if (moved) {
      suppress.current = true;
      const dx = event.clientX - x;
      if (commit && Math.abs(dx) >= 24) step((dx < 0 ? 1 : -1) * (id === "ring" ? 2 : 1));
    }
  }
  return (
    <article className={"st-cell " + material} aria-label={title}>
      <div className="st-cell-grid">
        <div className="st-display">
          <header className="st-head"><span className="st-num">{number}</span><h2>{title}</h2><span className="st-cue">{cue}</span></header>
          <div className="st-viewport" role="group" aria-label={title} data-carousel={!linear} data-dragging={shift !== 0}
            style={{ ...vars, "--focus": active + shift }}
            onPointerDown={event => {
              suppress.current = false;
              if (!linear && event.isPrimary && event.button === 0 && !event.target.closest('.st-arc-caption')) drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
            }}
            onPointerMove={track} onPointerUp={event => release(event, true)}
            onPointerCancel={event => release(event, false)} onLostPointerCapture={event => release(event, false)}
            onClickCapture={event => { if (suppress.current && event.detail) { suppress.current = false; event.stopPropagation(); } }}
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const next = step(event.key === "ArrowRight" ? 1 : -1);
              if (event.target.matches('.st-card')) event.currentTarget.querySelectorAll(".st-card")[next]?.focus({ preventScroll: true });
            }}>
            {id === "spotlight" && <span className="st-beam" aria-hidden="true" />}
            <div className="st-deck">
              {faces.map((face, i) => {
                const offset = i - active;
                const distance = id === "slider" ? wrap(offset + 3) - 3 : offset;
                const angle = (i + rotation + shift * 2) * 20;
                const depth = id === "ring" ? Math.sin(angle * Math.PI / 180) : Math.cos((distance - shift) * Math.PI / 4);
                const selected = i === active;
                const raised = selected && open;
                const order = id === "slider" || id === "ring" ? Math.round((depth + 1) * 18) : 30 - Math.abs(distance) * 4;
                return <button key={titles[i]} type="button" className={"st-card st-" + id + " st-color-" + i}
                  data-active={selected} data-open={raised} data-back={depth < (id === "ring" ? 0 : -.1)}
                  data-distance={Math.abs(distance)} data-skin={config.skins?.[i]}
                  style={{ "--i": i, "--d": distance - shift, "--ring-angle": angle + "deg", zIndex: raised ? 55 : selected ? 42 : order }}
                  aria-label={titles[i]} aria-pressed={id === "folder" || id === "ring" ? raised : selected}
                  tabIndex={selected ? 0 : -1}
                  onPointerEnter={event => { if (linear && event.pointerType === "mouse" && i !== active) select(i); }}
                  onClick={() => {
                    if (id === "ring" && raised) select(config.initialIndex - rotation);
                    else select(i, (id === "folder" || id === "ring") && !raised);
                  }}>{face}</button>;
              })}
            </div>
            {config.captions && <div className="st-arc-caption">
              <button className="st-arrow" type="button" aria-label="上一张" onClick={() => step(-1)}>‹</button>
              <p aria-live="polite"><strong>{titles[active]}</strong><span>{config.captions[active]}</span></p>
              <button className="st-arrow" type="button" aria-label="下一张" onClick={() => step(1)}>›</button>
            </div>}
          </div>
          <div className="st-floorbar">
            <div className="st-presets" role="group" aria-label={title + " 预设"}>
              {presets.map(p => <button key={p.label} type="button" className="st-preset"
                aria-pressed={p.index === active && (id === "ring" ? p.rotation === rotation && Boolean(p.zoom) === open : id !== "folder" || open)}
                onClick={() => {
                  if (p.rotation !== undefined) setRotation(p.rotation);
                  select(p.index, id === "folder" || Boolean(p.zoom));
                }}>{p.label}</button>)}
            </div>
          </div>
        </div>
        <aside className="st-dials" aria-label={title + " 物理参数"}>
          <h3>物理参数</h3>
          <div className="st-dial-list">{dials.map((dial, i) => {
            const reading = dial.unit === "×" ? values[i].toFixed(2) : values[i] + dial.unit;
            return <label className="st-dial" key={dial.key}>
              <span className="st-dial-line"><span>{dial.label}</span><output className="st-reading">{reading}</output></span>
              <input type="range" min={dial.min} max={dial.max} step={dial.step} value={values[i]}
                aria-label={dial.label} aria-valuetext={reading} onChange={event => {
                  const value = event.currentTarget.valueAsNumber;
                  setValues(old => old.map((v, index) => index === i ? value : v));
                }} />
            </label>;
          })}</div>
          <div className="st-actions">
            <button type="button" className="st-action" onClick={reset}>Reset</button>
            <button type="button" className="st-action" onClick={() => step(id === "ring" ? 3 : 1)}>Replay</button>
          </div>
        </aside>
      </div>
    </article>
  );
}`;

export function createExhibitSource(stage: HTMLElement, exhibits: Exhibit[], css: string): string {
  const wrappers: string[] = [];
  const definitions: string[] = [];
  for (const exhibit of exhibits) {
    const cell = stage.querySelector<HTMLElement>(`[data-stage="${exhibit.id}"]`)!;
    const values = Array.from(cell.querySelectorAll<HTMLInputElement>('input[type="range"]'), input => input.valueAsNumber);
    const captured = {
      values, index: Number(cell.dataset.activeIndex), open: cell.dataset.expanded === 'true', rotation: Number(cell.dataset.rotation ?? 0),
    };
    const faces = Array.from(cell.querySelectorAll('.st-card'), button =>
      '  <>\n' + Array.from(button.childNodes, node => faceJsx(node, '    ')).filter(Boolean).join('\n') + '\n  </>');
    const { component, ...config } = exhibit;
    const props = {
      ...config, captured,
      ...(exhibit.id === 'arc' && { captions: CLAYS.map(item => item[1]) }),
      ...(exhibit.id === 'slider' && { skins: CYLINDER.map(item => item.skin) }),
    };
    wrappers.push(`function ${component}() {\n  return <Specimen config={${exhibit.id}Config} faces={${exhibit.id}Faces} />;\n}`);
    definitions.push(`const ${exhibit.id}Config = ${JSON.stringify(props, null, 2)};\n\nconst ${exhibit.id}Faces = [\n${faces.join(',\n')}\n];`);
  }
  const labels = exhibits.map(exhibit => '        <' + exhibit.component + ' />');
  const cssLiteral = '`' + css.replaceAll('\\','\\\\').replaceAll('`','\\`').replaceAll('${','\\${') + '`';
  return [
    'import React, { useRef, useState } from "react";',
    `export default function ${exhibits.length === 1 ? exhibits[0]!.component + 'Exhibit' : 'ScrolltideTactileStudio'}() {
  return (
    <div className="st-studio">
      <style>{styles}</style>
      <main className="st-gallery" data-layout="${exhibits.length === 1 ? 'focus' : stage.dataset.layout}">
${labels.join('\n')}
      </main>
    </div>
  );
}`,
    ...wrappers, samplePlayer, ...definitions, 'const styles = ' + cssLiteral + ';',
  ].join('\n\n');
}
