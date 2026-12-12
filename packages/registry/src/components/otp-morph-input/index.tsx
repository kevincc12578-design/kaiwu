import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion, useSpringCss } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export type OtpVerifyStatus = 'entering' | 'error' | 'verified';

export interface OtpMorphInputProps {
  euId?: string;
  email?: string;
  validCode?: string;
  presetState?: OtpVerifyStatus;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const OTP_CSS = `
@keyframes kw-otp-shake {
  0%, 100% { transform: translateX(0); }
  18% { transform: translateX(-7px); }
  38% { transform: translateX(6px); }
  58% { transform: translateX(-4.5px); }
  78% { transform: translateX(3px); }
}
.kw-otp-card {
  width: 100%;
  max-width: 420px;
  box-sizing: border-box;
  padding: 22px;
  border-radius: var(--kw-radius-lg);
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  font-family: var(--kw-font-sans);
  color: var(--kw-ink);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.kw-otp-shake {
  animation: kw-otp-shake 380ms cubic-bezier(0.36, 0.07, 0.19, 0.97);
}
.kw-otp-cell {
  width: 42px;
  height: 50px;
  border-radius: var(--kw-radius-md);
  border: 1.5px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  color: var(--kw-ink);
  text-align: center;
  font-family: var(--kw-font-mono);
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  outline: none;
  box-sizing: border-box;
}
.kw-otp-cell:focus {
  border-color: var(--kw-ink);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--kw-ink) 16%, transparent);
}
@media (max-width: 420px) {
  .kw-otp-cell { width: 36px; height: 44px; font-size: 17px; }
}
@media (prefers-reduced-motion: reduce) {
  .kw-otp-shake { animation: none; }
}
`;

export function OtpMorphInput({
  euId = 'eu_otp_morph_input',
  email = 'maya@arden.studio',
  validCode = '204816',
  presetState = 'entering',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: OtpMorphInputProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);

  const initialDigits = (mode: OtpVerifyStatus): string[] => {
    if (mode === 'verified') return validCode.slice(0, 6).split('');
    if (mode === 'error') return ['2', '0', '4', '8', '6', '1'];
    return ['2', '0', '4', '8', '6', ''];
  };

  const [digits, setDigits] = useState<string[]>(() => initialDigits(presetState));
  const [status, setStatus] = useState<OtpVerifyStatus>(presetState);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(presetState === 'error' ? 2 : 3);
  const [shakeKey, setShakeKey] = useState<number>(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    setStatus(presetState);
    setDigits(initialDigits(presetState));
    setAttemptsLeft(presetState === 'error' ? 2 : 3);
    if (presetState === 'error') setShakeKey((k) => k + 1);
  }, [presetState, validCode]);

  const evaluate = (nextDigits: string[]) => {
    const joined = nextDigits.join('');
    if (joined.length < 6) {
      setStatus('entering');
      return;
    }
    if (joined === validCode) {
      setStatus('verified');
    } else {
      setStatus('error');
      setAttemptsLeft((n) => Math.max(1, n - 1));
      setShakeKey((k) => k + 1);
    }
  };

  const updateCell = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    const next = [...digits];
    if (!cleaned) {
      next[index] = '';
      setDigits(next);
      setStatus('entering');
      return;
    }
    for (let i = 0; i < cleaned.length && index + i < 6; i += 1) {
      next[index + i] = cleaned[i]!;
    }
    setDigits(next);
    const nextFocus = Math.min(5, index + cleaned.length);
    inputRefs.current[nextFocus]?.focus();
    evaluate(next);
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const fillPreset = (code: string) => {
    const next = code.slice(0, 6).split('');
    setDigits(next);
    evaluate(next);
  };

  const isVerified = status === 'verified';
  const isError = status === 'error';
  const morphTransition = reducedMotion
    ? 'none'
    : `transform ${spring.durationMs}ms ${spring.easing}, opacity 200ms ease, filter 200ms ease`;

