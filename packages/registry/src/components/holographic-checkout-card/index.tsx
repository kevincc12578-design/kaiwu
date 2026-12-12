import React, { useEffect, useRef, useState } from 'react';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export type BillingCycle = 'yearly' | 'monthly';
export type CardPresetId = 'visa-4242' | 'mc-8819';

export interface HolographicCheckoutCardProps {
  euId?: string;
  billingCycle?: BillingCycle;
  selectedCard?: CardPresetId;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const CHECKOUT_CSS = `
@keyframes kw-hc-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  45% { transform: translateX(5px); }
  70% { transform: translateX(-3px); }
}
.kw-hc-shake { animation: kw-hc-shake 360ms cubic-bezier(0.36, 0.07, 0.19, 0.97); }
@media (prefers-reduced-motion: reduce) { .kw-hc-shake { animation: none; } }
`;

export function HolographicCheckoutCard({
  euId = 'eu_holographic_checkout_card',
  billingCycle = 'yearly',
  selectedCard = 'visa-4242',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: HolographicCheckoutCardProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('tactile', reducedMotion);
  const [cycle, setCycle] = useState<BillingCycle>(billingCycle);
  const [card, setCard] = useState<CardPresetId>(selectedCard);
  const [payState, setPayState] = useState<'idle' | 'processing' | 'declined' | 'subscribed'>('idle');
  const [glare, setGlare] = useState<{ x: number; y: number; active: boolean }>({ x: 52, y: 44, active: false });
  const [shakeCount, setShakeCount] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setCycle(billingCycle); }, [billingCycle]);
  useEffect(() => { setCard(selectedCard); setPayState('idle'); }, [selectedCard]);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const isYearly = cycle === 'yearly';
  const totalText = isYearly ? '$2,400.00' : '$250.00';
  const suffixText = isYearly ? 'per year' : 'per month';
  const isVisa = card === 'visa-4242';

  const handleSubscribe = () => {
    if (payState === 'processing') return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setPayState('processing');
    timerRef.current = setTimeout(() => {
      if (isVisa) {
        setPayState('declined');
        setShakeCount((n) => n + 1);
      } else {
        setPayState('subscribed');
      }
    }, reducedMotion ? 0 : 480);
  };

