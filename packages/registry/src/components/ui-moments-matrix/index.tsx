import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { KineticMicroPack, type KineticVariant } from '../kinetic-micro-pack/index.js';
import { FAMILIES, FAMILY_IDS, GALLERY_TITLE, MOMENTS, MOTION_SUMMARY, scopedMoments, type Category, type Moment } from './ui-moments-data.js';
import { isLayout, isPalette, LAYOUT_IDS, PALETTES, PALETTE_IDS, paletteTokens, type MomentLayout, type MomentPalette } from './ui-moments-theme.js';
import { MOMENT_RULES, SAMPLE_BASE_CSS, SAMPLE_STILL_CSS, SPIN_CSS, UI_MOMENTS_STYLES_CSS } from './styles.js';

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// The same intrinsic elements supply the live specimen and its portable JSX.
const ARTWORK: Readonly<Record<string, React.ReactElement>> = {
  '01': (
    <span className="um01-orbit">
      <span style={{ '--i': 0 } as React.CSSProperties} />
      <span style={{ '--i': 1 } as React.CSSProperties} />
      <span style={{ '--i': 2 } as React.CSSProperties} />
      <span style={{ '--i': 3 } as React.CSSProperties} />
      <span style={{ '--i': 4 } as React.CSSProperties} />
      <span style={{ '--i': 5 } as React.CSSProperties} />
      <span style={{ '--i': 6 } as React.CSSProperties} />
      <span style={{ '--i': 7 } as React.CSSProperties} />
    </span>
  ),
  '02': (
    <span className="um02-switch">
      <span className="um02-icon um02-sun" aria-hidden="true">
        <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="9" cy="9" r="3.2" />
          <path d="M9 2v1.6M9 14.4V16M2 9h1.6M14.4 9H16M4.1 4.1l1.1 1.1M12.8 12.8l1.1 1.1M13.9 4.1l-1.1 1.1M5.2 12.8l-1.1 1.1" />
        </svg>
      </span>
      <span className="um02-icon um02-moon" aria-hidden="true">
        <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M13.6 10.9A5.4 5.4 0 0 1 7.1 4.4a5.4 5.4 0 1 0 6.5 6.5Z" /></svg>
      </span>
      <span className="um02-thumb" aria-hidden="true" />
    </span>
  ),
  '04': (
    <span className="um04-like">
      <span className="um04-sparks" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <svg className="um04-heart" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20.4s-7.2-4.6-9.1-8.7C1.5 8.5 3.6 5 7 5c2 0 3.7 1.1 5 2.7C13.3 6.1 15 5 17 5c3.4 0 5.5 3.5 4.1 6.7-1.9 4.1-9.1 8.7-9.1 8.7Z" />
      </svg>
    </span>
  ),
  '05': (
    <span className="um05-save">
      <svg className="um05-check" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8.4 6.4 11.8 13 4.8" /></svg>
      <span className="um05-text">
        <span data-show-phase="0">Save</span>
        <span data-show-phase="1">Saved</span>
      </span>
    </span>
  ),
  '06': (
    <span className="um06-wave">
      <span style={{ '--i': 0, '--h': '14px' } as React.CSSProperties} />
      <span style={{ '--i': 1, '--h': '24px' } as React.CSSProperties} />
      <span style={{ '--i': 2, '--h': '36px' } as React.CSSProperties} />
      <span style={{ '--i': 3, '--h': '46px' } as React.CSSProperties} />
      <span style={{ '--i': 4, '--h': '54px' } as React.CSSProperties} />
      <span style={{ '--i': 5, '--h': '48px' } as React.CSSProperties} />
      <span style={{ '--i': 6, '--h': '38px' } as React.CSSProperties} />
      <span style={{ '--i': 7, '--h': '28px' } as React.CSSProperties} />
      <span style={{ '--i': 8, '--h': '20px' } as React.CSSProperties} />
      <span style={{ '--i': 9, '--h': '14px' } as React.CSSProperties} />
    </span>
  ),
  '07': (
    <span className="um07-dots">
      <span className="um07-side" />
      <span className="um07-mid" />
      <span className="um07-side" />
    </span>
  ),
  '09': (
    <span className="um09-phone">
      <span className="um09-backdrop" />
      <span className="um09-bg-card" />
      <span className="um09-bg-line l1" />
      <span className="um09-bg-line l2" />
      <span className="um09-sheet">
        <i className="um09-grab" />
        <strong className="um09-sh-title">Share</strong>
        <span className="um09-sh-row"><i /><b /></span>
        <span className="um09-sh-row short"><i /><b /></span>
      </span>
    </span>
  ),
  '10': (
    <span className="um10-media">
      <span className="um10-play" aria-hidden="true" />
      <span className="um10-pause" aria-hidden="true"><i /><i /></span>
    </span>
  ),
  '12': (
    <span className="um12-diamond">
      <i className="d1" />
      <i className="d2" />
      <i className="d3" />
      <i className="d4" />
    </span>
  ),
  '14': (
    <svg className="um14-svg" viewBox="0 0 100 88" width="84" height="74">
      <polygon className="um14-tri" points="50,14 84,72 16,72" fill="none" stroke="var(--um-line)" strokeWidth="1.6" />
      <line className="um14-beam" x1="84" y1="72" x2="16" y2="72" stroke="var(--um-accent)" strokeWidth="2" strokeLinecap="round" data-step="2" />
      <line className="um14-beam" x1="50" y1="14" x2="84" y2="72" stroke="var(--um-accent)" strokeWidth="2" strokeLinecap="round" data-step="1" />
      <line className="um14-beam" x1="16" y1="72" x2="50" y2="14" stroke="var(--um-accent)" strokeWidth="2" strokeLinecap="round" data-step="0" />
      <circle className="um14-node" data-step="0" cx="50" cy="14" r="7.5" />
      <circle className="um14-node" data-step="1" cx="84" cy="72" r="7.5" />
      <circle className="um14-node" data-step="2" cx="16" cy="72" r="7.5" />
    </svg>
  ),
  '15': (
    <span className="um15-stage">
      <span className="um15-list">
        <span className="um15-row r1"><i /><b /></span>
        <span className="um15-row r2"><i /><b /></span>
        <span className="um15-row r3"><i /><b /></span>
      </span>
      <span className="um15-toast"><span>Removed</span><span className="um15-undo">↺</span></span>
    </span>
  ),
  '16': (
    <span className="um16-queue">
      <span className="um16-item" data-idx="0">
        <span className="um16-ic">↑</span>
        <span className="um16-bar"><i /></span>
        <span className="um16-st">✓</span>
      </span>
      <span className="um16-item" data-idx="1">
        <span className="um16-ic">▤</span>
        <span className="um16-bar"><i /></span>
        <span className="um16-st">✓</span>
      </span>
      <span className="um16-item" data-idx="2">
        <span className="um16-ic">▤</span>
        <span className="um16-bar"><i /></span>
        <span className="um16-st">✓</span>
      </span>
    </span>
  ),
  '17': (
    <span className="um17-pill">
      <svg className="um17-chain" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M6.8 9.2 9.2 6.8M5.2 10.8a2.5 2.5 0 0 1 0-3.5l1.2-1.2a2.5 2.5 0 0 1 3.5 0M10.8 5.2a2.5 2.5 0 0 1 0 3.5l-1.2 1.2a2.5 2.5 0 0 1-3.5 0" />
      </svg>
      <span>Open link</span>
      <span className="um17-arrow">→</span>
    </span>
  ),
  '18': (
    <span className="um18-arc">
      <span style={{ '--a': '0deg', '--s': 1 } as React.CSSProperties} />
      <span style={{ '--a': '36deg', '--s': '0.86' } as React.CSSProperties} />
      <span style={{ '--a': '72deg', '--s': '0.72' } as React.CSSProperties} />
      <span style={{ '--a': '108deg', '--s': '0.58' } as React.CSSProperties} />
      <span style={{ '--a': '144deg', '--s': '0.44' } as React.CSSProperties} />
      <span style={{ '--a': '180deg', '--s': '0.32' } as React.CSSProperties} />
    </span>
  ),
  '19': (
    <span className="um19-folder">
      <span className="um19-back" />
      <span className="um19-doc"><i className="um19-fold" /><b className="um19-dline" /></span>
      <span className="um19-front"><span className="um19-ck">✓</span></span>
    </span>
  ),
  '20': (
    <span className="um20-bars">
      <span style={{ '--i': 0 } as React.CSSProperties} />
      <span style={{ '--i': 1 } as React.CSSProperties} />
      <span style={{ '--i': 2 } as React.CSSProperties} />
    </span>
  ),
  '21': (
    <span className="um21-chat">
      <span className="um21-bubble">
        <span data-show-phase="0">On my way</span>
        <span data-show-phase="1">Sounds good</span>
        <span data-show-phase="2">Ship it!</span>
      </span>
      <span className="um21-bar">
        <span className="um21-placeholder">Reply...</span>
        <span className="um21-send">
          <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M14 2 7.5 8.5M14 2l-4 12-2.5-5.5L2 6l12-4Z" /></svg>
        </span>
      </span>
    </span>
  ),
  '22': (
    <span className="um22-mute">
      <span className="um22-ic um22-mic" aria-hidden="true">
        <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <rect x="6.6" y="2.5" width="4.8" height="7.6" rx="2.4" />
          <path d="M4.3 8.8a4.7 4.7 0 0 0 9.4 0M9 13.5V16" />
        </svg>
      </span>
      <span className="um22-ic um22-off" aria-hidden="true">
        <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <rect x="6.6" y="2.5" width="4.8" height="7.6" rx="2.4" />
          <path d="M4.3 8.8a4.7 4.7 0 0 0 9.4 0M9 13.5V16M3 3l12 12" />
        </svg>
      </span>
      <span className="um22-knob" aria-hidden="true" />
    </span>
  ),
  '23': (
    <span className="um23-pulse"><span className="um23-ring r1" /><span className="um23-ring r2" /></span>
  ),
  '25': (
    <span className="um25-lock">
      <svg viewBox="0 0 64 74" width="54" height="62" fill="none">
        <path className="um25-shackle" d="M21 31V20a11 11 0 0 1 22 0v11" stroke="var(--um-sheen)" strokeWidth="4.4" strokeLinecap="round" />
        <rect className="um25-body" x="11" y="30" width="42" height="33" rx="9" fill="var(--um-sheen)" stroke="var(--um-track)" strokeWidth="1.2" />
        <circle cx="32" cy="44" r="3.4" fill="var(--um-card)" />
        <rect x="30.5" y="45" width="3" height="7" rx="1.5" fill="var(--um-card)" />
      </svg>
    </span>
  ),
  '26': (
    <span className="um26-pin">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5Z" /><path d="M12 14v6" /></svg>
    </span>
  ),
  '27': (
    <svg className="um27-svg" viewBox="0 0 110 56" width="96" height="50" fill="none">
      <path d="M6 34 C16 10, 26 10, 36 30 C46 50, 56 46, 68 32 C78 22, 88 32, 102 26" stroke="var(--um-line)" strokeWidth="1.6" strokeLinecap="round" />
      <path className="um27-glow" d="M6 34 C16 10, 26 10, 36 30 C46 50, 56 46, 68 32 C78 22, 88 32, 102 26" stroke="var(--um-accent)" strokeWidth="2.4" strokeLinecap="round" />
      <circle className="um27-dot" cx="102" cy="26" r="3.4" fill="var(--um-accent)" />
    </svg>
  ),
  '28': (
    <svg className="um28-svg" viewBox="0 0 110 58" width="96" height="52" fill="none">
      <rect x="11" y="10" width="88" height="38" rx="19" stroke="var(--um-line)" strokeWidth="1.6" />
      <rect className="um28-arc" x="11" y="10" width="88" height="38" rx="19" stroke="var(--um-accent)" strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  ),
  '29': (
    <span className="um29-wrap">
      <span className="um29-toggle">
        <span className="um29-ind" />
        <svg className="um29-opt o-list" viewBox="0 0 32 16" width="100%" height="14" aria-hidden="true"><path d="M11 4h10M11 8h10M11 12h10" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        <svg className="um29-opt o-grid" viewBox="0 0 32 16" width="100%" height="14" aria-hidden="true"><path d="M11 3h4v4h-4zM17 3h4v4h-4zM11 9h4v4h-4zM17 9h4v4h-4z" fill="currentColor" /></svg>
      </span>
      <span className="um29-canvas">
        <span className="um29-blk b1" />
        <span className="um29-blk b2" />
        <span className="um29-blk b3" />
        <span className="um29-blk b4" />
      </span>
    </span>
  ),
  '30': (
    <span className="um30-gate">
      <svg viewBox="0 0 64 72" width="56" height="64" fill="none">
        <path className="um30-shield" d="M32 7 54 16v17c0 15.2-9.4 26.8-22 32C19.4 59.8 10 48.2 10 33V16L32 7Z" fill="var(--um-elev)" stroke="var(--um-muted)" strokeWidth="1.8" strokeLinejoin="round" />
        <circle className="um30-halo" cx="32" cy="34" r="11" fill="var(--um-line)" />
        <path d="M28.5 33v-2.2a3.5 3.5 0 0 1 7 0V33" stroke="var(--um-accent)" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="26.5" y="32.5" width="11" height="8.5" rx="2.2" fill="var(--um-accent)" />
      </svg>
    </span>
  ),
  '31': (
    <span className="um31-face">
      <span className="um31-corner tl" />
      <span className="um31-corner tr" />
      <span className="um31-corner bl" />
      <span className="um31-corner br" />
      <svg className="um31-glyph" viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 12.5v3.5M24 12.5v3.5M18 12.5v6.5h-2M12.5 23.5c1.6 2 3.5 3 5.5 3s3.9-1 5.5-3" />
      </svg>
      <span className="um31-beam" aria-hidden="true" />
    </span>
  ),
  '32': (
    <span className="um32-stage">
      <svg className="um32-pic" viewBox="0 0 80 60" width="76" height="58" fill="none">
        <circle cx="58" cy="18" r="4.5" fill="var(--um-muted)" />
        <path d="M8 52 28 24 44 42 54 30 72 52Z" fill="var(--um-elev)" stroke="var(--um-muted)" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <span className="um32-box">
        <i className="c tl" />
        <i className="c tr" />
        <i className="c bl" />
        <i className="c br" />
      </span>
    </span>
  ),
  '33': (
    <svg className="um33-svg" viewBox="0 0 64 64" width="58" height="58" fill="none">
      <circle cx="32" cy="32" r="22" stroke="var(--um-line)" strokeWidth="6.5" />
      <circle className="um33-arc" cx="32" cy="32" r="22" stroke="var(--um-accent)" strokeWidth="6.5" strokeLinecap="round" />
    </svg>
  ),
  '34': (
    <span className="um34-list">
      <span className="um34-row r-a" data-step="0"><i className="um34-bar long" /><i className="um34-grip">≡</i></span>
      <span className="um34-row r-b" data-step="1"><i className="um34-bar mid" /><i className="um34-grip">≡</i></span>
      <span className="um34-row r-c" data-step="2"><i className="um34-bar short" /><i className="um34-grip">≡</i></span>
    </span>
  ),
  '35': (
    <span className="um35-box">
      <span className="um35-word">
        <span style={{ '--i': 0 } as React.CSSProperties}>L</span>
        <span style={{ '--i': 1 } as React.CSSProperties}>O</span>
        <span style={{ '--i': 2 } as React.CSSProperties}>A</span>
        <span style={{ '--i': 3 } as React.CSSProperties}>D</span>
        <span style={{ '--i': 4 } as React.CSSProperties}>I</span>
        <span style={{ '--i': 5 } as React.CSSProperties}>N</span>
        <span style={{ '--i': 6 } as React.CSSProperties}>G</span>
      </span>
      <span className="um35-dots" aria-hidden="true">
        <i style={{ '--i': 0 } as React.CSSProperties} />
        <i style={{ '--i': 1 } as React.CSSProperties} />
        <i style={{ '--i': 2 } as React.CSSProperties} />
        <i style={{ '--i': 3 } as React.CSSProperties} />
        <i style={{ '--i': 4 } as React.CSSProperties} />
        <i style={{ '--i': 5 } as React.CSSProperties} />
        <i style={{ '--i': 6 } as React.CSSProperties} />
      </span>
    </span>
  ),
  '36': (
    <span className="um36-stage">
      <span className="um36-frame">
        <i className="um36-h1" />
        <i className="um36-h2" />
        <span className="um36-knob" aria-hidden="true">↘</span>
      </span>
    </span>
  ),
};

