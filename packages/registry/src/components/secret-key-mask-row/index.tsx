import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpringCss } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export interface SecretKeyMaskRowProps {
  euId?: string;
  initiallyMasked?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const RAW_KEY = 'demo_kaiwu_example_only_00001';
const MASKED_KEY = 'demo_kaiwu  ••••  00001';

export function SecretKeyMaskRow({
  euId = 'eu_secret_key_mask_row',
  initiallyMasked = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: SecretKeyMaskRowProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const [masked, setMasked] = useState<boolean>(initiallyMasked);
  const [copied, setCopied] = useState<boolean>(initiallyMasked);
  const [done, setDone] = useState<boolean>(false);
  const [revokedProd, setRevokedProd] = useState<boolean>(false);

  useEffect(() => {
    setMasked(initiallyMasked);
    setCopied(initiallyMasked);
    setDone(false);
  }, [initiallyMasked]);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(RAW_KEY).catch(() => {});
    }
    setCopied(true);
    setMasked(true);
  };

  const handleCreate = () => {
    setDone(false);
    setMasked(false);
    setCopied(false);
    setRevokedProd(false);
  };

  const activeCount = (done ? 2 : 3) - (revokedProd ? 1 : 0);

  return (
    <section
      data-eu-id={euId}
      data-masked={masked ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="API Key 复制与自动脱敏行"
      style={{
        width: '100%',
        maxWidth: 460,
        boxSizing: 'border-box',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: 'var(--kw-ink)' }}>API keys</h3>
          <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)', marginTop: 2 }}>
            {activeCount} of 4 keys active
          </div>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          style={{
            padding: '6px 11px',
            borderRadius: 'var(--kw-radius-sm)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            color: 'var(--kw-ink)',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          + Create key
        </button>
      </header>

      {!done && (
        <div
          style={{
            padding: 13,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--kw-ink)' }}>Mobile app</span>
            <button
              type="button"
              onClick={handleCopy}
              aria-live="polite"
              style={{
                minWidth: 88,
                padding: '5px 11px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-ink)',
                background: copied ? 'var(--kw-ink)' : 'var(--kw-surface)',
                color: copied ? 'var(--kw-surface)' : 'var(--kw-ink)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                transition: reducedMotion ? 'none' : `background-color 180ms ease, color 180ms ease, transform ${spring.durationMs}ms ${spring.easing}`,
              }}
            >
              <BlurTextMorph
                compact
                text={copied ? '✓ Copied' : 'Copy key'}
                reducedMotion={reducedMotion}
                lowGpu={lowGpu}
                blurPx={3}
                travelPx={3}
              />
            </button>
          </div>

          <div
            style={{
              padding: '9px 11px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface)',
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 12,
              overflowX: 'auto',
              display: 'grid',
              alignItems: 'center',
            }}
          >
            <span
              aria-hidden={masked}
              style={{
                gridArea: '1 / 1',
                whiteSpace: 'nowrap',
                opacity: masked ? 0 : 1,
                transform: masked ? 'scaleX(0.92)' : 'scaleX(1)',
                filter: masked && !reducedMotion && !lowGpu ? 'blur(5px)' : 'blur(0px)',
                transition: reducedMotion ? 'none' : `opacity 200ms ease, transform ${spring.durationMs}ms ${spring.easing}, filter 200ms ease`,
              }}
            >
              {RAW_KEY}
            </span>
            <span
              aria-hidden={!masked}
              style={{
                gridArea: '1 / 1',
                whiteSpace: 'nowrap',
                justifySelf: 'end',
                opacity: masked ? 1 : 0,
                transform: masked ? 'scaleX(1)' : 'scaleX(1.06)',
                filter: !masked && !reducedMotion && !lowGpu ? 'blur(5px)' : 'blur(0px)',
                transition: reducedMotion ? 'none' : `opacity 200ms ease, transform ${spring.durationMs}ms ${spring.easing}, filter 200ms ease`,
              }}
            >
              {MASKED_KEY}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
            <span style={{ color: 'var(--kw-ink-muted)' }}>
              <BlurTextMorph
                compact
                text={copied ? 'Copied. Keep it somewhere safe.' : 'Visible once. Copy before leaving.'}
                reducedMotion={reducedMotion}
                lowGpu={lowGpu}
                blurPx={3}
                travelPx={3}
              />
            </span>
            <button
              type="button"
              onClick={() => setDone(true)}
              style={{
                padding: '4px 10px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface)',
                color: 'var(--kw-ink)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, opacity: revokedProd ? 0.5 : 1 }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>Production server</div>
            <div style={{ fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>Created Oct 2 · Last used 3h ago</div>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 12, color: 'var(--kw-ink-muted)' }}>demo_••••8f2a</span>
            <button
              type="button"
              onClick={() => setRevokedProd((v) => !v)}
              style={{
                padding: '4px 8px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface-elevated)',
                color: revokedProd ? 'var(--kw-ink)' : '#dc2626',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {revokedProd ? 'Restore' : 'Revoke'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 10, borderTop: '1px solid var(--kw-border)' }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>Staging</div>
            <div style={{ fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>Created Sep 14 · Never used</div>
          </div>
          <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 12, color: 'var(--kw-ink-muted)' }}>demo_••••c41d</span>
        </div>
      </div>
    </section>
  );
}
