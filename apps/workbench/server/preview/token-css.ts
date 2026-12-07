import type { EUContractGraph } from '@kaiwu/core-contracts';
import { SEED_RECIPES } from '../../src/fixtures/seed-registry.js';

function formatAtomCssValue(value: unknown, unit: string | null): string {
  if (typeof value === 'number') {
    return unit && unit !== 'spring' ? `${value}${unit}` : String(value);
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? '1' : '0';
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.stiffness === 'number' && typeof obj.damping === 'number') {
      return obj.stiffness >= 320
        ? 'cubic-bezier(0.22, 1, 0.36, 1)'
        : 'cubic-bezier(0.18, 0.9, 0.28, 1)';
    }
  }
  return 'initial';
}

export function recipeVarsCss(
  recipeId: 'pro-workbench' | 'tactile-editorial',
  defaultMode: 'light' | 'dark',
  contract?: EUContractGraph,
): string {
  const recipe = SEED_RECIPES[recipeId];
  const extraRootVars: Record<string, string> = {};
  if (contract) {
    const sections = [
      contract.atoms.surface,
      contract.atoms.typography,
      contract.atoms.layout,
      contract.atoms.motion,
      contract.atoms.spatial3d,
      contract.atoms.narrative,
    ];
    for (const section of sections) {
      for (const entry of Object.values(section)) {
        if (entry.cssVar) {
          extraRootVars[entry.cssVar] = formatAtomCssValue(entry.value, entry.unit);
        }
      }
    }
  }
  const renderBlock = (vars: Record<string, string>) =>
    Object.entries(vars)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');
  const rootVars = {
    ...extraRootVars,
    ...(defaultMode === 'dark' ? recipe.modes.dark : recipe.modes.light),
  };
  return `:root {\n${renderBlock(rootVars)}\n}\n[data-theme="light"] {\n${renderBlock(recipe.modes.light)}\n}\n[data-theme="dark"] {\n${renderBlock(recipe.modes.dark)}\n}`;
}

export const PREVIEW_BASE_CSS = `*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  max-width: 100%;
  overflow-x: clip;
  background-color: var(--kw-bg);
  color: var(--kw-ink);
  font-family: var(--kw-font-sans);
  line-height: 1.5;
}
code, .metric-value, .proxy-row strong { font-family: var(--kw-font-mono); font-variant-numeric: tabular-nums; }
button:focus-visible, input:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--kw-accent);
  outline-offset: 2px;
}
[data-kw-highlighted="true"] {
  outline: 2px solid var(--kw-accent) !important;
  outline-offset: 2px;
  box-shadow: 0 0 0 4px var(--kw-specular);
}
.kw-btn {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  padding: 7px 12px;
  border-radius: var(--kw-radius-sm);
  font-size: 13px;
  cursor: pointer;
}
.kw-btn-primary {
  background: var(--kw-accent);
  color: var(--kw-accent-ink);
  border-color: var(--kw-accent);
  font-weight: 600;
}
.kw-input {
  width: 100%;
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  padding: 7px 10px;
  border-radius: var(--kw-radius-sm);
  font-size: 13px;
}`;

export const SHARED_CONTROLS_CSS = `.pro-main { padding: 16px 18px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto; }
.kpi-strip { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.metric-card, .panel-card {
  border-width: 1px;
  border-style: solid;
  border-top-color: var(--kw-border);
  border-right-color: var(--kw-border);
  border-bottom-color: var(--kw-border);
  border-left-color: var(--kw-border);
  background-color: var(--kw-surface);
  border-top-left-radius: var(--kw-radius-md);
  border-top-right-radius: var(--kw-radius-md);
  border-bottom-right-radius: var(--kw-radius-md);
  border-bottom-left-radius: var(--kw-radius-md);
  padding: 14px;
  min-width: 0;
}
.metric-card.is-compact { padding: 10px; }
.metric-head, .panel-head, .cmd-head, .dial-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.metric-head { font-size: 12px; color: var(--kw-ink-muted); }
.metric-value { font-size: 24px; font-weight: 700; margin: 6px 0; }
.metric-value small { font-size: 12px; color: var(--kw-ink-muted); font-weight: 400; }
.sparkline { width: 100%; height: 38px; display: block; }
.pro-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; }
.side-stack { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.panel-card h2 { margin: 0 0 10px; font-size: 14px; }
.panel-head h2 { margin: 0; }
.panel-head .kw-input { max-width: 210px; }
.table-wrap { width: 100%; overflow-x: auto; margin-top: 10px; }
.kw-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.kw-table th, .kw-table td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--kw-border); }
[data-density="compact"] .kw-table td { padding: 4px 6px; }
[data-density="relaxed"] .kw-table td { padding: 12px 6px; }
.badge-pass, .tag-pass { color: var(--kw-pass); font-weight: 600; font-size: 12px; }
.tag-warn { color: var(--kw-warn); font-weight: 600; font-size: 12px; }
.tag-accent { color: var(--kw-accent); font-weight: 600; font-size: 12px; }
.badge-neutral { color: var(--kw-ink-muted); font-size: 12px; }
.folder-stage {
  perspective: var(--kw-folder-perspective, 900px);
  min-height: 112px;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.folder-sheet {
  border-width: 1px;
  border-style: solid;
  border-top-color: var(--kw-border);
  border-right-color: var(--kw-border);
  border-bottom-color: var(--kw-border);
  border-left-color: var(--kw-border);
  background-color: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 10px;
  font-size: 12px;
  transition-property: transform;
  transition-duration: 240ms;
  transition-timing-function: var(--kw-motion-glass, ease);
}
.folder-flap {
  margin-top: 8px;
  border: 1px solid var(--kw-accent);
  background-color: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  transform-origin: bottom center;
  transition-property: transform;
  transition-duration: 240ms;
  transition-timing-function: var(--kw-motion-glass, ease);
}
.audit-timeline { display: flex; flex-direction: column; gap: 10px; }
.audit-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
}
.audit-list li {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 12px 14px;
  line-height: 1.55;
}
.folder-flap small { color: var(--kw-ink-muted); font-size: 11px; }
.folder-card:hover .folder-sheet, .folder-card[aria-pressed="true"] .folder-sheet {
  transform: translateY(calc(var(--kw-sheet-lift, 20px) * -0.5));
}
.folder-card:hover .folder-flap, .folder-card[aria-pressed="true"] .folder-flap {
  transform: rotateX(var(--kw-flap-tilt, -20deg));
}
.async-form { display: flex; flex-direction: column; gap: 8px; }
.field-label { font-size: 12px; color: var(--kw-ink-muted); }
.form-feedback { font-size: 12px; color: var(--kw-ink-muted); }
.cmd-overlay {
  position: fixed;
  inset: 0;
  background: rgba(14, 16, 20, 0.45);
  backdrop-filter: blur(var(--kw-cmd-blur, 10px));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 40;
}
.cmd-overlay[hidden] { display: none; }
.cmd-box {
  width: min(460px, 100%);
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-lg);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cmd-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.cmd-item {
  width: 100%;
  text-align: left;
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  padding: 8px 10px;
  border-radius: var(--kw-radius-sm);
  cursor: pointer;
}`;

export const PREVIEW_MOTION_CSS = `
[data-reduced-motion="true"] *, [data-reduced-motion="true"] *::before, [data-reduced-motion="true"] *::after {
  animation: none !important;
  transition: none !important;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}`;