interface SampleState {
  phase: number;
  text?: string;
  mask?: number;
}

const DESTINATIONS = ['Inbox', 'Invoices', 'Invites', 'Integrations'];
const REACTIONS = ['♡', '☺', '✦'];

interface PlayerProps {
  moment: Moment;
  state: SampleState;
  change: (next: SampleState) => void;
}

function EditableSample({ moment, state, change }: PlayerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { phase } = state;
  const text = state.text ?? moment.states[phase] ?? '';
  const setText = (value: string) => change({ phase, text: value });

  if (moment.id === '03') {
    const matches = DESTINATIONS.filter(item => item.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 2);
    return (
      <div className="um03-box">
        <div className="um03-input-row">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <circle cx="6.5" cy="6.5" r="4" /><path d="m10 10 4 4" />
          </svg>
          <input className="um03-input" aria-label="Search destinations" value={text} onChange={event => setText(event.target.value)} />
          <span className="um03-caret" aria-hidden="true" />
        </div>
        <div className="um03-results">
          {matches.map((item, i) => <button type="button" key={item} className={'um03-row' + (i === 0 ? ' is-active' : '')} onClick={() => setText(item)}>
            <span aria-hidden="true">▤</span><span className="um03-row-tx">{item}</span><span aria-hidden="true">→</span>
          </button>)}
          {!matches.length && <span className="um03-row">No match</span>}
        </div>
      </div>
    );
  }
  if (moment.id === '11') {
    return (
      <div className={'um11-wrap' + (text ? ' has-val' : '')}>
        <input ref={inputRef} className="um11-input" aria-label="Editable name" placeholder="Name" value={text} onChange={event => setText(event.target.value)} />
        <button type="button" className="um11-clear" hidden={!text} aria-label="Clear name" onClick={() => { setText(''); inputRef.current?.focus(); }}>×</button>
      </div>
    );
  }
  if (moment.id === '08') {
    const mask = state.mask ?? (1 << phase);
    return <div className="um08-tags" aria-label="Filter tags">
      {moment.states.map((tag, i) => {
        const bit = 1 << i;
        const active = Boolean(mask & bit);
        return <button type="button" key={tag} aria-pressed={active} className={'um08-tag' + (active ? ' is-on' : '')}
          onClick={() => change({ phase: i, mask: mask ^ bit })}>{tag}<i className="um08-ck" aria-hidden="true">✓</i></button>;
      })}
      <button type="button" className="um08-tag" aria-label="Cycle filter tags" onClick={() => change({ phase: (phase + 1) % moment.states.length })}>+</button>
    </div>;
  }
  if (moment.id === '13') {
    return <div className="um13-group" role="group" aria-label="Frequency">
      {moment.states.map((label, i) => <label key={label} className={'um13-item' + (phase === i ? ' is-on' : '')}>
        <input type="radio" name="um-frequency" value={label} checked={phase === i} onChange={() => change({ phase: i })} />
        <span className="um13-ring" aria-hidden="true"><i /></span>{label}
      </label>)}
    </div>;
  }
  return <div className="um24-tray" role="group" aria-label="Reaction tray">
    {moment.states.map((label, i) => <button type="button" key={label} aria-label={label} aria-pressed={phase === i}
      className={'um24-btn' + (phase === i ? ' is-active' : '')} onClick={() => change({ phase: i })}>{REACTIONS[i]}</button>)}
  </div>;
}

