import { buildVeltrixThemeCss } from '../../internal/theme-engine.js';
import { VELTRIX_BASE_CORE_CSS } from './styles-base.js';
import { VELTRIX_CHARTS_CSS } from './styles-charts.js';
import { VELTRIX_EXTRA_LAYOUT_CSS } from './styles-extra.js';

const VELTRIX_RESET_CSS = `@layer reset {
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 100%; max-width: 100%; overflow-x: clip;
  }
  body {
    min-block-size: 100vh;
    background-color: var(--vx-bg);
    color: var(--vx-ink);
    font-family: var(--vx-font-sans);
    font-size: 0.875rem;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  h1, h2, h3, figure, p, ul, dl, dd { margin: 0; }
  ul { padding: 0; list-style: none; }
  button, input { font: inherit; }
  button {
    padding: 0; border: 0; background-color: transparent; color: inherit; cursor: pointer;
  }
  :focus-visible { outline: 2px solid var(--vx-ink); outline-offset: 2px; }
  [data-kw-highlighted="true"],
  [data-kaiwu-active="true"] {
    outline: 2px solid var(--vx-accent); outline-offset: -3px;
  }
}`;

const VELTRIX_BASE_LAYOUT_CSS = `@layer base-layout {
${VELTRIX_BASE_CORE_CSS}
${VELTRIX_CHARTS_CSS}
${VELTRIX_EXTRA_LAYOUT_CSS}
}`;

const VELTRIX_LOCKED_GUARD_CSS = `@layer locked-eu-guard {
  [hidden] { display: none; }

  [data-eu-mutable="LOCKED"] {
    box-sizing: border-box;
    isolation: isolate;
    visibility: visible;
    opacity: 1;
  }
  [data-eu-id="eu_L2_vx_hero_mrr"][data-eu-mutable="LOCKED"] {
    color: var(--vx-ink-dark);
    background-color: var(--vx-hero-mid);
  }
  [data-eu-id="eu_L2_vx_pipeline"][data-eu-mutable="LOCKED"] {
    background-color: var(--vx-surface);
    border-color: var(--vx-border);
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation: none;
      transition: none;
      scroll-behavior: auto;
    }
  }

  html[data-reduced-motion="true"],
  html[data-reduced-motion="true"] *,
  html[data-reduced-motion="true"] *::before,
  html[data-reduced-motion="true"] *::after,
  html[data-kw-reduced-motion="true"],
  html[data-kw-reduced-motion="true"] *,
  html[data-kw-reduced-motion="true"] *::before,
  html[data-kw-reduced-motion="true"] *::after {
    animation: none;
    transition: none;
    scroll-behavior: auto;
  }
}`;

export const VELTRIX_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  '',
  VELTRIX_RESET_CSS,
  '',
  buildVeltrixThemeCss(),
  '',
  VELTRIX_BASE_LAYOUT_CSS,
  '',
  '@layer patch-eu {}',
  '',
  VELTRIX_LOCKED_GUARD_CSS,
].join('\n');
