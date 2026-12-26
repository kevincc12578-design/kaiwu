import type {
  EditorialLayerDocV2 as Doc, EditorialLayerNodeV2 as Layer, EditorialPackEntry,
  EditorialPackTemplateId,
} from '../doc-schema.js';

type Id = Extract<EditorialPackTemplateId, `collage-${string}`>;
type Palette = Doc['palette'];
type Box = [x: number, y: number, width: number, height: number, rotation?: number];
type Options = Partial<Pick<Layer, 'blendMode' | 'opacity' | 'outline' | 'euRole' | 'locked'>>;
type Bitmap = 'statue-hands' | 'shrine-palace' | 'cyber-suit' | 'ink-branch' |
  'crow-wings' | 'chronos-wings' | 'fracture-bust';

const sizes: Record<Doc['aspect'], [number, number]> = {
  '3:4': [900, 1200], '16:9': [1280, 720], '1:1': [1080, 1080],
  '9:16': [900, 1600], '21:9': [1680, 720],
};

function inks(backdrop: string, backdropAlt: string, accent: string, accentSecondary: string,
  ink: string, inkMuted: string, stroke = ink): Palette {
  return { backdrop, backdropAlt, accent, accentSecondary, ink, inkMuted, stroke };
}

const paper = '#F2F4F8', black = '#090B10', white = '#FFFFFF';
const full: Box = [.5, .5, 1, 1];
const bg: Options = { euRole: 'backdrop' };
const focus: Options = { euRole: 'midSubject', locked: true };
const screen: Options = { blendMode: 'screen' };
const diff: Options = { blendMode: 'difference' };
const edge = (color: string, offsetX = 0, glowBlur = 0, strokeWidth = 2) => ({
  outline: { enabled: true, offsetX, offsetY: 0, strokeWidth, glowBlur, color },
});

// Artist-drawn transparent cutouts fill gaps in the photo inventory. Keep all marks in
// local coordinates. No original pixels, external references, CSS or executable markup.
const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const round = (n: number) => Math.round(n * 100) / 100;
const group = (transform: string, marks: string, opacity = 1) =>
  `<g transform="${transform}" opacity="${opacity}">${marks}</g>`;