  const handleCardPointerMove: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if (reducedMotion || lowGpu) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100);
    const y = clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100);
    setGlare({ x, y, active: true });
  };

  const tiltX = glare.active && !reducedMotion ? ((glare.y - 50) / 50) * -4 : 0;
  const tiltY = glare.active && !reducedMotion ? ((glare.x - 50) / 50) * 5 : 0;

  return (
    <section
      data-eu-id={euId}
      data-state={payState}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="全息镭射结账卡片"
      style={{
        width: '100%',
        maxWidth: 520,
        boxSizing: 'border-box',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: 16,
      }}
    >
      <style>{CHECKOUT_CSS}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)' }}>Subscribe to Studio Ultra</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
            <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
              <BlurTextMorph compact text={totalText} reducedMotion={reducedMotion} lowGpu={lowGpu} />
            </span>
            <span style={{ fontSize: 12, color: 'var(--kw-ink-muted)' }}>{suffixText}</span>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="计费周期"
          style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            padding: 3,
            borderRadius: 'var(--kw-radius-sm)',
            background: 'var(--kw-surface-elevated)',
            border: '1px solid var(--kw-border)',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 3,
              bottom: 3,
              left: 3,
              width: 'calc((100% - 6px) / 2)',
              borderRadius: 'calc(var(--kw-radius-sm) - 1px)',
              background: 'var(--kw-surface)',
              border: '1px solid var(--kw-border)',
              transform: `translateX(${isYearly ? '100%' : '0%'})`,
              transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
              pointerEvents: 'none',
            }}
          />
          {(['monthly', 'yearly'] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={cycle === option}
              onClick={() => setCycle(option)}
              style={{
                position: 'relative',
                zIndex: 1,
                border: 'none',
                background: 'transparent',
                padding: '5px 6px',
                fontSize: 12,
                fontWeight: cycle === option ? 700 : 500,
                color: cycle === option ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
                cursor: 'pointer',
              }}
            >
              {option === 'yearly' ? 'Yearly -20%' : 'Monthly'}
            </button>
          ))}
        </div>

        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: 'var(--kw-ink-muted)' }}>
          <li>✓ Unlimited projects</li>
          <li>✓ 8K exports, no watermark</li>
          <li>✓ Priority render queue</li>
          <li>✓ 5 team seats</li>
        </ul>

        <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--kw-border)', display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
          <span>Total due today</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{totalText}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
          <span style={{ fontWeight: 600, color: 'var(--kw-ink)' }}>Pay with card</span>
          <button
            type="button"
            onClick={() => {
              setCard((c) => (c === 'visa-4242' ? 'mc-8819' : 'visa-4242'));
              setPayState('idle');
            }}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '2px 4px',
              color: 'var(--kw-accent)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Change card
          </button>
        </div>

        <div
          key={payState === 'declined' ? `card-err-${shakeCount}` : 'card'}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={() => setGlare((g) => ({ ...g, active: false }))}
          className={payState === 'declined' && !reducedMotion ? 'kw-hc-shake' : undefined}
          style={{
            position: 'relative',
            borderRadius: 14,
            padding: 16,
            minHeight: 124,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
            border: '1px solid var(--kw-border)',
            background: isVisa
              ? 'linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%)'
              : 'linear-gradient(135deg, #18181b 0%, #27272a 100%)',
            color: isVisa ? '#111827' : '#f8fafc',
            transform: `perspective(600px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`,
            transition: reducedMotion
              ? 'none'
              : `transform ${glare.active ? '80ms linear' : `${spring.durationMs}ms ${spring.easing}`}`,
          }}
        >
          {!lowGpu && (
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                opacity: glare.active ? 0.62 : 0.34,
                background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.68), transparent 46%), linear-gradient(${115 + (glare.x - 50) * 0.6}deg, rgba(244,114,182,0.28), rgba(56,189,248,0.34), rgba(163,230,53,0.28), rgba(251,191,36,0.28))`,
                transition: reducedMotion ? 'none' : 'opacity 200ms ease',
              }}
            />
          )}
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ width: 28, height: 20, borderRadius: 4, border: '1px solid currentColor', opacity: 0.45 }} />
            <span style={{ fontWeight: 800, fontSize: 13, letterSpacing: '0.06em' }}>{isVisa ? 'VISA' : 'MASTERCARD'}</span>
          </div>
          <div style={{ position: 'relative', zIndex: 1, fontFamily: 'var(--kw-font-mono)', fontSize: 14, letterSpacing: '0.12em', fontWeight: 600 }}>
            {isVisa ? '•••• •••• •••• 4242' : '•••• •••• •••• 8819'}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSubscribe}
          style={{
            width: '100%',
            padding: '10px 14px',
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid transparent',
            background: payState === 'subscribed' ? '#15803d' : 'var(--kw-ink)',
            color: payState === 'subscribed' ? '#ffffff' : 'var(--kw-surface)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            transition: reducedMotion ? 'none' : 'background-color 200ms ease, transform 180ms ease',
          }}
        >
          {payState === 'processing'
            ? 'Authorizing…'
            : payState === 'subscribed'
              ? '✓ Subscribed'
              : 'Subscribe'}
        </button>

        <div
          role="status"
          aria-live="polite"
          style={{
            minHeight: 18,
            fontSize: 12,
            color: payState === 'declined' ? '#dc2626' : payState === 'subscribed' ? '#15803d' : 'var(--kw-ink-muted)',
          }}
        >
          {payState === 'declined'
            ? 'Visa •••• 4242 was declined. Click Change card to try 8819.'
            : payState === 'subscribed'
              ? 'Payment confirmed on Mastercard •••• 8819.'
              : isVisa
                ? 'Visa ending 4242 · triggers declined state'
                : 'Mastercard ending 8819 · instant approval'}
        </div>
      </div>
    </section>
  );
}
