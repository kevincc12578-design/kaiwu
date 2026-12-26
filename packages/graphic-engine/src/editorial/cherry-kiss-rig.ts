import { poseRigLayers, evaluateLive2DState } from './procedural-rig.js';
import type { Live2DKeyframeTrack, Live2DParamState, Live2DRigSpecV1, RigDocument, RigLayer } from './procedural-rig.js';

export function createCherryKissRig(): Live2DRigSpecV1 {
  const track = (param: Live2DKeyframeTrack['param'], points: number[][]): Live2DKeyframeTrack =>
    ({ param, keyframes: points.map(([timeSec, value]) => ({ timeSec: timeSec!, value: value!, easing: 'easeInOutSine' })) });
  const blink = (lag: number) => [[0, 0], [.14 + lag, 0], [.34 + lag, 0], [.46 + lag, .99],
    [1.92, .99], [2.02 + lag, 0], [2.14 + lag, 0], [2.26 + lag, .99], [2.85, .99],
    [5.7, 1], [6.46, .99], [6.58 + lag, 0], [6.78 + lag, 0], [7.125, 0]];
  return {
    rigId: 'cherry-kiss-v1', durationSec: 7.125, fps: 60, loop: true, mouseTracking: true,
    mode: 'procedural-layered', expressionPreset: 'sweet-obsession-loop',
    springMass: 1, springStiffness: 140, springDamping: 14,
    tracks: [
      track('ParamEyeLOpen', blink(0)), track('ParamEyeROpen', blink(.024)),
      track('ParamMouthOpenY', [[0, .92], [.14, .92], [1.85, .92], [2.15, 0],
        [2.85, 0], [4.35, 0], [4.65, 1], [5.7, 1], [6.85, .95], [7.125, .92]]),
    ],
    partBindings: {
      headLayerId: 'ck-portrait', eyesOverlayLayerId: 'ck-eyes', mouthOverlayLayerId: 'ck-smile',
      hairLeftLayerId: 'ck-locks', hairRightLayerId: 'ck-locks', handsLayerId: 'ck-gesture',
      backHeartsLayerId: 'ck-confetti', frontHeartsLayerId: 'ck-jelly',
    },
  };
}

/** Shared registration point for face, bangs and gesture. The registered 960 × 536 frame is never stretched. */
export function cherryKissLayers(width: number, height: number) {
  type Kind = 'backdrop-gradient' | 'stroked-display-type' | 'live2d-character' | 'text-block';
  type Role = 'backdrop' | 'bgTypography' | 'midSubject' | 'fgAccent' | 'fgTypography';
  const tallArt = Math.min(1, width / height * 1.08);
  const w = tallArt * height / width * 960 / 536;
  const layer = (part: string, name: string, kind: Kind, euRole: Role, parallaxDepth: number,
    color: string, x = .5, y = 1-tallArt/2, span = w, tall = tallArt, extra: RigLayer['props'] = {}) => ({
      id: 'ck-' + part, name, kind, euRole, parallaxDepth, visible: true, locked: part === 'portrait',
      blendMode: 'normal' as const, opacity: 1,
      transform: { x, y, width: span, height: tall, scaleX: 1, scaleY: 1, rotation: 0 },
      props: { live2dPart: part, color, seed: 37,
        ...(kind === 'live2d-character' ? { assetKey: 'ck_' + part, fit: 'stretch' } : {}), ...extra },
    });
  return [
    layer('amber', '暖琥珀 · 糖纸光晕', 'backdrop-gradient', 'backdrop', -.35, '#FFBA68', .5, .5, 1.08, 1.08,
      { variant: 'radial', from: '#FFF4CC', to: '#F59755' }),
    layer('kana', '奶油硬影 · チュッ', 'stroked-display-type', 'bgTypography', -.18, '#FFF0C9',
      .5, .34, .96, .58, { text: 'チュッ', fontSize: 322, stroke: '#6B2F30', strokeWidth: 14 }),
    layer('confetti', '可可与奶油 · 浮心', 'live2d-character', 'fgAccent', -.18, '#522033', .5, .5, 1, 1),
    layer('portrait', '绯樱 · 头身与衣领', 'live2d-character', 'midSubject', .08, '#54273D'),
    layer('eyes', '心瞳 · 睫毛与泪珠', 'live2d-character', 'midSubject', .08, '#DB245B'),
    layer('smile', '莓果微笑 · 小虎牙', 'live2d-character', 'midSubject', .08, '#8C2742'),
    layer('locks', '双卷发 · 刘海与樱桃发簪', 'live2d-character', 'midSubject', .08, '#54273D'),
    layer('gesture', '指尖比心 · 蕾丝袖口', 'live2d-character', 'midSubject', .08, '#FFE3D1'),
    layer('jelly', '果冻心 · 高光', 'live2d-character', 'fgAccent', .42, '#FF477F'),
    layer('title', '雕花衬线 · 手写副标', 'text-block', 'fgTypography', .25, '#F3F3FF',
      .5, .885, .67, .22, { text: 'CHERRY KISS', subtitle: 'Sweet Obsession', fontSize: 110,
        fontWeight: 900, stroke: '#FFF4D3', strokeWidth: 9, subtitleColor: '#B31646' }),
  ];
}

