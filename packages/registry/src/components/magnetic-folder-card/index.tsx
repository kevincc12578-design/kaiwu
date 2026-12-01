import React, { useRef, useState } from 'react';
import { clamp, springTransitionMs, useReducedMotion } from '../../shared/hooks.js';

export interface MagneticFolderItem {
  num: string;
  title: string;
  description: string;
  tag: string;
}

export interface MagneticFolderCardProps {
  euId?: string;
  flapTilt?: number;
  sheetLift?: number;
  stiffness?: number;
  damping?: number;
  items?: MagneticFolderItem[];
  reducedMotion?: boolean;
  lowGpu?: boolean;
  onActiveChange?: (index: number) => void;
}

const DEFAULT_FOLDERS: MagneticFolderItem[] = [
  { num: '01', title: '契约核心档案', description: '单一真相源与局部改写护栏。', tag: 'KERNEL' },
  { num: '02', title: '活体组件仓库', description: '十二枚可调参无障碍组件资产。', tag: 'REGISTRY' },
  { num: '03', title: '实机证伪证明', description: '多视口与 WebGL 预算证据链。', tag: 'WITNESS' },
];

export function MagneticFolderCard({
  euId = 'eu_magnetic_folder_card',
  flapTilt = -18,
  sheetLift = 22,
  stiffness = 220,
  damping = 26,
  items = DEFAULT_FOLDERS,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  onActiveChange,
}: MagneticFolderCardProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [active, setActive] = useState(0);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const safeTilt = clamp(Number(flapTilt) || -18, -35, -5);
  const safeLift = clamp(Number(sheetLift) || 22, 8, 36);
  const durMs = springTransitionMs(Number(stiffness) || 220, Number(damping) || 26, reducedMotion);
  const transition = reducedMotion ? 'none' : `transform ${durMs}ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow ${durMs}ms ease`;

  const selectIndex = (idx: number, moveFocus = false) => {
    const next = ((idx % items.length) + items.length) % items.length;
    setActive(next);
    onActiveChange?.(next);
    if (moveFocus) {
      buttonRefs.current[next]?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectIndex(idx + 1, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectIndex(idx - 1, true);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectIndex(idx);
    }
  };

  return (
    <section
      data-eu-id={euId}
      data-active-folder={String(active)}
      className="kw-root"
      aria-label="磁吸 3D 文件夹组"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: '32px 16px 20px',
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
      }}
    >
      <div
        role="listbox"
        aria-label="选择文件夹档案"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(144px, 1fr))',
          gap: 18,
          perspective: 900,
          alignItems: 'end',
        }}
      >
        {items.map((folder, i) => {
          const isAct = active === i;
          return (
            <button
              key={folder.num}
              ref={(el) => {
                buttonRefs.current[i] = el;
              }}
              type="button"
              role="option"
              aria-selected={isAct}
              onMouseEnter={() => selectIndex(i)}
              onClick={() => selectIndex(i)}
              onKeyDown={(e) => handleKeyDown(e, i)}
              style={{
                position: 'relative',
                width: '100%',
                minHeight: 196,
                padding: 0,
                border: `1px solid ${isAct ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                borderRadius: 'var(--kw-radius-lg)',
                background: 'var(--kw-bg)',
                textAlign: 'left',
                cursor: 'pointer',
                transform: isAct && !reducedMotion
                  ? 'perspective(700px) translateY(-10px) scale(1.03)'
                  : 'perspective(700px) translateY(2px) scale(0.98)',
                boxShadow: isAct && !lowGpu ? '0 18px 34px var(--kw-specular)' : 'none',
                transition,
                zIndex: isAct ? 10 : 1,
              }}
            >
              {/* Back sheet */}
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 10,
                  right: 10,
                  top: 12,
                  height: 68,
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface-elevated)',
                  transform: isAct && !reducedMotion
                    ? `translateY(-${safeLift + 4}px) rotateZ(-2.6deg)`
                    : 'none',
                  opacity: isAct ? 0.96 : 0.55,
                  transition,
                  pointerEvents: 'none',
                }}
              />
              {/* Accent sheet */}
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 8,
                  right: 8,
                  top: 8,
                  height: 72,
                  borderRadius: 'var(--kw-radius-md)',
                  background: 'var(--kw-accent)',
                  opacity: isAct ? 0.92 : 0.45,
                  transform: isAct && !reducedMotion
                    ? `translateY(-${safeLift}px) rotateZ(2.2deg)`
                    : 'none',
                  transition,
                  pointerEvents: 'none',
                }}
              />
              {/* Front 3D perspective flap */}
              <span
                style={{
                  position: 'relative',
                  marginTop: 38,
                  minHeight: 158,
                  width: '100%',
                  borderRadius: '11px 13px 15px 15px',
                  borderTop: '1px solid var(--kw-border)',
                  background: 'var(--kw-surface-elevated)',
                  color: 'var(--kw-ink)',
                  transformOrigin: 'bottom center',
                  transform: isAct && !reducedMotion
                    ? `perspective(520px) rotateX(${safeTilt}deg) translateY(2px)`
                    : 'none',
                  transition,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--kw-font-mono)' }}>
                    {folder.num}
                  </strong>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      fontFamily: 'var(--kw-font-mono)',
                      padding: '2px 6px',
                      borderRadius: 'var(--kw-radius-sm)',
                      border: '1px solid var(--kw-border)',
                      color: isAct ? 'var(--kw-accent)' : 'var(--kw-ink-muted)',
                    }}
                  >
                    {folder.tag}
                  </span>
                </span>
                <span>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                    {folder.title}
                  </span>
                  <span style={{ display: 'block', fontSize: 11.5, color: 'var(--kw-ink-muted)', lineHeight: 1.4 }}>
                    {folder.description}
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default MagneticFolderCard;
