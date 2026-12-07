import { useInsertionEffect } from 'react';

export const REFRACTIVE_GLASS_DOCK_CSS: string = `
.kw-rg-dock {
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  width: var(--kw-dock-w-expanded, 224px);
  min-width: 0;
  max-width: 100%;
  padding: 6px;
  border: 1px solid var(--kw-dock-border, var(--kw-border, #c6d1df));
  border-radius: var(--kw-dock-radius, 18px);
  background: var(--kw-dock-bg, var(--kw-surface, #f7faff));
  background: var(--kw-dock-bg, color-mix(in srgb, var(--kw-surface, #f7faff) 86%, transparent));
  box-shadow: var(--kw-dock-shadow, inset 0 1px 0 #ffffff42, 0 8px 24px #1421361a);
  -webkit-backdrop-filter: blur(var(--kw-dock-blur, 18px));
  backdrop-filter: blur(var(--kw-dock-blur, 18px));
  color: var(--kw-dock-ink, var(--kw-ink, #16243a));
  font: 500 14px/1.35 var(--kw-font-sans, system-ui, sans-serif);
  transition: width var(--kw-dock-dur, 220ms) ease;
}

.kw-rg-dock[data-collapsed="true"],
.kw-rg-dock[data-dock-mode="icon-rail"] {
  width: var(--kw-dock-w-collapsed, 68px);
}

.kw-rg-dock[data-low-gpu="true"] {
  background: var(--kw-dock-low-gpu-bg, var(--kw-surface, #f7faff));
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.kw-rg-dock-header {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.kw-rg-dock-brand {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 100%;
}

.kw-rg-dock-footer {
  min-width: 0;
  max-width: 100%;
  margin-block-start: auto;
}

.kw-rg-dock-nav,
.kw-rg-dock-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  min-width: 0;
}

.kw-rg-dock-nav {
  gap: 8px;
}

.kw-rg-dock-group-title {
  margin: 0;
  padding-inline: 10px;
  overflow: hidden;
  color: var(--kw-dock-ink-muted, var(--kw-ink-muted, #455871));
  font-size: 0.8em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kw-rg-dock-route,
.kw-rg-dock-action {
  box-sizing: border-box;
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 44px;
  min-height: 40px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition: background-color var(--kw-dock-dur, 220ms) ease,
    border-color var(--kw-dock-dur, 220ms) ease;
}

.kw-rg-dock-route {
  width: 100%;
}

.kw-rg-dock-route:disabled {
  opacity: 0.55;
  cursor: default;
}

.kw-rg-dock-toggle {
  flex: 0 0 auto;
  justify-content: center;
  margin-inline-start: auto;
}

.kw-rg-dock-route:hover:not(:disabled),
.kw-rg-dock-action:hover {
  z-index: 1;
  background: var(--kw-dock-hover-bg, #6985aa20);
}

.kw-rg-dock-route[aria-current="page"] {
  border-color: var(--kw-dock-active-border, var(--kw-accent, #235ab3));
  background: var(--kw-dock-active-bg, #6985aa26);
  color: var(--kw-dock-active-ink, inherit);
}

.kw-rg-dock-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kw-rg-dock-icon {
  display: grid;
  flex: 0 0 20px;
  place-items: center;
  width: 20px;
  height: 20px;
  transform: scale(var(--kw-dock-scale, 1));
  transition: transform var(--kw-dock-dur, 220ms) cubic-bezier(0.22, 1, 0.36, 1);
}

.kw-rg-dock-icon > svg {
  width: 100%;
  height: 100%;
}

.kw-rg-dock-shortcut,
.kw-rg-dock-badge {
  font: 600 0.78em/1.15 var(--kw-font-mono, ui-monospace, monospace);
  white-space: nowrap;
}

.kw-rg-dock-shortcut {
  color: var(--kw-dock-ink-muted, var(--kw-ink-muted, #455871));
}

.kw-rg-dock-badge {
  min-width: 12px;
  max-width: 6ch;
  padding: 2px 4px;
  overflow: hidden;
  border-radius: 100px;
  background: var(--kw-dock-badge-bg, var(--kw-surface-elevated, #e2ebf6));
  color: var(--kw-dock-badge-ink, var(--kw-ink, #16243a));
  text-align: center;
  text-overflow: ellipsis;
}

.kw-rg-dock-badge[data-tone="hot"] {
  background: var(--kw-dock-badge-hot-bg, #a32436);
  color: var(--kw-dock-badge-hot-ink, #fff);
}

.kw-rg-dock-badge[data-tone="accent"] {
  background: var(--kw-accent, #235ab3);
  color: var(--kw-accent-ink, #fff);
}

.kw-rg-dock-backplate {
  position: absolute;
  z-index: -1;
  inset: 3px;
  border-radius: inherit;
  background: var(--kw-dock-backplate-bg, linear-gradient(135deg, #ffffff76, #86abf456));
  opacity: var(--kw-dock-backplate-opacity, 0);
  transform: scale(var(--kw-dock-backplate-scale, 1));
  pointer-events: none;
  transition: opacity var(--kw-dock-dur, 220ms) ease,
    transform var(--kw-dock-dur, 220ms) cubic-bezier(0.22, 1, 0.36, 1);
}

.kw-rg-dock-tip {
  display: none;
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: calc(100% + 6px);
  z-index: 2;
  width: max-content;
  max-width: min(180px, 50vw);
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--kw-dock-tip-bg, var(--kw-ink, #16243a));
  color: var(--kw-dock-tip-ink, var(--kw-bg, #fff));
  overflow-wrap: anywhere;
  transform: translateY(-50%);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity var(--kw-dock-dur, 220ms) ease,
    visibility var(--kw-dock-dur, 220ms) ease;
}

.kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"]) .kw-rg-dock-header {
  flex-direction: column;
}

.kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"]) .kw-rg-dock-toggle {
  margin-inline-start: 0;
}

.kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"])
  :is(.kw-rg-dock-route, .kw-rg-dock-action) {
  justify-content: center;
  padding-inline: 0;
}

.kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"])
  :is(.kw-rg-dock-label, .kw-rg-dock-group-title, .kw-rg-dock-shortcut) {
  display: none;
}

.kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"]) .kw-rg-dock-badge {
  position: absolute;
  inset-block-start: 0;
  inset-inline-end: 0;
}

.kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"]) .kw-rg-dock-tip {
  display: block;
}

.kw-rg-dock-route:is(:hover, :focus-visible):not(:disabled) .kw-rg-dock-tip {
  opacity: 1;
  visibility: visible;
}

.kw-rg-dock-segments {
  --kw-dock-segment-padding: 3px;
  box-sizing: border-box;
  position: relative;
  isolation: isolate;
  display: inline-grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  min-width: 0;
  max-width: 100%;
  padding: var(--kw-dock-segment-padding);
  border: 1px solid var(--kw-dock-border, var(--kw-border, #c6d1df));
  border-radius: 12px;
  background: var(--kw-dock-hover-bg, #6985aa20);
  color: var(--kw-dock-ink, var(--kw-ink, #16243a));
  font: 600 0.85rem/1.3 var(--kw-font-sans, system-ui, sans-serif);
}

.kw-rg-dock-segment-indicator {
  position: absolute;
  z-index: -1;
  inset-block: var(--kw-dock-segment-padding);
  inset-inline-start: calc(var(--kw-dock-segment-padding) +
    (100% - 2 * var(--kw-dock-segment-padding)) * var(--kw-dock-segment-offset, 0));
  inline-size: calc((100% - 2 * var(--kw-dock-segment-padding)) * var(--kw-dock-segment-size, 1));
  border-radius: 8px;
  background: var(--kw-dock-segment-bg, var(--kw-surface-elevated, #fff));
  pointer-events: none;
  transition: inset-inline-start var(--kw-dock-dur, 220ms) cubic-bezier(0.22, 1, 0.36, 1);
}

.kw-rg-dock-segment {
  min-width: 0;
  min-height: 36px;
  padding: 4px 8px;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--kw-dock-ink-muted, var(--kw-ink-muted, #455871));
  font: inherit;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.kw-rg-dock-segment[aria-selected="true"] {
  color: var(--kw-dock-active-ink, inherit);
}

.kw-rg-dock-segments[data-variant="underline"] {
  --kw-dock-segment-padding: 0px;
  border-width: 0 0 1px;
  border-radius: 0;
  background: transparent;
}

.kw-rg-dock-segments[data-variant="underline"] .kw-rg-dock-segment-indicator {
  inset-block-start: auto;
  block-size: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--kw-dock-active-border, var(--kw-accent, #235ab3));
}

.kw-rg-dock-orbit {
  display: grid;
  grid-template: "orbit" 1fr / minmax(0, 1fr);
  place-items: center;
  max-width: 100%;
  margin: 0;
  color: var(--kw-dock-ink, var(--kw-ink, #16243a));
  font-family: var(--kw-font-sans, system-ui, sans-serif);
}

.kw-rg-dock-orbit-graphic,
.kw-rg-dock-orbit-readout {
  grid-area: orbit;
  min-width: 0;
}

.kw-rg-dock-orbit-graphic {
  display: block;
  width: 100%;
  height: auto;
}

.kw-rg-dock-orbit-point {
  filter: drop-shadow(0 0 3px currentColor);
}

.kw-rg-dock-orbit-readout {
  display: grid;
  max-width: 65%;
  color: inherit;
  text-align: center;
}

.kw-rg-dock-orbit-value {
  font: 650 clamp(0.8rem, var(--kw-dock-orbit-value-size, 1.5rem), 2rem)/1.1
    var(--kw-font-mono, ui-monospace, monospace);
  font-variant-numeric: tabular-nums;
}

.kw-rg-dock-orbit-caption {
  color: var(--kw-dock-ink-muted, var(--kw-ink-muted, #455871));
  font-size: 0.7rem;
  overflow-wrap: anywhere;
}

:where(.kw-rg-dock) [data-eu-id][data-kaiwu-active="true"],
:where(.kw-rg-dock, .kw-rg-dock-segments, .kw-rg-dock-orbit)[data-eu-id][data-kaiwu-active="true"] {
  outline: 2px solid var(--kw-dock-active-border, var(--kw-accent, #235ab3));
  outline-offset: -2px;
}

:is(.kw-rg-dock-route, .kw-rg-dock-action, .kw-rg-dock-segment):focus-visible {
  z-index: 1;
  outline: 2px solid var(--kw-dock-focus-ring, var(--kw-dock-ink, var(--kw-ink, #16243a)));
  outline-offset: -3px;
}

.kw-rg-dock[data-reduced-motion="true"],
.kw-rg-dock[data-reduced-motion="true"]
  :is(.kw-rg-dock-route, .kw-rg-dock-action, .kw-rg-dock-icon, .kw-rg-dock-backplate, .kw-rg-dock-tip),
.kw-rg-dock-segments[data-reduced-motion="true"] .kw-rg-dock-segment-indicator {
  transition: none;
}

.kw-rg-dock[data-reduced-motion="true"] :is(.kw-rg-dock-icon, .kw-rg-dock-backplate) {
  transform: none;
}

.kw-rg-dock[data-reduced-motion="true"] .kw-rg-dock-backplate {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .kw-rg-dock,
  :is(.kw-rg-dock-route, .kw-rg-dock-action, .kw-rg-dock-icon, .kw-rg-dock-backplate,
    .kw-rg-dock-tip, .kw-rg-dock-segment-indicator) {
    transition: none;
  }

  :is(.kw-rg-dock-icon, .kw-rg-dock-backplate) {
    transform: none;
  }

  .kw-rg-dock-backplate {
    opacity: 0;
  }
}

@media (max-width: 740px) {
  .kw-rg-dock,
  .kw-rg-dock[data-collapsed="true"],
  .kw-rg-dock[data-dock-mode="icon-rail"] {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    width: 100%;
  }

  .kw-rg-dock-header {
    max-width: 100%;
  }

  .kw-rg-dock-nav {
    display: flex;
    flex: 1 1 100%;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    scrollbar-width: thin;
  }

  .kw-rg-dock-group {
    display: flex;
    flex: none;
  }

  .kw-rg-dock-route {
    flex: none;
    width: auto;
  }

  .kw-rg-dock-group-title,
  .kw-rg-dock:is([data-collapsed="true"], [data-dock-mode="icon-rail"]) .kw-rg-dock-tip {
    display: none;
  }

  .kw-rg-dock-footer {
    margin-block-start: 0;
  }
}
`;

const STYLE_ID = 'kaiwu-refractive-glass-dock-styles';

export function useDockStyles(): void {
  useInsertionEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (document.querySelector(`style#${STYLE_ID}`)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `@layer base-layout.kaiwu-dock {\n${REFRACTIVE_GLASS_DOCK_CSS}\n}`;
    document.head.append(style);
  }, []);
}
