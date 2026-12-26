import {
  assertValid, layout, polarities, type EditorialAssetMap, type EditorialPosterSpecV1, type Layout,
} from './schema.js';
import { applyPolarityPreset } from './templates.js';
import {
  AstrolabeDial, DepthStack, DualityStateSwitch, EditorialSerifLockup, GlassCardOverlay,
  HalftoneMatrix, LuminousStickerField, StrokedBackdropType, SubjectLockZone, VerticalCalligraphy,
  cropPortrait, escapeXml, heavy, mono, n, onColor, repeat, serif, typeLine,
} from './primitives.js';

// The XML namespace is an identifier. Character references keep exported text free of network URLs.
const namespace = 'http:&#47;&#47;www.w3.org/2000/svg';

function validateAsset(uri?: string): string | undefined {
  if (uri === undefined) return;
  if (typeof uri !== 'string') throw new TypeError('Invalid image');
  const comma = uri.indexOf(',');
  const header = uri.slice(0, comma), data = uri.slice(comma + 1);
  if (!data || !/^data:image\/(?:(?:png|jpe?g|webp);base64|svg\+xml(?:;(?:charset=utf-8|utf8))?(?:;base64)?)$/i.test(header))
    throw new TypeError('Expected inline image data');
  const base64 = /;base64$/i.test(header);
  if (base64 && (!/^[\w+/]+={0,2}$/.test(data) || data.includes('_') || data.length % 4 === 1))
    throw new TypeError('Invalid image encoding');
  if (!/svg/i.test(header)) return uri;
  // Only passive drawings. Reject embedded documents, style sheets, escapes,
  // references and animation even when encoded inside an SVG data URI.
  const source = base64 ? atob(data) : decodeURIComponent(data);
  if (!/^\s*<svg[\s/>]/i.test(source) ||
      /<(?!(?:\/?(?:svg|g|defs|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|title|desc|linearGradient|radialGradient|stop|clipPath|mask|pattern)\b))|[\s:](?:on[\w-]*|href|style|src|base)\s*=|[\\&@]|\burl\s*\(\s*(?!#)|(?:https?|ftp|file|data|javascript):|\/\//i
        .test(source.replace(/\sxmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/g, ''))) {
    throw new TypeError('Unsafe SVG data');
  }
  return base64 ? uri : 'data:image/svg+xml,' + encodeURIComponent(source);
}

function validatedAssets(spec: EditorialPosterSpecV1, assets: EditorialAssetMap): EditorialAssetMap {
  assertValid(spec);
  return {
    primaryDataUri: validateAsset(assets.primaryDataUri),
    secondaryDataUri: validateAsset(assets.secondaryDataUri),
  };
}

function lines(text: string, x: number, y: number, height: number, width: number, family = mono, attrs = '') {
  const rows = text.split(/\r?\n/);
  const size = Math.min(height / rows.length / 1.3, width / 18);
  return rows.map((row, i) => typeLine(row, x, y + size * (1 + 1.3 * i), size,
    Math.min(width, size * .61 * Array.from(row).length), family, attrs, 'start')).join('');
}

function dialPaper(c: Layout) {
  const { e, w, h, p, spec } = c;
  const step = e / 12;
  return `<defs><pattern id="chart" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
    <path d="M0 ${step}V0H${step}" stroke="${p.inkMuted}" stroke-width=".85" fill="none"/>
    <circle r="1.9" fill="${p.ink}"/></pattern></defs>
    <rect width="100%" height="100%" opacity=".44" fill="url(#chart)"/>
    ${HalftoneMatrix(c, true)}
    ${AstrolabeDial(c)}
    <g fill="none" stroke="${p.inkMuted}" opacity=".55">
      ${typeLine(spec.copy.backdropDisplay, w * .5, h * .695, e * .152 * spec.knobs.backdropTypeScale, w * .936, serif)}
    </g>`;
}

function plate({ w, e, wide, p, spec }: Layout) {
  return `<g data-plate="ark" transform="translate(${w - e * (wide ? .38 : .355)} ${e * .136}) rotate(-8) scale(${e / 900})">
    <rect width="288" height="158" fill="${p.accent}"/>
    <g fill="${onColor(p.accent)}">
      ${typeLine(spec.copy.stampCode, 24, 27, 14, 142, mono, '', 'start')}
      <path d="M24 38H266M244 14h22v16m-23 0 23 -16" stroke="${onColor(p.accent)}" fill="none" stroke-width="2"/>
      ${lines(spec.copy.microNote, 24, 44, 70, 240)}</g></g>`;
}

function ruler({ w, h, e, p, spec }: Layout) {
  const step = (w - .09 * e) / 100;
  const rule = `<path d="M0 0h${100 * step}${repeat(101, i =>
    `M${n(i * step)} 0v${i % 10 ? (i % 5 ? 4 : 8) : 15}`)}" stroke="${p.ink}" stroke-width=".9"/>`;
  return `<g fill="${p.ink}">
    <g transform="translate(${e * .045} 24)">${rule}</g>
    <g transform="translate(${e * .045} ${h - 24}) scale(1 -1)">${rule}</g>
    ${typeLine(spec.copy.stampCode, .045 * e, 42 + e * .015, .015 * e, .18 * e, mono, '', 'start')}
    ${typeLine(spec.copy.coordLabel ?? 'N  35°41′   /   E  139°41′', w - .045 * e, 42 + e * .015, .012 * e, .218 * e, mono, '', 'end')}
    ${typeLine(spec.copy.backdropDisplay, .045 * e, h - 45, .023 * e, .21 * e, serif, '', 'start')}
    ${typeLine(spec.copy.footerCode ?? '01  —  XII     +     00:00:00', w - .045 * e, h - 45, .012 * e, .237 * e, mono, '', 'end')}</g>`;
}

function collage(c: Layout) {
  const { p, spec, w, h, e, wide } = c;
  const vivid = spec.polarity === 'vivid';
  return `<defs>
    <linearGradient id="ribbon" x2=".82" y2="1">
      <stop stop-color="${p.accent}"/><stop offset=".75" stop-color="${p.accentSecondary}"/><stop offset="1" stop-color="${p.accent}"/>
    </linearGradient>
    <linearGradient id="vinyl" x1=".1" x2=".9" y2=".7">
      <stop stop-color="#030306"/><stop offset=".29" stop-color="#3C3E44"/><stop offset=".46" stop-color="#0B0C12"/>
      <stop offset=".78" stop-color="#111115"/><stop offset="1" stop-color="#454957"/>
    </linearGradient>
  </defs>
  <g transform="scale(${w / 900} ${h / 1200})">
    ${vivid ? `<path fill="${p.accent}" d="M0 0H641L336 548 0 690Z"/><path d="M657 0L346 562 0 710" stroke="${p.accent}" fill="none" stroke-width="6"/>` :
      `<path d="M-150 660C640 610 144 180 788 -144" stroke="url(#ribbon)" stroke-width="341" fill="none"/>
       ${repeat(8, i => `<path transform="translate(${i * 7} ${i * 7})" d="M-150 832C750 771 337 253 954 -53" stroke="url(#ribbon)" fill="none"/>`)}`}
    <path d="${repeat(29, i => `M${i * 32} 862L${(i - 14) * 143 + 450} 1200`)}
      ${repeat(13, i => `M0 ${862 + i * i * 2.33}h900`)}" fill="none" stroke="${p.inkMuted}" opacity=".6"/>
  </g>
  <g transform="translate(${e * .055} ${h * .526}) scale(${e / (wide ? 980 : 900)})">
    <circle r="283" fill="url(#vinyl)" stroke="#67686B" stroke-width="3"/>
    <g fill="none" stroke="#93959F" opacity=".72">
      ${repeat(76, i => `<circle r="${103 + i * 2.34}" stroke-width="${i % 17 ? .42 : 2}"/>`)}</g>
    <circle r="91" fill="${p.accent}"/><circle r="12" fill="#0B0D14"/>
    <circle r="80" stroke="#0B0D14" fill="none"/></g>
    ${HalftoneMatrix(c, false)}`;
}

function kineticType({ p, w, h, e, spec, wide }: Layout) {
  const { stampCode, tagline, primaryTitle, secondaryTitle, microNote } = spec.copy;
  const x = .047 * e;
  return `<g fill="${p.ink}">
    <g fill="${spec.polarity === 'vivid' ? onColor(p.accent) : p.ink}">
      ${typeLine(stampCode, x, .076 * h, .039 * e, .218 * e, heavy, '', 'start')}
      ${typeLine(tagline, x, .076 * h + .027 * e, .016 * e, .218 * e, mono, '', 'start')}</g>
    <g transform="translate(${w - .222 * e} ${.047 * h})">
      ${repeat(37, i => `<rect x="${n(i * e * .0048)}" width="${e * (i % 3 ? .0013 : .004)}" height="${.032 * e}"/>`)}</g>
    <g stroke="${p.backdrop}" paint-order="stroke fill" stroke-width="${.004 * e}">
      ${typeLine(primaryTitle, x, h - .169 * e, .108 * e, .827 * e, heavy, 'font-weight="900"', 'start')}
      ${typeLine(secondaryTitle, x, h - .085 * e, .068 * e, .331 * e, heavy, 'font-weight="900"', 'start')}</g>
    <path d="M${x + .36 * e} ${h - .116 * e}H${w - x}" stroke="${p.accent}" stroke-width="${.007 * e}"/>
    ${lines(microNote, x, h - .061 * e, .032 * e, .744 * e, serif, 'font-style="italic"')}
    ${typeLine('05  /  12', w - x, h - .038 * e, .017 * e, .101 * e, mono, '', 'end')}
    ${wide ? typeLine(tagline, w - x, h - .164 * e, .023 * e, .28 * e, mono, '', 'end') : ''}</g>`;
}

function animePaper(c: Layout) {
  const { p, spec, e, w, h } = c;
  return `<defs><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="2" seed="${spec.knobs.seed % 65536}" stitchTiles="stitch"/></filter></defs>
    <rect width="100%" height="100%" filter="url(#grain)" opacity=".064"/>
    ${HalftoneMatrix(c, true)}
    <g transform="translate(${w / 2} ${h * .46})" stroke="${p.accentSecondary}" fill="none" opacity="${.4 * spec.knobs.dialOpacity}">
      <ellipse rx="${w * .47}" ry="${e * .39}" transform="rotate(-8)" stroke-dasharray="1 6"/>
      <ellipse rx="${w * .465}" ry="${e * .39}" transform="rotate(-8)" stroke-width=".6"/></g>`;
}

function animeType(c: Layout) {
  const { w, e, h, p, spec } = c;
  return `<g fill="${p.ink}" opacity=".84">
    ${typeLine(spec.copy.stampCode, .037 * e, .049 * e, .015 * e, .177 * e, mono, '', 'start')}
    ${typeLine(spec.copy.tagline, w - .037 * e, .049 * e, .015 * e, .19 * e, mono, '', 'end')}
    ${lines(spec.copy.microNote, .035 * e, h - .061 * e, .022 * e, .19 * e)}
    </g>${EditorialSerifLockup(c)}`;
}

function scene(spec: EditorialPosterSpecV1, uri?: string, deferImage = false) {
  const c = layout(spec);
  const { w, h, p } = c;
  const ark = spec.templateId === 'ark-chronos', anime = spec.templateId === 'anime-duality';
  const paper = `<defs><radialGradient id="paper" r=".68">
    ${anime && p.backdropAlt === '#9C3B14' ? '<stop stop-color="#B64818"/>' : ''}
    <stop offset=".25" stop-color="${p.backdropAlt}"/>
    ${anime && p.backdrop === '#1E0905' ? '<stop offset=".93" stop-color="#240A05"/>' : ''}
    <stop offset="1" stop-color="${p.backdrop}"/></radialGradient></defs>
    <rect width="${w}" height="${h}" fill="${ark || anime ? 'url(#paper)' : p.backdrop}"/>`;
  const subject = SubjectLockZone(c, uri, deferImage);
  const layers = DepthStack({
    backdrop: paper + (ark ? dialPaper(c) : anime ? animePaper(c) : collage(c)),
    bgTypography: ark ? plate(c) : StrokedBackdropType(c) + (anime ? LuminousStickerField(c, 'back') : ''),
    midSubject: ark && spec.polarity !== 'inverted'
      ? `<g style="filter:drop-shadow(0 18px 28px rgba(0,0,0,0.68))">${subject}</g>` : subject,
    fgAccent: LuminousStickerField(c, 'front') + GlassCardOverlay(c),
    fgTypography: ark ? ruler(c) + VerticalCalligraphy(c, false) + VerticalCalligraphy(c, true)
      : anime ? animeType(c) : kineticType(c),
  }, spec.layerOrder, spec.hiddenLayers);
  return `<svg xmlns="${namespace}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" data-eu-id="eu_L0_poster" data-polarity="${spec.polarity}" data-duality-state="${spec.dualityState}">
    <title>${escapeXml(spec.copy.primaryTitle)}</title>${layers}</svg>`;
}

export function renderEditorialSvg(spec: EditorialPosterSpecV1, assets: EditorialAssetMap = {}): string {
  return scene(spec, DualityStateSwitch(spec, validatedAssets(spec, assets)));
}


export function renderEditorialHtml(
  spec: EditorialPosterSpecV1,
  assets: EditorialAssetMap = {},
  options: { interactiveControls?: boolean } = {},
): string {
  assets = validatedAssets(spec, assets);
  const svg = scene(spec, DualityStateSwitch(spec, assets));
  const { w, h } = layout(spec);
  const interactive = options.interactiveControls === true;
  let toolbar = '';
  if (interactive) {
    // Keep the two original bitmaps once each, and swap only the affected node.
    const dual = !!assets.primaryDataUri && !!assets.secondaryDataUri;
    const alternate = spec.dualityState === 'sweet' ? assets.secondaryDataUri : assets.primaryDataUri;
    const styles = polarities.filter(p => p !== spec.polarity).map(p => {
      const uri = DualityStateSwitch(spec, assets);
      return `<template>${scene(applyPolarityPreset(spec, p), uri, true)}</template>`;
    }).join('');
    toolbar = `${styles}${dual ? `<img hidden alt="" data-fit="xMidYMax ${cropPortrait(spec, alternate) ? 'slice' : 'meet'}" src="${escapeXml(alternate!)}">` : ''}
    <nav aria-label="海报控制">
      ${dual ? '<button id="state" title="甜美闭眼 ↔ 偏执睁眼">甜笑 / 偏执</button>' : ''}
      <button id="theme">切换极性</button><button id="save">下载 SVG</button>
    </nav>
    <script>
    const main = document.querySelector('main');
    const variants = [main.firstElementChild,...Array.from(document.querySelectorAll('template'),t=>t.content.firstElementChild)];
    let current = variants[0], index = 0, state = current.dataset.dualityState;
    const switcher = document.getElementById('state');
    const image = s => s.querySelector('image');
    const urls = {}, fit = {};
    if (image(current)) urls[state] = image(current).getAttribute('href');
    if (switcher) {
      fit[state] = image(current).getAttribute('preserveAspectRatio');
      fit[state === 'sweet' ? 'intense' : 'sweet'] = document.querySelector('img').dataset.fit;
      urls[state === 'sweet' ? 'intense' : 'sweet'] = document.querySelector('img').getAttribute('src');
      const label = () => {
        switcher.textContent = state === 'sweet' ? '切至偏执睁眼' : '切至甜美闭眼';
        switcher.setAttribute('aria-pressed',String(state === 'intense'));
      };
      label();
      switcher.onclick = () => {
        state = state === 'sweet' ? 'intense' : 'sweet';
        image(current).setAttribute('href',urls[state]);
        image(current).setAttribute('preserveAspectRatio',fit[state]);
        current.dataset.dualityState = state;
        label();
      };
    }
    document.getElementById('theme').onclick = () => {
      index = (index + 1) % variants.length;
      const next = variants[index];
      if (image(next)) image(next).setAttribute('href',urls[state]);
      if (switcher) image(next).setAttribute('preserveAspectRatio',fit[state]);
      next.dataset.dualityState = state;
      main.replaceChildren(next);
      current = next;
    };
    document.getElementById('save').onclick = () => {
      const link = document.createElement('a');
      const content = new XMLSerializer().serializeToString(current);
      link.href = URL.createObjectURL(new Blob([content],{type:'image/svg+xml;charset=utf-8'}));
      link.download = '${spec.templateId}-' + current.dataset.polarity + '-' + state + '.svg';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    };
    </script>`;
  }
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeXml(spec.copy.primaryTitle)}</title>
    <style>
    body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:#101115}
    main{width:min(100vw,${100 * w / h}vh);width:min(100vw,${100 * w / h}dvh)}
    svg{display:block;width:100%;height:auto}
    nav{position:fixed;top:12px;right:12px;display:flex;justify-content:center;flex-wrap:wrap;gap:4px;
      max-width:calc(100vw - 36px);border:1px solid #ffffff35;padding:5px;border-radius:21px;
      background:#13141ddd;backdrop-filter:blur(16px);box-shadow:0 8px 30px #0003}
    button{border:0;border-radius:17px;color:white;cursor:pointer;background:transparent;
      padding:8px 11px;font:600 12px system-ui;transition:background .16s}
    button:hover,button:focus-visible{background:#ffffff33}
    #save{background:#f5f4f0;color:#16171b}
    @media(prefers-reduced-motion:reduce){button{transition:none}}
    </style></head><body><main>${svg}</main>${toolbar}</body></html>`;
}
