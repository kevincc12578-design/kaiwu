import React, { useEffect, useRef, useState } from 'react';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export type FilmPhotoId = 'coast-street' | 'kyoto-alley' | 'shibuya-dusk' | 'kamakura-rail';

export interface CoverDropImporterProps {
  euId?: string;
  activePhotoId?: FilmPhotoId;
  simulateProgress?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const PHOTOS: ReadonlyArray<{
  id: FilmPhotoId;
  file: string;
  size: string;
  skyTop: string;
  skyBottom: string;
  ridge: string;
  accent: string;
}> = [
  { id: 'coast-street', file: 'coast-street.jpg', size: '2.6 MB', skyTop: '#cbd5e1', skyBottom: '#f8fafc', ridge: '#1e293b', accent: '#64748b' },
  { id: 'kyoto-alley', file: 'kyoto-alley.jpg', size: '3.1 MB', skyTop: '#fed7aa', skyBottom: '#fef3c7', ridge: '#431407', accent: '#ea580c' },
  { id: 'shibuya-dusk', file: 'shibuya-dusk.jpg', size: '4.0 MB', skyTop: '#1e1b4b', skyBottom: '#4c1d95', ridge: '#0f172a', accent: '#ec4899' },
  { id: 'kamakura-rail', file: 'kamakura-rail.jpg', size: '2.2 MB', skyTop: '#bae6fd', skyBottom: '#e0f2fe', ridge: '#0c4a6e', accent: '#0284c7' },
];

function FilmArt({ photo, height }: { photo: (typeof PHOTOS)[number]; height: number }) {
  return (
    <svg viewBox="0 0 240 140" width="100%" height={height} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={`kw-film-${photo.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={photo.skyTop} />
          <stop offset="100%" stopColor={photo.skyBottom} />
        </linearGradient>
      </defs>
      <rect width="240" height="140" fill={`url(#kw-film-${photo.id})`} />
      <circle cx="176" cy="36" r="18" fill={photo.accent} opacity="0.55" />
      <path d="M0 98 Q 62 72 118 92 T 240 84 L 240 140 L 0 140 Z" fill={photo.ridge} opacity="0.82" />
      <path d="M0 118 L 240 104 L 240 140 L 0 140 Z" fill={photo.ridge} />
      <rect x="26" y="64" width="38" height="58" rx="2" fill={photo.ridge} opacity="0.92" />
      <rect x="74" y="76" width="24" height="46" rx="2" fill={photo.accent} opacity="0.85" />
    </svg>
  );
}

export function CoverDropImporter({
  euId = 'eu_cover_drop_importer',
  activePhotoId = 'coast-street',
  simulateProgress = 100,
  reducedMotion: reducedMotionProp,
}: CoverDropImporterProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('tactile', reducedMotion);
  const [selectedId, setSelectedId] = useState<FilmPhotoId>(activePhotoId);
  const [progress, setProgress] = useState<number>(() => clamp(Math.round(simulateProgress), 0, 100));
  const [dragOver, setDragOver] = useState(false);
  const [saved, setSaved] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSelectedId(activePhotoId);
    setProgress(clamp(Math.round(simulateProgress), 0, 100));
    setSaved(false);
  }, [activePhotoId, simulateProgress]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const current = PHOTOS.find((p) => p.id === selectedId) ?? PHOTOS[0]!;

  const startImport = (photoId: FilmPhotoId) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setSelectedId(photoId);
    setSaved(false);
    if (reducedMotion) {
      setProgress(100);
      return;
    }
    setProgress(24);
    timerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 100;
        }
        return Math.min(100, prev + 19);
      });
    }, 95);
  };

  return (
    <section
      data-eu-id={euId}
      data-photo={selectedId}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="项目封面拖拽导入器"
      style={{
        width: '100%',
        maxWidth: 500,
        boxSizing: 'border-box',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'grid',
        gridTemplateColumns: 'minmax(112px, 132px) minmax(0, 1fr)',
        gap: 14,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--kw-ink)' }}>Japan trip</div>
        <div style={{ fontSize: 11, color: 'var(--kw-ink-muted)', marginTop: -4 }}>Drive · 4 photos</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {PHOTOS.map((photo) => {
            const active = photo.id === selectedId;
            return (
              <button
                key={photo.id}
                type="button"
                draggable
                aria-pressed={active}
                aria-label={`Import ${photo.file}`}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', photo.id)}
                onClick={() => startImport(photo.id)}
                style={{
                  padding: 0,
                  borderRadius: 6,
                  overflow: 'hidden',
                  border: active ? '2px solid var(--kw-accent)' : '1px solid var(--kw-border)',
                  cursor: 'grab',
                  background: 'var(--kw-surface-elevated)',
                  transform: active ? 'scale(0.97)' : 'scale(1)',
                  transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}, border-color 160ms ease`,
                }}
              >
                <FilmArt photo={photo} height={46} />
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
          <span style={{ fontWeight: 700, color: 'var(--kw-ink)' }}>Japan, on film</span>
          <span style={{ color: 'var(--kw-ink-muted)' }}>{saved ? 'Saved' : 'Draft'}</span>
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const dropped = e.dataTransfer.getData('text/plain') as FilmPhotoId;
            if (PHOTOS.some((p) => p.id === dropped)) startImport(dropped);
          }}
          style={{
            position: 'relative',
            borderRadius: 'var(--kw-radius-md)',
            overflow: 'hidden',
            border: dragOver ? '2px dashed var(--kw-accent)' : '1px solid var(--kw-border)',
            transform: dragOver ? 'scale(1.015)' : 'scale(1)',
            transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}, border-color 180ms ease`,
          }}
        >
          <FilmArt photo={current} height={136} />
          <div
            style={{
              position: 'absolute',
              left: 8,
              bottom: 8,
              padding: '3px 8px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.72)',
              color: '#f8fafc',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            {progress < 100 ? 'Importing…' : 'Cover ready'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>
            <span style={{ fontWeight: 600, color: 'var(--kw-ink)' }}>{current.file}</span>
            <span style={{ fontFamily: 'var(--kw-font-mono)' }}>{progress}%</span>
          </div>
          <div style={{ height: 5, borderRadius: 999, background: 'var(--kw-surface-elevated)', overflow: 'hidden' }}>
            <span
              style={{
                display: 'block',
                height: '100%',
                borderRadius: 999,
                background: progress === 100 ? '#15803d' : 'var(--kw-ink)',
                transformOrigin: 'left center',
                transform: `scaleX(${progress / 100})`,
                transition: reducedMotion ? 'none' : `transform 200ms ease, background-color 200ms ease`,
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          <button
            type="button"
            onClick={() => {
              if (timerRef.current) clearInterval(timerRef.current);
              setProgress(0);
              setSaved(false);
            }}
            style={{
              padding: '5px 10px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={progress < 100}
            onClick={() => setSaved(true)}
            style={{
              padding: '5px 12px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-ink)',
              background: saved ? '#15803d' : 'var(--kw-ink)',
              color: saved ? '#ffffff' : 'var(--kw-surface)',
              fontSize: 12,
              fontWeight: 600,
              cursor: progress === 100 ? 'pointer' : 'default',
              opacity: progress === 100 ? 1 : 0.5,
            }}
          >
            {saved ? '✓ Saved' : 'Save'}
          </button>
        </div>
      </div>
    </section>
  );
}
