import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export type SdkLanguageId = 'node' | 'python' | 'go' | 'curl';

export interface SdkCodeSwitcherProps {
  euId?: string;
  language?: SdkLanguageId;
  endpoint?: string;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const LANGUAGES: ReadonlyArray<{ id: SdkLanguageId; label: string; snippet: string }> = [
  {
    id: 'node',
    label: 'Node.js',
    snippet: `import { Pulse } from "@pulse/node";

const pulse = new Pulse();
await pulse.track("signup", {
  plan: "pro",
  seats: 12,
});`,
  },
  {
    id: 'python',
    label: 'Python',
    snippet: `from pulse import Pulse

client = Pulse()
client.track("signup", {
    "plan": "pro",
    "seats": 12,
})`,
  },
  {
    id: 'go',
    label: 'Go',
    snippet: `client := pulse.NewFromEnv()
err := client.Track(ctx, "signup", pulse.Props{
    "plan":  "pro",
    "seats": 12,
})`,
  },
  {
    id: 'curl',
    label: 'cURL',
    snippet: `curl -X POST "$PULSE_ORIGIN/v1/track" \\
  -H "Authorization: Bearer $PULSE_KEY" \\
  -d '{"event":"signup","plan":"pro","seats":12}'`,
  },
];

export function SdkCodeSwitcher({
  euId = 'eu_sdk_code_switcher',
  language = 'node',
  endpoint = 'POST /v1/track',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: SdkCodeSwitcherProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const [activeLang, setActiveLang] = useState<SdkLanguageId>(language);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setActiveLang(language);
  }, [language]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const activeIndex = Math.max(0, LANGUAGES.findIndex((l) => l.id === activeLang));
  const current = LANGUAGES[activeIndex] ?? LANGUAGES[0]!;

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(current.snippet).catch(() => {});
    }
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section
      data-eu-id={euId}
      data-language={activeLang}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="多语言 SDK 代码切换卡片"
      style={{
        width: '100%',
        maxWidth: 480,
        boxSizing: 'border-box',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--kw-ink)' }}>Send your first event</h3>
          <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--kw-ink-muted)' }}>
            The SDKs read PULSE_KEY from your environment.
          </p>
        </div>
        <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>
          {endpoint}
        </span>
      </div>

      <div
        style={{
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 10px',
            borderBottom: '1px solid var(--kw-border)',
          }}
        >
          <div
            role="tablist"
            aria-label="SDK 语言选择"
            style={{
              position: 'relative',
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              padding: 2,
              borderRadius: 'var(--kw-radius-sm)',
              background: 'color-mix(in srgb, var(--kw-border) 28%, transparent)',
              minWidth: 236,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 2,
                bottom: 2,
                left: 2,
                width: 'calc((100% - 4px) / 4)',
                borderRadius: 'calc(var(--kw-radius-sm) - 1px)',
                background: 'var(--kw-surface)',
                border: '1px solid var(--kw-border)',
                boxShadow: lowGpu ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.08)',
                transform: `translateX(${activeIndex * 100}%)`,
                transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
                pointerEvents: 'none',
                boxSizing: 'border-box',
              }}
            />
            {LANGUAGES.map((item) => {
              const active = item.id === activeLang;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveLang(item.id);
                    setCopied(false);
                  }}
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    padding: '5px 8px',
                    border: 'none',
                    borderRadius: 'var(--kw-radius-sm)',
                    background: 'transparent',
                    color: active ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
                    fontSize: 12,
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: reducedMotion ? 'none' : 'color 180ms ease',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            aria-live="polite"
            style={{
              minWidth: 78,
              display: 'inline-grid',
              placeItems: 'center',
              padding: '5px 10px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: copied ? 'var(--kw-ink)' : 'var(--kw-surface)',
              color: copied ? 'var(--kw-surface)' : 'var(--kw-ink)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              transition: reducedMotion ? 'none' : 'background-color 180ms ease, color 180ms ease',
            }}
          >
            <span
              style={{
                gridArea: '1 / 1',
                opacity: copied ? 0 : 1,
                transform: copied ? 'translateY(-4px)' : 'translateY(0)',
                transition: reducedMotion ? 'none' : `opacity 160ms ease, transform ${spring.durationMs}ms ${spring.easing}`,
              }}
            >
              Copy
            </span>
            <span
              style={{
                gridArea: '1 / 1',
                opacity: copied ? 1 : 0,
                transform: copied ? 'translateY(0)' : 'translateY(4px)',
                transition: reducedMotion ? 'none' : `opacity 160ms ease, transform ${spring.durationMs}ms ${spring.easing}`,
              }}
            >
              ✓ Copied
            </span>
          </button>
        </div>

        <div style={{ display: 'grid', padding: '14px 14px 16px', overflowX: 'auto' }}>
          {LANGUAGES.map((item) => {
            const active = item.id === activeLang;
            return (
              <pre
                key={item.id}
                aria-hidden={!active}
                style={{
                  gridArea: '1 / 1',
                  margin: 0,
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  color: 'var(--kw-ink)',
                  opacity: active ? 1 : 0,
                  transform: active ? 'translateY(0)' : 'translateY(4px)',
                  filter: active || reducedMotion || lowGpu ? 'blur(0px)' : 'blur(4px)',
                  pointerEvents: active ? 'auto' : 'none',
                  transition: reducedMotion
                    ? 'none'
                    : `opacity 190ms ease, transform ${spring.durationMs}ms ${spring.easing}, filter 190ms ease`,
                }}
              >
                <code>{item.snippet}</code>
              </pre>
            );
          })}
        </div>
      </div>
    </section>
  );
}
