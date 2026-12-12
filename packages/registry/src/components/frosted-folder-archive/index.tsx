import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export type FolderToneId = 'brand' | 'clients' | 'archive';

export interface FrostedFolderArchiveProps {
  euId?: string;
  activeFolder?: FolderToneId;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const INITIAL_DOCS = [
  { id: 'moodboard', title: 'Moodboard', pages: '12 images', stripe: '#f59e0b' },
  { id: 'brief', title: 'Brief', pages: '4 pages', stripe: '#0ea5e9' },
  { id: 'budget', title: 'Q4 budget', pages: '2 tabs', stripe: '#10b981' },
  { id: 'pitch', title: 'Pitch', pages: '18 slides', stripe: '#8b5cf6' },
  { id: 'notes', title: 'Notes', pages: '2 pages', stripe: '#64748b' },
] as const;

const FOLDERS: ReadonlyArray<{
  id: FolderToneId;
  label: string;
  baseCount: number;
  backBg: string;
  frontBg: string;
  accent: string;
}> = [
  { id: 'brand', label: 'Brand', baseCount: 12, backBg: '#fed7aa', frontBg: 'rgba(255, 224, 194, 0.78)', accent: '#c2410c' },
  { id: 'clients', label: 'Clients', baseCount: 4, backBg: '#a7f3d0', frontBg: 'rgba(186, 245, 224, 0.78)', accent: '#047857' },
  { id: 'archive', label: 'Archive', baseCount: 31, backBg: '#ddd6fe', frontBg: 'rgba(226, 217, 254, 0.78)', accent: '#6d28d9' },
];

export function FrostedFolderArchive({
  euId = 'eu_frosted_folder_archive',
  activeFolder = 'clients',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: FrostedFolderArchiveProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('bouncy', reducedMotion);
  const [selectedIds, setSelectedIds] = useState<string[]>(['moodboard', 'budget', 'pitch']);
  const [filedMap, setFiledMap] = useState<Record<string, FolderToneId>>({});
  const [hoverFolder, setHoverFolder] = useState<FolderToneId | null>(activeFolder);
  const [lastMove, setLastMove] = useState<{ ids: string[]; folder: FolderToneId } | null>(null);

  useEffect(() => {
    setHoverFolder(activeFolder);
  }, [activeFolder]);

  const remainingDocs = INITIAL_DOCS.filter((d) => !filedMap[d.id]);

  const toggleDoc = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const fileDocsTo = (folder: FolderToneId, explicitIds?: string[]) => {
    const targets = (explicitIds ?? selectedIds).filter((id) => !filedMap[id]);
    if (targets.length === 0) return;
    setFiledMap((prev) => {
      const next = { ...prev };
      for (const id of targets) next[id] = folder;
      return next;
    });
    setSelectedIds((prev) => prev.filter((id) => !targets.includes(id)));
    setLastMove({ ids: targets, folder });
    setHoverFolder(folder);
  };

  const handleUndo = () => {
    if (!lastMove) return;
    setFiledMap((prev) => {
      const next = { ...prev };
      for (const id of lastMove.ids) delete next[id];
      return next;
    });
    setSelectedIds(lastMove.ids);
    setLastMove(null);
  };

  return (
    <section
      data-eu-id={euId}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="拟物磨砂彩色文件夹归档台"
      style={{
        width: '100%',
        maxWidth: 500,
        boxSizing: 'border-box',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28, gap: 8 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <strong style={{ color: 'var(--kw-ink)' }}>Desk</strong>
          <span style={{ color: 'var(--kw-ink-muted)' }}>
            {lastMove
              ? `${lastMove.ids.length} ${lastMove.ids.length === 1 ? 'file' : 'files'} moved to ${FOLDERS.find((f) => f.id === lastMove.folder)?.label}`
              : `${selectedIds.length} selected · pick or drop into a folder`}
          </span>
        </div>
        {lastMove && (
          <button
            type="button"
            onClick={handleUndo}
            style={{
              padding: '4px 10px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Undo
          </button>
        )}
      </header>

      {/* Document sheets */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, minHeight: 88 }}>
        {INITIAL_DOCS.map((doc) => {
          const isFiled = Boolean(filedMap[doc.id]);
          const isSelected = selectedIds.includes(doc.id);
          return (
            <button
              key={doc.id}
              type="button"
              draggable={!isFiled}
              disabled={isFiled}
              aria-pressed={isSelected}
              onDragStart={(e) => {
                const payload = isSelected && selectedIds.length > 0 ? selectedIds : [doc.id];
                e.dataTransfer.setData('text/plain', payload.join(','));
              }}
              onClick={() => toggleDoc(doc.id)}
              style={{
                padding: '8px 6px',
                borderRadius: 8,
                border: isSelected ? '1.5px solid var(--kw-accent)' : '1px solid var(--kw-border)',
                background: isFiled ? 'transparent' : 'var(--kw-surface-elevated)',
                opacity: isFiled ? 0.25 : 1,
                transform: isSelected && !isFiled ? 'translateY(-4px) scale(1.02)' : 'translateY(0) scale(1)',
                transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}, opacity 200ms ease`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                textAlign: 'left',
                cursor: isFiled ? 'default' : 'grab',
                minWidth: 0,
              }}
            >
              <span style={{ display: 'block', width: '100%', height: 5, borderRadius: 99, background: doc.stripe, opacity: 0.8 }} />
              <span style={{ marginTop: 14 }}>
                <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--kw-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {doc.title}
                </span>
                <span style={{ display: 'block', fontSize: 10, color: 'var(--kw-ink-muted)', marginTop: 2 }}>
                  {doc.pages}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Frosted folders */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        {FOLDERS.map((folder) => {
          const addedCount = Object.values(filedMap).filter((f) => f === folder.id).length;
          const totalCount = folder.baseCount + addedCount;
          const isOpen = hoverFolder === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onMouseEnter={() => setHoverFolder(folder.id)}
              onDragOver={(e) => { e.preventDefault(); setHoverFolder(folder.id); }}
              onDrop={(e) => {
                e.preventDefault();
                const ids = e.dataTransfer.getData('text/plain').split(',').filter(Boolean);
                fileDocsTo(folder.id, ids.length ? ids : undefined);
              }}
              onClick={() => {
                if (selectedIds.length > 0) fileDocsTo(folder.id);
                else setHoverFolder(folder.id);
              }}
              aria-label={`Move selected files to ${folder.label} (${totalCount} items)`}
              style={{
                position: 'relative',
                padding: 0,
                height: 92,
                border: 'none',
                background: 'transparent',
                cursor: remainingDocs.length > 0 ? 'pointer' : 'default',
                textAlign: 'left',
              }}
            >
              {/* Folder back plate */}
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: '8px 0 0 0',
                  borderRadius: 12,
                  background: folder.backBg,
                }}
              />
              {/* Paper insert fan */}
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 14,
                  right: 14,
                  top: 6,
                  height: 36,
                  borderRadius: 6,
                  background: '#ffffff',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  transform: isOpen ? 'translateY(-7px) rotate(-2deg)' : 'translateY(0) rotate(0deg)',
                  transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
                }}
              />
              {/* Frosted front flap */}
              <span
                style={{
                  position: 'absolute',
                  inset: '24px 0 0 0',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.65)',
                  background: folder.frontBg,
                  backdropFilter: lowGpu ? 'none' : 'blur(8px)',
                  WebkitBackdropFilter: lowGpu ? 'none' : 'blur(8px)',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  transformOrigin: 'bottom center',
                  transform: isOpen ? 'perspective(400px) rotateX(-16deg)' : 'perspective(400px) rotateX(0deg)',
                  transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 700, color: folder.accent }}>{folder.label}</span>
                <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 12, fontWeight: 700, color: folder.accent }}>
                  {totalCount}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
