import type { MagneticFolderItem } from '../magnetic-folder-card/index.js';
import type { BookmarkDeckItem } from '../lifting-bookmark-deck/index.js';
import type { CylinderSlide } from '../cylinder-3d-carousel/index.js';

export const FOLDERS: MagneticFolderItem[] = [
  { num: '01', title: 'Pigment studies', description: 'Mineral violet', tag: 'PURPLE' },
  { num: '02', title: 'Paper forms', description: 'Coral edition', tag: 'CORAL' },
  { num: '03', title: 'Light tests', description: 'Cyan proofs', tag: 'CYAN' },
];
export const BOOKMARKS: BookmarkDeckItem[] = [
  { brand: 'Archive Studio®', headline: 'Let’s Talk.', caption: 'Electric blue', wavePath: 'M-10 47 C15 12 35 11 60 38 S101 74 140 24' },
  { brand: 'Level Up®', headline: '+190%', caption: 'Vermilion', wavePath: 'M-10 30 C16 64 36 66 61 35 S105 8 140 42' },
  { brand: 'Spider’s Lair®', headline: 'One Call.', caption: 'Ultraviolet', wavePath: 'M-12 47 C19 52 39 5 64 23 S98 74 140 20' },
];
export const CLAYS = [
  ['Raw Clay', '矿泥 · 天然颗粒'], ['Linen Ochre', '织纹 · 柔和漫反射'], ['Warm Neutrals', '原土 · 哑光陶坯'],
  ['Shaped by Hand', '手作 · 指纹压痕'], ['Soft Bronze', '青铜 · 缎面光泽'], ['Brushed Brass', '黄铜 · 细密拉丝'],
  ['Smoked Umber', '烟褐 · 深焙泥料'],
] as const;
export const CYLINDER: CylinderSlide[] = [
  { id: 'velocity', title: 'Sprint Velocity', subtitle: 'Six squads in sync', meta: '−38% cycle time' },
  { id: 'north', title: 'Northbound', subtitle: 'Release telemetry', meta: 'Metrics +42%' },
  { id: 'rollout', title: 'Rollout Notes', subtitle: 'Zero-config onboarding', meta: '200 seats' },
  { id: 'version', title: 'Version History', subtitle: 'Design token ledger', meta: 'v3.2 / Live sync' },
  { id: 'ship', title: 'Shipping Log', subtitle: 'From canvas to JSX', meta: '3× velocity' },
  { id: 'meridian', title: 'Meridian CRM', subtitle: 'Pipeline overview', meta: 'Q4 forecast' },
  { id: 'tokens', title: 'Token Studio', subtitle: 'Variables & curves', meta: 'Design systems' },
  { id: 'edge', title: 'Cloud Edge', subtitle: 'Global preview nodes', meta: '99.99% uptime' },
];
export const PORTRAITS = ['Velvet Shadow', 'Quiet Confidence', 'Chromatic Pulse', 'Horizon Glow', 'Studio Daylight'];
export const PRINTS = [
  ['Estuary', '#203e62', '#89bacc'], ['Monolith', '#a14632', '#f5b987'], ['Clay Moon', '#5b3451', '#e5a6b8'],
  ['Passage', '#304739', '#bccc9f'], ['Solar Fold', '#244e82', '#ffb668'], ['Salt Lake', '#31656d', '#cfdfc3'],
  ['Contour', '#6c4438', '#eccfab'], ['Low Tide', '#3c4679', '#b8bfea'], ['Ochre Field', '#75532c', '#f0cc78'],
  ['Interval', '#7f343d', '#f3b0a2'], ['Headland', '#235863', '#a4e1d3'], ['Night Loom', '#44365c', '#cec1df'],
  ['Apricot', '#703b27', '#f7b584'], ['Plateau', '#454e39', '#d7daa4'], ['Undertow', '#314862', '#a2c5dc'],
  ['Sienna', '#7d3c35', '#edad86'], ['Sundial', '#55522e', '#e9d799'], ['Islet', '#28554e', '#b9d9bb'],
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
  return (unit === '×' ? value.toFixed(2) : String(value)) + unit;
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
  presets: { index: number; label: string; zoom?: boolean }[];
  dials: [Dial, Dial, Dial];
}
export const EXHIBITS: Exhibit[] = [
  {
    id: 'folder', component: 'CardFolder', number: '01', title: 'Card — Folder', material: 'light',
    cue: '悬停选档 · 点击开合', initialIndex: 0, titles: FOLDERS.map(item => item.title),
    presets: FOLDERS.map((item, index) => ({ index, label: item.tag })),
    dials: [dial('tilt', 'Flap Tilt', -35, -5, -18, '°'), dial('lift', 'Sheet Lift', 8, 38, 22, 'px'), dial('scale', 'Active Scale', 1, 1.15, 1.06, '×', 0.01)],
  },
  {
    id: 'bookmark', component: 'CardBookmark', number: '02', title: 'Card — Bookmark', material: 'light',
    cue: '悬停或点选书签', initialIndex: 0, titles: BOOKMARKS.map(item => item.headline),
    presets: [{ index: 0, label: 'SAVE · TALK' }, { index: 1, label: 'LEVEL +190%' }, { index: 2, label: 'ONE CALL' }],
    dials: [dial('lift', 'Hover Lift', 6, 32, 18, 'px'), dial('rotate', '3D RotateX', 0, 18, 6, '°'), dial('wave', 'Wave Scale', 1, 1.35, 1.18, '×', 0.01)],
  },
  {
    id: 'arc', component: 'ArcFocusCarousel', number: '03', title: 'Arc Focus Carousel', material: 'white',
    cue: '拖动或按左右方向键', initialIndex: 2, titles: CLAYS.map(item => item[0]),
    presets: [2, 3, 4].map(index => ({ index, label: CLAYS[index]![0] })),
    dials: [dial('radius', 'Arc Radius', 110, 240, 165, 'px'), dial('spacing', 'Spacing', 12, 32, 21.5, '°', 0.5), dial('scale', 'Active Scale', 1.10, 1.55, 1.34, '×', 0.01)],
  },
  {
    id: 'slider', component: 'CircularUISlider', number: '04', title: 'Circular UI Slider', material: 'copper',
    cue: '拖动或按左右方向键', initialIndex: 3, titles: CYLINDER.map(item => item.title),
    presets: [3, 5, 1].map(index => ({ index, label: CYLINDER[index]!.title })),
    dials: [dial('radius', 'Ring Radius', 90, 180, 138, 'px'), dial('tilt', 'Ring Tilt', -22, 10, -7, '°'), dial('turn', 'Perspective', 15, 60, 38, '°')],
  },
  {
    id: 'spotlight', component: 'SpotlightCarousel', number: '05', title: 'Spotlight Carousel', material: 'light',
    cue: '拖动或按左右方向键', initialIndex: 1, titles: PORTRAITS,
    presets: [1, 2, 3].map(index => ({ index, label: PORTRAITS[index]! })),
    dials: [dial('spacing', 'Card Spacing', 40, 95, 66, 'px'), dial('scale', 'Hero Scale', 1.05, 1.4, 1.22, '×', 0.01), dial('side', 'Side Scale', 0.6, 0.95, 0.82, '×', 0.01)],
  },
  {
    id: 'ring', component: 'ImageCarouselRing', number: '06', title: 'Image Carousel Ring', material: 'white',
    cue: '拖动转环 · 点击放大', initialIndex: 0, titles: PRINTS.map(item => item[0]),
    presets: [{ index: 0, label: 'Cascade Ring' }, { index: 4, label: 'Zoom #05', zoom: true }, { index: 9, label: 'Studio Orbit' }],
    dials: [dial('roll', 'Ring Roll', -25, 35, 16, '°'), dial('zoom', 'Zoom Scale', 1.2, 1.85, 1.55, '×', 0.01), dial('radius', 'Orbit Radius', 75, 145, 112, 'px')],
  },
];
// The exported module reuses the production stylesheet and the actual vector faces. Keep geometry in CSS
// so a tuned pose and its copy use identical perspective, pivot points, materials and media queries.
function faceJsx(node: Node, indent: string): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ? indent + '{' + JSON.stringify(node.textContent) + '}' : '';
  if (!(node instanceof Element)) return '';
  const tag = node.localName;
  if (!['span','strong','small','svg','path','circle','rect','g'].includes(tag)) return '';
  const attributes = Array.from(node.attributes, ({ name, value }) => {
    const prop = name === 'class' ? 'className' : name.startsWith('aria-') ? name :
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
      if (commit && Math.abs(dx) >= 24) select(active + (dx < 0 ? 1 : -1));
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
              if (!linear && event.isPrimary && event.button === 0) drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
            }}
            onPointerMove={track} onPointerUp={event => release(event, true)}
            onPointerCancel={event => release(event, false)} onLostPointerCapture={event => release(event, false)}
            onClickCapture={event => { if (suppress.current && event.detail) { suppress.current = false; event.stopPropagation(); } }}
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const next = wrap(active + (event.key === "ArrowRight" ? 1 : -1));
              select(next);
              event.currentTarget.querySelectorAll(".st-card")[next]?.focus({ preventScroll: true });
            }}>
            <span className="st-floor" aria-hidden="true" />
            {id === "spotlight" && <span className="st-beam" aria-hidden="true" />}
            <div className="st-deck">
              {faces.map((face, i) => {
                const d = wrap(i - active + Math.floor(count / 2)) - Math.floor(count / 2) - shift;
                const depth = Math.cos(d * 2 * Math.PI / count);
                const raised = i === active && open;
                const order = id === "ring" || id === "slider" ? 30 + Math.round(depth * 14) : 25 - Math.round(Math.abs(d) * 3);
                return <button key={titles[i]} type="button" className={"st-card st-" + id + " st-color-" + i}
                  data-active={i === active} data-open={raised} data-back={depth < -0.1}
                  style={{ "--i": i, "--d": d, zIndex: raised ? 55 : order }}
                  aria-label={titles[i]} aria-pressed={id === "folder" || id === "ring" ? raised : i === active}
                  tabIndex={i === active ? 0 : -1}
                  onPointerEnter={event => { if (linear && event.pointerType === "mouse" && i !== active) select(i); }}
                  onClick={() => select(i, (id === "folder" || id === "ring") && !raised)}>{face}</button>;
              })}
            </div>
          </div>
          {config.captions && <p className="st-arc-caption" aria-live="polite"><strong>{titles[active]}</strong><span>{config.captions[active]}</span></p>}
          <div className="st-floorbar">
            <div className="st-presets" role="group" aria-label={title + " 预设"}>
              {presets.map(p => <button key={p.label} type="button" className="st-preset"
                aria-pressed={p.index === active && (id === "ring" ? Boolean(p.zoom) === open : id !== "folder" || open)}
                onClick={() => select(p.index, id === "folder" || Boolean(p.zoom))}>{p.label}</button>)}
            </div>
            {!linear && <div className="st-sample-nav">
              <button className="st-arrow" type="button" aria-label="上一张" onClick={() => select(active - 1)}>‹</button>
              <button className="st-arrow" type="button" aria-label="下一张" onClick={() => select(active + 1)}>›</button>
            </div>}
          </div>
        </div>
        <aside className="st-dials" aria-label={title + " 物理参数"}>
          <h3>物理参数</h3>
          <div className="st-dial-list">{dials.map((dial, i) => {
            const reading = (dial.unit === "×" ? values[i].toFixed(2) : values[i]) + dial.unit;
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
            <button type="button" className="st-action" onClick={() => select(active + (id === "ring" ? 3 : 1))}>Replay</button>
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
    const captured = { values, index: Number(cell.dataset.activeIndex), open: cell.dataset.expanded === 'true' };
    const faces = Array.from(cell.querySelectorAll('.st-card'), button =>
      '  <>\n' + Array.from(button.childNodes, node => faceJsx(node, '    ')).filter(Boolean).join('\n') + '\n  </>');
    const { component, ...config } = exhibit;
    const props = { ...config, captured, ...(exhibit.id === 'arc' && { captions: CLAYS.map(item => item[1]) }) };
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