function stateName(moment: Moment, state: SampleState) {
  if (moment.id === '08') return moment.states.filter((_, i) => (state.mask ?? (1 << state.phase)) & (1 << i)).join(', ') || 'None';
  return state.text ?? moment.states[state.phase] ?? '';
}

function renderJsx(node: React.ReactNode, depth = 0): string {
  if (!React.isValidElement<Record<string, unknown>>(node) || typeof node.type !== 'string') return String(node ?? '');
  const attrs = Object.entries(node.props).filter(([key]) => key !== 'children').map(([name, value]) => (
    typeof value === 'string' ? ` ${name}=${JSON.stringify(value)}` : ` ${name}={${JSON.stringify(value)}}`
  )).join('');
  const children = React.Children.toArray(node.props.children as React.ReactNode);
  const tag = '<' + node.type + attrs;
  if (!children.length) return tag + ' />';
  if (children.every(child => typeof child === 'string')) return tag + '>' + children.join('') + '</' + node.type + '>';
  const indent = '  '.repeat(depth);
  return tag + '>\n' + children.map(child => indent + '  ' + renderJsx(child, depth + 1)).join('\n') + '\n' + indent + '</' + node.type + '>';
}

function reactSnippet(moment: Moment): string {
  const name = moment.name.replace(/[^a-zA-Z]+/g, '');
  const artwork = ARTWORK[moment.id];
  if (!artwork) return editableSnippet(moment);
  const isSwitch = moment.id === '02' || moment.id === '22';
  const stateAttr = isSwitch ? ' role="switch" aria-checked={phase === 1}' : moment.states.length === 2 ? ' aria-pressed={phase === 1}' : '';
  return `import { useState } from 'react';

export default function ${name}() {
  const [phase, setPhase] = useState(${moment.initial});
  return (
    <button type="button" className="um-sample" data-phase={phase}
      aria-label=${JSON.stringify(moment.action)}${stateAttr}
      onClick={() => setPhase(value => (value + 1) % ${moment.states.length})}>
      ${renderJsx(artwork, 3)}
    </button>
  );
}`;
}

