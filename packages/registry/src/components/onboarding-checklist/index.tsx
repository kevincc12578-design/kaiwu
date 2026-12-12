import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  captureChildRects,
  playInterruptibleFlipFromRects,
} from '@kaiwu/layout-engine';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface ChecklistTask {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly actionLabel: string;
  readonly workingLabel: string;
}

export interface OnboardingChecklistProps {
  euId?: string;
  title?: string;
  initialCompletedCount?: number;
  showCompletedByDefault?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const DEFAULT_TASKS: readonly ChecklistTask[] = [
  { id: 'create-store', title: 'Create your store', subtitle: 'Choose a name and workspace handle', actionLabel: 'Start', workingLabel: 'Creating…' },
  { id: 'add-product', title: 'Add a product', subtitle: 'Upload media, pricing, and inventory', actionLabel: 'Start', workingLabel: 'Adding…' },
  { id: 'connect-domain', title: 'Connect a domain', subtitle: 'Verify DNS records and HTTPS', actionLabel: 'Start', workingLabel: 'Verifying…' },
  { id: 'setup-payments', title: 'Set up payments', subtitle: 'Accept cards, Apple Pay and Google Pay', actionLabel: 'Start', workingLabel: 'Enabling…' },
  { id: 'launch-store', title: 'Launch your store', subtitle: 'Remove the password page and go live', actionLabel: 'Start', workingLabel: 'Publishing…' },
];

const CHECKLIST_CSS = `
@keyframes kw-ob-spin { to { transform: rotate(360deg); } }
.kw-ob-card {
  width: 100%;
  max-width: 440px;
  box-sizing: border-box;
  border-radius: var(--kw-radius-lg);
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  padding: 20px;
  font-family: var(--kw-font-sans);
  color: var(--kw-ink);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.kw-ob-spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid #16a34a;
  border-top-color: transparent;
  display: inline-block;
  animation: kw-ob-spin 640ms linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .kw-ob-spinner { animation: none; }
}
`;

export function OnboardingChecklist({
  euId = 'eu_onboarding_checklist',
  title = 'Get started',
  initialCompletedCount = 3,
  showCompletedByDefault = true,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: OnboardingChecklistProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const safeInit = clamp(Math.trunc(Number(initialCompletedCount) || 0), 0, DEFAULT_TASKS.length);

  const [completedIds, setCompletedIds] = useState<string[]>(() =>
    DEFAULT_TASKS.slice(0, safeInit).map((t) => t.id),
  );
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [completedOpen, setCompletedOpen] = useState<boolean>(showCompletedByDefault);
  const listRef = useRef<HTMLDivElement | null>(null);
  const rectsRef = useRef<Map<string, DOMRect>>(new Map());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setCompletedIds(DEFAULT_TASKS.slice(0, safeInit).map((t) => t.id));
    setWorkingId(null);
  }, [safeInit]);

  useEffect(() => {
    setCompletedOpen(showCompletedByDefault);
  }, [showCompletedByDefault]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const completedSet = new Set(completedIds);
  const remaining = DEFAULT_TASKS.filter((t) => !completedSet.has(t.id));
  const completed = DEFAULT_TASKS.filter((t) => completedSet.has(t.id));

  useIsoLayoutEffect(() => {
    if (listRef.current && rectsRef.current.size > 0) {
      playInterruptibleFlipFromRects(listRef.current, rectsRef.current, {
        reducedMotion,
        spring: 'snappy',
      });
      rectsRef.current = new Map();
    }
  }, [completedIds, completedOpen, reducedMotion]);

  const captureBeforeMutate = () => {
    if (listRef.current) {
      rectsRef.current = captureChildRects(listRef.current);
    }
  };

  const triggerTask = (task: ChecklistTask) => {
    if (workingId === task.id) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setWorkingId(task.id);
    const delay = reducedMotion ? 0 : 420;
    timerRef.current = setTimeout(() => {
      captureBeforeMutate();
      setCompletedIds((prev) => (prev.includes(task.id) ? prev : [...prev, task.id]));
      setWorkingId(null);
    }, delay);
  };

  const handleReset = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    captureBeforeMutate();
    setWorkingId(null);
    setCompletedIds(DEFAULT_TASKS.slice(0, Math.min(2, DEFAULT_TASKS.length)).map((t) => t.id));
  };

  const total = DEFAULT_TASKS.length;
  const doneCount = completed.length;
  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const gap = 5.2;
  const segLen = circumference / total - gap;