  return (
    <section
      data-eu-id={euId}
      data-state={status}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root kw-otp-card"
      aria-label="6 位验证码原地形变输入器"
    >
      <style>{OTP_CSS}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div
          aria-hidden="true"
          style={{
            width: 34,
            height: 34,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--kw-ink)',
          }}
        >
          <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
            <path d="m3.5 6 6.5 4.6L16.5 6" />
          </svg>
        </div>
        <div style={{ display: 'inline-flex', gap: 6 }}>
          <button
            type="button"
            onClick={() => fillPreset('204861')}
            style={{
              padding: '4px 8px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink-muted)',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Wrong code
          </button>
          <button
            type="button"
            onClick={() => fillPreset(validCode)}
            style={{
              padding: '4px 8px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Verify ({validCode})
          </button>
        </div>
      </div>

      <div>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--kw-ink)' }}>
          <BlurTextMorph
            compact
            text={isVerified ? 'Welcome back, Maya' : 'Check your email'}
            reducedMotion={reducedMotion}
            lowGpu={lowGpu}
          />
        </h3>
        <div
          role="status"
          aria-live="polite"
          style={{
            marginTop: 4,
            fontSize: 13,
            color: isError ? '#dc2626' : 'var(--kw-ink-muted)',
            transition: reducedMotion ? 'none' : 'color 180ms ease',
          }}
        >
          <BlurTextMorph
            compact
            text={
              isVerified
                ? 'Signed in. Opening your workspace…'
                : isError
                  ? `That code didn't work · ${attemptsLeft} attempts left`
                  : `Enter the code we sent to ${email}`
            }
            reducedMotion={reducedMotion}
            lowGpu={lowGpu}
            blurPx={3}
            travelPx={4}
          />
        </div>
      </div>

      {/* Shared slot: 6 OTP inputs morph cleanly into the green Verified pill without container jump */}
      <div style={{ position: 'relative', display: 'grid', placeItems: 'center', minHeight: 56 }}>
        <div
          key={isError ? `shake-${shakeKey}` : 'cells'}
          className={isError && !reducedMotion ? 'kw-otp-shake' : undefined}
          style={{
            gridArea: '1 / 1',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            opacity: isVerified ? 0 : 1,
            transform: isVerified ? 'scale(0.68)' : 'scale(1)',
            filter: isVerified && !reducedMotion && !lowGpu ? 'blur(6px)' : 'blur(0px)',
            pointerEvents: isVerified ? 'none' : 'auto',
            transition: morphTransition,
          }}
        >
          {digits.map((digit, index) => (
            <React.Fragment key={index}>
              {index === 3 && (
                <span aria-hidden="true" style={{ color: 'var(--kw-ink-muted)', fontWeight: 600, paddingInline: 2 }}>
                  –
                </span>
              )}
              <input
                ref={(el) => { inputRefs.current[index] = el; }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={digit}
                aria-label={`Verification digit ${index + 1}`}
                aria-invalid={isError}
                onChange={(e) => updateCell(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className="kw-otp-cell"
                style={{
                  borderColor: isError ? '#dc2626' : undefined,
                  color: isError ? '#dc2626' : 'var(--kw-ink)',
                  backgroundColor: isError ? 'color-mix(in srgb, #dc2626 7%, var(--kw-surface-elevated))' : undefined,
                  transition: reducedMotion ? 'none' : 'border-color 180ms ease, color 180ms ease, background-color 180ms ease',
                }}
              />
            </React.Fragment>
          ))}
        </div>

        <div
          aria-hidden={!isVerified}
          style={{
            gridArea: '1 / 1',
            justifySelf: 'start',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '10px 22px',
            borderRadius: 999,
            background: '#16a34a',
            color: '#ffffff',
            fontSize: 14,
            fontWeight: 600,
            boxShadow: lowGpu ? 'none' : '0 8px 20px rgba(22, 163, 74, 0.25)',
            opacity: isVerified ? 1 : 0,
            transform: isVerified ? 'scale(1)' : 'scale(1.16)',
            filter: !isVerified && !reducedMotion && !lowGpu ? 'blur(6px)' : 'blur(0px)',
            pointerEvents: isVerified ? 'auto' : 'none',
            transition: morphTransition,
          }}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.2 8.4 6.5 11.6 12.8 4.8" />
          </svg>
          <span>Verified</span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--kw-ink-muted)' }}>
        <span>{isVerified ? 'Not you?' : "Didn't get a code? Resend in 24s"}</span>
        <button
          type="button"
          onClick={() => {
            setStatus('entering');
            setDigits(['', '', '', '', '', '']);
            setAttemptsLeft(3);
            inputRefs.current[0]?.focus();
          }}
          style={{
            background: 'transparent',
            border: 'none',
            padding: '2px 4px',
            color: 'var(--kw-ink)',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {isVerified ? 'Switch account' : 'Clear'}
        </button>
      </div>
    </section>
  );
}