function editableSnippet(moment: Moment) {
  const name = moment.name.replace(/[^a-zA-Z]+/g, '');
  const headers = "import { useState, useRef } from 'react';\n\n";
  const recipes: Record<string, string> = {
    '03': `const [query, setQuery] = useState('In');
  const hits = ['Inbox', 'Invoices', 'Invites', 'Integrations']
    .filter(name => name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 2);
  return <div className="um03-box">
    <div className="um03-input-row"><input className="um03-input" aria-label="Search destinations"
      value={query} onChange={e => setQuery(e.target.value)} /><span className="um03-caret" /></div>
    <div className="um03-results">{hits.map(item => <button type="button" className="um03-row"
      key={item} onClick={() => setQuery(item)}>{item}</button>)}{!hits.length && 'No match'}</div>
  </div>;`,
    '08': `const tags = ['Design', 'UI', 'Motion'];
  const [mask, setMask] = useState(1);
  const [last, setLast] = useState(0);
  return <div className="um08-tags">{tags.map((tag, i) => {
    const active = Boolean(mask & (1 << i));
    return <button type="button" key={tag} aria-pressed={active} className={'um08-tag' + (active ? ' is-on' : '')}
      onClick={() => { setLast(i); setMask(mask ^ (1 << i)); }}>{tag}<i className="um08-ck">✓</i></button>;
  })}<button type="button" className="um08-tag" aria-label="Cycle filter tags"
    onClick={() => { const i = (last + 1) % tags.length; setLast(i); setMask(1 << i); }}>+</button></div>;`,
    '11': `const [name, setName] = useState('Alex');
  const input = useRef(null);
  return <div className={'um11-wrap' + (name ? ' has-val' : '')}>
    <input ref={input} className="um11-input" aria-label="Editable name" placeholder="Name"
      value={name} onChange={e => setName(e.target.value)} />
    <button type="button" aria-label="Clear name" className="um11-clear" hidden={!name}
      onClick={() => { setName(''); input.current.focus(); }}>×</button>
  </div>;`,
    '13': `const [frequency, setFrequency] = useState('Weekly');
  return <div className="um13-group" role="group" aria-label="Frequency">
    {['Daily', 'Weekly'].map(label => <label key={label}
      className={'um13-item' + (frequency === label ? ' is-on' : '')}>
      <input type="radio" name="frequency" checked={frequency === label} onChange={() => setFrequency(label)} />
      <span className="um13-ring"><i /></span>{label}</label>)}
  </div>;`,
    '24': `const [selected, setSelected] = useState(2);
  return <div className="um24-tray" role="group" aria-label="Reaction tray">
    {['♡', '☺', '✦'].map((glyph, i) => <button type="button" key={glyph}
      aria-label={['Heart', 'Smile', 'Spark'][i]} aria-pressed={selected === i}
      className={'um24-btn' + (selected === i ? ' is-active' : '')}
      onClick={() => setSelected(i)}>{glyph}</button>)}
  </div>;`,
  };
  return headers + 'export default function ' + name + '() {\n  ' + recipes[moment.id] + '\n}';
}

