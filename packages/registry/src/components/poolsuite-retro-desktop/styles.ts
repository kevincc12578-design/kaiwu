import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { POOLSUITE_THEME_CSS } from './poolsuite-theme.js';

export const POOLSUITE_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .ps-root, .ps-root *, .ps-root *::before, .ps-root *::after { box-sizing: border-box; }
  .ps-root :where(h1,h2,h3,p,ul,ol,figure,dl,dd,pre) { margin: 0; }
  .ps-root :where(ul,ol) { padding: 0; list-style: none; }
  .ps-root :where(button,select,input,textarea) { font: inherit; color: inherit; }
  .ps-root button, .ps-root select { cursor: pointer; }
  .ps-root [hidden] { display: none; }
}
${POOLSUITE_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}
  .ps-root {
    --kw-bg: var(--ps-canvas); --kw-surface: var(--ps-panel); --kw-surface-elevated: var(--ps-raised);
    --kw-border: var(--ps-line); --kw-ink: var(--ps-ink); --kw-ink-muted: var(--ps-muted);
    --kw-accent: var(--ps-accent); --kw-accent-ink: var(--ps-accent-ink);
    --kw-font-sans: var(--ps-font-body); --kw-font-mono: var(--ps-font-mono);
    --kw-radius-md: var(--ps-radius); --kw-radius-lg: var(--ps-radius);
    --kw-dock-ink: var(--ps-ink); --kw-dock-ink-muted: var(--ps-muted); --kw-dock-border: var(--ps-line);
    --kw-dock-active-ink: var(--ps-ink); --kw-dock-active-border: var(--ps-signal);
    --kw-dock-segment-bg: var(--ps-raised); --kw-dock-hover-bg: var(--ps-panel);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh;
    background-color: var(--ps-canvas); color: var(--ps-ink); font: 450 14px/1.45 var(--ps-font-body);
  }
  .ps-topbar { display: flex; align-items: center; gap: 14px; position: relative; z-index: 2;
    padding: 9px var(--ps-gutter); min-height: 52px; background-color: var(--ps-panel); border-block-end: 1px solid var(--ps-line); }
  .ps-brand, .ps-appearance, .ps-layouts, .ps-swatches { display: flex; align-items: center; }
  .ps-brand { flex: none; gap: 8px; }
  .ps-brand strong { font-size: 22px; letter-spacing: -.06em; line-height: 1; }
  .ps-appearance { margin-inline-start: auto; gap: 8px; }
  .ps-layouts,.ps-swatches { gap: 2px; }
  .ps-tool,.ps-swatch,.ps-button,.ps-root select,.ps-dialog input {
    border: 1px solid var(--ps-line); border-radius: var(--ps-radius); background-color: var(--ps-panel); color: var(--ps-ink); }
  .ps-tool,.ps-swatch { padding: 0; display: grid; place-items: center; width: 29px; height: 29px; }
  .ps-swatch { width: 22px; border: 1px solid transparent; background: transparent; }
  .ps-swatch i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid var(--ps-muted); }
  .ps-swatch[aria-pressed="true"] { border-color: var(--ps-muted); }
  .ps-tool[aria-pressed="true"],.ps-button[aria-pressed="true"] { background-color: var(--ps-raised); border-color: var(--ps-muted); }
  .ps-button,.ps-root select { min-height: 30px; padding: 4px 11px; font-size: 12px; font-weight: 600; line-height: 1.35; }
  .ps-button { display: inline-flex; justify-content: center; align-items: center; gap: 6px; }
  .ps-root button:hover:not(:disabled) { border-color: var(--ps-signal); }
  .ps-root button:disabled { color: var(--ps-muted); cursor: default; }
  .ps-root .ps-primary { background: var(--ps-accent); color: var(--ps-accent-ink); border-color: var(--ps-accent); }
  .ps-root .ps-primary:hover:not(:disabled) { border-color: var(--ps-ink); }
  .ps-skip { position: absolute; left: 12px; top: 8px; transform: translateY(-160%); z-index: 10;
    background: var(--ps-panel); color: var(--ps-ink); padding: 6px 10px; border: 1px solid var(--ps-line); }
  .ps-skip:focus { transform: none; }
  .ps-root [data-glyph-value] > header > span:last-child { display: none; }
  .ps-dialog { max-width: min(92vw, 470px); width: 420px; padding: 20px; border-radius: var(--ps-radius);
    border: 1px solid var(--ps-line); background: var(--ps-panel); color: var(--ps-ink); box-shadow: 0 16px 64px #0005; }
  .ps-dialog::backdrop { background: #11182188; }
  .ps-dialog header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-block-end: 16px; }
  .ps-dialog h2 { font-size: 20px; line-height: 1.16; }
  .ps-dialog > :not(header) + * { margin-top: 14px; }
  .ps-dialog label { display: grid; gap: 6px; color: var(--ps-muted); font-size: 13px; }
  .ps-dialog input { width: 100%; padding: 8px; font-family: var(--ps-font-mono); }
  .ps-toast { position: sticky; z-index: 5; bottom: 16px; width: fit-content; max-width: calc(100% - 24px);
    margin: 0 var(--ps-gutter) 0 auto; pointer-events: none; }
  .ps-toast span { display: block; padding: 8px 16px; border-radius: var(--ps-radius); background: var(--ps-accent);
    color: var(--ps-accent-ink); font: 600 13px/1.4 var(--ps-font-body); }
  .ps-root { background-image: radial-gradient(color-mix(in srgb,var(--ps-line) 28%, transparent) .8px, transparent .9px); background-size: 12px 12px; }
  .ps-topbar { border-block-end: 2px solid var(--ps-line); min-height: 50px; }
  .ps-brand strong { font: italic 700 25px/1 var(--ps-font-display); }
  .ps-brand > span { border-inline-start: 1px solid var(--ps-line); margin-left: 7px; padding-left: 13px; font: bold 12px var(--ps-font-mono); }
  .ps-brand svg { color: var(--ps-signal); }
  .ps-button,.ps-tool { border-width: 1.5px; box-shadow: 1.5px 1.5px 0 var(--ps-line); font-family: var(--ps-font-mono); }
  .ps-button:active,.ps-tool:active { transform: translate(1px,1px); box-shadow: none; }
  .ps-root .ps-button[aria-pressed="true"]:not(.ps-primary) { background: var(--ps-raised); border-color: var(--ps-line); }
  .ps-desktop { display: grid; grid-template-columns: 82px minmax(0,1fr); align-items: start; column-gap: clamp(16px,2vw,30px);
    max-width: var(--ps-maxw); margin: 0 auto; padding: 0 var(--ps-gutter) 32px; }
  .ps-dock.kw-rg-dock { --kw-dock-w-collapsed: 76px; --kw-dock-bg: var(--ps-panel); --kw-dock-low-gpu-bg: var(--ps-panel);
    --kw-dock-active-bg: var(--ps-raised); --kw-dock-hover-bg: var(--ps-raised); --kw-dock-radius: var(--ps-radius);
    --kw-dock-active-border: var(--ps-line); --kw-dock-backplate-bg: transparent; --kw-dock-blur: 0px; --kw-dock-shadow: 3px 3px 0 var(--ps-line);
    border: 2px solid var(--ps-line); backdrop-filter: none; padding: 5px; margin-top: 116px; }
  .ps-dock .kw-rg-dock-route { min-height: 64px; flex-direction: column; justify-content: center; gap: 5px; border-radius: 2px;
    transition: none; }
  .ps-dock.kw-rg-dock[data-dock-mode="icon-rail"] .kw-rg-dock-label { display: block; flex: none; font: 700 10px/1.35 var(--ps-font-mono); }
  .ps-dock .kw-rg-dock-icon { width: 28px; height: 27px; flex: none; }
  .ps-dock .kw-rg-dock-icon svg { width: 28px; height: 27px; }
  .ps-dock .kw-rg-dock-tip { display: none; }
  .ps-stage { min-width: 0; display: grid; gap: var(--ps-gap); grid-template-columns: minmax(0,1fr); align-items: start; }
  .ps-intro { min-height: 100px; padding: 18px 2px 2px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .ps-intro h1 { font: italic 700 clamp(35px,4.2vw,65px)/.98 var(--ps-font-display); letter-spacing: -.065em; }
  .ps-intro p { color: var(--ps-muted); font: 600 12px/1.5 var(--ps-font-mono); margin-top: 7px; }
  .ps-frequency { flex: none; display: inline-flex; align-items: center; gap: 8px; font: bold 12px var(--ps-font-mono);
    background: var(--ps-panel); border: 2px solid var(--ps-line); padding: 5px 9px; box-shadow: 2px 2px 0 var(--ps-line); }
  .ps-frequency i { width: 9px; height: 9px; display: block; background: var(--ps-good); }
  .ps-windows { min-width: 0; display: grid; grid-template-columns: 1.08fr 1fr .83fr; align-items: start; gap: var(--ps-gap); }
  .ps-window { min-width: 0; position: relative; border: 2px solid var(--ps-line); border-radius: var(--ps-radius);
    background: var(--ps-panel); box-shadow: 4px 4px 0 var(--ps-line); transition: box-shadow 140ms var(--ps-ease); }
  .ps-window[data-window="stats"] { margin-top: 18px; }
  .ps-window[data-window="system"] { margin-top: 35px; }
  .ps-window[data-front="true"] { z-index: 1; box-shadow: 6px 6px 0 var(--ps-line); }
  .ps-titlebar { display: flex; align-items: center; gap: 8px; padding: 4px 8px; min-height: 27px;
    border-bottom: 2px solid var(--ps-line); background: var(--ps-raised); }
  .ps-window[data-front="true"] .ps-titlebar { background-color: var(--ps-tint); }
  html[data-theme="dark"] .ps-window[data-front="true"] .ps-titlebar { background-color: color-mix(in srgb,var(--ps-tint) 38%,var(--ps-panel)); }
  .ps-titlebar h2 { flex: none; max-width: calc(100% - 26px); font: 700 12px/1.3 var(--ps-font-mono); text-align: center; }
  .ps-titlebar i { flex: 1; min-width: 3px; height: 11px; background: repeating-linear-gradient(to bottom,var(--ps-line) 0 1px,transparent 1px 3px); }
  .ps-window-body { padding: clamp(10px,1.1vw,17px); display: grid; gap: 11px; }
  .ps-deck-art { display: grid; place-items: center; border: 1px solid var(--ps-line); padding: 8px 13%; background-color: var(--ps-raised);
    background-image: repeating-linear-gradient(135deg,transparent 0 5px,color-mix(in srgb,var(--ps-tint) 80%,transparent) 5px 7px); }
  .ps-deck-art[data-sheen="active"] { background-image: radial-gradient(at var(--kw-sheen-x) var(--kw-sheen-y),var(--ps-panel),transparent 78%),repeating-linear-gradient(135deg,transparent 0 5px,var(--ps-tint) 5px 7px); }
  .ps-tape { width: 100%; max-height: 137px; transform: rotate(-3deg); }
  .ps-root:not([data-reduced-motion="true"]) .ps-spool[data-turning="true"] { transform-origin: center; transform-box: fill-box; animation: ps-spool 5s linear infinite; }
  @keyframes ps-spool { to { transform: rotate(360deg); } }
  .ps-track h3 { font: 700 clamp(19px,1.8vw,26px)/1.15 var(--ps-font-display); letter-spacing: -.04em; }
  .ps-track p,.ps-caption,.ps-system-foot,.ps-trend figcaption { font: 700 11px/1.45 var(--ps-font-mono); }
  .ps-track p { margin-top: 3px; color: var(--ps-muted); }
  .ps-eq { width: 100%; height: 45px; background-color: var(--ps-raised); border: 1px solid var(--ps-line); }
  .ps-transport { display: grid; grid-template-columns: 1fr 1.2fr 1fr; gap: 8px; }
  .ps-root [data-glyph-value] { --kw-surface: var(--ps-raised); --kw-bg: var(--ps-panel); }
  .ps-trend { border-bottom: 1px solid var(--ps-line); padding-bottom: 6px; }
  .ps-trend svg { display: block; height: 60px; width: 100%; }
  .ps-trend figcaption,.ps-system-foot { display: flex; align-items: center; justify-content: space-between; color: var(--ps-muted); }
  .ps-genre { display: grid; grid-template-columns: minmax(80px,.9fr) minmax(100px,1fr); gap: 10px; align-items: center; }
  .ps-gauge { position: relative; }
  .ps-gauge svg { display: block; width: 100%; max-height: 66px; }
  .ps-gauge-label { position: absolute; inset: auto 0 0; display: grid; place-items: center; font: bold 14px/1.05 var(--ps-font-mono); }
  .ps-gauge-label span + span { color: var(--ps-muted); font-size: 9px; }
  .ps-gauge .vx-gauge-inner { stroke: var(--ps-raised); } .ps-gauge .vx-gauge-track { stroke: var(--ps-line); }
  .ps-genre .vx-gauge-tone-0 { stroke: var(--ps-signal); background-color: var(--ps-signal); }
  .ps-genre .vx-gauge-tone-1 { stroke: var(--ps-good); background-color: var(--ps-good); }
  .ps-genre .vx-gauge-tone-2 { stroke: var(--ps-warn); background-color: var(--ps-warn); }
  .ps-legend > div,.ps-legend dt { display: flex; align-items: center; gap: 6px; }
  .ps-legend > div { justify-content: space-between; font: 600 11px/1.55 var(--ps-font-mono); }
  .ps-legend .vx-dot { display: inline-block; width: 7px; height: 7px; }
  .ps-caption { color: var(--ps-muted); text-transform: uppercase; letter-spacing: .08em; }
  .ps-resources { display: grid; gap: 8px; }
  .ps-resources > div { display: grid; grid-template-columns: 72px minmax(0,1fr); gap: 6px; align-items: center; }
  .ps-resources dt,.ps-resources dd { font: 600 11px/1.4 var(--ps-font-mono); }
  .ps-resources dd { display: flex; align-items: center; gap: 5px; }
  .ps-resources dd span { flex: 1; height: 11px; border: 1px solid var(--ps-line); background: var(--ps-raised); }
  .ps-resources dd i { display: block; height: 100%; background: var(--ps-signal); }
  .ps-resources > div:nth-child(even) i { background: var(--ps-good); }
  .ps-system-foot { padding-top: 6px; border-top: 1px solid var(--ps-line); }
  .ps-heat { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); gap: 4px; }
  .ps-heat i { height: 14px; border: 1px solid var(--ps-line); background: var(--ps-tint); }
  .ps-heat [data-level="2"] { background: var(--ps-raised); } .ps-heat [data-level="3"] { background: var(--ps-good); } .ps-heat [data-level="4"] { background: var(--ps-signal); }
  .ps-queue-tools,.ps-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .ps-queue-tools { justify-content: space-between; padding: 10px 12px; }
  .ps-channel { display: grid; width: 100%; align-items: center; grid-template-columns: 100px minmax(0,1.9fr) 1fr .7fr 1fr;
    gap: 10px; padding: 9px 14px; background: var(--ps-panel); color: var(--ps-ink); border: 0; border-top: 1px solid var(--ps-line); text-align: left; }
  .ps-channel[aria-pressed="true"] { background: var(--ps-raised); box-shadow: inset 4px 0 var(--ps-accent); }
  .ps-channel .ps-station-id { color: var(--ps-signal); }
  .ps-channel strong { font-size: 13px; } .ps-channel span,.ps-station-id { font: 600 11px/1.4 var(--ps-font-mono); }
  .ps-channel > span:last-child { text-align: right; }
  .ps-stage[data-layout="deck"] { grid-template-columns: minmax(0,1.45fr) minmax(0,1fr); }
  .ps-stage[data-layout="deck"] .ps-intro { grid-column: 1/-1; }
  .ps-stage[data-layout="deck"] .ps-windows { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .ps-stage[data-layout="deck"] .ps-window[data-window] { margin: 0; }
  .ps-stage[data-layout="deck"] [data-window="cassette"] { grid-column: 1/-1; }
  .ps-stage[data-layout="deck"] .ps-channel { grid-template-columns: 78px minmax(0,1fr); }
  .ps-stage[data-layout="deck"] .ps-channel > span:last-child { grid-column: span 2; }
  .ps-stage[data-layout="compact"] .ps-queue { order: 1; }
  .ps-stage[data-layout="compact"] .ps-windows { order: 2; }
  .ps-stage[data-layout="compact"] .ps-window[data-window] { margin-top: 0; }
  .ps-dialog { border: 2px solid var(--ps-line); box-shadow: 5px 5px 0 var(--ps-line); }
  .ps-about-specs > div { display: flex; justify-content: space-between; gap: 8px; border-top: 1px solid var(--ps-line); padding-block: 5px; }
  @media (max-width: 1050px) {
    .ps-desktop { grid-template-columns: 70px minmax(0,1fr); gap: 12px; }
    .ps-dock.kw-rg-dock { --kw-dock-w-collapsed: 68px; }
    .ps-windows { grid-template-columns: repeat(2,minmax(0,1fr)); } .ps-window[data-window="system"] { grid-column: 1/-1; margin-top: 0; }
    .ps-window[data-window="system"] .ps-window-body { grid-template-columns: 1fr 1fr; }
    .ps-window[data-window="system"] .ps-resources { grid-column: 1; grid-row: 2/4; }
    .ps-window[data-window="system"] .ps-caption:nth-of-type(2) { grid-column: 2; grid-row: 1; }
    .ps-stage[data-layout="deck"] { grid-template-columns: 1fr; } .ps-stage[data-layout="deck"] .ps-queue { order: -1; } .ps-stage[data-layout="deck"] .ps-intro { order: -2; }
  }
  @media (max-width: 740px) {
    .ps-topbar { flex-wrap: wrap; gap: 8px; } .ps-brand > span { display: none; }
    .ps-appearance { gap: 4px; } .ps-tool { width: 25px; } .ps-swatch { width: 17px; }
    .ps-desktop { display: block; }
    .ps-dock.kw-rg-dock { width: fit-content; max-width: 100%; margin-top: 12px; padding: 2px; }
    .ps-dock .kw-rg-dock-route { width: 74px; min-height: 37px; flex-direction: row; }
    .ps-dock .kw-rg-dock-icon, .ps-dock .kw-rg-dock-icon svg { width: 18px; height: 18px; }
    .ps-intro { min-height: 80px; } .ps-windows { grid-template-columns: minmax(0,1fr); }
    .ps-window[data-window] { margin: 0; } .ps-stage[data-layout="deck"] .ps-windows { grid-template-columns: 1fr; }
    .ps-channel { grid-template-columns: 70px minmax(0,1fr) auto; gap: 3px 7px; padding: 8px; }
    .ps-channel > span:nth-last-child(2) { grid-column: 1; } .ps-channel > span:last-child { grid-column: 2/-1; text-align: left; }
    .ps-stage[data-layout="deck"] .ps-channel > span:last-child { grid-column: auto; }
    .ps-queue-tools { padding: 8px; } .ps-caption { letter-spacing: 0; }
  }
  @media (max-width: 520px) {
    .ps-intro { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 6px; padding-bottom: 0; }
    .ps-intro > div:first-child { display: contents; } .ps-intro h1 { grid-column: 1/-1; } .ps-intro p { margin-top: 0; }
  }
  @media (max-width: 420px) {
    .ps-topbar { display: grid; grid-template-columns: minmax(0,1fr) auto auto; gap: 5px; padding-inline: 7px; }
    .ps-brand { gap: 3px; } .ps-brand strong { font-size: 18px; } .ps-brand svg { width: 18px; }
    .ps-topbar .ps-button { padding-inline: 5px; font-size: 11px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .ps-root [data-kaiwu-active="true"] { outline: 2px solid var(--ps-signal); outline-offset: -2px; }
  .ps-root :where(button,a,input,select,textarea,summary,[tabindex]):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .ps-root [hidden] { display: none; }
  .ps-root[data-reduced-motion="true"] *, .ps-root[data-reduced-motion="true"] *::before, .ps-root[data-reduced-motion="true"] *::after { animation: none; transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .ps-root *, .ps-root *::before, .ps-root *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