const path = (d: string, fill: string, stroke = 'none', width = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line = (d: string, stroke: string, width = 1) => path(d, 'none', stroke, width);
const dot = (x: number, y: number, r: number, fill: string, stroke = 'none', width = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const mirror = (half: string) => half + group('translate(1000 0) scale(-1 1)', half);
const wheel = (count: number, draw: (i: number) => string) =>
  repeat(count, i => group(`rotate(${round(i * 360 / count)} 500 500)`, draw(i)));
const burst = (color: string, n: number, r: number) =>
  wheel(n, i => path(`M487 ${500 - r} L500 ${i % 4 ? 70 + i * 31 % 136 : 2} L513 ${500 - r}Z`, color));
const rings = (color: string, start: number, step: number, n: number) =>
  repeat(n, i => dot(500, 500, start + step * i, 'none', color, i % 4 === 0 ? 4 : 1.5));

function moons(light: string, shade: string, arc = false) {
  return repeat(12, i => {
    const a = arc ? -1.43 + i * .26 : i * Math.PI / 6;
    const x = round(500 + Math.sin(a) * 416), y = round(500 - Math.cos(a) * 416);
    const radius = round(Math.abs(Math.cos(i * Math.PI / 6)) * 40);
    const edge = i < 6 ? 1 : 0;
    const sweep = (i < 3 || i > 9) ? 1 - edge : edge;
    return group(`translate(${x} ${y})`, dot(0, 0, 40, i === 6 ? light : shade, light, 2) +
      (i % 6 ? path(`M0 -40 A40 40 0 0 ${edge} 0 40 A${radius} 40 0 0 ${sweep} 0 -40`, light) : ''));
  });
}

function dove(feather: string, shade: string) {
  const wing = path('M520 541 Q302 510 286 353 L47 49 Q202 126 362 159 Q487 196 520 541', feather, shade, 3) +
    repeat(13, i => path(`M${454 - i * 12} ${232 + i * 22} Q${168 - i * 11} ${186 + i * 25} ${36 + i * 3} ${16 + i * 38} Q${61 + i * 2} ${195 + i * 28} ${421 - i * 5} ${265 + i * 23}`, feather, shade, 3));
  return mirror(wing) + path('M441 564 Q488 379 555 405 L612 434 L555 452 Q595 632 525 709 L676 895 Q500 1015 324 895 L472 709 Q414 651 441 564Z', feather, shade, 5) +
    dot(540, 428, 7, shade) + repeat(9, i => line(`M500 719 L${354 + i * 36} ${898 + (4 - Math.abs(i - 4)) * 8}`, shade, 2));
}

function eye(iris: string, pupil: string) {
  return path('M22 500 Q500 -90 978 500 Q500 1090 22 500Z', white, pupil, 29) +
    dot(500, 500, 275, iris, pupil, 21) +
    wheel(84, i => line(`M500 242 L500 ${300 + i * 17 % 84}`, i % 3 ? pupil : white, 4)) +
    dot(500, 500, 143, pupil) + dot(570, 430, 40, white);
}

function rose(light: string, shadow: string) {
  return dot(500, 500, 372, shadow) + repeat(20, i => group(
    `translate(500 500) rotate(${i * 137}) scale(${round(1 - i * .046)})`,
    path('M-342 -16 C-504 -265 -282 -461 -51 -407 C179 -533 407 -226 336 35 C210 -242 -137 -224 -342 -16', light, shadow, 16) +
    line('M-351 -90 Q-305 -380 84 -320 Q302 -275 318 -73', shadow, 9)));
}

// A left hand extends to the centre. Different silhouettes are used for the twin
// panel and the registration grid, without reflecting the surrounding typography.
function reachingHand(fill: string, rim: string) {
  return path('M0 553 L238 552 Q328 536 402 413 L696 125 Q742 87 831 100 L964 110 Q952 166 797 176 L685 251 L577 393 Q683 411 825 330 L949 305 Q972 346 899 375 L780 451 Q726 536 644 542 L813 566 Q823 611 762 621 L609 617 L696 684 Q677 724 611 704 L500 675 Q366 730 306 698 L0 851Z', fill, rim, 6) +
    repeat(6, i => line(`M0 ${594 + i * 34} Q390 ${620 + i * 20} 546 ${415 + i * 39} L687 ${237 + i * 66}`, rim, 2));
}

function drawing(marks: string, width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1000 1000" preserveAspectRatio="none">${marks}</svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

// A document created outside the studio should also be self-contained. The same
// manifest keys let the host replace these inks with the original RGBA cutouts.
function fallback(key: Bitmap, p: Palette) {
  const stone = '#B8BDC4', shadow = '#494D5B';
  switch (key) {
    case 'crow-wings':
      return drawing(group('rotate(-31 500 500)', dove(black, stone)), 511, 554);
    case 'ink-branch': {
      function twig(depth: number): string {
        if (!depth) return '';
        return line('M0 0 L-16 -62 L0 -119 L-11 -160', black, depth * 4) +
          group('translate(-11 -160) rotate(16) scale(.86)', twig(depth - 1)) +
          group('translate(-7 -115) rotate(-41) scale(.71)', twig(depth - 1));
      }
      return drawing(group('translate(903 1003) rotate(-29) scale(1.53)', twig(6)), 525, 697);
    }
    case 'statue-hands':
      return drawing(mirror(
        path('M183 1000 L157 582 Q111 503 88 331 L19 71 Q14 30 61 49 L168 277 L135 23 Q154 -5 184 22 L264 258 L305 80 Q344 57 352 99 L327 304 L413 145 Q446 112 466 155 L381 393 L459 334 Q494 310 492 356 L343 563 L413 1000', stone, black, 9) +
        path('M178 322 Q341 408 306 619 L352 998 H233 L207 559 Q182 466 178 322', shadow) +
        repeat(13, i => line(`M${114 + i * 14} 324 L${188 + i * 10} 552 L${208 + i * 15} 985`, i % 3 ? shadow : white, 3)) +
        line('M114 434 Q183 511 361 476 M167 523 Q226 558 336 516 M305 863 Q355 638 294 568', white, 9)), 446, 657);
    case 'fracture-bust':
      return drawing(
        path('M36 903 L315 713 L312 528 L201 392 L274 255 L689 215 L751 391 L634 618 L591 715 L884 843 L578 973Z', stone, shadow, 9) +
        path('M323 493 L355 716 L715 874 L502 653 L664 514 L547 422 L453 583Z', shadow) +
        repeat(26, i => dot(254 + i * 109 % 465, 165 + i * 83 % 174, 61 - i % 6 * 4, i % 3 ? white : stone, shadow, 7)) +
        path('M227 387 L374 365 L453 407 L579 360 L707 380 L554 414 L458 414 L489 489 L391 487 L411 417 L312 427Z', shadow) +
        line('M352 529 L435 516 L491 525 M220 425 L410 456 L259 653 M198 808 L539 944', black, 8) +
        repeat(12, i => path(`M${600 + i * 26} ${421 + i * 137 % 359} l83 -48 l-7 80Z`, i % 2 ? stone : white, shadow, 3)) +
        group('translate(426 80) rotate(-11) scale(.55 .41)', dove(white, shadow)), 720, 964);
    case 'chronos-wings':
      return drawing(group('scale(1 .72)', dove(stone, shadow)) +
        dot(500, 314, 77, white, shadow, 5) +
        path('M424 389 L576 389 L609 484 L541 516 L756 927 L404 977 L289 911 L459 516 L391 484Z', paper, shadow, 6) +
        repeat(12, i => line(`M${453 + i * 8} 526 Q${364 + i * 26} 694 ${336 + i * 33} 929`, i % 3 ? stone : shadow, 8)), 720, 964);
    case 'shrine-palace':
      return drawing(repeat(3, i => group(`translate(500 ${i * 267 + 12}) scale(${.67 + i * .15} 1) translate(-500 0)`,
        rect(142, 207, 716, 218, p.accent) +
        repeat(9, j => rect(163 + j * 78, 216, 40, 180, black) + rect(147 + j * 78, 216, 8, 180, p.inkMuted)) +
        path('M0 119 Q230 248 500 0 Q770 248 1000 119 L858 240 H142Z', p.accentSecondary, p.inkMuted, 9) +
        repeat(25, j => line(`M500 23 Q${312 + j * 15} 193 ${139 + j * 30} 228`, p.backdrop, 5)))) +
        rect(43, 957, 914, 34, p.inkMuted), 538, 645);
    case 'cyber-suit':
      return drawing(path('M72 1000 L128 622 L372 519 L358 408 Q218 52 500 30 Q782 52 642 408 L628 519 L872 622 L928 1000Z', black) +
        group('translate(391 168) scale(.22 .16)', eye(stone, black)) +
        mirror(path('M358 486 L500 613 V1000 L279 572Z', white) +
          path('M326 508 L213 654 L291 671 L212 706 L499 1000Z', '#222535', shadow, 4)) +
        path('M421 619 L500 570 L568 619 L534 692 L586 902 L500 1000 L414 902 L465 692Z', '#EB101A') +
        path('M200 1000 L433 621 L427 491 L478 470 L485 361 Q505 306 521 361 L539 497 L576 513 L566 611 L290 1000Z', stone, black, 5) +
        line('M427 491 L494 532 M429 527 L493 562 M432 563 L493 591', shadow, 10), 507, 613);
  }
}

function painter(doc: Doc, seed: number) {
  const p = doc.palette, ratio = doc.width / doc.height;
  const layers = doc.layers;
  const px = (n: number) => Math.round(n * Math.min(doc.width, doc.height) / 900);
  // The diameter is in short-edge units, with an optional cap in canvas heights.
  const disc = (x: number, y: number, size: number, limit = 1, angle = 0): Box => {
    const d = Math.min(size * Math.min(ratio, 1), limit);
    return [x, y, d / ratio, d, angle];
  };
  function add(id: string, name: string, kind: Layer['kind'], [x, y, width, height, rotation = 0]: Box,
    props: Layer['props'], options: Options = {}) {
    layers.push({
      id: 'layer_' + id, name, kind, euRole: 'fgAccent', visible: true, locked: false,
      opacity: 1, blendMode: 'normal', ...options,
      transform: { x, y, width, height, rotation, scaleX: 1, scaleY: 1 },
      props: { seed: seed * 100 + layers.length, ...props },
    });
  }
  function cut(id: string, name: string, box: Box, marks: string, options?: Options) {
    const assetKey = 'cut-' + seed + '-' + id;
    doc.assets[assetKey] = drawing(marks, Math.round(box[2] * doc.width), Math.round(box[3] * doc.height));
    add(id, name, 'subject-image', box, { assetKey }, options);
  }
  function photo(id: string, name: string, key: Bitmap, box: Box, options?: Options) {
    doc.assets[key] ??= fallback(key, p);
    add(id, name, 'subject-image', box, { assetKey: key }, options);
  }
  function type(id: string, name: string, text: string, box: Box, color: string, size: number,
    kind: 'vertical-calligraphy' | 'text-block' | 'stroked-display-type' = 'text-block',
    options?: Options, props?: Layer['props']) {
    add(id, name, kind, box, { text, color, fontSize: px(size), ...props }, { euRole: 'fgTypography', ...options });
  }
  function base(name: string, color = p.backdrop, color2 = p.backdropAlt) {
    add('ground', name, 'backdrop-gradient', full, { color, color2 }, bg);
  }
  function dots(id: string, name: string, box: Box, color: string, opacity: number, density = 42) {
    add(id, name, 'halftone-field', box, { color, density }, { ...bg, opacity });
  }
  function plate(id: string, name: string, box: Box, color: string, options = bg) {
    add(id, name, 'accent-plate', box, { color }, options);
  }
  return { p, add, base, cut, photo, disc, dots, plate, type };
}
type Canvas = ReturnType<typeof painter>;

function shrine({ p, add, cut, type, dots, disc }: Canvas) {
  const red = p.accent, jade = p.accentSecondary;
  add('ground', '上下联 · 暗夜', 'split-plane', full, { color: p.backdrop, color2: p.backdropAlt, angle: 0 }, bg);
  cut('curtain', '朱绸帷幕与悬轴', [.5, .23, 1, .46], mirror(
    path('M0 0 H221 Q121 251 44 639 L126 1000 H0Z', '#570E16') +
    repeat(13, i => line(`M${i * 16} 0 Q${i * 6} 412 ${i * 3} 639 L${i * 9} 1000`, i % 3 ? p.backdrop : red, 6)) +
    rect(365, 63, 135, 590, red) + rect(335, 0, 11, 710, red) + rect(335, 40, 165, 23, p.inkMuted) +
    repeat(9, i => rect(374, 100 + i * 65, 121, 3, '#630E11'))), bg);
  dots('red_dots', '绛色波点', [.5, .28, 1, .44], red, .28);
  dots('jade_dots', '铜绿波点', [.5, .75, 1, .5], jade, .23);
  type('scroll', '中轴喜字', '囍', [.5, .164, .24, .22], black, 174, 'text-block', { euRole: 'bgTypography' });
  const butterfly = mirror(path('M493 501 Q91 -73 21 126 Q18 408 258 514 Q-3 1008 365 829 L500 514', red, jade, 7) +
    line('M485 504 Q268 271 72 182 M470 525 L214 819 M500 573 Q502 393 382 330', black, 19));
  cut('moths', '蝶群与云篆', [.5, .356, .56, .28],
    repeat(4, i => group(`translate(${76 + i * 238} ${460 - i % 3 * 155}) rotate(${i * 25 - 38}) scale(.17)`, butterfly)) +
    repeat(8, i => line(`M408 995 C6 527 1080 ${547 + i * 11} 693 277 Q${530 + i * 22} 122 854 24`, i % 2 ? jade : white, 2)), screen);
  const face = path('M273 212 Q230 556 500 643 Q770 556 727 212Z', '#391F25', jade, 5) +
    mirror(path('M287 309 Q360 211 483 339 L463 446 L498 467 L409 440 Q521 337 287 309', jade) +
      path('M294 339 Q372 419 447 353 Q384 455 294 339', black, red, 8) +
      path('M290 347 C179 188 221 548 337 512 L291 420 Q207 315 290 347', red)) +
    path('M404 510 Q500 478 596 510 Q500 571 404 510', red) + dot(500, 236, 16, red);
  cut('buddha', '双彩佛像 · 铜绿与朱砂', [.5, .692, .68, .56],
    mirror(path('M500 501 L374 511 Q361 621 146 678 Q15 718 0 1000 H500', red, black, 7) +
      repeat(18, i => line(`M${9 + i * 14} 1000 Q${60 + i * 8} 688 500 ${600 + i * 21}`, i % 4 ? black : jade, 5))) +
    repeat(5, row => repeat(14, i => dot(282 + i * 34, 160 + row * 23 - Math.round(117 * Math.sin(i * .24)), 21, black, jade, 2))) +
    face, { ...focus, ...edge(red, -6, 9) });
  cut('smoke', '荧青流烟', [.6, .64, .64, .4],
    repeat(12, i => line(`M5 ${884 + i * 6} C4 346 1060 ${994 - i * 32} 804 521 S980 ${441 + i * 14} 830 327 S${589 + i * 19} 170 886 3`, jade, 3)),
    { ...screen, ...edge(jade, 0, 6, 1) });
  cut('chain', '红青剪纸人拉花', [.5, .844, .89, .07], repeat(15, i =>
    group(`translate(${i * 67} ${204 - Math.round((7 - i) ** 2 * 3)})`, dot(32, 99, 14, i % 2 ? jade : red) +
      path('M21 219 L0 98 V291 L18 383 L7 697 H23 L33 522 L44 697 H58 L48 383 L67 291 V98 L44 219Z', i % 2 ? jade : red))), screen);
  cut('lotus', '白莲灯', disc(.5, .92, .29, .19), repeat(11, i =>
    group(`rotate(${i * 16 - 80} 500 842)`, path('M500 842 Q231 461 500 42 Q769 461 500 842', white, jade, 9), .63)),
    { ...screen, ...edge(white, 0, 14) });
  type('verse', '竖排题记', '一念起万水千山', [.79, .2, .06, .32], p.ink, 25, 'vertical-calligraphy');
}

function cosmos({ p, base, add, cut, disc, photo, plate, type }: Canvas) {
  const blue = p.accent;
  base('深空底');
  add('mesh', '正交坐标网格', 'grid-mesh', full, { color: blue, density: 32 }, { ...bg, opacity: .72 });
  cut('frames', '星图分栏', [.5, .5, 1, 1], repeat(3, i => rect(0, 248 + i * 250, 1000, 4, p.ink)) +
    rect(640, 750, 4, 250, blue) + rect(149, 0, 2, 250, white), bg);
  plate('beam', '克莱因蓝光束', [.5, .377, 1, .029], blue);
  cut('luna', '放射满月', disc(.5, .376, .59, .25), burst(p.ink, 76, 187) + dot(500, 500, 213, p.ink) +
    repeat(39, i => dot(500 + round(Math.cos(i) * ((i * 79) % 170)), 500 + round(Math.sin(i) * ((i * 79) % 170)), i % 7 * 5 + 1, p.backdrop)),
    { ...edge(white, 0, 11), ...bg });
  add('summit', '月下雪峰', 'mountain-silhouette', [.5, .47, 1, .084], { color: p.ink }, bg);
  photo('statue', '仰望星空的雕塑', 'chronos-wings', [.5, .13, .86, .317], { ...focus, ...edge(blue, 5, 8) });
  photo('twig', '冬枝线稿', 'ink-branch', [.62, .633, .72, .31, -16], edge(p.ink, 1, 0, 3));
  cut('stripe', '蓝条纹月', disc(.36, .625, .255, .21, -21), dot(500, 500, 490, blue) +
    repeat(24, i => {
      const r = Math.floor(Math.sqrt(490 ** 2 - (i * 40 - 460) ** 2));
      return rect(500 - r, 40 + i * 40, 2 * r, 11, p.ink);
    }));
  add('orbit', '倾角星轨', 'orbit-stars', [.51, .63, .93, .17, -32], { color: p.ink, count: 14 });
  add('flock', '群鸟 · 负片', 'particle-flock', [.495, .823, .96, .22, -9], { color: p.ink, count: 13 }, diff);
  add('flock_blue', '群鸟 · 蓝', 'particle-flock', [.65, .186, .61, .18, 9], { color: blue, count: 9 });
  type('title', '星图主标', 'CELESTIAL', [.38, .941, .66, .077], p.ink, 57, 'stroked-display-type');
  type('serial', '观测序号', 'Nº 05', [.856, .938, .19, .056], blue, 34);
}

function scarlet({ p, base, cut, add, photo, type, disc }: Canvas) {
  const cyan = p.accentSecondary, dark = p.ink;
  base('猩红色纸', p.backdrop, p.backdrop);
  cut('wedge', '左倾三角网点', [.18, .44, .42, .96, -11], path('M0 436 L785 0 L1000 1000 H0', dark) +
    repeat(32, i => repeat(i + 1, j => dot(745 - j * 23, 35 + i * 28, 2 + i * .27, p.accent))), bg);
  cut('halo', '电青光环', disc(.5, .644, 1.08, 1.1),
    rings(cyan, 373, 5, 17) + rings(white, 409, 21, 2), { ...screen, ...edge(cyan, 0, 22, 5) });
  photo('plaster', '侧翼石膏像', 'fracture-bust', [.212, .484, .444, .91, -13], { euRole: 'midSubject' });
  const flower = rose(white, black);
  cut('roses', '银版玫瑰束', [.86, .6, .37, .88, 14],
    repeat(5, i => line(`M520 1000 Q163 802 ${180 + i * 159} ${80 + i % 2 * 253}`, dark, 14)) +
    repeat(7, i => group(`translate(${i * 257 % 630} ${i * 123}) scale(${.28 + .1 * (i % 3)})`, flower)));
  photo('hands', '颗粒双手', 'statue-hands', [.5, .555, .51, .97], { ...focus, ...edge(cyan, -5, 4) });
  const coil = 'M139 688 C-118 305 958 325 859 650 S74 1032 181 486 S1028 35 744 371';
  cut('snake', '缠腕银蛇', [.51, .65, .343, .32, -11], line(coil, black, 76) + line(coil, '#8F969F', 63) +
    line(coil, white, 16) + path('M722 333 Q773 278 801 345 L674 454Z', white, black, 5) + dot(739, 360, 10, black));
  cut('eye', '红瞳星芒', disc(.666, .241, .34, .34), burst(dark, 17, 129) +
    group('translate(178 192) scale(.64)', eye(p.accent, black)));
  type('signature', '花体署名', 'Sample', [.5, .903, .38, .163, -4], dark, 107, 'text-block', edge(white, 0, 0, 1),
    { fontFamily: 'cursive', italic: true });
  add('shards', '像素错位', 'glitch-bands', [.5, .32, .91, .54], { color: dark, count: 12 }, { opacity: .38 });
}

function twins({ p, base, cut, add, type, disc }: Canvas) {
  const red = p.accent, green = p.accentSecondary;
  base('双联夜幕');
  cut('silhouettes', '相向的双手', [.5, .24, 1, .31], mirror(group('scale(.44 1)', reachingHand('#581416', red))), bg);
  cut('phases', '十二月相', disc(.5, .236, .64, .465), moons(p.ink, p.backdrop) + rings(red, 362, 18, 3), bg);
  const twin = dot(483, 239, 163, p.ink, black, 14) +
    path('M440 346 C216 403 238 797 524 807 C826 807 692 472 564 632 Q510 715 399 542 L496 457 L624 516 L729 368 Q635 319 552 394 L559 332', p.ink, black, 13) +
    path('M397 126 Q597 121 552 347 Q371 355 397 126 M325 446 Q312 763 598 752 Q442 644 412 484', black);
  cut('nucleus', '双生 · 颗粒核心', disc(.5, .237, .42, .36, 18),
    group('translate(10 -12) scale(.84)', twin) + group('translate(990 1012) rotate(180) scale(.84)', twin) +
    repeat(285, i => dot(260 + (i * 173) % 472, 54 + (i * i * 17) % 886, i % 7 + 1, i % 3 ? black : p.ink)), { ...focus, ...edge(red, 4, 12) });
  add('waves', '青绿像素拉丝山水', 'wave-landscape', [.5, .775, 1, .448], { color: green, color2: p.ink, density: 62 });
  cut('iris', '同心圆切片', disc(.5, .615, .36, .27), rings(p.ink, 250, 26, 10), diff);
  cut('bird', '环内白鸽', disc(.5, .62, .228, .2, -12), dove(p.ink, black));
  for (const [i, x, y] of [[0, .08, .071], [1, .92, .427], [2, .08, .571], [3, .92, .924]] as const)
    type('corner_' + i, '朱印 · ' + (i + 1), i % 2 ? '生' : '雙', [x, y, .14, .117], red, 119);
  type('verse', '天际竖文', '一生二二生万物', [.76, .139, .052, .234], p.ink, 22, 'vertical-calligraphy');
}

function cyber({ p, base, add, cut, plate, type }: Canvas) {
  const violet = p.accent, pink = p.accentSecondary;
  base('故障黑场');
  add('mesh', '终端网格', 'grid-mesh', full, { color: violet, density: 30 }, { ...bg, opacity: .45 });
  add('static', '紫蓝错行', 'glitch-bands', [.5, .504, .78, .73], { color: violet, color2: p.stroke, count: 58 }, bg);
  add('errors', '系统错误 · 八层弹窗', 'win95-cascade', [.338, .295, .335, .442],
    { title: 'Windows 95', text: 'Not found.', count: 8, step: 12, color: p.stroke });
  plate('neon', '洋红信号条', [.21, .561, .064, .514], pink);
  cut('flower', '点阵花朵', [.225, .524, .132, .337], repeat(3, i => group(
    `translate(${[172, 524, 197][i]} ${214 + i * 291}) rotate(${i * 21})`,
    repeat(8, j => group(`rotate(${45 * j})`, rect(-45, -179, 92, 117, i === 1 ? pink : violet))) + dot(0, 0, 61, white))));
  const rib = repeat(11, i => {
    const y = 135 + i * 62, x = 78 + Math.abs(i - 4) ** 2 * 6;
    const arc = `M495 ${y} C${x} ${y - 122} ${x - 125} ${y + 166} ${x + 76} ${y + 227} L398 ${y + 152}`;
    return line(arc, black, 56) + line(arc, '#88909F', 41) + line(arc, white, 18);
  });
  cut('ribs', '反白机械肋骨', [.506, .503, .315, .747, 16], mirror(rib) +
    repeat(17, i => rect(451, 32 + i * 51, 98, 36, i % 2 ? white : '#A2A7B0') + dot(499, 49 + i * 51, 13, black)) +
    path('M411 159 L585 174 L540 702 L457 661Z', white, black, 9), { ...focus, ...edge(violet, 8, 7) });
  cut('monitor', '监控眼框', [.688, .46, .198, .227],
    path('M0 78 L87 0 H1000 V911 L904 1000 H0Z', p.stroke) + rect(33, 64, 934, 872, black) + eye(violet, black) +
    repeat(29, i => rect(12, 28 + i * 33, 975, 9, i % 3 ? black : pink)), screen);
  plate('terminal', '深蓝代码框', [.776, .749, .235, .246], p.stroke, { euRole: 'fgAccent' });
  type('code', '蓝屏错误码', '0x0000FF   /   ERR 95', [.776, .686, .191, .041], white, 14);
  type('warning', '错误提示', 'NOT WORTH IT.', [.776, .762, .209, .061], white, 23);
  cut('leaders', '紫色引线', [.52, .505, .87, .918],
    line('M140 221 H48 V83 H335 M557 274 L626 52 H914 V301 L978 362 V570 H850 M420 683 L305 865 H100 V973 M572 768 V940 H870', violet, 4) +
    dot(557, 274, 10, pink) + dot(420, 683, 10, pink) + dot(572, 768, 10, pink));
}

function vinyl({ p, base, add, cut, dots, photo, type, disc }: Canvas) {
  const yellow = p.accent;
  base('黑胶底色');
  cut('slope', '明黄斜切纸面', full, path('M0 0 H716 L207 682 L0 533Z', yellow), bg);
  dots('dots', '黑胶网点', [.278, .248, .68, .5], p.backdrop, .68, 62);
  cut('horizon', '透视地平网格', [.5, .837, 1, .33],
    repeat(27, i => line(`M500 0 L${i * 168 - 1670} 1000`, p.inkMuted, 2)) +
    repeat(15, i => rect(0, i * i * 5, 1000, 4, p.inkMuted)), bg);
  add('disc', '黑胶唱片', 'vinyl-disc', disc(.109, .49, .679, .67, -13), { color: yellow }, bg);
  type('display', '后景巨字', 'FRACTURE', [.5, .304, .975, .181, -7], p.ink, 168, 'stroked-display-type', { euRole: 'bgTypography' });
  photo('bust', '裂解雕塑与白鸽', 'fracture-bust', [.502, .475, .871, .779], { ...focus, ...edge(yellow, 9) });
  add('slices', '水平错切与拉丝', 'glitch-bands', [.52, .46, 1, .55], { count: 26, color: yellow, color2: p.ink }, { ...diff, opacity: .8 });
  add('player', '磨砂音乐播放器', 'glass-player-card', [.721, .728, .501, .196], {
    title: 'iPhone Love Me', text: 'iPhone Love Me', subtitle: 'Soft Spot', color: yellow,
  });
  cut('barcode', '条形码', [.153, .06, .227, .055], repeat(35, i => rect(i * 29, 0, 4 + (i * 11) % 23, i % 6 ? 858 : 1000, black)));
  cut('phases', '月相弧', disc(.772, .123, .318, .23), moons(p.ink, p.backdrop, true));
  type('caption', '英文刊名', 'SOLAR FRACTURE', [.5, .893, .928, .087], yellow, 86);
  type('title', '副标题', '失真重构', [.5, .96, .32, .047], p.ink, 37);
}

function fish({ p, add, cut, dots, disc, photo }: Canvas) {
  const red = p.accent, blue = p.accentSecondary;
  add('ground', '红蓝暗夜双联', 'split-plane', full, { color: p.backdrop, color2: p.backdropAlt, angle: 0 }, bg);
  dots('red', '红色半调', [.5, .331, 1, .31], red, .89, 51);
  dots('blue', '蓝色半调', [.5, .152, .57, .304], blue, .79, 74);
  const head = path('M41 824 L185 351 Q332 102 868 36 L623 499 L944 902 Q573 992 41 824', '#C3C7CB', black, 11) +
    path('M34 816 L299 786 L126 935 L245 849 L572 952 L670 794', '#545767', black, 9) +
    repeat(17, i => line(`M${744 + i * 9} ${66 + i * 47} Q${182 + i * 12} 427 ${697 + i * 9} 889`, black, i % 3 ? 4 : 10)) +
    dot(254, 584, 94, red, black, 23) + dot(254, 584, 61, black) + dot(222, 536, 18, white);
  cut('heads', '对称银鳞鱼首', [.5, .302, .802, .358], mirror(group('scale(.325 1)', head)));
  cut('cutlery', '刀叉银器', [.5, .241, .955, .143],
    rect(22, 5, 5, 955, white) + path('M8 17 V447 H38 V9 M23 12 V435', 'none', white, 6) +
    path('M966 961 V27 Q1002 31 985 553 H972 V961Z', white));
  cut('cross', '朱红十字', [.51, .194, .38, .212], mirror(rect(111, 100, 22, 585, red) + rect(39, 244, 166, 47, red)));
  cut('moons', '弧形十二月相', disc(.5, .236, .407, .3, 15), moons(p.ink, black, true));
  cut('pixels', '蓝白像素渐变', [.5, .75, 1, .5],
    repeat(22, i => repeat(37, j => rect(j * 27, i * 46, 5 + i, 7 + i * 1.6, (i * 7 + j * 3) % 9 < 4 ? blue : p.ink))), { ...bg, opacity: .72 });
  add('dial', '放射刻度圈', 'astrolabe-dial', disc(.5, .717, .556, .44), { color: p.ink, count: 96 });
  cut('face_back', '裂面 · 背像', [.414, .746, .354, .41, -24],
    path('M782 888 L385 966 L391 728 L182 694 L153 566 L96 564 L214 398 Q187 52 547 80 Q945 70 839 504 L664 724Z', '#CFD2D7', black, 8) +
    path('M317 312 L583 239 L475 481 L667 529 L551 627 L685 717 L383 741 L289 692 L464 658 L377 556 L471 510Z', '#737985') +
    path('M211 363 L406 320 L244 422 L337 409 L219 453 M164 607 L359 596 L176 625Z', black) +
    repeat(19, i => dot(340 + i * 137 % 484, 112 + i * 89 % 178, 37 + i % 7, i % 3 ? black : p.ink, p.inkMuted, 5)) +
    line('M420 0 L518 214 L416 389 L586 532 L379 612 L647 882', black, 24),
    { opacity: .94, ...edge(blue, -9) });
  photo('face', '裂面 · 正像', 'fracture-bust', [.592, .7, .429, .447, 22], { ...focus, ...edge(red, 4) });
  const print = path('M178 698 Q202 456 5 296 Q10 191 201 393 L163 101 Q199 29 248 60 L306 352 L334 26 Q376 -26 411 31 L417 364 L522 56 Q559 36 589 95 L542 392 L656 209 Q747 185 723 265 L575 669 Q524 763 521 956 L230 951Z', red);
  cut('prints', '红手印', [.5, .914, .867, .149], mirror(group('scale(.238 1)', print)));
  cut('fragments', '方框切片', [.5, .773, .94, .387], repeat(16, i =>
    rect((i * 181) % 955, (i * 419) % 895, 12 + (i % 4) * 22, 24 + i % 6 * 19, i % 2 ? blue : white)), diff);
}

function palace({ p, base, add, cut, photo, type, disc }: Canvas) {
  const red = p.accent, blue = p.accentSecondary;
  base('织锦底');
  add('brocade', '青海波锦缎', 'palace-wave-motif', full, { color: blue, color2: red, density: 25 }, bg);
  cut('patches', '织锦拼接', full, rect(191, 0, 284, 773, red) + rect(298, 120, 166, 744, p.ink) +
    rect(646, 88, 234, 501, p.inkMuted) + path('M194 1000 L697 346 L961 1000Z', p.ink), { ...bg, opacity: .78 });
  cut('sun', '金色落日', disc(.093, .407, .105), dot(500, 500, 491, p.inkMuted), edge(p.inkMuted, 0, 14));
  cut('torii', '鸟居剪影', [.112, .487, .264, .644, -7],
    path('M0 41 Q520 247 1000 41 L943 153 Q533 286 41 155Z', red) +
    mirror(path('M208 164 H302 L261 998 H138Z', red)) + rect(79, 327, 842, 63, red) + rect(460, 172, 80, 172, red));
  cut('aura', '朱砂日轮', disc(.465, .437, .902), dot(500, 500, 390, red) + burst(red, 88, 374), bg);
  photo('palace', '钴蓝宫阙', 'shrine-palace', [.487, .507, .462, .932], { ...focus, ...edge(blue, -6, 3, 5) });
  add('rays', '白色刀光', 'pop-rays', [.868, .499, .617, 1.264, -12], { color: white, colors: [white], count: 15 });
  cut('slash', '差值裂帛', [.833, .5, .376, 1], path('M1000 0 L348 596 L899 113 L527 401 L1000 421 L456 469 L930 1000 L295 539 L217 1000 L211 505Z', white), diff);
  add('surf', '近景青浪', 'palace-wave-motif', [.13, .853, .512, .382, -18], { color: blue, color2: p.backdrop });
  type('seal', '国士题印', '国士无双', [.677, .917, .24, .088], blue, 44, 'text-block', edge(white, 0, 0, 2));
}

function mono({ p, base, add, cut, dots, disc, photo, plate }: Canvas) {
  const blue = p.accent;
  base('浅灰印纸', p.backdrop, p.backdrop);
  add('mesh', '制图网格', 'grid-mesh', full, { color: p.inkMuted, density: 26 }, { ...bg, opacity: .54 });
  dots('margin_l', '左网点边', [.062, .153, .124, .306], p.ink, .85, 16);
  dots('margin_r', '右网点边', [.938, .153, .124, .306], p.ink, .85, 16);
  cut('phases', '月相放射盘', disc(.5, .099, .748, .39), burst(p.ink, 133, 251) +
    dot(500, 500, 323, p.inkMuted) + moons(p.ink, p.backdrop), bg);
  plate('band', '克莱因蓝矩条', [.5, .599, .776, .134], blue);
  cut('hands', '双手悬停', [.5, .463, 1, .236], mirror(group('scale(.46 1)', reachingHand(p.inkMuted, p.ink))));
  add('axis', '星轨与坐标', 'orbit-stars', [.5, .407, .99, .22, -32], { color: blue, count: 13 });
  photo('angel', '翼展天使', 'chronos-wings', [.5, .335, .694, .426], { ...focus, ...edge(blue, 3) });
  cut('bones', '鱼骨拓印', [.48, .6, .524, .095, -6],
    path('M10 462 L109 231 L209 531 L954 115 L852 500 L966 874 L772 540 L130 583Z', p.ink) +
    repeat(16, i => line(`M${184 + i * 34} 257 l56 284 -37 372`, white, 7)), diff);
  cut('dove', '白鸽', disc(.516, .825, .463, .295, 9), dove(white, p.ink), edge(p.ink, -3));
  cut('rings', '同心线环', disc(.516, .825, .494, .31), rings(p.ink, 292, 31, 7), { opacity: .66 });
  cut('scale', '十字标尺', [.5, .5, .949, .967], line('M1 728 H999 M148 260 V997 M3 261 H990 M830 17 V658', blue, 2) +
    repeat(50, i => rect(i * 20, 728, 2, i % 5 ? 7 : 23, blue) + rect(148, 997 - i * 14, i % 5 ? 9 : 24, 2, p.ink)));
  add('flock', '迁徙', 'particle-flock', [.464, .776, .862, .286, -24], { color: p.ink, count: 12 });
}

function mobius({ p, base, dots, cut, photo, disc, add }: Canvas) {
  base('双极色纸', p.backdrop, p.backdrop);
  dots('grain', '微点印纹', full, p.ink, .146, 84);
  for (const [i, angle] of [-22, 8, 31].entries())
    add('axis_' + i, '细椭圆星轨 ' + (i + 1), 'orbit-stars', [.5, .494, .996, .281, angle], { color: p.ink, count: 7 }, { ...bg, opacity: .72 });
  cut('shadow', '左盘 · 花影', disc(.244, .499, .445, .506, -12), dot(500, 500, 492, p.ink) +
    group('translate(48 48) scale(.91)', rose(p.backdrop, p.ink)), bg);
  const portrait = repeat(24, i => repeat(21, j => {
    const x = j * 40 - 400, y = i * 40 - 460;
    if (x * x + y * y > 468 ** 2) return '';
    const face = (x - 60) ** 2 + (y + 125) ** 2 * .71 < 271 ** 2 || (y > 190 && Math.abs(x) < y * .94);
    const shade = x < -80 || (y === -100 && Math.abs(x - 40) > 40) || (y === 60 && x > 0 && x < 160);
    return rect(x + 480, y + 480, shade ? 29 : 38, 38, face ? (shade ? p.accent : p.ink) : p.backdrop);
  }));
  cut('profile', '右盘 · 像素头像', disc(.756, .499, .445, .506, 12), dot(500, 500, 490, p.inkMuted) + portrait, bg);
  add('infinity', '蓝紫金属莫比乌斯环', 'mobius-ribbon', [.5, .513, .649, .258, -4],
    { color: p.accent, color2: p.accentSecondary }, edge(p.stroke, 2, 6));
  photo('flight', '穿环飞鸟', 'crow-wings', [.491, .52, .339, .284, 16], { ...focus, ...edge(p.ink, -4, 2) });
  const bolt = 'M0 810 L103 665 L149 672 L202 354 L370 388 L514 237 L617 286 L749 87 L800 202 L927 9 L1000 51';
  cut('lightning', '青白电弧与紫蓝飘带', full,
    group('scale(1 .296)', line(bolt, p.stroke, 21) + line(bolt, p.ink, 5)) +
    group('translate(1000 991) rotate(180) scale(1 .28)', line(bolt, p.accentSecondary, 39) + line(bolt, p.ink, 6)));
  cut('frames', '边缘剪贴框', [.5, .5, .91, .946], rect(184, 4, 114, 87, p.stroke) +
    rect(741, 870, 215, 83, p.accent) + line('M133 53 H817 V239 H133Z M17 742 H666 V946 H17Z', p.ink, 3));
}

function pop({ p, base, cut, disc, photo, type, add }: Canvas) {
  const yellow = p.accent, red = p.accentSecondary, blue = p.backdrop;
  base('波普天幕', blue, blue);
  const hills = path('M0 0 Q234 86 448 501 Q628 128 1000 487 V1000 H0Z', p.backdropAlt) +
    path('M0 0 Q334 260 662 694 Q838 773 1000 496 V1000 H0Z', '#1C360B') +
    repeat(23, i => path(`M0 ${905 - i * 7} Q299 ${1010 - i * 8} 1000 750 L1000 787 Q462 ${891 - i * 6} 0 ${941 - i * 7}Z`, i % 2 ? '#75A607' : p.backdropAlt));
  cut('shore', '起伏草坡', [.5, .619, 1, .318], hills, bg);
  cut('lake', '湖面倒影', [.5, .897, 1, .244], group('translate(0 1000) scale(1 -1)', hills, .86) +
    repeat(12, i => rect(i * 111 % 934, 4 + i * i, 139, 3, p.stroke)), bg);
  const colors = [yellow, black, red, '#00ECE5', '#FF00AD', p.ink];
  add('rays', '右上放射 · 多色射线', 'pop-rays', [.731, .21, .619, .456, -12],
    { color: yellow, colors, count: 20 }, bg);
  cut('fan', '套色长射线', [.367, .239, .746, .499], repeat(12, i =>
    path(`M1000 411 L${i % 3 * 81} ${i * 92 - 81} L${i % 3 * 91} ${i * 92 - 38}Z`, colors[i % 6]!)), bg);
  cut('smile', '笑脸贴纸', disc(.196, .212, .119, .149, -24), dot(500, 500, 462, yellow, black, 42) +
    mirror(rect(311, 258, 71, 269, black)) + line('M195 512 Q486 1060 805 512', black, 43));
  cut('bomb', '红蓝波普炸弹', disc(.17, .336, .214, .247, -15),
    line('M523 297 Q465 31 789 134', black, 65) + dot(421, 579, 386, '#121051', red, 70) +
    line('M110 557 Q122 317 345 289', white, 57) +
    group('translate(556 -12) scale(.411)', burst(yellow, 12, 141) + dot(500, 500, 146, red)));
  cut('meteor', '彩虹流星', disc(.444, .422, .315, .274, -44), repeat(5, i => rect(217, 390 + i * 42, 776, 43, colors[(i + 2) % 6]!)) +
    path('M0 500 L197 437 L243 186 L297 428 L542 500 L293 557 L243 813 L199 563Z', white, yellow, 17));
  cut('caution', '警示三角', disc(.697, .221, .18, .214, -18),
    path('M500 36 L958 901 H42Z', yellow, black, 44) + rect(451, 353, 98, 297, black) + dot(500, 764, 51, black));
  cut('sunflower', '眼球向日葵', disc(.69, .551, .36, .361, 16),
    wheel(28, i => path(`M446 322 Q396 108 500 ${4 + i % 3 * 21} Q604 127 554 322Z`, i % 2 ? yellow : '#FF740F', red, 9)) +
    dot(500, 500, 257, black) + group('translate(247 247) scale(.506)', eye('#0DA0DF', black)));
  photo('silence', '噤声 · 红领带', 'cyber-suit', [.871, .672, .868, .913, -6], focus);
  cut('bubble', '爆炸气泡', disc(.867, .268, .272, .261), burst(red, 14, 193) + dot(500, 500, 209, black));
  type('crack', '音效贴纸', 'CRACK!', [.854, .265, .251, .069, -14], red, 49, 'stroked-display-type', edge(black, 2));
}

interface Master {
  id: Id;
  source: number;
  title: string;
  aspect: Doc['aspect'];
  polarity: Doc['polarity'];
  palette: Palette;
  paint: (canvas: Canvas) => void;
}

// Source numbers preserve the album order. 03 and 10 are type-only covers.
const masters: Master[] = [
  {
    id: 'collage-crimson-shrine', source: 4, title: '朱砂 · 囍', aspect: '3:4', polarity: 'dark', paint: shrine,
    palette: inks('#0A090B', '#1B0C11', '#C81E1E', '#2DD4BF', '#FEF5E7', '#B78C68')
  },
  {
    id: 'collage-cobalt-cosmos', source: 5, title: '钴蓝星图', aspect: '9:16', polarity: 'dark', paint: cosmos,
    palette: inks('#06080F', '#040E34', '#132BFF', '#81C8FF', white, '#6877AC')
  },
  {
    id: 'collage-scarlet-hands', source: 6, title: '猩红 · Sample', aspect: '16:9', polarity: 'vivid', paint: scarlet,
    palette: inks('#EA0B0B', '#A70505', '#EA0B0B', '#1EF5FF', '#0C0C0F', '#929397', white)
  },
  {
    id: 'collage-twin-landscape', source: 7, title: '雙生', aspect: '3:4', polarity: 'dark', paint: twins,
    palette: inks('#0B0C0E', '#081919', '#B91C1C', '#3CA696', '#F5F1ED', '#6C8484')
  },
  {
    id: 'collage-win95-cyber', source: 8, title: '失联 · Windows 95', aspect: '16:9', polarity: 'dark', paint: cyber,
    palette: inks('#06050B', '#12082F', '#6D28D9', '#FF00FF', white, '#978AA9', '#1B3BFF')
  },
  {
    id: 'collage-yellow-vinyl', source: 9, title: '失真重构', aspect: '3:4', polarity: 'vivid', paint: vinyl,
    palette: inks('#0A0B0D', '#1C1C1D', '#FFD400', '#FFEB6A', white, '#8C8C85')
  },
  {
    id: 'collage-duotone-fish', source: 11, title: '双鱼 · 裂面', aspect: '3:4', polarity: 'dark', paint: fish,
    palette: inks('#0A0B14', '#040932', '#D91E1E', '#1E3CFF', white, '#909CAC')
  },
  {
    id: 'collage-guoshi-palace', source: 12, title: '国士无双', aspect: '16:9', polarity: 'vivid', paint: palace,
    palette: inks('#0B1228', '#361728', '#E61E1E', '#1B3CFF', white, '#FFAF34')
  },
  {
    id: 'collage-mono-dove-grid', source: 13, title: '灰阶 · 飞行坐标', aspect: '9:16', polarity: 'inverted', paint: mono,
    palette: inks('#EAECEF', '#C8CFD8', '#143BFF', '#516EEE', '#111318', '#838790', white)
  },
  {
    id: 'collage-mobius-invert', source: 14, title: '双极 · 莫比乌斯', aspect: '3:4', polarity: 'dark', paint: mobius,
    palette: inks(black, '#172030', '#2845FF', '#7C3AED', paper, '#706FB5', '#69EAED')
  },
  {
    id: 'collage-pop-rays', source: 15, title: '禁声 · CRACK!', aspect: '3:4', polarity: 'vivid', paint: pop,
    palette: inks('#0A24FF', '#3F6212', '#FACC15', '#FF1E56', white, '#A6CE40', '#25F4DD')
  },
];

function theme(master: Master, polarity: Doc['polarity']): Palette {
  const p = master.palette;
  if (master.polarity === polarity) return { ...p };
  if (polarity === 'inverted') {
    return inks(paper, '#DBE0F1', p.accent, p.accentSecondary, black, '#737888', p.accentSecondary);
  }
  if (polarity === 'dark') {
    return inks(black, '#101322', p.accent, p.accentSecondary, paper, p.inkMuted, p.stroke);
  }
  if (polarity === 'vivid') {
    return inks(p.accent, p.backdrop, p.accentSecondary, p.accent, white, p.inkMuted, white);
  }
  throw new RangeError('Unknown collage polarity');
}

export function createCollagePackDoc(id: string, overrides: Partial<Doc> = {}): Doc {
  const master = masters.find(m => m.id === id);
  if (!master) throw new RangeError('Unknown collage template');
  const aspect = overrides.aspect ?? master.aspect;
  if (!Object.hasOwn(sizes, aspect)) throw new RangeError('Unknown collage aspect');
  const [width, height] = sizes[aspect];
  const polarity = overrides.polarity ?? master.polarity;
  const palette = { ...theme(master, polarity), ...overrides.palette };
  // Some inks go into generated vector attributes. Admit only literal hex swatches.
  for (const color of Object.values(palette)) {
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new RangeError('Invalid collage ink');
  }
  const doc: Doc = {
    docId: master.id, title: master.title, width, height, ...overrides,
    schemaVersion: '3.7.2', family: 'collage', templateId: master.id, aspect, polarity, palette,
    layers: [], assets: {},
  };
  master.paint(painter(doc, master.source));
  if (overrides.layers) doc.layers = structuredClone(overrides.layers);
  // The offline host supplies manifest PNGs by bare key and may replace any cutout.
  doc.assets = { ...doc.assets, ...overrides.assets };
  return doc;
}

export const COLLAGE_PACK_ENTRIES: EditorialPackEntry[] = masters.map(({ id, title }) => ({
  meta: { id, family: 'collage', title },
  create: overrides => createCollagePackDoc(id, overrides),
}));