type Pose = Record<string, Record<string, string | number>>;

// The SVG serializer and the incremental DOM player use the same local joint attributes.
function jointPose(s: Live2DParamState): Pose {
  const h = s.ParamHeartGlow, pulse = s.ParamHandPulse, sway = s.ParamHairSway;
  const mouth = s.ParamMouthOpenY, eyes = (s.ParamEyeLOpen + s.ParamEyeROpen)/2;
  const fade = (v: number) => Math.min(1, Math.max(0, (v-.12)/.88));
  const pose: Pose = {
    collar: { transform: 'translate(480 536) scale('+(1+.014*s.ParamBreath)+' '+(1+.022*s.ParamBreath)+') translate(-480 -536)' },
    'curl-1': { transform: 'rotate(' + sway*1.5 + ' 480 75)' },
    tip1: { transform: 'rotate(' + sway*1.9 + ' 480 75)' },
    hands: { transform: 'translate(483 389) scale('+(1+.026*pulse)+') translate(-483 '+(-389-4*pulse)+')' },
    jelly: { transform: 'translate(483 392) scale(' + (.47 + .09*h) + ')' },
    radiance: { opacity: .43+.52*h, transform: 'scale('+(1+.19*h)+')' },
    smile: { opacity: 1-fade(mouth), transform: 'translate(0 ' + (mouth*-.4).toFixed(3) + ')' },
    fang: { opacity: fade(mouth), transform: 'translate(0 ' + ((1-mouth)*.4).toFixed(3) + ')' },
    aperture1: { opacity: fade(eyes), transform: 'translate(0 ' + ((1-eyes)*.6).toFixed(3) + ')' },
    closed: { opacity: 1-fade(eyes) },
    tear1: { opacity: s.ParamTearShimmer*.86 },
  };
  // Each harmonic is a phase-shifted combination of two independent periodic channels.
  for (let i = 0; i < 9; i++) {
    const x = Math.sin(i * 2.4) * (s.ParamAngleZ * 2) + Math.cos(i) * (pulse - .5) * 10;
    const y = Math.cos(i * 2.4) * (s.ParamAngleZ * 3) + Math.sin(i) * (h - .5) * 9;
    pose['float' + i] = { transform: 'translate(' + x + ' ' + y + ') rotate(' + (x * .65) + ')' };
  }
  return pose;
}

const heart = 'M0 48 C-14 32 -63 7 -49 -28 Q-31 -61 0 -32 Q31 -61 49 -28 C63 7 14 32 0 48Z';
const star = 'M0 -20 Q2 -2 15 0 Q2 2 0 20 Q-2 2 -15 0 Q-2 -2 0 -20Z';
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colorOf = (color: unknown) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : '#532037';
const neutral = evaluateLive2DState(createCherryKissRig(), 0);

