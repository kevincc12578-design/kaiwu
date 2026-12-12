import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpringCss } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export type ExplorerNodeId = 'root' | 'clients' | 'holiday' | 'final-selects';

export interface BreadcrumbFileExplorerProps {
  euId?: string;
  initialPath?: 'root' | 'clients' | 'final-selects';
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

interface DirItem {
  readonly id: string;
  readonly name: string;
  readonly size: string;
  readonly kind: 'folder' | 'image';
  readonly swatch?: string;
  readonly targetNode?: ExplorerNodeId;
}

const TREE: Record<ExplorerNodeId, {
  readonly trail: readonly ExplorerNodeId[];
  readonly label: string;
  readonly summaryLeft: string;
  readonly summaryRight: string;
  readonly items: readonly DirItem[];
}> = {
  root: {
    trail: ['root'],
    label: 'Fieldwork',
    summaryLeft: '2 folders',
    summaryRight: '103.4 GB',
    items: [
      { id: 'dir-clients', name: 'Clients', size: '30.2 GB', kind: 'folder', targetNode: 'clients' },
      { id: 'dir-holiday', name: 'Holiday 2026', size: '73.2 GB', kind: 'folder', targetNode: 'holiday' },
    ],
  },
  clients: {
    trail: ['root', 'clients'],
    label: 'Clients',
    summaryLeft: '3 folders',
    summaryRight: '30.2 GB',
    items: [
      { id: 'c1', name: 'Maison Olive', size: '9.1 GB', kind: 'folder', targetNode: 'final-selects' },
      { id: 'c2', name: 'Halden Coffee', size: '14.3 GB', kind: 'folder', targetNode: 'final-selects' },
      { id: 'c3', name: 'Northpoint', size: '6.8 GB', kind: 'folder', targetNode: 'final-selects' },
    ],
  },
  holiday: {
    trail: ['root', 'holiday'],
    label: 'Holiday 2026',
    summaryLeft: '2 folders',
    summaryRight: '73.2 GB',
    items: [
      { id: 'h1', name: 'Final selects', size: '73.2 MB', kind: 'folder', targetNode: 'final-selects' },
      { id: 'h2', name: 'Clients archive', size: '30.2 GB', kind: 'folder', targetNode: 'clients' },
    ],
  },
  'final-selects': {
    trail: ['root', 'holiday', 'final-selects'],
    label: 'Final selects',
    summaryLeft: '3 files',
    summaryRight: '73.2 MB',
    items: [
      { id: 'f1', name: 'OLV_H26_0142.jpg', size: '24.1 MB', kind: 'image', swatch: 'linear-gradient(135deg, #65a30d, #365314)' },
      { id: 'f2', name: 'OLV_H26_0157.jpg', size: '22.8 MB', kind: 'image', swatch: 'linear-gradient(135deg, #d97706, #9a3412)' },
      { id: 'f3', name: 'OLV_H26_0203.jpg', size: '26.3 MB', kind: 'image', swatch: 'linear-gradient(135deg, #a8a29e, #57534e)' },
    ],
  },
};

export function BreadcrumbFileExplorer({
  euId = 'eu_breadcrumb_file_explorer',
  initialPath = 'final-selects',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: BreadcrumbFileExplorerProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const [nodeId, setNodeId] = useState<ExplorerNodeId>(initialPath);
  const [slideDir, setSlideDir] = useState<number>(0);

  useEffect(() => {
    setNodeId(initialPath);
    setSlideDir(0);
  }, [initialPath]);

  const current = TREE[nodeId];

  const navigateTo = (nextId: ExplorerNodeId) => {
    if (nextId === nodeId) return;
    const prevDepth = TREE[nodeId].trail.length;
    const nextDepth = TREE[nextId].trail.length;
    setSlideDir(nextDepth >= prevDepth ? 1 : -1);
    setNodeId(nextId);
  };

  return (
    <section
      data-eu-id={euId}
      data-path={nodeId}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="面包屑文件目录穿透浏览器"
      style={{
        width: '100%',
        maxWidth: 440,
        boxSizing: 'border-box',
        padding: 16,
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
      <nav aria-label="目录面包屑" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5, fontSize: 12.5 }}>
        <span
          aria-hidden="true"
          style={{
            width: 20,
            height: 20,
            borderRadius: 5,
            background: 'var(--kw-ink)',
            color: 'var(--kw-surface)',
            fontSize: 11,
            fontWeight: 800,
            display: 'inline-grid',
            placeItems: 'center',
            marginRight: 2,
          }}
        >
          F
        </span>
        {current.trail.map((crumbId, idx) => {
          const isLast = idx === current.trail.length - 1;
          return (
            <React.Fragment key={crumbId}>
              {idx > 0 && <span aria-hidden="true" style={{ color: 'var(--kw-ink-muted)' }}>›</span>}
              <button
                type="button"
                aria-current={isLast ? 'page' : undefined}
                onClick={() => navigateTo(crumbId)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '2px 4px',
                  borderRadius: 4,
                  color: isLast ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
                  fontWeight: isLast ? 700 : 500,
                  fontSize: 12.5,
                  cursor: isLast ? 'default' : 'pointer',
                }}
              >
                {TREE[crumbId].label}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div
        key={nodeId}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          minHeight: 132,
          transform: reducedMotion ? 'none' : 'translateX(0)',
          transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
        }}
        data-slide-dir={slideDir}
      >
        {current.items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              if (item.targetNode) navigateTo(item.targetNode);
            }}
            style={{
              width: '100%',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '9px 10px',
              borderRadius: 'var(--kw-radius-md)',
              border: '1px solid transparent',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              cursor: item.targetNode ? 'pointer' : 'default',
              transition: reducedMotion ? 'none' : 'background-color 160ms ease, transform 160ms ease',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {item.kind === 'image' ? (
                <span
                  aria-hidden="true"
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: item.swatch,
                    flex: 'none',
                  }}
                />
              ) : (
                <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" style={{ color: 'var(--kw-ink-muted)', flex: 'none' }}>
                  <path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4l1.5 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9Z" />
                </svg>
              )}
              <span style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.name}
              </span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--kw-ink-muted)', fontFamily: 'var(--kw-font-mono)', flex: 'none' }}>
              <span>{item.size}</span>
              {item.targetNode && <span aria-hidden="true">›</span>}
            </span>
          </button>
        ))}
      </div>

      <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--kw-border)', fontSize: 12, color: 'var(--kw-ink-muted)' }}>
        <BlurTextMorph compact text={current.summaryLeft} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={3} />
        <span style={{ fontFamily: 'var(--kw-font-mono)' }}>
          <BlurTextMorph compact text={current.summaryRight} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={3} />
        </span>
      </footer>
    </section>
  );
}