function cssSnippet(moment: Moment, palette: MomentPalette, theme: ThemeMode, slow: boolean) {
  const rules = MOMENT_RULES[moment.id]!;
  const tokens = Object.entries(paletteTokens(palette, theme, slow)).map(([key, value]) => '  ' + key + ': ' + value + ';');
  return [':root {\n' + tokens.join('\n') + '\n}', SAMPLE_BASE_CSS, ...(rules.includes('um-spin') ? [SPIN_CSS] : []), rules, SAMPLE_STILL_CSS].join('\n\n');
}

function downloadFile(filename: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface InspectorProps {
  moment: Moment;
  open: boolean;
  slow: boolean;
  theme: ThemeMode;
  palette: MomentPalette;
  still: boolean;
  onClose: () => void;
  onSlow: () => void;
  notify: (text: string) => void;
}

function Inspector({ moment, open, slow, theme, palette, still, onClose, onSlow, notify }: InspectorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const code = useRef<HTMLElement>(null);
  const pack = useRef<HTMLDetailsElement>(null);
  const [language, setLanguage] = useState<'CSS' | 'React'>('CSS');
  const [copied, setCopied] = useState<string | null>(null);
  useBrowserLayoutEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
    if (!open) {
      setCopied(null);
      if (pack.current) pack.current.open = false;
    }
  }, [open]);
  // The registry primitive uses inline timing. Scale its own animations and transitions with the gallery clock.
  useEffect(() => {
    const el = pack.current;
    if (!open || !el) return;
    const sync = () => el.getAnimations({ subtree: true }).forEach(animation => animation.updatePlaybackRate(slow ? 0.25 : 1));
    sync();
    el.addEventListener('animationstart', sync);
    el.addEventListener('transitionrun', sync);
    return () => { el.removeEventListener('animationstart', sync); el.removeEventListener('transitionrun', sync); };
  }, [open, slow]);
  const snippet = open ? language === 'CSS' ? cssSnippet(moment, palette, theme, slow) : reactSnippet(moment) : '';
  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(snippet);
    } catch {
      if (!code.current) return;
      const range = document.createRange();
      range.selectNodeContents(code.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      if (!document.execCommand('copy')) { notify('Code selected · use your copy shortcut'); return; }
    }
    setCopied(snippet);
    notify(language + ' copied');
  }
  const variant: KineticVariant = moment.id === '04' ? 'like-burst' : moment.family === 'loaders' ? 'orbit-loader' : 'theme-switch';
  return <dialog ref={dialog} id="um-specs-dialog" className="um-dialog" data-eu-id="eu_L1_um_dialog" data-eu-mutable="OPEN"
    aria-labelledby="um-spec-name" data-state={open ? 'open' : 'closed'}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), summary, [tabindex="0"]')).filter(el => el.checkVisibility());
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }}>
    <div className="um-dialog-inner">
      <header className="um-dialog-head"><div>
        <span className="um-kicker">Specimen {moment.id} / 36</span><h2 id="um-spec-name">{moment.name}</h2>
      </div><button type="button" id="um-dialog-close" className="um-tool" onClick={onClose}>Close <span aria-hidden="true">×</span></button></header>
      <dl className="um-spec-grid"><div><dt>Family</dt><dd>{FAMILIES[moment.family].label}</dd></div>
        <div><dt>Easing curve</dt><dd>{moment.curve}</dd></div><div><dt>Interaction</dt><dd>{moment.action}</dd></div>
        <div><dt>Playback</dt><dd>{slow ? '0.25x' : '1.0x'}</dd></div></dl>
      <div className="um-code-head"><div className="um-segment" aria-label="Code language">{(['CSS', 'React'] as const).map(lang =>
        <button key={lang} type="button" aria-pressed={lang === language} onClick={() => { setLanguage(lang); setCopied(null); }}>{lang}</button>)}</div>
        <button type="button" className="um-tool" onClick={copy}>{copied === snippet ? 'Copied' : 'Copy ' + language}</button></div>
      <pre className="um-code" tabIndex={0} aria-label={language + ' source'}><code ref={code}>{snippet}</code></pre>
      <details className="um-pack" ref={pack}><summary>Kinetic Micro Pack</summary>
        <KineticMicroPack euId="eu_L2_um_pack" variant={variant} reducedMotion={still} />
      </details>
      <button type="button" className="um-tool" aria-pressed={slow} onClick={onSlow}>Slow Mo <b>{slow ? '0.25x' : '1.0x'}</b></button>
    </div>
  </dialog>;
}


