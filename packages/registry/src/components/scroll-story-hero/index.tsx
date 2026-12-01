import React, { useEffect, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface StoryChapter {
  id: string;
  tag: string;
  title: string;
  summary: string;
}

export interface ScrollStoryHeroProps {
  euId?: string;
  parallaxDepth?: number;
  stickySpanVh?: number;
  chapterCount?: number;
  chapters?: StoryChapter[];
  reducedMotion?: boolean;
}

const ALL_CHAPTERS: StoryChapter[] = [
  { id: 'chapter-1', tag: '01 · CONTRACT', title: '单一契约真相源', summary: '以可验证的语义图谱冻结界面结构、交互状态机与设计原子。' },
  { id: 'chapter-2', tag: '02 · SPATIAL', title: '单画布空间同步', summary: 'DOM 代理层与 3D 棱镜舞台零偏移协同，离屏即停、降级立现。' },
  { id: 'chapter-3', tag: '03 · VERIFY', title: '实机四值门禁证明', summary: '独立浏览器子进程采集多视口几何、键盘焦点环与滚动单调性。' },
  { id: 'chapter-4', tag: '04 · EXPORT', title: '零依赖离线交付', summary: '一键输出 React 源码包或单文件离线 HTML，断网环境直接运行。' },
];

export function ScrollStoryHero({
  euId = 'eu_scroll_story_hero',
  parallaxDepth = 24,
  stickySpanVh = 160,
  chapterCount = 3,
  chapters = ALL_CHAPTERS,
  reducedMotion: reducedMotionProp,
}: ScrollStoryHeroProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const safeDepth = clamp(Number(parallaxDepth) || 24, 0, 48);
  const safeSpan = clamp(Number(stickySpanVh) || 160, 120, 220);
  const safeCount = Math.round(clamp(Number(chapterCount) || 3, 2, 4));
  const visibleChapters = chapters.slice(0, safeCount);

  const sectionRef = useRef<HTMLElement | null>(null);
  const [globalProgress, setGlobalProgress] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const computeProgress = () => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      const docEl = document.documentElement;
      const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
      if (maxScroll <= 1) {
        setGlobalProgress(0);
        return;
      }
      const next = clamp(window.scrollY / maxScroll, 0, 1);
      setGlobalProgress(next);
      const activeIdx = Math.min(safeCount - 1, Math.floor(next * safeCount));
      setSelectedIdx(activeIdx);
    };

    computeProgress();
    window.addEventListener('scroll', computeProgress, { passive: true });
    window.addEventListener('resize', computeProgress);
    return () => {
      window.removeEventListener('scroll', computeProgress);
      window.removeEventListener('resize', computeProgress);
    };
  }, [safeCount]);

  // Each chapter exposes strictly monotonic [0..1] progress as scrollY rises 0% -> 100%, reaching 1 at scroll end
  const getChapterProgress = (index: number): number => {
    const start = index / safeCount;
    const end = (index + 1) / safeCount;
    if (globalProgress <= start) return 0;
    if (globalProgress >= end) return 1;
    return clamp((globalProgress - start) / (end - start), 0, 1);
  };

  const parallaxOffset = reducedMotion ? 0 : (globalProgress - 0.5) * safeDepth;

  return (
    <section
      ref={sectionRef}
      data-eu-id={euId}
      data-scroll-progress={globalProgress.toFixed(4)}
      className="kw-root"
      aria-label="滚动叙事视差舞台"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '100%',
        minHeight: `${safeSpan}vh`,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 20,
      }}
    >
      <div
        style={{
          position: 'sticky',
          top: 12,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          zIndex: 2,
        }}
      >
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 11, color: 'var(--kw-accent)', fontWeight: 700 }}>
              SCROLL NARRATIVE · {(globalProgress * 100).toFixed(0)}%
            </div>
            <h2 style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>
              {visibleChapters[selectedIdx]?.title ?? visibleChapters[0]?.title}
            </h2>
          </div>

          <div role="tablist" aria-label="叙事章节导航" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {visibleChapters.map((ch, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedIdx(idx);
                    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
                      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
                      if (maxScroll > 0) {
                        window.scrollTo({
                          top: Math.round(((idx + 0.5) / safeCount) * maxScroll),
                          behavior: reducedMotion ? 'auto' : 'smooth',
                        });
                      }
                    }
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 'var(--kw-radius-sm)',
                    border: '1px solid var(--kw-border)',
                    background: active ? 'var(--kw-accent)' : 'var(--kw-surface)',
                    color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  0{idx + 1}
                </button>
              );
            })}
          </div>
        </header>

        <div
          style={{
            height: 6,
            width: '100%',
            borderRadius: 999,
            background: 'var(--kw-bg)',
            overflow: 'hidden',
            border: '1px solid var(--kw-border)',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${(globalProgress * 100).toFixed(1)}%`,
              background: 'var(--kw-accent)',
            }}
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 12,
            transform: reducedMotion ? 'none' : `perspective(800px) translateY(${parallaxOffset.toFixed(1)}px)`,
          }}
        >
          {visibleChapters.map((ch, idx) => {
            const p = getChapterProgress(idx);
            const active = idx === selectedIdx;
            return (
              <article
                key={ch.id}
                data-scroll-chapter={ch.id}
                data-scroll-progress={p.toFixed(4)}
                style={{
                  padding: 14,
                  borderRadius: 'var(--kw-radius-md)',
                  border: `1.5px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                  background: 'var(--kw-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 10.5, fontWeight: 700, color: 'var(--kw-accent)' }}>
                    {ch.tag}
                  </span>
                  <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 10.5, color: 'var(--kw-ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {(p * 100).toFixed(0)}%
                  </span>
                </div>
                <strong style={{ fontSize: 14, fontWeight: 700 }}>{ch.title}</strong>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--kw-ink-muted)', lineHeight: 1.5 }}>{ch.summary}</p>
              </article>
            );
          })}
        </div>
      </div>

      {/* Bottom scroll runway anchor */}
      <div
        style={{
          padding: '12px 14px',
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-bg)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: 8,
          fontFamily: 'var(--kw-font-mono)',
          fontSize: 11,
          color: 'var(--kw-ink-muted)',
        }}
      >
        <span>PARALLAX DEPTH: {safeDepth}px</span>
        <span>STICKY SPAN: {safeSpan}vh</span>
        <span>CHAPTERS: {safeCount}</span>
      </div>
    </section>
  );
}

export default ScrollStoryHero;
