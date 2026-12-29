import React from 'react';
import { Heading, WorkSurface, clamp, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface SculptScoreDialProps extends WorkProps {
  score?: number;
  min?: number;
  max?: number;
  ticks?: number;
  reference?: number;
  showDelta?: boolean;
  onReferenceChange?: (value: number) => void;
}
const styles = `
.kw-piece .sc-dial{display:grid;align-items:end;justify-items:center;position:relative;width:100%;max-width:420px;margin-inline:auto}
.kw-piece .sc-dial svg{grid-area:1/1;width:100%}
.kw-piece .sc-score {grid-area:1/1;display:grid;justify-items:center;padding-bottom:4%;gap:4px}
.kw-piece .sc-score b {font-size:clamp(36px,13cqi,62px);line-height:1.1;font-weight:670;letter-spacing:-.045em}
.kw-piece .sc-ref {display:flex;flex-direction:column;gap:5px}
`;
export function SculptScoreDial({ title = '信用分', score = 680, min = 300, max = 850, ticks = 68,
  reference = 668, showDelta = true, onReferenceChange, ...host }: SculptScoreDialProps) {
  const [anchor, setAnchor] = useSetting(reference);
  const valid = max > min && score >= min && score <= max;
  const total = Math.round(clamp(ticks, 8, 160));
  const progress = (score - min) / (max - min);
  const compare = clamp(anchor, min, max);
  const delta = score - compare;
  return <WorkSurface {...host} title={title} kind="sculpt-score-dial" styles={styles} width={472}>
    <Heading title={title}><span className="wp-meta">{min} – {max}</span></Heading>
    {!valid ? <p role="alert">当前分数或刻度范围无效</p> : <>
      <div className="sc-dial">
        <svg viewBox="0 0 320 168" aria-hidden="true">
          <path d="M16 154a144 144 0 0 1 288 0" pathLength="1" stroke="var(--wp-line)" fill="none" strokeWidth="8" strokeLinecap="round" />
          <path d="M16 154a144 144 0 0 1 288 0" pathLength="1" stroke="currentColor" fill="none" strokeWidth="8" strokeLinecap="round"
            strokeDasharray={progress + ' 1'} />
          {Array.from({ length: total + 1 }, (_, i) => <line key={i} x1="160" y1="20" x2="160" y2={i % 5 === 0 ? '41' : '35'}
            stroke="currentColor" strokeWidth="2.1" opacity={i / total <= progress ? .72 : .15}
            transform={'rotate(' + (i * 180 / total - 90) + ' 160 154)'} />)}
          {showDelta && <circle cx="160" cy="10" r="5" fill="var(--wp-base)" stroke="currentColor" strokeWidth="2"
            transform={'rotate(' + ((compare - min) / (max - min) * 180 - 90) + ' 160 154)'} />}
        </svg>
        <div className="sc-score"><b>{score}</b>
          {showDelta && <span className="wp-chip" role="status">{delta > 0 ? '+' : ''}{delta} 分</span>}</div>
      </div>
      {showDelta && <label className="wp-panel sc-ref">
        <span className="wp-row"><span className="wp-muted">参考分</span><b>{compare}</b></span>
        <input type="range" aria-label="参考分" min={min} max={max} step={1} value={compare} onChange={event => {
          const next = Number(event.currentTarget.value); setAnchor(next); onReferenceChange?.(next);
        }} />
      </label>}
    </>}
  </WorkSurface>;
}