export interface UiMomentsMatrixProps {
  euId?: string;
  theme?: string;
  palette?: string;
  layout?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function narrative(content: SemanticContentPayload | undefined, key: string, fallback: string) {
  const value = content?.narrativeAtoms[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

const layoutPaths: Record<MomentLayout, React.ReactNode> = {
  matrix: <path d="M2 2h4v4H2zM10 2h4v4h-4zM2 10h4v4H2zM10 10h4v4h-4z" />,
  spotlight: <path d="M2 2h7v12H2zM12 2h2v4h-2zM12 10h2v4h-2z" />,
  compact: <path d="M2 3h12v2H2zM2 8h12v2H2zM2 13h12v1H2z" />,
};

export function UiMomentsMatrix({
  euId = 'eu_L0_um_gallery', theme: themeProp = 'dark', palette: paletteProp = 'oled-mono',
  layout: layoutProp = 'matrix', reducedMotion, lowGpu = false, semanticContent,
}: UiMomentsMatrixProps): React.ReactElement {
  const preferredStill = useReducedMotion();
  const still = Boolean(reducedMotion) || preferredStill;
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(themeProp) ? themeProp : 'dark');
  const [palette, setPalette] = useState<MomentPalette>(isPalette(paletteProp) ? paletteProp : 'oled-mono');
  const [layout, setLayout] = useState<MomentLayout>(isLayout(layoutProp) ? layoutProp : 'matrix');
  const [category, setCategory] = useState<Category>('all');
  const [slow, setSlow] = useState(false);
  const [auto, setAuto] = useState(true);
  const [tourId, setTourId] = useState('');
  const [states, setStates] = useState<Record<string, SampleState>>({});
  const [inspected, setInspected] = useState(MOMENTS[0]!);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const stage = useRef<HTMLElement>(null);
  const previousRects = useRef<Map<string, DOMRect> | null>(null);
  const previousLayoutProp = useRef(layoutProp);
  const opener = useRef<HTMLElement | null>(null);
  const lastManual = useRef(new Map<string, number>());
  const cursor = useRef(0);
  const scope = scopedMoments(category);

  React.useInsertionEffect(() => {
    if (document.getElementById('kaiwu-ui-moments-styles') || getComputedStyle(document.documentElement).getPropertyValue('--um-card').trim()) return;
    const sheet = document.createElement('style');
    sheet.id = 'kaiwu-ui-moments-styles';
    sheet.textContent = UI_MOMENTS_STYLES_CSS;
    document.head.prepend(sheet);
  }, []);

  const switchLayout = useCallback((next: MomentLayout) => {
    if (next === layout) return;
    previousRects.current = stage.current && !still ? captureChildRects(stage.current) : null;
    setLayout(next);
  }, [layout, still]);

  useEffect(() => { if (isThemeMode(themeProp)) setTheme(themeProp); }, [themeProp]);
  useEffect(() => { if (isPalette(paletteProp)) setPalette(paletteProp); }, [paletteProp]);
  useEffect(() => {
    if (previousLayoutProp.current === layoutProp) return;
    previousLayoutProp.current = layoutProp;
    if (isLayout(layoutProp)) switchLayout(layoutProp);
  }, [layoutProp, switchLayout]);

  useBrowserLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    applyDocumentThemeState(el.ownerDocument, { theme, palette, layout, attrs: { 'data-um-slow': String(slow) } });
    el.ownerDocument.documentElement.style.colorScheme = theme;
    const rects = previousRects.current;
    previousRects.current = null;
    if (rects) playFlipFromRects(el, rects, { durationMs: 460, easingCssVar: '--um-ease', reducedMotion: still });
    if (still) cancelFlipAnimations(el);
  }, [theme, palette, layout, slow, still]);