// Registered crop coordinates for this rig. The package stays independent of the
// asset catalog. webgl-live2d.test.ts checks every registration against the pack.
function crop(id: string, role: string, name: string, x: number, y: number, width: number, height: number) {
  return { id, role, name, file: id + '.png', bounds: { x, y, width, height } };
}
export const cherryKissParts = [
  crop('hair_back', 'hair_back', '后发', 0.286458, 0.035448, 0.432292, 0.576493),
  crop('body_torso', 'body_torso', '毛领大衣躯干', 0.261458, 0.404851, 0.496875, 0.595149),
  crop('face_base', 'face_base', '厚涂脸底', 0.394792, 0.132463, 0.210417, 0.429104),
  crop('eyes_obsess', 'eyes_state_b', '心瞳睁眼', 0.417708, 0.330224, 0.1625, 0.097015),
  crop('eyes_sweet', 'eyes_state_a', '甜美闭眼', 0.4, 0.302239, 0.196875, 0.152985),
  crop('mouth_closed', 'mouth_closed', '甜美微笑嘴', 0.453125, 0.427239, 0.102083, 0.121269),
  crop('mouth_open', 'mouth_open', '微张小虎牙', 0.45, 0.419776, 0.108333, 0.136194),
  crop('hair_front', 'hair_front', '前发刘海', 0.35625, 0.001866, 0.295833, 0.626866),
  crop('hands_gesture', 'hands_gesture', '比心双手', 0.272917, 0.593284, 0.466667, 0.406716),
];
export const cherryKissFiles = [...cherryKissParts.map(p => 'live2d-parts/' + p.file),
  'duality-sweet.png', 'duality-obsess.png', 'duality-fang.png'];

// Eager inline imports in the offline Vite build. CLI rendering reads the identical
// checked-in bytes lazily without a bundler or a dependency on PNG module loaders.
const bundled: Record<string,string> = typeof window === 'undefined' ? {} :
  // @ts-ignore Vite macro, unavailable to the standalone engine's DOM-only tsconfig
  import.meta.glob(['../../../../assets/v37/editorial/live2d-parts/*.png',
    '../../../../assets/v37/editorial/duality-*.png'], { eager: true, query: '?inline', import: 'default' });
let originals: Record<string,string> | undefined;
function artwork() {
  if (originals) return originals;
  const entries = cherryKissFiles.map(file => {
    const path = '../../../../assets/v37/editorial/' + file;
    let uri = bundled[path];
    if (!uri?.startsWith('data:image/png;base64,')) {
      const fs = typeof process !== 'undefined' && process.getBuiltinModule('node:fs');
      if (!fs) throw Error('MISSING_CHERRY_ART ' + file);
      uri = 'data:image/png;base64,' + fs.readFileSync(new URL(path, import.meta.url)).toString('base64');
    }
    return [file.split('/').pop()!.slice(0,-4), uri] as const;
  });
  return originals = Object.fromEntries(entries);
}

