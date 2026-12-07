import { CLAYS, RING_COLORS } from './scrolltide-data.js';
import { SCROLLTIDE_THEME_CSS } from './scrolltide-theme.js';

const ARC_MATERIALS = CLAYS.map(([, , highlight, shadow], index) =>
  `.st-arc.st-color-${index} { background-color: ${shadow}; background-image: linear-gradient(145deg, ${highlight}, ${shadow}); }`,
).join('\n');
const RING_MATERIALS = RING_COLORS.map((color, index) =>
  `.st-ring.st-color-${index} .st-ring-swatch { background-image: linear-gradient(135deg, ${color}, ${RING_COLORS[(index + 3) % RING_COLORS.length]}); }`,
).join('\n');

export const SCROLLTIDE_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
${SCROLLTIDE_THEME_CSS}
@layer reset {
  body:has(.st-studio) { margin: 0; background-color: var(--st-bg); }
  .st-studio, .st-studio *, .st-studio *::before, .st-studio *::after { box-sizing: border-box; }
  .st-studio :where(h1,h2,h3,p,pre) { margin: 0; }
  .st-studio :where(button,input,dialog) { font: inherit; }
  .st-studio button { color: inherit; cursor: pointer; }
}
@layer base-layout {
  .st-studio {
    width: 100%;
    max-width: 1376px;
    min-height: 100vh;
    margin-inline: auto;
    padding: 28px clamp(12px, 2.3vw, 28px) 36px;
    color: var(--st-ink);
    font: 14px var(--st-font-sans);
  }
  .st-studio :focus-visible { outline: 2px solid #60a5fa; outline-offset: 3px; }
  .st-studio [data-kw-highlighted="true"] { outline: 2px solid var(--st-accent); outline-offset: 2px; }

  .st-studio .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px 24px;
    padding: 20px clamp(14px, 2.2vw, 26px);
    margin-bottom: var(--st-gap);
    border: 1px solid var(--st-line);
    border-radius: var(--st-radius);
    background-color: var(--st-panel);
  }
  .st-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 12px; margin-bottom: 4px; }
  .st-identity h1 { font-size: clamp(22px, 3.2vw, 32px); font-weight: 740; letter-spacing: -.035em; line-height: 1.12; }
  .st-studio .top-bar p { color: var(--st-muted); font-size: 13px; line-height: 1.55; }
  .st-badge, .st-studio .st-source-trigger { background-color: var(--st-accent); color: var(--st-accent-ink); font-weight: 700; }
  .st-badge { padding: 3px 8px; border-radius: 5px; font-size: 11px; }
  .st-studio .st-source-trigger {
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid transparent;
    border-radius: 8px;
    font-size: 12px;
    transition: box-shadow var(--st-duration) var(--st-ease);
  }
  .st-source-trigger:hover { box-shadow: 0 0 0 2px color-mix(in srgb, var(--st-accent) 45%, transparent); }

  .st-gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--st-gap); }
  .st-gallery[data-layout="focus"] { grid-template-columns: minmax(0, 1fr); max-width: 1050px; margin-inline: auto; }
  .st-gallery[data-layout="compact"] { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
  .st-cell {
    min-width: 0;
    container: st-cell / inline-size;
    border: 1px solid color-mix(in srgb, var(--st-line) 26%, var(--st-porcelain));
    border-radius: var(--st-radius);
    overflow: clip;
    box-shadow: 0 16px 36px rgb(0 0 0 / 22%);
  }
  .st-cell-grid { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr) 178px; }
  .st-display { min-width: 0; display: flex; flex-direction: column; color: var(--st-enamel-ink); }
  .st-cell.light .st-display {
    background: var(--st-porcelain) linear-gradient(180deg, var(--st-porcelain), var(--st-porcelain-shade));
  }
  .st-cell.white .st-display { background-color: var(--st-paper); }
  .st-cell.copper { border-color: color-mix(in srgb, var(--st-line) 32%, var(--st-copper)); }
  .st-cell.copper .st-display {
    background: var(--st-copper) linear-gradient(180deg, var(--st-copper), var(--st-copper-shade));
    color: var(--st-copper-ink);
  }
  .st-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
    padding: 13px 14px 10px;
    border-bottom: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  }
  .st-num { font: 700 11px var(--st-font-mono); }
  .st-head h2 { font-size: 15px; letter-spacing: -.025em; line-height: 1.3; }
  .st-cue { font-size: 11px; line-height: 1.35; }

  .st-viewport {
    position: relative;
    height: 270px;
    min-width: 0;
    container-type: inline-size;
    contain: paint;
    perspective: var(--st-perspective);
  }
  .st-viewport[data-carousel="true"] { cursor: grab; touch-action: pan-y pinch-zoom; }
  .st-viewport[data-dragging="true"], .st-viewport[data-dragging="true"] .st-card { cursor: grabbing; }
  .st-deck { position: absolute; inset: 0; }
  .st-card {
    position: absolute;
    left: 50%;
    display: block;
    margin: 0;
    padding: 0;
    border: 0;
    background-color: transparent;
    color: inherit;
    text-align: left;
    user-select: none;
    transition-property: transform, opacity, box-shadow, filter, border-color;
    transition-duration: var(--st-duration);
    transition-timing-function: var(--st-ease);
  }
  .st-card > span, .st-card img { pointer-events: none; }
  .st-card img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .st-viewport[data-dragging="true"] :is(.st-card, .st-beam) { transition: none; }

  .st-folder, .st-bookmark { left: calc((var(--i) + .5) * 100% / 3); width: min(108px, 26%); }
  .st-folder {
    --cover: linear-gradient(#1b1448, #0f0a2c);
    --card-ink: #fff;
    --detail-ink: #cbd5e1;
    --sheet: linear-gradient(135deg, #c084fc, #7c3aed 45%, #2563eb);
    --rim: #140d36;
    --glow: rgb(139 92 246 / 45%);
    top: 63px;
    height: 186px;
    border-radius: 14px;
    background-color: var(--rim);
    box-shadow: 0 8px 14px rgb(15 23 42 / 16%);
    transform: translateX(-50%) perspective(var(--st-perspective)) translateY(6px) scale(.95);
  }
  .st-folder.st-color-1 {
    --cover: linear-gradient(#fff, #f1f5f9);
    --card-ink: #0f172a;
    --detail-ink: #475569;
    --sheet: linear-gradient(135deg, #fda4af, #f43f5e 50%, #ea580c);
    --rim: #d9777f;
    --glow: rgb(244 63 94 / 35%);
  }
  .st-folder.st-color-2 {
    --cover: linear-gradient(#11161d, #090d11);
    --card-ink: #f8fafc;
    --detail-ink: #cbd5e1;
    --sheet: linear-gradient(135deg, #e0f2fe, #7dd3fc 50%, #0284c7);
    --rim: #16202a;
    --glow: rgb(56 189 248 / 40%);
  }
  .st-folder[data-open="true"] { transform: translateX(-50%) perspective(var(--st-perspective)) translateY(-14px) scale(var(--scale)); box-shadow: 0 18px 30px var(--glow); }
  .st-folder-paper, .st-folder-insert {
    position: absolute;
    top: 7px;
    left: 7%;
    width: 86%;
    height: 70px;
    border-radius: 9px;
    transition: transform var(--st-duration) var(--st-ease), opacity var(--st-duration) ease;
  }
  .st-folder-paper { top: 11px; background-color: rgb(255 255 255 / 90%); opacity: .55; transform: scale(.94); }
  .st-folder-insert { background-image: var(--sheet); border: 1px solid rgb(255 255 255 / 50%); }
  .st-folder-cover {
    position: absolute;
    inset: 38px 0 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 11px 9px;
    border-top: 1px solid rgb(255 255 255 / 25%);
    border-radius: 11px 13px 14px 14px;
    background-color: var(--rim);
    background-image: var(--cover);
    color: var(--card-ink);
    transform-origin: bottom center;
    transition: transform var(--st-duration) var(--st-ease);
  }
  .st-folder-cover::before {
    position: absolute;
    inset: -9px auto auto 0;
    width: 50%;
    height: 12px;
    border-radius: 8px 10px 0 0;
    background: inherit;
    content: '';
  }
  .st-folder[data-open="true"] .st-folder-paper { opacity: 1; transform: translateY(calc(-1px * var(--lift) - 4px)) rotateZ(-3deg) scale(1.02); }
  .st-folder[data-open="true"] .st-folder-insert { transform: translateY(calc(-1px * var(--lift))) rotateZ(2.5deg) scale(1.04); }
  .st-folder[data-open="true"] .st-folder-cover { transform: perspective(500px) rotateX(calc(var(--tilt) * 1deg)) translateY(3px); }
  .st-folder .st-serial { font-size: 22px; line-height: 1; }
  .st-folder-caption strong { display: block; margin-bottom: 4px; font-size: 10px; line-height: 1.25; }
  .st-folder-caption small { display: block; color: var(--detail-ink); font-size: 9px; line-height: 1.3; }

  .st-bookmark {
    --mark: #38bdf8;
    --cover: #070d1f;
    --cover-top: #0c1938;
    --glow: rgb(56 189 248 / 46%);
    top: 68px;
    height: 180px;
    padding: 8px;
    border-radius: 13px 13px 18px 13px;
    background: var(--cover) linear-gradient(var(--cover-top), var(--cover));
    color: #fff;
    box-shadow: 0 10px 22px rgb(0 0 0 / 25%);
    transform: translateX(-50%) perspective(var(--st-perspective)) translateY(6px) scale(.94);
    opacity: .92;
  }
  .st-bookmark.st-color-1 { --mark: #fb7185; --cover: #160805; --cover-top: #2b1109; --glow: rgb(251 113 133 / 46%); }
  .st-bookmark.st-color-2 { --mark: #c084fc; --cover: #0e0617; --cover-top: #1f0d2e; --glow: rgb(192 132 252 / 46%); }
  .st-bookmark[data-active="true"] {
    transform: translateX(-50%) perspective(var(--st-perspective)) translateY(calc(-1px * var(--lift))) scale(1.06) rotateX(calc(1deg * var(--rotate))) rotateY(-4deg);
    box-shadow: 0 18px 32px var(--glow), 0 0 0 1.5px var(--mark);
    opacity: 1;
  }
  .st-bookmark-tab {
    position: absolute;
    top: -12px;
    right: 0;
    max-width: 100%;
    padding: 2px 5px 3px;
    border-radius: 7px 9px 0 0;
    background-color: #1e293b;
    color: #f8fafc;
    font-size: 7.5px;
    font-weight: 700;
    white-space: nowrap;
  }
  .st-bookmark[data-active="true"] .st-bookmark-tab { background-color: var(--mark); color: #020617; }
  .st-bookmark-photo {
    position: absolute;
    inset: 9px 8px auto;
    height: 90px;
    border: 1px solid rgb(255 255 255 / 15%);
    border-radius: 9px;
    transition: transform var(--st-duration) var(--st-ease);
  }
  .st-bookmark-image { position: absolute; inset: 0; overflow: clip; border-radius: inherit; }
  .st-bookmark-photo img { transition: transform var(--st-duration) var(--st-ease); }
  .st-bookmark[data-active="true"] .st-bookmark-photo { border-color: var(--mark); transform: translateY(-4px) scale(1.05); }
  .st-bookmark[data-active="true"] img { transform: scale(var(--wave)); }
  .st-bookmark-caption {
    position: absolute;
    inset: auto 0 0;
    padding: 12px 5px 4px;
    background-image: linear-gradient(transparent, rgb(2 6 23 / 90%));
    color: #fff;
    font-size: 8px;
    font-weight: 650;
    line-height: 1.2;
  }
  .st-bookmark-headline { position: absolute; inset: auto 7px 15px 9px; font-size: 15px; line-height: 1.2; }
  .st-bookmark-indicator { position: absolute; inset: auto auto 8px 9px; width: 12px; height: 3px; border-radius: 99px; background: var(--mark); }

  .st-viewport:has(.st-arc-caption) .st-deck { bottom: 65px; contain: paint; }
  .st-arc {
    --angle: calc(var(--d) * var(--spacing) * 1deg);
    --r: min(calc(var(--radius) * 1px), calc(100cqw * var(--radius) / 475));
    --s: .86;
    --rise: 4px;
    top: 62px;
    width: 62px;
    height: 90px;
    padding: 6px;
    border: 1.5px solid rgb(255 255 255 / 82%);
    border-radius: 10px;
    box-shadow: 0 7px 14px rgb(120 90 60 / 17%);
    opacity: .85;
    transform: translateX(-50%) translate3d(calc(sin(var(--angle)) * var(--r)), calc((1 - cos(var(--angle))) * var(--radius) * .6px + var(--rise)), 0) rotateZ(var(--angle)) scale(var(--s));
  }
  ${ARC_MATERIALS}
  .st-arc[data-distance="1"] { --s: .96; }
  .st-arc:not([data-distance="0"],[data-distance="1"],[data-distance="2"]) { opacity: .32; }
  .st-arc[data-active="true"] { --s: var(--scale); --rise: -12px; opacity: 1; box-shadow: 0 16px 25px rgb(120 90 60 / 32%); }
  .st-arc .st-print-no { position: absolute; inset: auto auto 6px 6px; font-size: 9px; }
  .st-arc:not([data-active="true"]) .st-print-no { visibility: hidden; }
  .st-arc-caption {
    position: absolute;
    inset: auto 12px 7px;
    display: grid;
    grid-template-columns: 30px minmax(0, 248px) 30px;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 55px;
    cursor: default;
  }
  .st-arc-caption p { display: grid; gap: 4px; text-align: center; }
  .st-arc-caption strong { font-size: 15px; line-height: 1.2; }
  .st-arc-caption p span { color: #475569; font-size: 10px; line-height: 1.3; }
  .st-studio .st-arrow {
    width: 29px;
    height: 29px;
    padding: 0;
    border: 1px solid #cbd5e1;
    border-radius: 50%;
    background-color: #f1f5f9;
    color: #0f172a;
    font-size: 19px;
    line-height: 1;
  }
  .st-studio .st-arrow:hover { background-color: #dbeafe; }

  .st-slider {
    --angle: calc(var(--d) * 45deg);
    --r: min(calc(var(--radius) * 1px), calc(100cqw * var(--radius) / 425));
    --s: .88;
    top: 96px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    width: 116px;
    height: 104px;
    padding: 9px;
    border: 1px solid rgb(255 255 255 / 25%);
    border-radius: 10px;
    color: #fff;
    background-color: #141417;
    box-shadow: 0 7px 16px rgb(0 0 0 / 25%);
    opacity: .92;
    transform: translateX(-50%) perspective(var(--st-perspective)) translate3d(calc(sin(var(--angle)) * var(--r)), calc((1 - cos(var(--angle))) * var(--tilt) * 2.5px + 10px), 0) rotateY(calc(sin(var(--angle)) * var(--turn) * -1deg)) rotateX(calc(var(--tilt) * 1deg)) scale(var(--s));
  }
  .st-slider[data-skin="light"] { background-color: #fff; color: #0f172a; }
  .st-slider[data-skin="copper"] { background-color: #763719; }
  .st-slider[data-skin="copper"][data-active="true"] { background-image: linear-gradient(145deg, #884927, #562718); }
  .st-slider:not([data-active="true"]) { background-image: linear-gradient(90deg, transparent, rgb(255 255 255 / 12%)); }
  .st-slider:not([data-active="true"]) > * { visibility: hidden; }
  .st-slider[data-back="true"] { --s: .62; opacity: .48; filter: blur(1.2px) brightness(.7); }
  .st-slider[data-active="true"] { --s: 1.15; opacity: 1; box-shadow: 0 20px 34px rgb(0 0 0 / 40%); }
  .st-ledger-title { font-size: 10.5px; line-height: 1.2; }
  .st-ledger-subtitle { font-size: 9px; line-height: 1.25; }
  .st-ledger-credit { color: #fed7aa; font-size: 8.5px; font-weight: 750; }
  .st-slider[data-skin="light"] .st-ledger-credit { color: #1d4ed8; }

  .st-beam {
    position: absolute;
    inset: 8px calc(50% - 124px) 0;
    background: radial-gradient(ellipse at 50% 8%, color-mix(in srgb, var(--st-beam) 36%, transparent), rgb(99 102 241 / 14%) 47%, transparent 73%);
    transform: translateX(calc((var(--focus) - 2) * 14px));
    transition: transform var(--st-duration) var(--st-ease);
    pointer-events: none;
  }
  .st-spotlight {
    --step: min(calc(var(--spacing) * 1px), calc(100cqw * var(--spacing) / 420));
    --s: calc(var(--side) * .82);
    --lift: 6px;
    top: 71px;
    width: 104px;
    height: 142px;
    overflow: clip;
    border: 2px solid rgb(255 255 255 / 70%);
    border-radius: 12px;
    box-shadow: 0 8px 18px rgb(15 23 42 / 20%);
    opacity: .25;
    transform: translateX(-50%) translate3d(calc(var(--d) * var(--step)), var(--lift), 0) scale(var(--s));
  }
  .st-spotlight img { filter: brightness(.72); }
  .st-spotlight[data-distance="2"] { opacity: .55; }
  .st-spotlight[data-distance="1"] { --s: var(--side); opacity: 1; }
  .st-spotlight[data-active="true"] { --s: var(--scale); --lift: -8px; opacity: 1; box-shadow: 0 20px 31px rgb(15 23 42 / 36%); }
  .st-spotlight[data-active="true"] img { filter: brightness(1.08); }
  .st-spot-caption {
    position: absolute;
    inset: auto 0 0;
    display: grid;
    gap: 4px;
    padding: 19px 5px 8px;
    background-image: linear-gradient(transparent, #020617 72%);
    color: #fff;
    text-align: center;
  }
  .st-spot-caption strong { font-size: 9.5px; }
  .st-spot-caption span { color: #e2e8f0; font-size: 8px; line-height: 1.25; }
  .st-spotlight:not([data-active="true"]) .st-spot-caption { visibility: hidden; }

  .st-ring {
    --r: min(calc(var(--radius) * 1px), calc(100cqw * var(--radius) / 430));
    --drift: min(24px, calc(100cqw * 24 / 430));
    --s: .98;
    --rise: 0px;
    --twist: calc(cos(var(--ring-angle)) * 28deg - var(--roll) * 1deg);
    --turn: calc(sin(var(--ring-angle)) * 32deg);
    top: 102px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    width: 48px;
    height: 66px;
    padding: 4px;
    border: 1px solid rgb(15 23 42 / 17%);
    border-radius: 7px;
    background-color: #fff;
    box-shadow: -4px 8px 15px rgb(15 23 42 / 14%);
    transform: translateX(-50%) perspective(var(--st-perspective)) translate3d(calc(cos(var(--ring-angle)) * var(--r) - sin(var(--ring-angle)) * var(--drift)), calc(sin(var(--ring-angle)) * 48px + cos(var(--ring-angle)) * var(--roll) * 1px + var(--rise)), 0) rotateZ(var(--twist)) rotateY(var(--turn)) scale(var(--s));
  }
  .st-ring[data-back="true"] { --s: .68; opacity: .7; }
  .st-ring[data-open="true"] { --s: var(--zoom); --rise: -32px; --twist: 0deg; --turn: 0deg; opacity: 1; border-color: var(--st-accent); box-shadow: 0 20px 32px rgb(37 99 235 / 35%); }
  .st-ring-swatch { display: block; width: 100%; height: 44px; border-radius: 4px; }
  ${RING_MATERIALS}
  .st-print-no { color: var(--st-enamel-ink); font-size: 8px; line-height: 1; font-weight: 750; }
  .st-ring:not([data-active="true"]) .st-print-no { visibility: hidden; }

  .st-floorbar { min-height: 44px; margin-top: auto; padding: 6px 12px 12px; }
  .st-presets { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .st-studio .st-preset {
    min-height: 25px;
    padding: 3px 9px;
    border: 1px solid rgb(148 163 184 / 35%);
    border-radius: 999px;
    background-color: #182239;
    color: #f8fafc;
    font-size: 9.5px;
    font-weight: 750;
    line-height: 1.2;
    text-transform: uppercase;
    transition: background-color var(--st-duration) ease, transform var(--st-duration) var(--st-ease);
  }
  .st-studio .st-preset:hover { background-color: #344467; }
  .st-studio .st-preset[aria-pressed="true"] { background-color: var(--st-accent); border-color: #60a5fa; color: var(--st-accent-ink); transform: translateY(-1px); }

  .st-dials {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 14px 12px 12px;
    border-left: 1px solid var(--st-line);
    background-color: var(--st-dial-panel);
    color: var(--st-ink);
  }
  .st-dials h3 { padding-bottom: 9px; margin-bottom: 14px; border-bottom: 1px solid var(--st-line); color: var(--st-muted); font-size: 11px; font-weight: 740; }
  .st-dial-list { display: grid; gap: 10px; margin-bottom: 16px; }
  .st-dial { display: grid; min-width: 0; }
  .st-dial-line { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; }
  .st-reading { font-variant-numeric: tabular-nums; }
  .st-dial input { display: block; width: 100%; height: 22px; margin: 0; accent-color: var(--st-accent); cursor: pointer; }
  .st-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin-top: auto; border-top: 1px solid var(--st-line); padding-top: 10px; }
  .st-studio .st-action {
    min-height: 32px;
    padding: 3px 2px;
    border: 1px solid var(--st-line);
    border-radius: 6px;
    background-color: color-mix(in srgb, var(--st-ink) 7%, var(--st-dial-panel));
    color: var(--st-ink);
    font-size: 9.5px;
    font-weight: 720;
    white-space: nowrap;
    transition: background-color var(--st-duration) ease;
  }
  .st-studio .st-action:hover { background-color: var(--st-accent); color: var(--st-accent-ink); }

  .st-dialog { width: min(680px, calc(100vw - 24px)); max-height: min(85vh, 760px); margin: auto; padding: 0; color: var(--st-ink); background-color: var(--st-panel); border: 1px solid var(--st-line); border-radius: var(--st-radius); box-shadow: 0 25px 90px #0006; }
  .st-dialog[open] { display: flex; flex-direction: column; }
  .st-dialog::backdrop { background-color: rgb(2 6 23 / 78%); }
  .st-dialog-head, .st-source-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 9px; padding: 12px 18px; }
  .st-dialog-head h2 { font-size: 15px; }
  .st-dialog .st-action { padding-inline: 10px; font-size: 12px; }
  .st-dialog pre { min-height: 3em; overflow: auto; margin: 0; padding: 16px 18px; background-color: var(--st-bg); color: var(--st-ink); font: 12px/1.55 var(--st-font-mono); tab-size: 2; }
  .st-source-foot { font-size: 12px; color: var(--st-muted); }
  .st-toast { position: fixed; inset: auto 14px 14px auto; z-index: 5; background-color: var(--st-panel); color: var(--st-ink); border: 1px solid var(--st-line); border-radius: 7px; padding: 8px 13px; box-shadow: 0 5px 20px #0003; pointer-events: none; }
  .st-toast:empty { visibility: hidden; padding: 0; }
  .st-studio[data-low-gpu="true"] :is(.st-card, .st-cell), html[data-low-gpu="true"] .st-studio :is(.st-card, .st-cell) { box-shadow: none; }
  .st-studio[data-low-gpu="true"] .st-slider[data-back="true"] { filter: brightness(.7); }
  .st-studio[data-reduced-motion="true"] *, html[data-reduced-motion="true"] .st-studio * { animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) { .st-studio *, .st-studio *::before, .st-studio *::after { animation: none; transition: none; scroll-behavior: auto; } }

  @media (max-width: 1099px) {
    .st-gallery { grid-template-columns: minmax(0, 1fr); }
    .st-gallery[data-layout="compact"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 640px) {
    .st-studio { padding-top: 14px; }
    .st-studio .top-bar { align-items: flex-start; padding-block: 15px; }
    .st-source-trigger { min-height: 40px; }
    .st-gallery[data-layout="compact"] { grid-template-columns: minmax(0, 1fr); }
  }
  @container st-cell (max-width: 485px) {
    .st-cell-grid { grid-template-columns: minmax(0, 1fr); }
    .st-viewport { height: 260px; }
    .st-floorbar { padding-inline: 10px; }
    .st-studio .st-preset { min-height: 32px; }
    .st-dials { border-left: none; border-top: 1px solid var(--st-line); padding-inline: 14px; }
    .st-dials h3 { margin-bottom: 10px; }
    .st-dial-list { gap: 6px; margin-bottom: 8px; }
    .st-dial-line { font-size: 12px; }
    .st-dial input { height: 26px; }
    .st-actions .st-action { min-height: 38px; font-size: 11px; }
  }
}
`;