  useEffect(() => {
    const el = stage.current;
    return () => cancelFlipAnimations(el);
  }, []);

  useEffect(() => {
    if (!auto || still || open) return;
    const visible = scopedMoments(category);
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const moment = visible[cursor.current % visible.length]!;
      cursor.current += 1;
      setTourId(moment.id);
      if (Date.now() - (lastManual.current.get(moment.id) ?? 0) < 12000 ||
          document.activeElement?.closest('[data-moment-id]')?.getAttribute('data-moment-id') === moment.id ||
          moment.states.includes('Paused') && moment.family === 'loaders') return;
      setStates(prev => ({ ...prev, [moment.id]: { phase: ((prev[moment.id]?.phase ?? moment.initial) + 1) % moment.states.length } }));
    }, slow ? 4600 : 1150);
    return () => window.clearInterval(timer);
  }, [auto, still, slow, open, category]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function filter(next: Category) {
    setCategory(next);
    cursor.current = 0;
    setTourId('');
  }
  function inspect(moment: Moment, source: HTMLElement) {
    opener.current = source;
    setInspected(moment);
    setOpen(true);
  }
  function close() {
    // close() removes modal inertness before explicitly restoring the invoking control.
    const dialog = document.querySelector<HTMLDialogElement>('dialog[data-eu-id="eu_L1_um_dialog"][open]');
    dialog?.close();
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }
  function exportCsv() {
    const rows = [['id', 'name', 'category', 'motion_curve'], ...scope.map(m => [m.id, m.name, m.family, m.curve])];
    const csv = rows.map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(',')).join('\r\n');
    downloadFile('ui-moments-' + category + '.csv', 'text/csv;charset=utf-8', csv + '\r\n');
    setNotice({ text: scope.length + ' specimen specifications exported' });
  }
  function exportTokens() {
    downloadFile('ui-moments-' + palette + '-' + theme + '.json', 'application/json', JSON.stringify(paletteTokens(palette, theme, slow), null, 2) + '\n');
    setNotice({ text: '20 design tokens exported' });
  }
  const speed = slow ? '0.25x' : '1.0x';
  return <main className="um-gallery" data-eu-id={euId} data-eu-mutable="SLOT_ONLY" data-eu-role="application"
    data-still={String(still)} data-low-gpu={String(lowGpu)}>
    <a className="um-skip" href="#um-stage">Skip to specimens</a>
    <header className="um-header" data-eu-id="eu_L1_um_header" data-eu-mutable="OPEN">
      <div className="um-mast" data-eu-id="eu_L2_um_masthead" data-eu-mutable="OPEN">
        <div className="um-heading"><div className="um-kicker"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="5" cy="5" r="3.1" /><circle cx="14" cy="5" r="3.1" /><circle cx="5" cy="14" r="3.1" /><circle cx="14" cy="14" r="3.1" opacity=".5" /></svg>
          Micro interactions / 06</div>
          <h1 id="um-gallery-title">{narrative(semanticContent, 'um.narrative.gallery_title', GALLERY_TITLE)}</h1>
          <p>{narrative(semanticContent, 'um.narrative.motion_summary', MOTION_SUMMARY)}</p>
        </div>
        <div className="um-display">
          <label className="um-select"><span className="um-swatch" aria-hidden="true" /><select aria-label="Palette" value={palette} onChange={event => {
            if (isPalette(event.target.value)) setPalette(event.target.value);
          }}>{PALETTE_IDS.map(id => <option key={id} value={id}>{PALETTES[id].label}</option>)}</select></label>
          <button type="button" id="um-theme-toggle" className="um-tool" data-state={theme} aria-label={'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              {theme === 'dark' ? <path d="M15 11.5A6.4 6.4 0 0 1 6.5 3 6.5 6.5 0 1 0 15 11.5Z" /> : <><circle cx="9" cy="9" r="3.3" /><path d="M9 1v2m0 12v2M1 9h2m12 0h2M3 3l1.5 1.5m9 9L15 15M15 3l-1.5 1.5m-9 9L3 15" /></>}
            </svg>{theme}</button>
          <div className="um-segment um-layout" aria-label="Gallery layout">
            {LAYOUT_IDS.map(id => <button type="button" key={id} aria-label={id} aria-pressed={layout === id} data-layout-choice={id} onClick={() => switchLayout(id)}>
              <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">{layoutPaths[id]}</svg>{id}</button>)}
          </div>
        </div>
      </div>
      <div className="um-controls" data-eu-id="eu_L2_um_controls" data-eu-mutable="LOCKED">
        <nav className="um-filter" data-eu-id="eu_L3_um_filters" data-eu-mutable="OPEN" aria-label="Filter specimens">
          {(['all', ...FAMILY_IDS] as const).map(id => <button type="button" key={id} data-category={id} aria-pressed={category === id}
            onClick={() => filter(id)}>{id === 'all' ? 'All 36' : FAMILIES[id].label}</button>)}
        </nav>
        <div className="um-clock" data-eu-id="eu_L3_um_clock" data-eu-mutable="OPEN">
          <button type="button" className="um-tool" id="um-auto-cycle" aria-pressed={auto && !still} disabled={still} onClick={() => { setAuto(!auto); setTourId(''); }}>
            <span className="um-led" aria-hidden="true" />Auto Cycle</button>
          <button type="button" className="um-tool" id="um-slow-toggle" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow Mo <b>{speed}</b></button>
        </div>
        <button type="button" id="um-specs-trigger" data-eu-id="eu_L3_um_specs" data-eu-mutable="OPEN" className="um-tool" aria-haspopup="dialog" aria-controls="um-specs-dialog"
          aria-expanded={open && opener.current?.id === 'um-specs-trigger'} onClick={event => inspect(scope.find(m => m.id === inspected.id) ?? scope[0]!, event.currentTarget)}>
          Specs <span aria-hidden="true">↗</span></button>
      </div>
    </header>
    <section ref={stage} className="um-stage" id="um-stage" tabIndex={-1} aria-label="Micro-interaction specimens"
      data-eu-id="eu_L1_um_stage" data-eu-mutable="OPEN" data-layout={layout} data-category={category} data-count={scope.length} data-speed={speed}>
      {MOMENTS.map(moment => {
        const state = states[moment.id] ?? { phase: moment.initial };
        const liked = moment.id === '04';
        const isSwitch = moment.id === '02' || moment.id === '22';
        const change = (next: SampleState) => {
          lastManual.current.set(moment.id, Date.now());
          setStates(prev => ({ ...prev, [moment.id]: next }));
        };
        return <article className="um-card" key={moment.id} hidden={category !== 'all' && category !== moment.family}
          data-moment-id={moment.id} data-family={moment.family} data-flip-id={moment.id} data-lead={scope[0]?.id === moment.id || undefined}
          data-eu-id={liked ? 'eu_L2_um_like' : undefined} data-eu-mutable={liked ? 'OPEN' : undefined}
          data-state={liked ? state.phase ? 'liked' : 'unliked' : stateName(moment, state)}
          data-current={auto && !still && tourId === moment.id || undefined}
          onClick={event => {
            if ((event.target as Element).closest('button, label, input')) return;
            const action = event.currentTarget.querySelector<HTMLElement>('.um-demo button, .um-demo input');
            if (action instanceof HTMLInputElement) action.focus();
            else action?.click();
          }}>
          <div className="um-card-head"><span className="um-id">{moment.id}</span>
            <button type="button" className="um-inspect" aria-label={'Inspect ' + moment.name} aria-haspopup="dialog" aria-controls="um-specs-dialog"
              onClick={event => inspect(moment, event.currentTarget)}>↗</button></div>
          <div className="um-demo">{ARTWORK[moment.id] ?
            <button type="button" className="um-sample" data-phase={state.phase} data-action="play" title={moment.action}
              id={liked ? 'um-like-toggle' : undefined} data-eu-id={liked ? 'eu_L3_um_heart' : undefined} data-eu-mutable={liked ? 'OPEN' : undefined}
              role={isSwitch ? 'switch' : undefined} aria-checked={isSwitch ? Boolean(state.phase) : undefined}
              aria-pressed={!isSwitch && moment.states.length === 2 ? Boolean(state.phase) : undefined}
              aria-label={moment.action + ' · ' + moment.states[state.phase]}
              onClick={() => change({ phase: (state.phase + 1) % moment.states.length })}>{ARTWORK[moment.id]}</button> :
            <EditableSample moment={moment} state={state} change={change} />}</div>
          <div className="um-caption"><h2>{moment.name}</h2><span title={FAMILIES[moment.family].label}>{FAMILIES[moment.family].code}</span></div>
        </article>;
      })}
    </section>
    <footer className="um-index" data-eu-id="eu_L1_um_index" data-eu-mutable="OPEN">
      <div className="um-index-head"><div><span className="um-kicker">Taxonomy index</span><h2>Motion families</h2></div>
        <div className="um-exports"><span>{scope.length} specimens</span><button type="button" className="um-tool" onClick={exportTokens}>Export tokens</button>
          <button type="button" className="um-tool" onClick={exportCsv}>Export CSV</button></div></div>
      <div className="um-families">{FAMILY_IDS.map(family => {
        const members = scopedMoments(family);
        return <section key={family} className="um-family" aria-label={FAMILIES[family].label + ' index'} data-eu-id={`eu_L2_um_${family}_grp`}
          data-eu-mutable={family === 'loaders' ? 'LOCKED' : 'OPEN'}>
          <h3><button className="um-family-filter" type="button" onClick={() => { filter(family); stage.current?.focus(); }}>
            {FAMILIES[family].title}<span>{String(members.length).padStart(2, '0')}</span></button></h3>
          <ul>{members.map(m => <li key={m.id}><button type="button" onClick={e => inspect(m, e.currentTarget)}><span>{m.id}</span>{m.name}</button></li>)}</ul>
        </section>;
      })}</div>
      <p className="um-credit">UI Moments · SVG Spinners / Utkarsh Verma</p>
    </footer>
    <Inspector moment={inspected} open={open} theme={theme} palette={palette} slow={slow} still={still}
      onClose={close} onSlow={() => setSlow(!slow)} notify={text => setNotice({ text })} />
    <div className="um-toast" role="status" aria-live="polite" data-eu-id="eu_L1_um_toast" data-eu-mutable="OPEN"
      data-state={notice ? 'open' : 'closed'}>{notice?.text}</div>
  </main>;
}

export default UiMomentsMatrix;
