import React, { useEffect, useState } from 'react';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export interface FluidAccordionProps {
  euId?: string;
  defaultOpenIndex?: number;
  allowMultiple?: boolean;
  reducedMotion?: boolean;
}

const FAQ_ITEMS = [
  {
    id: 'trial',
    q: 'Is there a free trial?',
    a: 'Every workspace starts with a 14-day full-feature trial. No credit card is required until you publish to production.',
  },
  {
    id: 'change-plans',
    q: 'Can I change plans later?',
    a: 'Yes. Upgrades apply immediately with prorated billing, and downgrades take effect at the start of your next cycle.',
  },
  {
    id: 'seats',
    q: 'How do seats work?',
    a: 'Only editors who push revisions count as billable seats. Unlimited stakeholders can review and approve snapshots free.',
  },
  {
    id: 'refunds',
    q: 'Do you offer refunds?',
    a: 'Annual subscriptions are eligible for a full refund within 14 days of purchase or renewal.',
  },
  {
    id: 'cancel',
    q: 'What happens if I cancel?',
    a: 'Your workspace stays read-only for 90 days so your team can export React source bundles and signed witnesses anytime.',
  },
] as const;

export function FluidAccordion({
  euId = 'eu_fluid_accordion',
  defaultOpenIndex = 1,
  allowMultiple = false,
  reducedMotion: reducedMotionProp,
}: FluidAccordionProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const safeDefault = clamp(Math.trunc(Number(defaultOpenIndex) || 0), 0, FAQ_ITEMS.length - 1);

  const [openIds, setOpenIds] = useState<string[]>(() => [FAQ_ITEMS[safeDefault]!.id]);

  useEffect(() => {
    setOpenIds([FAQ_ITEMS[safeDefault]!.id]);
  }, [safeDefault, allowMultiple]);

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const exists = prev.includes(id);
      if (allowMultiple) {
        return exists ? prev.filter((item) => item !== id) : [...prev, id];
      }
      return exists ? [] : [id];
    });
  };

  return (
    <section
      data-eu-id={euId}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="丝滑 FAQ 手风琴"
      style={{
        width: '100%',
        maxWidth: 420,
        boxSizing: 'border-box',
        padding: 20,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <header style={{ paddingBottom: 4 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--kw-ink)' }}>Plans &amp; billing</h3>
        <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)', marginTop: 2 }}>Help Center · Updated Nov 2</div>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {FAQ_ITEMS.map((item) => {
          const isOpen = openIds.includes(item.id);
          return (
            <div
              key={item.id}
              style={{
                borderRadius: 'var(--kw-radius-md)',
                background: isOpen ? 'var(--kw-surface-elevated)' : 'transparent',
                transition: reducedMotion ? 'none' : 'background-color 200ms ease',
              }}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggle(item.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '11px 12px',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--kw-ink)',
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span>{item.q}</span>
                <svg
                  viewBox="0 0 14 14"
                  width="13"
                  height="13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{
                    flex: 'none',
                    color: 'var(--kw-ink-muted)',
                    transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
                  }}
                >
                  <path d="M3 5.2 7 9.2l4-4" />
                </svg>
              </button>

              <div
                style={{
                  display: 'grid',
                  gridTemplateRows: isOpen ? '1fr' : '0fr',
                  transition: reducedMotion ? 'none' : `grid-template-rows ${spring.durationMs}ms ${spring.easing}`,
                }}
              >
                <div style={{ overflow: 'hidden' }}>
                  <p
                    style={{
                      margin: 0,
                      padding: '0 12px 12px',
                      fontSize: 12.5,
                      lineHeight: 1.55,
                      color: 'var(--kw-ink-muted)',
                      opacity: isOpen ? 1 : 0,
                      transform: isOpen ? 'translateY(0)' : 'translateY(-4px)',
                      transition: reducedMotion ? 'none' : `opacity 180ms ease, transform ${spring.durationMs}ms ${spring.easing}`,
                    }}
                  >
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
