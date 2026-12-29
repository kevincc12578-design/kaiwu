import React, { useState, type ReactNode } from 'react';
import { clamp, useReducedMotion } from './hooks.js';

export interface WorkProps {
  euId?: string;
  title?: string;
  className?: string;
  finish?: string;
  compact?: boolean;
  embedded?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

// Keep other user choices when a host changes just one inspector parameter.
export function useSetting<T>(value: T) {
  const [pair, setPair] = useState(() => ({ value, current: value }));
  if (!Object.is(value, pair.value)) setPair({ value, current: value });
  return [Object.is(value, pair.value) ? pair.current : value,
    (current: T) => setPair({ value, current })] as const;
}
export function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
}
export { clamp };

const surfaceCss = `
.kw-piece {
  --wp-ink: var(--kw-ink,#1b1b24); --wp-dim: color-mix(in srgb, var(--wp-ink) 70%, transparent);
  --wp-base: var(--kw-surface,#fff); --wp-glow: rgb(255 255 255 / .72);
  --wp-wash: color-mix(in srgb, var(--wp-base) 60%, transparent);
  --wp-tint: color-mix(in srgb, var(--wp-ink) 5.5%, transparent);
  --wp-line: color-mix(in srgb, var(--wp-ink) 13%, transparent);
  --wp-edge: inset 0 1px 1px var(--wp-glow), 0 2px 6px #2530440c;
  --wp-radius: var(--kw-radius-md,10px); --wp-gap:16px; --wp-pad:24px;
  container-type:inline-size; container-name:piece; position:relative; isolation:isolate;
  font: 500 13.5px/1.5 var(--kw-font-sans, "Inter","PingFang SC","Microsoft YaHei",sans-serif);
  text-rendering:optimizeLegibility; font-variant-numeric:tabular-nums; color:var(--wp-ink);
  min-width:0; width:100%; margin-inline:auto; overflow-wrap:anywhere; text-align:left;
}
.kw-piece, .kw-piece * {box-sizing:border-box}
.kw-piece[data-compact="true"] {--wp-gap:10px;--wp-pad:15px}
.kw-piece[data-family="mo"] {
  --wp-bg: radial-gradient(ellipse at 88% 9%,#e8f4ffcd,transparent 66%),linear-gradient(125deg,#ffedf2,#f9f4ff 52%,#ddedff);
  --wp-mat: linear-gradient(110deg,#f6dae1,#f3ebff 55%,#c9e5ff);
}
.kw-piece[data-family="sculpt"] {
  --wp-bg:linear-gradient(125deg,#f9fafb,#e9e9ee 55%,#dfe1e7); --wp-mat:linear-gradient(150deg,#ecedef,#d0d3d9);
  --wp-edge:inset 1px 1px 2px #ffffffce,inset 0 -1px 2px #0000000a,0 5px 13px #34374612;
}
:is([data-kw-mode=dark],[data-theme=dark]) .kw-piece {
  --wp-glow:#ffffff1f; --wp-ink:#f5f6fa; --wp-base:#1b1d25;
  --wp-edge:inset 0 1px 1px var(--wp-glow),0 3px 8px #0002;
  --wp-bg:linear-gradient(132deg,#2b2932,#202431 60%,#182537); --wp-mat:linear-gradient(135deg,#131417,#1a1c24);
}
:is([data-kw-mode=dark],[data-theme=dark]) .kw-piece[data-family=sculpt] {--wp-bg:linear-gradient(155deg,#383a41,#202126)}
.kw-piece[data-family="studio"] {
  --wp-ink:#f7fafc; --wp-base:#12171a; --wp-glow:#ffffff25;
  --wp-bg:linear-gradient(140deg,#283134,#121917 75%); --wp-mat:linear-gradient(145deg,#828f96,#36433c 48%,#0c1512);
  --wp-edge:inset 0 1px 1px var(--wp-glow),0 2px 9px #0002;
}
.kw-contract-stage:has(> .kw-piece:only-child) {box-sizing:border-box;justify-content:center;align-items:center}
.kw-contract-stage:has(> .kw-piece[data-family=mo]:only-child) {background:radial-gradient(ellipse at 84% 84%,#bee1ffb3,transparent 68%),linear-gradient(132deg,#f3d4e2,#f6edff 64%,#e3f2ff)}
.kw-contract-stage:has(> .kw-piece[data-family=sculpt]:only-child) {background:linear-gradient(145deg,#ededf0,#d4d6db)}
.kw-contract-stage:has(> .kw-piece[data-family=studio]:only-child) {background:linear-gradient(155deg,#69767b,#24332c 55%,#101814)}
.kw-contract-stage[data-kw-mode=dark]:has(> .kw-piece:only-child) {background:linear-gradient(135deg,#191b22,#0b0e12)}
.kw-piece .wp-body {
  display:flex; flex-direction:column; gap:var(--wp-gap); padding:var(--wp-pad); min-width:0;
  background:var(--wp-bg); border:1px solid var(--wp-glow); border-radius:calc(2 * var(--wp-radius));
  box-shadow:inset 0 1px 1px var(--wp-glow),0 18px 48px #16223815,0 2px 8px #16223809;
}
.kw-piece[data-embedded=true] .wp-body {padding:0; box-shadow:none; background:none; border:0}
.kw-piece[data-finish="清透"] .wp-body {background-color:var(--wp-wash);background-image:linear-gradient(125deg,var(--wp-wash),var(--wp-tint));backdrop-filter:blur(18px)}
.kw-piece[data-family=studio][data-finish="清透"] .wp-body{background-color:#131b18bd}
.kw-piece:is([data-low=true],[data-finish="实色"]) .wp-body {background:var(--wp-base); box-shadow:none; border-color:var(--wp-line);backdrop-filter:none}
.kw-piece button,.kw-piece input,.kw-piece select,.kw-piece textarea {
  font:inherit; color:inherit; line-height:inherit; min-width:0; margin:0; text-align:inherit;
}
.kw-piece button {border:0; background:none; padding:0; cursor:pointer; border-radius:var(--wp-radius)}
.kw-piece button:disabled{opacity:.45;cursor:not-allowed}
.kw-piece :is(button,input,textarea,select):focus-visible{outline:2px solid var(--wp-ink);outline-offset:3px}
.kw-piece :is(input,select,textarea):not([type=range]) {
  border:1px solid var(--wp-line); background:var(--wp-wash); padding:8px 12px; min-height:38px; width:100%;
  border-radius:var(--wp-radius); color:var(--wp-ink);
}
.kw-piece :is(input,textarea)::placeholder{color:var(--wp-dim)}
.kw-piece input[type=range] {accent-color:var(--wp-ink);width:100%; min-height:30px; cursor:pointer}
.kw-piece svg {display:block;flex:none}
.kw-piece :is(h2,h3,p,ul,li) {margin:0; padding:0}
.kw-piece .wp-title{font-size:16px; font-weight:650; letter-spacing:-.018em;line-height:1.45}
.kw-piece .wp-head,.kw-piece .wp-row {display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;flex-wrap:wrap}
.kw-piece .wp-inline {display:inline-flex;align-items:center;gap:8px;min-width:0}
.kw-piece .wp-value {font-size:clamp(24px,6cqi,36px);font-weight:660;line-height:1.2;letter-spacing:-.04em}
.kw-piece .wp-meta {font-size:12px;color:var(--wp-dim);line-height:1.5}
.kw-piece .wp-muted {color:var(--wp-dim)}
.kw-piece .wp-chip {display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:5px 10px;font-size:12px;background:var(--wp-wash)}
.kw-piece .wp-tabs {display:flex;align-items:center;flex-wrap:wrap;gap:3px;background:var(--wp-tint);padding:3px;border-radius:18px}
.kw-piece .wp-tabs button,.kw-piece .wp-action {display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px; padding:6px 12px;font-size:12px;font-weight:580;border-radius:18px; text-align:center}
.kw-piece .wp-action {background:var(--wp-wash);box-shadow:var(--wp-edge);min-height:35px}
.kw-piece .wp-tabs button[aria-pressed=true],.kw-piece .wp-primary {background:var(--wp-ink);color:var(--wp-base); box-shadow:0 3px 7px #25263326}
.kw-piece .wp-tabs button:hover:not([aria-pressed=true]) {background:var(--wp-wash)}
.kw-piece .wp-panel {background:var(--wp-wash);border-radius:calc(1.4 * var(--wp-radius));padding:14px 16px;box-shadow:var(--wp-edge);min-width:0}
.kw-piece .wp-list {display:flex; flex-direction:column; gap:8px; min-width:0}
.kw-piece .wp-track{display:block;width:100%;border-radius:20px;overflow:hidden;background:var(--wp-line)}
.kw-piece .wp-track > span{display:block;height:100%;border-radius:inherit;background:var(--wp-ink)}
.kw-piece .wp-avatar{display:inline-grid;place-items:center;flex:none;color:#191c24;font-size:12px;font-weight:700;border-radius:50%;box-shadow:inset 0 0 0 1px #fff7,0 0 0 2px var(--wp-base)}
.kw-piece .wp-blank{display:grid;min-height:112px;place-content:center;text-align:center;justify-items:center;gap:12px}
.kw-piece .wp-motion {transition:transform 180ms cubic-bezier(.2,.7,.35,1),opacity 180ms ease}
.kw-piece:not([data-reduced=true]) .wp-rise:hover:not(:disabled) {transform:translateY(-2px)}
.kw-piece[data-reduced=true] .wp-motion {transition:none}
.kw-piece[data-low=true] :is(.wp-panel,.wp-action,.wp-card) {box-shadow:none;backdrop-filter:none}
@media(prefers-reduced-motion:reduce){.kw-piece .wp-motion {transition:none}.kw-piece .wp-rise:hover {transform:none}}
@container piece (max-width:430px) {
  .kw-piece .wp-body{padding:15px;gap:14px}
  .kw-piece .wp-title {font-size:15px}
  .kw-piece .wp-tabs button {padding:6px 10px}
  .kw-piece .wp-panel {padding:12px}
}
`;

