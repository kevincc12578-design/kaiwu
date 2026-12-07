import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { ATELIER_THEME_CSS } from './atelier-theme.js';

export const ATELIER_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  body:has(.at-workspace) { background-color: var(--at-canvas); }
  .at-workspace, .at-workspace *, .at-workspace *::before, .at-workspace *::after { box-sizing: border-box; }
  .at-workspace :where(h1, h2, h3, p, dl, dd, figure) { margin: 0; }
  .at-workspace :where(button, input, select) { font: inherit; color: inherit; }
  .at-workspace button { cursor: pointer; }
  .at-workspace svg { display: block; flex: none; }
}
${ATELIER_THEME_CSS}
@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .at-workspace {
    --kw-bg: var(--at-canvas);
    --kw-surface: var(--at-paper);
    --kw-surface-elevated: var(--at-wash);
    --kw-border: var(--at-edge);
    --kw-ink: var(--at-ink);
    --kw-ink-muted: var(--at-muted);
    --kw-accent: var(--at-cinnabar);
    --kw-accent-ink: var(--at-paper);
    --kw-font-sans: var(--at-font-body);
    --kw-font-mono: var(--at-font-number);
    --kw-dock-dur: 200ms;
    --at-main-fill: color-mix(in srgb, var(--at-paper) 78%, transparent);
    --at-paper-light: color-mix(in srgb, var(--at-paper) 90%, #FFF3D7);
    --at-rail-finish: linear-gradient(163deg, #FFFFFF12, transparent 45%, #17101935);
    --at-sprint-finish: linear-gradient(127deg, color-mix(in srgb, var(--at-lacquer) 84%, #CB6F4D), var(--at-lacquer) 51%, #372526 100%);
    --at-clay-finish: linear-gradient(139deg, color-mix(in srgb, var(--at-lacquer) 74%, #C07857), var(--at-lacquer));
    --at-ambient: linear-gradient(124deg, var(--at-canvas), color-mix(in srgb, var(--at-canvas) 83%, var(--at-rose)));
    --at-ceramic-edge: color-mix(in srgb, var(--at-paper) 76%, var(--at-edge));
    position: relative;
    isolation: isolate;
    display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start;
    gap: var(--at-gap); min-height: 100dvh; width: 100%; max-width: 1632px; min-width: 0;
    padding: 16px; margin-inline: auto;
    background-color: var(--at-canvas);
    color: var(--at-ink); font: 500 14px/1.5 var(--at-font-body); overflow-wrap: anywhere;
  }
  .at-workspace::before {
    content: ''; position: fixed; inset: 0; z-index: -1; pointer-events: none;
    background: var(--at-ambient);
  }
  .at-workspace[data-theme="dark"] { --at-paper-light: color-mix(in srgb, var(--at-paper) 91%, var(--at-bronze)); }
  .at-workspace[data-theme="light"][data-palette="warm-jade"] {
    --at-main-fill: #FBF0DFBB;
    --at-rail-finish: linear-gradient(163deg, #6A3836E8 0%, #502A2BF4 38%, #3C2329F1 100%);
    --at-sprint-finish: linear-gradient(127deg, #853E2B 0%, #6F3428 51%, #4B2625 100%);
    --at-clay-finish: linear-gradient(139deg, #934932, #6B2C25);
    --at-ceramic-edge: #FFFDF4;
    --at-ambient:
      repeating-linear-gradient(124deg, transparent 0 8%, #FFF0D935 10%, #FFF7E95F 13%, transparent 16% 26%),
      radial-gradient(ellipse at 84% 2%, #FFF9E0, #F9DAB285 30%, transparent 58%),
      radial-gradient(ellipse at 94% 88%, #DDA38CBD, transparent 62%),
      radial-gradient(ellipse at 29% 50%, #F7E8C8, transparent 64%),
      radial-gradient(ellipse at 0% 100%, #C87562, #E1B197 60%, var(--at-canvas));
  }
  .at-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .at-dock.kw-rg-dock {
    --kw-dock-bg: color-mix(in srgb, var(--at-lacquer) 82%, transparent);
    --kw-dock-low-gpu-bg: var(--at-lacquer);
    --kw-dock-ink: var(--at-lacquer-ink);
    --kw-dock-ink-muted: var(--at-gold);
    --kw-dock-active-ink: var(--at-lacquer-ink);
    --kw-dock-border: color-mix(in srgb, var(--at-lacquer) 25%, var(--at-edge));
    --kw-dock-active-border: color-mix(in srgb, var(--at-lacquer) 45%, var(--at-gold));
    --kw-dock-hover-bg: color-mix(in srgb, var(--at-lacquer) 93%, var(--at-gold));
    --kw-dock-active-bg: color-mix(in srgb, var(--at-lacquer) 88%, var(--at-gold));
    --kw-dock-backplate-bg: linear-gradient(115deg, #fff5d911, #fff5d904);
    --kw-dock-tip-bg: var(--at-lacquer); --kw-dock-tip-ink: var(--at-lacquer-ink);
    --kw-dock-focus-ring: var(--at-gold);
    --kw-dock-w-expanded: var(--at-dock-width); --kw-dock-w-collapsed: 76px;
    --kw-dock-radius: 23px; --kw-dock-blur: 12px;
    --kw-dock-shadow: inset 0 1px 0 #FFE4CA50, 0 10px 30px #65382E30;
    position: sticky; inset-block-start: 16px; min-block-size: calc(100dvh - 32px);
    z-index: 1; gap: 8px; padding: 20px 13px 14px;
    background-image: repeating-radial-gradient(ellipse at 2% 110%, transparent 0 27px, #F5C4A012 28px 29px, transparent 31px 42px),
      radial-gradient(ellipse at 0 0, #A7645559, transparent 58%), var(--at-rail-finish);
  }
  .at-workspace[data-theme="light"][data-palette="warm-jade"] .at-dock { --kw-dock-border: #E5BAA4; }
  .at-dock .kw-rg-dock-header { position: relative; display: flex; padding-inline: 4px; }
  .at-dock .kw-rg-dock-brand { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px 9px; }
  .at-rail-caption { grid-column: 1 / -1; padding: 15px 35px 8px 0; border-block-start: 1px solid #FFDABA36; color: #EFD2BE; font-size: 11px; letter-spacing: .08em; }
  .at-mark { display: grid; flex: none; place-items: center; width: 41px; height: 44px;
    border: 1px solid #FFCFAD; border-radius: 11px; color: #673426;
    background-color: #F4C99D; background-image: linear-gradient(147deg, #FFE2BD, #E7AD82 80%);
    box-shadow: 0 4px 10px #27161950, inset 0 1px 0 #FFF5D6; }
  .at-brand strong { display: block; font: 700 21px/1.18 var(--at-font-display); }
  .at-brand small { display: block; margin-block-start: 4px; font: 650 9px/1.3 var(--at-font-body); color: #FFE1C6; }
  .at-dock .kw-rg-dock-toggle {
    position: absolute; inset: auto 4px 0 auto; min-width: 32px; min-height: 32px; padding: 0;
    border-color: #FFD8B535; border-radius: 8px; background: #F8C7A611;
  }
  .at-dock[data-collapsed="true"] .kw-rg-dock-brand { display: flex; justify-content: center; }
  .at-dock[data-collapsed="true"] .at-rail-caption { display: none; }
  .at-dock[data-collapsed="true"] .kw-rg-dock-toggle { position: static; }
  .at-dock .kw-rg-dock-nav { gap: 5px; }
  .at-dock .kw-rg-dock-group { gap: 5px; }
  .at-dock .kw-rg-dock-group-title { font-size: 11px; letter-spacing: .12em; padding-bottom: 4px; }
  .at-dock .kw-rg-dock-route { gap: 12px; padding-inline: 12px; min-height: 45px; font-size: 13px; }
  .at-dock .kw-rg-dock-route[aria-current="page"] { box-shadow: inset 2px 0 0 var(--at-gold); }
  .at-dock .kw-rg-dock-footer { display: grid; gap: 12px; margin-block-start: auto; }
  .at-reminder, .at-profile { display: flex; align-items: center; gap: 10px; min-width: 0; width: 100%; text-align: start;
    background: transparent; border: 0; color: var(--at-lacquer-ink); padding: 6px; }
  .at-reminder { padding: 9px 10px; border: 1px solid #FFD2AB36; border-radius: 11px; background: #351B2157; font-size: 11px; }
  .at-profile { padding: 12px 3px 1px; border-block-start: 1px solid #FFD8BB36; }
  .at-dock[data-collapsed="true"] .at-reminder strong { display: none; }
  .at-dock .kw-rg-dock-footer strong, .at-dock .kw-rg-dock-footer small { display: block; }
  .at-dock .kw-rg-dock-footer small { font-size: 11px; color: var(--at-gold); }
  .at-portrait { flex: none; width: 34px; height: auto; aspect-ratio: 1; border: 1px solid var(--at-gold); border-radius: 50%; }
  .at-dock[data-collapsed="true"] :is(.at-reminder, .at-profile) { justify-content: center; }

  .at-stage { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-areas: "heading" "daybook" "metrics" "analysis";
    align-content: start; gap: var(--at-gap); width: 100%; min-width: 0; }
  .at-main-glass {
    min-block-size: calc(100dvh - 32px); padding: 20px clamp(16px, 2.1vw, 31px) 32px;
    border: 1px solid var(--at-edge); border-block-start-color: var(--at-ceramic-edge); border-radius: 25px;
    background-color: var(--at-main-fill);
    background-image: radial-gradient(ellipse at 79% 0%, color-mix(in srgb, var(--at-paper-light) 75%, transparent), transparent 60%),
      linear-gradient(147deg, color-mix(in srgb, var(--at-paper-light) 72%, transparent), #F9E8D819 58%, #F3DCCC1A);
    box-shadow: inset 0 1px 0 var(--at-ceramic-edge), 0 12px 38px #784C3530;
  }
  .at-workspace[data-theme="dark"] .at-main-glass { background-image: radial-gradient(ellipse at 79% 0%, var(--at-paper-light), transparent 65%); }
  .at-stage[data-layout="focus"] { grid-template-areas: "heading" "analysis" "daybook" "metrics"; }
  .at-stage[data-layout="compact"] { grid-template-areas: "heading" "metrics" "daybook" "analysis"; gap: 10px; }
  .at-stage:not([data-route="overview"]) { grid-template-areas: "heading" "page"; }
  .at-topbar { grid-area: heading; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 10px;
    min-width: 0; padding: 1px 0 3px; }
  .at-mast { min-width: 0; }
  .at-mast h1 { font: 700 clamp(30px, 3.2vw, 40px)/1.12 var(--at-font-display); letter-spacing: -.045em; }
  .at-date-line { display: flex; align-items: center; gap: 8px; margin-block-end: 3px; color: var(--at-muted); font-size: 12px; font-weight: 650; letter-spacing: .055em; }
  .at-date-line svg { color: var(--at-bronze); }
  .at-tools, .at-inline, .at-sprint-actions, .at-chart-foot, .at-legend, .at-form-actions {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  }
  .at-tools { justify-content: flex-end; }
  .at-button, .at-icon, .at-command {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--at-edge);
    background-color: var(--at-paper); color: var(--at-bronze); border-radius: 9px; padding: 7px 11px;
    background-image: linear-gradient(var(--at-paper-light), var(--at-wash));
    min-height: 34px; font: 650 12px/1.4 var(--at-font-body);
  }
  .at-button:hover, .at-icon:hover, .at-command:hover { border-color: var(--at-bronze); }
  .at-icon { width: 33px; padding: 5px; }
  .at-tools :is(.at-button, .at-command) { min-block-size: 38px; padding-inline: 11px; }
  .at-command kbd { padding: 0 4px; border: 1px solid var(--at-edge); border-radius: 4px; background: var(--at-wash); color: var(--at-muted); white-space: nowrap; font: 500 11px/1.5 var(--at-font-body); }
  .at-primary { border-color: var(--at-cinnabar); background: var(--at-cinnabar); color: var(--at-paper); box-shadow: inset 0 1px 0 #F7BC9663, 0 3px 8px #67382930; }
  .at-workspace[data-theme="light"] .at-primary { background-image: linear-gradient(160deg, #AE654844, #4F221D33); }
  .at-replay-light {
    position: absolute; inset: 0; z-index: 3; pointer-events: none;
    background: linear-gradient(108deg, transparent 38%, #F9DB8B4D 51%, transparent 62%) 100% 0 / 200% 100%;
    animation: at-refract 200ms var(--at-ease) both;
  }
  @keyframes at-refract { to { background-position: 0 0; opacity: 0; } }
  .at-daybook, .at-analysis { display: grid; align-items: stretch; gap: var(--at-gap); min-width: 0; }
  .at-daybook { grid-area: daybook; grid-template-columns: minmax(0, 1.52fr) minmax(0, 1fr); }
  .at-analysis { grid-area: analysis; grid-template-columns: minmax(0, 1.64fr) minmax(0, 1fr); }
  .at-stage[data-layout="focus"] .at-analysis { grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); }
  .at-stage[data-layout="compact"] :is(.at-daybook, .at-analysis, .at-metrics) { gap: 10px; }
  .at-card, .at-dialog { min-width: 0; padding: clamp(15px, 1.55vw, 22px); border: 1px solid var(--at-edge);
    border-block-start-color: var(--at-ceramic-edge);
    border-radius: var(--at-panel-radius); background-color: var(--at-paper);
    background-image: linear-gradient(147deg, var(--at-paper-light), transparent 76%);
    box-shadow: inset 0 1px 0 #FFF9E43B, 0 6px 16px #804C3613; }
  .at-card h2, .at-dialog h2 { font: 700 clamp(19px, 1.75vw, 25px)/1.24 var(--at-font-display); letter-spacing: -.04em; }
  .at-card-head, .at-page-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .at-meta, .at-mix-total, .at-person small, .at-settings small { color: var(--at-muted); font-size: 12px; }
  .at-meta { margin-top: 4px; }
  .at-sprint {
    position: relative; isolation: isolate; overflow: clip; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.11fr);
    align-items: center; gap: 5px; min-height: 312px; padding: clamp(18px, 1.55vw, 22px);
    border-start-start-radius: 29px; background-color: var(--at-lacquer); color: var(--at-lacquer-ink);
    border-color: color-mix(in srgb, var(--at-gold) 34%, var(--at-lacquer)); border-block-start-color: #C79171;
    background-image: radial-gradient(ellipse at 97% -24%, #D7956EAC, transparent 62%),
      radial-gradient(ellipse at 53% 108%, #A25336C9, transparent 56%), var(--at-sprint-finish);
    box-shadow: inset 0 1px 0 #FFD6AD38, 0 8px 18px #6836252C;
  }
  .at-hero-grain {
    position: absolute; inset: 0; z-index: -1; pointer-events: none; border-radius: inherit;
    background-image: repeating-radial-gradient(ellipse at 92% -34%, transparent 0 23px, #FFD59E22 24px 25px, transparent 26px 38px),
      linear-gradient(111deg, transparent 30%, #FFC28912 60%, #FFE9AC26 62%, transparent 64%);
    mask-image: linear-gradient(97deg, transparent 22%, #000 66%);
  }
  .at-quarter { display: flex; align-items: center; gap: 8px; color: #FFE4BC; font-size: 11px; font-weight: 650; letter-spacing: .1em; }
  .at-line { width: 19px; height: 1px; background: currentColor; }
  .at-sprint h2 { margin: 11px 0 8px; font: 700 clamp(32px, 4.1vw, 52px)/1.15 var(--at-font-display); letter-spacing: -.065em; }
  .at-sprint-stat { font-size: 12px; }
  .at-sprint-actions { margin-top: 19px; gap: 7px; }
  .at-on-lacquer { background: var(--at-lacquer-ink); color: var(--at-lacquer); border-color: var(--at-gold); }
  .at-link { border: 1px solid #F3C4A56E; border-radius: 9px; background: #4E241B43; padding: 7px 11px; min-block-size: 34px; color: var(--at-lacquer-ink); font-size: 12px; font-weight: 650; }
  .at-link:hover { background: #4C241BA1; }
  .at-orbit-visual { min-inline-size: 0; inline-size: min(100%, 277px); margin-inline: auto; }
  .at-orrery { position: relative; inline-size: 100%; aspect-ratio: 278 / 238; color: var(--at-lacquer-ink); }
  .at-orrery > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .at-orbit-reading { position: absolute; inset: 50% auto auto 50%; inline-size: 47%; transform: translate(-50%, -48%); text-align: center; }
  .at-orbit-reading strong { display: block; font: 400 clamp(28px, 4vw, 49px)/1.02 var(--at-font-number); letter-spacing: -.045em; }
  .at-orbit-reading span { display: block; margin-block-start: 4px; font-size: 10px; letter-spacing: .14em; }
  .at-orbit-key { display: flex; gap: 4px 13px; flex-wrap: wrap; justify-content: center; color: #FFE0C1; font-size: 10px; }
  .at-orbit-key span { display: flex; align-items: center; gap: 5px; }
  .at-orbit-key span::before { content: ''; inline-size: 12px; block-size: 2px; border-radius: 5px; background: #F6C597; }
  .at-orbit-key span + span::before { background: #DF9673; }
  .at-orbit-person { position: absolute; z-index: 1; display: grid; place-items: center; padding: 2px; transform: translate(-50%, -50%);
    inline-size: clamp(26px, 15.5%, 40px); aspect-ratio: 1; border: 1px solid #EFC29D; border-radius: 50%; background: #885142;
    box-shadow: 0 3px 9px #391D215E, inset 0 1px 0 #FFF0CD66; }
  .at-orbit-person:hover { border-color: #FFF0D1; }
  .at-orbit-person .at-portrait { inline-size: 100%; }
  .at-orbit-person[data-station="0"] { left: 19.4%; top: 25%; }
  .at-orbit-person[data-station="1"] { left: 72.5%; top: 15%; }
  .at-orbit-person[data-station="2"] { left: 90.2%; top: 47%; }
  .at-orbit-person[data-station="3"] { left: 75.3%; top: 80%; }
  .at-orbit-person[data-station="4"] { left: 21.9%; top: 82%; }
  .at-calendar { display: flex; flex-direction: column; }
  .at-calendar .at-card-head { align-items: start; }
  .at-calendar .at-icon { width: 30px; min-height: 30px; }
  .at-calendar .at-inline { gap: 4px; }
  .at-week {
    display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); margin: 13px 0 12px; padding: 3px;
    border: 1px solid var(--at-edge); border-radius: 10px; background: var(--at-wash);
  }
  .at-week button { position: relative; display: grid; align-content: center; justify-items: center; gap: 2px; min-height: 45px;
    border: 0; border-radius: 6px; padding: 3px 0 6px; background: transparent; color: var(--at-muted); }
  .at-week button[aria-pressed="true"] { background-color: var(--at-cinnabar); color: var(--at-paper); box-shadow: inset 0 1px 0 #FFF5, 0 2px 5px #64342421; }
  .at-workspace[data-theme="light"] .at-week button[aria-pressed="true"] { background-image: linear-gradient(145deg, #D589654D, transparent 80%); }
  .at-week small { font-size: 10px; }
  .at-week b { font: 400 18px/1.1 var(--at-font-number); }
  .at-week button[data-scheduled="true"]::after { position: absolute; bottom: 3px; content: ''; background: currentColor; border-radius: 50%; width: 3px; height: 3px; }
  .at-agenda { display: grid; align-content: start; gap: 6px; min-block-size: 95px; }
  .at-agenda > button { width: 100%; display: flex; align-items: center; gap: 11px; text-align: start; color: var(--at-ink);
    min-block-size: 49px; padding: 5px 8px; border: 1px solid var(--at-edge); border-inline-start: 2px solid var(--at-cinnabar); border-radius: 8px; background: var(--at-paper); }
  .at-agenda time { flex: 0 0 38px; color: var(--at-bronze); font-size: 11px; font-weight: 700; }
  .at-agenda button > span { flex: 1; }
  .at-agenda strong, .at-agenda small { display: block; }
  .at-agenda strong { font-size: 11.5px; }
  .at-agenda small, .at-calendar-foot { color: var(--at-muted); font-size: 11px; }
  .at-calendar-foot { margin-block-start: auto; }
  .at-metrics { grid-area: metrics; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--at-gap); }
  .at-metric { min-block-size: 122px; padding: 15px var(--panel-pad, 22px) 12px; }
  .at-metric h3 { display: flex; align-items: center; gap: 6px; color: var(--at-muted); font: 680 12px/1.5 var(--at-font-body); }
  .at-metric h3 svg { color: var(--at-bronze); }
  .at-readout { --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none;
    --kw-ink: var(--at-ink); display: grid; align-content: center; min-block-size: 46px; }
  .at-reel-parts { display: flex; align-items: baseline; pointer-events: none; }
  .at-reel-parts > [data-glyph-value] { flex: 0 0 auto; width: auto !important; padding: 0 !important; border: 0 !important; }
  .at-reel-parts > [data-glyph-value] > header { display: none !important; }
  .at-reel-parts > [data-glyph-value] > div { min-height: 0 !important; padding: 0 !important; border: 0 !important; }
  .at-readout .kw-egr-readout { font-weight: 400 !important; margin-inline-end: auto; white-space: nowrap; }
  .at-metric-foot { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 10.5px; color: var(--at-muted); }
  .at-metric-foot b { color: var(--at-jade); background: color-mix(in srgb, var(--at-jade) 12%, var(--at-paper)); padding: 1px 6px; border-radius: 99px; }
  .at-spark { width: min(29%, 66px); height: 24px; color: var(--at-bronze); }
  .at-spark-clay {
    background-color: var(--at-lacquer);
    background-image: radial-gradient(ellipse at 96% 3%, #BC7957A8, #B46B4730 52%, transparent 76%), var(--at-clay-finish);
    border-color: #9D6147; border-block-start-color: #D7A584;
    box-shadow: inset 0 1px 0 #F3BA876A, 0 6px 16px #804C362D;
  }
  .at-spark-clay :is(h3, h3 svg) { color: #FFE9CC; }
  .at-spark-clay .at-readout { --kw-ink: #FFF6E6; }
  .at-spark-clay .at-spark { color: #FFD5A2; }
  .at-revenue .kw-rg-dock-segments { --kw-dock-hover-bg: var(--at-wash); --kw-dock-segment-bg: var(--at-paper);
    --kw-dock-ink-muted: var(--at-muted); --kw-dock-active-ink: var(--at-cinnabar); --kw-dock-border: var(--at-edge);
    border-radius: 9px; font-size: 11px; }
  .at-revenue .kw-rg-dock-segment { min-height: 27px; padding-inline: 7px; }
  .at-chart-summary { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 8px 12px; margin-block-start: 16px; }
  .at-chart-summary > div:first-child { display: grid; color: var(--at-muted); font-size: 12px; font-weight: 650; }
  .at-chart-summary strong { color: var(--at-ink); font: 400 32px/1.08 var(--at-font-number); letter-spacing: -.045em; }
  .at-plot { display: grid; grid-template-columns: 29px minmax(0, 1fr); gap: 7px; margin-top: 10px; }
  .at-axis { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; padding-bottom: 21px; }
  .at-axis, .at-bar-group { font: 500 11px/1.4 var(--at-font-body); color: var(--at-muted); }
  .at-bars { display: flex; height: 134px; }
  .at-bar-group { flex: 1; min-width: 0; padding: 0; background: transparent; border: 0;
    display: grid; grid-template-rows: minmax(0, 1fr) 21px; justify-items: stretch; align-items: stretch; }
  .at-bar-group > span:last-child { text-align: center; padding-top: 4px; white-space: nowrap; }
  .at-pair { display: flex; align-items: end; justify-content: center; gap: 4px; border-block-end: 1px solid var(--at-edge);
    background: repeating-linear-gradient(to top, color-mix(in srgb, var(--at-edge) 64%, transparent) 0 1px, transparent 1px 25%); }
  .at-pair i { width: min(29%, 18px); border-radius: 4px 4px 0 0; background: linear-gradient(163deg, #CA825D, #A24F3C 80%); transition: height 200ms var(--at-ease); }
  .at-pair i + i { background: linear-gradient(162deg, #A8B598, #6E876F); }
  .at-workspace[data-theme="dark"] .at-pair i { background: var(--at-cinnabar); }
  .at-workspace[data-theme="dark"] .at-pair i + i { background: var(--at-mist); }
  .at-chart-foot { justify-content: space-between; margin-top: 7px; color: var(--at-muted); font-size: 11px; font-weight: 650; }
  .at-chart-foot .at-button { min-height: 28px; padding: 4px 8px; font-size: 11px; }
  .at-legend { color: var(--at-muted); font-size: 12px; gap: 17px; }
  .at-legend span { display: flex; align-items: center; gap: 6px; }
  .at-legend i, .at-mix-keys i { width: 8px; height: 8px; border-radius: 2px; background: var(--at-cinnabar); }
  .at-legend span + span i { background: var(--at-jade); }
  .at-mix-body { display: grid; grid-template-columns: minmax(80px, .92fr) minmax(110px, 1fr); align-items: center; gap: 14px; margin: 15px 0 17px; }
  .at-donut { display: grid; place-items: center; width: 100%; max-width: 166px; justify-self: center; }
  .at-donut > * { grid-area: 1 / 1; }
  .at-donut svg { width: 100%; height: auto; }
  .at-donut > div { display: grid; gap: 3px; text-align: center; }
  .at-donut b { font: 400 clamp(20px, 2.35vw, 36px)/1.1 var(--at-font-number); }
  .at-donut small { color: var(--at-muted); font-size: 10px; }
  .at-mix-keys { display: grid; gap: 2px; }
  .at-mix-keys button { display: grid; align-items: center; grid-template-columns: 8px 1fr auto; gap: 6px;
    text-align: start; font-size: 12px; border: 0; border-radius: 5px; padding: 5px 3px; background: transparent; }
  .at-mix-keys button[aria-pressed="true"] { background: var(--at-wash); box-shadow: inset 0 0 0 1px var(--at-edge); }
  .at-mix-keys b { font-family: var(--at-font-display); font-size: 14px; }
  .at-mix-total { display: flex; justify-content: space-between; align-items: baseline; border-top: 1px solid var(--at-edge); padding-top: 9px; }
  .at-mix-total strong { color: var(--at-ink); font: 600 16px var(--at-font-display); }

  .at-page { grid-area: page; display: grid; align-content: start; gap: var(--at-gap); min-width: 0; }
  .at-page-head { flex-wrap: wrap; margin: 7px 0; }
  .at-page-head h2 { font: 600 28px/1.35 var(--at-font-display); }
  .at-page-head p { color: var(--at-muted); font-size: 13px; margin-top: 3px; }
  .at-workspace :where(input:not([type="checkbox"]), select) { min-width: 0; max-width: 100%; min-height: 35px;
    border: 1px solid var(--at-edge); border-radius: 7px; padding: 6px 9px; background: var(--at-paper); color: var(--at-ink); }
  .at-workspace input::placeholder { color: var(--at-muted); }
  .at-board, .at-team, .at-assets, .at-figures { display: grid; gap: var(--at-gap); grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .at-column { min-width: 0; padding: 13px; border-radius: var(--at-panel-radius); background: var(--at-wash); border: 1px solid var(--at-edge); }
  .at-column > h3 { display: flex; align-items: center; gap: 7px; padding: 3px 2px 12px; font-size: 15px; }
  .at-column > h3 span { margin-inline-start: auto; font-family: var(--at-font-display); }
  .at-column > h3 i { width: 8px; height: 8px; border-radius: 50%; background: var(--at-bronze); }
  .at-column[data-phase="1"] > h3 i { background: var(--at-cinnabar); }
  .at-column[data-phase="2"] > h3 i { background: var(--at-jade); }
  .at-slip { margin-bottom: 8px; padding: 13px; border: 1px solid var(--at-edge); border-radius: 11px; background: var(--at-paper); }
  .at-slip:last-child { margin-bottom: 0; }
  .at-slip-type { display: flex; justify-content: space-between; color: var(--at-bronze); font-size: 11px; }
  .at-title-button { display: block; padding: 7px 0 3px; border: 0; background: transparent; text-align: start; font: 600 16px var(--at-font-display); }
  .at-slip-controls { display: flex; justify-content: flex-end; gap: 8px; }
  .at-slip-controls button { display: inline-flex; align-items: center; border: 0; padding: 5px 0; color: var(--at-jade); background: transparent; font-size: 12px; }
  .at-figures small, .at-figures strong, .at-ledger-row :is(small,strong,span), .at-person small, .at-person strong, .at-asset :is(small,strong) { display: block; }
  .at-figures strong { font: 600 26px/1.5 var(--at-font-display); }
  .at-ledger-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(100px, .45fr) auto; align-items: center; gap: 14px;
    padding: 12px 0; border-bottom: 1px solid var(--at-edge); }
  .at-ledger-row:last-child, .at-settings > :last-child { border-bottom: 0; }
  .at-ledger-row small, .at-ledger-row span, .at-asset small { color: var(--at-muted); font-size: 12px; }
  .at-ledger-row b { font: 600 18px var(--at-font-display); }
  .at-person, .at-asset { text-align: start; }
  .at-person { display: grid; gap: 10px; }
  .at-person-line { display: flex; align-items: center; gap: 9px; }
  .at-person .at-portrait { width: 45px; border-color: var(--at-edge); }
  .at-person strong, .at-asset strong { font: 650 18px/1.5 var(--at-font-display); }
  .at-meter { height: 4px; background: var(--at-edge); border-radius: 3px; }
  .at-meter i { display: block; height: 4px; border-radius: 3px; background: var(--at-jade); }
  .at-asset { padding: 0; }
  .at-asset-sample { display: block; width: 100%; border-radius: var(--at-panel-radius) var(--at-panel-radius) 0 0; }
  .at-asset > span { display: grid; gap: 2px; padding: 13px 16px 16px; }
  .at-settings { max-width: 760px; }
  .at-settings > :is(label, div), .at-detail-rows > div { display: flex; gap: 14px; align-items: center; justify-content: space-between;
    border-bottom: 1px solid var(--at-edge); padding: 12px 0; }
  .at-settings small { display: block; }
  .at-settings input[type="checkbox"] { width: 20px; height: 20px; accent-color: var(--at-jade); }
  .at-dialog { color: var(--at-ink); width: min(470px, calc(100% - 28px)); max-height: min(82dvh, 720px); overflow-y: auto;
    margin: auto; padding: 22px; box-shadow: 0 23px 100px #20130c50; }
  .at-dialog::backdrop { background: #231a14a1; }
  .at-dialog .at-card-head { margin-bottom: 15px; }
  .at-dialog input[type="search"] { width: 100%; }
  .at-results { display: grid; gap: 4px; margin-top: 10px; }
  .at-results button { display: flex; align-items: center; gap: 12px; padding: 10px; border: 0; background: var(--at-wash); color: var(--at-ink);
    text-align: start; border-radius: 7px; }
  .at-results button > span { flex: 1; }
  .at-results :is(strong,small) { display: block; }
  .at-results small, .at-detail-rows dt { color: var(--at-muted); }
  .at-detail-rows dt { flex: none; }
  .at-detail-rows dd { text-align: end; }
  .at-detail-rows > div:last-child { border: 0; }
  .at-form, .at-form label { display: grid; gap: 6px; }
  .at-form { gap: 14px; }
  .at-form-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
  .at-form-actions { justify-content: flex-end; }
  .at-form [role="alert"] { color: var(--at-cinnabar); }
  .at-toast { position: fixed; inset: auto 18px 18px auto; z-index: 3; max-width: calc(100vw - 36px); border-radius: 10px;
    color: var(--at-lacquer-ink); background-color: var(--at-lacquer); pointer-events: none; }
  .at-toast:not(:empty) { padding: 10px 16px; box-shadow: 0 6px 16px #1f160c28; }

  @media (max-width: 1160px) {
    .at-dock.kw-rg-dock { --kw-dock-w-expanded: 169px; padding-inline: 9px; }
    .at-mark { width: 33px; height: 37px; }
    .at-brand strong { font-size: 17px; }
    .at-daybook, .at-analysis { grid-template-columns: minmax(0, 1.28fr) minmax(0, 1fr); }
    .at-sprint { padding: 19px; }
    .at-metric { padding-inline: 12px; }
    .at-mix-body { gap: 8px; }
  }
  @media (max-width: 980px) {
    .at-workspace { gap: 12px; }
    .at-brand small { font-size: 8px; }
    .at-topbar { align-items: start; }
    .at-tools { justify-content: start; }
    .at-tools :is(.at-button, .at-command) { min-height: 34px; }
    .at-metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .at-main-glass { padding-inline: 18px; }
    .at-daybook, .at-analysis, .at-stage[data-layout="focus"] .at-analysis { grid-template-columns: minmax(0, 1fr); }
    .at-sprint { min-height: 258px; }
    .at-revenue .at-card-head { flex-wrap: wrap; }
    .at-axis { font-size: 10px; }
    .at-board, .at-team, .at-assets { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media (max-width: 740px) {
    .at-workspace { grid-template-columns: minmax(0,1fr); padding: 10px; gap: 12px; --at-gap: 12px; }
    .at-main-glass { padding: 12px; border-radius: 17px; }
    .at-dock.kw-rg-dock { position: relative; inset-block-start: 0; min-block-size: 0; gap: 8px; padding: 9px; width: 100%; }
    .at-dock .kw-rg-dock-header, .at-dock[data-collapsed="true"] .kw-rg-dock-header { display: flex; flex: 1; flex-direction: row; }
    .at-dock .kw-rg-dock-header .kw-rg-dock-brand { display: flex; width: auto; padding: 0; border: 0; }
    .at-rail-caption { display: none; }
    .at-dock .kw-rg-dock-toggle { position: static; margin: 0; }
    .at-dock .kw-rg-dock-footer { order: 0; display: flex; width: auto; margin-block-start: 0; }
    .at-dock .kw-rg-dock-footer .kw-rg-dock-label, .at-dock .at-reminder { display: none; }
    .at-dock .at-profile { padding: 1px; border: 0; }
    .at-dock .kw-rg-dock-nav { width: 100%; order: 1; gap: 4px; }
    .at-dock .kw-rg-dock-group { flex: 1; gap: 2px; }
    .at-dock .kw-rg-dock-route { flex: 1; flex-direction: column; justify-content: center; gap: 2px; min-width: 0; min-height: 38px; padding: 4px 0; }
    .at-dock .kw-rg-dock-route .kw-rg-dock-icon { width: 16px; height: 16px; flex-basis: 16px; }
    .at-dock .kw-rg-dock-route .kw-rg-dock-label { flex: none; font-size: 10px; }
    .at-dock[data-collapsed="true"] .kw-rg-dock-route { min-height: 29px; }
    .at-dock .at-mark { width: 28px; height: 30px; }
    .at-dock .at-mark svg { width: 22px; }
    .at-brand strong { font-size: 16px; }
    .at-brand small { font-size: 10px; }
    .at-topbar { padding: 0 0 3px; }
    .at-sprint { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); min-height: 180px; padding: 18px; gap: 8px; }
    .at-sprint h2 { font-size: 30px; }
    .at-sprint-actions { margin-top: 15px; }
    .at-mix-body { grid-template-columns: .8fr 1fr; }
    .at-donut { max-width: 138px; }
    .at-card-head { flex-wrap: wrap; }
    .at-stage[data-layout="compact"] { gap: 8px; }
  }
  @media (max-width: 480px) {
    .at-mast p { font-size: 11px; line-height: 1.3; }
    .at-metrics { gap: 8px; }
    .at-metric { padding: 12px 10px 8px; }
    .at-metric-foot { flex-wrap: wrap; }
    .at-metric-foot .at-spark { width: 44px; }
    .at-sprint { grid-template-columns: minmax(0, 1fr); }
    .at-orbit-visual { max-inline-size: 244px; }
    .at-orbit-reading strong { font-size: 40px; }
    .at-readout .kw-egr-readout { font-size: clamp(24px, 7.6vw, 33px) !important; }
    .at-tools .at-button { padding-inline: 6px; }
    .at-tools .at-command { padding-inline: 6px; }
    .at-inline :is(input, select) { max-width: 100%; }
    .at-board, .at-team, .at-assets, .at-figures { grid-template-columns: minmax(0,1fr); }
    .at-ledger-row { grid-template-columns: minmax(0,1fr) auto; gap: 8px; }
    .at-ledger-row > .at-button { justify-self: start; grid-column: 1 / -1; }
    .at-bar-group { font-size: 9px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .at-workspace [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -3px; }
  .at-workspace :where(button,input,select):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .at-workspace[data-low-gpu="true"] :is(.at-card, .at-dialog, .at-dock, .at-toast) { box-shadow: none; backdrop-filter: none; }
  .at-workspace[data-reduced-motion="true"] .at-pair i { transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .at-workspace .at-pair i { transition: none; }
    .at-replay-light { display: none; }
  }
}
`;
