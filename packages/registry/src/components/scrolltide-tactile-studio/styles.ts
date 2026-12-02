import { SCROLLTIDE_THEME_CSS } from './scrolltide-theme.js';

export const SCROLLTIDE_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
${SCROLLTIDE_THEME_CSS}
@layer reset {
  body:has(.st-studio) { margin: 0; background-color: var(--st-bg); }
  .st-studio, .st-studio *, .st-studio *::before, .st-studio *::after { box-sizing: border-box; }
  .st-studio :where(h1,h2,h3,p,pre,figure) { margin: 0; }
  .st-studio :where(button,input,dialog) { font: inherit; }
  .st-studio button { color: inherit; cursor: pointer; }
}
@layer base-layout {
  .st-studio { width: min(100%, 1536px); min-height: 100vh; margin-inline: auto; padding: 18px clamp(12px,2.5vw,42px) 28px; color: var(--st-ink); font: 14px/1.45 var(--st-font-sans); }
  .st-studio :focus-visible { outline: 3px solid var(--st-accent); outline-offset: 3px; }
  .st-topbar, .st-identity, .st-tools, .st-group, .st-actions, .st-presets, .st-sample-nav, .st-source-foot, .st-dialog-head { display: flex; align-items: center; }
  .st-topbar { justify-content: space-between; flex-wrap: wrap; gap: 12px 24px; padding: 6px 0 17px; border-bottom: 1px solid var(--st-line); }
  .st-identity { gap: 12px; min-width: 0; }
  .st-mark { width: 42px; height: 46px; flex: none; color: var(--st-accent); }
  .st-identity h1 { font-size: clamp(24px,2.05vw,33px); letter-spacing: -.06em; line-height: 1.15; }
  .st-identity p { color: var(--st-muted); margin-top: 4px; font-size: 12px; }
  .st-tools { gap: 10px; flex-wrap: wrap; }
  .st-group { gap: 3px; padding: 3px; border: 1px solid var(--st-line); background-color: var(--st-panel); border-radius: 9px; }
  .st-studio .st-tool { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 9px; min-height: 31px; border: 0; border-radius: 5px; background: transparent; color: var(--st-muted); font-size: 12px; font-weight: 650; }
  .st-studio .st-tool[aria-pressed="true"] { background-color: var(--st-accent); color: var(--st-accent-ink); }
  .st-tools .st-palette { width: 28px; padding: 0; }
  .st-palette > span { width: 16px; height: 16px; border-radius: 50%; background-color: var(--chip); border: 1px solid #0005; display: grid; place-items: center; }
  .st-palette[aria-pressed="true"] > span::after { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #182430; }
  .st-studio .st-tool.st-palette[aria-pressed="true"] { background: transparent; }
  .st-studio .st-source-trigger, .st-studio .st-theme { min-height: 39px; border: 1px solid var(--st-line); border-radius: 8px; color: var(--st-ink); }
  .st-studio .st-source-trigger { border-color: var(--st-accent); background: var(--st-accent); color: var(--st-accent-ink); padding-inline: 13px; }
  .st-icon { width: 16px; height: 16px; display: block; flex: none; }
  .st-gallery { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: var(--st-gap); margin: var(--st-gap) auto 0; align-items: stretch; }
  .st-gallery[data-layout="focus"] { grid-template-columns: minmax(0,1fr); max-width: 1050px; }
  .st-gallery[data-layout="compact"] { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; }
  .st-cell { min-width: 0; container: st-cell / inline-size; border: 1px solid var(--st-line); border-radius: var(--st-radius); background-color: var(--st-panel); }
  .st-cell-grid { height: 100%; display: grid; grid-template-columns: minmax(0,1fr) clamp(155px,27cqw,193px); }
  .st-display { position: relative; min-width: 0; display: flex; flex-direction: column; color: var(--st-enamel-ink); border-radius: calc(var(--st-radius) - 1px) 0 0 calc(var(--st-radius) - 1px); }
  .st-cell.light .st-display { background-color: var(--st-porcelain); background-image: linear-gradient(125deg,#fff4,transparent 42%,#99b1c52a); }
  .st-cell.white .st-display { background-color: var(--st-paper); background-image: linear-gradient(150deg,#fff9,transparent 50%,#b7b19e26); }
  .st-cell.copper .st-display { background-color: var(--st-copper); color: var(--st-copper-ink); background-image: repeating-linear-gradient(174deg,transparent 0 4px,#fff1 4.4px,transparent 5px),linear-gradient(125deg,#49241455,transparent 46%,#4523185e); }
  .st-head { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; padding: 15px 16px 0; }
  .st-num, .st-reading, .st-preset, .st-serial, .st-print-no { font-family: var(--st-font-mono); font-variant-numeric: tabular-nums; }
  .st-num { display: inline-grid; place-items: center; min-width: 26px; height: 23px; border: 1px solid currentColor; border-radius: 3px; font-size: 11px; font-weight: 650; }
  .st-head h2 { font-size: clamp(16px,3.1cqw,22px); letter-spacing: -.045em; line-height: 1.18; }
  .st-cue { width: 100%; padding-left: 34px; font-size: 11px; }
  .st-viewport { position: relative; flex: 1; min-width: 0; min-height: 193px; margin-inline: 8px; container-type: inline-size; contain: layout paint; isolation: isolate; touch-action: pan-y; }
  .st-viewport[data-carousel="true"] { cursor: grab; }
  .st-viewport[data-dragging="true"] { cursor: grabbing; }
  .st-deck { position: absolute; inset: 0; --px: clamp(.44px,.235cqw,1px); }
  .st-floor { position: absolute; inset: auto 6% 9%; height: 1px; background: linear-gradient(90deg,transparent,currentColor 20% 80%,transparent); opacity: .13; pointer-events: none; }
  .st-card {
    position: absolute; left: 50%; top: 52%; margin: 0; padding: 0; border: 0; border-radius: 8px; user-select: none; -webkit-user-select: none;
    text-align: left; color: var(--st-enamel-ink); background-color: transparent;
    transition: transform var(--st-duration) var(--st-ease), box-shadow var(--st-duration) var(--st-ease), filter var(--st-duration) var(--st-ease);
  }
  .st-viewport .st-card:focus-visible { outline-color: #164f9b; }
  .st-card > span, .st-card svg { pointer-events: none; }
  .st-card svg { display: block; }
  .st-viewport[data-dragging="true"] .st-card { transition: none; }
  .st-floorbar { min-width: 0; min-height: 44px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin: 0 14px; padding: 8px 0 10px; }
  .st-presets { flex-wrap: wrap; gap: 4px; }
  .st-studio .st-preset, .st-studio .st-arrow { border: 1px solid #738090; border-radius: 20px; min-height: 24px; color: #1c2934; background-color: #f4f5f1; }
  .st-studio .st-preset { padding: 3px 8px; font-size: 10px; font-weight: 650; }
  .st-studio .st-preset[aria-pressed="true"] { background-color: #253445; border-color: #253445; color: #fff; }
  .st-sample-nav { gap: 4px; }
  .st-studio .st-arrow { display: grid; place-items: center; width: 27px; padding: 0; }
  .st-arrow .st-icon { width: 13px; height: 13px; }
  .st-dials { display: flex; justify-content: center; flex-direction: column; gap: 10px; min-width: 0; padding: 15px 13px; color: var(--st-ink); border-left: 1px solid var(--st-line); }
  .st-dials h3 { display: flex; align-items: center; gap: 6px; color: var(--st-muted); font-size: 12px; font-weight: 650; }
  .st-dials h3 .st-icon { width: 14px; height: 14px; }
  .st-dial-list { display: grid; gap: 8px; }
  .st-dial { display: grid; gap: 3px; min-width: 0; font-size: 11.5px; }
  .st-dial-line { display: flex; align-items: baseline; justify-content: space-between; gap: 3px; flex-wrap: wrap; }
  .st-reading { color: var(--st-accent); font-size: 11px; }
  .st-dial input { display: block; width: 100%; height: 18px; margin: 0; accent-color: var(--st-accent); cursor: pointer; }
  .st-actions { flex-wrap: wrap; gap: 4px; border-top: 1px solid var(--st-line); padding-top: 9px; }
  .st-studio .st-action { display: inline-flex; justify-content: center; align-items: center; gap: 4px; min-height: 27px; padding: 3px 7px; border: 1px solid var(--st-line); border-radius: 5px; background: var(--st-panel); color: var(--st-ink); font: 11px/1.25 var(--st-font-sans); }
  .st-studio .st-action.st-copy { color: var(--st-accent); }
  .st-studio .st-action:hover, .st-studio .st-tool:hover { outline: 1px solid currentColor; }
  .st-actions .st-icon { width: 12px; height: 12px; }

  .st-folder, .st-bookmark { left: calc(17% + var(--i) * 33%); width: min(28cqw,130px); height: min(33cqw,142px); }
  .st-folder { --cover: #271d49; --card-ink: #fffaff; --sheet: #a47bff; --shine: #513c95; --rim: #534173; background: var(--rim); border: 1px solid #18233d35; box-shadow: 0 7px 12px #202b4426; transform: translate(-50%,-45%) perspective(var(--st-perspective)) scale(.95); }
  .st-folder.st-color-1 { --cover: #fff5f3; --card-ink: #40232c; --sheet: #ff929b; --shine: #d35962; --rim: #b87574; }
  .st-folder.st-color-2 { --cover: #152c39; --card-ink: #f3fcff; --sheet: #85e2ea; --shine: #418992; --rim: #577c8a; }
  .st-folder[data-open="true"] { transform: translate(-50%,-48%) perspective(var(--st-perspective)) translateY(-7px) scale(var(--scale)); box-shadow: 0 14px 19px #21214038; }
  .st-folder-paper, .st-folder-insert, .st-folder-cover {
    position: absolute; inset: 4px 4px 3px; display: block; border-radius: 6px; transition: transform var(--st-duration) var(--st-ease);
  }
  .st-folder-paper { background: repeating-linear-gradient(#faf8f1 0 3px,#d7d2c6 3px 3.6px); border: 1px solid #c4c2c1; }
  .st-folder-insert { background-color: var(--sheet); background-image: repeating-linear-gradient(113deg,transparent 0 8px,#fffa 8.3px,transparent 9px),linear-gradient(140deg,var(--sheet),var(--shine)); }
  .st-folder-cover { inset: 14px -1px -1px; transform-origin: bottom center; padding: clamp(5px,2cqw,10px); display: flex; flex-direction: column; justify-content: space-between; color: var(--card-ink); background-color: var(--cover); border: 1px solid #ffffff36; border-radius: 3px 8px 9px 9px; }
  .st-folder-cover::before { position: absolute; content: ""; left: -1px; top: -6px; width: 46%; height: 7px; border-radius: 6px 6px 0 0; background: var(--cover); }
  .st-folder[data-open="true"] .st-folder-paper { transform: translateY(calc(-1px * var(--lift) - 4px)) rotateZ(-3deg); }
  .st-folder[data-open="true"] .st-folder-insert { transform: translateY(calc(-1px * var(--lift))) rotateZ(3deg); }
  .st-folder[data-open="true"] .st-folder-cover { transform: perspective(500px) rotateX(calc(1deg * var(--tilt))); }
  .st-folder .st-serial { font-size: clamp(15px,5cqw,25px); font-weight: 650; letter-spacing: -.08em; line-height: 1; }
  .st-folder-caption { display: grid; gap: 1px; }
  .st-folder-caption strong { font-size: clamp(10px,3cqw,14px); line-height: 1.1; }
  .st-folder-caption small { font: 9px/1.3 var(--st-font-mono); }
  .st-bookmark { --mark: #93daff; --cover: #142447; background-color: var(--cover); color: #fff; border: 1px solid #132239; border-radius: 7px 7px 11px 7px; padding: 5px; box-shadow: 0 9px 15px #1821363b; transform: translate(-50%,-44%) perspective(var(--st-perspective)) scale(.94); display: flex; flex-direction: column; justify-content: space-between; }
  .st-bookmark.st-color-1 { --mark: #ffb7a2; --cover: #502629; }
  .st-bookmark.st-color-2 { --mark: #e5baff; --cover: #382245; }
  .st-bookmark[data-active="true"] { transform: translate(-50%,-44%) perspective(var(--st-perspective)) translateY(calc(-1px * var(--lift))) rotateX(calc(1deg * var(--rotate))) rotateY(-5deg) scale(1.06); box-shadow: 0 16px 20px #1f294e44,0 0 0 1px var(--mark); }
  .st-bookmark-tab { position: absolute; top: -11px; left: 2px; padding: 1px 5px; height: 13px; border-radius: 4px 4px 0 0; font: 8px/11px var(--st-font-mono); color: #162032; background-color: var(--mark); }
  .st-bookmark-photo { position: relative; display: block; height: 70%; border: 1px solid #fff4; border-radius: 4px; overflow: hidden; }
  .st-bookmark-photo svg { width: 100%; height: 100%; transition: transform var(--st-duration) var(--st-ease); }
  .st-bookmark[data-active="true"] .st-bookmark-photo svg { transform: scale(var(--wave)); }
  .st-bookmark strong { font-size: clamp(13px,4.5cqw,22px); letter-spacing: -.07em; line-height: 1.1; }
  .st-bookmark::after { position: absolute; content: ""; right: 9px; bottom: 9px; width: 4px; height: 4px; border-radius: 50%; background: var(--mark); }
  .st-arc { --angle: calc(var(--d) * var(--spacing) * 1deg); --r: calc(var(--radius) * var(--px)); --s: .9;
    top: 43%; width: min(18cqw,79px); height: min(24cqw,98px); padding: 5px; border-radius: 6px; background-color: #d5b593; border: 1px solid #866543; box-shadow: 1px 5px 10px #7857383d;
    transform: translate(-50%,-50%) perspective(var(--st-perspective)) translate3d(calc(sin(var(--angle)) * var(--r)),calc((1 - cos(var(--angle))) * var(--r) * .55),0) rotateZ(var(--angle)) rotateY(calc(var(--d) * -4deg)) scale(var(--s)); }
  .st-arc[data-active="true"] { --s: var(--scale); box-shadow: 0 10px 17px #6b483d4c; }
  .st-ceramic { display: block; width: 100%; height: 100%; border-radius: 3px; overflow: hidden; }
  .st-ceramic svg, .st-gallery-print svg { width: 100%; height: 100%; }
  .st-display:has(.st-arc-caption) .st-viewport { min-height: 192px; }
  .st-arc-caption { display: grid; justify-items: center; font-size: 10px; color: var(--st-enamel-ink); }
  .st-arc-caption strong { font: 700 16px/1.15 Georgia,serif; color: var(--st-enamel-ink); background-color: var(--st-paper); border-radius: 3px; padding: 0 4px; }
  .st-slider { --angle: calc(var(--d) * 45deg); --s: .85; --x: calc(sin(var(--angle)) * var(--radius) * var(--px)); --y: calc((1 - cos(var(--angle))) * var(--tilt) * 2px);
    top: 57%; width: min(30cqw,137px); height: min(22cqw,94px); padding: 8px; display: flex; flex-direction: column; justify-content: space-between;
    border: 1px solid #ffffff63; color: #fff3e4; background-color: #352e30; border-radius: 6px; box-shadow: 0 7px 12px #4a261c50;
    transform: translate(-50%,-50%) perspective(var(--st-perspective)) translate3d(var(--x),var(--y),0) rotateY(calc(sin(var(--angle)) * var(--turn) * -1deg)) rotateX(calc(var(--tilt) * 1deg)) scale(var(--s)); }
  .st-slider.st-color-1, .st-slider.st-color-5 { background-color: #f3e2c9; color: #42291d; }
  .st-slider.st-color-3, .st-slider.st-color-6 { background-color: #4b281e; color: #fff2d9; border-color: #debca1; }
  .st-slider[data-back="true"] { --s: .66; }
  .st-slider[data-active="true"] { --s: 1.13; box-shadow: 0 12px 20px #40201866; }
  .st-ledger { width: 34%; height: 14px; }
  .st-ledger-title { font-size: clamp(10px,3.3cqw,16px); letter-spacing: -.04em; line-height: 1.1; }
  .st-ledger-subtitle { font-size: 9px; line-height: 1.15; }
  .st-ledger-credit { font: 9px/1.1 var(--st-font-mono); }
  .st-slider:not([data-active="true"]) .st-ledger { width: 100%; height: 80%; margin: auto; }
  .st-slider:not([data-active="true"]) :is(.st-ledger-title,.st-ledger-subtitle,.st-ledger-credit) { display: none; }
  .st-beam { pointer-events: none; position: absolute; height: 100%; width: 41%; left: 30%; top: 0; background: linear-gradient(174deg,#c5fbff11,var(--st-beam) 53%,#fff0); clip-path: polygon(67% 0,75% 0,98% 100%,0 100%); transform: translateX(calc((var(--focus) - 2) * 12px)); transition: transform var(--st-duration) var(--st-ease); }
  .st-spotlight { --s: var(--side); top: 51%; width: min(23cqw,92px); height: min(32cqw,125px); border: 3px solid #f9f4ec; border-radius: 4px; box-shadow: 0 7px 12px #1b304239;
    transform: translate(-50%,-50%) perspective(var(--st-perspective)) translate3d(calc(var(--d) * var(--spacing) * var(--px)),4px,0) rotateY(calc(var(--d) * -8deg)) scale(var(--s)); }
  .st-spotlight[data-active="true"] { --s: var(--scale); box-shadow: 0 11px 18px #20334450; }
  .st-portrait { display: block; width: 100%; height: 100%; background-color: #26424c; border-radius: 1px; }
  .st-portrait svg { width: 100%; height: 100%; }
  .st-plate-label { position: absolute; inset: auto 0 0; display: block; padding: 3px 2px; background-color: #132b33; color: #f9f4e8; font: 8px/1.2 var(--st-font-mono); text-align: center; }
  .st-spotlight:not([data-active="true"]) .st-plate-label { display: none; }
  .st-ring { --angle: calc(90deg - var(--d) * 20deg); --r: calc(var(--radius) * var(--px)); --s: .91; --twist: calc(cos(var(--angle)) * 27deg - var(--roll) * 1deg);
    width: min(13cqw,54px); height: min(18cqw,74px); padding: 3px 3px 12px; border-radius: 3px; background-color: #fffaf0; color: #283541; border: 1px solid #bdb7af; box-shadow: -3px 5px 9px #2b334132;
    transform: translate(-50%,-50%) perspective(var(--st-perspective)) translate3d(calc((cos(var(--angle)) * var(--r)) - sin(var(--angle)) * 16px),calc(sin(var(--angle)) * 41px + cos(var(--angle)) * var(--roll) * 1px),0) rotateZ(var(--twist)) rotateY(calc(sin(var(--angle)) * 26deg)) scale(var(--s)); }
  .st-ring[data-back="true"] { --s: .72; }
  .st-ring[data-open="true"] { transform: translate(-50%,-65%) perspective(var(--st-perspective)) translateZ(20px) scale(var(--zoom)); box-shadow: 0 9px 18px #22314555; }
  .st-gallery-print { display: block; width: 100%; height: 100%; }
  .st-print-no { display: block; font-size: 8px; line-height: 9px; text-align: right; }
  .st-ring:not([data-active="true"]) .st-print-no { visibility: hidden; }

  .st-dialog { width: min(780px,calc(100vw - 24px)); max-height: min(82vh,760px); margin: auto; padding: 0; color: var(--st-ink); background-color: var(--st-panel); border: 1px solid var(--st-line); border-radius: var(--st-radius); box-shadow: 0 25px 90px #0006; }
  .st-dialog[open] { display: flex; flex-direction: column; }
  .st-dialog::backdrop { background-color: #101722bc; }
  .st-dialog-head, .st-source-foot { justify-content: space-between; flex-wrap: wrap; gap: 9px; padding: 12px 18px; }
  .st-dialog-head h2 { font-size: 18px; }
  .st-dialog pre { min-height: 3em; overflow: auto; margin: 0; padding: 16px 18px; background-color: var(--st-bg); color: var(--st-ink); font: 12px/1.7 var(--st-font-mono); tab-size: 2; }
  .st-source-foot { font-size: 12px; color: var(--st-muted); }
  .st-toast { position: fixed; inset: auto 14px 14px auto; z-index: 5; background-color: var(--st-panel); color: var(--st-ink); border: 1px solid var(--st-line); border-radius: 7px; padding: 8px 13px; box-shadow: 0 5px 20px #0003; pointer-events: none; }
  .st-toast:empty { visibility: hidden; padding: 0; }
  .st-studio[data-low-gpu="true"] .st-card, html[data-low-gpu="true"] .st-studio .st-card { box-shadow: none; }
  .st-studio[data-reduced-motion="true"] *, html[data-reduced-motion="true"] .st-studio * { animation: none; transition: none; }
  @media (prefers-reduced-motion: reduce) { .st-studio *, .st-studio *::before, .st-studio *::after { animation: none; transition: none; scroll-behavior: auto; } }
  .st-gallery[data-layout="focus"] .st-viewport { min-height: 233px; }
  .st-gallery[data-layout="compact"] .st-viewport { min-height: 154px; }
  @media (max-width: 1050px) {
    .st-gallery { grid-template-columns: minmax(0,1fr); }
    .st-gallery[data-layout="compact"] { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media (max-width: 650px) {
    .st-topbar { gap: 12px; }
    .st-tools { gap: 6px; }
    .st-studio .st-tool { padding-inline: 7px; }
    .st-gallery[data-layout="compact"] { grid-template-columns: minmax(0,1fr); }
  }
  @container st-cell (max-width: 485px) {
    .st-cell-grid { grid-template-columns: minmax(0,1fr); }
    .st-display { border-radius: calc(var(--st-radius) - 1px) calc(var(--st-radius) - 1px) 0 0; }
    .st-dials { border-left: none; border-top: 1px solid var(--st-line); padding: 11px 13px; gap: 7px; }
    .st-dial-list { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; }
    .st-dial-line { flex-direction: column; gap: 1px; }
    .st-actions { padding-top: 6px; }
    .st-actions .st-action { min-height: 29px; padding-inline: 10px; }
  }
}
`;