export function WorkSurface({ kind, width = 540, children, styles, euId, className, title, compact, embedded,
  finish, lowGpu, reducedMotion }: WorkProps & { kind: string; width?: number; children: ReactNode; styles?: string }) {
  const reduced = useReducedMotion(reducedMotion);
  return (
    <section data-eu-id={euId} data-part={kind} data-family={kind.split('-')[0]} aria-label={title}
      className={['kw-piece', className].filter(Boolean).join(' ')} style={{ maxWidth: embedded ? '100%' : width }}
      data-compact={!!compact} data-embedded={!!embedded} data-finish={finish} data-low={!!lowGpu} data-reduced={reduced}>
      <style>{surfaceCss}</style>
      {styles && <style>{styles}</style>}
      <div className="wp-body">{children}</div>
    </section>
  );
}

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="wp-head"><h2 className="wp-title">{title}</h2>{children}</header>;
}
export function Tabs({ label, choices, value, onChange }: {
  label: string; choices: readonly string[]; value: string; onChange: (choice: string) => void;
}) {
  return <div role="group" aria-label={label} className="wp-tabs">
    {choices.map(item => <button type="button" key={item} aria-pressed={item === value}
      onClick={() => onChange(item)}>{item}</button>)}
  </div>;
}
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const palette = ['#f8c891','#b3d8ff','#dbb6ff','#ffd4e1','#b9e5cd','#f1ceac'];
  const words = name.trim().split(/\s+/u);
  const initials = (words.length === 1 ? Array.from(name).slice(0, 2) : words.slice(0, 2).map(w => Array.from(w)[0])).join('');
  return <span aria-hidden="true" className="wp-avatar" style={{
    width: size, height: size, background: palette[(name.codePointAt(0) ?? 0) % palette.length],
  }}>{initials.toUpperCase()}</span>;
}
export function Track({ value, height = 6 }: { value: number; height?: number }) {
  return <span className="wp-track" aria-hidden="true" style={{ height }}>
    <span style={{ width: clamp(value * 100, 0, 100) + '%' }} />
  </span>;
}
export function Blank({ children = '暂无记录' }: { children?: ReactNode }) {
  return <div className="wp-blank wp-meta" role="status">{children}</div>;
}
export function Spark({ values, bars = false, width = 90, height = 36 }: {
  values: readonly number[]; bars?: boolean; width?: number; height?: number;
}) {
  const min = Math.min(...values, ...(bars ? [0] : []));
  const span = Math.max(...values) - min || 1;
  const step = width / Math.max(1, values.length - 1);
  const y = (v: number) => height - 3 - ((v - min) / span) * (height - 6);
  return <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height}
    aria-hidden="true" style={{ maxWidth: '100%', overflow: 'visible' }}>
    {bars ? values.map((v, i) => <rect key={i} x={i * width / values.length} y={y(v)}
      width={Math.max(1, width / values.length * .54)} height={height - y(v)} fill="currentColor"
      opacity={.22 + i / values.length * .72} rx="1" />) :
      <polyline points={values.map((v, i) => `${i * step},${y(v)}`).join(' ')}
        fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />}
  </svg>;
}
