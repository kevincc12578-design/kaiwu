import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { RAYCAST_THEME_CSS } from './raycast-theme.js';

export const RAYCAST_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset { body:has(.ry-workspace) { margin: 0; } }
${RAYCAST_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .ry-workspace, .ry-workspace *, .ry-workspace *::before, .ry-workspace *::after { box-sizing: border-box; }
  .ry-workspace { --kw-bg: var(--ry-bg); --kw-surface: var(--ry-panel); --kw-surface-elevated: var(--ry-raised);
    --kw-ink: var(--ry-ink); --kw-ink-muted: var(--ry-muted); --kw-border: var(--ry-line);
    --kw-accent: var(--ry-accent); --kw-accent-ink: var(--ry-accent-ink);
    --kw-font-sans: var(--ry-font-body); --kw-font-mono: var(--ry-font-mono);
    --kw-dock-active-ink: var(--ry-ink); --kw-dock-ink-muted: var(--ry-muted); --kw-dock-dur: var(--ry-tempo);
    position: relative; isolation: isolate; width: 100%; min-width: 0; min-height: 100vh; padding-bottom: 36px;
    font: 400 14px/1.45 var(--ry-font-body); -webkit-font-smoothing: antialiased; text-align: left;
    color: var(--ry-ink); background-color: var(--ry-bg); overflow-wrap: anywhere; }
  .ry-workspace :where(h1,h2,h3,p,figure,ul,dl,dd) { margin: 0; }
  .ry-workspace button, .ry-workspace input { color: inherit; font: inherit; }
  .ry-workspace button { background: transparent; border: 0; padding: 0; cursor: pointer; touch-action: manipulation; }
  .ry-workspace :where(button, input, [tabindex]):focus-visible { outline: 2px solid var(--ry-signal); outline-offset: 2px; }
  .ry-workspace :where(h1,h2,h3) { color: var(--ry-ink); }
  .ry-workspace h1 { font-size: clamp(38px, 5.2vw, 74px); line-height: 1.04; letter-spacing: -.065em; font-weight: 680; }
  .ry-workspace h2 { font-size: clamp(19px, 2vw, 27px); letter-spacing: -.055em; line-height: 1.16; font-weight: 630; }
  .ry-workspace h3 { font-size: 16px; letter-spacing: -.035em; }
  .ry-workspace :where(kbd,code) { font-family: var(--ry-font-mono); }
  .ry-workspace .ry-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    background: var(--ry-accent); color: var(--ry-accent-ink); padding: 8px 13px; border-radius: 6px; font-weight: 700; white-space: nowrap; }
  .ry-skip { position: absolute; inset: 4px auto auto 12px; z-index: 5; transform: translateY(-150%); padding: 8px 12px;
    color: var(--ry-ink); background: var(--ry-panel); }
  .ry-skip:focus { transform: none; }
  .ry-topbar { border-bottom: 1px solid var(--ry-line); background: var(--ry-bg); }
  .ry-rail, .ry-stage { width: min(calc(100% - 2 * var(--ry-gutter)), var(--ry-measure)); margin-inline: auto; min-width: 0; }
  .ry-rail { min-height: 60px; display: flex; align-items: center; gap: clamp(12px, 3.4vw, 50px); }
  .ry-brand { display: flex; align-items: center; gap: 9px; font-size: 21px; font-weight: 700; letter-spacing: -.05em; }
  .ry-brand svg { width: 26px; height: 26px; color: var(--ry-signal); }
  .ry-rail > :last-child { margin-inline-start: auto; }
  .ry-rail .kw-rg-dock-segments { align-self: stretch; align-items: stretch; border: 0; font: 600 13px/1.2 var(--ry-font-body); }
  .ry-rail .kw-rg-dock-segment { padding: 4px 12px; }
  .ry-stage { display: grid; gap: var(--ry-gap); padding-block: 30px 12px; }
  .ry-stage > *, .ry-workspace article { min-width: 0; }
  .ry-intro { grid-area: intro; display: flex; align-items: end; justify-content: space-between; gap: var(--ry-gap); padding-block: 6px 12px; }
  .ry-kicker, .ry-eyebrow { font: 650 10.5px/1.35 var(--ry-font-mono); letter-spacing: .11em; color: var(--ry-muted); }
  .ry-kicker { margin-bottom: 8px; color: var(--ry-signal); }
  .ry-eyebrow { margin-bottom: 4px; }
  .ry-appearance { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .ry-swatches, .ry-layouts, .ry-filters { display: flex; align-items: center; flex-wrap: wrap; }
  .ry-swatches { gap: 2px; }
  .ry-swatches button { display: grid; place-items: center; width: 24px; height: 28px; border-radius: 7px; }
  .ry-swatches button[aria-pressed=true] { outline: 1px solid var(--ry-muted); outline-offset: -2px; }
  .ry-swatches i { display: block; width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 1px var(--ry-line); }
  .ry-appearance .ry-theme { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--ry-line); border-radius: 6px; }
  .ry-theme svg, .ry-button svg { width: 16px; height: 16px; }
  .ry-layouts, .ry-filters { border: 1px solid var(--ry-line); border-radius: 7px; padding: 2px; background: var(--ry-panel); }
  .ry-layouts button, .ry-filters button { padding: 5px 8px; border-radius: 4px; font-size: 12px; line-height: 1.3; color: var(--ry-muted); }
  .ry-layouts button[aria-pressed=true], .ry-filters button[aria-pressed=true] { background: var(--ry-raised); color: var(--ry-ink); }
  .ry-workspace .ry-button, .ry-dialog-head button { display: inline-flex; justify-content: center; align-items: center;
    gap: 6px; border: 1px solid var(--ry-line); border-radius: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600; }
  .ry-workspace .ry-button:hover, .ry-dialog-head button:hover, .ry-appearance .ry-theme:hover { background: var(--ry-raised); }
  .ry-panel-head, .ry-dialog-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .ry-dialog { width: min(440px, calc(100% - 36px)); max-height: calc(100dvh - 40px); padding: 24px; margin: auto;
    border: 1px solid var(--ry-line); border-radius: var(--ry-radius); color: var(--ry-ink); background-color: var(--ry-panel); }
  .ry-dialog::backdrop { background: rgb(5 5 8 / .67); }
  .ry-dialog-head { margin-bottom: 20px; }
  .ry-dialog-head h2 { font-size: 22px; }
  .ry-toast { max-width: min(100% - 32px, var(--ry-measure)); margin-inline: auto; color: var(--ry-signal); font: 550 12px var(--ry-font-mono); }
  .ry-toast:not(:empty) { padding: 10px 12px; border-inline-start: 2px solid var(--ry-accent); background: var(--ry-panel); }
  .ry-reel { position: relative; flex: none; --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .ry-reel > section { position: absolute; inset: 0; pointer-events: none; }
  .ry-reel > section > header { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .ry-reel > section > div { visibility: hidden; }
  .ry-reel .kw-egr-readout { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); visibility: visible; }

  .ry-workspace { background-image: radial-gradient(ellipse at 14% 7%, color-mix(in srgb, var(--ry-accent) 11%, transparent), transparent 42%),
    radial-gradient(ellipse at 87% 29%, color-mix(in srgb, var(--ry-trace) 7%, transparent), transparent 36%),
    radial-gradient(circle at 6px 9px, var(--ry-grid) .75px, transparent 1.25px),
    radial-gradient(circle at 31px 17px, var(--ry-grid) .6px, transparent 1.1px); background-size: auto, auto, 53px 71px, 97px 83px; }
  .ry-brand svg { color: var(--ry-accent); }
  .ry-topbar { background: var(--ry-panel); }
  .ry-stage { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    grid-template-areas: "intro intro" "palette keyboard" "library library"; }
  .ry-stage[data-layout=keymatrix] { grid-template-columns: 1fr 1.08fr; grid-template-areas: "intro intro" "keyboard palette" "library library"; }
  .ry-stage[data-layout=compact] { max-width: 1020px; grid-template-columns: 1.12fr 1fr; gap: 10px; }
  .ry-panel { padding: clamp(15px, 1.8vw, 25px); border: 1px solid var(--ry-line); border-radius: var(--ry-radius);
    background: var(--ry-panel); box-shadow: 0 12px 32px -22px var(--ry-shadow), inset 0 1px color-mix(in srgb, var(--ry-ink) 5%, transparent); }
  .ry-panel[data-current=true] { border-color: color-mix(in srgb, var(--ry-signal) 37%, var(--ry-line)); }
  .ry-palette { grid-area: palette; }
  .ry-panel-head { margin-bottom: 16px; }
  .ry-keyhint, .ry-cards kbd, .ry-bindings kbd { font: 550 12px var(--ry-font-mono); }
  .ry-panel .ry-keyhint { padding: 4px 8px; background: var(--ry-raised); border: 1px solid var(--ry-line); border-bottom-width: 3px; border-radius: 6px; }
  .ry-search { display: flex; align-items: center; gap: 10px; padding: 7px 11px; border: 1px solid var(--ry-line);
    background: var(--ry-bg); border-radius: 8px; }
  .ry-search > svg { width: 17px; height: 17px; color: var(--ry-muted); flex: none; }
  .ry-search input { width: 100%; min-width: 0; border: 0; padding: 4px 0; background: transparent; }
  .ry-search input::placeholder { color: var(--ry-muted); opacity: 1; }
  .ry-count { display: flex; flex: none; gap: 2px; align-items: center; color: var(--ry-muted); font: 11px var(--ry-font-mono); }
  .ry-count > span { white-space: nowrap; }
  .ry-reel { width: 30px; height: 31px; }
  .ry-command-columns { display: grid; grid-template-columns: 1fr 1.02fr; margin-top: 12px; gap: 12px; }
  .ry-results { display: flex; flex-direction: column; gap: 3px; }
  .ry-results button { display: flex; gap: 10px; align-items: center; text-align: left; min-height: 43px; padding: 5px 8px;
    border-radius: 6px; border: 1px solid transparent; }
  .ry-results button[aria-pressed=true] { border-color: var(--ry-line); background: var(--ry-raised); }
  .ry-results button:hover, .ry-cards li:hover { background-color: var(--ry-raised); }
  .ry-results strong, .ry-results small { display: block; }
  .ry-results strong { font-size: 13px; font-weight: 640; }
  .ry-results small { font: 10.5px var(--ry-font-mono); color: var(--ry-muted); margin-top: 2px; }
  .ry-chip, .ry-clip-icon { flex: none; width: 24px; height: 24px; border-radius: 6px; border: 1px solid var(--ry-line); }
  .ry-clip-icon { display: grid; place-items: center; color: var(--ry-trace); background-color: var(--ry-bg); }
  .ry-clip-icon svg { width: 15px; height: 15px; }
  .ry-preview { min-width: 0; display: flex; flex-direction: column; justify-content: center; align-items: stretch; gap: 6px;
    border-inline-start: 1px solid var(--ry-line); padding-inline-start: 12px; }
  .ry-preview .ry-eyebrow { margin: 4px 0 0; }
  .ry-preview code { font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
  .ry-sample, .ry-code-sample { width: 100%; min-height: 84px; flex: 1; border-radius: 7px; position: relative; }
  .ry-sample { background-image: repeating-linear-gradient(-45deg, transparent 0 5px, rgb(0 0 0 / .09) 5px 6px);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / .12); }
  .ry-proof-marks { position: absolute; inset: 14px; background:
    linear-gradient(white,white) left top / 9px 1px, linear-gradient(white,white) left top / 1px 9px,
    linear-gradient(white,white) right bottom / 9px 1px, linear-gradient(white,white) right bottom / 1px 9px;
    background-repeat: no-repeat; }
  .ry-code-sample { display: grid; place-items: center; background-color: var(--ry-bg);
    background-image: radial-gradient(var(--ry-grid) 1px, transparent 1px); background-size: 7px 7px; color: var(--ry-trace); }
  .ry-code-sample svg { width: 36px; height: 36px; }
  .ry-empty { margin: auto; padding: 12px; font-size: 13px; color: var(--ry-muted); }
  .ry-keyboard { grid-area: keyboard; display: flex; flex-direction: column; }
  .ry-keyboard .ry-button svg { color: var(--ry-signal); }
  .ry-keybed { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: clamp(4px, .6vw, 8px);
    flex: 1; align-content: center; padding: clamp(8px, 1.2vw, 17px); background-color: var(--ry-bg);
    border: 1px solid var(--ry-line); border-radius: 11px; }
  .ry-keybed button { min-width: 0; min-height: 43px; border: 1px solid var(--ry-line); border-bottom-width: 4px; border-radius: 7px;
    color: var(--ry-ink); background: linear-gradient(to bottom, var(--ry-raised), var(--ry-panel));
    background-color: var(--ry-raised); font: 600 13px var(--ry-font-mono);
    transition: transform var(--ry-tempo) var(--ry-ease), box-shadow var(--ry-tempo) var(--ry-ease); }
  .ry-keybed button[aria-pressed=true] { background: var(--ry-accent); color: var(--ry-accent-ink); border-color: color-mix(in srgb, var(--ry-accent) 62%, var(--ry-shadow));
    box-shadow: 0 0 16px color-mix(in srgb, var(--ry-accent) 28%, transparent); }
  .ry-keybed button:active { transform: translateY(2px); }
  .ry-key-status { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 12px; }
  .ry-key-status span, .ry-cards p { color: var(--ry-muted); }
  .ry-key-status span { font: 10px var(--ry-font-mono); letter-spacing: .1em; }
  .ry-key-status strong { font: 600 14px var(--ry-font-mono); color: var(--ry-signal); text-align: end; }
  .ry-extensions { grid-area: library; }
  .ry-directory-head, .ry-directory-tools { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .ry-directory-head { justify-content: space-between; }
  .ry-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 0; gap: 10px; margin-top: 17px; list-style: none; }
  .ry-cards li { border: 1px solid var(--ry-line); background-color: var(--ry-bg); border-radius: 9px; padding: 14px; }
  .ry-ext-meta { display: flex; align-items: start; justify-content: space-between; gap: 10px; margin-bottom: 15px; }
  .ry-ext-meta i { display: grid; place-items: center; border: 1px solid var(--ry-line); background: var(--ry-raised); width: 32px; height: 32px; border-radius: 8px; color: var(--ry-signal); }
  .ry-cards li:nth-child(2n) i { color: var(--ry-trace); }
  .ry-ext-meta svg { width: 18px; height: 18px; }
  .ry-ext-meta kbd { padding: 3px 6px; background: var(--ry-raised); border-radius: 4px; color: var(--ry-muted); }
  .ry-cards p { font-size: 12.5px; margin-top: 4px; }
  .ry-dialog { box-shadow: 0 20px 90px var(--ry-shadow); }
  .ry-bindings { display: grid; gap: 8px; }
  .ry-bindings button { display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left;
    padding: 14px; background-color: var(--ry-raised); border: 1px solid var(--ry-line); border-radius: 7px; }
  .ry-bindings button[aria-pressed=true] { border-color: var(--ry-signal); }
  .ry-bindings kbd { color: var(--ry-signal); }
  @media (max-width: 950px) {
    .ry-stage, .ry-stage[data-layout=keymatrix], .ry-stage[data-layout=compact] { grid-template-columns: minmax(0,1fr); grid-template-areas: "intro" "palette" "keyboard" "library"; }
    .ry-stage[data-layout=keymatrix] { grid-template-areas: "intro" "keyboard" "palette" "library"; }
    .ry-stage[data-layout=compact] { grid-template-areas: "intro" "palette" "library" "keyboard"; }
    .ry-cards { grid-template-columns: repeat(2, minmax(0,1fr)); }
    .ry-intro { flex-wrap: wrap; }
  }
  @media (max-width: 530px) {
    .ry-command-columns { grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 6px; }
    .ry-results button { gap: 6px; padding-inline: 4px; }
    .ry-extensions .ry-filters { flex-wrap: wrap; }
    .ry-keybed button { min-height: 38px; font-size: 12px; }
    .ry-cards li { padding: 10px; }
    .ry-ext-meta { gap: 4px; }
  }

  @media (max-width: 650px) {
    .ry-stage { width: calc(100% - 28px); padding-top: 22px; }
    .ry-rail { width: calc(100% - 28px); display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; padding-top: 8px; }
    .ry-rail > :last-child { grid-column: 2; grid-row: 1; }
    .ry-rail .kw-rg-dock-segments { grid-column: 1 / -1; grid-row: 2; width: 100%; margin-top: 5px; }
    .ry-rail .kw-rg-dock-segment { min-height: 34px; }
    .ry-intro { align-items: start; flex-direction: column; }
    .ry-appearance { gap: 6px; }
    .ry-layouts button, .ry-filters button { padding-inline: 7px; }
  }

}
@layer patch-eu {}
@layer locked-eu-guard {
  .ry-workspace [data-kaiwu-active="true"] { outline: 2px solid var(--ry-signal); outline-offset: -2px; }
  .ry-workspace[data-reduced-motion="true"] *, .ry-workspace[data-reduced-motion="true"] *::after {
    transition-duration: 0s; animation-duration: 0s; }
  .ry-workspace[data-low-gpu="true"] :is(article, dialog, .ry-panel) { box-shadow: none; }
  @media (prefers-reduced-motion: reduce) {
    .ry-workspace *, .ry-workspace *::after { transition-duration: 0s; animation-duration: 0s; scroll-behavior: auto; }
  }
}
`;