  return (
    <section
      data-eu-id={euId}
      data-completed-count={doneCount}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root kw-ob-card"
      aria-label="分段进度环启动清单"
    >
      <style>{CHECKLIST_CSS}</style>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--kw-ink)' }}>
            {title}
          </h3>
          <div style={{ fontSize: 13, color: 'var(--kw-ink-muted)', marginTop: 2 }}>
            <BlurTextMorph
              compact
              text={`${doneCount} of ${total} complete`}
              reducedMotion={reducedMotion}
              lowGpu={lowGpu}
              blurPx={3}
              travelPx={4}
            />
          </div>
        </div>
        <svg viewBox="0 0 40 40" width="38" height="38" aria-label={`已完成 ${doneCount} / ${total}`} style={{ flex: 'none' }}>
          {DEFAULT_TASKS.map((task, idx) => {
            const filled = idx < doneCount;
            const rotate = -90 + (idx * 360) / total;
            return (
              <circle
                key={task.id}
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke={filled ? '#15803d' : 'var(--kw-border)'}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${circumference}`}
                transform={`rotate(${rotate} 20 20)`}
                style={{
                  transition: reducedMotion ? 'none' : `stroke 240ms ease, opacity 240ms ease`,
                  opacity: filled ? 1 : 0.72,
                }}
              />
            );
          })}
        </svg>
      </header>

      <div ref={listRef} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {remaining.map((task, idx) => {
          const isPrimary = idx === 0;
          const isWorking = workingId === task.id;
          return (
            <div
              key={task.id}
              data-flip-id={task.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 13px',
                borderRadius: 'var(--kw-radius-md)',
                border: isPrimary ? '1px solid var(--kw-border)' : '1px solid transparent',
                background: isPrimary ? 'var(--kw-surface-elevated)' : 'transparent',
                transition: reducedMotion ? 'none' : 'background-color 220ms ease, border-color 220ms ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 18,
                    height: 18,
                    marginTop: 1,
                    flex: 'none',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {isWorking ? (
                    <span className="kw-ob-spinner" />
                  ) : (
                    <span
                      style={{
                        width: 15,
                        height: 15,
                        borderRadius: '50%',
                        border: '1.5px dashed var(--kw-border)',
                        display: 'block',
                      }}
                    />
                  )}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--kw-ink)' }}>{task.title}</div>
                  {isPrimary && (
                    <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)', marginTop: 2 }}>{task.subtitle}</div>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={isWorking}
                onClick={() => triggerTask(task)}
                style={{
                  flex: 'none',
                  minWidth: 88,
                  padding: '6px 12px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: isPrimary && !isWorking ? '1px solid var(--kw-ink)' : '1px solid var(--kw-border)',
                  background: isPrimary && !isWorking ? 'var(--kw-ink)' : 'var(--kw-surface)',
                  color: isPrimary && !isWorking ? 'var(--kw-surface)' : 'var(--kw-ink)',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: isWorking ? 'default' : 'pointer',
                  transition: reducedMotion
                    ? 'none'
                    : `background-color 180ms ease, color 180ms ease, transform ${spring.durationMs}ms ${spring.easing}`,
                }}
              >
                {isWorking ? task.workingLabel : task.actionLabel}
              </button>
            </div>
          );
        })}

        <div
          data-flip-id="completed-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 6,
            borderTop: '1px solid var(--kw-border)',
            fontSize: 12.5,
            color: 'var(--kw-ink-muted)',
          }}
        >
          <button
            type="button"
            aria-expanded={completedOpen}
            onClick={() => {
              captureBeforeMutate();
              setCompletedOpen((v) => !v);
            }}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '2px 0',
              color: 'var(--kw-ink-muted)',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <span>Completed ({doneCount})</span>
            <svg
              viewBox="0 0 12 12"
              width="11"
              height="11"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{
                transform: completedOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
              }}
            >
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleReset}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '2px 4px',
              color: 'var(--kw-ink-muted)',
              fontSize: 12.5,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Reset
          </button>
        </div>

        {completedOpen && completed.map((task) => (
          <div
            key={task.id}
            data-flip-id={task.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '4px 6px',
              fontSize: 13,
              color: 'var(--kw-ink-muted)',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 17,
                height: 17,
                borderRadius: '50%',
                background: '#15803d',
                color: '#ffffff',
                display: 'grid',
                placeItems: 'center',
                flex: 'none',
              }}
            >
              <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2.5 6.3 5 8.8 9.5 3.6" />
              </svg>
            </span>
            <span>{task.title}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