export function renderLive2DLayerSvg(layer: RigLayer, width: number, height: number, highlightsOnly = false): string {
  const p = layer.props, part = p.live2dPart;
  const color = colorOf(p.color), text = escape(String(p.text || ''));
  const font = Math.max(1, Math.min(600, Number(p.fontSize) || 100));
  const state = { ...neutral };
  for (const key of Object.keys(state) as (keyof Live2DParamState)[]) {
    const value = p[key];
    if (typeof value === 'number' && Number.isFinite(value)) state[key] = value;
  }
  const pose = jointPose(state);
  const bone = (name: string) => 'data-ck-joint="' + name + '" ' +
    Object.entries(pose[name]!).map(([k, v]) => k + '="' + v + '"').join(' ');
  const panel = (w: number, h: number, body: string) =>
    `<g transform="scale(${width/w} ${height/h})" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  const id = 'ck' + Array.from(layer.id).map(ch => ch.codePointAt(0)!.toString(16)).join('_');
  const gradient = (name: string, colors: string[], radial = false) => {
    const tag = radial ? 'radialGradient' : 'linearGradient';
    return `<defs><${tag} id="${id}${name}" ${radial ? '' : 'x2="0" y2="1"'}>${colors.map((c,i) =>
      `<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</${tag}></defs>`;
  };
  if (part === 'amber') return panel(1280,568,`
    ${gradient('sun',['#FFEBA1','#F79A50','#AB4125','#521424'],true)}
    <rect width="1280" height="568" fill="url(#${id}sun)"/>`);
  if (part === 'kana') return panel(1280, 480, [0,1].map(i => `
    <text x="640" y="336" text-anchor="middle" font-weight="900" font-family="Yu Gothic,Microsoft YaHei,sans-serif"
      font-size="${font}" textLength="1200" lengthAdjust="spacingAndGlyphs" transform="translate(${i?0:9} ${i?0:12}) rotate(-7 640 150)"
      fill="${i?color:'#6B2F30'}" stroke="${i?'#FFF9E6':'#6B2F30'}" stroke-width="19" paint-order="stroke">${text}</text>`).join(''));
  if (part === 'confetti') return panel(1280,568,
    [[131,112,.96,-23],[305,75,.32,12],[85,397,.5,-22],[169,490,.85,15],[767,175,.39,9],
     [1042,65,.42,-11],[1180,128,.8,21],[1195,480,.57,-14],[840,494,.36,25]].map(([x,y,r,a],i) => `
      <g transform="translate(${x} ${y})"><g ${bone('float'+i)}><g transform="rotate(${a}) scale(${r})">
        <path d="${heart}" transform="translate(6 7)" fill="#8A3E32"/>
        <path d="${heart}" stroke="#FFF4CA" stroke-width="4" fill="${i%3?color:'#FFF5CF'}"/>
        <path d="M-40 -14Q-37 -31 -24 -30" fill="none" stroke="#efa580" stroke-width="5"/>
        <path d="${star}" transform="translate(45 -38) scale(.9)" fill="white"/>
      </g></g></g>`).join(''));
  if (part === 'title') return panel(900,185,`
    ${gradient('silver',['#FFFFFF','#FBF2E9','#CACDE0','#FFFFFF'])}
    <g text-anchor="middle" paint-order="stroke">
      <text x="450" y="96" font-family="Bodoni MT,Times New Roman,serif" font-size="${font}" letter-spacing="6"
        textLength="854" lengthAdjust="spacingAndGlyphs" stroke="#401324" stroke-width="6" fill="url(#${id}silver)">${text}</text>
      <text x="450" y="134" font-family="Edwardian Script ITC,Segoe Script,cursive" font-size="58"
        stroke="#591626" stroke-width="4" fill="#FFE3C1" transform="rotate(-4 450 134)">${escape(String(p.subtitle || ''))}</text>
    </g>`);
  const image = (key: string) => {
    if (highlightsOnly) return '';
    const b = cherryKissParts.find(q => q.id === key)!.bounds;
    return `<image x="${b.x*960}" y="${b.y*536}" width="${b.width*960}" height="${b.height*536}" href="${artwork()[key]}"/>`;
  };
  const frame = (body: string) => panel(960,536,body);
  if (part === 'portrait') return frame(`
    <g ${bone('curl-1')}>${image('hair_back')}</g><g ${bone('collar')}>${image('body_torso')}</g>${image('face_base')}`);
  if (part === 'eyes') return frame(`
    <g ${bone('closed')}>${image('eyes_sweet')}</g>
    <g ${bone('aperture1')}>${image('eyes_obsess')}</g>
    <g ${bone('tear1')} fill="#FFFCE6"><ellipse cx="431" cy="246" rx="1.4" ry="2.6"/><circle cx="534" cy="237" r="2"/></g>`);
  if (part === 'smile') return frame(`
    <defs><clipPath id="${id}lips"><ellipse cx="483" cy="266" rx="39" ry="23"/></clipPath></defs>
    <g ${bone('smile')} clip-path="url(#${id}lips)">${image('mouth_closed')}</g>
    <g ${bone('fang')} clip-path="url(#${id}lips)">${image('mouth_open')}
      <ellipse cx="480" cy="279" rx="4" ry="1" fill="#FFF6DA" opacity=".68"/></g>`);
  if (part === 'locks') return frame(`<g ${bone('tip1')}>${image('hair_front')}
    <path d="${star}" fill="#FFE9B6" opacity=".72" transform="translate(394 66) scale(.35)"/></g>`);
  if (part === 'gesture') return frame(`<g ${bone('hands')}>${image('hands_gesture')}
    <path d="${star}" fill="#FFF1CE" transform="translate(464 336) scale(.24)"/></g>`);
  if (part === 'jelly') return panel(960,536,`
    ${gradient('drop',['#FFDAC8',color,'#E51660','#FF88A3'])}
    <g ${bone('jelly')}>
      <g ${bone('radiance')}><path d="${heart}" fill="#FFB1BF" opacity=".45" transform="scale(1.09)"/>
        <path d="${heart}" fill="#FFF5CC" opacity=".66" transform="scale(.99)"/>
        <path d="${star}" fill="white" transform="translate(-46 -25) scale(.7)"/>
        <path d="${star}" fill="white" transform="translate(38 16) scale(.5)"/></g>
      <path d="${heart}" transform="scale(.81)" stroke="#FFF2DE" stroke-width="4" fill="url(#${id}drop)"/>
      <path d="M-32 -14Q-26 -32 -13 -23" stroke="#FFF6E0" stroke-width="6" fill="none"/>
      <path d="${star}" fill="white" transform="translate(19 -10) scale(.66)"/>
    </g>`);
  throw new Error('UNKNOWN_LIVE2D_PART');
}

/** The generic V2 image primitive reads the same parts as the live player.
 * A changed assetKey belongs to the designer and must never be overwritten.
 */
export function withCherryKissAssets<T extends RigDocument>(doc: T): T {
  if (!doc.assets) return doc;
  const assets: Record<string,string> = { ...artwork(), ...doc.assets };
  for (const layer of doc.layers) {
    const { live2dPart: part, assetKey } = layer.props;
    if (typeof part !== 'string' || assetKey !== 'ck_' + part) continue;
    // The legacy ck_* tracks hold the independent glints and animated overlays.
    // Raster originals remain straight-alpha PNGs, never nested in SVG assets.
    const w = doc.width * layer.transform.width, h = doc.height * layer.transform.height;
    const body = renderLive2DLayerSvg(layer, w, h, true);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
    assets[assetKey] = 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  return { ...doc, assets };
}

export function applyLive2DStateToDoc<T extends RigDocument>(doc: T, state: Live2DParamState): T {
  return doc.live2d ? withCherryKissAssets(poseRigLayers(doc, state)) : doc;
}

function layerMatrix(t: RigLayer['transform'], w: number, h: number) {
  return 'translate(' + (t.x*w) + ' ' + (t.y*h) + ') rotate(' + t.rotation + ') scale(' +
    t.scaleX + ' ' + t.scaleY + ') translate(' + (-t.width*w/2) + ' ' + (-t.height*h/2) + ')';
}

export function renderLive2DSvg(doc: RigDocument): string {
  const { width, height } = doc;
  const body = doc.layers.filter(l => l.visible).map(layer => {
    const t = layer.transform;
    if (![...Object.values(t), layer.opacity, width, height].every(Number.isFinite)
      || !/^(normal|difference|multiply|screen|overlay|exclusion|color-dodge)$/.test(layer.blendMode)) {
      throw new Error('INVALID_LIVE2D_LAYER');
    }
    const { live2dPart, assetKey } = layer.props;
    const w = t.width * width, h = t.height * height;
    let content: string;
    if (typeof assetKey === 'string' && assetKey !== 'ck_' + live2dPart) {
      const src = doc.assets?.[assetKey];
      if (!src || !/^data:image\/(?:png|jpeg|webp|gif|svg\+xml)(?:;charset=utf-8)?(?:;base64)?,/i.test(src)) {
        throw new Error('INVALID_LIVE2D_ASSET');
      }
      content = `<image width="${w}" height="${h}" href="${escape(src)}"/>`;
    } else {
      content = renderLive2DLayerSvg(layer, w, h);
    }
    return `<g data-layer-id="${escape(layer.id)}" style="mix-blend-mode:${layer.blendMode}" opacity="${layer.opacity}"
      transform="${layerMatrix(t,width,height)}">${content}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" data-live2d-stage="cherry-kiss" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** This function is serialized. Pass closed functions as arguments so bundler renaming is harmless. */
function playOffline(doc: RigDocument, markup: string, evaluate: typeof evaluateLive2DState,
  apply: typeof poseRigLayers, joints: typeof jointPose, matrix: typeof layerMatrix) {
  const rig = doc.live2d!;
  const anchor = document.querySelector('[data-live2d-mount]') || document.body;
  const existing = document.querySelector('#live2d-stage > svg') || Array.from(anchor.querySelectorAll('svg')).find(svg =>
    Array.from(svg.querySelectorAll('[data-layer-id]')).some(l => l.getAttribute('data-layer-id') === rig.partBindings.headLayerId));
  const generated = markup ? document.importNode(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement, true) : null;
  const root = existing || generated;
  if (root?.localName !== 'svg') throw new Error('INVALID_LIVE2D_SVG');
  const stage = root;
  if (existing && generated) {
    // Preserve the kernel's metadata, layer titles and live references held by its export controls.
    const parts = Array.from(generated.querySelectorAll('[data-layer-id]'));
    for (const node of Array.from(existing.querySelectorAll('[data-layer-id]'))) {
      const part = parts.find(p => p.getAttribute('data-layer-id') === node.getAttribute('data-layer-id'));
      if (!part) continue;
      for (const child of Array.from(node.children)) if (child.localName !== 'title') child.remove();
      while (part.firstChild) node.appendChild(part.firstChild);
    }
  } else if (!existing) {
    if (anchor === document.body) document.body.style.cssText += ';margin:0;background:#271322';
    stage.setAttribute('style', 'display:block;width:100%;height:auto;max-height:100vh;margin:auto');
    anchor.appendChild(stage);
  }
  const layers = new Map(Array.from(stage.querySelectorAll('[data-layer-id]'), node =>
    [node.getAttribute('data-layer-id'), node] as [string, Element]));
  const nodes = Array.from(stage.querySelectorAll('[data-ck-joint]'));
  const bar = document.createElement('div');
  bar.setAttribute('data-ck-controls', '');
  bar.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:1000;' +
    'background:#351827f2;color:#fff1d8;border:1px solid #ffe7ae80;border-radius:20px;padding:8px 12px;' +
    'display:flex;align-items:center;gap:9px;flex-wrap:wrap;justify-content:center;font:13px system-ui;width:max-content;max-width:90vw;box-sizing:border-box;accent-color:#ff6991';
  bar.innerHTML = '<button type="button">暂停</button><input aria-label="时间轴" type="range" min="0" step="0.001">' +
    '<select aria-label="表情"><option value="sweet-obsession-loop">甜蜜循环</option><option value="sweet-close">甜美闭眼</option>' +
    '<option value="intense-stare">心瞳凝视</option><option value="gentle-breathe">轻柔呼吸</option></select>' +
    '<label><input type="checkbox">视差</label><label>嘴型 <input type="range" min="0" max="1" step=".01" style="width:65px"></label>' +
    '<button type="button" disabled>自动嘴型</button>';
  document.body.appendChild(bar);
  const [toggle, reset] = Array.from(bar.querySelectorAll('button')) as [HTMLButtonElement, HTMLButtonElement];
  const [seek, tracking, mouth] = Array.from(bar.querySelectorAll('input')) as [HTMLInputElement, HTMLInputElement, HTMLInputElement];
  const preset = bar.querySelector('select')!;
  seek.max = String(rig.durationSec);
  tracking.checked = rig.mouseTracking;
  preset.value = rig.expressionPreset;
  let pointer = { x: 0, y: 0 }, seconds = 0, last = performance.now(), due = last;
  const interval = 1000 / rig.fps;
  const options = document.getElementById('live2d-rig');
  let playing = (!options || options.getAttribute('data-autoplay') !== 'false')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let present: Live2DParamState, from: Live2DParamState | undefined, start = 0;
  let raf = 0;
  function draw(now: number) {
    const state = evaluate(rig, seconds, pointer, reset.disabled ? {} : { ParamMouthOpenY: +mouth.value });
    if (from) {
      const u = Math.min(1, (now - start) / 260);
      const f = u*u*(3-2*u);
      for (const key of ['ParamEyeLOpen', 'ParamEyeROpen', 'ParamMouthOpenY'] as const) {
        state[key] = from[key] + f * (state[key] - from[key]);
      }
      if (u === 1) from = undefined;
    }
    present = state;
    if (reset.disabled) mouth.value = String(state.ParamMouthOpenY);
    const pose = joints(state);
    for (const node of nodes) {
      const attrs = pose[node.getAttribute('data-ck-joint')!]!;
      for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
    }
    for (const layer of apply(doc, state).layers) {
      const node = layers.get(layer.id);
      if (node) node.setAttribute('transform', matrix(layer.transform, doc.width, doc.height));
    }
    seek.value = String(seconds);
    toggle.textContent = playing ? '暂停' : '播放';
  }
  function tick(now: number) {
    raf = 0;
    if (!stage.isConnected) { bar.remove(); return; }
    if (playing) {
      seconds += Math.max(0, now - last) / 1000;
      if (seconds >= rig.durationSec) {
        if (rig.loop) seconds %= rig.durationSec;
        else { seconds = rig.durationSec; playing = false; }
      }
    }
    last = now;
    if (!playing || now + 1 >= due || from) {
      draw(now);
      // Advance from the deadline to avoid halving the rate on a slightly jittery 60 Hz screen.
      if (now + 1 >= due) due += (1 + Math.floor((now + 1 - due) / interval)) * interval;
    }
    if (playing || from) raf = requestAnimationFrame(tick);
  }
  function update() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  toggle.onclick = () => {
    playing = !playing;
    if (playing && seconds >= rig.durationSec) seconds = 0;
    last = performance.now();
    update();
  };
  seek.oninput = () => { playing = false; from = undefined; seconds = +seek.value; update(); };
  preset.onchange = () => {
    from = present;
    start = performance.now();
    rig.expressionPreset = preset.value as Live2DRigSpecV1['expressionPreset'];
    update();
  };
  tracking.onchange = () => { rig.mouseTracking = tracking.checked; update(); };
  mouth.oninput = () => { reset.disabled = false; from = undefined; update(); };
  reset.onclick = () => { reset.disabled = true; update(); };
  stage.addEventListener('pointermove', event => {
    const e = event as PointerEvent;
    const r = stage.getBoundingClientRect();
    if (r.width && r.height) {
      pointer = { x: 2*(e.clientX-r.left)/r.width-1, y: 2*(e.clientY-r.top)/r.height-1 };
      update();
    }
  });
  stage.addEventListener('pointerleave', () => { pointer = { x: 0, y: 0 }; update(); });
  draw(last);
  update();
}

/** Embed after the poster or provide an empty data-live2d-mount. No network, SDK or eval. */
export function buildLive2DRuntimeScript(rig: Live2DRigSpecV1, master?: RigDocument, embeddedStage = false): string {
  if (rig.mode !== 'procedural-layered') throw new Error('USE_AUTHORIZED_CUBISM_PREVIEW');
  evaluateLive2DState(rig, 0);
  const width = master?.width ?? 1280, height = master?.height ?? 720;
  const layers = master?.layers ?? cherryKissLayers(width, height);
  const doc = { width, height, layers, live2d: rig, assets: master?.assets };
  // Only ship transform inputs and generated SVG. Never ship source files or host grants.
  const data = { width, height, layers: layers.map(({ id, transform, parallaxDepth }) =>
    ({ id, transform, parallaxDepth, props: {} })), live2d: rig };
  const literal = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const functions = [evaluateLive2DState, poseRigLayers, jointPose, layerMatrix].map(fn => fn.toString());
  // tsx/esbuild keepNames may add __name() to local functions.
  return `<script>(function(){var __name=function(fn){return fn};function boot(){(${playOffline.toString()})` +
    `(${literal(data)},${literal(embeddedStage ? '' : renderLive2DSvg(doc))},${functions.join(',')})}` +
    `if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot()})();</script>`;
}
