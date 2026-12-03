import { AETHER_THEME_CSS } from './aether-theme.js';

export const AETHER_STYLES_CSS = `
@layer tokens, base, components;
${AETHER_THEME_CSS}
@layer base {
  html { color-scheme: dark; }
  html[data-theme="light"] { color-scheme: light; }
  body { margin: 0; color: var(--ae-ink); background: var(--ae-bg); }
  .ae-site, .ae-site *, .ae-site *::before, .ae-site *::after { box-sizing: border-box; }
  .ae-site { position: relative; isolation: isolate; min-width: 0; background: var(--ae-bg); color: var(--ae-ink);
    font: 15px/1.65 var(--ae-font-body); -webkit-font-smoothing: antialiased; text-align: start; }
  .ae-site :is(h1,h2,h3,p,figure,ol,ul,dl,dd) { margin: 0; }
  .ae-site :is(ol,ul) { list-style: none; padding: 0; }
  .ae-site :is(button,input,select,textarea) { color: inherit; font: inherit; }
  .ae-site :is(button,a,summary) { touch-action: manipulation; }
  .ae-site a { color: inherit; text-decoration: none; }
  .ae-site button { cursor: pointer; padding: 7px 12px; border: 1px solid var(--ae-line); background: var(--ae-surface);
    border-radius: var(--ae-radius); line-height: 1.4; }
  .ae-site button:disabled { cursor: default; color: var(--ae-muted); }
  .ae-site :is(input,select,textarea) { min-width: 0; }
  .ae-site :is(a,button,input,select,textarea,[tabindex="0"]):focus-visible { outline: 2px solid var(--ae-accent); outline-offset: 3px; }
  .ae-site section:focus { outline: none; }
  .ae-site :is(h2,h3) { font-family: var(--ae-font-display); }
  .ae-site h2 { font-size: clamp(30px,3.6vw,58px); font-weight: 660; letter-spacing: -.055em; line-height: 1.18; }
  .ae-site h3 { font-size: 20px; font-weight: 650; line-height: 1.35; }
  .ae-site dialog:not([open]), .ae-site [hidden] { display: none; }
  .ae-site ::selection { color: var(--ae-accent-ink); background: var(--ae-accent); }
}
@layer components {
  .ae-art-library { position: absolute; width: 0; height: 0; pointer-events: none; }
  .ae-nav { background: var(--ae-bg); border-bottom: 1px solid var(--ae-line); }
  .ae-nav-inner, .ae-stage, .ae-footer { width: min(100%, 1600px); margin-inline: auto; padding-inline: var(--ae-gutter); }
  .ae-nav-inner, .ae-brand, .ae-toolbar, .ae-appearance, .ae-tool-group, .ae-nav nav { display: flex; align-items: center; }
  .ae-nav-inner { min-height: 73px; display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: 28px; }
  .ae-brand { flex: none; gap: 10px; font: 800 18px/1 var(--ae-font-display); letter-spacing: .045em; }
  .ae-brand small { font: 550 10px/1 var(--ae-font-mono); letter-spacing: .13em; }
  .ae-brand svg { color: var(--ae-accent); }
  .ae-nav nav { justify-content: center; gap: clamp(12px,2.2vw,32px); }
  .ae-nav nav a { color: var(--ae-muted); font-size: 13px; white-space: nowrap; padding-block: 7px; }
  .ae-nav nav a[aria-current], .ae-nav nav a:hover { color: var(--ae-ink); }
  .ae-nav nav a[aria-current] { text-decoration: underline; text-decoration-color: var(--ae-accent); text-underline-offset: 6px; }
  .ae-toolbar { margin-inline-start: auto; }
  .ae-appearance { gap: 7px; flex-wrap: wrap; flex-basis: 100%; justify-content: end; }
  .ae-tool-group { padding-inline-start: 7px; border-inline-start: 1px solid var(--ae-line); }
  .ae-appearance button.ae-icon { display: grid; place-items: center; width: 28px; height: 31px; padding: 0; background: transparent; border-color: transparent; color: var(--ae-muted); }
  .ae-appearance button[data-layout-choice][aria-pressed="true"] { color: var(--ae-accent); border-color: var(--ae-line); background: var(--ae-elevated); }
  .ae-swatch { display: inline-block; flex: none; width: 12px; height: 12px; border-radius: 50%; }
  .ae-appearance [data-palette-choice][aria-pressed="true"] i { outline: 1px solid var(--ae-ink); outline-offset: 3px; }
  .ae-toolbar .ae-cmd-trigger { display: flex; align-items: center; gap: 9px; margin-left: 3px; font-size: 13px; font-weight: 600; }
  .ae-cmd-trigger kbd { color: var(--ae-muted); font: 11px/1.2 var(--ae-font-mono); }
  .ae-stage { display: grid; grid-template-columns: minmax(0,1fr); }
  .ae-stage > section { min-width: 0; scroll-margin-top: 18px; }
  .ae-cover { padding-top: clamp(42px,5.5vw,90px); }
  .ae-cover-grid { display: grid; grid-template-columns: minmax(0,.94fr) minmax(0,1.06fr); gap: var(--ae-gap); align-items: center; }
  .ae-kicker { display: flex; align-items: center; gap: 9px; margin-bottom: 12px; color: var(--ae-accent);
    font: 600 11px/1.5 var(--ae-font-mono); letter-spacing: .145em; text-transform: uppercase; }
  .ae-kicker i { width: 22px; height: 2px; background: currentColor; }
  .ae-manifesto { padding-block: 8px; min-width: 0; }
  .ae-manifesto .ae-kicker { margin-bottom: clamp(20px,2.3vw,36px); }
  .ae-manifesto h1 { margin: 0; white-space: pre-line; overflow-wrap: anywhere; font: 720 clamp(65px,7.7vw,126px)/.98 var(--ae-font-display);
    letter-spacing: -.073em; }
  .ae-outline { color: var(--ae-muted); -webkit-text-stroke: 1.5px var(--ae-ink); -webkit-text-fill-color: var(--ae-bg); }
  .ae-site .ae-lead { margin-top: clamp(22px,2.6vw,42px); font-size: clamp(20px,1.8vw,30px); line-height: 1.6; font-weight: 620; }
  .ae-site .ae-summary { max-width: 36em; margin-top: 11px; line-height: 1.8; color: var(--ae-muted); font-size: clamp(14px,1.2vw,18px); }
  .ae-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 23px; margin-top: 26px; }
  .ae-actions :is(.ae-solid,.ae-link) { display: inline-flex; align-items: center; justify-content: center; gap: 16px; font-weight: 600; font-size: 14px; }
  .ae-site .ae-solid { background: var(--ae-accent); color: var(--ae-accent-ink); border: 1px solid var(--ae-accent);
    border-radius: var(--ae-radius); padding: 11px 17px; }
  .ae-site .ae-link { color: var(--ae-ink); padding-block: 7px; border-bottom: 1px solid var(--ae-line); }
  .ae-site .ae-link:hover { border-color: var(--ae-accent); }
  .ae-figure, .ae-drawing { min-width: 0; border: 1px solid var(--ae-line); background: var(--ae-drawing); }
  .ae-drawing > svg { display: block; width: 100%; height: auto; }
  .ae-plate-label { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 15px;
    font: 500 11px/1.55 var(--ae-font-mono); letter-spacing: .04em; color: var(--ae-muted); background: var(--ae-surface); }
  .ae-plate-label strong { font-weight: 650; color: var(--ae-ink); }
  .ae-ruler { height: 6px; flex: 1; max-width: 76px; background: repeating-linear-gradient(90deg,var(--ae-metal) 0 1px,transparent 1px 6px); }
  .ae-indicators { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)) minmax(0,1.3fr); align-items: stretch;
    border-block: 1px solid var(--ae-line); margin-top: clamp(32px,4vw,66px); }
  .ae-metric, .ae-readout { min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 5px;
    border-left: 1px solid var(--ae-line); padding: 18px clamp(12px,2vw,32px); }
  .ae-metric:first-child { border: 0; padding-inline-start: 0; }
  .ae-metric > span, .ae-readout label { color: var(--ae-muted); font-size: 12px; }
  .ae-metric strong { font: 650 32px/1.12 var(--ae-font-mono); letter-spacing: -.05em; }
  .ae-metric small { font: 500 13px/1.3 var(--ae-font-mono); letter-spacing: 0; color: var(--ae-muted); }
  .ae-optical-value { display: flex; gap: 6px; align-items: flex-end; }
  .ae-optical-value small { padding-bottom: 2px; }
  .ae-reel-window { position: relative; width: 4ch; height: 1.12em; flex: none; font: 700 32px/1.12 var(--ae-font-mono); }
  .ae-reel-window > section { position: absolute; inset: 0; pointer-events: none; --kw-bg: transparent;
    --kw-ink: var(--ae-ink); --kw-ink-muted: var(--ae-muted); --kw-font-mono: var(--ae-font-mono);
    --kw-font-sans: var(--ae-font-body); --kw-border: transparent; --kw-surface: transparent; --kw-surface-elevated: transparent;
    --kw-shadow-sm: none; --kw-radius-lg: 0; --kw-radius-sm: 0; }
  .ae-reel-window header { position: absolute; visibility: hidden; }
  .ae-reel-window section > div, .ae-reel-window .kw-egr-readout { position: absolute; top: 0; left: 0; }
  .ae-reel-window .kw-egr-readout { width: max-content; }
  .ae-readout { display: grid; grid-template-columns: 1fr auto; align-content: center; align-items: baseline; gap: 11px; }
  .ae-readout output { font: 600 13px var(--ae-font-mono); }
  .ae-readout progress { grid-column: 1/-1; width: 100%; height: 3px; border: none; background: var(--ae-line); color: var(--ae-accent); appearance: none; }
  .ae-readout progress::-webkit-progress-bar { background: var(--ae-line); }
  .ae-readout progress::-webkit-progress-value { background: var(--ae-accent); }
  .ae-readout progress::-moz-progress-bar { background: var(--ae-accent); }
  .ae-chapter { padding-block: clamp(42px,5.4vw,86px); border-bottom: 1px solid var(--ae-line); }
  .ae-section-head { display: flex; align-items: end; justify-content: space-between; gap: var(--ae-gap); margin-bottom: clamp(22px,2.6vw,40px); }
  .ae-section-head > p { max-width: 27em; color: var(--ae-muted); }
  .ae-studio-grid { display: grid; grid-template-columns: minmax(0,1.65fr) minmax(285px,.85fr); gap: var(--ae-gap); align-items: stretch; }
  .ae-figure { display: flex; flex-direction: column; }
  .ae-prism { flex: 1; min-height: 280px; position: relative; cursor: grab; touch-action: none; outline-offset: -3px;
    background-color: var(--ae-drawing);
    background-image: linear-gradient(color-mix(in srgb,var(--ae-metal) 17%,transparent) 1px,transparent 1px),
      linear-gradient(90deg,color-mix(in srgb,var(--ae-metal) 17%,transparent) 1px,transparent 1px),
      radial-gradient(ellipse at 50% 53%,color-mix(in srgb,var(--ae-metal) 25%,transparent),transparent 65%);
    background-size: 28px 28px, 28px 28px, auto; }
  .ae-prism:active { cursor: grabbing; }
  .ae-prism canvas, .ae-prism-section { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .ae-prism-section { display: none; }
  .ae-section-edges { stroke: var(--ae-trace); }
  .ae-section-callouts { stroke: var(--ae-core); }
  .ae-prism[data-gpu-fallback="true"] .ae-prism-section, html[data-low-gpu="true"] .ae-prism-section { display: block; }
  .ae-prism[data-gpu-fallback="true"] canvas, html[data-low-gpu="true"] .ae-prism canvas { visibility: hidden; }
  .ae-lab { padding: clamp(17px,2vw,32px); border: 1px solid var(--ae-line); background: var(--ae-surface); }
  .ae-lab-heading .ae-kicker { margin-bottom: 4px; }
  .ae-presets { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; margin: 18px 0 20px; }
  .ae-presets button { display: flex; gap: 9px; align-items: center; font-size: 12px; text-align: left; }
  .ae-presets button[aria-pressed="true"], .ae-categories button[aria-pressed="true"] { color: var(--ae-accent); border-color: var(--ae-accent); background: var(--ae-elevated); }
  .ae-parameters { display: grid; gap: 10px; }
  .ae-parameter { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 1px; }
  .ae-parameter label { font-size: 13px; }
  .ae-parameter output { color: var(--ae-muted); font: 500 12px var(--ae-font-mono); }
  .ae-parameter input { display: block; width: 100%; grid-column: 1/-1; height: 15px; margin: 0; accent-color: var(--ae-accent); cursor: pointer; }
  .ae-gpu { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-top: 14px; margin-top: 16px; border-top: 1px solid var(--ae-line); }
  .ae-gpu-state, .ae-gpu button { font-size: 12px; }
  .ae-gpu-state { display: inline-flex; align-items: center; gap: 7px; color: var(--ae-muted); }
  .ae-gpu-state::before { content: ''; width: 6px; height: 6px; background: var(--ae-accent); border-radius: 50%; }
  .ae-gallery-tools, .ae-categories, .ae-search { display: flex; align-items: center; }
  .ae-gallery-tools { justify-content: space-between; flex-wrap: wrap; gap: 12px; border-block: 1px solid var(--ae-line); padding-block: 12px; }
  .ae-categories { flex-wrap: wrap; gap: 6px; }
  .ae-categories button { font-size: 13px; }
  .ae-search { gap: 8px; padding: 6px 12px; border: 1px solid var(--ae-line); border-radius: var(--ae-radius); color: var(--ae-muted); background: var(--ae-surface); }
  .ae-search input { padding: 3px; width: 200px; border: 0; background: transparent; font-size: 13px; color: var(--ae-ink); }
  .ae-site ::placeholder { color: var(--ae-muted); opacity: 1; }
  .ae-site .ae-result-count { margin: 13px 0; font: 500 11px/1.6 var(--ae-font-mono); color: var(--ae-muted); }
  .ae-case-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: var(--ae-gap); }
  .ae-case-grid article { min-width: 0; }
  .ae-site button.ae-case { position: relative; padding: 0; display: grid; width: 100%; height: 100%; text-align: left;
    border-color: var(--ae-line); background: var(--ae-surface); border-radius: 0; }
  .ae-site button.ae-case:hover { border-color: var(--ae-accent); }
  .ae-case-art { display: block; width: 100%; height: auto; border-bottom: 1px solid var(--ae-line); background: var(--ae-drawing); }
  .ae-art-marina { background: #102629; } .ae-art-serpentine { background: #241d29; }
  .ae-art-seed { background: #29231e; } .ae-art-borderless { background: #1b172b; } .ae-art-future { background: #16251f; }
  .ae-case-copy { display: grid; gap: 7px; padding: 17px 40px 18px 17px; }
  .ae-case-copy strong { font: 650 clamp(17px,1.42vw,23px)/1.3 var(--ae-font-display); letter-spacing: -.035em; }
  .ae-case-meta { color: var(--ae-muted); font: 500 11px/1.65 var(--ae-font-mono); }
  .ae-case-meta span { margin: 0 4px; }
  .ae-case-arrow { position: absolute; right: 16px; bottom: 20px; color: var(--ae-accent); }
  .ae-empty { grid-column: 1/-1; text-align: center; padding: 30px; border: 1px dashed var(--ae-line); }
  .ae-empty button { margin-top: 12px; }
  .ae-process { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: var(--ae-gap); }
  .ae-process li { padding-block: 14px; border-top: 1px solid var(--ae-line); }
  .ae-process li > span { color: var(--ae-accent); font: 600 11px/1.5 var(--ae-font-mono); letter-spacing: .06em; }
  .ae-site .ae-process h3 { margin: 10px 0 7px; }
  .ae-process p { color: var(--ae-muted); font-size: 14px; }
  .ae-commission-grid { display: grid; grid-template-columns: minmax(0,.85fr) minmax(0,1.15fr); gap: var(--ae-gap); border-top: 1px solid var(--ae-line); margin-top: 34px; padding-top: 42px; }
  .ae-commission-grid form { display: grid; gap: 16px; padding: 22px; border: 1px solid var(--ae-line); background: var(--ae-surface); }
  .ae-form-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
  .ae-commission-grid form label { display: grid; min-width: 0; gap: 5px; font-size: 13px; }
  .ae-commission-grid :is(input,select,textarea), .ae-cmd-search { width: 100%; padding: 8px 10px; color: var(--ae-ink); background: var(--ae-elevated); border: 1px solid var(--ae-line); border-radius: var(--ae-radius); }
  .ae-commission-grid textarea { resize: vertical; }
  .ae-commission-grid form .ae-actions { margin: 0; }
  .ae-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; padding-block: 26px; color: var(--ae-muted); font-size: 12px; }
  .ae-footer strong { font: 700 14px var(--ae-font-display); letter-spacing: .07em; color: var(--ae-ink); }
  .ae-footer a { margin-left: auto; }
  .ae-dialog { color: var(--ae-ink); background: var(--ae-surface); width: min(560px,calc(100vw - 34px)); padding: clamp(16px,2.8vw,32px);
    max-height: min(84dvh,820px); overflow: auto; border: 1px solid var(--ae-line); border-radius: var(--ae-radius); }
  .ae-dialog::backdrop { background: rgba(5,12,21,.72); }
  .ae-dialog-head { display: flex; align-items: start; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
  .ae-dialog-head button { flex: none; font-size: 13px; }
  .ae-dialog-head h2 { font-size: clamp(23px,2.8vw,37px); }
  .ae-dialog-head .ae-kicker { margin-bottom: 6px; }
  .ae-dialog .ae-command-list { margin-top: 14px; }
  .ae-command-list li + li { border-top: 1px solid var(--ae-line); }
  .ae-command-list button { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; padding: 10px 5px; text-align: left;
    border: none; background: transparent; border-radius: 0; }
  .ae-command-list button:hover { color: var(--ae-accent); }
  .ae-command-list small { display: inline-flex; flex: none; align-items: center; gap: 8px; font: 11px var(--ae-font-mono); color: var(--ae-muted); }
  .ae-case-detail dl { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; margin-block: 16px; }
  .ae-case-detail :is(dt,.ae-credit) { color: var(--ae-muted); font-size: 12px; }
  .ae-case-detail dd { margin-top: 3px; font-family: var(--ae-font-mono); }
  .ae-case-detail .ae-credit { margin-top: 12px; }
  .ae-toast { position: absolute; bottom: 18px; inset-inline-end: var(--ae-gutter); pointer-events: none; }
  .ae-toast:not(:empty) { bottom: 68px; color: var(--ae-ink); background: var(--ae-elevated); border: 1px solid var(--ae-line); padding: 7px 12px; border-radius: var(--ae-radius); }
  .ae-stage[data-layout="compact"] { max-width: 1160px; }
  .ae-stage[data-layout="compact"] .ae-cover { padding-top: 28px; }
  .ae-stage[data-layout="compact"] .ae-manifesto h1 { font-size: clamp(55px,6vw,88px); }
  .ae-stage[data-layout="compact"] .ae-chapter { padding-block: 32px; }
  .ae-stage[data-layout="compact"] .ae-indicators { margin-top: 22px; }
  .ae-stage[data-layout="matrix"] .ae-cover { padding-top: 32px; }
  .ae-stage[data-layout="matrix"] .ae-cover-grid { grid-template-columns: minmax(0,1fr) minmax(0,.88fr); }
  .ae-stage[data-layout="matrix"] .ae-indicators { margin-top: 25px; }
  @media (min-width:1100px) {
    .ae-stage[data-layout="matrix"] { grid-template-columns: repeat(2,minmax(0,1fr)); column-gap: var(--ae-gap); }
    .ae-stage[data-layout="matrix"] :is(.ae-cover,#commission) { grid-column: 1/-1; }
    .ae-stage[data-layout="matrix"] :is(#sculpture,#projects) .ae-section-head { display: grid; gap: 12px; }
    .ae-stage[data-layout="matrix"] .ae-studio-grid { grid-template-columns: minmax(0,1fr); }
    .ae-stage[data-layout="matrix"] .ae-case-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
    .ae-stage[data-layout="matrix"] .ae-chapter { padding-block: 38px; }
  }
  @media (max-width:1030px) {
    .ae-nav-inner { grid-template-columns: minmax(0,1fr) auto; gap: 12px; padding-block: 12px; }
    .ae-nav nav { grid-column: 1 / -1; grid-row: 2; justify-content: start; border-top: 1px solid var(--ae-line); padding-top: 4px; gap: 20px; }
    .ae-cover-grid { grid-template-columns: minmax(0,.92fr) minmax(0,1fr); }
    .ae-manifesto h1 { font-size: clamp(52px,7.9vw,82px); }
    .ae-studio-grid { grid-template-columns: minmax(0,1.12fr) minmax(260px,.88fr); }
    .ae-case-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .ae-section-head > p { max-width: 20em; }
  }
  @media (max-width:700px) {
    .ae-nav-inner { gap: 6px; }
    .ae-brand { width: fit-content; }
    .ae-appearance button.ae-icon { width: 27px; }
    .ae-nav nav { gap: 16px; flex-wrap: wrap; }
    .ae-cover-grid, .ae-stage[data-layout="matrix"] .ae-cover-grid, .ae-studio-grid, .ae-commission-grid { grid-template-columns: minmax(0,1fr); }
    .ae-manifesto h1 { font-size: clamp(62px,12vw,84px); }
    .ae-section-head { display: grid; gap: 12px; }
    .ae-section-head > p { max-width: 100%; }
    .ae-site .ae-actions { margin-top: 16px; }
    .ae-indicators { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .ae-metric, .ae-readout { padding: 12px; }
    .ae-metric:nth-child(3), .ae-readout { border-top: 1px solid var(--ae-line); }
    .ae-metric:nth-child(3) { border-left: 0; padding-left: 0; }
    .ae-process { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .ae-commission-grid { padding-top: 28px; }
    .ae-gallery-tools { align-items: stretch; }
    .ae-search, .ae-search input { flex: 1; }
    .ae-plate-label { padding-inline: 10px; }
    .ae-stage[data-layout="matrix"] .ae-chapter { padding-block: 34px; }
    .ae-stage[data-layout="compact"] { padding-inline: max(12px,3vw); }
  }
  @media (max-width:480px) {
    .ae-case-grid { grid-template-columns: minmax(0,1fr); }
    .ae-form-grid { grid-template-columns: minmax(0,1fr); }
    .ae-commission-grid form { padding: 15px; }
    .ae-categories button { padding: 6px 8px; }
    .ae-case-detail dl { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  .ae-site :is(button,.ae-link) { transition: border-color var(--ae-flip-duration) var(--ae-ease); }
  @media (prefers-reduced-motion: reduce) {
    .ae-site *, .ae-site *::before, .ae-site *::after { animation-duration: 0s; transition-duration: 0s; scroll-behavior: auto; }
  }
  .ae-site[data-reduced-motion="true"] *, html[data-reduced-motion="true"] .ae-site * { animation-duration: 0s; transition-duration: 0s; scroll-behavior: auto; }
}
`;
