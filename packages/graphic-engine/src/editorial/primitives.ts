import { luminance, roles, type EditorialAssetMap, type EditorialPosterSpecV1, type Layout, type Role } from './schema.js';

export const serif = '&quot;Didot&quot;, &quot;Bodoni MT&quot;, &quot;Playfair Display&quot;, &quot;Times New Roman&quot;, &quot;Songti SC&quot;, Georgia, serif';
const song = '&quot;Songti SC&quot;, &quot;Noto Serif SC&quot;, &quot;STSong&quot;, &quot;SimSun&quot;, Georgia, serif';
const black = '&quot;Hiragino Sans&quot;, &quot;Yu Gothic&quot;, &quot;Microsoft YaHei&quot;, &quot;Noto Sans SC&quot;, sans-serif';
export const mono = 'Consolas, monospace';
export const heavy = 'Impact, &quot;Arial Black&quot;, sans-serif';

export function escapeXml(s: string) {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const repeat = (count: number, fn: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => fn(i)).join('');
export const n = (v: number) => +v.toFixed(3);
export const onColor = (color: string) => luminance(color) > .38 ? '#101116' : '#FFFFFF';

export function typeLine(s: string, x: number, y: number, size: number, width: number,
  family = mono, attrs = '', anchor = 'middle') {
  if (!s.trim()) return '';
  return `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" textLength="${n(width)}" lengthAdjust="spacingAndGlyphs" text-anchor="${anchor}" font-family="${family}" ${attrs}>${escapeXml(s.trim())}</text>`;
}

export function DepthStack(layers: Record<Role, string>, order: readonly Role[] = roles, hidden: readonly Role[] = []) {
  return order.map(role => {
    if (role !== 'midSubject' && hidden.includes(role)) return '';
    const id = role === 'midSubject' ? 'subject_lock' : role;
    const lock = role === 'midSubject' ? 'LOCKED' : 'OPEN';
    return `<g data-eu-id="eu_L1_${id}" data-layer-role="${role}" data-eu-mutable="${lock}"><g data-eu-id="eu_L2_${role}" data-eu-mutable="${lock}">${layers[role]}</g></g>`;
  }).join('');
}

export function HalftoneMatrix({ w, h, e, p, spec }: Layout, diamond: boolean) {
  const density = spec.knobs.halftoneDensity;
  if (!density) return '';
  const step = e * (.018 - density * .007), r = step * (.12 + density * .32);
  const dot = diamond ? `<path d="M0 -${r} ${r} 0 0 ${r} -${r} 0Z"/>` : `<circle r="${r}"/>`;
  return `<defs>
    <pattern id="dots" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">
      <g transform="translate(${step / 2} ${step / 2})" fill="${p.ink}">${dot}</g>
    </pattern>
    <radialGradient id="fall"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
    <mask id="fade"><ellipse cx="${w}" cy="${h * .41}" rx="${w * (.22 + density * .33)}" ry="${h * .39}" fill="url(#fall)"/>
      <ellipse cx="0" cy="${h * .73}" rx="${e * .45}" ry="${h * .25}" fill="url(#fall)"/></mask>
  </defs><rect width="100%" height="100%" fill="url(#dots)" mask="url(#fade)" opacity="${density * .86}"/>`;
}

export function DualityStateSwitch(spec: EditorialPosterSpecV1, assets: EditorialAssetMap) {
  return spec.dualityState === 'intense' && assets.secondaryDataUri ? assets.secondaryDataUri : assets.primaryDataUri;
}

function sculpture({ frame: f, p, spec }: Layout) {
  const wing = repeat(14, i => `<path transform="rotate(${i * -4.7} 0 0)"
    d="M0 0Q-192 -53 -241 -325Q-171 -220 -73 -190Q-24 -155 0 0Z" fill="url(#marble)" stroke="${p.backdrop}" stroke-width="2"/>`);
  const anime = spec.templateId === 'anime-duality';
  return `<svg id="subject" x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" viewBox="-340 -460 680 920">
    <defs><linearGradient id="marble" x2="1" y2=".45">
      <stop stop-color="${p.inkMuted}"/><stop offset=".55" stop-color="${p.ink}"/><stop offset="1" stop-color="${p.inkMuted}"/>
    </linearGradient></defs>
    ${anime ? `<path d="M0 245C-620 -158 -133 -390 0 -167C133 -390 620 -158 0 245Z" fill="${p.accent}"/>` :
      `<g transform="translate(0 30)">${wing}<g transform="scale(-1 1)">${wing}</g></g>
      <circle r="129" fill="${p.backdrop}" stroke="url(#marble)" stroke-width="11"/>
      <g stroke="${p.ink}">${repeat(60, i => `<path transform="rotate(${i * 6})" d="M0 -115v${i % 5 ? 7 : 20}"/>`)}
      <path d="M-56 -39L0 0 61 -76" stroke-width="5" fill="none"/><path d="M0 0V316" stroke="${p.accentSecondary}" stroke-width="2"/></g>
      <path d="M0 264l18 52 -18 53 -18 -53Z" fill="url(#marble)"/>`}
  </svg>`;
}

// Cut the original silhouette out of each band before adding displaced channel echoes.
export function GlitchSlice({ frame: f, h, e, spec }: Layout) {
  const k = spec.knobs.glitchIntensity;
  if (k === 0) return '<use href="#subject"/>';
  const rand = mulberry32(spec.knobs.seed);
  const count = 3 + Math.floor(k * 3);
  let strips = '', layers = '';
  const filters = ['#07EDFF', '#FFE600', '#FF2546'].map((color, i) =>
    `<filter id="tint${i}" color-interpolation-filters="sRGB"><feFlood flood-color="${color}"/><feComposite in2="SourceAlpha" operator="in"/></filter>`).join('');
  const clips = repeat(count, i => {
    const t = (i + rand() * .32) / count;
    const shift = k * (i % 2 ? -1 : 1) * e * (.018 + rand() * .061);
    const height = e * (.006 + rand() * .032) * k;
    let y = f.y + f.height * (.17 + .72 * t);
    if (spec.templateId === 'kinetic-collage') {
      // A full-width displacement must clear the entire vertical extent of the face.
      const top = f.y + .08 * f.height, bottom = f.y + .95 * f.height;
      const upper = .26 * h - height - top;
      const offset = t * (upper + bottom - height - .62 * h);
      y = offset < upper ? top + offset : .62 * h + offset - upper;
    }
    const rect = `<rect width="100%" y="${n(y)}" height="${n(height)}"/>`;
    strips += rect;
    layers += `<g clip-path="url(#band${i})">
      <use href="#subject" x="${n(shift * 1.34)}" filter="url(#tint${i % 3})"/>
      <use href="#subject" x="${n(shift * .74)}" filter="url(#tint${(i + 1) % 3})"/>
      <use href="#subject" x="${n(shift)}"/></g>`;
    return `<clipPath id="band${i}">${rect}</clipPath>`;
  });
  return `<defs>${filters}${clips}<mask id="whole" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
    <rect width="100%" height="100%" fill="white"/>${strips}</mask></defs><use href="#subject" mask="url(#whole)"/>${layers}`;
}

function matchesPng(uri: string | undefined, width: number, height: number) {
  if (!uri?.startsWith('data:image/png;base64,')) return false;
  const header = uri.slice(uri.indexOf(',') + 1).slice(0, 32);
  if (header.length !== 32) return false;
  const bytes = Uint8Array.from(atob(header), char => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return view.getUint32(16) === width && view.getUint32(20) === height;
}

export function cropPortrait(spec: EditorialPosterSpecV1, uri?: string) {
  return spec.templateId === 'anime-duality' && matchesPng(uri, 960, 536);
}

export function SubjectLockZone(c: Layout, uri?: string, deferImage = false) {
  // The original wing tips start 45px into the 964px portrait. Leave room for
  // the card copy above them while keeping replacement products centered.
  if (c.spec.templateId === 'ark-chronos' && !c.wide && matchesPng(uri, 720, 964)) {
    const available = c.h - .22 * c.e;
    const height = Math.min(c.frame.height, available * Math.min(1, c.spec.knobs.subjectScale));
    const y = .19 * c.e + (available - height) / 2;
    const width = height * 720 / 964;
    c = { ...c, frame: { x: (c.w - width) / 2, y, width, height } };
  }
  const { x, y, width, height } = c.frame;
  // Only crop the wide transparent margins of the supplied duality pair.
  const crop = cropPortrait(c.spec, uri);
  // Center landscape replacements on the dial, clear of the footer scale.
  const align = c.spec.templateId === 'ark-chronos' ? 'xMidYMid' : 'xMidYMax';
  return `<defs>${uri ? `<image id="subject" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="${align} ${crop ? 'slice' : 'meet'}" ${deferImage ? '' : `href="${escapeXml(uri)}"`}/>` : sculpture(c)}</defs>${GlitchSlice(c)}`;
}

export function AstrolabeDial({ w, h, e, wide, spec, p }: Layout) {
  const roman = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  const ticks = repeat(60, i => `<path transform="rotate(${i * 6})" stroke-width="${i % 5 ? 1 : 2}" d="M0 -409v${i % 5 ? 10 : 25}"/>`);
  const ring = repeat(12, i => `<g transform="rotate(${30 * i})"><circle r="3" cy="-421" fill="${p.accentSecondary}"/>
    ${typeLine(roman[i]!, 0, -347, 31, 9 + roman[i]!.length * 9, serif)}</g>`);
  // Keep the four labels upright, outside the gear but inside the title columns (±287).
  const sights = repeat(4, i => {
    const x = i === 0 || i === 3 ? -248 : 248, y = i < 2 ? -248 : 248;
    return `<g transform="translate(${x} ${y})">
      <path d="M-26 0h52M0 -5v10"/><circle r="4"/>
      ${typeLine('+' + (i * 90).toString().padStart(3, '0') + '°', 0, y < 0 ? -10 : 18, 10, 44, mono, `fill="${p.ink}" stroke="none"`)}
    </g>`;
  });
  return `<g transform="translate(${w / 2} ${h * .535}) scale(${e / (wide ? 924 : 900)})" opacity="${spec.knobs.dialOpacity}">
    <g stroke="${p.inkMuted}" fill="none" stroke-width="1.6">
      <circle r="432"/><circle r="421"/><circle r="330"/><circle r="317" stroke-dasharray="2 6"/>
      <circle r="285" stroke-dasharray="19 6 3 5"/><ellipse rx="150" ry="317"/><ellipse rx="317" ry="128"/>
      <path d="M-450 0H450M0 -450V450" stroke-dasharray="7 6"/></g>
    <g fill="${p.ink}">${ring}</g>
    <g fill="none" stroke="${p.ink}" opacity=".76">${ticks}${sights}<circle r="337" stroke-width=".55"/></g></g>`;
}

export function VerticalCalligraphy({ w, h, e, p, spec, wide }: Layout, right: boolean, spacing = 1.1) {
  const { primaryTitle, secondaryTitle, tagline, backdropDisplay } = spec.copy;
  const glyphs = Array.from((right ? secondaryTitle : primaryTitle).replace(/\s/g, ''));
  const size = Math.min(e * 104 / 900, h * .49 / (glyphs.length * spacing));
  const x = right ? w - .123 * e : .123 * e;
  const start = right ? h * .888 - (glyphs.length - 1) * size * spacing : h * .119 + size * .75;
  const side = right ? 1 : -1, lineX = x + side * .079 * e;
  return `<g fill="${p.ink}">
    <g style="filter:drop-shadow(0 0 6px ${p.inkMuted})">${glyphs.map((g,i) =>
      typeLine(g, x, start + i * size * spacing, size, size, song)).join('')}</g>
    <g transform="translate(${lineX} ${right ? h * .894 : h * .105}) rotate(${right ? -90 : 90})">
    <path d="M0 0h${e * .26}" stroke="${p.ink}" stroke-width=".85"/>
    ${typeLine(right ? backdropDisplay : tagline, 0, -e * .012, e * .012, e * (wide ? .21 : .24), mono, '', 'start')}</g></g>`;
}


export function StrokedBackdropType({ w, h, e, p, spec, wide, tall, frame }: Layout, angle = -7) {
  const anime = spec.templateId === 'anime-duality';
  const chars = Array.from(spec.copy.backdropDisplay.trim());
  const scale = spec.knobs.backdropTypeScale;
  const size = e * (wide ? .59 : w === h ? .53 : .48) * Math.min(scale, wide ? 1.01 : 1.12);
  const center = anime ? (wide ? h * .49 : Math.max(size * .77 + .064 * w, frame.y + e * (tall ? .04 : .14))) : h * .325;
  const width = w * (anime ? (wide ? .91 : .854) : .94) * Math.min(1, scale);
  const fill = anime ? (spec.polarity === 'vivid' ? '#120B0A' : spec.polarity === 'dark' ? p.backdrop : p.ink) : p.ink;
  const weight = `font-weight="1000"${anime ? '' : ' font-stretch="condensed"'}`;
  const split = Math.ceil(chars.length / 2);
  const gap = (wide ? .28 : .14) * width;
  const left = (width - gap) * (chars.length > 1 ? .52 : 1);
  const glyph = !anime || chars.length < 2
    ? typeLine(chars.join(''), 0, 0, anime ? size : e * Math.min(.26, .19 * scale), width, anime ? black : heavy, weight)
    : typeLine(chars.slice(0, split).join(''), -width / 2, 0, size, left, black, weight, 'start') +
      typeLine(chars.slice(split).join(''), width / 2, 0, size, width - left - gap, black, weight, 'end');
  const sw = e * (anime ? .0194 : .004);
  const dy = anime ? Math.min(h - center - size * .26, size * .334) : e * .055;
  return `<g transform="translate(${w / 2} ${center}) rotate(${anime ? angle : -4}) translate(0 ${dy})" stroke-linejoin="round" paint-order="stroke fill">
    <defs><g id="posterType">${glyph}</g></defs>
    <use href="#posterType" fill="${anime ? '#3D1106' : p.accent}" stroke="${anime ? '#3D1106' : p.accent}" stroke-width="${sw}" x="${sw * .74}" y="${sw * 1.23}"/>
    <use href="#posterType" fill="${fill}" stroke="${anime ? p.stroke : p.backdrop}" stroke-width="${sw}"/>
    <use href="#posterType" fill="${fill}" stroke="${p.stroke}" stroke-width="${e * .0016}" y="${e * .0018}"/>
  </g>`;
}

export function EditorialSerifLockup({ w, h, e, p, spec, wide, gesture }: Layout) {
  const { primaryTitle, secondaryTitle } = spec.copy;
  const words = primaryTitle.trim().split(/\s+/);
  const split = Math.ceil(words.length / 2);
  const lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')].filter(Boolean);
  const size = Math.min((h - gesture - .102 * e) / (lines.length === 2 ? 1.55 : .85), e * .16);
  const start = h - .05 * e - (lines.length - 1) * size * .82;
  const title = lines.map((s, i) => typeLine(s, w / 2, start + size * .82 * i, size,
    Math.min(e * (wide ? .76 : .72), Array.from(s).length * size * .735), serif, 'font-weight="bold"')).join('');
  const script = '&quot;Brush Script MT&quot;, &quot;Snell Roundhand&quot;, &quot;Segoe Script&quot;, Georgia, serif';
  const x = wide ? w * .819 : w * .83;
  const y = wide ? h * .796 : gesture + .018 * e;
  const edge = spec.polarity === 'inverted' ? '#FFF4E7' : '#481309';
  return `<defs><linearGradient id="silver" x2="0" y2="1">
      <stop stop-color="${p.ink}"/><stop offset=".48" stop-color="${spec.polarity === 'inverted' ? p.ink : p.stroke}"/>
      <stop offset=".56" stop-color="${p.ink}"/><stop offset="1" stop-color="${p.ink}" stop-opacity=".91"/>
    </linearGradient></defs>
    <g fill="url(#silver)" stroke="${edge}" stroke-width="${e * .003}" paint-order="stroke fill" style="filter:drop-shadow(0px 5px 5px #380908)">
      ${title}</g>
    <g transform="translate(${x} ${y}) rotate(-11)" fill="${p.ink}" stroke="${edge}" stroke-width="${e * .003}" paint-order="stroke fill">
      ${typeLine(secondaryTitle, 0, 0, e * (wide ? .05 : .032), w * (wide ? .29 : .254), script, 'font-style="italic"')}
      <path d="M-${w * .1} ${e * .016}q${w * .146} -${e * .01} ${w * .19} ${e * .009}" stroke="${p.ink}" fill="none"/>
    </g>`;
}

export function GlassCardOverlay({ w, h, e, wide, spec, p }: Layout) {
  const { enabled, label, title, subtitle } = spec.glassCard;
  if (!enabled) return '';
  const width = e * (wide ? .45 : .396);
  return `<g transform="translate(${w - width - e * .043} ${h * (wide ? .54 : .593)}) scale(${width / 360})">
    <defs><linearGradient id="glass" x2="1" y2=".7"><stop stop-color="#474953" stop-opacity=".88"/><stop offset="1" stop-color="#0E0F19" stop-opacity=".79"/></linearGradient></defs>
    <rect width="360" height="135" rx="18" fill="url(#glass)" stroke="rgba(255,255,255,0.28)" stroke-width="1.6" style="backdrop-filter:blur(12px);filter:drop-shadow(0 9px 10px #07081266)"/>
    <rect x="18" y="18" width="98" height="98" rx="7" fill="${p.accent}"/>
    <g transform="translate(67 67)" stroke="${onColor(p.accent)}" fill="none">
      ${repeat(11, i => `<ellipse rx="25" ry="43" transform="rotate(${i * 12})"/>`)}
      <circle r="9" fill="${onColor(p.accent)}"/></g>
    <g fill="#FFFFFF">${typeLine(label, 135, 31, 10, 102, mono, '', 'start')}
      ${typeLine(title, 134, 60, 21, 203, 'Arial, sans-serif', 'font-weight="700"', 'start')}
      <rect x="135" y="78" width="203" height="3" rx="1.5" opacity=".32"/>
      <rect x="135" y="78" width="100" height="3" fill="${p.accent}"/><circle cx="235" cy="79.5" r="4"/>
      ${typeLine(subtitle, 135, 109, 12, 101, mono, '', 'start')}
      <path d="M274 99l-12 7 12 7ZM289 96l17 10 -17 10ZM322 99l12 7 -12 7Z"/></g></g>`;
}

type Depth = 'back' | 'front';
const silhouette = 'M0 46C-15 32 -53 9 -49 -18C-45 -44 -15 -50 0 -27C17 -51 47 -43 49 -17C52 8 22 29 0 46Z';

function heart(i: number, x: number, y: number, r: number, angle: number, color: string, light: string, depth: Depth) {
  if (depth === 'back') {
    const tint = ['#864125', '#DC8645', '#FFF1D8'][i % 3];
    return `<g data-heart="${i}" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)}) scale(${n(r / 50)})">
      <path d="${silhouette}" transform="translate(6 9)" fill="#421408" opacity=".8"/>
      <path d="${silhouette}" fill="${tint}" fill-opacity="${i % 3 === 2 ? .7 : .96}" stroke="#FFD29B" stroke-width="2"/></g>`;
  }
  return `<g data-heart="${i}" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)}) scale(${n(r / 50)})">
    <defs><radialGradient id="jelly${i}" cx=".39" cy=".32" r=".71">
      <stop stop-color="#FFF8E7" stop-opacity=".96"/><stop offset=".23" stop-color="${light}" stop-opacity=".87"/>
      <stop offset=".62" stop-color="${color}" stop-opacity=".55"/><stop offset=".82" stop-color="${color}" stop-opacity=".96"/>
      <stop offset="1" stop-color="#FFF6E7" stop-opacity=".94"/></radialGradient></defs>
    <path d="${silhouette}"
      fill="url(#jelly${i})" stroke="${light}" stroke-width="2.6" style="filter:drop-shadow(0 0 ${i ? 9 : 16}px ${color})"/>
    <path d="M-42 -12C-44 -33 -24 -40 -14 -30Q-32 -33 -42 -12M39 -5Q31 15 8 28Q32 8 39 -5" fill="#FFFEF8"/>
    <ellipse cx="19" cy="-30" rx="6" ry="3.4" fill="white" opacity=".9"/></g>`;
}

function hearts({ w, h, e, p, spec, frame, gesture, wide }: Layout, rand: () => number, depth: Depth) {
  const cx = w / 2, cy = frame.y + frame.height * .421;
  const radii = [frame.height * .175, frame.height * .189] as const;
  const hand = Math.min(e * .057, frame.height * .049);
  const count = spec.knobs.stickerCount;
  const front = Math.min(count, 6, Math.max(1, count - Math.round(count * .62)));
  const highlights = [[.354,.59],[.678,.55],[.235,.765],[.74,.185],[.285,.15]];
  const shadows = [[.11,.18],[.865,.146],[.173,.65],[.762,.668],[.37,.245],[.95,.53],
    [.071,.82],[.634,.202],[.37,.71],[.123,.453],[.87,.90],[.812,.372],[.38,.087],[.62,.633]];
  // Replay the same placements in both passes so hearts also respect each
  // other's spacing across the subject, even when the layer order changes.
  const placed = [{ x: cx + .005 * frame.height, y: gesture, r: hand }];
  return repeat(depth === 'front' ? front : count, i => {
    if (!i) return depth === 'back' ? '' : heart(i, placed[0]!.x, gesture, hand, -5, p.accent, p.inkMuted, depth);
    const near = i < front;
    for (let attempt = 0; attempt < 120; attempt++) {
      const a = attempt === 0 && (near ? highlights[i - 1] : shadows[i - front]);
      const r = e * (.019 + rand() * (near ? .023 : .035));
      const x = a ? a[0]! * w : w * (.05 + rand() * .9);
      const y = a ? a[1]! * h : h * (near ? .10 + rand() * .09 : .09 + rand() * .75);
      if (x < r || x > w - r || y < r || y > h - r ||
        Math.hypot((x - cx) / (radii[0] + 1.5 * r), (y - cy) / (radii[1] + 1.5 * r)) < 1 ||
        (y > gesture && Math.abs(x - cx) < e * .39 + r) ||
        (x > .65 * w && Math.abs(y - (wide ? .796 * h : gesture + .018 * e)) < .07 * e + r) ||
        placed.some(v => Math.hypot(v.x - x, v.y - y) < (v.r + r) * 1.35)) continue;
      placed.push({ x, y, r });
      const angle = rand() * 72 - 36;
      return near && depth === 'back' ? '' : heart(i, x, y, r, angle, p.accent, p.inkMuted, depth);
    }
    return '';
  });
}

export function LuminousStickerField(c: Layout, depth: Depth = 'front') {
  const { w, h, e, p, spec } = c;
  const rand = mulberry32(spec.knobs.seed);
  if (spec.templateId === 'anime-duality') return hearts(c, rand, depth);
  const ark = spec.templateId === 'ark-chronos';
  const sparkle = '<path d="M0 -23Q2 -2 14 0Q2 2 0 23Q-2 2 -14 0Q-2 -2 0 -23Z"/>';
  const bird = '<path d="M-29 -12Q-8 -10 0 0Q8 -14 28 -15Q13 -10 8 -2L4 5 6 8 0 6 -6 8 -4 4Q-9 -6 -29 -12Z"/>';
  const placed: { x: number; y: number; r: number }[] = [];
  const particles = repeat(spec.knobs.stickerCount, i => {
    const band = i % 3;
    const u = rand();
    const scale = e / 900 * ((ark ? .42 : .27) + rand() ** 2 * 1.05);
    let x = w * [.18 + u * .28, .72 + u * .25, .08 + u * .33][band]!;
    let y = h * ([ark ? .067 + u * .04 : .114 + u * .142, .56 - u * .25, .72 + u * .157][band]! + rand() * .06);
    // Test the nearest point of the mark's bounding box, not just its origin.
    const dx = Math.max(0, Math.abs(x - w * (ark ? .50 : .44)) - scale * (ark ? 33 : 82));
    const dy = Math.max(0, Math.abs(y - h * (ark ? .51 : .44)) - scale * (ark ? 33 : 23));
    const radius = ark ? .285 : .18;
    const r = (i % 5 ? 29 : 20) * scale;
    let unsafe = Math.hypot(dx / (w * radius), dy / (h * radius)) < 1 ||
      (ark && band === 1 && (x < w * .844 || y < e * .32 + 33 * scale)) ||
      (ark && band === 2 && y < h * .80);
    // These three outer bands clear the core even at maximum mark size.
    for (let attempt = 0; attempt < 24; attempt++) {
      if (!unsafe && (!ark || !placed.some(v => Math.hypot(v.x - x, v.y - y) < v.r + r))) break;
      x = w * (band === 1 ? .844 + rand() * .095 : band === 2 ? .10 + rand() * .18 : .22 + rand() * .32);
      y = h * (band === 1 ? .375 + rand() * .265 : band === 2 ? .82 + rand() * .075 : .092 + rand() * .066);
      unsafe = false;
    }
    if (ark) placed.push({ x, y, r });
    return `<g data-particle="${i}" transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})"
      fill="${i % 5 === 0 ? p.accentSecondary : p.ink}">
      ${i % 5 === 0 ? sparkle : ark ? `<g transform="rotate(${n(rand() * 54 - 35)})">${bird}</g>` :
      `<path fill="${i % 2 ? p.accent : p.ink}" d="M-38 -3h120v4H-38zm44 7h36v6H6zm-24 -16h9v9h-9Z"/>`}</g>`;
  });
  if (ark) return particles;
  return `<g opacity="${spec.knobs.dialOpacity}" transform="translate(${w * .5} ${h * .46}) rotate(-24)" fill="none" stroke="${p.ink}">
    <ellipse rx="${w * .47}" ry="${e * .126}"/><ellipse rx="${w * .483}" ry="${e * .147}" stroke-dasharray="2 7"/></g>
    <g transform="translate(${w - e * .252} ${h * .116})" fill="${p.ink}">
    ${repeat(7, i => `<g transform="translate(${e * i * .032} 0) scale(${e / 900})">
      <circle r="10" fill="none" stroke="${p.ink}"/>
      <path d="M0 -10A10 10 0 0 0 0 10A${Math.abs(10 - i * 10 / 3)} 10 0 0 ${i < 3 ? 1 : 0} 0 -10Z"/></g>`)}</g>${particles}`;
}
